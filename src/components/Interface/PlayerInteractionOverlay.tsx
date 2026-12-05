import React, { useEffect, useState } from "react";
import styled from "styled-components";
import usePlayerInteractionStore from "@/stores/PlayerInteractionStore";
import usePokemonPartyStore from "@/stores/PokemonPartyStore";
import {
  sendPlayerBattleInvite,
  sendPlayerBattleInviteRespond,
  sendPlayerInspectRequest,
  sendPlayerTradeAccept,
  sendPlayerTradeCancel,
  sendPlayerTradeConfirm,
  sendPlayerTradeDecline,
  sendPlayerTradeInvite,
  sendPlayerTradeSelectPokemon,
} from "@/phaser-game/services/PlayerInteractionService";
import { NetworkBridge } from "@/net/NetworkBridge";
import * as OpCodes from "@/net/generated/opcodes";
import type { PokemonDTO } from "@/net/generated/world_api";
import { GameFrameOverlay } from "@/components/Interface/GameFrameOverlay";
import { BadgeAtlasIcon } from "@/components/Interface/BadgeAtlasIcon";
import { BADGE_FLAGS, BADGE_NAMES } from "@/components/Interface/badgeAtlasData";
import { TradeAndEvolutionStage } from "@/components/Interface/TradeAndEvolutionStage";

const TRADE_EVO_SPECIES: Record<number, string> = {
  64: "Alakazam",
  67: "Machamp",
  75: "Golem",
  93: "Gengar",
};

/* --- Dialogue-style bottom dock (matches PokemonDialogueBox.tsx) --- */

const DialogueDock = styled.div`
  position: fixed;
  bottom: max(96px, calc(env(safe-area-inset-bottom, 0px) + 88px));
  left: 50%;
  transform: translateX(-50%);
  z-index: 2100;
  width: min(520px, calc(100vw - 24px));
  background: #f8f8f8;
  border: 4px solid #383838;
  border-radius: 8px;
  padding: 16px 20px;
  box-shadow: 0 -2px 16px rgba(0, 0, 0, 0.38);
  font-family: "Pokemon GB", "Press Start 2P", monospace;
  color: #383838;
`;

const DialogueHeader = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  line-height: 1.6;
  margin-bottom: 10px;
`;

const DialogueSubtext = styled.div`
  font-size: 11px;
  line-height: 1.7;
  color: #383838;
  margin-bottom: 12px;
`;

const DialogueChoiceGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
`;

const DialogueChoiceRow = styled.div`
  display: flex;
  gap: 12px;
  justify-content: flex-end;
  flex-wrap: wrap;
`;

const DialogueChoiceButton = styled.button<{
  $tone?: "yes" | "no" | "neutral";
}>`
  position: relative;
  font-family: "Pokemon GB", "Press Start 2P", monospace;
  font-size: 11px;
  padding: 9px 14px 9px 26px;
  border: 3px solid #383838;
  border-radius: 6px;
  cursor: pointer;
  text-align: left;
  background: ${(p) =>
    p.$tone === "yes"
      ? "#4caf50"
      : p.$tone === "no"
        ? "#e53935"
        : "#ffffff"};
  color: ${(p) => (p.$tone === "yes" || p.$tone === "no" ? "#fff" : "#383838")};
  transition: transform 0.1s ease, background 0.1s ease;

  &::before {
    content: ">";
    position: absolute;
    left: 10px;
    opacity: 0;
    transition: opacity 0.1s ease;
  }

  &:hover:not(:disabled),
  &:focus-visible:not(:disabled) {
    transform: scale(1.02);
    outline: none;
    &::before {
      opacity: 1;
    }
  }

  &:active:not(:disabled) {
    transform: scale(0.98);
  }

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
`;

const WhisperForm = styled.form`
  display: flex;
  gap: 8px;
  margin-top: 12px;
`;

const WhisperInput = styled.input`
  flex: 1;
  padding: 8px 10px;
  font-family: "Pokemon GB", "Press Start 2P", monospace;
  font-size: 10px;
  border: 3px solid #383838;
  border-radius: 6px;
  background: #ffffff;
  color: #383838;
`;

/* --- Link Trade window (matches PokeMartShop.tsx & GameFrameOverlay) --- */

