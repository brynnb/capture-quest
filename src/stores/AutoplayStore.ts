import { create } from "zustand";
import { persist } from "zustand/middleware";

export type AutoplaySpeed = "normal" | "fast";
export type AutoplayStarterChoice = "bulbasaur" | "charmander" | "squirtle" | "random";
export type AutoplayThoroughness = "speedrun" | "completionist";
export type AutoplayCatchRule = "never" | "unowned" | "rare_only";
export type AutoplayTeamManagement = "locked" | "fill_empty" | "auto_balance";
export type AutoplayMoveLearning = "auto_upgrade" | "keep_current";

export interface AutoplaySettings {
  pauseOnManualInput: boolean;
  autoResumeAfterIdleSeconds: number;
  speed: AutoplaySpeed;
  starterChoice: AutoplayStarterChoice;
  thoroughness: AutoplayThoroughness;
  catchRule: AutoplayCatchRule;
  teamManagement: AutoplayTeamManagement;
  autoEvolve: boolean;
  moveLearning: AutoplayMoveLearning;
  autoShopping: boolean;
  shoppingReserveMoney: number;
  targetPokeballs: number;
  targetPotions: number;
}

export const DEFAULT_AUTOPLAY_SETTINGS: AutoplaySettings = {
  pauseOnManualInput: true,
  autoResumeAfterIdleSeconds: 8,
  speed: "fast",
  starterChoice: "bulbasaur",
  thoroughness: "speedrun",
  catchRule: "unowned",
  teamManagement: "fill_empty",
  autoEvolve: true,
  moveLearning: "auto_upgrade",
  autoShopping: true,
  shoppingReserveMoney: 500,
  targetPokeballs: 10,
  targetPotions: 5,
};

interface AutoplayStoreState {
  enabled: boolean;
  pausedByManualInput: boolean;
  lastManualInputAt: number | null;
  isSettingsOpen: boolean;
  settings: AutoplaySettings;
  statusText: string;
  currentMilestoneId: string | null;
  currentMilestoneTitle: string | null;
  completedMilestones: number;
  totalMilestones: number;

  setEnabled: (enabled: boolean) => void;
  toggleEnabled: () => void;
  setSettingsOpen: (open: boolean) => void;
  toggleSettingsOpen: () => void;
  updateSettings: (patch: Partial<AutoplaySettings>) => void;
  resetSettings: () => void;
  notifyManualInput: () => void;
  resumeFromManualPause: () => void;
  setStatus: (status: {
    statusText: string;
    currentMilestoneId?: string | null;
    currentMilestoneTitle?: string | null;
    completedMilestones?: number;
    totalMilestones?: number;
  }) => void;
}

const useAutoplayStore = create<AutoplayStoreState>()(
  persist(
    (set, get) => ({
      enabled: false,
      pausedByManualInput: false,
      lastManualInputAt: null,
      isSettingsOpen: false,
      settings: { ...DEFAULT_AUTOPLAY_SETTINGS },
      statusText: "Idle",
      currentMilestoneId: null,
      currentMilestoneTitle: null,
      completedMilestones: 0,
      totalMilestones: 22,

      setEnabled: (enabled) =>
        set({
          enabled,
          pausedByManualInput: false,
          lastManualInputAt: null,
          statusText: enabled ? "Starting autopilot..." : "Idle",
        }),

      toggleEnabled: () => {
        const next = !get().enabled;
        get().setEnabled(next);
      },

      setSettingsOpen: (open) => set({ isSettingsOpen: open }),
      toggleSettingsOpen: () => set((s) => ({ isSettingsOpen: !s.isSettingsOpen })),

      updateSettings: (patch) =>
        set((state) => ({
          settings: {
            ...state.settings,
            ...patch,
          },
        })),

      resetSettings: () =>
        set({
          settings: { ...DEFAULT_AUTOPLAY_SETTINGS },
        }),

      notifyManualInput: () => {
        const state = get();
        if (!state.enabled || !state.settings.pauseOnManualInput) return;
        set({
          pausedByManualInput: true,
          lastManualInputAt: Date.now(),
          statusText:
            state.settings.autoResumeAfterIdleSeconds > 0
              ? `Paused (resumes after ${state.settings.autoResumeAfterIdleSeconds}s idle)`
              : "Paused by manual input",
        });
      },

      resumeFromManualPause: () => {
        if (!get().pausedByManualInput) return;
        set({
          pausedByManualInput: false,
          lastManualInputAt: null,
          statusText: "Resuming autopilot...",
        });
      },

      setStatus: (status) =>
        set((state) => ({
          statusText: status.statusText,
          currentMilestoneId:
            status.currentMilestoneId !== undefined
              ? status.currentMilestoneId
              : state.currentMilestoneId,
          currentMilestoneTitle:
            status.currentMilestoneTitle !== undefined
              ? status.currentMilestoneTitle
              : state.currentMilestoneTitle,
          completedMilestones:
            status.completedMilestones !== undefined
              ? status.completedMilestones
              : state.completedMilestones,
          totalMilestones:
            status.totalMilestones !== undefined
              ? status.totalMilestones
              : state.totalMilestones,
        })),
    }),
    {
      name: "capturequest-autoplay-settings",
      partialize: (state) => ({
        settings: state.settings,
      }),
    },
  ),
);

export default useAutoplayStore;
