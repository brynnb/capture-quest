package world

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"log"
	"sync"
	"sync/atomic"
	"time"

	"capturequest/internal/api/opcodes"
	"capturequest/internal/db"
	"capturequest/internal/db/pokedex"
	"capturequest/internal/pokebattle"
	"capturequest/internal/session"
)

// Gen 1 trade evolutions: source species ID -> target evolved species ID.
var gen1TradeEvolutions = map[int]struct {
	TargetID   int
	SourceName string
	TargetName string
}{
	64: {TargetID: 65, SourceName: "Kadabra", TargetName: "Alakazam"},
	67: {TargetID: 68, SourceName: "Machoke", TargetName: "Machamp"},
	75: {TargetID: 76, SourceName: "Graveler", TargetName: "Golem"},
	93: {TargetID: 94, SourceName: "Haunter", TargetName: "Gengar"},
}

type PlayerTradeRequest struct {
	Action            string `json:"action"` // "invite" | "accept" | "decline" | "select" | "confirm" | "cancel"
	TargetCharacterID int    `json:"targetCharacterId,omitempty"`
	TradeID           string `json:"tradeId,omitempty"`
	PokemonRowID      int64  `json:"pokemonRowId,omitempty"`
}

type PlayerTradeUpdateNotify struct {
	TradeID            string      `json:"tradeId"`
	Status             string      `json:"status"` // "invited" | "open" | "completed" | "cancelled" | "declined" | "error"
	PartnerCharacterID int         `json:"partnerCharacterId"`
	PartnerName        string      `json:"partnerName"`
	IsInitiator        bool        `json:"isInitiator"`
	MyOffer            *PokemonDTO `json:"myOffer,omitempty"`
	PartnerOffer       *PokemonDTO `json:"partnerOffer,omitempty"`
	MyConfirmed        bool        `json:"myConfirmed"`
	PartnerConfirmed   bool        `json:"partnerConfirmed"`
	Message            string      `json:"message,omitempty"`
	EvolvedFrom        string      `json:"evolvedFrom,omitempty"`
	EvolvedTo          string      `json:"evolvedTo,omitempty"`
	EvolvedSpeciesID   int         `json:"evolvedSpeciesId,omitempty"`
}

type PlayerInspectRequest struct {
	TargetCharacterID int `json:"targetCharacterId"`
}

type PlayerInspectResponse struct {
	Success       bool     `json:"success"`
	CharacterID   int      `json:"characterId"`
	Name          string   `json:"name"`
	Badges        []string `json:"badges"`
	BadgeCount    int      `json:"badgeCount"`
	PokedexSeen   int      `json:"pokedexSeen"`
	PokedexCaught int      `json:"pokedexCaught"`
	PartyCount    int      `json:"partyCount"`
	TimePlayed    int      `json:"timePlayed"`
	Error         string   `json:"error,omitempty"`
}

type PlayerBattleInviteRequest struct {
	Action            string `json:"action"` // "invite" | "accept" | "decline" | "cancel"
	TargetCharacterID int    `json:"targetCharacterId,omitempty"`
	InviteID          string `json:"inviteId,omitempty"`
}

type PlayerBattleInviteNotify struct {
	InviteID           string `json:"inviteId"`
	Status             string `json:"status"` // "invited" | "accepted" | "declined" | "cancelled" | "error"
	PartnerCharacterID int    `json:"partnerCharacterId"`
	PartnerName        string `json:"partnerName"`
	IsInitiator        bool   `json:"isInitiator"`
	Message            string `json:"message,omitempty"`
}

type playerTradeSession struct {
	ID              string
	InitiatorCharID int
	TargetCharID    int
	InitiatorName   string
	TargetName      string
	Accepted        bool
	InitiatorRowID  int64
	TargetRowID     int64
	InitiatorOffer  *PokemonDTO
	TargetOffer     *PokemonDTO
	InitiatorLocked bool
	TargetLocked    bool
}

type playerBattleInvite struct {
	ID              string
	InitiatorCharID int
	TargetCharID    int
	InitiatorName   string
	TargetName      string
}

