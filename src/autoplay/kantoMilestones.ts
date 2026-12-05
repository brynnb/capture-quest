import type { PokemonDTO } from "@/net/generated/world_api";
import { UNIFIED_OVERWORLD_MAP_ID } from "@/phaser-game/constants";

export interface OverworldPoint {
  x: number;
  y: number;
}

export interface ProgressionContext {
  eventFlags: ReadonlySet<string>;
  inventoryItemNames: ReadonlySet<string>;
  party: readonly PokemonDTO[];
  currentMapId: number;
}

export interface KantoMilestone {
  id: string;
  title: string;
  targetMapId: number;
  overworldWaypoint: OverworldPoint;
  targetActorHints: readonly string[];
  targetLevel: number;
  nearestPokeCenterMapId: number;
  nearestPokeCenterOverworld: OverworldPoint;
  nearestMartMapId: number;
  nearestMartOverworld: OverworldPoint;
  grindAreaOverworld: OverworldPoint;
  isComplete: (ctx: ProgressionContext) => boolean;
}

export const MAP_IDS = {
  OVERWORLD: UNIFIED_OVERWORLD_MAP_ID,
  REDS_HOUSE_1F: 37,
  REDS_HOUSE_2F: 38,
  OAKS_LAB: 40,
  VIRIDIAN_POKECENTER: 41,
  VIRIDIAN_MART: 42,
  VIRIDIAN_GYM: 45,
  PEWTER_GYM: 54,
  PEWTER_MART: 56,
  PEWTER_POKECENTER: 58,
  MT_MOON_1F: 59,
  MT_MOON_B1F: 60,
  MT_MOON_B2F: 61,
  CERULEAN_POKECENTER: 64,
  CERULEAN_GYM: 65,
  CERULEAN_MART: 67,
  ROCK_TUNNEL_1F: 82,
  BILLS_HOUSE: 88,
  VERMILION_POKECENTER: 89,
  VERMILION_MART: 91,
  VERMILION_GYM: 92,
  VERMILION_DOCK: 94,
  SS_ANNE_CAPTAINS_ROOM: 101,
  VICTORY_ROAD_1F: 108,
  LANCES_ROOM: 113,
  HALL_OF_FAME: 118,
  CHAMPIONS_ROOM: 120,
  CELADON_MART_1F: 122,
  CELADON_MART_ROOF: 126,
  CELADON_POKECENTER: 133,
  CELADON_GYM: 134,
  LAVENDER_POKECENTER: 141,
  POKEMON_TOWER_1F: 142,
  POKEMON_TOWER_7F: 148,
  MR_FUJIS_HOUSE: 149,
  FUCHSIA_POKECENTER: 154,
  WARDENS_HOUSE: 155,
  FUCHSIA_GYM: 157,
  CINNABAR_GYM: 166,
  CINNABAR_POKECENTER: 171,
  INDIGO_PLATEAU_LOBBY: 174,
  SAFFRON_GYM: 178,
  SILPH_CO_1F: 181,
  SAFFRON_POKECENTER: 182,
  ROCKET_HIDEOUT_B4F: 202,
  POKEMON_MANSION_B1F: 216,
  SAFARI_ZONE_SECRET_HOUSE: 222,
  ROCK_TUNNEL_B1F: 232,
  SILPH_CO_11F: 235,
  LORELEIS_ROOM: 245,
  BRUNOS_ROOM: 246,
  AGATHAS_ROOM: 247,
} as const;

const POKECENTER_OVERWORLD = {
  VIRIDIAN: { x: 13, y: -47 },
  PEWTER: { x: 3, y: -155 },
  CERULEAN: { x: 189, y: -181 },
  VERMILION: { x: 181, y: -51 },
  LAVENDER: { x: 273, y: -113 },
  CELADON: { x: 141, y: -117 },
  FUCHSIA: { x: 129, y: 63 },
  SAFFRON: { x: 179, y: -97 },
  CINNABAR: { x: 11, y: 119 },
  INDIGO: { x: -41, y: -221 },
} as const;

