import { create } from "zustand";
import type { PokemonDTO } from "@/net/generated/world_api";

export interface SelectedRemotePlayer {
  characterId: number;
  actorId: number;
  name: string;
  spriteName?: string;
}

export interface PlayerTradeState {
  tradeId: string;
  status: "invited" | "open" | "completed" | "cancelled" | "declined" | "error";
  partnerCharacterId: number;
  partnerName: string;
  isInitiator: boolean;
  myOffer: PokemonDTO | null;
  partnerOffer: PokemonDTO | null;
  myConfirmed: boolean;
  partnerConfirmed: boolean;
  message: string;
  evolvedFrom?: string;
  evolvedTo?: string;
  evolvedSpeciesId?: number;
}

export interface PlayerInspectState {
  characterId: number;
  name: string;
  badges: string[];
  badgeCount: number;
  pokedexSeen: number;
  pokedexCaught: number;
  partyCount: number;
  timePlayed: number;
}

export interface PlayerBattleInviteState {
  inviteId: string;
  status: "invited" | "accepted" | "declined" | "cancelled" | "error";
  partnerCharacterId: number;
  partnerName: string;
  isInitiator: boolean;
  message: string;
}

interface PlayerInteractionStoreState {
  selectedPlayer: SelectedRemotePlayer | null;
  trade: PlayerTradeState | null;
  inspectedTrainer: PlayerInspectState | null;
  inspectLoading: boolean;
  inspectError: string | null;
  battleInvite: PlayerBattleInviteState | null;

  openPlayerMenu: (player: SelectedRemotePlayer) => void;
  closePlayerMenu: () => void;
  applyTradeUpdate: (payload: PlayerTradeState) => void;
  clearTrade: () => void;
  startInspect: () => void;
  applyInspectResponse: (payload: {
    success: boolean;
    characterId?: number;
    name?: string;
    badges?: string[];
    badgeCount?: number;
    pokedexSeen?: number;
    pokedexCaught?: number;
    partyCount?: number;
    timePlayed?: number;
    error?: string;
  }) => void;
  clearInspect: () => void;
  applyBattleInviteUpdate: (payload: PlayerBattleInviteState) => void;
  clearBattleInvite: () => void;
  resetAll: () => void;
}

const usePlayerInteractionStore = create<PlayerInteractionStoreState>((set) => ({
  selectedPlayer: null,
  trade: null,
  inspectedTrainer: null,
  inspectLoading: false,
  inspectError: null,
  battleInvite: null,

  openPlayerMenu: (player) => set({ selectedPlayer: player }),
  closePlayerMenu: () => set({ selectedPlayer: null }),

  applyTradeUpdate: (payload) =>
    set({
      selectedPlayer: null,
      trade: {
        tradeId: payload.tradeId || "",
        status: payload.status,
        partnerCharacterId: payload.partnerCharacterId || 0,
        partnerName: payload.partnerName || "Trainer",
        isInitiator: Boolean(payload.isInitiator),
        myOffer: payload.myOffer ?? null,
        partnerOffer: payload.partnerOffer ?? null,
        myConfirmed: Boolean(payload.myConfirmed),
        partnerConfirmed: Boolean(payload.partnerConfirmed),
        message: payload.message || "",
        evolvedFrom: payload.evolvedFrom,
        evolvedTo: payload.evolvedTo,
        evolvedSpeciesId: payload.evolvedSpeciesId,
      },
    }),

  clearTrade: () => set({ trade: null }),

  startInspect: () =>
    set({
      selectedPlayer: null,
      inspectedTrainer: null,
      inspectLoading: true,
      inspectError: null,
    }),

  applyInspectResponse: (payload) => {
    if (!payload.success) {
      set({
        inspectLoading: false,
        inspectError: payload.error || "Could not load trainer card.",
      });
      return;
    }
    set({
      inspectLoading: false,
      inspectError: null,
      inspectedTrainer: {
        characterId: payload.characterId || 0,
        name: payload.name || "Trainer",
        badges: payload.badges || [],
        badgeCount: payload.badgeCount || 0,
        pokedexSeen: payload.pokedexSeen || 0,
        pokedexCaught: payload.pokedexCaught || 0,
        partyCount: payload.partyCount || 0,
        timePlayed: payload.timePlayed || 0,
      },
    });
  },

  clearInspect: () =>
    set({
      inspectedTrainer: null,
      inspectLoading: false,
      inspectError: null,
    }),

  applyBattleInviteUpdate: (payload) =>
    set({
      selectedPlayer: null,
      battleInvite: {
        inviteId: payload.inviteId || "",
        status: payload.status,
        partnerCharacterId: payload.partnerCharacterId || 0,
        partnerName: payload.partnerName || "Trainer",
        isInitiator: Boolean(payload.isInitiator),
        message: payload.message || "",
      },
    }),

  clearBattleInvite: () => set({ battleInvite: null }),

  resetAll: () =>
    set({
      selectedPlayer: null,
      trade: null,
      inspectedTrainer: null,
      inspectLoading: false,
      inspectError: null,
      battleInvite: null,
    }),
}));

export default usePlayerInteractionStore;