const TradeWindow = styled.div`
  width: 640px;
  max-width: calc(100% - 24px);
  max-height: min(560px, calc(var(--cq-viewport-height, 100dvh) - 24px));
  background: #f8f8f0;
  border: 4px solid #383838;
  border-radius: 12px;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.5);
  display: flex;
  flex-direction: column;
  font-family: "Press Start 2P", "Courier New", monospace;
  font-size: 10px;
  color: #383838;
  overflow: hidden;
`;

const TradeHeader = styled.div`
  background: #e03030;
  color: white;
  padding: 11px 16px;
  font-size: 12px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  border-bottom: 3px solid #383838;
  text-shadow: 1px 1px 0 rgba(0, 0, 0, 0.3);
`;

const TradeSubBar = styled.div`
  background: #e8e8d8;
  padding: 8px 16px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  border-bottom: 2px solid #c8c8b8;
  font-size: 9px;
  color: #383838;
`;

const TradeBody = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  padding: 14px 16px;
  overflow-y: auto;
  flex: 1;

  @media (max-width: 600px) {
    grid-template-columns: 1fr;
  }
`;

const TradeColumn = styled.div`
  background: #ffffff;
  border: 2px solid #c8c8b8;
  border-radius: 8px;
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const ColumnLabel = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 9px;
  color: #555;
  border-bottom: 2px solid #e8e8d8;
  padding-bottom: 6px;
`;

const OfferBox = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 76px;
  padding: 6px;
  background: #f8f8f0;
  border: 2px solid #d8d8c8;
  border-radius: 6px;
`;

const PokemonSprite = styled.img`
  width: 56px;
  height: 56px;
  image-rendering: pixelated;
  object-fit: contain;
  flex-shrink: 0;
`;

const MiniSprite = styled.img`
  width: 28px;
  height: 28px;
  image-rendering: pixelated;
  object-fit: contain;
  flex-shrink: 0;
`;

const PartyList = styled.div`
  display: flex;
  flex-direction: column;
  max-height: 210px;
  overflow-y: auto;
  border-top: 2px solid #e8e8d8;
  padding-top: 6px;
`;

