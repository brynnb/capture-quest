import type { PokemonDTO } from "@/net/generated/world_api";
import type { CQInventoryItem } from "@/stores/CQInventoryStore";
import {
  POKEMON_EVOLUTIONS,
  STATIC_AND_GIFT_TARGETS,
  WILD_ENCOUNTER_ZONES,
  type StaticPokemonTarget,
  type WildEncounterType,
  type WildEncounterZone,
  type WildZoneSpecies,
} from "./completionistData";
import { UNIFIED_OVERWORLD_MAP_ID } from "@/phaser-game/constants";

export const MAX_CONSECUTIVE_DRY_ENCOUNTERS = 18;
export const LEVEL_CATCH_HEADROOM = 2;

export interface CompletionistRuntimeState {
  /** Zones skipped because species were too high-level or hit dry-encounter cap, mapped to party max level when deferred. */
  deferredZonesAtLevel: Map<number, number>;
  /** Consecutive encounters in a zone without a new catch. */
  dryEncountersByZone: Map<number, number>;
  /** Last known caught species count so we can reset dry streak on new catch. */
  lastOwnedCount: number;
  /** Last zone mapId where an encounter occurred. */
  lastEncounterZoneMapId: number | null;
}

export function createCompletionistRuntimeState(): CompletionistRuntimeState {
  return {
    deferredZonesAtLevel: new Map(),
    dryEncountersByZone: new Map(),
    lastOwnedCount: 0,
    lastEncounterZoneMapId: null,
  };
}

export interface CompletionistContext {
  readonly currentMapId: number;
  readonly pos: { readonly x: number; readonly y: number };
  readonly party: readonly PokemonDTO[];
  readonly ownedSpeciesIds: ReadonlySet<number>;
  readonly inventoryItemNames: ReadonlySet<string>;
  readonly eventFlags: ReadonlySet<string>;
  readonly badgeCount: number;
  readonly storyComplete: boolean;
  readonly pokeballCount: number;
}

export type CompletionistGoal =
  | {
      readonly type: "catch_current_zone";
      readonly zone: WildEncounterZone;
      readonly missingSpecies: readonly WildZoneSpecies[];
    }
  | {
      readonly type: "revisit_zone";
      readonly zone: WildEncounterZone;
      readonly missingSpecies: readonly WildZoneSpecies[];
    }
  | {
      readonly type: "static_pokemon";
      readonly target: StaticPokemonTarget;
    }
  | {
      readonly type: "evolve_level_grind";
      readonly pokemon: PokemonDTO;
      readonly targetName: string;
      readonly targetLevel: number;
    };

export interface EvolutionStoneAction {
  readonly partyIndex: number;
  readonly pokemon: PokemonDTO;
  readonly item: CQInventoryItem;
  readonly targetName: string;
}

function hasItemCaseInsensitive(names: ReadonlySet<string>, target: string): boolean {
  const upper = target.toUpperCase();
  for (const name of names) {
    if (name.toUpperCase() === upper) return true;
  }
  return false;
}

function partyKnowsMove(party: readonly PokemonDTO[], moveName: string): boolean {
  const upper = moveName.toUpperCase();
  return party.some((p) => p.moves?.some((m) => m.name.toUpperCase() === upper));
}

function hasSurfAccess(ctx: CompletionistContext): boolean {
  return (
    ctx.badgeCount >= 5 &&
    (hasItemCaseInsensitive(ctx.inventoryItemNames, "HM03") ||
      partyKnowsMove(ctx.party, "SURF"))
  );
}

function canUseEncounterType(
  encounterType: WildEncounterType,
  ctx: CompletionistContext,
): boolean {
  if (encounterType === "grass") return true;
  if (encounterType === "water") return hasSurfAccess(ctx);
  if (encounterType === "good_rod") {
    return hasItemCaseInsensitive(ctx.inventoryItemNames, "GOOD ROD");
  }
  if (encounterType === "super_rod") {
    return hasItemCaseInsensitive(ctx.inventoryItemNames, "SUPER ROD");
  }
  return false;
}

