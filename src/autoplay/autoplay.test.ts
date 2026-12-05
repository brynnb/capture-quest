import { afterEach, describe, expect, it } from "vitest";
import {
  chooseBestBall,
  chooseBestMoveIndex,
  chooseBestSwitchSlot,
  chooseMoveSlotToReplace,
  shouldAttemptCatch,
  typeEffectiveness,
} from "./battleAI";
import { KANTO_MILESTONES, MAP_IDS, selectActiveMilestone } from "./kantoMilestones";
import useAutoplayStore from "@/stores/AutoplayStore";
import { ITEM_TYPE_POKEBALL, type CQInventoryItem } from "@/stores/CQInventoryStore";
import type { PokemonDTO } from "@/net/generated/world_api";

function mon(partial: Partial<PokemonDTO>): PokemonDTO {
  return {
    id: 1,
    name: "Bulbasaur",
    level: 10,
    type1: "GRASS",
    type2: "POISON",
    curHp: 30,
    maxHp: 30,
    attack: 20,
    defense: 20,
    speed: 20,
    special: 20,
    exp: 0,
    expToNextLevel: 100,
    status: "",
    isWild: false,
    boxSlot: 0,
    moves: [],
    ...partial,
  };
}

describe("Autoplay Kanto progression & battle AI", () => {
  afterEach(() => {
    useAutoplayStore.getState().setEnabled(false);
    useAutoplayStore.getState().resetSettings();
  });

  it("advances through Kanto milestones from starter to Hall of Fame", () => {
    const start = selectActiveMilestone({
      eventFlags: new Set(),
      inventoryItemNames: new Set(),
      party: [],
      currentMapId: MAP_IDS.REDS_HOUSE_2F,
    });
    expect(start.milestone?.id).toBe("get_starter");
    expect(start.totalCount).toBe(KANTO_MILESTONES.length);

    const beforeBrock = selectActiveMilestone({
      eventFlags: new Set(["EVENT_GOT_STARTER", "EVENT_GOT_POKEDEX"]),
      inventoryItemNames: new Set(),
      party: [mon({ level: 12 })],
      currentMapId: MAP_IDS.OVERWORLD,
    });
    expect(beforeBrock.milestone?.id).toBe("boulder_badge");
  });

  it("picks super-effective STAB moves and protects HM moves on move learn", () => {
    expect(typeEffectiveness("WATER", "ROCK", "GROUND")).toBe(4);
    const bulba = mon({
      moves: [
        { id: 33, name: "Tackle", type: "NORMAL", power: 35, accuracy: 95, pp: 35, maxPp: 35 },
        { id: 22, name: "Vine Whip", type: "GRASS", power: 35, accuracy: 100, pp: 10, maxPp: 10 },
      ],
    });
    const onix = mon({ id: 95, name: "Onix", type1: "ROCK", type2: "GROUND" });
    expect(chooseBestMoveIndex(bulba, onix)).toBe(1);

    const hmUser = mon({
      moves: [
        { id: 15, name: "Cut", type: "NORMAL", power: 50, accuracy: 95, pp: 30, maxPp: 30 },
        { id: 45, name: "Growl", type: "NORMAL", power: 0, accuracy: 100, pp: 40, maxPp: 40 },
        { id: 57, name: "Surf", type: "WATER", power: 95, accuracy: 100, pp: 15, maxPp: 15 },
        { id: 70, name: "Strength", type: "NORMAL", power: 80, accuracy: 100, pp: 15, maxPp: 15 },
      ],
    });
    expect(chooseMoveSlotToReplace(hmUser, "Razor Leaf", "auto_upgrade")).toBe(1);
    expect(chooseMoveSlotToReplace(hmUser, "Razor Leaf", "keep_current")).toBe(-1);
  });

  it("respects catch rules, saves Master Ball for legendaries, and selects best switch", () => {
    const pidgey = mon({ id: 16, name: "Pidgey", curHp: 5, maxHp: 20, level: 4, isWild: true });
    const mewtwo = mon({ id: 150, name: "Mewtwo", curHp: 50, maxHp: 200, level: 70, isWild: true });
    expect(shouldAttemptCatch(pidgey, "wild", "never", new Set())).toBe(false);
    expect(shouldAttemptCatch(pidgey, "wild", "unowned", new Set([16]))).toBe(false);
    expect(shouldAttemptCatch(pidgey, "wild", "unowned", new Set())).toBe(true);
    expect(shouldAttemptCatch(pidgey, "wild", "rare_only", new Set())).toBe(false);
    expect(shouldAttemptCatch(mewtwo, "wild", "rare_only", new Set())).toBe(true);

    const inv: CQInventoryItem[] = [
      { instance: { id: 1, quantity: 1 } as never, item: { id: 1, name: "Master Ball", itemType: ITEM_TYPE_POKEBALL } as never },
      { instance: { id: 2, quantity: 5 } as never, item: { id: 4, name: "Poke Ball", itemType: ITEM_TYPE_POKEBALL } as never },
    ];
    expect(chooseBestBall(inv, 16)?.item?.name).toBe("Poke Ball");
    expect(chooseBestBall(inv, 150)?.item?.name).toBe("Master Ball");

    const party = [
      mon({ id: 4, name: "Charmander", type1: "FIRE", type2: "", curHp: 0, level: 12 }),
      mon({ id: 7, name: "Squirtle", type1: "WATER", type2: "", curHp: 30, level: 12 }),
    ];
    const geodude = mon({ id: 74, name: "Geodude", type1: "ROCK", type2: "GROUND" });
    expect(chooseBestSwitchSlot(party, 0, geodude)).toBe(1);
  });

  it("pauses on manual input when enabled in store", () => {
    const store = useAutoplayStore.getState();
    store.setEnabled(true);
    store.notifyManualInput();
    expect(useAutoplayStore.getState().pausedByManualInput).toBe(true);
    useAutoplayStore.getState().resumeFromManualPause();
    expect(useAutoplayStore.getState().pausedByManualInput).toBe(false);
  });
});

