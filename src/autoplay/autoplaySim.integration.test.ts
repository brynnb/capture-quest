// @vitest-environment node
import "./nodeWindowShim";
/**
 * Fast-forward headless Autoplay simulation against the real local Go server.
 * Run with:
 *   RUN_AUTOPLAY_SIM=1 VITE_API_HOST=127.0.0.1 VITE_API_PORT=18088 VITE_FORCE_WEBSOCKET=true VITE_LOCAL_DEV=true \
 *   npx vitest run src/autoplay/autoplaySim.integration.test.ts --reporter=verbose
 */
import { describe, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { WorldSocket } from "@/net";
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
import { autoplayController, type AutoplaySceneBridge } from "@/autoplay/AutoplayController";
import useAutoplayStore from "@/stores/AutoplayStore";
import usePokemonDialogueStore from "@/stores/PokemonDialogueStore";
import usePokeBattleStore from "@/stores/PokeBattleStore";
import usePokemonPartyStore from "@/stores/PokemonPartyStore";
import useGameStatusStore from "@/stores/GameStatusStore";
import useGameScreenStore from "@/stores/GameScreenStore";
import type { PhaserActor, PhaserTile, PhaserWarp } from "@/net/generated/world_api";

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

describe.skipIf(!process.env.RUN_AUTOPLAY_SIM)("Autoplay fast-forward server simulation", () => {
  it("runs Autoplay from Pallet Town against the real Go server", async () => {
    NetworkBridge.initialize();

    const guestToken = randomUUID();
    const letters = "lmnpqrstvwxyz";
    const trainerName =
      "Sim" +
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
    const faction = staticData.factions[0];
    const cls = staticData.classes[0];

    const created = await createCharacter({
      name: trainerName,
      rivalName: "Blue",
      factionId: faction?.id ?? 1,
      charClass: cls?.id ?? 1,
      homeTownMapId: startCity?.mapId ?? 0,
      gender: 0,
      tutorial: 0,
    });
    expect(created).toBe(true);

    const entered = await enterWorld(trainerName);
    expect(entered).toBe(true);
    useGameScreenStore.getState().setScreen("game");

    await sleep(250);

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
    const log: string[] = [];

    const rebuildTileMap = (nextTiles: PhaserTile[]) => {
      tiles = nextTiles;
      tileMap = new Map();
      for (const t of tiles) {
        tileMap.set(`${t.x},${t.y}`, t);
      }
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
      if (mapMeta?.name) {
        PhaserNet.requestMapScripts(mapMeta.name);
      }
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
      if (pos.mapId !== currentMapId) {
        await loadCurrentMap(pos.mapId, playerPos);
      } else {
        actors = await mapDataService.fetchActors(currentMapId);
      }
    });
    const unsubInventoryScene = bindInventoryScene();

    const unsubActorUpdate = PhaserNet.onActorUpdate((updated) => {
      if (updated.mapId !== currentMapId) return;
      const idx = actors.findIndex((a) => a.id === updated.id);
      if (idx >= 0) actors[idx] = updated;
      else actors.push(updated);
    });
    const unsubTrainerEncounter = PhaserNet.onTrainerEncounter((enc) => {
        const actorId = (enc as { trainerActorId?: number; actorId?: number }).trainerActorId ?? (enc as { actorId?: number }).actorId;
        if (actorId) PhaserNet.sendTrainerBattleStart(actorId);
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
        if (pos.mapId !== currentMapId) {
          await loadCurrentMap(pos.mapId, playerPos);
        } else {
          actors = await mapDataService.fetchActors(currentMapId);
        }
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

      const startKey = `${playerPos.x},${playerPos.y}`;
      const queue: Array<{ x: number; y: number; firstDir: "UP" | "DOWN" | "LEFT" | "RIGHT" | null }> = [
        { x: playerPos.x, y: playerPos.y, firstDir: null },
      ];
      const visited = new Set<string>([startKey]);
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
            if (isTileWalkable(tileMap.get(key), d.name) && !blockedActors.has(key)) {
              return firstDir;
            }
            if (cur.firstDir) return cur.firstDir;
            return null;
          }

          const tile = tileMap.get(key);
          if (!isTileWalkable(tile, d.name)) continue;
          if (blockedActors.has(key)) continue;

          visited.add(key);
          const dist = Math.abs(nx - tx) + Math.abs(ny - ty);
          if (!bestFallback || dist < bestFallback.dist) {
            bestFallback = { dir: firstDir, dist };
          }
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
          if (stepRes.mapId !== currentMapId) {
            await loadCurrentMap(stepRes.mapId, playerPos);
          }
        } else if (stepRes.stepToken) {
          const comp = await completePlayerStep(stepRes.stepToken);
          playerPos = { x: comp.x, y: comp.y };
          if (comp.mapId !== currentMapId) {
            await loadCurrentMap(comp.mapId, playerPos);
          }
        }
        const steppedWarp = warps.find((w) => w.x === playerPos.x && w.y === playerPos.y);
        if (steppedWarp && steppedWarp.warpType === "carpet") {
          const warpDir = steppedWarp.warpDirection?.trim().toUpperCase();
          if (!warpDir || warpDir === direction) {
            await doActivateWarp(steppedWarp, direction);
          }
        }
      } catch {
        try {
          const pos = await readOwnedPlayerPosition();
          playerPos = { x: pos.x, y: pos.y };
          if (pos.mapId !== currentMapId) {
            await loadCurrentMap(pos.mapId, playerPos);
          }
        } catch {
          // Ignore transient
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
      const requiredDist = isCarpetOrWalkable ? 0 : 1;
      if (dist > requiredDist) {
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
      } catch (err) {
        log.push(`[warp-err] map=${currentMapId} warp=${warp.id}@(${warp.x},${warp.y}) dir=${direction}: ${String(err)}`);
        const pos = await readOwnedPlayerPosition();
        playerPos = { x: pos.x, y: pos.y };
        if (pos.mapId !== currentMapId) {
          await loadCurrentMap(pos.mapId, playerPos);
        }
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
          const started = await PhaserNet.tryScriptedEventInteraction(actor.id);
          if (started) return;
          await PhaserNet.sendCQMerchantOpen(actor.id);
          return;
        }
        const started = await PhaserNet.tryScriptedEventInteraction(actor.id);
        if (started) return;

        if (actor.trainerClass && actor.trainerPartyIndex !== undefined) {
          const trainer = await readTrainerInteraction(actor.id);
          if (trainer?.success) {
            const lines = trainer.dialogue ? parseDialogueText(trainer.dialogue) : [];
            const startBattle = () => {
              if (trainer.shouldBattle) PhaserNet.sendTrainerBattleStart(actor.id);
            };
            if (lines.length > 0) {
              usePokemonDialogueStore.getState().openDialogue(lines, null, actor.id, startBattle);
            } else {
              startBattle();
            }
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
        // Ignore transient interaction rejections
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
      catchRule: "unowned",
      pauseOnManualInput: false,
    });
    useAutoplayStore.getState().setEnabled(true);

    let lastMilestone = "";
    let lastMap = -1;
    let lastStatus = "";
    let battlesSeen = 0;
    let wasInBattle = false;
    let anchorPos = { map: -1, x: 0, y: 0, tick: 0 };
    const maxTicks = 12000;
    const startTime = Date.now();

    for (let tick = 0; tick < maxTicks; tick++) {
      if (Date.now() - startTime > 140_000) {
        log.push(`[t=${tick}] Time budget (90s) reached`);
        break;
      }

      await autoplayController.runTickForSimulation();
      if (pendingAction) {
        await pendingAction;
      } else {
        await sleep(5);
      }

      // Stall detector: if stuck near same spot (outside battle/cutscene) for 90 ticks, dump diagnostics & stop
      const battleNow = usePokeBattleStore.getState();
      const dlgNow = usePokemonDialogueStore.getState();
      if (!battleNow.isInBattle && !dlgNow.isOpen && !cutsceneInputLocked) {
        if (
          currentMapId !== anchorPos.map ||
          Math.abs(playerPos.x - anchorPos.x) + Math.abs(playerPos.y - anchorPos.y) > 3
        ) {
          anchorPos = { map: currentMapId, x: playerPos.x, y: playerPos.y, tick };
        } else if (tick - anchorPos.tick >= 90) {
          const apNow = useAutoplayStore.getState();
          const nearWarps = warps
            .map((w) => ({ id: w.id, x: w.x, y: w.y, dest: w.destinationMapId, type: w.warpType, dir: w.warpDirection, d: Math.abs(w.x - playerPos.x) + Math.abs(w.y - playerPos.y) }))
            .sort((a, b) => a.d - b.d)
            .slice(0, 6);
          const nearActors = actors
            .filter((a) => a.objectType !== "player")
            .map((a) => ({ id: a.id, name: a.name, sprite: a.spriteName, text: a.text, x: a.x, y: a.y, d: Math.abs((a.x ?? 0) - playerPos.x) + Math.abs((a.y ?? 0) - playerPos.y) }))
            .sort((a, b) => a.d - b.d)
            .slice(0, 6);
          log.push(`[t=${tick}] STALL DETECTED at map=${currentMapId} (${playerPos.x},${playerPos.y}) milestone=${apNow.currentMilestoneId} status="${apNow.statusText}"`);
          log.push(`  nearWarps=${JSON.stringify(nearWarps)}`);
          log.push(`  nearActors=${JSON.stringify(nearActors)}`);
          break;
        }
      } else {
        anchorPos = { map: currentMapId, x: playerPos.x, y: playerPos.y, tick };
      }

      const ap = useAutoplayStore.getState();
      const battle = usePokeBattleStore.getState();
      const party = usePokemonPartyStore.getState().party;
      
      if (battle.isInBattle && !wasInBattle) {
        wasInBattle = true;
        battlesSeen++;
        log.push(
          `[t=${tick}] Battle #${battlesSeen} started vs ${battle.enemyPokemon?.name ?? "unknown"} (Lv${battle.enemyPokemon?.level ?? "?"})`,
        );
      } else if (!battle.isInBattle && wasInBattle) {
        wasInBattle = false;
        log.push(
          `[t=${tick}] Battle #${battlesSeen} ended | Party: ${party.map((p) => `${p.name} Lv${p.level}`).join(", ")}`,
        );
      }

      if (currentMapId !== lastMap) {
        lastMap = currentMapId;
        log.push(`[t=${tick}] Map -> ${currentMapId} at (${playerPos.x},${playerPos.y})`);
      }

      if (ap.currentMilestoneId !== lastMilestone) {
        lastMilestone = ap.currentMilestoneId ?? "";
        log.push(
          `[t=${tick}] Milestone ${ap.completedMilestones}/${ap.totalMilestones}: ${ap.currentMilestoneTitle} | Party=${party.length}`,
        );
      }

      if (ap.statusText !== lastStatus && tick % 25 === 0) {
        lastStatus = ap.statusText;
        log.push(`[t=${tick}] Status: ${ap.statusText} @ map=${currentMapId} (${playerPos.x},${playerPos.y})`);
      }
    }

    const finalAp = useAutoplayStore.getState();
    const finalParty = usePokemonPartyStore.getState().party;
    console.log("\n=== AUTOPLAY SIMULATION LOG ===");
    for (const line of log) console.log(line);
    console.log(
      `=== FINAL: map=${currentMapId} pos=(${playerPos.x},${playerPos.y}) milestones=${finalAp.completedMilestones}/${finalAp.totalMilestones} battles=${battlesSeen} party=${finalParty.map((p) => `${p.name} Lv${p.level}`).join(", ") || "none"} status="${finalAp.statusText}" ===\n`,
    );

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

    expect(log.length).toBeGreaterThan(0);
  }, 160_000);
});