type PlayerTradeManager struct {
	mu           sync.Mutex
	tradesByID   map[string]*playerTradeSession
	tradeByChar  map[int]string
	invitesByID  map[string]*playerBattleInvite
	inviteByChar map[int]string
	seq          atomic.Uint64
}

func newPlayerTradeManager() *PlayerTradeManager {
	return &PlayerTradeManager{
		tradesByID:   make(map[string]*playerTradeSession),
		tradeByChar:  make(map[int]string),
		invitesByID:  make(map[string]*playerBattleInvite),
		inviteByChar: make(map[int]string),
	}
}

func (wh *WorldHandler) findOnlineSessionByCharacterID(charID int) *session.Session {
	if charID <= 0 || wh.sessionManager == nil {
		return nil
	}
	var found *session.Session
	wh.sessionManager.ForEachSession(func(s *session.Session) {
		if found != nil || s == nil || s.IsClosed() || !s.HasValidClient() {
			return
		}
		if int(s.Client.CharData().ID) == charID {
			found = s
		}
	})
	return found
}

func (wh *WorldHandler) findOnlineSessionByCharacterName(name string) *session.Session {
	if name == "" || wh.sessionManager == nil {
		return nil
	}
	var found *session.Session
	wh.sessionManager.ForEachSession(func(s *session.Session) {
		if found != nil || s == nil || s.IsClosed() || !s.HasValidClient() {
			return
		}
		if equalFoldASCII(s.Client.CharData().Name, name) {
			found = s
		}
	})
	return found
}

func equalFoldASCII(a, b string) bool {
	if len(a) != len(b) {
		return false
	}
	for i := 0; i < len(a); i++ {
		ca, cb := a[i], b[i]
		if ca >= 'A' && ca <= 'Z' {
			ca += 'a' - 'A'
		}
		if cb >= 'A' && cb <= 'Z' {
			cb += 'a' - 'A'
		}
		if ca != cb {
			return false
		}
	}
	return true
}

func (wh *WorldHandler) cancelTradesForCharacter(charID int, reason string) {
	if wh == nil || wh.tradeManager == nil || charID <= 0 {
		return
	}
	tm := wh.tradeManager
	tm.mu.Lock()
	var cancelledTrade *playerTradeSession
	if tid, ok := tm.tradeByChar[charID]; ok {
		if t, exists := tm.tradesByID[tid]; exists {
			cancelledTrade = t
			delete(tm.tradesByID, tid)
			delete(tm.tradeByChar, t.InitiatorCharID)
			delete(tm.tradeByChar, t.TargetCharID)
		} else {
			delete(tm.tradeByChar, charID)
		}
	}
	var cancelledInvite *playerBattleInvite
	if iid, ok := tm.inviteByChar[charID]; ok {
		if inv, exists := tm.invitesByID[iid]; exists {
			cancelledInvite = inv
			delete(tm.invitesByID, iid)
			delete(tm.inviteByChar, inv.InitiatorCharID)
			delete(tm.inviteByChar, inv.TargetCharID)
		} else {
			delete(tm.inviteByChar, charID)
		}
	}
	tm.mu.Unlock()

	if cancelledTrade != nil {
		otherCharID := cancelledTrade.TargetCharID
		if otherCharID == charID {
			otherCharID = cancelledTrade.InitiatorCharID
		}
		if otherSes := wh.findOnlineSessionByCharacterID(otherCharID); otherSes != nil {
			otherSes.SendStreamJSON(PlayerTradeUpdateNotify{
				TradeID:            cancelledTrade.ID,
				Status:             "cancelled",
				PartnerCharacterID: charID,
				PartnerName:        tradePartnerName(cancelledTrade, otherCharID),
				IsInitiator:        otherCharID == cancelledTrade.InitiatorCharID,
				Message:            reason,
			}, opcodes.PlayerTradeUpdateNotify)
		}
	}
	if cancelledInvite != nil {
		otherCharID := cancelledInvite.TargetCharID
		if otherCharID == charID {
			otherCharID = cancelledInvite.InitiatorCharID
		}
		if otherSes := wh.findOnlineSessionByCharacterID(otherCharID); otherSes != nil {
			otherSes.SendStreamJSON(PlayerBattleInviteNotify{
				InviteID:           cancelledInvite.ID,
				Status:             "cancelled",
				PartnerCharacterID: charID,
				PartnerName:        battlePartnerName(cancelledInvite, otherCharID),
				IsInitiator:        otherCharID == cancelledInvite.InitiatorCharID,
				Message:            reason,
			}, opcodes.PlayerBattleInviteNotify)
		}
	}
}

