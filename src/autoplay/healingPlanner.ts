import type { PokemonDTO } from "@/net/generated/world_api";
import type { CQInventoryItem } from "@/stores/CQInventoryStore";
import { MAP_IDS } from "./kantoMilestones";

export const HEAL_HP_RATIO_THRESHOLD = 0.35;

export interface PokeCenterLocation {
  readonly mapId: number;
  readonly name: string;
  readonly overworld: { readonly x: number; readonly y: number };
  readonly region:
    | "south_west"     // Pallet / Viridian / Route 1-2 south of Viridian Forest
    | "pewter"         // Pewter / Route 2 north / Route 3 / Mt. Moon west
    | "indigo"         // Route 22-23 / Victory Road / Indigo Plateau
    | "central_kanto"  // Cerulean, Vermilion, Lavender, Celadon, Saffron, Fuchsia
    | "cinnabar";      // Cinnabar Island / Seafoam / Route 19-21
}

export const KANTO_POKECENTERS: readonly PokeCenterLocation[] = [
  {
    mapId: MAP_IDS.VIRIDIAN_POKECENTER,
    name: "Viridian Pokémon Center",
    overworld: { x: 13, y: -47 },
    region: "south_west",
  },
  {
    mapId: MAP_IDS.PEWTER_POKECENTER,
    name: "Pewter Pokémon Center",
    overworld: { x: 3, y: -155 },
    region: "pewter",
  },
  {
    mapId: MAP_IDS.CERULEAN_POKECENTER,
    name: "Cerulean Pokémon Center",
    overworld: { x: 189, y: -181 },
    region: "central_kanto",
  },
  {
    mapId: MAP_IDS.VERMILION_POKECENTER,
    name: "Vermilion Pokémon Center",
    overworld: { x: 181, y: -51 },
    region: "central_kanto",
  },
  {
    mapId: MAP_IDS.LAVENDER_POKECENTER,
    name: "Lavender Pokémon Center",
    overworld: { x: 273, y: -113 },
    region: "central_kanto",
  },
  {
    mapId: MAP_IDS.CELADON_POKECENTER,
    name: "Celadon Pokémon Center",
    overworld: { x: 141, y: -117 },
    region: "central_kanto",
  },
  {
    mapId: MAP_IDS.FUCHSIA_POKECENTER,
    name: "Fuchsia Pokémon Center",
    overworld: { x: 129, y: 63 },
    region: "central_kanto",
  },
  {
    mapId: MAP_IDS.SAFFRON_POKECENTER,
    name: "Saffron Pokémon Center",
    overworld: { x: 179, y: -97 },
    region: "central_kanto",
  },
  {
    mapId: MAP_IDS.CINNABAR_POKECENTER,
    name: "Cinnabar Pokémon Center",
    overworld: { x: 11, y: 119 },
    region: "cinnabar",
  },
  {
    mapId: MAP_IDS.INDIGO_PLATEAU_LOBBY,
    name: "Indigo Plateau Pokémon Center",
    overworld: { x: -41, y: -221 },
    region: "indigo",
  },
];

const STATUS_CURE_KEYWORDS = [
  "FULL HEAL",
  "FULL RESTORE",
  "ANTIDOTE",
  "PARLYZ HEAL",
  "PARALYZE HEAL",
  "AWAKENING",
  "BURN HEAL",
  "ICE HEAL",
];

function hasActiveStatus(status: string | undefined): boolean {
  if (!status) return false;
  const upper = status.trim().toUpperCase();
  return upper !== "" && upper !== "NONE" && upper !== "OK" && upper !== "HEALTHY";
}

function hasStatusCureFor(
  status: string,
  items: readonly CQInventoryItem[],
): boolean {
  const upper = status.trim().toUpperCase();
  return items.some((it) => {
    if ((it.instance?.quantity ?? 0) <= 0) return false;
    const name = (it.item?.name ?? "").toUpperCase();
    if (name.includes("FULL HEAL") || name.includes("FULL RESTORE")) return true;
    if ((upper.includes("PSN") || upper.includes("POISON")) && name.includes("ANTIDOTE")) {
      return true;
    }
    if ((upper.includes("PAR") || upper.includes("PARAL")) && name.includes("PAR")) {
      return true;
    }
    if ((upper.includes("SLP") || upper.includes("SLEEP")) && name.includes("AWAKENING")) {
      return true;
    }
    if ((upper.includes("BRN") || upper.includes("BURN")) && name.includes("BURN HEAL")) {
      return true;
    }
    if ((upper.includes("FRZ") || upper.includes("FREEZE")) && name.includes("ICE HEAL")) {
      return true;
    }
    return false;
  });
}

