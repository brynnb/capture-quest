import type { PhaserActor, PhaserTile, PhaserWarp } from "@/net/generated/world_api";
import { TILE_SIZE, UNIFIED_OVERWORLD_MAP_ID } from "@/phaser-game/constants";
import {
  closeOrdinaryBattle,
  closeSafariBattle,
  sendBattleAction,
  sendBattleSwitch,
  sendMoveLearningChoice,
  sendSafariAction,
} from "@/phaser-game/services/BattleCommandService";
import {
  sendPartyItemCommand,
  sendPartyReorderCommand,
} from "@/phaser-game/services/InventoryCommandService";
import { buyShopItem } from "@/phaser-game/services/ShopCommandService";
import {
  applyGameplayResourceSnapshot,
  readCurrentGameplayState,
} from "@/phaser-game/services/GameplayRecoveryService";
import useAutoplayStore from "@/stores/AutoplayStore";
import useCQInventoryStore, {
  ITEM_TYPE_MEDICINE,
  ITEM_TYPE_POKEBALL,
} from "@/stores/CQInventoryStore";
import useGameStatusStore from "@/stores/GameStatusStore";
import usePlayerCharacterStore from "@/stores/PlayerCharacterStore";
import usePokeBattleStore from "@/stores/PokeBattleStore";
import usePokedexStore from "@/stores/PokedexStore";
import usePokemonDialogueStore from "@/stores/PokemonDialogueStore";
import usePokemonPartyStore from "@/stores/PokemonPartyStore";
import {
  chooseBestBall,
  chooseBestHealingItem,
  chooseBestMoveIndex,
  chooseBestSwitchSlot,
  chooseMoveSlotToReplace,
  shouldAttemptCatch,
} from "./battleAI";
import {
  KANTO_MILESTONES,
  MAP_IDS,
  selectActiveMilestone,
  type KantoMilestone,
  type OverworldPoint,
} from "./kantoMilestones";
import { findNextInteriorMapStep } from "./kantoWarpGraph";
import {
  createCompletionistRuntimeState,
  findEvolutionStoneAction,
  findZoneAtPosition,
  recordZoneEncounterOutcome,
  selectNextCompletionistGoal,
  type CompletionistContext,
  type CompletionistGoal,
  type CompletionistRuntimeState,
} from "./completionistPlanner";
import {
  evaluatePokeCenterNeed,
  findStatusCureItem,
  selectNearestReachablePokeCenter,
} from "./healingPlanner";
import {
  createPuzzleSolverState,
  trySolvePuzzleRoom,
  type PuzzleSolverState,
} from "./puzzleSolvers";

export interface AutoplaySceneBridge {
  getCurrentMapId: () => number;
  getPlayerPosition: () => { x: number; y: number } | null;
  getActors: () => readonly PhaserActor[];
  getWarps: () => readonly PhaserWarp[];
  getTiles: () => readonly PhaserTile[];
  isMoving: () => boolean;
  isInputFrozen: () => boolean;
  walkToTile: (tileX: number, tileY: number) => void;
  interactWithActor: (actor: PhaserActor) => void;
  activateWarp: (warp: PhaserWarp) => void;
}


function isOverworldMap(mapId: number): boolean {
  return mapId === UNIFIED_OVERWORLD_MAP_ID || (mapId >= 0 && mapId <= 36);
}

const POTION_FIELD_HP_RATIO = 0.50;
const GRIND_MARGIN_LEVELS = 2;

class AutoplayControllerImpl {
  private bridge: AutoplaySceneBridge | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running = false;
  private busy = false;
  private lastPosKey = "";
  private stuckTicks = 0;
  private grindFlip = false;
  private pickedStarter: "bulbasaur" | "charmander" | "squirtle" | null = null;
  private unsubStore: (() => void) | null = null;
  private simulationManualClock = false;
  private wasCutsceneFrozen = false;
  private wasInBattle = false;
  private lastSyncedMapId: number | null = null;
  private lastSyncAt = 0;
  private puzzleState: PuzzleSolverState = createPuzzleSolverState();
  private completionistState: CompletionistRuntimeState = createCompletionistRuntimeState();
  private triedBlockingTrainerIds: Set<number> = new Set();

  private async syncProgressionFromServer(force = false): Promise<void> {
    const now = Date.now();
    if (!force && now - this.lastSyncAt < 600) return;
    this.lastSyncAt = now;
    try {
      const snapshot = await readCurrentGameplayState();
      applyGameplayResourceSnapshot(snapshot);
      usePlayerCharacterStore.getState().setEventFlags(snapshot.eventFlags);
    } catch {
      // Non-fatal: retry on next transition
    }
  }