import {
  createPuzzleSolverState,
  trySolvePuzzleRoom,
} from "./puzzleSolvers";

describe("Gen 1 puzzle room solvers", () => {
  it("solves Vermilion Gym trash cans, Rocket Hideout poster, Silph Co Card Key, Mansion switches, and Victory Road boulders", () => {
    const interacted: number[] = [];
    const walked: Array<[number, number]> = [];
    const baseCtx = {
      pos: { x: 4, y: 8 },
      actors: [] as any[],
      warps: [] as any[],
      tiles: [] as any[],
      eventFlags: new Set<string>(),
      inventoryItemNames: new Set<string>(),
      walkToTile: (x: number, y: number) => walked.push([x, y]),
      interactWithActor: (a: any) => interacted.push(a.id),
      activateWarp: () => {},
      setStatus: () => {},
    };

    // 1. Vermilion Gym trash cans
    const state = createPuzzleSolverState();
    const vermilionHandled = trySolvePuzzleRoom(
      {
        ...baseCtx,
        currentMapId: 92,
        actors: [
          { id: 101, name: "TrashCan1", objectType: "sign", x: 4, y: 7, text: "TEXT_TRASH" },
        ] as any[],
      },
      state,
    );
    expect(vermilionHandled).toBe(true);
    expect(interacted).toContain(101);

    // 2. Game Corner Rocket Hideout poster
    const posterHandled = trySolvePuzzleRoom(
      {
        ...baseCtx,
        currentMapId: 135,
        eventFlags: new Set(["EVENT_BEAT_GAME_CORNER_ROCKET"]),
        actors: [
          { id: 202, name: "Poster", objectType: "sign", x: 9, y: 4, text: "TEXT_GAMECORNER_POSTER" },
        ] as any[],
      },
      state,
    );
    expect(posterHandled).toBe(true);
    expect(interacted).toContain(202);

    // 3. Silph Co 5F Card Key
    const silphHandled = trySolvePuzzleRoom(
      {
        ...baseCtx,
        currentMapId: 210,
        actors: [
          { id: 303, name: "SilphCo5F_ITEM_8", objectType: "item", x: 21, y: 16, text: "TEXT_SILPHCO5F_CARD_KEY" },
        ] as any[],
      },
      state,
    );
    expect(silphHandled).toBe(true);
    expect(interacted).toContain(303);

    // 4. Pokemon Mansion B1F Secret Key
    const mansionHandled = trySolvePuzzleRoom(
      {
        ...baseCtx,
        currentMapId: 216,
        actors: [
          { id: 404, name: "PokemonMansionB1F_ITEM_8", objectType: "item", x: 5, y: 13, text: "TEXT_POKEMONMANSIONB1F_SECRET_KEY" },
        ] as any[],
      },
      state,
    );
    expect(mansionHandled).toBe(true);
    expect(interacted).toContain(404);

    // 5. Victory Road 1F Strength boulder push toward (17, 13)
    const boulderHandled = trySolvePuzzleRoom(
      {
        ...baseCtx,
        currentMapId: 108,
        pos: { x: 4, y: 15 },
        actors: [
          { id: 505, name: "Boulder1", objectType: "npc", spriteName: "SPRITE_BOULDER", x: 5, y: 15 },
        ] as any[],
      },
      state,
    );
    expect(boulderHandled).toBe(true);
    expect(walked[0]).toEqual([5, 15]);
  });
});