export function isZoneAccessible(
  zone: WildEncounterZone,
  ctx: CompletionistContext,
): boolean {
  if (zone.requiresChampion && !ctx.storyComplete) return false;
  if (zone.requiresAllBadges && ctx.badgeCount < 8) return false;
  if (zone.requiresSurf && !hasSurfAccess(ctx)) return false;
  if (
    zone.requiresSilphScope &&
    !hasItemCaseInsensitive(ctx.inventoryItemNames, "SILPH SCOPE") &&
    !ctx.eventFlags.has("EVENT_BEAT_ROCKET_HIDEOUT_GIOVANNI")
  ) {
    return false;
  }
  return true;
}

export function findZoneAtPosition(
  currentMapId: number,
  pos: { readonly x: number; readonly y: number },
): WildEncounterZone | null {
  // Exact interior map match first
  if (currentMapId !== UNIFIED_OVERWORLD_MAP_ID && currentMapId >= 37) {
    return WILD_ENCOUNTER_ZONES.find((z) => z.mapId === currentMapId) ?? null;
  }
  // Overworld route bounds match
  for (const zone of WILD_ENCOUNTER_ZONES) {
    if (!zone.isOverworld || !zone.overworldBounds) continue;
    const b = zone.overworldBounds;
    if (pos.x >= b.xMin && pos.x <= b.xMax && pos.y >= b.yMin && pos.y <= b.yMax) {
      return zone;
    }
  }
  return null;
}

export function getCatchableMissingSpecies(
  zone: WildEncounterZone,
  ctx: CompletionistContext,
): {
  readonly readyNow: WildZoneSpecies[];
  readonly tooHighLevel: WildZoneSpecies[];
} {
  const maxPartyLevel =
    ctx.party.length > 0 ? Math.max(...ctx.party.map((p) => p.level)) : 5;
  const readyNow: WildZoneSpecies[] = [];
  const tooHighLevel: WildZoneSpecies[] = [];
  const seenReady = new Set<number>();
  const seenHigh = new Set<number>();

  for (const sp of zone.species) {
    if (ctx.ownedSpeciesIds.has(sp.speciesId)) continue;
    if (!canUseEncounterType(sp.encounterType, ctx)) continue;

    if (sp.minLevel <= maxPartyLevel + LEVEL_CATCH_HEADROOM) {
      if (!seenReady.has(sp.speciesId)) {
        seenReady.add(sp.speciesId);
        readyNow.push(sp);
      }
    } else {
      if (!seenHigh.has(sp.speciesId)) {
        seenHigh.add(sp.speciesId);
        tooHighLevel.push(sp);
      }
    }
  }

  return { readyNow, tooHighLevel };
}

/**
 * Call whenever a battle starts or ends so we track dry encounter streaks per zone
 * and know when a zone was skipped at a lower level.
 */
export function recordZoneEncounterOutcome(
  state: CompletionistRuntimeState,
  zoneMapId: number | null,
  currentOwnedCount: number,
  maxPartyLevel: number,
): void {
  if (currentOwnedCount > state.lastOwnedCount) {
    // Caught a new species — reset dry streak for this zone!
    if (zoneMapId !== null) {
      state.dryEncountersByZone.set(zoneMapId, 0);
    }
    state.lastOwnedCount = currentOwnedCount;
    return;
  }

  state.lastOwnedCount = currentOwnedCount;
  if (zoneMapId === null) return;

  const nextDry = (state.dryEncountersByZone.get(zoneMapId) ?? 0) + 1;
  state.dryEncountersByZone.set(zoneMapId, nextDry);
  state.lastEncounterZoneMapId = zoneMapId;

  if (nextDry >= MAX_CONSECUTIVE_DRY_ENCOUNTERS) {
    state.deferredZonesAtLevel.set(zoneMapId, maxPartyLevel);
  }
}

export function findEvolutionStoneAction(
  party: readonly PokemonDTO[],
  items: readonly CQInventoryItem[],
  ownedSpeciesIds: ReadonlySet<number>,
): EvolutionStoneAction | null {
  for (let i = 0; i < party.length; i++) {
    const mon = party[i];
    if (!mon || mon.curHp <= 0) continue;
    const itemEvos = POKEMON_EVOLUTIONS.filter(
      (e) => e.sourceId === mon.id && e.method === "item" && e.itemName,
    );
    for (const evo of itemEvos) {
      if (ownedSpeciesIds.has(evo.targetId)) continue;
      const wanted = evo.itemName!.toUpperCase();
      const matchingItem = items.find(
        (it) =>
          it.instance?.id &&
          (it.instance?.quantity ?? 0) > 0 &&
          (it.item?.name ?? "").toUpperCase() === wanted,
      );
      if (matchingItem) {
        return {
          partyIndex: i,
          pokemon: mon,
          item: matchingItem,
          targetName: evo.targetName,
        };
      }
    }
  }
  return null;
}

