package world

import "testing"

func TestGen1TradeEvolutionsTable(t *testing.T) {
	expected := map[int]int{
		64: 65, // Kadabra -> Alakazam
		67: 68, // Machoke -> Machamp
		75: 76, // Graveler -> Golem
		93: 94, // Haunter -> Gengar
	}
	for src, wantTarget := range expected {
		evo, ok := gen1TradeEvolutions[src]
		if !ok {
			t.Fatalf("expected trade evolution for species %d", src)
		}
		if evo.TargetID != wantTarget {
			t.Fatalf("species %d: got target %d, want %d", src, evo.TargetID, wantTarget)
		}
	}
}

func TestPlayerTradeManagerCancelOnDisconnect(t *testing.T) {
	wh := &WorldHandler{
		tradeManager: newPlayerTradeManager(),
	}
	tm := wh.tradeManager
	tm.tradesByID["t1"] = &playerTradeSession{
		ID:              "t1",
		InitiatorCharID: 10,
		TargetCharID:    20,
		InitiatorName:   "Red",
		TargetName:      "Blue",
		Accepted:        true,
	}
	tm.tradeByChar[10] = "t1"
	tm.tradeByChar[20] = "t1"

	wh.cancelTradesForCharacter(10, "Red disconnected.")

	if len(tm.tradesByID) != 0 || len(tm.tradeByChar) != 0 {
		t.Fatalf("expected trade registry to be cleared on disconnect, got %d trades / %d char mappings", len(tm.tradesByID), len(tm.tradeByChar))
	}
}
