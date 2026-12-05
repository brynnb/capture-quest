import type { PhaserActor, PhaserTile, PhaserWarp } from "@/net/generated/world_api";
import { MAP_IDS } from "./kantoMilestones";

export interface PuzzleSolverContext {
  currentMapId: number;
  pos: { x: number; y: number };
  actors: readonly PhaserActor[];
  warps: readonly PhaserWarp[];
  tiles: readonly PhaserTile[];
  eventFlags: ReadonlySet<string>;
  inventoryItemNames: ReadonlySet<string>;
  walkToTile: (x: number, y: number) => void;
  interactWithActor: (actor: PhaserActor) => void;
  activateWarp: (warp: PhaserWarp) => void;
  setStatus: (text: string) => void;
}

export interface PuzzleSolverState {
  vermilionCheckedCanIds: Set<number>;
  vermilionFirstLockPos: { x: number; y: number } | null;
  mansionToggledSwitchIds: Set<number>;
  silphUnlockedDoorIds: Set<number>;
  victoryRoadStrengthRequested: boolean;
  gameCornerRocketTried: boolean;
}

export function createPuzzleSolverState(): PuzzleSolverState {
  return {
    vermilionCheckedCanIds: new Set(),
    vermilionFirstLockPos: null,
    mansionToggledSwitchIds: new Set(),
    silphUnlockedDoorIds: new Set(),
    victoryRoadStrengthRequested: false,
    gameCornerRocketTried: false,
  };
}

function hasItemCaseInsensitive(items: ReadonlySet<string>, name: string): boolean {
  const target = name.toLowerCase();
  for (const item of items) {
    if (item.toLowerCase() === target) return true;
  }
  return false;
}

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

/**
 * 1. Vermilion Gym (Map 92) — Trash Can Switch Puzzle
 * Finds the first switch across trash cans, then checks orthogonally adjacent cans for the second lock.
 */
function solveVermilionGym(ctx: PuzzleSolverContext, state: PuzzleSolverState): boolean {
  if (ctx.currentMapId !== MAP_IDS.VERMILION_GYM) return false;
  if (
    ctx.eventFlags.has("EVENT_2ND_LOCK_OPENED") ||
    ctx.eventFlags.has("EVENT_BEAT_LT_SURGE")
  ) {
    return false;
  }

  const trashCans = ctx.actors.filter(
    (a) =>
      a.objectType !== "player" &&
      ((a.name ?? "").toUpperCase().includes("TRASH") ||
        (a.text ?? "").toUpperCase().includes("TRASH") ||
        (a.objectType === "sign" && (a.y ?? 0) >= 6 && (a.y ?? 0) <= 13)),
  );
  if (trashCans.length === 0) return false;

  const firstLockOpen = ctx.eventFlags.has("EVENT_1ST_LOCK_OPENED");
  let candidates = trashCans;

  if (firstLockOpen && state.vermilionFirstLockPos) {
    const anchor = state.vermilionFirstLockPos;
    const adjacent = trashCans.filter(
      (c) =>
        !state.vermilionCheckedCanIds.has(c.id) &&
        dist(c.x ?? 0, c.y ?? 0, anchor.x, anchor.y) <= 2,
    );
    if (adjacent.length > 0) {
      candidates = adjacent;
    }
  } else {
    if (!firstLockOpen) {
      state.vermilionFirstLockPos = null;
    }
    const unchecked = trashCans.filter((c) => !state.vermilionCheckedCanIds.has(c.id));
    if (unchecked.length > 0) {
      candidates = unchecked;
    } else {
      state.vermilionCheckedCanIds.clear();
    }
  }

  candidates = [...candidates].sort(
    (a, b) =>
      dist(a.x ?? 0, a.y ?? 0, ctx.pos.x, ctx.pos.y) -
      dist(b.x ?? 0, b.y ?? 0, ctx.pos.x, ctx.pos.y),
  );

  const target = candidates[0];
  if (!target) return false;

  if (dist(target.x ?? 0, target.y ?? 0, ctx.pos.x, ctx.pos.y) <= 1) {
    state.vermilionCheckedCanIds.add(target.id);
    if (!firstLockOpen) {
      state.vermilionFirstLockPos = { x: target.x ?? 0, y: target.y ?? 0 };
    }
  }

  ctx.setStatus(
    firstLockOpen
      ? "Vermilion Gym: finding 2nd trash-can switch"
      : "Vermilion Gym: searching trash cans for 1st switch",
  );
  ctx.interactWithActor(target);
  return true;
}