export function findEvolutionGrindCandidate(
  party: readonly PokemonDTO[],
  ownedSpeciesIds: ReadonlySet<number>,
): { pokemon: PokemonDTO; targetName: string; targetLevel: number } | null {
  let best: { pokemon: PokemonDTO; targetName: string; targetLevel: number; delta: number } | null = null;
  for (const mon of party) {
    const levelEvo = POKEMON_EVOLUTIONS.find(
      (e) =>
        e.sourceId === mon.id &&
        e.method === "level" &&
        typeof e.level === "number" &&
        !ownedSpeciesIds.has(e.targetId),
    );
    if (!levelEvo || typeof levelEvo.level !== "number") continue;
    const delta = Math.max(1, levelEvo.level - mon.level);
    if (!best || delta < best.delta) {
      best = {
        pokemon: mon,
        targetName: levelEvo.targetName,
        targetLevel: levelEvo.level,
        delta,
      };
    }
  }
  return best
    ? {
        pokemon: best.pokemon,
        targetName: best.targetName,
        targetLevel: best.targetLevel,
      }
    : null;
}

function isStaticTargetEligible(
  target: StaticPokemonTarget,
  ctx: CompletionistContext,
): boolean {
  // Already own at least one of the species (for Dojo choice) or all of them
  if (target.id === "gift_fighting_dojo") {
    if (target.speciesIds.some((id) => ctx.ownedSpeciesIds.has(id))) return false;
  } else if (target.id === "gift_cinnabar_fossil") {
    // Only visit Cinnabar Lab if player actually holds a fossil in their bag
    const hasFossil =
      hasItemCaseInsensitive(ctx.inventoryItemNames, "HELIX FOSSIL") ||
      hasItemCaseInsensitive(ctx.inventoryItemNames, "DOME FOSSIL") ||
      hasItemCaseInsensitive(ctx.inventoryItemNames, "OLD AMBER");
    if (!hasFossil) return false;
  } else if (target.speciesIds.every((id) => ctx.ownedSpeciesIds.has(id))) {
    return false;
  }

  if (target.completionFlag && ctx.eventFlags.has(target.completionFlag)) {
    return false;
  }
  if (target.requiresChampion && !ctx.storyComplete) return false;
  if (target.requiresAllBadges && ctx.badgeCount < 8) return false;
  if (target.requiresSurf && !hasSurfAccess(ctx)) return false;
  if (
    target.requiredItem &&
    !hasItemCaseInsensitive(ctx.inventoryItemNames, target.requiredItem)
  ) {
    return false;
  }

  const maxPartyLevel =
    ctx.party.length > 0 ? Math.max(...ctx.party.map((p) => p.level)) : 5;
  return maxPartyLevel >= target.minRecommendedLevel;
}

/**
 * Selects the active completionist objective (if any) for the current tick.
 * - Sticks around the current route/dungeon until level-appropriate unowned Pokémon are caught.
 * - Defers too-high-level Pokémon and revisits those zones automatically once leveled up.
 * - Picks up static/gift/legendary encounters and evolves party Pokémon toward 150.
 */