func tradePartnerName(t *playerTradeSession, viewerCharID int) string {
	if viewerCharID == t.InitiatorCharID {
		return t.TargetName
	}
	return t.InitiatorName
}

func battlePartnerName(inv *playerBattleInvite, viewerCharID int) string {
	if viewerCharID == inv.InitiatorCharID {
		return inv.TargetName
	}
	return inv.InitiatorName
}

func sendTradeError(ses *session.Session, tradeID string, msg string) {
	ses.SendStreamJSON(PlayerTradeUpdateNotify{
		TradeID: tradeID,
		Status:  "error",
		Message: msg,
	}, opcodes.PlayerTradeUpdateNotify)
}

func (wh *WorldHandler) pushTradeState(t *playerTradeSession, status, message string) {
	initSes := wh.findOnlineSessionByCharacterID(t.InitiatorCharID)
	targetSes := wh.findOnlineSessionByCharacterID(t.TargetCharID)

	if initSes != nil {
		initSes.SendStreamJSON(PlayerTradeUpdateNotify{
			TradeID:            t.ID,
			Status:             status,
			PartnerCharacterID: t.TargetCharID,
			PartnerName:        t.TargetName,
			IsInitiator:        true,
			MyOffer:            t.InitiatorOffer,
			PartnerOffer:       t.TargetOffer,
			MyConfirmed:        t.InitiatorLocked,
			PartnerConfirmed:   t.TargetLocked,
			Message:            message,
		}, opcodes.PlayerTradeUpdateNotify)
	}
	if targetSes != nil {
		targetSes.SendStreamJSON(PlayerTradeUpdateNotify{
			TradeID:            t.ID,
			Status:             status,
			PartnerCharacterID: t.InitiatorCharID,
			PartnerName:        t.InitiatorName,
			IsInitiator:        false,
			MyOffer:            t.TargetOffer,
			PartnerOffer:       t.InitiatorOffer,
			MyConfirmed:        t.TargetLocked,
			PartnerConfirmed:   t.InitiatorLocked,
			Message:            message,
		}, opcodes.PlayerTradeUpdateNotify)
	}
}