/**
 * 2. Celadon Game Corner (135) & Rocket Hideout (199–203) — Poster, Lift Key, Door Unlock
 */
function solveRocketHideout(ctx: PuzzleSolverContext, state: PuzzleSolverState): boolean {
  const GAME_CORNER = 135;
  const HIDEOUT_B1F = 199;
  const HIDEOUT_B2F = 200;
  const HIDEOUT_B3F = 201;
  const HIDEOUT_B4F = MAP_IDS.ROCKET_HIDEOUT_B4F; // 202

  if (ctx.eventFlags.has("EVENT_BEAT_ROCKET_HIDEOUT_GIOVANNI")) return false;

  // Step A: In Celadon Game Corner, beat the poster Rocket (if undefeated) and press the poster switch
  if (ctx.currentMapId === GAME_CORNER) {
    if (!ctx.eventFlags.has("EVENT_FOUND_ROCKET_HIDEOUT")) {
      const poster = ctx.actors.find((a) =>
        (a.text ?? "").toUpperCase().includes("GAMECORNER_POSTER"),
      );
      const posterRocket = ctx.actors.find(
        (a) =>
          (a.text ?? "").toUpperCase().includes("GAMECORNER_ROCKET") ||
          (a.spriteName ?? "").toUpperCase().includes("ROCKET"),
      );
      if (
        posterRocket &&
        !state.gameCornerRocketTried &&
        !ctx.eventFlags.has("EVENT_BEAT_GAME_CORNER_ROCKET") &&
        !ctx.eventFlags.has("EVENT_BEAT_ROCKET_HIDEOUT_1_TRAINER_0") &&
        (!poster || dist(posterRocket.x ?? 0, posterRocket.y ?? 0, poster.x ?? 0, poster.y ?? 0) <= 2)
      ) {
        if (dist(posterRocket.x ?? 0, posterRocket.y ?? 0, ctx.pos.x, ctx.pos.y) <= 1) {
          state.gameCornerRocketTried = true;
        }
        ctx.setStatus("Game Corner: battling poster Rocket");
        ctx.interactWithActor(posterRocket);
        return true;
      }
      if (poster) {
        ctx.setStatus("Game Corner: activating secret poster switch");
        ctx.interactWithActor(poster);
        return true;
      }
    }
    const hideoutStairs = ctx.warps.find((w) => w.destinationMapId === HIDEOUT_B1F);
    if (hideoutStairs) {
      ctx.setStatus("Entering Rocket Hideout B1F");
      ctx.activateWarp(hideoutStairs);
      return true;
    }
    return false;
  }

  // Step B: Inside Rocket Hideout B4F — grab Lift Key or defeat Giovanni
  if (ctx.currentMapId === HIDEOUT_B4F) {
    const hasLiftKey = hasItemCaseInsensitive(ctx.inventoryItemNames, "LIFT KEY");
    const liftKeyItem = ctx.actors.find((a) =>
      (a.text ?? "").toUpperCase().includes("LIFT_KEY"),
    );
    if (!hasLiftKey && liftKeyItem) {
      ctx.setStatus("Rocket Hideout B4F: picking up Lift Key");
      ctx.interactWithActor(liftKeyItem);
      return true;
    }
    if (!hasLiftKey) {
      const keyRocket = ctx.actors.find((a) =>
        (a.text ?? "").toUpperCase().includes("ROCKET3"),
      );
      if (keyRocket) {
        ctx.setStatus("Rocket Hideout B4F: battling Lift Key Rocket");
        ctx.interactWithActor(keyRocket);
        return true;
      }
    }
    if (!ctx.eventFlags.has("EVENT_ROCKET_HIDEOUT_4_DOOR_UNLOCKED")) {
      const doorGuard = ctx.actors.find(
        (a) =>
          (a.spriteName ?? "").toUpperCase().includes("ROCKET") &&
          dist(a.x ?? 0, a.y ?? 0, ctx.pos.x, ctx.pos.y) <= 12,
      );
      if (doorGuard) {
        ctx.setStatus("Rocket Hideout B4F: clearing Giovanni's door guards");
        ctx.interactWithActor(doorGuard);
        return true;
      }
    }
  }

  // Step C: On B1F–B3F, step downward toward B4F
  if (
    ctx.currentMapId === HIDEOUT_B1F ||
    ctx.currentMapId === HIDEOUT_B2F ||
    ctx.currentMapId === HIDEOUT_B3F
  ) {
    const nextFloor =
      ctx.currentMapId === HIDEOUT_B1F
        ? HIDEOUT_B2F
        : ctx.currentMapId === HIDEOUT_B2F
          ? HIDEOUT_B3F
          : HIDEOUT_B4F;
    const stair = ctx.warps.find((w) => w.destinationMapId === nextFloor);
    if (stair) {
      ctx.setStatus(`Rocket Hideout: descending to B${nextFloor - 198}F`);
      ctx.activateWarp(stair);
      return true;
    }
  }

  return false;
}