const MART_OVERWORLD = {
  VIRIDIAN: { x: 19, y: -53 },
  PEWTER: { x: 13, y: -163 },
  CERULEAN: { x: 195, y: -181 },
  VERMILION: { x: 193, y: -41 },
  CELADON: { x: 110, y: -113 },
  FUCHSIA: { x: 117, y: 47 },
  SAFFRON: { x: 195, y: -115 },
  CINNABAR: { x: 15, y: 119 },
} as const;

function hasAnyFlag(ctx: ProgressionContext, flags: readonly string[]): boolean {
  for (const f of flags) {
    if (ctx.eventFlags.has(f)) return true;
  }
  return false;
}

function hasItem(ctx: ProgressionContext, name: string): boolean {
  const lower = name.toLowerCase();
  for (const item of ctx.inventoryItemNames) {
    if (item.toLowerCase() === lower) return true;
  }
  return false;
}

export const KANTO_MILESTONES: readonly KantoMilestone[] = [
  {
    id: "get_starter",
    title: "Choose Starter at Oak's Lab",
    targetMapId: MAP_IDS.OAKS_LAB,
    overworldWaypoint: { x: 10, y: 1 }, // North exit of Pallet Town triggers Oak, or Oak's Lab door (12, 11)
    targetActorHints: ["POKE_BALL", "OAK", "BULBASAUR", "CHARMANDER", "SQUIRTLE"],
    targetLevel: 5,
    nearestPokeCenterMapId: MAP_IDS.VIRIDIAN_POKECENTER,
    nearestPokeCenterOverworld: POKECENTER_OVERWORLD.VIRIDIAN,
    nearestMartMapId: MAP_IDS.VIRIDIAN_MART,
    nearestMartOverworld: MART_OVERWORLD.VIRIDIAN,
    grindAreaOverworld: { x: 10, y: -18 },
    isComplete: (ctx) =>
      ctx.party.length > 0 || hasAnyFlag(ctx, ["EVENT_GOT_STARTER"]),
  },
  {
    id: "oaks_parcel",
    title: "Pick up Oak's Parcel at Viridian Mart",
    targetMapId: MAP_IDS.VIRIDIAN_MART,
    overworldWaypoint: MART_OVERWORLD.VIRIDIAN,
    targetActorHints: ["CLERK", "OAK"],
    targetLevel: 6,
    nearestPokeCenterMapId: MAP_IDS.VIRIDIAN_POKECENTER,
    nearestPokeCenterOverworld: POKECENTER_OVERWORLD.VIRIDIAN,
    nearestMartMapId: MAP_IDS.VIRIDIAN_MART,
    nearestMartOverworld: MART_OVERWORLD.VIRIDIAN,
    grindAreaOverworld: { x: 10, y: -18 },
    isComplete: (ctx) =>
      hasItem(ctx, "OAK'S PARCEL") ||
      hasItem(ctx, "OAKS PARCEL") ||
      hasAnyFlag(ctx, [
        "EVENT_GOT_OAKS_PARCEL",
        "EVENT_GOT_POKEDEX",
        "EVENT_OAK_GOT_PARCEL",
        "EVENT_BEAT_BROCK",
      ]),
  },
  {
    id: "deliver_parcel_to_oak",
    title: "Return Parcel to Prof. Oak",
    targetMapId: MAP_IDS.OAKS_LAB,
    overworldWaypoint: { x: 12, y: 11 },
    targetActorHints: ["OAK"],
    targetLevel: 7,
    nearestPokeCenterMapId: MAP_IDS.VIRIDIAN_POKECENTER,
    nearestPokeCenterOverworld: POKECENTER_OVERWORLD.VIRIDIAN,
    nearestMartMapId: MAP_IDS.VIRIDIAN_MART,
    nearestMartOverworld: MART_OVERWORLD.VIRIDIAN,
    grindAreaOverworld: { x: 10, y: -18 },
    isComplete: (ctx) =>
      hasAnyFlag(ctx, ["EVENT_GOT_POKEDEX", "EVENT_BEAT_BROCK"]) ||
      !hasItem(ctx, "Oak's Parcel"),
  },
  {
    id: "boulder_badge",
    title: "Earn Boulder Badge (Brock)",
    targetMapId: MAP_IDS.PEWTER_GYM,
    overworldWaypoint: { x: 6, y: -163 },
    targetActorHints: ["BROCK", "SUPER_NERD"],
    targetLevel: 14,
    nearestPokeCenterMapId: MAP_IDS.PEWTER_POKECENTER,
    nearestPokeCenterOverworld: POKECENTER_OVERWORLD.PEWTER,
    nearestMartMapId: MAP_IDS.PEWTER_MART,
    nearestMartOverworld: MART_OVERWORLD.PEWTER,
    grindAreaOverworld: { x: 8, y: -92 },
    isComplete: (ctx) => hasAnyFlag(ctx, ["EVENT_BEAT_BROCK"]),
  },
  {
    id: "mt_moon",
    title: "Cross Mt. Moon to Cerulean",
    targetMapId: MAP_IDS.MT_MOON_1F,
    overworldWaypoint: { x: 98, y: -185 },
    targetActorHints: ["FOSSIL", "SUPER_NERD"],
    targetLevel: 16,
    nearestPokeCenterMapId: MAP_IDS.PEWTER_POKECENTER,
    nearestPokeCenterOverworld: POKECENTER_OVERWORLD.PEWTER,
    nearestMartMapId: MAP_IDS.PEWTER_MART,
    nearestMartOverworld: MART_OVERWORLD.PEWTER,
    grindAreaOverworld: { x: 60, y: -164 },
    isComplete: (ctx) =>
      hasAnyFlag(ctx, [
        "EVENT_GOT_DOME_FOSSIL",
        "EVENT_GOT_HELIX_FOSSIL",
        "EVENT_BEAT_MISTY",
      ]),
  },
  {
    id: "cascade_badge",
    title: "Earn Cascade Badge (Misty)",
    targetMapId: MAP_IDS.CERULEAN_GYM,
    overworldWaypoint: { x: 200, y: -179 },
    targetActorHints: ["MISTY", "BRUNETTE_GIRL"],
    targetLevel: 21,
    nearestPokeCenterMapId: MAP_IDS.CERULEAN_POKECENTER,
    nearestPokeCenterOverworld: POKECENTER_OVERWORLD.CERULEAN,
    nearestMartMapId: MAP_IDS.CERULEAN_MART,
    nearestMartOverworld: MART_OVERWORLD.CERULEAN,
    grindAreaOverworld: { x: 188, y: -216 },
    isComplete: (ctx) => hasAnyFlag(ctx, ["EVENT_BEAT_MISTY"]),
  },
  {
    id: "bills_ticket",
    title: "Help Bill for S.S. Ticket",
    targetMapId: MAP_IDS.BILLS_HOUSE,
    overworldWaypoint: { x: 245, y: -231 },
    targetActorHints: ["MONSTER", "SUPER_NERD", "BILL"],
    targetLevel: 21,
    nearestPokeCenterMapId: MAP_IDS.CERULEAN_POKECENTER,
    nearestPokeCenterOverworld: POKECENTER_OVERWORLD.CERULEAN,
    nearestMartMapId: MAP_IDS.CERULEAN_MART,
    nearestMartOverworld: MART_OVERWORLD.CERULEAN,
    grindAreaOverworld: { x: 220, y: -226 },
    isComplete: (ctx) =>
      hasAnyFlag(ctx, ["EVENT_GOT_SS_TICKET", "EVENT_GOT_HM01", "EVENT_BEAT_LT_SURGE"]) ||
      hasItem(ctx, "S.S. Ticket"),
  },
  {
    id: "ss_anne_cut",
    title: "Obtain HM01 Cut on S.S. Anne",
    targetMapId: MAP_IDS.SS_ANNE_CAPTAINS_ROOM,
    overworldWaypoint: { x: 188, y: -23 },
    targetActorHints: ["CAPTAIN"],
    targetLevel: 23,
    nearestPokeCenterMapId: MAP_IDS.VERMILION_POKECENTER,
    nearestPokeCenterOverworld: POKECENTER_OVERWORLD.VERMILION,
    nearestMartMapId: MAP_IDS.VERMILION_MART,
    nearestMartOverworld: MART_OVERWORLD.VERMILION,
    grindAreaOverworld: { x: 225, y: -38 },
    isComplete: (ctx) =>
      hasAnyFlag(ctx, ["EVENT_GOT_HM01", "EVENT_BEAT_LT_SURGE"]) ||
      hasItem(ctx, "HM01"),
  },
  {
    id: "thunder_badge",
    title: "Earn Thunder Badge (Lt. Surge)",
    targetMapId: MAP_IDS.VERMILION_GYM,
    overworldWaypoint: { x: 182, y: -35 },
    targetActorHints: ["ROCKER", "LT_SURGE"],
    targetLevel: 25,
    nearestPokeCenterMapId: MAP_IDS.VERMILION_POKECENTER,
    nearestPokeCenterOverworld: POKECENTER_OVERWORLD.VERMILION,
    nearestMartMapId: MAP_IDS.VERMILION_MART,
    nearestMartOverworld: MART_OVERWORLD.VERMILION,
    grindAreaOverworld: { x: 225, y: -38 },
    isComplete: (ctx) => hasAnyFlag(ctx, ["EVENT_BEAT_LT_SURGE"]),
  },
  {
    id: "rock_tunnel_lavender",
    title: "Cross Rock Tunnel to Lavender",
    targetMapId: MAP_IDS.ROCK_TUNNEL_1F,
    overworldWaypoint: { x: 278, y: -173 },
    targetActorHints: [],
    targetLevel: 27,
    nearestPokeCenterMapId: MAP_IDS.LAVENDER_POKECENTER,
    nearestPokeCenterOverworld: POKECENTER_OVERWORLD.LAVENDER,
    nearestMartMapId: MAP_IDS.CELADON_MART_1F,
    nearestMartOverworld: MART_OVERWORLD.CELADON,
    grindAreaOverworld: { x: 240, y: -110 },
    isComplete: (ctx) =>
      hasAnyFlag(ctx, ["EVENT_BEAT_ERIKA", "EVENT_GOT_POKE_FLUTE", "EVENT_GOT_SILPH_SCOPE"]),
  },
  {
    id: "rainbow_badge",
    title: "Earn Rainbow Badge (Erika)",
    targetMapId: MAP_IDS.CELADON_GYM,
    overworldWaypoint: { x: 112, y: -99 },
    targetActorHints: ["ERIKA", "BEAUTY"],
    targetLevel: 30,
    nearestPokeCenterMapId: MAP_IDS.CELADON_POKECENTER,
    nearestPokeCenterOverworld: POKECENTER_OVERWORLD.CELADON,
    nearestMartMapId: MAP_IDS.CELADON_MART_1F,
    nearestMartOverworld: MART_OVERWORLD.CELADON,
    grindAreaOverworld: { x: 160, y: -110 },
    isComplete: (ctx) => hasAnyFlag(ctx, ["EVENT_BEAT_ERIKA"]),
  },
  {
    id: "rocket_hideout_silph_scope",
    title: "Obtain Silph Scope (Rocket Hideout)",
    targetMapId: MAP_IDS.ROCKET_HIDEOUT_B4F,
    overworldWaypoint: { x: 128, y: -107 },
    targetActorHints: ["GIOVANNI", "ROCKET"],
    targetLevel: 31,
    nearestPokeCenterMapId: MAP_IDS.CELADON_POKECENTER,
    nearestPokeCenterOverworld: POKECENTER_OVERWORLD.CELADON,
    nearestMartMapId: MAP_IDS.CELADON_MART_1F,
    nearestMartOverworld: MART_OVERWORLD.CELADON,
    grindAreaOverworld: { x: 160, y: -110 },
    isComplete: (ctx) =>
      hasAnyFlag(ctx, ["EVENT_BEAT_ROCKET_HIDEOUT_GIOVANNI", "EVENT_GOT_POKE_FLUTE"]) ||
      hasItem(ctx, "Silph Scope"),
  },
  {
    id: "pokemon_tower_flute",
    title: "Rescue Mr. Fuji for Poké Flute",
    targetMapId: MAP_IDS.POKEMON_TOWER_7F,
    overworldWaypoint: { x: 284, y: -113 },
    targetActorHints: ["MR_FUJI", "ROCKET"],
    targetLevel: 33,
    nearestPokeCenterMapId: MAP_IDS.LAVENDER_POKECENTER,
    nearestPokeCenterOverworld: POKECENTER_OVERWORLD.LAVENDER,
    nearestMartMapId: MAP_IDS.CELADON_MART_1F,
    nearestMartOverworld: MART_OVERWORLD.CELADON,
    grindAreaOverworld: { x: 240, y: -110 },
    isComplete: (ctx) =>
      hasAnyFlag(ctx, ["EVENT_GOT_POKE_FLUTE", "EVENT_RESCUED_MR_FUJI"]) ||
      hasItem(ctx, "Poke Flute"),
  },
  {
    id: "wake_snorlax",
    title: "Clear Snorlax on Cycling Road / Route 12",
    targetMapId: MAP_IDS.OVERWORLD,
    overworldWaypoint: { x: 86, y: -109 },
    targetActorHints: ["SNORLAX"],
    targetLevel: 34,
    nearestPokeCenterMapId: MAP_IDS.CELADON_POKECENTER,
    nearestPokeCenterOverworld: POKECENTER_OVERWORLD.CELADON,
    nearestMartMapId: MAP_IDS.CELADON_MART_1F,
    nearestMartOverworld: MART_OVERWORLD.CELADON,
    grindAreaOverworld: { x: 160, y: -110 },
    isComplete: (ctx) =>
      hasAnyFlag(ctx, [
        "EVENT_BEAT_ROUTE16_SNORLAX",
        "EVENT_BEAT_ROUTE12_SNORLAX",
        "EVENT_BEAT_KOGA",
      ]),
  },
  {
    id: "safari_surf_strength",
    title: "Get HM03 Surf & HM04 Strength",
    targetMapId: MAP_IDS.SAFARI_ZONE_SECRET_HOUSE,
    overworldWaypoint: { x: 128, y: 39 },
    targetActorHints: ["FISHING_GURU", "WARDEN"],
    targetLevel: 36,
    nearestPokeCenterMapId: MAP_IDS.FUCHSIA_POKECENTER,
    nearestPokeCenterOverworld: POKECENTER_OVERWORLD.FUCHSIA,
    nearestMartMapId: MAP_IDS.FUCHSIA_POKECENTER,
    nearestMartOverworld: MART_OVERWORLD.FUCHSIA,
    grindAreaOverworld: { x: 175, y: 52 },
    isComplete: (ctx) =>
      (hasAnyFlag(ctx, ["EVENT_GOT_HM03"]) || hasItem(ctx, "HM03")) &&
      (hasAnyFlag(ctx, ["EVENT_GOT_HM04"]) || hasItem(ctx, "HM04")),
  },
  {
    id: "soul_badge",
    title: "Earn Soul Badge (Koga)",
    targetMapId: MAP_IDS.FUCHSIA_GYM,
    overworldWaypoint: { x: 115, y: 63 },
    targetActorHints: ["KOGA"],
    targetLevel: 42,
    nearestPokeCenterMapId: MAP_IDS.FUCHSIA_POKECENTER,
    nearestPokeCenterOverworld: POKECENTER_OVERWORLD.FUCHSIA,
    nearestMartMapId: MAP_IDS.FUCHSIA_POKECENTER,
    nearestMartOverworld: MART_OVERWORLD.FUCHSIA,
    grindAreaOverworld: { x: 175, y: 52 },
    isComplete: (ctx) => hasAnyFlag(ctx, ["EVENT_BEAT_KOGA"]),
  },
  {
    id: "silph_co_giovanni",
    title: "Liberate Silph Co. (Giovanni)",
    targetMapId: MAP_IDS.SILPH_CO_11F,
    overworldWaypoint: { x: 188, y: -105 },
    targetActorHints: ["GIOVANNI", "SILPH_PRESIDENT"],
    targetLevel: 43,
    nearestPokeCenterMapId: MAP_IDS.SAFFRON_POKECENTER,
    nearestPokeCenterOverworld: POKECENTER_OVERWORLD.SAFFRON,
    nearestMartMapId: MAP_IDS.SAFFRON_POKECENTER,
    nearestMartOverworld: MART_OVERWORLD.SAFFRON,
    grindAreaOverworld: { x: 175, y: 52 },
    isComplete: (ctx) =>
      hasAnyFlag(ctx, ["EVENT_BEAT_SILPH_CO_GIOVANNI", "EVENT_BEAT_SABRINA"]),
  },
  {
    id: "marsh_badge",
    title: "Earn Marsh Badge (Sabrina)",
    targetMapId: MAP_IDS.SAFFRON_GYM,
    overworldWaypoint: { x: 204, y: -123 },
    targetActorHints: ["SABRINA", "GIRL"],
    targetLevel: 44,
    nearestPokeCenterMapId: MAP_IDS.SAFFRON_POKECENTER,
    nearestPokeCenterOverworld: POKECENTER_OVERWORLD.SAFFRON,
    nearestMartMapId: MAP_IDS.SAFFRON_POKECENTER,
    nearestMartOverworld: MART_OVERWORLD.SAFFRON,
    grindAreaOverworld: { x: 175, y: 52 },
    isComplete: (ctx) => hasAnyFlag(ctx, ["EVENT_BEAT_SABRINA"]),
  },
  {
    id: "volcano_badge",
    title: "Earn Volcano Badge (Blaine)",
    targetMapId: MAP_IDS.CINNABAR_GYM,
    overworldWaypoint: { x: 18, y: 111 },
    targetActorHints: ["BLAINE", "MIDDLE_AGED_MAN"],
    targetLevel: 48,
    nearestPokeCenterMapId: MAP_IDS.CINNABAR_POKECENTER,
    nearestPokeCenterOverworld: POKECENTER_OVERWORLD.CINNABAR,
    nearestMartMapId: MAP_IDS.CINNABAR_POKECENTER,
    nearestMartOverworld: MART_OVERWORLD.CINNABAR,
    grindAreaOverworld: { x: 10, y: 60 },
    isComplete: (ctx) => hasAnyFlag(ctx, ["EVENT_BEAT_BLAINE"]),
  },
  {
    id: "earth_badge",
    title: "Earn Earth Badge (Giovanni)",
    targetMapId: MAP_IDS.VIRIDIAN_GYM,
    overworldWaypoint: { x: 22, y: -65 },
    targetActorHints: ["GIOVANNI"],
    targetLevel: 51,
    nearestPokeCenterMapId: MAP_IDS.VIRIDIAN_POKECENTER,
    nearestPokeCenterOverworld: POKECENTER_OVERWORLD.VIRIDIAN,
    nearestMartMapId: MAP_IDS.VIRIDIAN_MART,
    nearestMartOverworld: MART_OVERWORLD.VIRIDIAN,
    grindAreaOverworld: { x: 10, y: 60 },
    isComplete: (ctx) => hasAnyFlag(ctx, ["EVENT_BEAT_VIRIDIAN_GYM_GIOVANNI"]),
  },
  {
    id: "victory_road",
    title: "Reach Indigo Plateau via Victory Road",
    targetMapId: MAP_IDS.INDIGO_PLATEAU_LOBBY,
    overworldWaypoint: { x: -41, y: -221 },
    targetActorHints: ["NURSE"],
    targetLevel: 55,
    nearestPokeCenterMapId: MAP_IDS.INDIGO_PLATEAU_LOBBY,
    nearestPokeCenterOverworld: POKECENTER_OVERWORLD.INDIGO,
    nearestMartMapId: MAP_IDS.INDIGO_PLATEAU_LOBBY,
    nearestMartOverworld: POKECENTER_OVERWORLD.INDIGO,
    grindAreaOverworld: { x: -40, y: -140 },
    isComplete: (ctx) =>
      ctx.currentMapId === MAP_IDS.INDIGO_PLATEAU_LOBBY ||
      ctx.currentMapId === MAP_IDS.LORELEIS_ROOM ||
      ctx.currentMapId === MAP_IDS.BRUNOS_ROOM ||
      ctx.currentMapId === MAP_IDS.AGATHAS_ROOM ||
      ctx.currentMapId === MAP_IDS.LANCES_ROOM ||
      ctx.currentMapId === MAP_IDS.CHAMPIONS_ROOM ||
      hasAnyFlag(ctx, [
        "EVENT_BEAT_LORELEIS_ROOM_TRAINER_0",
        "EVENT_LORELEI_POST_BATTLE_DONE",
        "EVENT_BEAT_CHAMPION_RIVAL",
        "EVENT_HALL_OF_FAME_DONE",
      ]),
  },
  {
    id: "elite_four_champion",
    title: "Conquer Elite Four & Enter Hall of Fame",
    targetMapId: MAP_IDS.LORELEIS_ROOM,
    overworldWaypoint: { x: -41, y: -221 },
    targetActorHints: ["LORELEI", "BRUNO", "AGATHA", "LANCE", "BLUE"],
    targetLevel: 58,
    nearestPokeCenterMapId: MAP_IDS.INDIGO_PLATEAU_LOBBY,
    nearestPokeCenterOverworld: POKECENTER_OVERWORLD.INDIGO,
    nearestMartMapId: MAP_IDS.INDIGO_PLATEAU_LOBBY,
    nearestMartOverworld: POKECENTER_OVERWORLD.INDIGO,
    grindAreaOverworld: { x: -40, y: -140 },
    isComplete: (ctx) =>
      hasAnyFlag(ctx, ["EVENT_BEAT_CHAMPION_RIVAL", "EVENT_HALL_OF_FAME_DONE"]),
  },
];