func HandlePlayerTradeRequest(ses *session.Session, payload []byte, wh *WorldHandler) bool {
	if !ses.HasValidClient() || ses.Client.CharData().ID == 0 {
		sendTradeError(ses, "", "You must be in the world to trade.")
		return false
	}
	var req PlayerTradeRequest
	if err := json.Unmarshal(payload, &req); err != nil {
		sendTradeError(ses, "", "Invalid trade request.")
		return false
	}

	myChar := ses.Client.CharData()
	myCharID := int(myChar.ID)
	tm := wh.tradeManager
	if tm == nil {
		sendTradeError(ses, req.TradeID, "Trading is not available right now.")
		return false
	}

	switch req.Action {
	case "invite":
		if req.TargetCharacterID <= 0 || req.TargetCharacterID == myCharID {
			sendTradeError(ses, "", "Choose another player to trade with.")
			return false
		}
		targetSes := wh.findOnlineSessionByCharacterID(req.TargetCharacterID)
		if targetSes == nil || !targetSes.HasValidClient() {
			sendTradeError(ses, "", "That player is no longer online.")
			return false
		}
		if getBattle(int64(myCharID)) != nil || getBattle(int64(req.TargetCharacterID)) != nil {
			sendTradeError(ses, "", "Cannot trade while a player is in battle.")
			return false
		}

		tm.mu.Lock()
		if _, busy := tm.tradeByChar[myCharID]; busy {
			tm.mu.Unlock()
			sendTradeError(ses, "", "You already have an active trade.")
			return false
		}
		if _, busy := tm.tradeByChar[req.TargetCharacterID]; busy {
			tm.mu.Unlock()
			sendTradeError(ses, "", "That player is already in a trade.")
			return false
		}
		id := fmt.Sprintf("trade-%d-%d", time.Now().UnixNano(), tm.seq.Add(1))
		t := &playerTradeSession{
			ID:              id,
			InitiatorCharID: myCharID,
			TargetCharID:    req.TargetCharacterID,
			InitiatorName:   myChar.Name,
			TargetName:      targetSes.Client.CharData().Name,
		}
		tm.tradesByID[id] = t
		tm.tradeByChar[myCharID] = id
		tm.tradeByChar[req.TargetCharacterID] = id
		tm.mu.Unlock()

		wh.pushTradeState(t, "invited", fmt.Sprintf("%s wants to trade!", myChar.Name))
		return false

	case "accept":
		tm.mu.Lock()
		tid := req.TradeID
		if tid == "" {
			tid = tm.tradeByChar[myCharID]
		}
		t, ok := tm.tradesByID[tid]
		if !ok || t.TargetCharID != myCharID {
			tm.mu.Unlock()
			sendTradeError(ses, req.TradeID, "Trade invite is no longer active.")
			return false
		}
		t.Accepted = true
		tm.mu.Unlock()
		wh.pushTradeState(t, "open", "Select a Pokémon from your party to offer.")
		return false

	case "decline", "cancel":
		tm.mu.Lock()
		tid := req.TradeID
		if tid == "" {
			tid = tm.tradeByChar[myCharID]
		}
		t, ok := tm.tradesByID[tid]
		if !ok || (t.InitiatorCharID != myCharID && t.TargetCharID != myCharID) {
			tm.mu.Unlock()
			return false
		}
		delete(tm.tradesByID, tid)
		delete(tm.tradeByChar, t.InitiatorCharID)
		delete(tm.tradeByChar, t.TargetCharID)
		tm.mu.Unlock()

		status := "cancelled"
		msg := fmt.Sprintf("%s cancelled the trade.", myChar.Name)
		if req.Action == "decline" {
			status = "declined"
			msg = fmt.Sprintf("%s declined the trade.", myChar.Name)
		}
		wh.pushTradeState(t, status, msg)
		return false

	case "select":
		if req.PokemonRowID <= 0 {
			sendTradeError(ses, req.TradeID, "Select a valid party Pokémon.")
			return false
		}
		party, err := pokebattle.LoadParty(wh.database, int64(myCharID))
		if err != nil {
			sendTradeError(ses, req.TradeID, "Could not load your party.")
			return false
		}
		var picked *PokemonDTO
		for _, mon := range party {
			if mon != nil && mon.RowID == req.PokemonRowID {
				dto := pokemonToDTO(mon)
				picked = &dto
				break
			}
		}
		if picked == nil {
			sendTradeError(ses, req.TradeID, "That Pokémon is not in your active party.")
			return false
		}

		tm.mu.Lock()
		tid := req.TradeID
		if tid == "" {
			tid = tm.tradeByChar[myCharID]
		}
		t, ok := tm.tradesByID[tid]
		if !ok || !t.Accepted || (t.InitiatorCharID != myCharID && t.TargetCharID != myCharID) {
			tm.mu.Unlock()
			sendTradeError(ses, req.TradeID, "Trade session is not open.")
			return false
		}
		if t.InitiatorCharID == myCharID {
			t.InitiatorRowID = req.PokemonRowID
			t.InitiatorOffer = picked
		} else {
			t.TargetRowID = req.PokemonRowID
			t.TargetOffer = picked
		}
		// Reset both locks whenever either offer changes (prevents bait-and-switch).
		t.InitiatorLocked = false
		t.TargetLocked = false
		tm.mu.Unlock()

		wh.pushTradeState(t, "open", fmt.Sprintf("%s offered %s.", myChar.Name, picked.Name))
		return false

	case "confirm":
		tm.mu.Lock()
		tid := req.TradeID
		if tid == "" {
			tid = tm.tradeByChar[myCharID]
		}
		t, ok := tm.tradesByID[tid]
		if !ok || !t.Accepted || (t.InitiatorCharID != myCharID && t.TargetCharID != myCharID) {
			tm.mu.Unlock()
			sendTradeError(ses, req.TradeID, "Trade session is not open.")
			return false
		}
		if t.InitiatorRowID <= 0 || t.TargetRowID <= 0 {
			tm.mu.Unlock()
			sendTradeError(ses, t.ID, "Both players must select a Pokémon before confirming.")
			return false
		}
		if t.InitiatorCharID == myCharID {
			t.InitiatorLocked = true
		} else {
			t.TargetLocked = true
		}
		bothLocked := t.InitiatorLocked && t.TargetLocked
		if !bothLocked {
			tm.mu.Unlock()
			wh.pushTradeState(t, "open", fmt.Sprintf("%s confirmed the trade.", myChar.Name))
			return false
		}
		// Remove from active registry before committing swap.
		delete(tm.tradesByID, tid)
		delete(tm.tradeByChar, t.InitiatorCharID)
		delete(tm.tradeByChar, t.TargetCharID)
		tm.mu.Unlock()

		outcome, err := executePlayerTradeSwap(ses.CommandContext(), wh.database, t.InitiatorCharID, t.InitiatorRowID, t.TargetCharID, t.TargetRowID)
		if err != nil {
			log.Printf("[PlayerTrade] Swap failed for trade %s: %v", t.ID, err)
			wh.pushTradeState(t, "error", "Trade could not be completed. Please try again.")
			return false
		}

		initSes := wh.findOnlineSessionByCharacterID(t.InitiatorCharID)
		targetSes := wh.findOnlineSessionByCharacterID(t.TargetCharID)
		if initSes != nil {
			notifyResourceChange(initSes)
			initSes.SendStreamJSON(PlayerTradeUpdateNotify{
				TradeID:            t.ID,
				Status:             "completed",
				PartnerCharacterID: t.TargetCharID,
				PartnerName:        t.TargetName,
				IsInitiator:        true,
				MyOffer:            t.InitiatorOffer,
				PartnerOffer:       t.TargetOffer,
				MyConfirmed:        true,
				PartnerConfirmed:   true,
				Message:            outcome.InitiatorMessage,
				EvolvedFrom:        outcome.InitiatorEvolvedFrom,
				EvolvedTo:          outcome.InitiatorEvolvedTo,
				EvolvedSpeciesID:   outcome.InitiatorEvolvedID,
			}, opcodes.PlayerTradeUpdateNotify)
		}
		if targetSes != nil {
			notifyResourceChange(targetSes)
			targetSes.SendStreamJSON(PlayerTradeUpdateNotify{
				TradeID:            t.ID,
				Status:             "completed",
				PartnerCharacterID: t.InitiatorCharID,
				PartnerName:        t.InitiatorName,
				IsInitiator:        false,
				MyOffer:            t.TargetOffer,
				PartnerOffer:       t.InitiatorOffer,
				MyConfirmed:        true,
				PartnerConfirmed:   true,
				Message:            outcome.TargetMessage,
				EvolvedFrom:        outcome.TargetEvolvedFrom,
				EvolvedTo:          outcome.TargetEvolvedTo,
				EvolvedSpeciesID:   outcome.TargetEvolvedID,
			}, opcodes.PlayerTradeUpdateNotify)
		}
		return false

	default:
		sendTradeError(ses, req.TradeID, "Unknown trade action.")
		return false
	}
}