import {
  createCompletionistRuntimeState,
  findEvolutionStoneAction,
  selectNextCompletionistGoal,
} from "./completionistPlanner";
import {
  evaluatePokeCenterNeed,
  selectNearestReachablePokeCenter,
} from "./healingPlanner";

describe("Tightened Pokémon Center healing & nearest center routing", () => {
  it("triggers Pokémon Center healing for uncured lead status or depleted bench", () => {
    const healthyParty = [
      mon({ id: 1, curHp: 30, maxHp: 30, status: "PSN" }),
      mon({ id: 16, curHp: 25, maxHp: 25, status: "" }),
      mon({ id: 19, curHp: 25, maxHp: 25, status: "" }),
    ];
    // Poisoned lead with no Antidote -> heal at Pokémon Center
    expect(evaluatePokeCenterNeed(healthyParty, [])).toBe(true);

    // Poisoned lead WITH an Antidote in bag -> field cure handles it, no Center trip needed
    const withAntidote: CQInventoryItem[] = [
      {
        instance: { id: 10, quantity: 1 } as never,
        item: { id: 11, name: "ANTIDOTE", itemType: 1 } as never,
        quantity: 1,
      } as never,
    ];
    expect(evaluatePokeCenterNeed(healthyParty, withAntidote)).toBe(false);

    // 2 of 4 party members fainted (50% fainted) -> heal at Pokémon Center even if lead is full HP
    const halfFainted = [
      mon({ id: 1, curHp: 30, maxHp: 30 }),
      mon({ id: 16, curHp: 25, maxHp: 25 }),
      mon({ id: 19, curHp: 0, maxHp: 25 }),
      mon({ id: 25, curHp: 0, maxHp: 25 }),
    ];
    expect(evaluatePokeCenterNeed(halfFainted, [])).toBe(true);

    // 1 fainted when only 2 healthy remain (3-mon party) -> heal at Pokémon Center
    const thinBench = [
      mon({ id: 1, curHp: 30, maxHp: 30 }),
      mon({ id: 16, curHp: 25, maxHp: 25 }),
      mon({ id: 19, curHp: 0, maxHp: 25 }),
    ];
    expect(evaluatePokeCenterNeed(thinBench, [])).toBe(true);
  });

  it("selects the nearest reachable Pokémon Center within the player's current region", () => {
    // South of Viridian Forest -> stays at Viridian Center even if milestone fallback is Pewter
    const southForest = selectNearestReachablePokeCenter(
      true,
      { x: 5, y: -95 },
      MAP_IDS.PEWTER_POKECENTER,
      { x: 3, y: -155 },
    );
    expect(southForest.mapId).toBe(MAP_IDS.VIRIDIAN_POKECENTER);

    // Near Cerulean -> picks Cerulean Center over Vermilion
    const nearCerulean = selectNearestReachablePokeCenter(
      true,
      { x: 185, y: -175 },
      MAP_IDS.VERMILION_POKECENTER,
      { x: 181, y: -51 },
    );
    expect(nearCerulean.mapId).toBe(MAP_IDS.CERULEAN_POKECENTER);

    // Near Fuchsia -> picks Fuchsia Center
    const nearFuchsia = selectNearestReachablePokeCenter(
      true,
      { x: 135, y: 55 },
      MAP_IDS.CELADON_POKECENTER,
      { x: 141, y: -117 },
    );
    expect(nearFuchsia.mapId).toBe(MAP_IDS.FUCHSIA_POKECENTER);
  });
});