  setSimulationManualClock(enabled: boolean): void {
    this.simulationManualClock = enabled;
    if (enabled && this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  async runTickForSimulation(): Promise<void> {
    this.running = true;
    await this.tick();
  }

  registerSceneBridge(bridge: AutoplaySceneBridge | null): () => void {
    this.bridge = bridge;
    if (!bridge) {
      this.stopLoop();
      return () => {};
    }
    this.ensureSubscription();
    if (useAutoplayStore.getState().enabled) {
      this.startLoop();
    }
    return () => {
      if (this.bridge === bridge) {
        this.bridge = null;
        this.stopLoop();
      }
    };
  }

  private ensureSubscription(): void {
    if (this.unsubStore) return;
    this.unsubStore = useAutoplayStore.subscribe((state, prev) => {
      if (state.enabled && !prev.enabled) {
        this.stuckTicks = 0;
        this.startLoop();
      } else if (!state.enabled && prev.enabled) {
        this.stopLoop();
      }
    });
  }

  private startLoop(): void {
    if (this.running) return;
    this.running = true;
    this.scheduleNextTick(150);
  }

  private stopLoop(): void {
    this.running = false;
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private scheduleNextTick(delayMs?: number): void {
    if (!this.running || this.simulationManualClock) return;
    if (this.timer !== null) {
      clearTimeout(this.timer);
    }
    const speed = useAutoplayStore.getState().settings.speed;
    const ms = delayMs ?? (speed === "fast" ? 320 : 650);
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.tick();
    }, ms);
  }

  private async tick(): Promise<void> {
    if (!this.running) return;
    const store = useAutoplayStore.getState();
    if (!store.enabled) {
      this.stopLoop();
      return;
    }

    // Handle manual-input pause & optional idle auto-resume
    if (store.pausedByManualInput) {
      const idleSec = store.settings.autoResumeAfterIdleSeconds;
      if (
        idleSec > 0 &&
        store.lastManualInputAt !== null &&
        Date.now() - store.lastManualInputAt >= idleSec * 1000
      ) {
        store.resumeFromManualPause();
      } else {
        this.scheduleNextTick(500);
        return;
      }
    }

    if (this.busy) {
      this.scheduleNextTick(250);
      return;
    }

    this.busy = true;
    try {
      await this.stepOnce();
    } catch (error) {
      console.warn("[Autoplay] Step error:", error);
    } finally {
      this.busy = false;
      this.scheduleNextTick();
    }
  }

  private async stepOnce(): Promise<void> {
    const store = useAutoplayStore.getState();
    const { settings } = store;

    // 1. Wait while a map transition is actively loading
    if (useGameStatusStore.getState().isMapLoading) {
      store.setStatus({ statusText: "Transitioning maps..." });
      return;
    }

    // 2. Handle active dialogue & yes/no prompts first
    if (this.handleDialogue()) return;

    // 3. Handle active Pokémon or Safari battle
    const inBattleNow = usePokeBattleStore.getState().isInBattle;
    if (inBattleNow) {
      this.wasInBattle = true;
      if (await this.handleBattle()) return;
    } else if (this.wasInBattle) {
      this.wasInBattle = false;
      await this.syncProgressionFromServer(true);
      if (this.bridge) {
        const afterPos = this.bridge.getPlayerPosition();
        if (afterPos) {
          const zone = findZoneAtPosition(this.bridge.getCurrentMapId(), afterPos);
          const curParty = usePokemonPartyStore.getState().party;
          const maxLv = curParty.length > 0 ? Math.max(...curParty.map((p) => p.level)) : 5;
          recordZoneEncounterOutcome(
            this.completionistState,
            zone?.mapId ?? null,
            this.getOwnedSpeciesSet().size,
            maxLv,
          );
        }
      }
    }

    // 4. Handle open Poké Mart shop
    if (await this.handleOpenShop()) return;

    // 5. Scene-driven world actions
    const bridge = this.bridge;
    if (!bridge) {
      store.setStatus({ statusText: "Waiting for world..." });
      return;
    }

    if (bridge.isInputFrozen()) {
      this.wasCutsceneFrozen = true;
      store.setStatus({ statusText: "Watching cutscene..." });
      return;
    }
    if (this.wasCutsceneFrozen) {
      this.wasCutsceneFrozen = false;
      await this.syncProgressionFromServer(true);
    }

    const pos = bridge.getPlayerPosition();
    if (!pos) return;
    const currentMapId = bridge.getCurrentMapId();
    if (this.lastSyncedMapId !== currentMapId) {
      this.lastSyncedMapId = currentMapId;
      this.triedBlockingTrainerIds.clear();
      await this.syncProgressionFromServer(false);
    }

    // Build progression context
    const profile = usePlayerCharacterStore.getState().characterProfile;
    const eventFlags = new Set<string>(profile.eventFlags ?? []);
    const invState = useCQInventoryStore.getState();
    const inventoryItemNames = new Set<string>(
      invState.items
        .filter((i) => (i.instance?.quantity ?? 0) > 0)
        .map((i) => i.item?.name ?? "")
        .filter(Boolean),
    );
    const party = usePokemonPartyStore.getState().party;

    const { milestone, completedCount, totalCount } = selectActiveMilestone({
      eventFlags,
      inventoryItemNames,
      party,
      currentMapId,
    });

    const ownedSpecies = this.getOwnedSpeciesSet();
    const badgeFlags = [
      "EVENT_BEAT_BROCK",
      "EVENT_BEAT_MISTY",
      "EVENT_BEAT_LT_SURGE",
      "EVENT_BEAT_ERIKA",
      "EVENT_BEAT_KOGA",
      "EVENT_BEAT_SABRINA",
      "EVENT_BEAT_BLAINE",
      "EVENT_BEAT_VIRIDIAN_GYM_GIOVANNI",
    ];
    const badgeCount = badgeFlags.filter((f) => eventFlags.has(f)).length;
    const pokeballCount = this.countItemsByType(invState.items, ITEM_TYPE_POKEBALL);
    const completionistCtx: CompletionistContext = {
      currentMapId,
      pos,
      party,
      ownedSpeciesIds: ownedSpecies,
      inventoryItemNames,
      eventFlags,
      badgeCount,
      storyComplete: !milestone,
      pokeballCount,
    };

    if (!milestone && settings.thoroughness !== "completionist") {
      store.setStatus({
        statusText: "Champion! Kanto journey complete.",
        currentMilestoneId: "hall_of_fame_complete",
        currentMilestoneTitle: "Hall of Fame Champion",
        completedMilestones: totalCount,
        totalMilestones: totalCount,
      });
      return;
    }

    if (!milestone && ownedSpecies.size >= 150) {
      store.setStatus({
        statusText: "Pokédex Complete! 150/150 caught.",
        currentMilestoneId: "pokedex_150_complete",
        currentMilestoneTitle: "Kanto Pokédex Master",
        completedMilestones: totalCount,
        totalMilestones: totalCount,
      });
      return;
    }

    store.setStatus({
      statusText: milestone
        ? milestone.title
        : `Pokédex 150 Sweep (${ownedSpecies.size}/150)`,
      currentMilestoneId: milestone?.id ?? "pokedex_150_sweep",
      currentMilestoneTitle: milestone?.title ?? "Pokédex 150 Sweep",
      completedMilestones: completedCount,
      totalMilestones: totalCount,
    });

    // 6. Auto-balance party lead if configured
    if (await this.handlePartyManagement(party)) return;

    // 7. Field medicine healing (HP + status cures) & completionist Evolution Stones
    if (await this.handleFieldMedicine(party, currentMapId)) return;

    // Skip issuing new walk commands while already walking smoothly
    if (bridge.isMoving()) return;

    // Track anti-stuck watchdog
    const posKey = `${currentMapId}:${pos.x},${pos.y}`;
    if (posKey === this.lastPosKey) {
      this.stuckTicks += 1;
    } else {
      this.lastPosKey = posKey;
      this.stuckTicks = 0;
    }

    // 8. Check if we need a Pokémon Center heal detour (nearest reachable Center in current region)
    if (this.needsPokeCenterHeal(party, invState.items)) {
      const targetCenter = selectNearestReachablePokeCenter(
        isOverworldMap(currentMapId),
        pos,
        milestone?.nearestPokeCenterMapId ?? MAP_IDS.INDIGO_PLATEAU_LOBBY,
        milestone?.nearestPokeCenterOverworld ?? { x: -41, y: -221 },
      );
      store.setStatus({
        statusText: `Healing at Pokémon Center (${milestone?.title ?? "Pokédex Sweep"})`,
      });
      this.navigateToDestination(
        bridge,
        currentMapId,
        pos,
        targetCenter.mapId,
        targetCenter.overworld,
        ["NURSE"],
      );
      return;
    }

    // 9. Check if we should restock Poké Balls / Potions at a Poké Mart (only when already on overworld)
    if (
      settings.autoShopping &&
      isOverworldMap(currentMapId) &&
      this.needsShopping(invState.items, invState.money)
    ) {
      store.setStatus({ statusText: "Restocking supplies at Poké Mart" });
      this.navigateToDestination(
        bridge,
        currentMapId,
        pos,
        milestone?.nearestMartMapId ?? MAP_IDS.VIRIDIAN_MART,
        milestone?.nearestMartOverworld ?? { x: 19, y: -53 },
        ["CLERK"],
      );
      return;
    }

    // 10. Check if we should grind nearby tall grass before a gym/boss milestone
    if (milestone && this.needsGrinding(party, milestone)) {
      store.setStatus({
        statusText: `Training to Lv. ${milestone.targetLevel} for ${milestone.title}`,
      });
      this.performGrindStep(bridge, currentMapId, pos, milestone);
      return;
    }

    // 11. Completionist mode: grab nearby visible overworld items, then catch/revisit/collect toward 150
    if (settings.thoroughness === "completionist") {
      const nearbyItem = this.findNearbyItemActor(bridge.getActors(), pos, 6);
      if (nearbyItem) {
        store.setStatus({ statusText: "Picking up nearby item" });
        bridge.interactWithActor(nearbyItem);
        return;
      }

      const completionistGoal = selectNextCompletionistGoal(
        completionistCtx,
        this.completionistState,
      );
      if (completionistGoal) {
        this.executeCompletionistGoal(bridge, currentMapId, pos, completionistGoal);
        return;
      }

      if (!milestone) {
        store.setStatus({
          statusText: `Pokédex 150 Sweep (${ownedSpecies.size}/150)`,
        });
        return;
      }
    }

    if (!milestone) return;

    // 11b. Specialized Gen 1 puzzle room solvers (Vermilion Gym, Rocket Hideout, Silph Co, Mansion, Victory Road)
    if (
      trySolvePuzzleRoom(
        {
          currentMapId,
          pos,
          actors: bridge.getActors(),
          warps: bridge.getWarps(),
          tiles: bridge.getTiles(),
          eventFlags,
          inventoryItemNames,
          walkToTile: (x, y) => bridge.walkToTile(x, y),
          interactWithActor: (a) => bridge.interactWithActor(a),
          activateWarp: (w) => bridge.activateWarp(w),
          setStatus: (text) => store.setStatus({ statusText: text }),
        },
        this.puzzleState,
      )
    ) {
      return;
    }

    // 12. Execute active milestone (special handling for starter selection in Oak's Lab)
    if (milestone.id === "get_starter" && party.length === 0) {
      const hasOakInLab =
        currentMapId === MAP_IDS.OAKS_LAB &&
        bridge
          .getActors()
          .some(
            (a) =>
              (a.spriteName ?? "").toUpperCase().includes("OAK") ||
              (a.name ?? "").toUpperCase().includes("OAK") ||
              (a.text ?? "").toUpperCase().includes("OAKSLAB_OAK"),
          );
      if (currentMapId === MAP_IDS.OAKS_LAB && !hasOakInLab) {
        this.exitInteriorTowardOverworld(bridge, pos);
        return;
      }
      if (isOverworldMap(currentMapId)) {
        store.setStatus({ statusText: "Meeting Professor Oak at Route 1 exit" });
        this.walkTowardWaypoint(bridge, pos, { x: 10, y: 1 });
        return;
      }
      if (currentMapId !== MAP_IDS.OAKS_LAB) {
        this.exitInteriorTowardOverworld(bridge, pos);
        return;
      }
    }

    // 12b. Elite Four room-by-room progression: Lorelei -> Bruno -> Agatha -> Lance -> Champion
    let effectiveTargetMapId = milestone.targetMapId;
    let effectiveActorHints: readonly string[] =
      milestone.id === "get_starter"
        ? this.getStarterActorHints()
        : milestone.targetActorHints;

    if (milestone.id === "silph_co_giovanni") {
      const hasCardKey = Array.from(inventoryItemNames).some(
        (n) => n.toLowerCase() === "card key",
      );
      if (
        !hasCardKey &&
        currentMapId !== MAP_IDS.SILPH_CO_11F &&
        !eventFlags.has("EVENT_BEAT_SILPH_CO_GIOVANNI")
      ) {
        effectiveTargetMapId = 210; // Silph Co. 5F for Card Key
        effectiveActorHints = ["CARD_KEY"];
      }
    } else if (milestone.id === "rocket_hideout_silph_scope") {
      if (!eventFlags.has("EVENT_FOUND_ROCKET_HIDEOUT")) {
        effectiveTargetMapId = 135; // Celadon Game Corner to open secret poster stairs
        effectiveActorHints = ["GAMECORNER_ROCKET", "GAMECORNER_POSTER"];
      }
    } else if (milestone.id === "elite_four_champion") {
      if (currentMapId === MAP_IDS.CHAMPIONS_ROOM) {
        effectiveTargetMapId = MAP_IDS.CHAMPIONS_ROOM;
        effectiveActorHints = ["BLUE", "RIVAL", "CHAMPION"];
      } else if (currentMapId === MAP_IDS.LANCES_ROOM) {
        effectiveTargetMapId = MAP_IDS.LANCES_ROOM;
        effectiveActorHints = ["LANCE"];
      } else if (currentMapId === MAP_IDS.AGATHAS_ROOM) {
        effectiveTargetMapId = MAP_IDS.AGATHAS_ROOM;
        effectiveActorHints = ["AGATHA"];
      } else if (currentMapId === MAP_IDS.BRUNOS_ROOM) {
        effectiveTargetMapId = MAP_IDS.BRUNOS_ROOM;
        effectiveActorHints = ["BRUNO"];
      } else if (!eventFlags.has("EVENT_BEAT_LORELEIS_ROOM_TRAINER_0")) {
        effectiveTargetMapId = MAP_IDS.LORELEIS_ROOM;
        effectiveActorHints = ["LORELEI"];
      } else if (!eventFlags.has("EVENT_BEAT_BRUNOS_ROOM_TRAINER_0")) {
        effectiveTargetMapId = MAP_IDS.BRUNOS_ROOM;
        effectiveActorHints = ["BRUNO"];
      } else if (!eventFlags.has("EVENT_BEAT_AGATHAS_ROOM_TRAINER_0")) {
        effectiveTargetMapId = MAP_IDS.AGATHAS_ROOM;
        effectiveActorHints = ["AGATHA"];
      } else if (!eventFlags.has("EVENT_BEAT_LANCE")) {
        effectiveTargetMapId = MAP_IDS.LANCES_ROOM;
        effectiveActorHints = ["LANCE"];
      } else {
        effectiveTargetMapId = MAP_IDS.CHAMPIONS_ROOM;
        effectiveActorHints = ["BLUE", "RIVAL", "CHAMPION"];
      }
    }

    // 12c. If stuck in an interior (e.g., narrow Gym bridge / dungeon corridor), battle any blocking trainer nearby
    if (!isOverworldMap(currentMapId) && this.stuckTicks >= 3) {
      const blockingTrainer = bridge
        .getActors()
        .filter(
          (a) =>
            a.objectType !== "player" &&
            Boolean(a.trainerClass) &&
            !this.triedBlockingTrainerIds.has(a.id) &&
            Math.abs((a.x ?? 0) - pos.x) + Math.abs((a.y ?? 0) - pos.y) <= 3,
        )
        .sort(
          (a, b) =>
            Math.abs((a.x ?? 0) - pos.x) +
            Math.abs((a.y ?? 0) - pos.y) -
            (Math.abs((b.x ?? 0) - pos.x) + Math.abs((b.y ?? 0) - pos.y)),
        )[0];
      if (blockingTrainer) {
        if (Math.abs((blockingTrainer.x ?? 0) - pos.x) + Math.abs((blockingTrainer.y ?? 0) - pos.y) <= 1) {
          this.triedBlockingTrainerIds.add(blockingTrainer.id);
        }
        store.setStatus({ statusText: "Battling blocking trainer" });
        bridge.interactWithActor(blockingTrainer);
        return;
      }
    }

    this.navigateToDestination(
      bridge,
      currentMapId,
      pos,
      effectiveTargetMapId,
      milestone.overworldWaypoint,
      effectiveActorHints,
    );
  }

  private handleDialogue(): boolean {
    const dlg = usePokemonDialogueStore.getState();
    if (!dlg.isOpen) return false;
    const { settings } = useAutoplayStore.getState();

    if (dlg.isChoicePending) {
      const prompt = (dlg.choicePrompt ?? "").toLowerCase();
      let answerYes = true;
      if (prompt.includes("evolve") && !settings.autoEvolve) {
        answerYes = false;
      } else if (prompt.includes("nickname") || prompt.includes("release") || prompt.includes("quit")) {
        answerYes = false;
      }
      dlg.resolveChoice(answerYes);
      return true;
    }

    if (dlg.isTyping && settings.speed === "fast") {
      dlg.completeCurrentLine();
      return true;
    }

    if (!dlg.isTyping) {
      dlg.advanceLine();
      return true;
    }

    return true;
  }

  private async handleBattle(): Promise<boolean> {
    const battle = usePokeBattleStore.getState();
    if (!battle.isInBattle) return false;
    if (battle.battleCommandPending) return true;

    const store = useAutoplayStore.getState();
    const { settings } = store;

    // Advance queued battle animation/text events quickly in fast mode
    if (battle.phase === "animating") {
      if (settings.speed === "fast") {
        battle.advanceEvent();
      }
      return true;
    }

    if (battle.phase === "battle_end") {
      store.setStatus({ statusText: "Finishing battle..." });
      if (battle.isSafari) {
        await closeSafariBattle();
      } else {
        await closeOrdinaryBattle();
      }
      return true;
    }

    if (battle.phase === "move_learn_prompt" && battle.playerPokemon && battle.pendingMoveLearn) {
      const slot = chooseMoveSlotToReplace(
        battle.playerPokemon,
        battle.pendingMoveLearn.moveName,
        settings.moveLearning,
      );
      store.setStatus({
        statusText:
          slot >= 0
            ? `Learning ${battle.pendingMoveLearn.moveName}`
            : `Skipping ${battle.pendingMoveLearn.moveName}`,
      });
      await sendMoveLearningChoice({ forgetSlot: slot });
      return true;
    }

    if (battle.phase === "faint_switch") {
      const party = battle.faintSwitchParty.length > 0
        ? battle.faintSwitchParty
        : usePokemonPartyStore.getState().party;
      const slot = chooseBestSwitchSlot(party, battle.faintSwitchActive, battle.enemyPokemon);
      if (slot >= 0) {
        store.setStatus({ statusText: `Switching to ${party[slot]?.name ?? "next Pokémon"}` });
        await sendBattleSwitch({ partyIndex: slot, action: "switch" });
      }
      return true;
    }

    if (battle.phase === "action_select") {
      const player = battle.playerPokemon;
      const enemy = battle.enemyPokemon;

      // Safari Zone battles
      const effectiveCatchRule =
        settings.thoroughness === "completionist" && settings.catchRule !== "never"
          ? "unowned"
          : settings.catchRule;

      if (battle.isSafari && enemy) {
        const owned = this.getOwnedSpeciesSet();
        if (shouldAttemptCatch(enemy, "safari", effectiveCatchRule, owned)) {
          store.setStatus({ statusText: `Safari: throwing ball at ${enemy.name}` });
          await sendSafariAction("ball");
        } else {
          store.setStatus({ statusText: `Safari: fleeing ${enemy.name}` });
          await sendSafariAction("run");
        }
        return true;
      }

      if (!player || !enemy) return true;

      const inv = useCQInventoryStore.getState().items;
      const owned = this.getOwnedSpeciesSet();

      // 1. Try catching wild Pokémon if catch rule matches
      if (
        shouldAttemptCatch(enemy, battle.battleType, effectiveCatchRule, owned) &&
        (battle.allowedActions.length === 0 || battle.allowedActions.includes("item"))
      ) {
        const ball = chooseBestBall(inv, enemy.id);
        if (ball?.item?.id) {
          store.setStatus({ statusText: `Catching ${enemy.name} with ${ball.item.name}` });
          await sendBattleAction({
            action: "item",
            itemId: ball.item.id,
            instanceId: ball.instance?.id,
          });
          return true;
        }
      }

      // 2. Use a Potion in tough trainer battles when active HP < 30%
      const hpRatio = player.maxHp > 0 ? player.curHp / player.maxHp : 1;
      if (battle.battleType === "trainer" && hpRatio < 0.30) {
        const med = chooseBestHealingItem(inv, player.maxHp - player.curHp);
        if (med?.item?.id) {
          store.setStatus({ statusText: `Healing ${player.name} with ${med.item.name}` });
          await sendBattleAction({
            action: "item",
            itemId: med.item.id,
            instanceId: med.instance?.id,
            targetSlot: -1,
          });
          return true;
        }
      }

      // 3. Pick highest-scoring Gen 1 move (STAB + type effectiveness + accuracy)
      const moveIdx = chooseBestMoveIndex(player, enemy);
      const moveName = player.moves?.[moveIdx]?.name ?? "Attack";
      store.setStatus({ statusText: `Battle: ${player.name} using ${moveName}` });
      await sendBattleAction({ action: "fight", moveSlot: moveIdx });
      return true;
    }

    return true;
  }

  private async handleOpenShop(): Promise<boolean> {
    const inv = useCQInventoryStore.getState();
    if (!inv.shopOpen || !inv.shopMerchantId) return false;
    const { settings } = useAutoplayStore.getState();
    if (!settings.autoShopping) return false;

    const currentBalls = this.countItemsByType(inv.items, ITEM_TYPE_POKEBALL);
    const currentMeds = this.countHealingItems(inv.items);
    const budget = Math.max(0, inv.money - settings.shoppingReserveMoney);

    if (currentBalls < settings.targetPokeballs && budget > 0) {
      const ballItem = inv.shopItems.find((m) => {
        const price = m.priceOverride ?? m.item?.price ?? 0;
        return m.item?.itemType === ITEM_TYPE_POKEBALL && price > 0 && price <= budget;
      });
      const ballPrice = ballItem ? (ballItem.priceOverride ?? ballItem.item?.price ?? 0) : 0;
      if (ballItem?.item?.id && ballPrice > 0) {
        const qty = Math.min(
          settings.targetPokeballs - currentBalls,
          Math.floor(budget / ballPrice),
        );
        if (qty > 0) {
          await buyShopItem(inv.shopMerchantId, ballItem.item.id, qty);
          return true;
        }
      }
    }

    if (currentMeds < settings.targetPotions && budget > 0) {
      const medItem = inv.shopItems.find((m) => {
        const price = m.priceOverride ?? m.item?.price ?? 0;
        return (
          m.item?.itemType === ITEM_TYPE_MEDICINE &&
          (m.item?.name ?? "").toUpperCase().includes("POTION") &&
          price > 0 &&
          price <= budget
        );
      });
      const medPrice = medItem ? (medItem.priceOverride ?? medItem.item?.price ?? 0) : 0;
      if (medItem?.item?.id && medPrice > 0) {
        const qty = Math.min(
          settings.targetPotions - currentMeds,
          Math.floor(budget / medPrice),
        );
        if (qty > 0) {
          await buyShopItem(inv.shopMerchantId, medItem.item.id, qty);
          return true;
        }
      }
    }

    inv.closeShop();
    return true;
  }

  private async handlePartyManagement(party: readonly import("@/net/generated/world_api").PokemonDTO[]): Promise<boolean> {
    if (party.length < 2) return false;
    const { settings } = useAutoplayStore.getState();
    if (settings.teamManagement !== "auto_balance") return false;
    if (useCQInventoryStore.getState().inventoryCommandPending) return false;

    const lead = party[0];
    if (lead && lead.curHp > 0 && lead.curHp / Math.max(1, lead.maxHp) >= 0.35) {
      return false;
    }
    const bestIdx = chooseBestSwitchSlot(party, 0, null);
    if (bestIdx > 0) {
      const reordered = [...party];
      const [promoted] = reordered.splice(bestIdx, 1);
      reordered.unshift(promoted);
      await sendPartyReorderCommand(reordered.map((p) => p.rowId));
      return true;
    }
    return false;
  }

  private async handleFieldMedicine(
    party: readonly import("@/net/generated/world_api").PokemonDTO[],
    currentMapId: number,
  ): Promise<boolean> {
    if (party.length === 0) return false;
    // Don't burn potions if we're already inside a Pokémon Center
    if (
      currentMapId === MAP_IDS.VIRIDIAN_POKECENTER ||
      currentMapId === MAP_IDS.PEWTER_POKECENTER ||
      currentMapId === MAP_IDS.CERULEAN_POKECENTER ||
      currentMapId === MAP_IDS.VERMILION_POKECENTER ||
      currentMapId === MAP_IDS.LAVENDER_POKECENTER ||
      currentMapId === MAP_IDS.CELADON_POKECENTER ||
      currentMapId === MAP_IDS.FUCHSIA_POKECENTER ||
      currentMapId === MAP_IDS.SAFFRON_POKECENTER ||
      currentMapId === MAP_IDS.CINNABAR_POKECENTER ||
      currentMapId === MAP_IDS.INDIGO_PLATEAU_LOBBY
    ) {
      return false;
    }
    const inv = useCQInventoryStore.getState();
    if (inv.inventoryCommandPending) return false;

    const lead = party[0];
    if (!lead || lead.curHp <= 0 || lead.maxHp <= 0) return false;

    // Cure lead status condition in the field if we have a matching medicine
    const statusCure = findStatusCureItem(lead.status, inv.items);
    if (statusCure?.instance?.id) {
      await sendPartyItemCommand(statusCure.instance.id, 0, -1, lead.rowId ?? 0);
      return true;
    }

    // Completionist mode: apply owned Evolution Stones to evolve party Pokémon into unowned species
    const { settings } = useAutoplayStore.getState();
    if (settings.thoroughness === "completionist" && settings.autoEvolve) {
      const stoneAction = findEvolutionStoneAction(
        party,
        inv.items,
        this.getOwnedSpeciesSet(),
      );
      if (stoneAction?.item.instance?.id) {
        useAutoplayStore.getState().setStatus({
          statusText: `Evolving ${stoneAction.pokemon.name} into ${stoneAction.targetName}`,
        });
        await sendPartyItemCommand(
          stoneAction.item.instance.id,
          stoneAction.partyIndex,
          -1,
          stoneAction.pokemon.rowId ?? 0,
        );
        return true;
      }
    }

    if (lead.curHp / lead.maxHp >= POTION_FIELD_HP_RATIO) return false;

    const med = chooseBestHealingItem(inv.items, lead.maxHp - lead.curHp);
    if (med?.instance?.id) {
      await sendPartyItemCommand(med.instance.id, 0, -1, lead.rowId ?? 0);
      return true;
    }
    return false;
  }

  private needsPokeCenterHeal(
    party: readonly import("@/net/generated/world_api").PokemonDTO[],
    items: readonly import("@/stores/CQInventoryStore").CQInventoryItem[],
  ): boolean {
    return evaluatePokeCenterNeed(party, items);
  }

  private executeCompletionistGoal(
    bridge: AutoplaySceneBridge,
    currentMapId: number,
    pos: { x: number; y: number },
    goal: CompletionistGoal,
  ): void {
    const store = useAutoplayStore.getState();

    if (goal.type === "static_pokemon") {
      store.setStatus({ statusText: `Completionist: ${goal.target.displayName}` });
      this.navigateToDestination(
        bridge,
        currentMapId,
        pos,
        goal.target.targetMapId,
        goal.target.overworldWaypoint,
        goal.target.actorHints,
      );
      return;
    }

    if (goal.type === "evolve_level_grind") {
      store.setStatus({
        statusText: `Training ${goal.pokemon.name} to Lv. ${goal.targetLevel} (${goal.targetName})`,
      });
      this.patrolWildTiles(bridge, pos, { x: 185, y: -181 }, true);
      return;
    }

    const missingPreview = goal.missingSpecies
      .slice(0, 2)
      .map((s) => s.name)
      .join(", ");
    const prefix = goal.type === "revisit_zone" ? "Revisiting" : "Catching in";
    store.setStatus({
      statusText: `${prefix} ${goal.zone.displayName} (${missingPreview})`,
    });

    if (goal.zone.isOverworld) {
      if (!isOverworldMap(currentMapId)) {
        this.exitInteriorTowardOverworld(bridge, pos);
        return;
      }
      this.patrolWildTiles(bridge, pos, goal.zone.overworldWaypoint, true);
      return;
    }

    // Interior dungeon zone (Viridian Forest, Mt. Moon, Rock Tunnel, Safari Zone, Cerulean Cave, etc.)
    if (currentMapId !== goal.zone.mapId) {
      this.navigateToDestination(
        bridge,
        currentMapId,
        pos,
        goal.zone.mapId,
        goal.zone.overworldWaypoint,
        [],
      );
      return;
    }
    this.patrolWildTiles(bridge, pos, pos, false);
  }

  private patrolWildTiles(
    bridge: AutoplaySceneBridge,
    pos: { x: number; y: number },
    targetWaypoint: { x: number; y: number },
    isOverworldZone: boolean,
  ): void {
    if (isOverworldZone) {
      const dist = Math.abs(pos.x - targetWaypoint.x) + Math.abs(pos.y - targetWaypoint.y);
      if (dist > 18) {
        const routed = this.resolveOverworldCorridor(
          pos,
          targetWaypoint,
          UNIFIED_OVERWORLD_MAP_ID,
        );
        if (routed.warpMapId && !isOverworldMap(routed.warpMapId)) {
          const corridorWarp = this.findNearestWarpToMap(bridge.getWarps(), routed.warpMapId, pos);
          if (corridorWarp && Math.abs(corridorWarp.x - pos.x) + Math.abs(corridorWarp.y - pos.y) <= 18) {
            bridge.activateWarp(corridorWarp);
            return;
          }
        }
        this.walkTowardWaypoint(bridge, pos, routed.waypoint);
        return;
      }
    }

    // Prefer tall grass tiles when present, otherwise any walkable dungeon floor tile
    const grassTiles = bridge
      .getTiles()
      .filter(
        (t) =>
          t.collisionType === 1 &&
          t.rawFootTileId === 0x52 &&
          (t.x !== pos.x || t.y !== pos.y) &&
          Math.abs(t.x - pos.x) + Math.abs(t.y - pos.y) <= 20,
      );
    if (grassTiles.length > 0) {
      grassTiles.sort(
        (a, b) =>
          Math.abs(a.x - pos.x) +
          Math.abs(a.y - pos.y) -
          (Math.abs(b.x - pos.x) + Math.abs(b.y - pos.y)),
      );
      const idx = this.grindFlip ? Math.min(2, grassTiles.length - 1) : 0;
      this.grindFlip = !this.grindFlip;
      bridge.walkToTile(grassTiles[idx].x, grassTiles[idx].y);
      return;
    }

    // Caves / dungeons without grass tiles trigger encounters on any walkable floor tile
    const walkable = bridge
      .getTiles()
      .filter(
        (t) =>
          t.collisionType === 1 &&
          (t.x !== pos.x || t.y !== pos.y) &&
          Math.abs(t.x - pos.x) + Math.abs(t.y - pos.y) <= 4,
      );
    if (walkable.length > 0) {
      const idx = this.grindFlip ? Math.min(1, walkable.length - 1) : 0;
      this.grindFlip = !this.grindFlip;
      bridge.walkToTile(walkable[idx].x, walkable[idx].y);
      return;
    }

    const dx = this.grindFlip ? 1 : -1;
    this.grindFlip = !this.grindFlip;
    bridge.walkToTile(pos.x + dx, pos.y);
  }

  private needsShopping(items: readonly import("@/stores/CQInventoryStore").CQInventoryItem[], money: number): boolean {
    const { settings } = useAutoplayStore.getState();
    if (money < settings.shoppingReserveMoney + 300) return false;
    const balls = this.countItemsByType(items, ITEM_TYPE_POKEBALL);
    const meds = this.countHealingItems(items);
    return balls < Math.min(3, settings.targetPokeballs) || meds < Math.min(2, settings.targetPotions);
  }

  private needsGrinding(
    party: readonly import("@/net/generated/world_api").PokemonDTO[],
    milestone: KantoMilestone,
  ): boolean {
    if (party.length === 0 || milestone.targetLevel <= 8) return false;
    const maxLevel = Math.max(...party.map((p) => p.level));
    return maxLevel + GRIND_MARGIN_LEVELS < milestone.targetLevel;
  }

  private performGrindStep(
    bridge: AutoplaySceneBridge,
    currentMapId: number,
    pos: { x: number; y: number },
    milestone: KantoMilestone,
  ): void {
    if (!isOverworldMap(currentMapId)) {
      this.exitInteriorTowardOverworld(bridge, pos);
      return;
    }
    const distToGrind =
      Math.abs(pos.x - milestone.grindAreaOverworld.x) +
      Math.abs(pos.y - milestone.grindAreaOverworld.y);
    if (distToGrind > 18) {
      const routed = this.resolveOverworldCorridor(
        pos,
        milestone.grindAreaOverworld,
        UNIFIED_OVERWORLD_MAP_ID,
      );
      if (routed.warpMapId && !isOverworldMap(routed.warpMapId)) {
        const corridorWarp = this.findNearestWarpToMap(bridge.getWarps(), routed.warpMapId, pos);
        if (corridorWarp && Math.abs(corridorWarp.x - pos.x) + Math.abs(corridorWarp.y - pos.y) <= 18) {
          bridge.activateWarp(corridorWarp);
          return;
        }
      }
      this.walkTowardWaypoint(bridge, pos, routed.waypoint);
      return;
    }

    const grassTiles = bridge
      .getTiles()
      .filter(
        (t) =>
          t.collisionType === 1 &&
          t.rawFootTileId === 0x52 &&
          (t.x !== pos.x || t.y !== pos.y) &&
          Math.abs(t.x - pos.x) + Math.abs(t.y - pos.y) <= 20,
      );
    if (grassTiles.length > 0) {
      grassTiles.sort(
        (a, b) =>
          Math.abs(a.x - pos.x) +
          Math.abs(a.y - pos.y) -
          (Math.abs(b.x - pos.x) + Math.abs(b.y - pos.y)),
      );
      const idx = this.grindFlip ? Math.min(2, grassTiles.length - 1) : 0;
      this.grindFlip = !this.grindFlip;
      bridge.walkToTile(grassTiles[idx].x, grassTiles[idx].y);
      return;
    }
    // Fallback patrol around grindAreaOverworld if no grass tile is loaded yet
    this.grindFlip = !this.grindFlip;
    const patrolX = milestone.grindAreaOverworld.x + (this.grindFlip ? 2 : -2);
    const patrolY = milestone.grindAreaOverworld.y;
    this.walkTowardWaypoint(bridge, pos, { x: patrolX, y: patrolY });
  }

  private resolveOverworldCorridor(
    pos: { x: number; y: number },
    waypoint: OverworldPoint,
    targetMapId: number,
  ): { warpMapId?: number; waypoint: OverworldPoint } {
    // Viridian City going south -> walk west along main street (y=-48) past Poké Center, then south at x=11
    if (pos.x >= -2 && pos.x <= 26 && pos.y <= -40 && pos.y >= -72 && waypoint.y > -35) {
      if (pos.x > 14 || pos.x < 8) {
        return { waypoint: { x: 11, y: -48 } };
      }
      return { waypoint: { x: 11, y: -34 } };
    }

    // Route 1 going north: stay in the eastern/central corridor to thread all one-way ledges cleanly
    if (pos.x >= -2 && pos.x <= 24 && pos.y <= 0 && pos.y >= -38 && waypoint.y < -40) {
      if (pos.x < 10 && pos.y > -16) return { waypoint: { x: 14, y: pos.y + 2 } };
      if (pos.y > -8) return { waypoint: { x: 13, y: -10 } };
      if (pos.y > -18) return { waypoint: { x: 15, y: -19 } };
      if (pos.y > -30) return { waypoint: { x: 14, y: -32 } };
      return { waypoint: { x: 11, y: -42 } };
    }

    // Viridian City <-> Pewter City: must pass through Viridian Forest (50 -> 51 -> 47)
    if (pos.x < 70 && pos.y > -115 && waypoint.y <= -130 && waypoint.x < 90) {
      return { warpMapId: 50, waypoint: { x: 3, y: -101 } };
    }
    if (pos.x < 70 && pos.y <= -130 && waypoint.y > -115 && waypoint.x < 90) {
      return { warpMapId: 47, waypoint: { x: 3, y: -133 } };
    }

    // Pewter City -> Cerulean City: must pass through Mt. Moon (59 -> 60 -> 61)
    if (pos.x < 105 && pos.y <= -130 && waypoint.x >= 130) {
      return { warpMapId: 59, waypoint: { x: 98, y: -185 } };
    }

    // Cerulean City -> Vermilion City: Underground Path 5-6 (71 -> 119 -> 74)
    if (pos.y < -125 && pos.x >= 150 && pos.x <= 230 && waypoint.y >= -80 && waypoint.x >= 150 && waypoint.x <= 230) {
      return { warpMapId: 71, waypoint: { x: 197, y: -135 } };
    }

    // Cerulean City -> Lavender Town: Rock Tunnel (82 -> 232 -> 82)
    if (pos.y < -145 && pos.x >= 160 && waypoint.x >= 250 && waypoint.y >= -135) {
      return { warpMapId: 82, waypoint: { x: 278, y: -173 } };
    }

    // Lavender Town -> Celadon City: Underground Path 8-7 (80 -> 121 -> 77)
    if (pos.x >= 220 && pos.y >= -135 && pos.y <= -90 && waypoint.x <= 155 && waypoint.y >= -135 && waypoint.y <= -85) {
      return { warpMapId: 80, waypoint: { x: 223, y: -115 } };
    }

    // Viridian -> Indigo Plateau: Victory Road (108 -> 194 -> 198)
    if (pos.y > -185 && waypoint.y <= -200 && waypoint.x <= -20) {
      return { warpMapId: 108, waypoint: { x: -46, y: -177 } };
    }

    return { warpMapId: targetMapId, waypoint };
  }

  private resolveTransitInteriorTarget(
    currentMapId: number,
    waypoint: OverworldPoint,
  ): number | null {
    // Viridian Forest corridor (50 <-> 51 <-> 47)
    if (currentMapId === 50 || currentMapId === 51 || currentMapId === 47) {
      if (waypoint.y <= -130) {
        return currentMapId === 47 ? UNIFIED_OVERWORLD_MAP_ID : 47;
      }
      return currentMapId === 50 ? UNIFIED_OVERWORLD_MAP_ID : 50;
    }
    // Underground Path 5-6 (71 <-> 119 <-> 74)
    if (currentMapId === 71 || currentMapId === 119 || currentMapId === 74) {
      if (waypoint.y >= -85) {
        return currentMapId === 74 ? UNIFIED_OVERWORLD_MAP_ID : 74;
      }
      return currentMapId === 71 ? UNIFIED_OVERWORLD_MAP_ID : 71;
    }
    // Underground Path 8-7 (80 <-> 121 <-> 77)
    if (currentMapId === 80 || currentMapId === 121 || currentMapId === 77) {
      if (waypoint.x <= 170) {
        return currentMapId === 77 ? UNIFIED_OVERWORLD_MAP_ID : 77;
      }
      return currentMapId === 80 ? UNIFIED_OVERWORLD_MAP_ID : 80;
    }
    // Mt. Moon (59 -> 60 -> 61 -> overworld)
    if (currentMapId === 59 || currentMapId === 60 || currentMapId === 61) {
      if (waypoint.x >= 130) {
        return currentMapId === 61 ? UNIFIED_OVERWORLD_MAP_ID : 61;
      }
      return currentMapId === 59 ? UNIFIED_OVERWORLD_MAP_ID : 59;
    }
    // Victory Road (108 -> 194 -> 198 -> overworld)
    if (currentMapId === 108 || currentMapId === 194 || currentMapId === 198) {
      if (waypoint.y <= -200) {
        return currentMapId === 198 ? UNIFIED_OVERWORLD_MAP_ID : 198;
      }
      return currentMapId === 108 ? UNIFIED_OVERWORLD_MAP_ID : 108;
    }
    return null;
  }

  private navigateToDestination(
    bridge: AutoplaySceneBridge,
    currentMapId: number,
    pos: { x: number; y: number },
    targetMapId: number,
    overworldWaypoint: OverworldPoint,
    actorHints: readonly string[],
  ): void {
    // Already on the target map -> interact with target actor or walk toward target area
    if (currentMapId === targetMapId) {
      const targetActor = this.findMatchingActor(bridge.getActors(), actorHints, pos);
      if (targetActor) {
        bridge.interactWithActor(targetActor);
        return;
      }
      if (isOverworldMap(targetMapId)) {
        const routed = this.resolveOverworldCorridor(pos, overworldWaypoint, targetMapId);
        if (routed.warpMapId && routed.warpMapId !== targetMapId) {
          const corridorWarp = this.findNearestWarpToMap(bridge.getWarps(), routed.warpMapId, pos);
          if (corridorWarp && Math.abs(corridorWarp.x - pos.x) + Math.abs(corridorWarp.y - pos.y) <= 18) {
            bridge.activateWarp(corridorWarp);
            return;
          }
        }
        this.walkTowardWaypoint(bridge, pos, routed.waypoint);
      } else {
        const nextWarp = this.pickInteriorProgressionWarp(bridge.getWarps(), targetMapId, pos);
        if (nextWarp) {
          bridge.activateWarp(nextWarp);
        }
      }
      return;
    }

    // On overworld heading into an interior -> route through corridors if needed, then enter door
    if (isOverworldMap(currentMapId)) {
      const routed = this.resolveOverworldCorridor(pos, overworldWaypoint, targetMapId);
      const desiredWarpMap = routed.warpMapId ?? targetMapId;
      const matchingWarp = this.findNearestWarpToMap(bridge.getWarps(), desiredWarpMap, pos);
      if (matchingWarp) {
        const dist = Math.abs(matchingWarp.x - pos.x) + Math.abs(matchingWarp.y - pos.y);
        if (dist <= 18) {
          bridge.activateWarp(matchingWarp);
          return;
        }
        this.walkTowardWaypoint(bridge, pos, { x: matchingWarp.x, y: matchingWarp.y });
        return;
      }
      this.walkTowardWaypoint(bridge, pos, routed.waypoint);
      return;
    }

    // Inside a transit corridor (Viridian Forest, Mt. Moon, Underground Path, Victory Road)
    const transitGoal = this.resolveTransitInteriorTarget(currentMapId, overworldWaypoint);
    const effectiveGoal = transitGoal ?? targetMapId;

    // Inside a different interior -> use real warp graph BFS to pick next hop
    const directWarp = this.findNearestWarpToMap(bridge.getWarps(), effectiveGoal, pos);
    if (directWarp) {
      bridge.activateWarp(directWarp);
      return;
    }

    const nextGraphMap = findNextInteriorMapStep(currentMapId, effectiveGoal);
    if (nextGraphMap !== null) {
      const hopWarp = this.findNearestWarpToMap(bridge.getWarps(), nextGraphMap, pos);
      if (hopWarp) {
        bridge.activateWarp(hopWarp);
        return;
      }
    }

    this.exitInteriorTowardOverworld(bridge, pos);
  }

  private exitInteriorTowardOverworld(
    bridge: AutoplaySceneBridge,
    pos: { x: number; y: number },
  ): void {
    const warps = bridge.getWarps();
    if (warps.length === 0) return;
    const currentMapId = bridge.getCurrentMapId();
    const toOverworld = warps.filter(
      (w) => w.destinationMapId === UNIFIED_OVERWORLD_MAP_ID || (w.destinationMapId ?? -1) <= 36,
    );
    if (toOverworld.length > 0) {
      const chosen = [...toOverworld].sort(
        (a, b) =>
          Math.abs(a.x - pos.x) +
          Math.abs(a.y - pos.y) -
          (Math.abs(b.x - pos.x) + Math.abs(b.y - pos.y)),
      )[0];
      if (chosen) {
        bridge.activateWarp(chosen);
        return;
      }
    }
    const nextStepOut = findNextInteriorMapStep(currentMapId, UNIFIED_OVERWORLD_MAP_ID);
    if (nextStepOut !== null) {
      const hopWarp = this.findNearestWarpToMap(warps, nextStepOut, pos);
      if (hopWarp) {
        bridge.activateWarp(hopWarp);
        return;
      }
    }
    const chosen = [...warps].sort(
      (a, b) =>
        Math.abs(a.x - pos.x) +
        Math.abs(a.y - pos.y) -
        (Math.abs(b.x - pos.x) + Math.abs(b.y - pos.y)),
    )[0];
    if (chosen) {
      bridge.activateWarp(chosen);
    }
  }

  private walkTowardWaypoint(
    bridge: AutoplaySceneBridge,
    pos: { x: number; y: number },
    target: OverworldPoint,
  ): void {
    let dx = target.x - pos.x;
    let dy = target.y - pos.y;
    const dist = Math.abs(dx) + Math.abs(dy);
    if (dist === 0) return;

    // Step in manageable chunks (~12 tiles) so local chunk pathfinding stays fast
    const maxStep = 12;
    let nextX = target.x;
    let nextY = target.y;
    if (dist > maxStep) {
      const scale = maxStep / dist;
      nextX = Math.round(pos.x + dx * scale);
      nextY = Math.round(pos.y + dy * scale);
    }

    // Anti-stuck watchdog: escalate detour radius if blocked for 3+ ticks
    if (this.stuckTicks >= 3) {
      const offsets = [
        [-4, 0],
        [4, 0],
        [0, -4],
        [0, 4],
        [-8, -4],
        [8, -4],
        [-8, 4],
        [8, 4],
        [-12, 0],
        [12, 0],
        [0, -12],
        [0, 12],
      ];
      const [ox, oy] = offsets[(this.stuckTicks - 3) % offsets.length];
      nextX = pos.x + ox;
      nextY = pos.y + oy;
    }

    bridge.walkToTile(nextX, nextY);
  }

  private getStarterActorHints(): readonly string[] {
    const pref = useAutoplayStore.getState().settings.starterChoice;
    if (pref === "random") {
      if (!this.pickedStarter) {
        const pool: Array<"bulbasaur" | "charmander" | "squirtle"> = [
          "bulbasaur",
          "charmander",
          "squirtle",
        ];
        this.pickedStarter = pool[Math.floor(Math.random() * pool.length)];
      }
      return [this.pickedStarter.toUpperCase(), "POKE_BALL", "OAK"];
    }
    return [pref.toUpperCase(), "POKE_BALL", "OAK"];
  }

  private findMatchingActor(
    actors: readonly PhaserActor[],
    hints: readonly string[],
    pos: { x: number; y: number },
  ): PhaserActor | null {
    if (hints.length === 0) return null;
    for (const hint of hints) {
      const upper = hint.toUpperCase();
      const matches = actors.filter(
        (a) =>
          a.objectType !== "player" &&
          ((a.name ?? "").toUpperCase().includes(upper) ||
            (a.spriteName ?? "").toUpperCase().includes(upper) ||
            (a.text ?? "").toUpperCase().includes(upper)),
      );
      if (matches.length > 0) {
        matches.sort(
          (a, b) =>
            Math.abs((a.x ?? 0) - pos.x) +
            Math.abs((a.y ?? 0) - pos.y) -
            (Math.abs((b.x ?? 0) - pos.x) + Math.abs((b.y ?? 0) - pos.y)),
        );
        return matches[0];
      }
    }
    return null;
  }

  private findNearbyItemActor(
    actors: readonly PhaserActor[],
    pos: { x: number; y: number },
    maxDist: number,
  ): PhaserActor | null {
    const items = actors.filter(
      (a) =>
        a.objectType === "item" &&
        Math.abs((a.x ?? 0) - pos.x) + Math.abs((a.y ?? 0) - pos.y) <= maxDist,
    );
    if (items.length === 0) return null;
    items.sort(
      (a, b) =>
        Math.abs((a.x ?? 0) - pos.x) +
        Math.abs((a.y ?? 0) - pos.y) -
        (Math.abs((b.x ?? 0) - pos.x) + Math.abs((b.y ?? 0) - pos.y)),
    );
    return items[0];
  }

  private findNearestWarpToMap(
    warps: readonly PhaserWarp[],
    targetMapId: number,
    pos: { x: number; y: number },
  ): PhaserWarp | null {
    const matches = warps.filter((w) => w.destinationMapId === targetMapId);
    if (matches.length === 0) return null;
    matches.sort(
      (a, b) =>
        Math.abs(a.x - pos.x) +
        Math.abs(a.y - pos.y) -
        (Math.abs(b.x - pos.x) + Math.abs(b.y - pos.y)),
    );
    return matches[0];
  }

  private pickInteriorProgressionWarp(
    warps: readonly PhaserWarp[],
    currentMapId: number,
    pos: { x: number; y: number },
  ): PhaserWarp | null {
    const nonOverworld = warps.filter(
      (w) =>
        w.destinationMapId !== undefined &&
        w.destinationMapId !== null &&
        w.destinationMapId !== UNIFIED_OVERWORLD_MAP_ID &&
        w.destinationMapId !== currentMapId &&
        w.destinationMapId > 36,
    );
    if (nonOverworld.length === 0) return null;
    nonOverworld.sort(
      (a, b) =>
        Math.abs(a.x - pos.x) +
        Math.abs(a.y - pos.y) -
        (Math.abs(b.x - pos.x) + Math.abs(b.y - pos.y)),
    );
    return nonOverworld[0];
  }

  private getOwnedSpeciesSet(): Set<number> {
    const owned = new Set<number>();
    const statusMap = usePokedexStore.getState().statusMap;
    statusMap.forEach((status, id) => {
      if (status.caught) owned.add(id);
    });
    for (const p of usePokemonPartyStore.getState().party) {
      owned.add(p.id);
    }
    return owned;
  }

  private countItemsByType(
    items: readonly import("@/stores/CQInventoryStore").CQInventoryItem[],
    itemType: number,
  ): number {
    return items
      .filter((i) => i.item?.itemType === itemType)
      .reduce((sum, i) => sum + (i.instance?.quantity ?? 0), 0);
  }

  private countHealingItems(
    items: readonly import("@/stores/CQInventoryStore").CQInventoryItem[],
  ): number {
    return items
      .filter(
        (i) =>
          i.item?.itemType === ITEM_TYPE_MEDICINE &&
          (i.item?.name ?? "").toUpperCase().includes("POTION"),
      )
      .reduce((sum, i) => sum + (i.instance?.quantity ?? 0), 0);
  }
}

export const autoplayController = new AutoplayControllerImpl();
export { TILE_SIZE, KANTO_MILESTONES };