type playerTradeSwapOutcome struct {
	InitiatorMessage     string
	TargetMessage        string
	InitiatorEvolvedFrom string
	InitiatorEvolvedTo   string
	InitiatorEvolvedID   int
	TargetEvolvedFrom    string
	TargetEvolvedTo      string
	TargetEvolvedID      int
}

// executePlayerTradeSwap atomically swaps two party Pokémon between two characters,
// updates both Pokédexes, and triggers Gen 1 trade evolutions when applicable.
func executePlayerTradeSwap(
	ctx context.Context,
	myDB *sql.DB,
	charA int,
	rowA int64,
	charB int,
	rowB int64,
) (playerTradeSwapOutcome, error) {
	if charA <= 0 || charB <= 0 || charA == charB || rowA <= 0 || rowB <= 0 {
		return playerTradeSwapOutcome{}, fmt.Errorf("invalid trade parameters")
	}

	var out playerTradeSwapOutcome
	err := db.Transaction(ctx, myDB, func(tx db.DBTX) error {
		// Lock characters in ascending ID order to avoid deadlocks.
		first, second := int64(charA), int64(charB)
		if first > second {
			first, second = second, first
		}
		if err := db.LockCharacter(tx, first); err != nil {
			return fmt.Errorf("lock character %d: %w", first, err)
		}
		if err := db.LockCharacter(tx, second); err != nil {
			return fmt.Errorf("lock character %d: %w", second, err)
		}

		var speciesA, slotA, levelA int
		if err := tx.QueryRow(`
			SELECT pokemon_id, party_slot, level
			FROM character_pokemon
			WHERE id = $1 AND character_id = $2 AND box = $3`,
			rowA, charA, pokebattle.BoxParty,
		).Scan(&speciesA, &slotA, &levelA); err != nil {
			return fmt.Errorf("verify initiator pokemon: %w", err)
		}

		var speciesB, slotB, levelB int
		if err := tx.QueryRow(`
			SELECT pokemon_id, party_slot, level
			FROM character_pokemon
			WHERE id = $1 AND character_id = $2 AND box = $3`,
			rowB, charB, pokebattle.BoxParty,
		).Scan(&speciesB, &slotB, &levelB); err != nil {
			return fmt.Errorf("verify target pokemon: %w", err)
		}

		// Swap ownership and party slots.
		if _, err := tx.Exec(`
			UPDATE character_pokemon
			SET character_id = $1, party_slot = $2
			WHERE id = $3`, charB, slotB, rowA); err != nil {
			return fmt.Errorf("transfer pokemon A to B: %w", err)
		}
		if _, err := tx.Exec(`
			UPDATE character_pokemon
			SET character_id = $1, party_slot = $2
			WHERE id = $3`, charA, slotA, rowB); err != nil {
			return fmt.Errorf("transfer pokemon B to A: %w", err)
		}

		// Record received species in both Pokédexes.
		if err := pokedex.MarkCaught(tx, int64(charA), speciesB); err != nil {
			return fmt.Errorf("mark caught for A: %w", err)
		}
		if err := pokedex.MarkCaught(tx, int64(charB), speciesA); err != nil {
			return fmt.Errorf("mark caught for B: %w", err)
		}

		out.InitiatorMessage = "Trade complete!"
		out.TargetMessage = "Trade complete!"

		// Check Gen 1 trade evolutions for the Pokémon received by A (speciesB, rowB).
		if evo, ok := gen1TradeEvolutions[speciesB]; ok {
			if err := applyTradeEvolution(tx, int64(charA), rowB, evo.TargetID); err == nil {
				out.InitiatorEvolvedFrom = evo.SourceName
				out.InitiatorEvolvedTo = evo.TargetName
				out.InitiatorEvolvedID = evo.TargetID
				out.InitiatorMessage = fmt.Sprintf("Trade complete! %s evolved into %s!", evo.SourceName, evo.TargetName)
			}
		}

		// Check Gen 1 trade evolutions for the Pokémon received by B (speciesA, rowA).
		if evo, ok := gen1TradeEvolutions[speciesA]; ok {
			if err := applyTradeEvolution(tx, int64(charB), rowA, evo.TargetID); err == nil {
				out.TargetEvolvedFrom = evo.SourceName
				out.TargetEvolvedTo = evo.TargetName
				out.TargetEvolvedID = evo.TargetID
				out.TargetMessage = fmt.Sprintf("Trade complete! %s evolved into %s!", evo.SourceName, evo.TargetName)
			}
		}

		return nil
	})
	return out, err
}