/**
 * 3. Silph Co. (181, 207–213, 233–236) — Card Key (5F) -> Card Key Doors -> Rival (7F) -> Giovanni (11F)
 */
function solveSilphCo(ctx: PuzzleSolverContext, state: PuzzleSolverState): boolean {
  const SILPH_5F = 210;
  const SILPH_7F = 212;
  const SILPH_11F = MAP_IDS.SILPH_CO_11F; // 235
  const isSilphMap =
    ctx.currentMapId === MAP_IDS.SILPH_CO_1F ||
    (ctx.currentMapId >= 207 && ctx.currentMapId <= 213) ||
    (ctx.currentMapId >= 233 && ctx.currentMapId <= 236);

  if (!isSilphMap || ctx.eventFlags.has("EVENT_BEAT_SILPH_CO_GIOVANNI")) return false;

  const hasCardKey = hasItemCaseInsensitive(ctx.inventoryItemNames, "CARD KEY");

  // Unlock any adjacent Card Key door if we have the Card Key
  if (hasCardKey) {
    const lockedDoor = ctx.actors.find(
      (a) =>
        !state.silphUnlockedDoorIds.has(a.id) &&
        ((a.text ?? "").toUpperCase().includes("CARD_KEY") ||
          (a.name ?? "").toUpperCase().includes("DOOR")) &&
        dist(a.x ?? 0, a.y ?? 0, ctx.pos.x, ctx.pos.y) <= 3,
    );
    if (lockedDoor) {
      if (dist(lockedDoor.x ?? 0, lockedDoor.y ?? 0, ctx.pos.x, ctx.pos.y) <= 1) {
        state.silphUnlockedDoorIds.add(lockedDoor.id);
      }
      ctx.setStatus("Silph Co.: unlocking Card Key door");
      ctx.interactWithActor(lockedDoor);
      return true;
    }
  }

  // On 5F without Card Key -> grab Card Key
  if (!hasCardKey && ctx.currentMapId === SILPH_5F) {
    const cardKeyItem = ctx.actors.find((a) =>
      (a.text ?? "").toUpperCase().includes("CARD_KEY"),
    );
    if (cardKeyItem) {
      ctx.setStatus("Silph Co. 5F: picking up Card Key");
      ctx.interactWithActor(cardKeyItem);
      return true;
    }
  }

  // On 7F before Rival -> battle Rival to unlock the teleporter to 11F
  if (ctx.currentMapId === SILPH_7F && !ctx.eventFlags.has("EVENT_BEAT_SILPH_CO_RIVAL")) {
    const rival = ctx.actors.find(
      (a) =>
        (a.spriteName ?? "").toUpperCase().includes("BLUE") ||
        (a.text ?? "").toUpperCase().includes("RIVAL"),
    );
    if (rival) {
      ctx.setStatus("Silph Co. 7F: battling Rival");
      ctx.interactWithActor(rival);
      return true;
    }
  }

  // On 11F -> step onto Giovanni's encounter coord trigger (7, 12) / (6, 13)
  if (ctx.currentMapId === SILPH_11F && !ctx.eventFlags.has("EVENT_BEAT_SILPH_CO_GIOVANNI")) {
    const target = ctx.pos.x === 7 && ctx.pos.y === 12 ? { x: 6, y: 13 } : { x: 7, y: 12 };
    ctx.setStatus("Silph Co. 11F: confronting Giovanni");
    ctx.walkToTile(target.x, target.y);
    return true;
  }

  return false;
}