export function selectActiveMilestone(ctx: ProgressionContext): {
  milestone: KantoMilestone | null;
  completedCount: number;
  totalCount: number;
} {
  let completedCount = 0;
  let active: KantoMilestone | null = null;
  let localRoomMatch: KantoMilestone | null = null;
  for (const m of KANTO_MILESTONES) {
    if (m.isComplete(ctx)) {
      completedCount++;
    } else {
      if (!active) active = m;
      // If the player is already inside a specific incomplete interior milestone
      // (e.g., a Gym, S.S. Anne, Silph Co., or Elite Four room), finish it first.
      if (
        !localRoomMatch &&
        ctx.currentMapId > 36 &&
        ctx.currentMapId !== UNIFIED_OVERWORLD_MAP_ID &&
        (m.targetMapId === ctx.currentMapId ||
          (m.id === "elite_four_champion" &&
            (ctx.currentMapId === MAP_IDS.LORELEIS_ROOM ||
              ctx.currentMapId === MAP_IDS.BRUNOS_ROOM ||
              ctx.currentMapId === MAP_IDS.AGATHAS_ROOM ||
              ctx.currentMapId === MAP_IDS.LANCES_ROOM ||
              ctx.currentMapId === MAP_IDS.CHAMPIONS_ROOM)))
      ) {
        localRoomMatch = m;
      }
    }
  }
  return {
    milestone: localRoomMatch ?? active,
    completedCount,
    totalCount: KANTO_MILESTONES.length,
  };
}