func applyTradeEvolution(tx db.DBTX, ownerCharID int64, rowID int64, evolvedSpeciesID int) error {
	party, err := pokebattle.LoadParty(tx, ownerCharID)
	if err != nil {
		return err
	}
	var target *pokebattle.Pokemon
	for _, mon := range party {
		if mon != nil && mon.RowID == rowID {
			target = mon
			break
		}
	}
	if target == nil {
		return fmt.Errorf("traded pokemon row %d not found", rowID)
	}
	if err := pokebattle.EvolvePokemon(tx, target, evolvedSpeciesID); err != nil {
		return err
	}
	if _, err := tx.Exec(`
		UPDATE character_pokemon
		SET pokemon_id = $1, max_hp = $2, cur_hp = $3
		WHERE id = $4 AND character_id = $5`,
		evolvedSpeciesID, target.MaxHP, target.CurHP, rowID, ownerCharID,
	); err != nil {
		return err
	}
	return pokedex.MarkCaught(tx, ownerCharID, evolvedSpeciesID)
}

func HandlePlayerInspectRequest(ses *session.Session, payload []byte, wh *WorldHandler) bool {
	if !ses.HasValidClient() || ses.Client.CharData().ID == 0 {
		ses.SendStreamJSON(PlayerInspectResponse{Success: false, Error: "Not logged in."}, opcodes.PlayerInspectResponse)
		return false
	}
	var req PlayerInspectRequest
	if err := json.Unmarshal(payload, &req); err != nil || req.TargetCharacterID <= 0 {
		ses.SendStreamJSON(PlayerInspectResponse{Success: false, Error: "Invalid player."}, opcodes.PlayerInspectResponse)
		return false
	}

	targetCharID := int64(req.TargetCharacterID)
	targetSes := wh.findOnlineSessionByCharacterID(req.TargetCharacterID)
	name := ""
	playtime := 0
	if targetSes != nil && targetSes.HasValidClient() {
		name = targetSes.Client.CharData().Name
		playtime = int(targetSes.CurrentPlaytime(time.Now()))
	}

	ctx := ses.CommandContext()
	if name == "" {
		if err := wh.database.QueryRowContext(ctx, `SELECT name, COALESCE(time_played, 0) FROM character_data WHERE id = $1`, targetCharID).Scan(&name, &playtime); err != nil {
			ses.SendStreamJSON(PlayerInspectResponse{Success: false, Error: "Trainer not found."}, opcodes.PlayerInspectResponse)
			return false
		}
	}

	resp := PlayerInspectResponse{
		Success:     true,
		CharacterID: req.TargetCharacterID,
		Name:        name,
		Badges:      make([]string, 0),
		TimePlayed:  playtime,
	}

	if flags, err := eventFlagSnapshotIn(wh.database, targetCharID); err == nil {
		for _, flag := range badgeFlags {
			if flags.CheckFlag(targetCharID, flag) {
				resp.Badges = append(resp.Badges, flag)
			}
		}
		resp.BadgeCount = len(resp.Badges)
	}
	_ = wh.database.QueryRowContext(ctx, `SELECT COALESCE(SUM(seen),0), COALESCE(SUM(caught),0) FROM character_pokedex WHERE character_id = $1`, targetCharID).Scan(&resp.PokedexSeen, &resp.PokedexCaught)
	_ = wh.database.QueryRowContext(ctx, `SELECT COUNT(*) FROM character_pokemon WHERE character_id = $1 AND box = $2`, targetCharID, pokebattle.BoxParty).Scan(&resp.PartyCount)

	ses.SendStreamJSON(resp, opcodes.PlayerInspectResponse)
	return false
}