/**
 * 6. Champion's Room (120) — Step onto Rival entrance coord trigger (3, 7) / (4, 7)
 */
function solveChampionsRoom(ctx: PuzzleSolverContext): boolean {
  if (ctx.currentMapId !== MAP_IDS.CHAMPIONS_ROOM) return false;
  if (
    ctx.eventFlags.has("EVENT_BEAT_CHAMPION_RIVAL") ||
    ctx.eventFlags.has("EVENT_HALL_OF_FAME_DONE")
  ) {
    return false;
  }
  const target = ctx.pos.x === 4 && ctx.pos.y === 7 ? { x: 3, y: 7 } : { x: 4, y: 7 };
  ctx.setStatus("Champion's Room: challenging the Champion");
  ctx.walkToTile(target.x, target.y);
  return true;
}

/**
 * 4. Pokémon Mansion (165, 214, 215, 216) — Statue Switches & Secret Key (B1F)
 */
function solvePokemonMansion(ctx: PuzzleSolverContext, state: PuzzleSolverState): boolean {
  const MANSION_1F = 165;
  const MANSION_2F = 214;
  const MANSION_3F = 215;
  const MANSION_B1F = MAP_IDS.POKEMON_MANSION_B1F; // 216

  if (
    ctx.currentMapId !== MANSION_1F &&
    ctx.currentMapId !== MANSION_2F &&
    ctx.currentMapId !== MANSION_3F &&
    ctx.currentMapId !== MANSION_B1F
  ) {
    return false;
  }

  if (
    hasItemCaseInsensitive(ctx.inventoryItemNames, "SECRET KEY") ||
    ctx.eventFlags.has("EVENT_BEAT_BLAINE")
  ) {
    return false;
  }

  // On B1F, prioritize grabbing the Secret Key directly
  if (ctx.currentMapId === MANSION_B1F) {
    const secretKey = ctx.actors.find((a) =>
      (a.text ?? "").toUpperCase().includes("SECRET_KEY"),
    );
    if (secretKey) {
      ctx.setStatus("Pokémon Mansion B1F: picking up Secret Key");
      ctx.interactWithActor(secretKey);
      return true;
    }
  }

  // Toggle any nearby unpressed statue switch to open blocked gates
  const switchActor = ctx.actors.find(
    (a) =>
      !state.mansionToggledSwitchIds.has(a.id) &&
      (a.text ?? "").toUpperCase().includes("SWITCH") &&
      dist(a.x ?? 0, a.y ?? 0, ctx.pos.x, ctx.pos.y) <= 10,
  );
  if (switchActor) {
    if (dist(switchActor.x ?? 0, switchActor.y ?? 0, ctx.pos.x, ctx.pos.y) <= 1) {
      state.mansionToggledSwitchIds.add(switchActor.id);
    }
    ctx.setStatus("Pokémon Mansion: toggling statue switch");
    ctx.interactWithActor(switchActor);
    return true;
  }

  return false;
}

/**
 * 5. Victory Road (108, 194, 198) — Strength Boulder Push Solver
 * Targets the exact extracted floor-switch / drop-hole coordinates from pokemon.db.
 */
interface BoulderGoal {
  flag: string;
  targetX: number;
  targetY: number;
}