describe("Completionist 150 Pokédex planner", () => {
  it("sticks around current route for level-appropriate unowned Pokémon, skips high-level ones, and revisits once leveled up", () => {
    const state = createCompletionistRuntimeState();

    // Standing on Route 1 at Lv. 5 with no Pidgey/Rattata caught yet -> stays on Route 1
    const route1Goal = selectNextCompletionistGoal(
      {
        currentMapId: MAP_IDS.OVERWORLD,
        pos: { x: 10, y: -18 },
        party: [mon({ id: 1, level: 5 })],
        ownedSpeciesIds: new Set([1]),
        inventoryItemNames: new Set(),
        eventFlags: new Set(),
        badgeCount: 0,
        storyComplete: false,
        pokeballCount: 5,
      },
      state,
    );
    expect(route1Goal?.type).toBe("catch_current_zone");
    if (route1Goal?.type === "catch_current_zone") {
      expect(route1Goal.zone.mapName).toBe("ROUTE_1");
      expect(route1Goal.missingSpecies.length).toBeGreaterThanOrEqual(2);
    }

    // Enter Route 12 (Lv. 22-30) while only Lv. 10 -> skips catching for now & defers Route 12
    const tooLowGoal = selectNextCompletionistGoal(
      {
        currentMapId: MAP_IDS.OVERWORLD,
        pos: { x: 278, y: -50 },
        party: [mon({ id: 1, level: 10 })],
        ownedSpeciesIds: new Set([1]),
        inventoryItemNames: new Set(),
        eventFlags: new Set(),
        badgeCount: 2,
        storyComplete: false,
        pokeballCount: 10,
      },
      state,
    );
    expect(tooLowGoal).toBeNull();
    expect(state.deferredZonesAtLevel.has(23)).toBe(true); // Route 12 mapId = 23

    // Later, once party reaches Lv. 26 -> automatically revisits deferred Route 12!
    const revisitGoal = selectNextCompletionistGoal(
      {
        currentMapId: MAP_IDS.OVERWORLD,
        pos: { x: 185, y: -181 },
        party: [mon({ id: 3, level: 26 })],
        ownedSpeciesIds: new Set([1, 2, 3]),
        inventoryItemNames: new Set(),
        eventFlags: new Set(),
        badgeCount: 4,
        storyComplete: false,
        pokeballCount: 10,
      },
      state,
    );
    expect(revisitGoal?.type).toBe("revisit_zone");
    if (revisitGoal?.type === "revisit_zone") {
      expect(revisitGoal.zone.mapId).toBe(23);
    }
  });

  it("uses Evolution Stones for unowned evolutions and sweeps legendaries post-story", () => {
    const stoneAction = findEvolutionStoneAction(
      [mon({ id: 25, name: "Pikachu", level: 20 })],
      [
        {
          instance: { id: 99, quantity: 1 } as never,
          item: { id: 33, name: "THUNDERSTONE", itemType: 3 } as never,
          quantity: 1,
        } as never,
      ],
      new Set([25]),
    );
    expect(stoneAction?.targetName.toUpperCase()).toBe("RAICHU");

    const state = createCompletionistRuntimeState();
    const postStoryGoal = selectNextCompletionistGoal(
      {
        currentMapId: MAP_IDS.OVERWORLD,
        pos: { x: 180, y: -180 },
        party: [mon({ id: 6, level: 70 })],
        ownedSpeciesIds: new Set([1, 2, 3, 6, 131, 133, 106, 143]),
        inventoryItemNames: new Set(["HM03"]),
        eventFlags: new Set(["EVENT_HALL_OF_FAME_DONE"]),
        badgeCount: 8,
        storyComplete: true,
        pokeballCount: 20,
      },
      state,
    );
    expect(postStoryGoal?.type).toBe("static_pokemon");
  });
});