func HandlePlayerBattleInviteRequest(ses *session.Session, payload []byte, wh *WorldHandler) bool {
	if !ses.HasValidClient() || ses.Client.CharData().ID == 0 {
		return false
	}
	var req PlayerBattleInviteRequest
	if err := json.Unmarshal(payload, &req); err != nil {
		return false
	}
	myChar := ses.Client.CharData()
	myCharID := int(myChar.ID)
	tm := wh.tradeManager
	if tm == nil {
		return false
	}

	switch req.Action {
	case "invite":
		if req.TargetCharacterID <= 0 || req.TargetCharacterID == myCharID {
			return false
		}
		targetSes := wh.findOnlineSessionByCharacterID(req.TargetCharacterID)
		if targetSes == nil || !targetSes.HasValidClient() {
			ses.SendStreamJSON(PlayerBattleInviteNotify{
				Status:  "error",
				Message: "That player is no longer online.",
			}, opcodes.PlayerBattleInviteNotify)
			return false
		}
		tm.mu.Lock()
		id := fmt.Sprintf("battle-%d-%d", time.Now().UnixNano(), tm.seq.Add(1))
		inv := &playerBattleInvite{
			ID:              id,
			InitiatorCharID: myCharID,
			TargetCharID:    req.TargetCharacterID,
			InitiatorName:   myChar.Name,
			TargetName:      targetSes.Client.CharData().Name,
		}
		tm.invitesByID[id] = inv
		tm.inviteByChar[myCharID] = id
		tm.inviteByChar[req.TargetCharacterID] = id
		tm.mu.Unlock()

		ses.SendStreamJSON(PlayerBattleInviteNotify{
			InviteID:           id,
			Status:             "invited",
			PartnerCharacterID: inv.TargetCharID,
			PartnerName:        inv.TargetName,
			IsInitiator:        true,
			Message:            fmt.Sprintf("Challenged %s to a Link Battle!", inv.TargetName),
		}, opcodes.PlayerBattleInviteNotify)
		targetSes.SendStreamJSON(PlayerBattleInviteNotify{
			InviteID:           id,
			Status:             "invited",
			PartnerCharacterID: inv.InitiatorCharID,
			PartnerName:        inv.InitiatorName,
			IsInitiator:        false,
			Message:            fmt.Sprintf("%s challenged you to a Link Battle!", inv.InitiatorName),
		}, opcodes.PlayerBattleInviteNotify)
		return false

	case "accept", "decline", "cancel":
		tm.mu.Lock()
		iid := req.InviteID
		if iid == "" {
			iid = tm.inviteByChar[myCharID]
		}
		inv, ok := tm.invitesByID[iid]
		if !ok || (inv.InitiatorCharID != myCharID && inv.TargetCharID != myCharID) {
			tm.mu.Unlock()
			return false
		}
		delete(tm.invitesByID, iid)
		delete(tm.inviteByChar, inv.InitiatorCharID)
		delete(tm.inviteByChar, inv.TargetCharID)
		tm.mu.Unlock()

		status := "cancelled"
		msg := fmt.Sprintf("%s cancelled the battle challenge.", myChar.Name)
		if req.Action == "accept" {
			status = "accepted"
			msg = fmt.Sprintf("%s accepted the Link Battle challenge!", myChar.Name)
		} else if req.Action == "decline" {
			status = "declined"
			msg = fmt.Sprintf("%s declined the battle challenge.", myChar.Name)
		}
		if initSes := wh.findOnlineSessionByCharacterID(inv.InitiatorCharID); initSes != nil {
			initSes.SendStreamJSON(PlayerBattleInviteNotify{
				InviteID:           inv.ID,
				Status:             status,
				PartnerCharacterID: inv.TargetCharID,
				PartnerName:        inv.TargetName,
				IsInitiator:        true,
				Message:            msg,
			}, opcodes.PlayerBattleInviteNotify)
		}
		if targetSes := wh.findOnlineSessionByCharacterID(inv.TargetCharID); targetSes != nil {
			targetSes.SendStreamJSON(PlayerBattleInviteNotify{
				InviteID:           inv.ID,
				Status:             status,
				PartnerCharacterID: inv.InitiatorCharID,
				PartnerName:        inv.InitiatorName,
				IsInitiator:        false,
				Message:            msg,
			}, opcodes.PlayerBattleInviteNotify)
		}
		return false
	}
	return false
}