const VICTORY_ROAD_GOALS: Record<number, readonly BoulderGoal[]> = {
  [MAP_IDS.VICTORY_ROAD_1F]: [
    { flag: "EVENT_VICTORY_ROAD_1_BOULDER_ON_SWITCH", targetX: 17, targetY: 13 },
  ],
  194: [
    { flag: "EVENT_VICTORY_ROAD_2_BOULDER_ON_SWITCH1", targetX: 1, targetY: 16 },
    { flag: "EVENT_VICTORY_ROAD_2_BOULDER_ON_SWITCH2", targetX: 9, targetY: 16 },
  ],
  198: [
    { flag: "EVENT_VICTORY_ROAD_3_BOULDER_ON_SWITCH1", targetX: 3, targetY: 5 },
    { flag: "EVENT_VICTORY_ROAD_3_BOULDER_ON_SWITCH2", targetX: 23, targetY: 15 },
  ],
};

function solveVictoryRoadBoulders(ctx: PuzzleSolverContext, state: PuzzleSolverState): boolean {
  const goals = VICTORY_ROAD_GOALS[ctx.currentMapId];
  if (!goals) return false;

  const activeGoal = goals.find((g) => !ctx.eventFlags.has(g.flag));
  if (!activeGoal) return false;

  const boulders = ctx.actors.filter((a) =>
    (a.spriteName ?? "").toUpperCase().includes("BOULDER"),
  );
  if (boulders.length === 0) return false;

  // Trigger Strength once on entry if we have a party member with Strength
  if (!state.victoryRoadStrengthRequested && typeof window !== "undefined") {
    state.victoryRoadStrengthRequested = true;
    window.dispatchEvent(new CustomEvent("cq:stateFieldUse", { detail: { move: "STRENGTH" } }));
  }

  // Pick the closest boulder that isn't already sitting on the goal
  const boulder = [...boulders]
    .filter((b) => b.x !== activeGoal.targetX || b.y !== activeGoal.targetY)
    .sort(
      (a, b) =>
        dist(a.x ?? 0, a.y ?? 0, activeGoal.targetX, activeGoal.targetY) -
        dist(b.x ?? 0, b.y ?? 0, activeGoal.targetX, activeGoal.targetY),
    )[0];
  if (!boulder) return false;

  const bx = boulder.x ?? 0;
  const by = boulder.y ?? 0;
  const dx = Math.sign(activeGoal.targetX - bx);
  const dy = Math.sign(activeGoal.targetY - by);

  // Choose push axis that reduces distance to the switch
  const pushCandidates: Array<{ pushX: number; pushY: number }> = [];
  if (dx !== 0) pushCandidates.push({ pushX: dx, pushY: 0 });
  if (dy !== 0) pushCandidates.push({ pushX: 0, pushY: dy });

  const tileLookup = new Map<string, PhaserTile>();
  for (const t of ctx.tiles) tileLookup.set(`${t.x},${t.y}`, t);

  for (const cand of pushCandidates) {
    const destTile = tileLookup.get(`${bx + cand.pushX},${by + cand.pushY}`);
    const standX = bx - cand.pushX;
    const standY = by - cand.pushY;
    const standTile = tileLookup.get(`${standX},${standY}`);
    const destOk = !destTile || destTile.collisionType !== 0;
    const standOk = !standTile || standTile.collisionType !== 0;
    if (!destOk || !standOk) continue;

    ctx.setStatus("Victory Road: pushing Strength boulder onto switch");
    if (ctx.pos.x === standX && ctx.pos.y === standY) {
      // Push into the boulder tile
      ctx.walkToTile(bx, by);
    } else {
      // Walk behind the boulder to push it
      ctx.walkToTile(standX, standY);
    }
    return true;
  }

  return false;
}

/**
 * Runs specialized puzzle room solvers when the player is inside one of the
 * 5 Gen 1 puzzle areas. Returns true if a puzzle action was issued this tick.
 */
export function trySolvePuzzleRoom(
  ctx: PuzzleSolverContext,
  state: PuzzleSolverState,
): boolean {
  if (solveVermilionGym(ctx, state)) return true;
  if (solveRocketHideout(ctx, state)) return true;
  if (solveSilphCo(ctx, state)) return true;
  if (solvePokemonMansion(ctx, state)) return true;
  if (solveVictoryRoadBoulders(ctx, state)) return true;
  if (solveChampionsRoom(ctx)) return true;
  return false;
}