const PartyRow = styled.button<{ $selected: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  padding: 6px 8px;
  border: none;
  border-left: ${(p) =>
    p.$selected ? "4px solid #4040c0" : "4px solid transparent"};
  background: ${(p) => (p.$selected ? "#d0d0ff" : "transparent")};
  color: #383838;
  font-family: inherit;
  font-size: 9px;
  cursor: pointer;
  text-align: left;
  transition: background 0.1s;

  &:hover {
    background: ${(p) => (p.$selected ? "#d0d0ff" : "#e8e8e0")};
  }
`;

const HpTrack = styled.div`
  width: 100%;
  height: 6px;
  background: #d8d8c8;
  border: 1px solid #383838;
  border-radius: 3px;
  overflow: hidden;
  margin-top: 4px;
`;

const HpFill = styled.div<{ $pct: number }>`
  height: 100%;
  width: ${(p) => `${Math.max(0, Math.min(100, p.$pct))}%`};
  background: ${(p) =>
    p.$pct > 50 ? "#4caf50" : p.$pct > 20 ? "#f5b041" : "#e53935"};
`;

const EvoBadge = styled.span`
  display: inline-block;
  padding: 2px 5px;
  font-size: 7px;
  background: #ffd54f;
  color: #383838;
  border: 2px solid #383838;
  border-radius: 4px;
`;

const TradeFooter = styled.div`
  background: #e8e8d8;
  padding: 10px 16px;
  border-top: 2px solid #c8c8b8;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
`;

/* --- Inspect Trainer Card (matches TrainerCard.tsx) --- */

const InspectOverlay = styled.div`
  position: fixed;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 2200;
  background: rgba(0, 0, 0, 0.45);
  padding: 16px;
`;

const TrainerCardShell = styled.div`
  width: min(420px, 100%);
  max-height: 100%;
  background: #f8f0e0;
  border: 4px solid #383838;
  border-radius: 12px;
  overflow: hidden;
  font-family: "Outfit", monospace, sans-serif;
  filter: drop-shadow(0 16px 40px rgba(0, 0, 0, 0.4));
  overflow-y: auto;
`;

const TrainerCardHeader = styled.div`
  background: #e53935;
  color: white;
  padding: 14px 20px;
  font-size: 18px;
  font-weight: 800;
  letter-spacing: 1px;
  border-bottom: 3px solid #383838;
  display: flex;
  justify-content: space-between;
  align-items: center;
`;

const TrainerCardBody = styled.div`
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
`;

const CardInfoRow = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
`;

const CardLabel = styled.span`
  font-size: 13px;
  font-weight: 600;
  color: #888;
`;

const CardValue = styled.span`
  font-size: 15px;
  font-weight: 700;
  color: #1a1a1a;
`;

const CardDivider = styled.div`
  height: 2px;
  background: #d8c8a8;
`;

const BadgeGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
`;

const BadgeSlot = styled.div<{ $earned: boolean }>`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 8px 4px;
  background: ${(p) => (p.$earned ? "white" : "#e8e0d0")};
  border: 2px solid ${(p) => (p.$earned ? "#383838" : "#ccc")};
  border-radius: 8px;
`;

const BadgeName = styled.span<{ $earned: boolean }>`
  font-size: 9px;
  font-weight: 700;
  color: ${(p) => (p.$earned ? "#333" : "#aaa")};
  text-align: center;
`;

function formatPlaytime(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  return `${hrs}h ${String(mins).padStart(2, "0")}m`;
}

function OfferCard({
  offer,
  confirmed,
  emptyLabel,
}: {
  offer: PokemonDTO | null;
  confirmed: boolean;
  emptyLabel: string;
}) {
  if (!offer) {
    return (
      <OfferBox style={{ justifyContent: "center" }}>
        <span style={{ fontSize: "9px", color: "#777", textAlign: "center", lineHeight: 1.6 }}>
          {emptyLabel}
        </span>
      </OfferBox>
    );
  }
  const evoTarget = TRADE_EVO_SPECIES[offer.id];
  const hpPct = offer.maxHp > 0 ? (offer.curHp / offer.maxHp) * 100 : 0;
  return (
    <OfferBox>
      <PokemonSprite src={`/assets/pokemon/front/${offer.id}.png`} alt={offer.name} />
      <div style={{ flex: 1, minWidth: 0, lineHeight: 1.6 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 6 }}>
          <strong style={{ fontSize: "10px" }}>{offer.name}</strong>
          <span style={{ fontSize: "9px" }}>Lv.{offer.level}</span>
        </div>
        <HpTrack>
          <HpFill $pct={hpPct} />
        </HpTrack>
        <div style={{ fontSize: "8px", color: "#555", marginTop: 3 }}>
          HP {offer.curHp}/{offer.maxHp}
        </div>
        {evoTarget && (
          <div style={{ marginTop: 4 }}>
            <EvoBadge>Evolves into {evoTarget}!</EvoBadge>
          </div>
        )}
        <div style={{ fontSize: "8px", marginTop: 4, color: confirmed ? "#2e7d32" : "#777" }}>
          {confirmed ? "✓ LOCKED IN" : "NOT CONFIRMED"}
        </div>
      </div>
    </OfferBox>
  );
}

const PlayerInteractionOverlay: React.FC = () => {
  const {
    selectedPlayer,
    trade,
    inspectedTrainer,
    inspectLoading,
    inspectError,
    battleInvite,
    closePlayerMenu,
    clearTrade,
    startInspect,
    clearInspect,
    clearBattleInvite,
  } = usePlayerInteractionStore();

  const party = usePokemonPartyStore((s) => s.party);
  const [whisperOpen, setWhisperOpen] = useState(false);
  const [whisperText, setWhisperText] = useState("");

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (inspectedTrainer || inspectLoading || inspectError) {
        clearInspect();
      } else if (selectedPlayer) {
        setWhisperOpen(false);
        setWhisperText("");
        closePlayerMenu();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    selectedPlayer,
    inspectedTrainer,
    inspectLoading,
    inspectError,
    closePlayerMenu,
    clearInspect,
  ]);

  const handleCloseMenu = () => {
    setWhisperOpen(false);
    setWhisperText("");
    closePlayerMenu();
  };

  const handleSendWhisper = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlayer || !whisperText.trim()) return;
    void NetworkBridge.send(
      { text: `/w ${selectedPlayer.name} ${whisperText.trim()}` },
      OpCodes.SendChatMessage,
    );
    handleCloseMenu();
  };

  const earnedBadges = new Set(inspectedTrainer?.badges ?? []);

  return (
    <>
      {/* 1. Player Click Interaction Menu (PokemonDialogueBox style) */}
      {selectedPlayer && !trade && (
        <DialogueDock>
          <DialogueHeader>
            <span>{selectedPlayer.name}</span>
            <span style={{ fontSize: "9px", color: "#888" }}>TRAINER</span>
          </DialogueHeader>
          <DialogueChoiceGrid>
            <DialogueChoiceButton
              $tone="yes"
              onClick={() => {
                sendPlayerTradeInvite(selectedPlayer.characterId);
                handleCloseMenu();
              }}
            >
              TRADE
            </DialogueChoiceButton>
            <DialogueChoiceButton
              onClick={() => {
                sendPlayerBattleInvite(selectedPlayer.characterId);
                handleCloseMenu();
              }}
            >
              BATTLE
            </DialogueChoiceButton>
            <DialogueChoiceButton
              onClick={() => {
                startInspect();
                sendPlayerInspectRequest(selectedPlayer.characterId);
                setWhisperOpen(false);
              }}
            >
              INSPECT
            </DialogueChoiceButton>
            <DialogueChoiceButton onClick={() => setWhisperOpen((v) => !v)}>
              WHISPER
            </DialogueChoiceButton>
          </DialogueChoiceGrid>

          {whisperOpen && (
            <WhisperForm onSubmit={handleSendWhisper}>
              <WhisperInput
                type="text"
                placeholder={`Message ${selectedPlayer.name}...`}
                value={whisperText}
                onChange={(e) => setWhisperText(e.target.value)}
                autoFocus
              />
              <DialogueChoiceButton type="submit" $tone="yes">
                SEND
              </DialogueChoiceButton>
            </WhisperForm>
          )}

          <DialogueChoiceRow style={{ marginTop: 10 }}>
            <DialogueChoiceButton $tone="neutral" onClick={handleCloseMenu}>
              CANCEL
            </DialogueChoiceButton>
          </DialogueChoiceRow>
        </DialogueDock>
      )}

      {/* 2. Incoming / Outgoing Trade Invite */}
      {trade && trade.status === "invited" && (
        <DialogueDock>
          <DialogueHeader>
            <span>LINK TRADE</span>
            <span style={{ fontSize: "9px", color: "#888" }}>{trade.partnerName}</span>
          </DialogueHeader>
          <DialogueSubtext>
            {trade.isInitiator
              ? `Waiting for ${trade.partnerName} to accept your trade request...`
              : `${trade.partnerName} wants to trade POKéMON with you!`}
          </DialogueSubtext>
          <DialogueChoiceRow>
            {!trade.isInitiator && (
              <DialogueChoiceButton
                $tone="yes"
                onClick={() => sendPlayerTradeAccept(trade.tradeId)}
              >
                YES
              </DialogueChoiceButton>
            )}
            <DialogueChoiceButton
              $tone="no"
              onClick={() =>
                trade.isInitiator
                  ? sendPlayerTradeCancel(trade.tradeId)
                  : sendPlayerTradeDecline(trade.tradeId)
              }
            >
              {trade.isInitiator ? "CANCEL" : "NO"}
            </DialogueChoiceButton>
          </DialogueChoiceRow>
        </DialogueDock>
      )}

      {/* 3. Active Link Trade Window (PokeMartShop + GameFrameOverlay style) */}
      {trade && trade.status === "open" && (
        <GameFrameOverlay $zIndex={2200}>
          <TradeWindow>
            <TradeHeader>
              <span>LINK TRADE — {trade.partnerName.toUpperCase()}</span>
              <DialogueChoiceButton
                $tone="no"
                style={{ fontSize: "9px", padding: "5px 10px 5px 20px" }}
                onClick={() => sendPlayerTradeCancel(trade.tradeId)}
              >
                EXIT
              </DialogueChoiceButton>
            </TradeHeader>
            <TradeSubBar>
              <span>{trade.message || "Pick a Pokémon from your party."}</span>
              <span>Resets lock if changed</span>
            </TradeSubBar>

            <TradeBody>
              <TradeColumn>
                <ColumnLabel>
                  <span>YOUR OFFER</span>
                  <span>{trade.myConfirmed ? "LOCKED" : "PICK"}</span>
                </ColumnLabel>
                <OfferCard
                  offer={trade.myOffer}
                  confirmed={trade.myConfirmed}
                  emptyLabel="Select a Pokémon from your party below."
                />
                <PartyList>
                  {party.map((mon) => {
                    const rowId = mon.rowId ?? 0;
                    const isSelected = Boolean(
                      trade.myOffer && trade.myOffer.rowId === rowId,
                    );
                    const evoName = TRADE_EVO_SPECIES[mon.id];
                    return (
                      <PartyRow
                        key={rowId || `${mon.id}-${mon.name}`}
                        $selected={isSelected}
                        onClick={() => {
                          if (rowId > 0) {
                            sendPlayerTradeSelectPokemon(trade.tradeId, rowId);
                          }
                        }}
                      >
                        <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <MiniSprite
                            src={`/assets/pokemon/front/${mon.id}.png`}
                            alt={mon.name}
                          />
                          <span>
                            {mon.name} Lv.{mon.level}
                          </span>
                        </span>
                        <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          {evoName && <EvoBadge>EVO</EvoBadge>}
                          <span>
                            {mon.curHp}/{mon.maxHp}
                          </span>
                        </span>
                      </PartyRow>
                    );
                  })}
                </PartyList>
              </TradeColumn>

              <TradeColumn>
                <ColumnLabel>
                  <span>{trade.partnerName.toUpperCase()}&apos;S OFFER</span>
                  <span>{trade.partnerConfirmed ? "LOCKED" : "WAITING"}</span>
                </ColumnLabel>
                <OfferCard
                  offer={trade.partnerOffer}
                  confirmed={trade.partnerConfirmed}
                  emptyLabel={`Waiting for ${trade.partnerName} to choose a Pokémon...`}
                />
              </TradeColumn>
            </TradeBody>

            <TradeFooter>
              <span style={{ fontSize: "8px", color: "#555" }}>
                Both trainers must confirm to complete the swap.
              </span>
              <DialogueChoiceButton
                $tone="yes"
                disabled={!trade.myOffer || !trade.partnerOffer || trade.myConfirmed}
                onClick={() => sendPlayerTradeConfirm(trade.tradeId)}
              >
                {trade.myConfirmed ? "WAITING..." : "CONFIRM TRADE"}
              </DialogueChoiceButton>
            </TradeFooter>
          </TradeWindow>
        </GameFrameOverlay>
      )}

      {/* 4a. Trade Completed — Full HD Link Cable Trade (+ Trade Evolution) Sequence */}
      {trade &&
        trade.status === "completed" &&
        trade.myOffer &&
        trade.partnerOffer && (
          <TradeAndEvolutionStage
            mode="trade"
            partnerName={trade.partnerName}
            sentSpeciesId={trade.myOffer.id}
            sentName={trade.myOffer.name}
            receivedSpeciesId={trade.partnerOffer.id}
            receivedName={trade.partnerOffer.name}
            evolvedSpeciesId={trade.evolvedSpeciesId}
            evolvedFromName={trade.evolvedFrom}
            evolvedToName={trade.evolvedTo}
            onComplete={clearTrade}
          />
        )}

      {/* 4b. Trade Cancelled / Declined / Error Notice */}
      {trade &&
        (trade.status === "cancelled" ||
          trade.status === "declined" ||
          trade.status === "error" ||
          (trade.status === "completed" && (!trade.myOffer || !trade.partnerOffer))) && (
          <DialogueDock>
            <DialogueHeader>
              <span>
                {trade.status === "completed" ? "TRADE COMPLETE!" : "LINK TRADE"}
              </span>
            </DialogueHeader>
            <DialogueSubtext>{trade.message || "Trade ended."}</DialogueSubtext>
            <DialogueChoiceRow>
              <DialogueChoiceButton $tone="yes" onClick={clearTrade}>
                OK
              </DialogueChoiceButton>
            </DialogueChoiceRow>
          </DialogueDock>
        )}

      {/* 5. Battle Challenge Prompt / Result */}
      {battleInvite && (
        <DialogueDock>
          <DialogueHeader>
            <span>LINK BATTLE</span>
            <span style={{ fontSize: "9px", color: "#888" }}>
              {battleInvite.partnerName}
            </span>
          </DialogueHeader>
          <DialogueSubtext>{battleInvite.message}</DialogueSubtext>
          <DialogueChoiceRow>
            {battleInvite.status === "invited" && !battleInvite.isInitiator && (
              <DialogueChoiceButton
                $tone="yes"
                onClick={() =>
                  sendPlayerBattleInviteRespond(battleInvite.inviteId, "accept")
                }
              >
                YES
              </DialogueChoiceButton>
            )}
            {battleInvite.status === "invited" ? (
              <DialogueChoiceButton
                $tone="no"
                onClick={() =>
                  sendPlayerBattleInviteRespond(
                    battleInvite.inviteId,
                    battleInvite.isInitiator ? "cancel" : "decline",
                  )
                }
              >
                {battleInvite.isInitiator ? "CANCEL" : "NO"}
              </DialogueChoiceButton>
            ) : (
              <DialogueChoiceButton $tone="yes" onClick={clearBattleInvite}>
                OK
              </DialogueChoiceButton>
            )}
          </DialogueChoiceRow>
        </DialogueDock>
      )}

      {/* 6. Inspect Trainer Card (matches TrainerCard.tsx with real Kanto BadgeAtlasIcon art) */}
      {(inspectLoading || inspectedTrainer || inspectError) && (
        <InspectOverlay onClick={clearInspect}>
          <TrainerCardShell onClick={(e) => e.stopPropagation()}>
            <TrainerCardHeader>
              <span>TRAINER CARD</span>
              <button
                onClick={clearInspect}
                style={{
                  background: "rgba(255,255,255,0.2)",
                  color: "white",
                  border: "2px solid white",
                  borderRadius: 6,
                  padding: "2px 10px",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                ×
              </button>
            </TrainerCardHeader>
            <TrainerCardBody>
              {inspectLoading && <CardLabel>Loading Trainer Card...</CardLabel>}
              {inspectError && <CardValue>{inspectError}</CardValue>}
              {inspectedTrainer && (
                <>
                  <CardInfoRow>
                    <CardLabel>Name</CardLabel>
                    <CardValue>{inspectedTrainer.name}</CardValue>
                  </CardInfoRow>
                  <CardInfoRow>
                    <CardLabel>Party</CardLabel>
                    <CardValue>{inspectedTrainer.partyCount} Pokémon</CardValue>
                  </CardInfoRow>
                  <CardInfoRow>
                    <CardLabel>Play Time</CardLabel>
                    <CardValue>
                      {formatPlaytime(inspectedTrainer.timePlayed)}
                    </CardValue>
                  </CardInfoRow>

                  <CardDivider />

                  <CardInfoRow>
                    <CardLabel>POKÉDEX Seen</CardLabel>
                    <CardValue>{inspectedTrainer.pokedexSeen}</CardValue>
                  </CardInfoRow>
                  <CardInfoRow>
                    <CardLabel>POKÉDEX Caught</CardLabel>
                    <CardValue>{inspectedTrainer.pokedexCaught}</CardValue>
                  </CardInfoRow>

                  <CardDivider />

                  <div style={{ fontSize: 14, fontWeight: 700, color: "#1a1a1a" }}>
                    Badges ({inspectedTrainer.badgeCount} / 8)
                  </div>
                  <BadgeGrid>
                    {BADGE_NAMES.map((badgeName, i) => {
                      const earned = earnedBadges.has(BADGE_FLAGS[i]);
                      return (
                        <BadgeSlot key={badgeName} $earned={earned}>
                          <BadgeAtlasIcon index={i} earned={earned} size={34} />
                          <BadgeName $earned={earned}>{badgeName}</BadgeName>
                        </BadgeSlot>
                      );
                    })}
                  </BadgeGrid>
                </>
              )}
            </TrainerCardBody>
          </TrainerCardShell>
        </InspectOverlay>
      )}
    </>
  );
};

export default PlayerInteractionOverlay;