export function findStatusCureItem(
  status: string,
  items: readonly CQInventoryItem[],
): CQInventoryItem | null {
  if (!hasActiveStatus(status)) return null;
  const upper = status.trim().toUpperCase();
  for (const it of items) {
    if (!it.instance?.id || (it.instance?.quantity ?? 0) <= 0) continue;
    const name = (it.item?.name ?? "").toUpperCase();
    if (!STATUS_CURE_KEYWORDS.some((kw) => name.includes(kw))) continue;
    if (name.includes("FULL HEAL") || name.includes("FULL RESTORE")) return it;
    if ((upper.includes("PSN") || upper.includes("POISON")) && name.includes("ANTIDOTE")) return it;
    if ((upper.includes("PAR") || upper.includes("PARAL")) && name.includes("PAR")) return it;
    if ((upper.includes("SLP") || upper.includes("SLEEP")) && name.includes("AWAKENING")) return it;
    if ((upper.includes("BRN") || upper.includes("BURN")) && name.includes("BURN HEAL")) return it;
    if ((upper.includes("FRZ") || upper.includes("FREEZE")) && name.includes("ICE HEAL")) return it;
  }
  return null;
}

/**
 * Tightened Pokémon Center healing trigger:
 * - Total party HP < 35%, OR lead HP < 35%, OR lead out of PP (all moves <= 1 PP)
 * - Lead has an active status condition (poison/paralysis/burn/sleep/freeze) and no matching cure item in bag
 * - Bench is depleted: >= 50% of party is fainted, OR any party member is fainted when <= 2 healthy Pokémon remain
 */
export function evaluatePokeCenterNeed(
  party: readonly PokemonDTO[],
  items: readonly CQInventoryItem[],
): boolean {
  if (party.length === 0) return false;
  const healthy = party.filter((p) => p.curHp > 0);
  if (healthy.length === 0) return true;

  const faintedCount = party.length - healthy.length;
  if (party.length >= 2) {
    // >= 50% of party fainted, or any fainted member when <= 2 healthy Pokémon remain
    if (faintedCount * 2 >= party.length) return true;
    if (faintedCount > 0 && healthy.length <= 2) return true;
  }

  const totalHp = party.reduce((s, p) => s + p.curHp, 0);
  const totalMax = party.reduce((s, p) => s + Math.max(1, p.maxHp), 0);
  if (totalHp / totalMax < HEAL_HP_RATIO_THRESHOLD) return true;

  const lead = party[0];
  if (!lead) return false;
  if (lead.curHp <= 0 || lead.curHp / Math.max(1, lead.maxHp) < HEAL_HP_RATIO_THRESHOLD) {
    return true;
  }
  if (lead.moves.length > 0 && lead.moves.every((m) => m.pp <= 1)) {
    return true;
  }
  if (hasActiveStatus(lead.status) && !hasStatusCureFor(lead.status, items)) {
    return true;
  }
  return false;
}

function classifyOverworldRegion(pos: { readonly x: number; readonly y: number }): PokeCenterLocation["region"] {
  // Indigo Plateau / Victory Road north
  if (pos.x <= -20 && pos.y <= -160) return "indigo";
  // Cinnabar Island & Route 20/21 water corridor
  if (pos.x <= 60 && pos.y >= 60) return "cinnabar";
  // South of Viridian Forest (Pallet, Route 1, Viridian, Route 22, Route 2 south)
  if (pos.x < 70 && pos.y > -115) return "south_west";
  // Pewter, Route 2 north, Route 3, Mt. Moon west entrance
  if (pos.x <= 105 && pos.y <= -115) return "pewter";
  // Central/East Kanto (Cerulean, Vermilion, Lavender, Celadon, Saffron, Fuchsia)
  return "central_kanto";
}

/**
 * Selects the nearest reachable Pokémon Center for the player's current position,
 * respecting regional dungeon barriers (Viridian Forest, Mt. Moon, Victory Road)
 * so Autoplay never pushes through a dungeon at low HP when a closer Center is behind it.
 */
export function selectNearestReachablePokeCenter(
  isOverworld: boolean,
  pos: { readonly x: number; readonly y: number },
  fallbackMapId: number,
  fallbackOverworld: { readonly x: number; readonly y: number },
): { readonly mapId: number; readonly overworld: { readonly x: number; readonly y: number } } {
  if (!isOverworld) {
    return { mapId: fallbackMapId, overworld: fallbackOverworld };
  }

  const region = classifyOverworldRegion(pos);
  const candidates = KANTO_POKECENTERS.filter((c) => c.region === region);
  if (candidates.length === 0) {
    return { mapId: fallbackMapId, overworld: fallbackOverworld };
  }

  let best = candidates[0];
  let bestDist =
    Math.abs(pos.x - best.overworld.x) + Math.abs(pos.y - best.overworld.y);
  for (let i = 1; i < candidates.length; i++) {
    const c = candidates[i];
    const d = Math.abs(pos.x - c.overworld.x) + Math.abs(pos.y - c.overworld.y);
    if (d < bestDist) {
      best = c;
      bestDist = d;
    }
  }
  return { mapId: best.mapId, overworld: best.overworld };
}