export function selectNextCompletionistGoal(
  ctx: CompletionistContext,
  state: CompletionistRuntimeState,
): CompletionistGoal | null {
  // Already reached 150 Pokédex!
  if (ctx.ownedSpeciesIds.size >= 150) return null;

  const maxPartyLevel =
    ctx.party.length > 0 ? Math.max(...ctx.party.map((p) => p.level)) : 5;

  // 1. Local area catch sweep: stick around current route/dungeon for catchable unowned Pokémon
  if (ctx.pokeballCount > 0) {
    const currentZone = findZoneAtPosition(ctx.currentMapId, ctx.pos);
    if (currentZone && isZoneAccessible(currentZone, ctx)) {
      const { readyNow, tooHighLevel } = getCatchableMissingSpecies(currentZone, ctx);

      // Record if this zone has high-level species we'll need to come back for later
      if (tooHighLevel.length > 0 && !state.deferredZonesAtLevel.has(currentZone.mapId)) {
        state.deferredZonesAtLevel.set(currentZone.mapId, maxPartyLevel);
      }

      const deferredAt = state.deferredZonesAtLevel.get(currentZone.mapId);
      const dryCount = state.dryEncountersByZone.get(currentZone.mapId) ?? 0;
      const dryBlocked =
        dryCount >= MAX_CONSECUTIVE_DRY_ENCOUNTERS &&
        deferredAt !== undefined &&
        maxPartyLevel < deferredAt + 5 &&
        !ctx.storyComplete;

      if (readyNow.length > 0 && !dryBlocked) {
        return {
          type: "catch_current_zone",
          zone: currentZone,
          missingSpecies: readyNow,
        };
      }
    }
  }

  // 2. Revisit previously skipped zones once the team has leveled up enough to catch them
  if (ctx.pokeballCount > 0) {
    let bestRevisit: { zone: WildEncounterZone; missing: WildZoneSpecies[]; dist: number } | null =
      null;
    for (const [zoneMapId, skippedAtLevel] of state.deferredZonesAtLevel.entries()) {
      // Wait until we've actually grown stronger (or reached post-story) before backtracking
      if (!ctx.storyComplete && maxPartyLevel < skippedAtLevel + 4) continue;
      const zone = WILD_ENCOUNTER_ZONES.find((z) => z.mapId === zoneMapId);
      if (!zone || !isZoneAccessible(zone, ctx)) continue;

      const { readyNow } = getCatchableMissingSpecies(zone, ctx);
      if (readyNow.length === 0) {
        // Nothing left to catch here (or still too high level)
        continue;
      }
      const dist =
        Math.abs(ctx.pos.x - zone.overworldWaypoint.x) +
        Math.abs(ctx.pos.y - zone.overworldWaypoint.y);
      if (!bestRevisit || dist < bestRevisit.dist) {
        bestRevisit = { zone, missing: readyNow, dist };
      }
    }
    if (bestRevisit) {
      // Reset dry counter when starting a revisit so it gets a fresh shot
      state.dryEncountersByZone.set(bestRevisit.zone.mapId, 0);
      return {
        type: "revisit_zone",
        zone: bestRevisit.zone,
        missingSpecies: bestRevisit.missing,
      };
    }
  }

  // 3. Opportunistic static/gift Pokémon (nearby during story, or anywhere in post-story)
  for (const target of STATIC_AND_GIFT_TARGETS) {
    if (!isStaticTargetEligible(target, ctx)) continue;
    const dist =
      Math.abs(ctx.pos.x - target.overworldWaypoint.x) +
      Math.abs(ctx.pos.y - target.overworldWaypoint.y);
    if (ctx.storyComplete || dist <= 40 || ctx.currentMapId === target.targetMapId) {
      return { type: "static_pokemon", target };
    }
  }

  // 4. Post-story full 150 Kanto sweep: visit every remaining wild zone with unowned species
  if (ctx.storyComplete && ctx.pokeballCount > 0) {
    let bestZone: { zone: WildEncounterZone; missing: WildZoneSpecies[]; score: number } | null =
      null;
    for (const zone of WILD_ENCOUNTER_ZONES) {
      if (!isZoneAccessible(zone, ctx)) continue;
      const { readyNow } = getCatchableMissingSpecies(zone, ctx);
      if (readyNow.length === 0) continue;
      const dist =
        Math.abs(ctx.pos.x - zone.overworldWaypoint.x) +
        Math.abs(ctx.pos.y - zone.overworldWaypoint.y);
      // Prefer closer zones with more missing species
      const score = dist - readyNow.length * 15;
      if (!bestZone || score < bestZone.score) {
        bestZone = { zone, missing: readyNow, score };
      }
    }
    if (bestZone) {
      return {
        type: "revisit_zone",
        zone: bestZone.zone,
        missingSpecies: bestZone.missing,
      };
    }

    // 5. Post-story evolution leveling for party Pokémon with unowned evolutions
    const evoCandidate = findEvolutionGrindCandidate(ctx.party, ctx.ownedSpeciesIds);
    if (evoCandidate) {
      return {
        type: "evolve_level_grind",
        pokemon: evoCandidate.pokemon,
        targetName: evoCandidate.targetName,
        targetLevel: evoCandidate.targetLevel,
      };
    }
  }

  return null;
}
