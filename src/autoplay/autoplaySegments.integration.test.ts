// @vitest-environment node
import "./nodeWindowShim";
/**
 * Segmented storyline Autoplay runner against the real local Go server.
 * Run a specific segment (or run all in parallel via scripts/run-autoplay-segments.mjs):
 *   RUN_AUTOPLAY_SEGMENTS=1 AUTOPLAY_SEGMENT=pewter_brock \
 *   VITE_API_HOST=127.0.0.1 VITE_API_PORT=18088 VITE_FORCE_WEBSOCKET=true VITE_LOCAL_DEV=true \
 *   npx vitest run src/autoplay/autoplaySegments.integration.test.ts
 */
import { describe, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { WorldSocket, OpCodes } from "@/net";
import { NetworkBridge } from "@/net/NetworkBridge";
import { loginGuest, createCharacter, enterWorld } from "@/services/authService";
import { getStaticData } from "@/services/characterService";
import { MapDataService } from "@/phaser-game/services/MapDataService";
import { UNIFIED_OVERWORLD_MAP_ID } from "@/phaser-game/constants";
import * as PhaserNet from "@/phaser-game/services/PhaserNetworkService";
import {
  completePlayerStep,
  readOwnedPlayerPosition,
  requestPlayerStep,
} from "@/phaser-game/services/PlayerMovementService";
import {
  registerCutsceneCallbacks,
  setCutsceneInstantDelays,
  unregisterCutsceneCallbacks,
} from "@/phaser-game/services/CutsceneService";
import {
  fetchDialogueWithBranching,
  parseDialogueText,
} from "@/phaser-game/services/DialogueService";
import { readTrainerInteraction } from "@/phaser-game/services/TrainerInteractionService";
import { bindInventoryScene, sendPickupCommand } from "@/phaser-game/services/InventoryCommandService";
import { bindBattleScene } from "@/phaser-game/services/BattleCommandService";
import {
  applyGameplayResourceSnapshot,
  readCurrentGameplayState,
} from "@/phaser-game/services/GameplayRecoveryService";
import { autoplayController, type AutoplaySceneBridge } from "@/autoplay/AutoplayController";
import useAutoplayStore from "@/stores/AutoplayStore";
import usePlayerCharacterStore from "@/stores/PlayerCharacterStore";
import usePokemonDialogueStore from "@/stores/PokemonDialogueStore";
import usePokeBattleStore from "@/stores/PokeBattleStore";
import useGameStatusStore from "@/stores/GameStatusStore";
import useGameScreenStore from "@/stores/GameScreenStore";
import type { PhaserActor, PhaserTile, PhaserWarp } from "@/net/generated/world_api";

interface SegmentSpec {
  id: string;
  label: string;
  scenarioName: string | null; // null = fresh start in Pallet Town
  grantPowerPokemon?: boolean;
  goalFlags: string[];
  maxTicks: number;
  budgetMs: number;
}

const SEGMENTS: SegmentSpec[] = [
  {
    id: "01_intro_pokedex",
    label: "Ch.1: Pallet Town -> Starter -> Oak's Parcel -> Pokédex",
    scenarioName: null,
    goalFlags: ["EVENT_GOT_POKEDEX"],
    maxTicks: 900,
    budgetMs: 95_000,
  },
  {
    id: "02_pewter_brock",
    label: "Ch.2: Pewter Gym -> Brock (Boulder Badge)",
    scenarioName: "pewter_gym_brock_generated_pre_battle",
    grantPowerPokemon: true,
    goalFlags: ["EVENT_BEAT_BROCK"],
    maxTicks: 400,
    budgetMs: 45_000,
  },
  {
    id: "03_cerulean_misty",
    label: "Ch.3: Cerulean Gym -> Misty (Cascade Badge)",
    scenarioName: "cerulean_gym_guide_before_misty",
    grantPowerPokemon: true,
    goalFlags: ["EVENT_BEAT_MISTY"],
    maxTicks: 400,
    budgetMs: 45_000,
  },
  {
    id: "04_ss_anne_cut",
    label: "Ch.4: S.S. Anne Captain -> HM01 Cut",
    scenarioName: "ss_anne_captain_hm01",
    grantPowerPokemon: true,
    goalFlags: ["EVENT_GOT_HM01"],
    maxTicks: 300,
    budgetMs: 40_000,
  },
  {
    id: "05_celadon_rocket",
    label: "Ch.5: Game Corner Poster -> Rocket Hideout",
    scenarioName: "game_corner_poster_opens_rocket_hideout",
    grantPowerPokemon: true,
    goalFlags: ["EVENT_FOUND_ROCKET_HIDEOUT"],
    maxTicks: 300,
    budgetMs: 40_000,
  },
  {
    id: "06_fuchsia_koga",
    label: "Ch.6: Fuchsia Gym -> Koga (Soul Badge)",
    scenarioName: "fuchsia_gym_guide_before_koga",
    grantPowerPokemon: true,
    goalFlags: ["EVENT_BEAT_KOGA"],
    maxTicks: 500,
    budgetMs: 50_000,
  },
  {
    id: "07_silph_giovanni",
    label: "Ch.7: Silph Co. 11F -> Giovanni",
    scenarioName: "silph_co_11f_giovanni_start",
    grantPowerPokemon: true,
    goalFlags: ["EVENT_BEAT_SILPH_CO_GIOVANNI"],
    maxTicks: 400,
    budgetMs: 45_000,
  },
  {
    id: "08_champion_hof",
    label: "Ch.10: Champion's Room -> Hall of Fame",
    scenarioName: "champions_room_rival_squirtle_start",
    grantPowerPokemon: true,
    goalFlags: ["EVENT_BEAT_CHAMPION_RIVAL", "EVENT_HALL_OF_FAME_DONE"],
    maxTicks: 900,
    budgetMs: 45_000,
  },
];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const DIRS: Array<{ name: "UP" | "DOWN" | "LEFT" | "RIGHT"; dx: number; dy: number }> = [
  { name: "UP", dx: 0, dy: -1 },
  { name: "DOWN", dx: 0, dy: 1 },
  { name: "LEFT", dx: -1, dy: 0 },
  { name: "RIGHT", dx: 1, dy: 0 },
];

function isTileWalkable(tile: PhaserTile | undefined, dir: string): boolean {
  if (!tile) return false;
  if (tile.collisionType === 1) return true;
  if (tile.collisionType === 4 && dir === "DOWN") return true;
  if (tile.collisionType === 5 && dir === "LEFT") return true;
  if (tile.collisionType === 6 && dir === "RIGHT") return true;
  return false;
}

const selectedId = process.env.AUTOPLAY_SEGMENT;
const activeSegments = selectedId
  ? SEGMENTS.filter((s) => s.id === selectedId)
  : SEGMENTS;

describe.skipIf(!process.env.RUN_AUTOPLAY_SEGMENTS)("Autoplay storyline segments", () => {
  for (const seg of activeSegments) {
    it(seg.label, async () => {
      NetworkBridge.initialize();
      const guestToken = randomUUID();
      const letters = "lmnpqrstvwxyz";
      const trainerName =
        "Seg" +
        guestToken
          .replace(/-/g, "")
          .slice(0, 7)
          .split("")
          .map((c) => letters[parseInt(c, 16) % letters.length])
          .join("");

      const loginRes = await loginGuest(guestToken);
      expect(loginRes.status).toBeGreaterThan(0);

      const staticData = await getStaticData();
      const startCity =
        staticData.startCities.find((c) => c.name.toLowerCase().includes("pallet")) ??
        staticData.startCities[0];
      const created = await createCharacter({
        name: trainerName,
        rivalName: "Blue",
        factionId: staticData.factions[0]?.id ?? 1,
        charClass: staticData.classes[0]?.id ?? 1,
        homeTownMapId: startCity?.mapId ?? 0,
        gender: 0,
        tutorial: 0,
      });
      expect(created).toBe(true);
      expect(await enterWorld(trainerName)).toBe(true);
      useGameScreenStore.getState().setScreen("game");
      await sleep(150);

      if (seg.scenarioName) {
        await WorldSocket.sendJsonMessage(OpCodes.DebugSceneJumpRequest, {
          scenarioName: seg.scenarioName,
        });
        await sleep(350);
      }
      if (seg.grantPowerPokemon) {
        await WorldSocket.sendJsonMessage(OpCodes.DebugGivePowerPokemonRequest, {});
        await sleep(250);
      }

      // Sync authoritative server state after jump
      try {
        const snap = await readCurrentGameplayState();
        applyGameplayResourceSnapshot(snap);
        usePlayerCharacterStore.getState().setEventFlags(snap.eventFlags);
      } catch {
        // Ignore if initial sync races
      }

      const mapDataService = new MapDataService();
      let currentMapId = UNIFIED_OVERWORLD_MAP_ID;
      let playerPos = { x: 0, y: 0 };
      let actors: PhaserActor[] = [];
      let warps: PhaserWarp[] = [];
      let tiles: PhaserTile[] = [];
      let tileMap = new Map<string, PhaserTile>();
      let tileBoundsCenter: { x: number; y: number } | null = null;
      let moving = false;
      let cutsceneInputLocked = false;
      let pendingAction: Promise<void> | null = null;

      const rebuildTileMap = (nextTiles: PhaserTile[]) => {
        tiles = nextTiles;
        tileMap = new Map();
        for (const t of tiles) tileMap.set(`${t.x},${t.y}`, t);
      };

      const loadCurrentMap = async (rawMapId: number, pos: { x: number; y: number }) => {
        const mapId = rawMapId >= 0 && rawMapId <= 36 ? UNIFIED_OVERWORLD_MAP_ID : rawMapId;
        currentMapId = mapId;
        useGameStatusStore.getState().setCurrentMap(mapId);
        const [nextActors, nextWarps, nextTiles] = await Promise.all([
          mapDataService.fetchActors(mapId),
          mapDataService.fetchWarps(mapId),
          mapId === UNIFIED_OVERWORLD_MAP_ID
            ? mapDataService.fetchTilesInBounds(mapId, {
                minX: pos.x - 56,
                maxX: pos.x + 56,
                minY: pos.y - 56,
                maxY: pos.y + 56,
              })
            : mapDataService.fetchTiles(mapId),
        ]);
        actors = nextActors;
        warps = nextWarps;
        rebuildTileMap(nextTiles);
        tileBoundsCenter = mapId === UNIFIED_OVERWORLD_MAP_ID ? { ...pos } : null;
        const mapMeta = staticData.maps.find((m) => m.id === mapId);
        if (mapMeta?.name) PhaserNet.requestMapScripts(mapMeta.name);
      };

      const ensureOverworldBounds = async () => {
        if (currentMapId !== UNIFIED_OVERWORLD_MAP_ID) return;
        if (
          tileBoundsCenter &&
          Math.abs(playerPos.x - tileBoundsCenter.x) < 42 &&
          Math.abs(playerPos.y - tileBoundsCenter.y) < 42
        ) {
          return;
        }
        const nextTiles = await mapDataService.fetchTilesInBounds(currentMapId, {
          minX: playerPos.x - 56,
          maxX: playerPos.x + 56,
          minY: playerPos.y - 56,
          maxY: playerPos.y + 56,
        });
        rebuildTileMap(nextTiles);
        tileBoundsCenter = { ...playerPos };
      };

      const ownedPos = await readOwnedPlayerPosition();
      playerPos = { x: ownedPos.x, y: ownedPos.y };
      await loadCurrentMap(ownedPos.mapId, playerPos);

      const unsubBattleScene = bindBattleScene(async () => {
        const pos = await readOwnedPlayerPosition();
        playerPos = { x: pos.x, y: pos.y };
        if (pos.mapId !== currentMapId) await loadCurrentMap(pos.mapId, playerPos);
        else actors = await mapDataService.fetchActors(currentMapId);
      });
      const unsubInventoryScene = bindInventoryScene();
      const unsubActorUpdate = PhaserNet.onActorUpdate((updated) => {
        if (updated.mapId !== currentMapId) return;
        const idx = actors.findIndex((a) => a.id === updated.id);
        if (idx >= 0) actors[idx] = updated;
        else actors.push(updated);
      });
      const unsubTrainerEncounter = PhaserNet.onTrainerEncounter((enc) => {
        PhaserNet.sendTrainerEncounterReady(enc.trainerActorId, enc.encounterToken);
      });
      const unsubActorDespawn = PhaserNet.onActorDespawn(({ id }) => {
        actors = actors.filter((a) => a.id !== id);
      });

      setCutsceneInstantDelays(true);
      registerCutsceneCallbacks({
        onMove: async () => {},
        onShowActor: () => {},
        onHideActor: () => {},
        onHideObject: (actorId) => {
          actors = actors.filter((a) => a.id !== actorId);
        },
        onFace: () => {},
        onInputLock: (locked) => {
          cutsceneInputLocked = locked;
        },
        onReconcile: async (pos) => {
          playerPos = { x: pos.x, y: pos.y };
          if (pos.mapId !== currentMapId) await loadCurrentMap(pos.mapId, playerPos);
          else actors = await mapDataService.fetchActors(currentMapId);
        },
      });

      const findNextStep = (tx: number, ty: number): "UP" | "DOWN" | "LEFT" | "RIGHT" | null => {
        if (playerPos.x === tx && playerPos.y === ty) return null;
        const blockedActors = new Set<string>();
        for (const a of actors) {
          if (a.mapId === currentMapId && a.objectType !== "player") {
            blockedActors.add(`${a.x},${a.y}`);
          }
        }
        const queue: Array<{ x: number; y: number; firstDir: "UP" | "DOWN" | "LEFT" | "RIGHT" | null }> = [
          { x: playerPos.x, y: playerPos.y, firstDir: null },
        ];
        const visited = new Set<string>([`${playerPos.x},${playerPos.y}`]);
        let bestFallback: { dir: "UP" | "DOWN" | "LEFT" | "RIGHT"; dist: number } | null = null;
        let expanded = 0;
        while (queue.length > 0 && expanded < 4000) {
          const cur = queue.shift()!;
          expanded++;
          for (const d of DIRS) {
            const nx = cur.x + d.dx;
            const ny = cur.y + d.dy;
            const key = `${nx},${ny}`;
            if (visited.has(key)) continue;
            const firstDir = cur.firstDir ?? d.name;
            if (nx === tx && ny === ty) {
              if (isTileWalkable(tileMap.get(key), d.name) && !blockedActors.has(key)) return firstDir;
              if (cur.firstDir) return cur.firstDir;
              return null;
            }
            if (!isTileWalkable(tileMap.get(key), d.name) || blockedActors.has(key)) continue;
            visited.add(key);
            const dist = Math.abs(nx - tx) + Math.abs(ny - ty);
            if (!bestFallback || dist < bestFallback.dist) bestFallback = { dir: firstDir, dist };
            queue.push({ x: nx, y: ny, firstDir });
          }
        }
        return bestFallback?.dir ?? null;
      };

      const doStep = async (direction: "UP" | "DOWN" | "LEFT" | "RIGHT") => {
        if (moving) return;
        moving = true;
        try {
          await ensureOverworldBounds();
          const stepRes = await requestPlayerStep({
            mapId: currentMapId,
            fromX: playerPos.x,
            fromY: playerPos.y,
            direction,
          });
          if (stepRes.committed) {
            playerPos = { x: stepRes.x, y: stepRes.y };
            if (stepRes.mapId !== currentMapId) await loadCurrentMap(stepRes.mapId, playerPos);
          } else if (stepRes.stepToken) {
            const comp = await completePlayerStep(stepRes.stepToken);
            playerPos = { x: comp.x, y: comp.y };
            if (comp.mapId !== currentMapId) await loadCurrentMap(comp.mapId, playerPos);
          }
          const steppedWarp = warps.find((w) => w.x === playerPos.x && w.y === playerPos.y);
          if (steppedWarp && steppedWarp.warpType === "carpet") {
            const warpDir = steppedWarp.warpDirection?.trim().toUpperCase();
            if (!warpDir || warpDir === direction) await doActivateWarp(steppedWarp, direction);
          }
        } catch {
          try {
            const pos = await readOwnedPlayerPosition();
            playerPos = { x: pos.x, y: pos.y };
            if (pos.mapId !== currentMapId) await loadCurrentMap(pos.mapId, playerPos);
          } catch {
            // ignore
          }
        } finally {
          moving = false;
        }
      };

      const doActivateWarp = async (warp: PhaserWarp, dirOverride?: string) => {
        const dist = Math.abs(playerPos.x - warp.x) + Math.abs(playerPos.y - warp.y);
        const warpTile = tileMap.get(`${warp.x},${warp.y}`);
        const isCarpetOrWalkable =
          (warp.warpType ?? "").toLowerCase() === "carpet" ||
          (warpTile && warpTile.collisionType === 1);
        if (dist > (isCarpetOrWalkable ? 0 : 1)) {
          const nextDir = findNextStep(warp.x, warp.y);
          if (nextDir) await doStep(nextDir);
          return;
        }
        const direction =
          dirOverride ||
          (warp.y < playerPos.y
            ? "UP"
            : warp.y > playerPos.y
              ? "DOWN"
              : warp.x < playerPos.x
                ? "LEFT"
                : warp.x > playerPos.x
                  ? "RIGHT"
                  : warp.warpDirection?.trim().toUpperCase() || "UP");
        try {
          const res = await mapDataService.activateWarp(warp.id, direction, "click");
          playerPos = { x: res.x, y: res.y };
          await loadCurrentMap(res.mapId, playerPos);
        } catch {
          const pos = await readOwnedPlayerPosition();
          playerPos = { x: pos.x, y: pos.y };
          if (pos.mapId !== currentMapId) await loadCurrentMap(pos.mapId, playerPos);
        }
      };

      const doInteractActor = async (actor: PhaserActor) => {
        const ax = actor.x ?? playerPos.x;
        const ay = actor.y ?? playerPos.y;
        const dx = ax - playerPos.x;
        const dy = ay - playerPos.y;
        const dist = Math.abs(dx) + Math.abs(dy);
        const canTalkOver =
          dist === 2 &&
          (dx === 0 || dy === 0) &&
          Boolean(tileMap.get(`${playerPos.x + Math.sign(dx)},${playerPos.y + Math.sign(dy)}`)?.talkOverTile);
        if (dist > 1 && !canTalkOver) {
          const nextDir = findNextStep(ax, ay);
          if (nextDir) await doStep(nextDir);
          return;
        }
        try {
          if (actor.spriteName === "SPRITE_CLERK") {
            if (await PhaserNet.tryScriptedEventInteraction(actor.id)) return;
            await PhaserNet.sendCQMerchantOpen(actor.id);
            return;
          }
          if (await PhaserNet.tryScriptedEventInteraction(actor.id)) return;
          if (actor.trainerClass && actor.trainerPartyIndex !== undefined) {
            const trainer = await readTrainerInteraction(actor.id);
            if (trainer?.success) {
              const lines = trainer.dialogue ? parseDialogueText(trainer.dialogue) : [];
              const startBattle = () => {
                if (trainer.shouldBattle) PhaserNet.sendTrainerBattleStart(actor.id);
              };
              if (lines.length > 0) usePokemonDialogueStore.getState().openDialogue(lines, null, actor.id, startBattle);
              else startBattle();
              return;
            }
          }
          if (actor.objectType === "item") {
            await sendPickupCommand(actor.id, async () => {
              actors = await mapDataService.fetchActors(currentMapId);
            });
            return;
          }
          if (!actor.text) return;
          const result = await fetchDialogueWithBranching(actor.text);
          if (result.lines.length === 0) return;
          const speakerName = actor.objectType === "sign" ? null : actor.name || null;
          if (result.hasBranching && result.branchingPrompt) {
            usePokemonDialogueStore.getState().openDialogue(result.lines, speakerName, actor.id, () => {
              usePokemonDialogueStore.getState().showChoice(result.branchingPrompt!, (yes) => {
                PhaserNet.sendDialogueChoice(actor.text!, yes, actor.id);
              });
            });
            return;
          }
          usePokemonDialogueStore.getState().openDialogue(result.lines, speakerName, actor.id);
        } catch {
          // ignore
        }
      };

      const bridge: AutoplaySceneBridge = {
        getCurrentMapId: () => currentMapId,
        getPlayerPosition: () => ({ ...playerPos }),
        getActors: () => actors,
        getWarps: () => warps,
        getTiles: () => tiles,
        isMoving: () => moving || pendingAction !== null,
        isInputFrozen: () => cutsceneInputLocked,
        walkToTile: (tx, ty) => {
          if (pendingAction) return;
          const dir = findNextStep(tx, ty);
          if (!dir) return;
          pendingAction = doStep(dir).finally(() => {
            pendingAction = null;
          });
        },
        interactWithActor: (actor) => {
          if (pendingAction) return;
          pendingAction = doInteractActor(actor).finally(() => {
            pendingAction = null;
          });
        },
        activateWarp: (warp) => {
          if (pendingAction) return;
          pendingAction = doActivateWarp(warp).finally(() => {
            pendingAction = null;
          });
        },
      };

      autoplayController.setSimulationManualClock(true);
      autoplayController.registerSceneBridge(bridge);
      useAutoplayStore.getState().updateSettings({
        speed: "fast",
        starterChoice: "squirtle",
        thoroughness: "speedrun",
        catchRule: "never",
        teamManagement: "auto_balance",
        pauseOnManualInput: false,
      });
      useAutoplayStore.getState().setEnabled(true);

      let goalReached = false;
      const startTime = Date.now();
      let anchor = { map: currentMapId, x: playerPos.x, y: playerPos.y, tick: 0 };
      let stallNote = "";

      for (let tick = 0; tick < seg.maxTicks; tick++) {
        if (Date.now() - startTime > seg.budgetMs) {
          stallNote = `timeout after ${tick} ticks at map=${currentMapId} (${playerPos.x},${playerPos.y})`;
          break;
        }
        await autoplayController.runTickForSimulation();
        if (pendingAction) await pendingAction;
        else await sleep(5);

        const flags = new Set(usePlayerCharacterStore.getState().characterProfile.eventFlags ?? []);
        if (seg.goalFlags.some((f) => flags.has(f))) {
          goalReached = true;
          console.log(`[SEGMENT PASS] ${seg.id} in ${tick} ticks (${((Date.now() - startTime) / 1000).toFixed(1)}s)`);
          break;
        }

        const inBattle = usePokeBattleStore.getState().isInBattle;
        const dlgOpen = usePokemonDialogueStore.getState().isOpen;
        if (!inBattle && !dlgOpen && !cutsceneInputLocked) {
          if (currentMapId !== anchor.map || Math.abs(playerPos.x - anchor.x) + Math.abs(playerPos.y - anchor.y) > 3) {
            anchor = { map: currentMapId, x: playerPos.x, y: playerPos.y, tick };
          } else if (tick - anchor.tick >= 75) {
            const ap = useAutoplayStore.getState();
            stallNote = `STALL at map=${currentMapId} (${playerPos.x},${playerPos.y}) milestone=${ap.currentMilestoneId} status="${ap.statusText}"`;
            break;
          }
        } else {
          anchor = { map: currentMapId, x: playerPos.x, y: playerPos.y, tick };
        }
      }

      if (!goalReached) {
        const ap = useAutoplayStore.getState();
        console.log(`[SEGMENT FAIL] ${seg.id}: ${stallNote || `did not reach ${seg.goalFlags.join("|")}`} | milestone=${ap.currentMilestoneId} status="${ap.statusText}"`);
      }

      useAutoplayStore.getState().setEnabled(false);
      autoplayController.registerSceneBridge(null);
      setCutsceneInstantDelays(false);
      unregisterCutsceneCallbacks();
      unsubActorUpdate();
      unsubActorDespawn();
      unsubTrainerEncounter();
      unsubBattleScene();
      unsubInventoryScene();
      WorldSocket.close(true);

      expect(goalReached, `${seg.id}: ${stallNote}`).toBe(true);
    }, seg.budgetMs + 20_000);
  }
});
