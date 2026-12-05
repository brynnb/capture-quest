/**
 * Auto-generated from public/phaser/pokemon.db for Completionist 150 Pokédex mode.
 * Contains all Kanto wild encounter zones, evolution chains, and static/gift/legendary targets.
 */

export type WildEncounterType = "grass" | "water" | "good_rod" | "super_rod";

export interface WildZoneSpecies {
  readonly speciesId: number;
  readonly name: string;
  readonly minLevel: number;
  readonly maxLevel: number;
  readonly encounterType: WildEncounterType;
}

export interface WildEncounterZone {
  readonly mapId: number;
  readonly mapName: string;
  readonly displayName: string;
  readonly isOverworld: boolean;
  readonly overworldBounds?: {
    readonly xMin: number;
    readonly xMax: number;
    readonly yMin: number;
    readonly yMax: number;
  };
  readonly overworldWaypoint: { readonly x: number; readonly y: number };
  readonly requiresSurf?: boolean;
  readonly requiresChampion?: boolean;
  readonly requiresAllBadges?: boolean;
  readonly requiresSilphScope?: boolean;
  readonly isSafari?: boolean;
  readonly species: readonly WildZoneSpecies[];
}

export interface PokemonEvolutionEntry {
  readonly sourceId: number;
  readonly targetId: number;
  readonly targetName: string;
  readonly method: "level" | "item" | "trade";
  readonly level?: number;
  readonly itemName?: string;
}

export interface StaticPokemonTarget {
  readonly id: string;
  readonly speciesIds: readonly number[];
  readonly displayName: string;
  readonly targetMapId: number;
  readonly overworldWaypoint: { readonly x: number; readonly y: number };
  readonly actorHints: readonly string[];
  readonly minRecommendedLevel: number;
  readonly requiredItem?: string;
  readonly requiresSurf?: boolean;
  readonly requiresAllBadges?: boolean;
  readonly requiresChampion?: boolean;
  readonly completionFlag?: string;
}

export const WILD_ENCOUNTER_ZONES: readonly WildEncounterZone[] = [
  {
    "mapId": 0,
    "mapName": "PALLET_TOWN",
    "displayName": "Pallet Town",
    "isOverworld": true,
    "overworldWaypoint": {
      "x": 10,
      "y": 9
    },
    "species": [
      {
        "speciesId": 60,
        "name": "POLIWAG",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 72,
        "name": "TENTACOOL",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      }
    ],
    "overworldBounds": {
      "xMin": 0,
      "xMax": 19,
      "yMin": 0,
      "yMax": 17
    }
  },
  {
    "mapId": 1,
    "mapName": "VIRIDIAN_CITY",
    "displayName": "Viridian City",
    "isOverworld": true,
    "overworldWaypoint": {
      "x": 10,
      "y": -54
    },
    "species": [
      {
        "speciesId": 60,
        "name": "POLIWAG",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 72,
        "name": "TENTACOOL",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      }
    ],
    "overworldBounds": {
      "xMin": -10,
      "xMax": 29,
      "yMin": -72,
      "yMax": -37
    }
  },
  {
    "mapId": 3,
    "mapName": "CERULEAN_CITY",
    "displayName": "Cerulean City",
    "isOverworld": true,
    "overworldWaypoint": {
      "x": 190,
      "y": -180
    },
    "species": [
      {
        "speciesId": 118,
        "name": "GOLDEEN",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 98,
        "name": "KRABBY",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 54,
        "name": "PSYDUCK",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      }
    ],
    "overworldBounds": {
      "xMin": 170,
      "xMax": 209,
      "yMin": -198,
      "yMax": -163
    }
  },
  {
    "mapId": 5,
    "mapName": "VERMILION_CITY",
    "displayName": "Vermilion City",
    "isOverworld": true,
    "overworldWaypoint": {
      "x": 190,
      "y": -36
    },
    "species": [
      {
        "speciesId": 98,
        "name": "KRABBY",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 90,
        "name": "SHELLDER",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      }
    ],
    "overworldBounds": {
      "xMin": 170,
      "xMax": 209,
      "yMin": -54,
      "yMax": -19
    }
  },
  {
    "mapId": 6,
    "mapName": "CELADON_CITY",
    "displayName": "Celadon City",
    "isOverworld": true,
    "overworldWaypoint": {
      "x": 125,
      "y": -108
    },
    "species": [
      {
        "speciesId": 61,
        "name": "POLIWHIRL",
        "minLevel": 23,
        "maxLevel": 23,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 79,
        "name": "SLOWPOKE",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      }
    ],
    "overworldBounds": {
      "xMin": 100,
      "xMax": 149,
      "yMin": -126,
      "yMax": -91
    }
  },
  {
    "mapId": 7,
    "mapName": "FUCHSIA_CITY",
    "displayName": "Fuchsia City",
    "isOverworld": true,
    "overworldWaypoint": {
      "x": 130,
      "y": 54
    },
    "species": [
      {
        "speciesId": 118,
        "name": "GOLDEEN",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 98,
        "name": "KRABBY",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 129,
        "name": "MAGIKARP",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 119,
        "name": "SEAKING",
        "minLevel": 23,
        "maxLevel": 23,
        "encounterType": "super_rod"
      }
    ],
    "overworldBounds": {
      "xMin": 110,
      "xMax": 149,
      "yMin": 36,
      "yMax": 71
    }
  },
  {
    "mapId": 8,
    "mapName": "CINNABAR_ISLAND",
    "displayName": "Cinnabar Island",
    "isOverworld": true,
    "overworldWaypoint": {
      "x": 10,
      "y": 117
    },
    "species": [
      {
        "speciesId": 118,
        "name": "GOLDEEN",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 116,
        "name": "HORSEA",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 90,
        "name": "SHELLDER",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 120,
        "name": "STARYU",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      }
    ],
    "overworldBounds": {
      "xMin": 0,
      "xMax": 19,
      "yMin": 108,
      "yMax": 125
    }
  },
  {
    "mapId": 12,
    "mapName": "ROUTE_1",
    "displayName": "Route 1",
    "isOverworld": true,
    "overworldWaypoint": {
      "x": 10,
      "y": -18
    },
    "species": [
      {
        "speciesId": 16,
        "name": "PIDGEY",
        "minLevel": 2,
        "maxLevel": 5,
        "encounterType": "grass"
      },
      {
        "speciesId": 19,
        "name": "RATTATA",
        "minLevel": 2,
        "maxLevel": 4,
        "encounterType": "grass"
      }
    ],
    "overworldBounds": {
      "xMin": 0,
      "xMax": 19,
      "yMin": -36,
      "yMax": -1
    }
  },
  {
    "mapId": 13,
    "mapName": "ROUTE_2",
    "displayName": "Route 2",
    "isOverworld": true,
    "overworldWaypoint": {
      "x": 10,
      "y": -108
    },
    "species": [
      {
        "speciesId": 10,
        "name": "CATERPIE",
        "minLevel": 3,
        "maxLevel": 5,
        "encounterType": "grass"
      },
      {
        "speciesId": 16,
        "name": "PIDGEY",
        "minLevel": 3,
        "maxLevel": 5,
        "encounterType": "grass"
      },
      {
        "speciesId": 19,
        "name": "RATTATA",
        "minLevel": 2,
        "maxLevel": 5,
        "encounterType": "grass"
      },
      {
        "speciesId": 13,
        "name": "WEEDLE",
        "minLevel": 3,
        "maxLevel": 5,
        "encounterType": "grass"
      }
    ],
    "overworldBounds": {
      "xMin": 0,
      "xMax": 19,
      "yMin": -144,
      "yMax": -73
    }
  },
  {
    "mapId": 14,
    "mapName": "ROUTE_3",
    "displayName": "Route 3",
    "isOverworld": true,
    "overworldWaypoint": {
      "x": 65,
      "y": -163
    },
    "species": [
      {
        "speciesId": 39,
        "name": "JIGGLYPUFF",
        "minLevel": 3,
        "maxLevel": 7,
        "encounterType": "grass"
      },
      {
        "speciesId": 16,
        "name": "PIDGEY",
        "minLevel": 6,
        "maxLevel": 8,
        "encounterType": "grass"
      },
      {
        "speciesId": 21,
        "name": "SPEAROW",
        "minLevel": 5,
        "maxLevel": 8,
        "encounterType": "grass"
      }
    ],
    "overworldBounds": {
      "xMin": 30,
      "xMax": 99,
      "yMin": -172,
      "yMax": -155
    }
  },
  {
    "mapId": 15,
    "mapName": "ROUTE_4",
    "displayName": "Route 4",
    "isOverworld": true,
    "overworldWaypoint": {
      "x": 125,
      "y": -181
    },
    "species": [
      {
        "speciesId": 23,
        "name": "EKANS",
        "minLevel": 6,
        "maxLevel": 12,
        "encounterType": "grass"
      },
      {
        "speciesId": 19,
        "name": "RATTATA",
        "minLevel": 8,
        "maxLevel": 12,
        "encounterType": "grass"
      },
      {
        "speciesId": 27,
        "name": "SANDSHREW",
        "minLevel": 6,
        "maxLevel": 12,
        "encounterType": "grass"
      },
      {
        "speciesId": 21,
        "name": "SPEAROW",
        "minLevel": 8,
        "maxLevel": 12,
        "encounterType": "grass"
      },
      {
        "speciesId": 118,
        "name": "GOLDEEN",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 98,
        "name": "KRABBY",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 54,
        "name": "PSYDUCK",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      }
    ],
    "overworldBounds": {
      "xMin": 80,
      "xMax": 169,
      "yMin": -190,
      "yMax": -173
    }
  },
  {
    "mapId": 16,
    "mapName": "ROUTE_5",
    "displayName": "Route 5",
    "isOverworld": true,
    "overworldWaypoint": {
      "x": 190,
      "y": -144
    },
    "species": [
      {
        "speciesId": 69,
        "name": "BELLSPROUT",
        "minLevel": 13,
        "maxLevel": 16,
        "encounterType": "grass"
      },
      {
        "speciesId": 56,
        "name": "MANKEY",
        "minLevel": 10,
        "maxLevel": 16,
        "encounterType": "grass"
      },
      {
        "speciesId": 52,
        "name": "MEOWTH",
        "minLevel": 10,
        "maxLevel": 16,
        "encounterType": "grass"
      },
      {
        "speciesId": 43,
        "name": "ODDISH",
        "minLevel": 13,
        "maxLevel": 16,
        "encounterType": "grass"
      },
      {
        "speciesId": 16,
        "name": "PIDGEY",
        "minLevel": 13,
        "maxLevel": 16,
        "encounterType": "grass"
      }
    ],
    "overworldBounds": {
      "xMin": 180,
      "xMax": 199,
      "yMin": -162,
      "yMax": -127
    }
  },
  {
    "mapId": 17,
    "mapName": "ROUTE_6",
    "displayName": "Route 6",
    "isOverworld": true,
    "overworldWaypoint": {
      "x": 190,
      "y": -72
    },
    "species": [
      {
        "speciesId": 69,
        "name": "BELLSPROUT",
        "minLevel": 13,
        "maxLevel": 16,
        "encounterType": "grass"
      },
      {
        "speciesId": 56,
        "name": "MANKEY",
        "minLevel": 10,
        "maxLevel": 16,
        "encounterType": "grass"
      },
      {
        "speciesId": 52,
        "name": "MEOWTH",
        "minLevel": 10,
        "maxLevel": 16,
        "encounterType": "grass"
      },
      {
        "speciesId": 43,
        "name": "ODDISH",
        "minLevel": 13,
        "maxLevel": 16,
        "encounterType": "grass"
      },
      {
        "speciesId": 16,
        "name": "PIDGEY",
        "minLevel": 13,
        "maxLevel": 16,
        "encounterType": "grass"
      },
      {
        "speciesId": 98,
        "name": "KRABBY",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 90,
        "name": "SHELLDER",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      }
    ],
    "overworldBounds": {
      "xMin": 180,
      "xMax": 199,
      "yMin": -90,
      "yMax": -55
    }
  },
  {
    "mapId": 18,
    "mapName": "ROUTE_7",
    "displayName": "Route 7",
    "isOverworld": true,
    "overworldWaypoint": {
      "x": 160,
      "y": -109
    },
    "species": [
      {
        "speciesId": 69,
        "name": "BELLSPROUT",
        "minLevel": 19,
        "maxLevel": 22,
        "encounterType": "grass"
      },
      {
        "speciesId": 58,
        "name": "GROWLITHE",
        "minLevel": 18,
        "maxLevel": 20,
        "encounterType": "grass"
      },
      {
        "speciesId": 56,
        "name": "MANKEY",
        "minLevel": 17,
        "maxLevel": 20,
        "encounterType": "grass"
      },
      {
        "speciesId": 52,
        "name": "MEOWTH",
        "minLevel": 17,
        "maxLevel": 20,
        "encounterType": "grass"
      },
      {
        "speciesId": 43,
        "name": "ODDISH",
        "minLevel": 19,
        "maxLevel": 22,
        "encounterType": "grass"
      },
      {
        "speciesId": 16,
        "name": "PIDGEY",
        "minLevel": 19,
        "maxLevel": 22,
        "encounterType": "grass"
      },
      {
        "speciesId": 37,
        "name": "VULPIX",
        "minLevel": 18,
        "maxLevel": 20,
        "encounterType": "grass"
      }
    ],
    "overworldBounds": {
      "xMin": 150,
      "xMax": 169,
      "yMin": -118,
      "yMax": -101
    }
  },
  {
    "mapId": 19,
    "mapName": "ROUTE_8",
    "displayName": "Route 8",
    "isOverworld": true,
    "overworldWaypoint": {
      "x": 240,
      "y": -109
    },
    "species": [
      {
        "speciesId": 23,
        "name": "EKANS",
        "minLevel": 17,
        "maxLevel": 19,
        "encounterType": "grass"
      },
      {
        "speciesId": 58,
        "name": "GROWLITHE",
        "minLevel": 15,
        "maxLevel": 18,
        "encounterType": "grass"
      },
      {
        "speciesId": 56,
        "name": "MANKEY",
        "minLevel": 18,
        "maxLevel": 20,
        "encounterType": "grass"
      },
      {
        "speciesId": 52,
        "name": "MEOWTH",
        "minLevel": 18,
        "maxLevel": 20,
        "encounterType": "grass"
      },
      {
        "speciesId": 16,
        "name": "PIDGEY",
        "minLevel": 18,
        "maxLevel": 20,
        "encounterType": "grass"
      },
      {
        "speciesId": 27,
        "name": "SANDSHREW",
        "minLevel": 17,
        "maxLevel": 19,
        "encounterType": "grass"
      },
      {
        "speciesId": 37,
        "name": "VULPIX",
        "minLevel": 15,
        "maxLevel": 18,
        "encounterType": "grass"
      }
    ],
    "overworldBounds": {
      "xMin": 210,
      "xMax": 269,
      "yMin": -118,
      "yMax": -101
    }
  },
  {
    "mapId": 20,
    "mapName": "ROUTE_9",
    "displayName": "Route 9",
    "isOverworld": true,
    "overworldWaypoint": {
      "x": 240,
      "y": -181
    },
    "species": [
      {
        "speciesId": 23,
        "name": "EKANS",
        "minLevel": 11,
        "maxLevel": 17,
        "encounterType": "grass"
      },
      {
        "speciesId": 19,
        "name": "RATTATA",
        "minLevel": 14,
        "maxLevel": 17,
        "encounterType": "grass"
      },
      {
        "speciesId": 27,
        "name": "SANDSHREW",
        "minLevel": 11,
        "maxLevel": 17,
        "encounterType": "grass"
      },
      {
        "speciesId": 21,
        "name": "SPEAROW",
        "minLevel": 13,
        "maxLevel": 17,
        "encounterType": "grass"
      }
    ],
    "overworldBounds": {
      "xMin": 210,
      "xMax": 269,
      "yMin": -190,
      "yMax": -173
    }
  },
  {
    "mapId": 21,
    "mapName": "ROUTE_10",
    "displayName": "Route 10",
    "isOverworld": true,
    "overworldWaypoint": {
      "x": 280,
      "y": -154
    },
    "species": [
      {
        "speciesId": 23,
        "name": "EKANS",
        "minLevel": 11,
        "maxLevel": 17,
        "encounterType": "grass"
      },
      {
        "speciesId": 27,
        "name": "SANDSHREW",
        "minLevel": 11,
        "maxLevel": 17,
        "encounterType": "grass"
      },
      {
        "speciesId": 21,
        "name": "SPEAROW",
        "minLevel": 13,
        "maxLevel": 17,
        "encounterType": "grass"
      },
      {
        "speciesId": 100,
        "name": "VOLTORB",
        "minLevel": 14,
        "maxLevel": 17,
        "encounterType": "grass"
      },
      {
        "speciesId": 61,
        "name": "POLIWHIRL",
        "minLevel": 23,
        "maxLevel": 23,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 79,
        "name": "SLOWPOKE",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      }
    ],
    "overworldBounds": {
      "xMin": 270,
      "xMax": 289,
      "yMin": -190,
      "yMax": -119
    }
  },
  {
    "mapId": 22,
    "mapName": "ROUTE_11",
    "displayName": "Route 11",
    "isOverworld": true,
    "overworldWaypoint": {
      "x": 240,
      "y": -37
    },
    "species": [
      {
        "speciesId": 96,
        "name": "DROWZEE",
        "minLevel": 9,
        "maxLevel": 15,
        "encounterType": "grass"
      },
      {
        "speciesId": 23,
        "name": "EKANS",
        "minLevel": 12,
        "maxLevel": 15,
        "encounterType": "grass"
      },
      {
        "speciesId": 27,
        "name": "SANDSHREW",
        "minLevel": 12,
        "maxLevel": 15,
        "encounterType": "grass"
      },
      {
        "speciesId": 21,
        "name": "SPEAROW",
        "minLevel": 13,
        "maxLevel": 17,
        "encounterType": "grass"
      },
      {
        "speciesId": 98,
        "name": "KRABBY",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 90,
        "name": "SHELLDER",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      }
    ],
    "overworldBounds": {
      "xMin": 210,
      "xMax": 269,
      "yMin": -46,
      "yMax": -29
    }
  },
  {
    "mapId": 23,
    "mapName": "ROUTE_12",
    "displayName": "Route 12",
    "isOverworld": true,
    "overworldWaypoint": {
      "x": 280,
      "y": -46
    },
    "species": [
      {
        "speciesId": 69,
        "name": "BELLSPROUT",
        "minLevel": 22,
        "maxLevel": 26,
        "encounterType": "grass"
      },
      {
        "speciesId": 44,
        "name": "GLOOM",
        "minLevel": 28,
        "maxLevel": 30,
        "encounterType": "grass"
      },
      {
        "speciesId": 43,
        "name": "ODDISH",
        "minLevel": 22,
        "maxLevel": 26,
        "encounterType": "grass"
      },
      {
        "speciesId": 16,
        "name": "PIDGEY",
        "minLevel": 23,
        "maxLevel": 27,
        "encounterType": "grass"
      },
      {
        "speciesId": 48,
        "name": "VENONAT",
        "minLevel": 24,
        "maxLevel": 26,
        "encounterType": "grass"
      },
      {
        "speciesId": 70,
        "name": "WEEPINBELL",
        "minLevel": 28,
        "maxLevel": 30,
        "encounterType": "grass"
      },
      {
        "speciesId": 118,
        "name": "GOLDEEN",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 98,
        "name": "KRABBY",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 129,
        "name": "MAGIKARP",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 72,
        "name": "TENTACOOL",
        "minLevel": 5,
        "maxLevel": 5,
        "encounterType": "super_rod"
      }
    ],
    "overworldBounds": {
      "xMin": 270,
      "xMax": 289,
      "yMin": -100,
      "yMax": 7
    }
  },
  {
    "mapId": 24,
    "mapName": "ROUTE_13",
    "displayName": "Route 13",
    "isOverworld": true,
    "overworldWaypoint": {
      "x": 260,
      "y": 17
    },
    "species": [
      {
        "speciesId": 69,
        "name": "BELLSPROUT",
        "minLevel": 22,
        "maxLevel": 26,
        "encounterType": "grass"
      },
      {
        "speciesId": 132,
        "name": "DITTO",
        "minLevel": 25,
        "maxLevel": 25,
        "encounterType": "grass"
      },
      {
        "speciesId": 44,
        "name": "GLOOM",
        "minLevel": 28,
        "maxLevel": 30,
        "encounterType": "grass"
      },
      {
        "speciesId": 43,
        "name": "ODDISH",
        "minLevel": 22,
        "maxLevel": 26,
        "encounterType": "grass"
      },
      {
        "speciesId": 16,
        "name": "PIDGEY",
        "minLevel": 25,
        "maxLevel": 27,
        "encounterType": "grass"
      },
      {
        "speciesId": 48,
        "name": "VENONAT",
        "minLevel": 24,
        "maxLevel": 26,
        "encounterType": "grass"
      },
      {
        "speciesId": 70,
        "name": "WEEPINBELL",
        "minLevel": 28,
        "maxLevel": 30,
        "encounterType": "grass"
      },
      {
        "speciesId": 118,
        "name": "GOLDEEN",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 98,
        "name": "KRABBY",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 129,
        "name": "MAGIKARP",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 72,
        "name": "TENTACOOL",
        "minLevel": 5,
        "maxLevel": 5,
        "encounterType": "super_rod"
      }
    ],
    "overworldBounds": {
      "xMin": 230,
      "xMax": 289,
      "yMin": 8,
      "yMax": 25
    }
  },
  {
    "mapId": 25,
    "mapName": "ROUTE_14",
    "displayName": "Route 14",
    "isOverworld": true,
    "overworldWaypoint": {
      "x": 220,
      "y": 35
    },
    "species": [
      {
        "speciesId": 69,
        "name": "BELLSPROUT",
        "minLevel": 22,
        "maxLevel": 26,
        "encounterType": "grass"
      },
      {
        "speciesId": 132,
        "name": "DITTO",
        "minLevel": 23,
        "maxLevel": 23,
        "encounterType": "grass"
      },
      {
        "speciesId": 44,
        "name": "GLOOM",
        "minLevel": 30,
        "maxLevel": 30,
        "encounterType": "grass"
      },
      {
        "speciesId": 43,
        "name": "ODDISH",
        "minLevel": 22,
        "maxLevel": 26,
        "encounterType": "grass"
      },
      {
        "speciesId": 17,
        "name": "PIDGEOTTO",
        "minLevel": 28,
        "maxLevel": 30,
        "encounterType": "grass"
      },
      {
        "speciesId": 16,
        "name": "PIDGEY",
        "minLevel": 26,
        "maxLevel": 26,
        "encounterType": "grass"
      },
      {
        "speciesId": 48,
        "name": "VENONAT",
        "minLevel": 24,
        "maxLevel": 26,
        "encounterType": "grass"
      },
      {
        "speciesId": 70,
        "name": "WEEPINBELL",
        "minLevel": 30,
        "maxLevel": 30,
        "encounterType": "grass"
      }
    ],
    "overworldBounds": {
      "xMin": 210,
      "xMax": 229,
      "yMin": 8,
      "yMax": 61
    }
  },
  {
    "mapId": 26,
    "mapName": "ROUTE_15",
    "displayName": "Route 15",
    "isOverworld": true,
    "overworldWaypoint": {
      "x": 180,
      "y": 53
    },
    "species": [
      {
        "speciesId": 69,
        "name": "BELLSPROUT",
        "minLevel": 22,
        "maxLevel": 26,
        "encounterType": "grass"
      },
      {
        "speciesId": 132,
        "name": "DITTO",
        "minLevel": 26,
        "maxLevel": 26,
        "encounterType": "grass"
      },
      {
        "speciesId": 44,
        "name": "GLOOM",
        "minLevel": 30,
        "maxLevel": 30,
        "encounterType": "grass"
      },
      {
        "speciesId": 43,
        "name": "ODDISH",
        "minLevel": 22,
        "maxLevel": 26,
        "encounterType": "grass"
      },
      {
        "speciesId": 17,
        "name": "PIDGEOTTO",
        "minLevel": 28,
        "maxLevel": 30,
        "encounterType": "grass"
      },
      {
        "speciesId": 16,
        "name": "PIDGEY",
        "minLevel": 23,
        "maxLevel": 23,
        "encounterType": "grass"
      },
      {
        "speciesId": 48,
        "name": "VENONAT",
        "minLevel": 26,
        "maxLevel": 28,
        "encounterType": "grass"
      },
      {
        "speciesId": 70,
        "name": "WEEPINBELL",
        "minLevel": 30,
        "maxLevel": 30,
        "encounterType": "grass"
      }
    ],
    "overworldBounds": {
      "xMin": 150,
      "xMax": 209,
      "yMin": 44,
      "yMax": 61
    }
  },
  {
    "mapId": 27,
    "mapName": "ROUTE_16",
    "displayName": "Route 16",
    "isOverworld": true,
    "overworldWaypoint": {
      "x": 80,
      "y": -109
    },
    "species": [
      {
        "speciesId": 84,
        "name": "DODUO",
        "minLevel": 18,
        "maxLevel": 22,
        "encounterType": "grass"
      },
      {
        "speciesId": 20,
        "name": "RATICATE",
        "minLevel": 23,
        "maxLevel": 25,
        "encounterType": "grass"
      },
      {
        "speciesId": 19,
        "name": "RATTATA",
        "minLevel": 18,
        "maxLevel": 22,
        "encounterType": "grass"
      },
      {
        "speciesId": 21,
        "name": "SPEAROW",
        "minLevel": 20,
        "maxLevel": 22,
        "encounterType": "grass"
      }
    ],
    "overworldBounds": {
      "xMin": 60,
      "xMax": 99,
      "yMin": -118,
      "yMax": -101
    }
  },
  {
    "mapId": 28,
    "mapName": "ROUTE_17",
    "displayName": "Route 17",
    "isOverworld": true,
    "overworldWaypoint": {
      "x": 70,
      "y": -28
    },
    "species": [
      {
        "speciesId": 84,
        "name": "DODUO",
        "minLevel": 24,
        "maxLevel": 28,
        "encounterType": "grass"
      },
      {
        "speciesId": 22,
        "name": "FEAROW",
        "minLevel": 25,
        "maxLevel": 27,
        "encounterType": "grass"
      },
      {
        "speciesId": 20,
        "name": "RATICATE",
        "minLevel": 25,
        "maxLevel": 29,
        "encounterType": "grass"
      },
      {
        "speciesId": 21,
        "name": "SPEAROW",
        "minLevel": 20,
        "maxLevel": 22,
        "encounterType": "grass"
      },
      {
        "speciesId": 118,
        "name": "GOLDEEN",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 98,
        "name": "KRABBY",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 129,
        "name": "MAGIKARP",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 72,
        "name": "TENTACOOL",
        "minLevel": 5,
        "maxLevel": 5,
        "encounterType": "super_rod"
      }
    ],
    "overworldBounds": {
      "xMin": 60,
      "xMax": 79,
      "yMin": -100,
      "yMax": 43
    }
  },
  {
    "mapId": 29,
    "mapName": "ROUTE_18",
    "displayName": "Route 18",
    "isOverworld": true,
    "overworldWaypoint": {
      "x": 85,
      "y": 53
    },
    "species": [
      {
        "speciesId": 84,
        "name": "DODUO",
        "minLevel": 24,
        "maxLevel": 28,
        "encounterType": "grass"
      },
      {
        "speciesId": 22,
        "name": "FEAROW",
        "minLevel": 25,
        "maxLevel": 29,
        "encounterType": "grass"
      },
      {
        "speciesId": 20,
        "name": "RATICATE",
        "minLevel": 25,
        "maxLevel": 29,
        "encounterType": "grass"
      },
      {
        "speciesId": 21,
        "name": "SPEAROW",
        "minLevel": 20,
        "maxLevel": 22,
        "encounterType": "grass"
      },
      {
        "speciesId": 118,
        "name": "GOLDEEN",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 98,
        "name": "KRABBY",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 129,
        "name": "MAGIKARP",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 72,
        "name": "TENTACOOL",
        "minLevel": 5,
        "maxLevel": 5,
        "encounterType": "super_rod"
      }
    ],
    "overworldBounds": {
      "xMin": 60,
      "xMax": 109,
      "yMin": 44,
      "yMax": 61
    }
  },
  {
    "mapId": 30,
    "mapName": "ROUTE_19",
    "displayName": "Route 19",
    "isOverworld": true,
    "overworldWaypoint": {
      "x": 130,
      "y": 99
    },
    "species": [
      {
        "speciesId": 118,
        "name": "GOLDEEN",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 116,
        "name": "HORSEA",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 90,
        "name": "SHELLDER",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 120,
        "name": "STARYU",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 72,
        "name": "TENTACOOL",
        "minLevel": 5,
        "maxLevel": 40,
        "encounterType": "water"
      }
    ],
    "overworldBounds": {
      "xMin": 120,
      "xMax": 139,
      "yMin": 72,
      "yMax": 125
    },
    "requiresSurf": true
  },
  {
    "mapId": 31,
    "mapName": "ROUTE_20",
    "displayName": "Route 20",
    "isOverworld": true,
    "overworldWaypoint": {
      "x": 70,
      "y": 117
    },
    "species": [
      {
        "speciesId": 118,
        "name": "GOLDEEN",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 116,
        "name": "HORSEA",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 90,
        "name": "SHELLDER",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 120,
        "name": "STARYU",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 72,
        "name": "TENTACOOL",
        "minLevel": 5,
        "maxLevel": 40,
        "encounterType": "water"
      }
    ],
    "overworldBounds": {
      "xMin": 20,
      "xMax": 119,
      "yMin": 108,
      "yMax": 125
    },
    "requiresSurf": true
  },
  {
    "mapId": 32,
    "mapName": "ROUTE_21",
    "displayName": "Route 21",
    "isOverworld": true,
    "overworldWaypoint": {
      "x": 10,
      "y": 63
    },
    "species": [
      {
        "speciesId": 17,
        "name": "PIDGEOTTO",
        "minLevel": 30,
        "maxLevel": 32,
        "encounterType": "grass"
      },
      {
        "speciesId": 16,
        "name": "PIDGEY",
        "minLevel": 21,
        "maxLevel": 23,
        "encounterType": "grass"
      },
      {
        "speciesId": 20,
        "name": "RATICATE",
        "minLevel": 30,
        "maxLevel": 30,
        "encounterType": "grass"
      },
      {
        "speciesId": 19,
        "name": "RATTATA",
        "minLevel": 21,
        "maxLevel": 23,
        "encounterType": "grass"
      },
      {
        "speciesId": 114,
        "name": "TANGELA",
        "minLevel": 28,
        "maxLevel": 32,
        "encounterType": "grass"
      },
      {
        "speciesId": 118,
        "name": "GOLDEEN",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 116,
        "name": "HORSEA",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 90,
        "name": "SHELLDER",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 120,
        "name": "STARYU",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 72,
        "name": "TENTACOOL",
        "minLevel": 5,
        "maxLevel": 40,
        "encounterType": "water"
      }
    ],
    "overworldBounds": {
      "xMin": 0,
      "xMax": 19,
      "yMin": 18,
      "yMax": 107
    },
    "requiresSurf": true
  },
  {
    "mapId": 33,
    "mapName": "ROUTE_22",
    "displayName": "Route 22",
    "isOverworld": true,
    "overworldWaypoint": {
      "x": -30,
      "y": -55
    },
    "species": [
      {
        "speciesId": 29,
        "name": "NIDORAN_F",
        "minLevel": 2,
        "maxLevel": 4,
        "encounterType": "grass"
      },
      {
        "speciesId": 32,
        "name": "NIDORAN_M",
        "minLevel": 2,
        "maxLevel": 4,
        "encounterType": "grass"
      },
      {
        "speciesId": 19,
        "name": "RATTATA",
        "minLevel": 2,
        "maxLevel": 4,
        "encounterType": "grass"
      },
      {
        "speciesId": 21,
        "name": "SPEAROW",
        "minLevel": 3,
        "maxLevel": 5,
        "encounterType": "grass"
      },
      {
        "speciesId": 118,
        "name": "GOLDEEN",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 60,
        "name": "POLIWAG",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      }
    ],
    "overworldBounds": {
      "xMin": -50,
      "xMax": -11,
      "yMin": -64,
      "yMax": -47
    }
  },
  {
    "mapId": 34,
    "mapName": "ROUTE_23",
    "displayName": "Route 23",
    "isOverworld": true,
    "overworldWaypoint": {
      "x": -40,
      "y": -136
    },
    "species": [
      {
        "speciesId": 24,
        "name": "ARBOK",
        "minLevel": 41,
        "maxLevel": 41,
        "encounterType": "grass"
      },
      {
        "speciesId": 132,
        "name": "DITTO",
        "minLevel": 33,
        "maxLevel": 43,
        "encounterType": "grass"
      },
      {
        "speciesId": 23,
        "name": "EKANS",
        "minLevel": 26,
        "maxLevel": 26,
        "encounterType": "grass"
      },
      {
        "speciesId": 22,
        "name": "FEAROW",
        "minLevel": 38,
        "maxLevel": 43,
        "encounterType": "grass"
      },
      {
        "speciesId": 27,
        "name": "SANDSHREW",
        "minLevel": 26,
        "maxLevel": 26,
        "encounterType": "grass"
      },
      {
        "speciesId": 28,
        "name": "SANDSLASH",
        "minLevel": 41,
        "maxLevel": 41,
        "encounterType": "grass"
      },
      {
        "speciesId": 21,
        "name": "SPEAROW",
        "minLevel": 26,
        "maxLevel": 26,
        "encounterType": "grass"
      },
      {
        "speciesId": 99,
        "name": "KINGLER",
        "minLevel": 23,
        "maxLevel": 23,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 117,
        "name": "SEADRA",
        "minLevel": 23,
        "maxLevel": 23,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 119,
        "name": "SEAKING",
        "minLevel": 23,
        "maxLevel": 23,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 80,
        "name": "SLOWBRO",
        "minLevel": 23,
        "maxLevel": 23,
        "encounterType": "super_rod"
      }
    ],
    "overworldBounds": {
      "xMin": -50,
      "xMax": -31,
      "yMin": -208,
      "yMax": -65
    },
    "requiresAllBadges": true
  },
  {
    "mapId": 35,
    "mapName": "ROUTE_24",
    "displayName": "Route 24",
    "isOverworld": true,
    "overworldWaypoint": {
      "x": 190,
      "y": -216
    },
    "species": [
      {
        "speciesId": 63,
        "name": "ABRA",
        "minLevel": 8,
        "maxLevel": 12,
        "encounterType": "grass"
      },
      {
        "speciesId": 69,
        "name": "BELLSPROUT",
        "minLevel": 12,
        "maxLevel": 14,
        "encounterType": "grass"
      },
      {
        "speciesId": 10,
        "name": "CATERPIE",
        "minLevel": 7,
        "maxLevel": 7,
        "encounterType": "grass"
      },
      {
        "speciesId": 14,
        "name": "KAKUNA",
        "minLevel": 8,
        "maxLevel": 8,
        "encounterType": "grass"
      },
      {
        "speciesId": 11,
        "name": "METAPOD",
        "minLevel": 8,
        "maxLevel": 8,
        "encounterType": "grass"
      },
      {
        "speciesId": 43,
        "name": "ODDISH",
        "minLevel": 12,
        "maxLevel": 14,
        "encounterType": "grass"
      },
      {
        "speciesId": 16,
        "name": "PIDGEY",
        "minLevel": 12,
        "maxLevel": 13,
        "encounterType": "grass"
      },
      {
        "speciesId": 13,
        "name": "WEEDLE",
        "minLevel": 7,
        "maxLevel": 7,
        "encounterType": "grass"
      },
      {
        "speciesId": 118,
        "name": "GOLDEEN",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 98,
        "name": "KRABBY",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 54,
        "name": "PSYDUCK",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      }
    ],
    "overworldBounds": {
      "xMin": 180,
      "xMax": 199,
      "yMin": -234,
      "yMax": -199
    }
  },
  {
    "mapId": 36,
    "mapName": "ROUTE_25",
    "displayName": "Route 25",
    "isOverworld": true,
    "overworldWaypoint": {
      "x": 230,
      "y": -225
    },
    "species": [
      {
        "speciesId": 63,
        "name": "ABRA",
        "minLevel": 10,
        "maxLevel": 12,
        "encounterType": "grass"
      },
      {
        "speciesId": 69,
        "name": "BELLSPROUT",
        "minLevel": 12,
        "maxLevel": 14,
        "encounterType": "grass"
      },
      {
        "speciesId": 10,
        "name": "CATERPIE",
        "minLevel": 8,
        "maxLevel": 8,
        "encounterType": "grass"
      },
      {
        "speciesId": 14,
        "name": "KAKUNA",
        "minLevel": 7,
        "maxLevel": 9,
        "encounterType": "grass"
      },
      {
        "speciesId": 11,
        "name": "METAPOD",
        "minLevel": 7,
        "maxLevel": 9,
        "encounterType": "grass"
      },
      {
        "speciesId": 43,
        "name": "ODDISH",
        "minLevel": 12,
        "maxLevel": 14,
        "encounterType": "grass"
      },
      {
        "speciesId": 16,
        "name": "PIDGEY",
        "minLevel": 13,
        "maxLevel": 13,
        "encounterType": "grass"
      },
      {
        "speciesId": 13,
        "name": "WEEDLE",
        "minLevel": 8,
        "maxLevel": 8,
        "encounterType": "grass"
      },
      {
        "speciesId": 118,
        "name": "GOLDEEN",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 98,
        "name": "KRABBY",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 54,
        "name": "PSYDUCK",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      }
    ],
    "overworldBounds": {
      "xMin": 200,
      "xMax": 259,
      "yMin": -234,
      "yMax": -217
    }
  },
  {
    "mapId": 51,
    "mapName": "VIRIDIAN_FOREST",
    "displayName": "Viridian Forest",
    "isOverworld": false,
    "overworldWaypoint": {
      "x": 3,
      "y": -101
    },
    "species": [
      {
        "speciesId": 10,
        "name": "CATERPIE",
        "minLevel": 3,
        "maxLevel": 5,
        "encounterType": "grass"
      },
      {
        "speciesId": 14,
        "name": "KAKUNA",
        "minLevel": 4,
        "maxLevel": 6,
        "encounterType": "grass"
      },
      {
        "speciesId": 11,
        "name": "METAPOD",
        "minLevel": 4,
        "maxLevel": 6,
        "encounterType": "grass"
      },
      {
        "speciesId": 25,
        "name": "PIKACHU",
        "minLevel": 3,
        "maxLevel": 5,
        "encounterType": "grass"
      },
      {
        "speciesId": 13,
        "name": "WEEDLE",
        "minLevel": 3,
        "maxLevel": 5,
        "encounterType": "grass"
      }
    ]
  },
  {
    "mapId": 59,
    "mapName": "MT_MOON_1F",
    "displayName": "Mt Moon 1F",
    "isOverworld": false,
    "overworldWaypoint": {
      "x": 98,
      "y": -185
    },
    "species": [
      {
        "speciesId": 35,
        "name": "CLEFAIRY",
        "minLevel": 8,
        "maxLevel": 8,
        "encounterType": "grass"
      },
      {
        "speciesId": 74,
        "name": "GEODUDE",
        "minLevel": 8,
        "maxLevel": 10,
        "encounterType": "grass"
      },
      {
        "speciesId": 46,
        "name": "PARAS",
        "minLevel": 8,
        "maxLevel": 8,
        "encounterType": "grass"
      },
      {
        "speciesId": 41,
        "name": "ZUBAT",
        "minLevel": 6,
        "maxLevel": 11,
        "encounterType": "grass"
      }
    ]
  },
  {
    "mapId": 60,
    "mapName": "MT_MOON_B1F",
    "displayName": "Mt Moon B1F",
    "isOverworld": false,
    "overworldWaypoint": {
      "x": 98,
      "y": -185
    },
    "species": [
      {
        "speciesId": 35,
        "name": "CLEFAIRY",
        "minLevel": 9,
        "maxLevel": 9,
        "encounterType": "grass"
      },
      {
        "speciesId": 74,
        "name": "GEODUDE",
        "minLevel": 7,
        "maxLevel": 9,
        "encounterType": "grass"
      },
      {
        "speciesId": 46,
        "name": "PARAS",
        "minLevel": 10,
        "maxLevel": 10,
        "encounterType": "grass"
      },
      {
        "speciesId": 41,
        "name": "ZUBAT",
        "minLevel": 7,
        "maxLevel": 11,
        "encounterType": "grass"
      }
    ]
  },
  {
    "mapId": 61,
    "mapName": "MT_MOON_B2F",
    "displayName": "Mt Moon B2F",
    "isOverworld": false,
    "overworldWaypoint": {
      "x": 98,
      "y": -185
    },
    "species": [
      {
        "speciesId": 35,
        "name": "CLEFAIRY",
        "minLevel": 10,
        "maxLevel": 12,
        "encounterType": "grass"
      },
      {
        "speciesId": 74,
        "name": "GEODUDE",
        "minLevel": 9,
        "maxLevel": 10,
        "encounterType": "grass"
      },
      {
        "speciesId": 46,
        "name": "PARAS",
        "minLevel": 10,
        "maxLevel": 12,
        "encounterType": "grass"
      },
      {
        "speciesId": 41,
        "name": "ZUBAT",
        "minLevel": 9,
        "maxLevel": 12,
        "encounterType": "grass"
      }
    ]
  },
  {
    "mapId": 82,
    "mapName": "ROCK_TUNNEL_1F",
    "displayName": "Rock Tunnel 1F",
    "isOverworld": false,
    "overworldWaypoint": {
      "x": 278,
      "y": -173
    },
    "species": [
      {
        "speciesId": 74,
        "name": "GEODUDE",
        "minLevel": 16,
        "maxLevel": 17,
        "encounterType": "grass"
      },
      {
        "speciesId": 66,
        "name": "MACHOP",
        "minLevel": 15,
        "maxLevel": 17,
        "encounterType": "grass"
      },
      {
        "speciesId": 95,
        "name": "ONIX",
        "minLevel": 13,
        "maxLevel": 15,
        "encounterType": "grass"
      },
      {
        "speciesId": 41,
        "name": "ZUBAT",
        "minLevel": 15,
        "maxLevel": 18,
        "encounterType": "grass"
      }
    ]
  },
  {
    "mapId": 83,
    "mapName": "POWER_PLANT",
    "displayName": "Power Plant",
    "isOverworld": false,
    "overworldWaypoint": {
      "x": 276,
      "y": -161
    },
    "species": [
      {
        "speciesId": 125,
        "name": "ELECTABUZZ",
        "minLevel": 33,
        "maxLevel": 36,
        "encounterType": "grass"
      },
      {
        "speciesId": 81,
        "name": "MAGNEMITE",
        "minLevel": 21,
        "maxLevel": 23,
        "encounterType": "grass"
      },
      {
        "speciesId": 82,
        "name": "MAGNETON",
        "minLevel": 32,
        "maxLevel": 35,
        "encounterType": "grass"
      },
      {
        "speciesId": 25,
        "name": "PIKACHU",
        "minLevel": 20,
        "maxLevel": 24,
        "encounterType": "grass"
      },
      {
        "speciesId": 26,
        "name": "RAICHU",
        "minLevel": 33,
        "maxLevel": 36,
        "encounterType": "grass"
      },
      {
        "speciesId": 100,
        "name": "VOLTORB",
        "minLevel": 21,
        "maxLevel": 23,
        "encounterType": "grass"
      }
    ],
    "requiresSurf": true
  },
  {
    "mapId": 108,
    "mapName": "VICTORY_ROAD_1F",
    "displayName": "Victory Road 1F",
    "isOverworld": false,
    "overworldWaypoint": {
      "x": -46,
      "y": -177
    },
    "species": [
      {
        "speciesId": 74,
        "name": "GEODUDE",
        "minLevel": 26,
        "maxLevel": 26,
        "encounterType": "grass"
      },
      {
        "speciesId": 42,
        "name": "GOLBAT",
        "minLevel": 41,
        "maxLevel": 41,
        "encounterType": "grass"
      },
      {
        "speciesId": 75,
        "name": "GRAVELER",
        "minLevel": 41,
        "maxLevel": 41,
        "encounterType": "grass"
      },
      {
        "speciesId": 67,
        "name": "MACHOKE",
        "minLevel": 42,
        "maxLevel": 42,
        "encounterType": "grass"
      },
      {
        "speciesId": 66,
        "name": "MACHOP",
        "minLevel": 24,
        "maxLevel": 24,
        "encounterType": "grass"
      },
      {
        "speciesId": 105,
        "name": "MAROWAK",
        "minLevel": 43,
        "maxLevel": 43,
        "encounterType": "grass"
      },
      {
        "speciesId": 95,
        "name": "ONIX",
        "minLevel": 36,
        "maxLevel": 42,
        "encounterType": "grass"
      },
      {
        "speciesId": 41,
        "name": "ZUBAT",
        "minLevel": 22,
        "maxLevel": 22,
        "encounterType": "grass"
      }
    ],
    "requiresAllBadges": true
  },
  {
    "mapId": 144,
    "mapName": "POKEMON_TOWER_3F",
    "displayName": "Pokemon Tower 3F",
    "isOverworld": false,
    "overworldWaypoint": {
      "x": 284,
      "y": -121
    },
    "species": [
      {
        "speciesId": 104,
        "name": "CUBONE",
        "minLevel": 20,
        "maxLevel": 22,
        "encounterType": "grass"
      },
      {
        "speciesId": 92,
        "name": "GASTLY",
        "minLevel": 18,
        "maxLevel": 24,
        "encounterType": "grass"
      },
      {
        "speciesId": 93,
        "name": "HAUNTER",
        "minLevel": 25,
        "maxLevel": 25,
        "encounterType": "grass"
      }
    ],
    "requiresSilphScope": true
  },
  {
    "mapId": 145,
    "mapName": "POKEMON_TOWER_4F",
    "displayName": "Pokemon Tower 4F",
    "isOverworld": false,
    "overworldWaypoint": {
      "x": 284,
      "y": -121
    },
    "species": [
      {
        "speciesId": 104,
        "name": "CUBONE",
        "minLevel": 20,
        "maxLevel": 22,
        "encounterType": "grass"
      },
      {
        "speciesId": 92,
        "name": "GASTLY",
        "minLevel": 18,
        "maxLevel": 24,
        "encounterType": "grass"
      },
      {
        "speciesId": 93,
        "name": "HAUNTER",
        "minLevel": 25,
        "maxLevel": 25,
        "encounterType": "grass"
      }
    ],
    "requiresSilphScope": true
  },
  {
    "mapId": 146,
    "mapName": "POKEMON_TOWER_5F",
    "displayName": "Pokemon Tower 5F",
    "isOverworld": false,
    "overworldWaypoint": {
      "x": 284,
      "y": -121
    },
    "species": [
      {
        "speciesId": 104,
        "name": "CUBONE",
        "minLevel": 20,
        "maxLevel": 22,
        "encounterType": "grass"
      },
      {
        "speciesId": 92,
        "name": "GASTLY",
        "minLevel": 18,
        "maxLevel": 24,
        "encounterType": "grass"
      },
      {
        "speciesId": 93,
        "name": "HAUNTER",
        "minLevel": 25,
        "maxLevel": 25,
        "encounterType": "grass"
      }
    ],
    "requiresSilphScope": true
  },
  {
    "mapId": 147,
    "mapName": "POKEMON_TOWER_6F",
    "displayName": "Pokemon Tower 6F",
    "isOverworld": false,
    "overworldWaypoint": {
      "x": 284,
      "y": -121
    },
    "species": [
      {
        "speciesId": 104,
        "name": "CUBONE",
        "minLevel": 22,
        "maxLevel": 24,
        "encounterType": "grass"
      },
      {
        "speciesId": 92,
        "name": "GASTLY",
        "minLevel": 19,
        "maxLevel": 24,
        "encounterType": "grass"
      },
      {
        "speciesId": 93,
        "name": "HAUNTER",
        "minLevel": 26,
        "maxLevel": 28,
        "encounterType": "grass"
      }
    ],
    "requiresSilphScope": true
  },
  {
    "mapId": 148,
    "mapName": "POKEMON_TOWER_7F",
    "displayName": "Pokemon Tower 7F",
    "isOverworld": false,
    "overworldWaypoint": {
      "x": 284,
      "y": -121
    },
    "species": [
      {
        "speciesId": 104,
        "name": "CUBONE",
        "minLevel": 22,
        "maxLevel": 24,
        "encounterType": "grass"
      },
      {
        "speciesId": 92,
        "name": "GASTLY",
        "minLevel": 20,
        "maxLevel": 24,
        "encounterType": "grass"
      },
      {
        "speciesId": 93,
        "name": "HAUNTER",
        "minLevel": 28,
        "maxLevel": 30,
        "encounterType": "grass"
      }
    ],
    "requiresSilphScope": true
  },
  {
    "mapId": 159,
    "mapName": "SEAFOAM_ISLANDS_B1F",
    "displayName": "Seafoam Islands B1F",
    "isOverworld": false,
    "overworldWaypoint": {
      "x": 50,
      "y": 118
    },
    "species": [
      {
        "speciesId": 87,
        "name": "DEWGONG",
        "minLevel": 38,
        "maxLevel": 38,
        "encounterType": "grass"
      },
      {
        "speciesId": 116,
        "name": "HORSEA",
        "minLevel": 30,
        "maxLevel": 32,
        "encounterType": "grass"
      },
      {
        "speciesId": 99,
        "name": "KINGLER",
        "minLevel": 37,
        "maxLevel": 37,
        "encounterType": "grass"
      },
      {
        "speciesId": 98,
        "name": "KRABBY",
        "minLevel": 30,
        "maxLevel": 32,
        "encounterType": "grass"
      },
      {
        "speciesId": 54,
        "name": "PSYDUCK",
        "minLevel": 28,
        "maxLevel": 30,
        "encounterType": "grass"
      },
      {
        "speciesId": 117,
        "name": "SEADRA",
        "minLevel": 37,
        "maxLevel": 37,
        "encounterType": "grass"
      },
      {
        "speciesId": 86,
        "name": "SEEL",
        "minLevel": 28,
        "maxLevel": 30,
        "encounterType": "grass"
      },
      {
        "speciesId": 90,
        "name": "SHELLDER",
        "minLevel": 30,
        "maxLevel": 32,
        "encounterType": "grass"
      },
      {
        "speciesId": 79,
        "name": "SLOWPOKE",
        "minLevel": 28,
        "maxLevel": 30,
        "encounterType": "grass"
      },
      {
        "speciesId": 120,
        "name": "STARYU",
        "minLevel": 30,
        "maxLevel": 32,
        "encounterType": "grass"
      }
    ],
    "requiresSurf": true
  },
  {
    "mapId": 160,
    "mapName": "SEAFOAM_ISLANDS_B2F",
    "displayName": "Seafoam Islands B2F",
    "isOverworld": false,
    "overworldWaypoint": {
      "x": 50,
      "y": 118
    },
    "species": [
      {
        "speciesId": 42,
        "name": "GOLBAT",
        "minLevel": 30,
        "maxLevel": 30,
        "encounterType": "grass"
      },
      {
        "speciesId": 55,
        "name": "GOLDUCK",
        "minLevel": 37,
        "maxLevel": 37,
        "encounterType": "grass"
      },
      {
        "speciesId": 116,
        "name": "HORSEA",
        "minLevel": 28,
        "maxLevel": 30,
        "encounterType": "grass"
      },
      {
        "speciesId": 98,
        "name": "KRABBY",
        "minLevel": 28,
        "maxLevel": 30,
        "encounterType": "grass"
      },
      {
        "speciesId": 54,
        "name": "PSYDUCK",
        "minLevel": 30,
        "maxLevel": 32,
        "encounterType": "grass"
      },
      {
        "speciesId": 86,
        "name": "SEEL",
        "minLevel": 30,
        "maxLevel": 32,
        "encounterType": "grass"
      },
      {
        "speciesId": 90,
        "name": "SHELLDER",
        "minLevel": 28,
        "maxLevel": 30,
        "encounterType": "grass"
      },
      {
        "speciesId": 80,
        "name": "SLOWBRO",
        "minLevel": 37,
        "maxLevel": 37,
        "encounterType": "grass"
      },
      {
        "speciesId": 79,
        "name": "SLOWPOKE",
        "minLevel": 30,
        "maxLevel": 32,
        "encounterType": "grass"
      },
      {
        "speciesId": 120,
        "name": "STARYU",
        "minLevel": 28,
        "maxLevel": 30,
        "encounterType": "grass"
      }
    ],
    "requiresSurf": true
  },
  {
    "mapId": 161,
    "mapName": "SEAFOAM_ISLANDS_B3F",
    "displayName": "Seafoam Islands B3F",
    "isOverworld": false,
    "overworldWaypoint": {
      "x": 50,
      "y": 118
    },
    "species": [
      {
        "speciesId": 87,
        "name": "DEWGONG",
        "minLevel": 37,
        "maxLevel": 37,
        "encounterType": "grass"
      },
      {
        "speciesId": 116,
        "name": "HORSEA",
        "minLevel": 29,
        "maxLevel": 31,
        "encounterType": "grass"
      },
      {
        "speciesId": 99,
        "name": "KINGLER",
        "minLevel": 39,
        "maxLevel": 39,
        "encounterType": "grass"
      },
      {
        "speciesId": 98,
        "name": "KRABBY",
        "minLevel": 29,
        "maxLevel": 31,
        "encounterType": "grass"
      },
      {
        "speciesId": 54,
        "name": "PSYDUCK",
        "minLevel": 31,
        "maxLevel": 33,
        "encounterType": "grass"
      },
      {
        "speciesId": 117,
        "name": "SEADRA",
        "minLevel": 39,
        "maxLevel": 39,
        "encounterType": "grass"
      },
      {
        "speciesId": 86,
        "name": "SEEL",
        "minLevel": 31,
        "maxLevel": 33,
        "encounterType": "grass"
      },
      {
        "speciesId": 90,
        "name": "SHELLDER",
        "minLevel": 29,
        "maxLevel": 31,
        "encounterType": "grass"
      },
      {
        "speciesId": 79,
        "name": "SLOWPOKE",
        "minLevel": 31,
        "maxLevel": 33,
        "encounterType": "grass"
      },
      {
        "speciesId": 120,
        "name": "STARYU",
        "minLevel": 29,
        "maxLevel": 31,
        "encounterType": "grass"
      },
      {
        "speciesId": 118,
        "name": "GOLDEEN",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 116,
        "name": "HORSEA",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 90,
        "name": "SHELLDER",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 120,
        "name": "STARYU",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      }
    ],
    "requiresSurf": true
  },
  {
    "mapId": 162,
    "mapName": "SEAFOAM_ISLANDS_B4F",
    "displayName": "Seafoam Islands B4F",
    "isOverworld": false,
    "overworldWaypoint": {
      "x": 50,
      "y": 118
    },
    "species": [
      {
        "speciesId": 42,
        "name": "GOLBAT",
        "minLevel": 32,
        "maxLevel": 32,
        "encounterType": "grass"
      },
      {
        "speciesId": 55,
        "name": "GOLDUCK",
        "minLevel": 39,
        "maxLevel": 39,
        "encounterType": "grass"
      },
      {
        "speciesId": 116,
        "name": "HORSEA",
        "minLevel": 31,
        "maxLevel": 33,
        "encounterType": "grass"
      },
      {
        "speciesId": 98,
        "name": "KRABBY",
        "minLevel": 31,
        "maxLevel": 33,
        "encounterType": "grass"
      },
      {
        "speciesId": 54,
        "name": "PSYDUCK",
        "minLevel": 29,
        "maxLevel": 31,
        "encounterType": "grass"
      },
      {
        "speciesId": 86,
        "name": "SEEL",
        "minLevel": 29,
        "maxLevel": 31,
        "encounterType": "grass"
      },
      {
        "speciesId": 90,
        "name": "SHELLDER",
        "minLevel": 31,
        "maxLevel": 33,
        "encounterType": "grass"
      },
      {
        "speciesId": 80,
        "name": "SLOWBRO",
        "minLevel": 39,
        "maxLevel": 39,
        "encounterType": "grass"
      },
      {
        "speciesId": 79,
        "name": "SLOWPOKE",
        "minLevel": 29,
        "maxLevel": 31,
        "encounterType": "grass"
      },
      {
        "speciesId": 120,
        "name": "STARYU",
        "minLevel": 31,
        "maxLevel": 33,
        "encounterType": "grass"
      },
      {
        "speciesId": 118,
        "name": "GOLDEEN",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 116,
        "name": "HORSEA",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 90,
        "name": "SHELLDER",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 120,
        "name": "STARYU",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      }
    ],
    "requiresSurf": true
  },
  {
    "mapId": 165,
    "mapName": "POKEMON_MANSION_1F",
    "displayName": "Pokemon Mansion 1F",
    "isOverworld": false,
    "overworldWaypoint": {
      "x": 6,
      "y": 111
    },
    "species": [
      {
        "speciesId": 88,
        "name": "GRIMER",
        "minLevel": 30,
        "maxLevel": 32,
        "encounterType": "grass"
      },
      {
        "speciesId": 58,
        "name": "GROWLITHE",
        "minLevel": 34,
        "maxLevel": 34,
        "encounterType": "grass"
      },
      {
        "speciesId": 109,
        "name": "KOFFING",
        "minLevel": 30,
        "maxLevel": 32,
        "encounterType": "grass"
      },
      {
        "speciesId": 89,
        "name": "MUK",
        "minLevel": 37,
        "maxLevel": 39,
        "encounterType": "grass"
      },
      {
        "speciesId": 77,
        "name": "PONYTA",
        "minLevel": 28,
        "maxLevel": 34,
        "encounterType": "grass"
      },
      {
        "speciesId": 37,
        "name": "VULPIX",
        "minLevel": 34,
        "maxLevel": 34,
        "encounterType": "grass"
      },
      {
        "speciesId": 110,
        "name": "WEEZING",
        "minLevel": 37,
        "maxLevel": 39,
        "encounterType": "grass"
      }
    ],
    "requiresSurf": true
  },
  {
    "mapId": 192,
    "mapName": "SEAFOAM_ISLANDS_1F",
    "displayName": "Seafoam Islands 1F",
    "isOverworld": false,
    "overworldWaypoint": {
      "x": 50,
      "y": 118
    },
    "species": [
      {
        "speciesId": 42,
        "name": "GOLBAT",
        "minLevel": 29,
        "maxLevel": 29,
        "encounterType": "grass"
      },
      {
        "speciesId": 55,
        "name": "GOLDUCK",
        "minLevel": 38,
        "maxLevel": 38,
        "encounterType": "grass"
      },
      {
        "speciesId": 116,
        "name": "HORSEA",
        "minLevel": 28,
        "maxLevel": 30,
        "encounterType": "grass"
      },
      {
        "speciesId": 98,
        "name": "KRABBY",
        "minLevel": 28,
        "maxLevel": 30,
        "encounterType": "grass"
      },
      {
        "speciesId": 54,
        "name": "PSYDUCK",
        "minLevel": 28,
        "maxLevel": 30,
        "encounterType": "grass"
      },
      {
        "speciesId": 86,
        "name": "SEEL",
        "minLevel": 30,
        "maxLevel": 30,
        "encounterType": "grass"
      },
      {
        "speciesId": 90,
        "name": "SHELLDER",
        "minLevel": 28,
        "maxLevel": 30,
        "encounterType": "grass"
      },
      {
        "speciesId": 80,
        "name": "SLOWBRO",
        "minLevel": 38,
        "maxLevel": 38,
        "encounterType": "grass"
      },
      {
        "speciesId": 79,
        "name": "SLOWPOKE",
        "minLevel": 28,
        "maxLevel": 30,
        "encounterType": "grass"
      },
      {
        "speciesId": 120,
        "name": "STARYU",
        "minLevel": 28,
        "maxLevel": 30,
        "encounterType": "grass"
      },
      {
        "speciesId": 41,
        "name": "ZUBAT",
        "minLevel": 21,
        "maxLevel": 21,
        "encounterType": "grass"
      }
    ],
    "requiresSurf": true
  },
  {
    "mapId": 194,
    "mapName": "VICTORY_ROAD_2F",
    "displayName": "Victory Road 2F",
    "isOverworld": false,
    "overworldWaypoint": {
      "x": -46,
      "y": -177
    },
    "species": [
      {
        "speciesId": 74,
        "name": "GEODUDE",
        "minLevel": 24,
        "maxLevel": 24,
        "encounterType": "grass"
      },
      {
        "speciesId": 42,
        "name": "GOLBAT",
        "minLevel": 40,
        "maxLevel": 40,
        "encounterType": "grass"
      },
      {
        "speciesId": 75,
        "name": "GRAVELER",
        "minLevel": 43,
        "maxLevel": 43,
        "encounterType": "grass"
      },
      {
        "speciesId": 67,
        "name": "MACHOKE",
        "minLevel": 41,
        "maxLevel": 41,
        "encounterType": "grass"
      },
      {
        "speciesId": 66,
        "name": "MACHOP",
        "minLevel": 22,
        "maxLevel": 22,
        "encounterType": "grass"
      },
      {
        "speciesId": 105,
        "name": "MAROWAK",
        "minLevel": 40,
        "maxLevel": 40,
        "encounterType": "grass"
      },
      {
        "speciesId": 95,
        "name": "ONIX",
        "minLevel": 36,
        "maxLevel": 42,
        "encounterType": "grass"
      },
      {
        "speciesId": 41,
        "name": "ZUBAT",
        "minLevel": 26,
        "maxLevel": 26,
        "encounterType": "grass"
      }
    ],
    "requiresAllBadges": true
  },
  {
    "mapId": 197,
    "mapName": "DIGLETTS_CAVE",
    "displayName": "Digletts Cave",
    "isOverworld": false,
    "overworldWaypoint": {
      "x": 214,
      "y": -42
    },
    "species": [
      {
        "speciesId": 50,
        "name": "DIGLETT",
        "minLevel": 15,
        "maxLevel": 22,
        "encounterType": "grass"
      },
      {
        "speciesId": 51,
        "name": "DUGTRIO",
        "minLevel": 29,
        "maxLevel": 31,
        "encounterType": "grass"
      }
    ]
  },
  {
    "mapId": 198,
    "mapName": "VICTORY_ROAD_3F",
    "displayName": "Victory Road 3F",
    "isOverworld": false,
    "overworldWaypoint": {
      "x": -46,
      "y": -177
    },
    "species": [
      {
        "speciesId": 74,
        "name": "GEODUDE",
        "minLevel": 26,
        "maxLevel": 26,
        "encounterType": "grass"
      },
      {
        "speciesId": 42,
        "name": "GOLBAT",
        "minLevel": 41,
        "maxLevel": 41,
        "encounterType": "grass"
      },
      {
        "speciesId": 75,
        "name": "GRAVELER",
        "minLevel": 43,
        "maxLevel": 43,
        "encounterType": "grass"
      },
      {
        "speciesId": 67,
        "name": "MACHOKE",
        "minLevel": 42,
        "maxLevel": 45,
        "encounterType": "grass"
      },
      {
        "speciesId": 66,
        "name": "MACHOP",
        "minLevel": 24,
        "maxLevel": 24,
        "encounterType": "grass"
      },
      {
        "speciesId": 95,
        "name": "ONIX",
        "minLevel": 42,
        "maxLevel": 45,
        "encounterType": "grass"
      },
      {
        "speciesId": 49,
        "name": "VENOMOTH",
        "minLevel": 40,
        "maxLevel": 40,
        "encounterType": "grass"
      },
      {
        "speciesId": 41,
        "name": "ZUBAT",
        "minLevel": 22,
        "maxLevel": 22,
        "encounterType": "grass"
      }
    ],
    "requiresAllBadges": true
  },
  {
    "mapId": 214,
    "mapName": "POKEMON_MANSION_2F",
    "displayName": "Pokemon Mansion 2F",
    "isOverworld": false,
    "overworldWaypoint": {
      "x": 6,
      "y": 111
    },
    "species": [
      {
        "speciesId": 88,
        "name": "GRIMER",
        "minLevel": 30,
        "maxLevel": 34,
        "encounterType": "grass"
      },
      {
        "speciesId": 58,
        "name": "GROWLITHE",
        "minLevel": 32,
        "maxLevel": 32,
        "encounterType": "grass"
      },
      {
        "speciesId": 109,
        "name": "KOFFING",
        "minLevel": 30,
        "maxLevel": 34,
        "encounterType": "grass"
      },
      {
        "speciesId": 89,
        "name": "MUK",
        "minLevel": 37,
        "maxLevel": 39,
        "encounterType": "grass"
      },
      {
        "speciesId": 77,
        "name": "PONYTA",
        "minLevel": 28,
        "maxLevel": 32,
        "encounterType": "grass"
      },
      {
        "speciesId": 37,
        "name": "VULPIX",
        "minLevel": 32,
        "maxLevel": 32,
        "encounterType": "grass"
      },
      {
        "speciesId": 110,
        "name": "WEEZING",
        "minLevel": 37,
        "maxLevel": 39,
        "encounterType": "grass"
      }
    ],
    "requiresSurf": true
  },
  {
    "mapId": 215,
    "mapName": "POKEMON_MANSION_3F",
    "displayName": "Pokemon Mansion 3F",
    "isOverworld": false,
    "overworldWaypoint": {
      "x": 6,
      "y": 111
    },
    "species": [
      {
        "speciesId": 88,
        "name": "GRIMER",
        "minLevel": 31,
        "maxLevel": 35,
        "encounterType": "grass"
      },
      {
        "speciesId": 58,
        "name": "GROWLITHE",
        "minLevel": 33,
        "maxLevel": 33,
        "encounterType": "grass"
      },
      {
        "speciesId": 109,
        "name": "KOFFING",
        "minLevel": 31,
        "maxLevel": 35,
        "encounterType": "grass"
      },
      {
        "speciesId": 126,
        "name": "MAGMAR",
        "minLevel": 34,
        "maxLevel": 34,
        "encounterType": "grass"
      },
      {
        "speciesId": 89,
        "name": "MUK",
        "minLevel": 38,
        "maxLevel": 42,
        "encounterType": "grass"
      },
      {
        "speciesId": 77,
        "name": "PONYTA",
        "minLevel": 32,
        "maxLevel": 36,
        "encounterType": "grass"
      },
      {
        "speciesId": 37,
        "name": "VULPIX",
        "minLevel": 33,
        "maxLevel": 33,
        "encounterType": "grass"
      },
      {
        "speciesId": 110,
        "name": "WEEZING",
        "minLevel": 38,
        "maxLevel": 42,
        "encounterType": "grass"
      }
    ],
    "requiresSurf": true
  },
  {
    "mapId": 216,
    "mapName": "POKEMON_MANSION_B1F",
    "displayName": "Pokemon Mansion B1F",
    "isOverworld": false,
    "overworldWaypoint": {
      "x": 6,
      "y": 111
    },
    "species": [
      {
        "speciesId": 88,
        "name": "GRIMER",
        "minLevel": 31,
        "maxLevel": 35,
        "encounterType": "grass"
      },
      {
        "speciesId": 58,
        "name": "GROWLITHE",
        "minLevel": 35,
        "maxLevel": 35,
        "encounterType": "grass"
      },
      {
        "speciesId": 109,
        "name": "KOFFING",
        "minLevel": 31,
        "maxLevel": 35,
        "encounterType": "grass"
      },
      {
        "speciesId": 126,
        "name": "MAGMAR",
        "minLevel": 38,
        "maxLevel": 38,
        "encounterType": "grass"
      },
      {
        "speciesId": 89,
        "name": "MUK",
        "minLevel": 40,
        "maxLevel": 42,
        "encounterType": "grass"
      },
      {
        "speciesId": 77,
        "name": "PONYTA",
        "minLevel": 32,
        "maxLevel": 34,
        "encounterType": "grass"
      },
      {
        "speciesId": 37,
        "name": "VULPIX",
        "minLevel": 35,
        "maxLevel": 35,
        "encounterType": "grass"
      },
      {
        "speciesId": 110,
        "name": "WEEZING",
        "minLevel": 40,
        "maxLevel": 42,
        "encounterType": "grass"
      }
    ],
    "requiresSurf": true
  },
  {
    "mapId": 217,
    "mapName": "SAFARI_ZONE_EAST",
    "displayName": "Safari Zone East",
    "isOverworld": false,
    "overworldWaypoint": {
      "x": 128,
      "y": 39
    },
    "species": [
      {
        "speciesId": 84,
        "name": "DODUO",
        "minLevel": 26,
        "maxLevel": 26,
        "encounterType": "grass"
      },
      {
        "speciesId": 102,
        "name": "EXEGGCUTE",
        "minLevel": 23,
        "maxLevel": 25,
        "encounterType": "grass"
      },
      {
        "speciesId": 115,
        "name": "KANGASKHAN",
        "minLevel": 25,
        "maxLevel": 25,
        "encounterType": "grass"
      },
      {
        "speciesId": 29,
        "name": "NIDORAN_F",
        "minLevel": 24,
        "maxLevel": 24,
        "encounterType": "grass"
      },
      {
        "speciesId": 32,
        "name": "NIDORAN_M",
        "minLevel": 24,
        "maxLevel": 24,
        "encounterType": "grass"
      },
      {
        "speciesId": 30,
        "name": "NIDORINA",
        "minLevel": 33,
        "maxLevel": 33,
        "encounterType": "grass"
      },
      {
        "speciesId": 33,
        "name": "NIDORINO",
        "minLevel": 33,
        "maxLevel": 33,
        "encounterType": "grass"
      },
      {
        "speciesId": 46,
        "name": "PARAS",
        "minLevel": 22,
        "maxLevel": 22,
        "encounterType": "grass"
      },
      {
        "speciesId": 47,
        "name": "PARASECT",
        "minLevel": 25,
        "maxLevel": 25,
        "encounterType": "grass"
      },
      {
        "speciesId": 127,
        "name": "PINSIR",
        "minLevel": 28,
        "maxLevel": 28,
        "encounterType": "grass"
      },
      {
        "speciesId": 123,
        "name": "SCYTHER",
        "minLevel": 28,
        "maxLevel": 28,
        "encounterType": "grass"
      },
      {
        "speciesId": 147,
        "name": "DRATINI",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 98,
        "name": "KRABBY",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 54,
        "name": "PSYDUCK",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 79,
        "name": "SLOWPOKE",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      }
    ],
    "isSafari": true
  },
  {
    "mapId": 218,
    "mapName": "SAFARI_ZONE_NORTH",
    "displayName": "Safari Zone North",
    "isOverworld": false,
    "overworldWaypoint": {
      "x": 128,
      "y": 39
    },
    "species": [
      {
        "speciesId": 113,
        "name": "CHANSEY",
        "minLevel": 26,
        "maxLevel": 26,
        "encounterType": "grass"
      },
      {
        "speciesId": 102,
        "name": "EXEGGCUTE",
        "minLevel": 25,
        "maxLevel": 27,
        "encounterType": "grass"
      },
      {
        "speciesId": 29,
        "name": "NIDORAN_F",
        "minLevel": 22,
        "maxLevel": 22,
        "encounterType": "grass"
      },
      {
        "speciesId": 32,
        "name": "NIDORAN_M",
        "minLevel": 22,
        "maxLevel": 22,
        "encounterType": "grass"
      },
      {
        "speciesId": 30,
        "name": "NIDORINA",
        "minLevel": 30,
        "maxLevel": 30,
        "encounterType": "grass"
      },
      {
        "speciesId": 33,
        "name": "NIDORINO",
        "minLevel": 30,
        "maxLevel": 30,
        "encounterType": "grass"
      },
      {
        "speciesId": 46,
        "name": "PARAS",
        "minLevel": 23,
        "maxLevel": 23,
        "encounterType": "grass"
      },
      {
        "speciesId": 111,
        "name": "RHYHORN",
        "minLevel": 26,
        "maxLevel": 26,
        "encounterType": "grass"
      },
      {
        "speciesId": 128,
        "name": "TAUROS",
        "minLevel": 28,
        "maxLevel": 28,
        "encounterType": "grass"
      },
      {
        "speciesId": 49,
        "name": "VENOMOTH",
        "minLevel": 32,
        "maxLevel": 32,
        "encounterType": "grass"
      },
      {
        "speciesId": 147,
        "name": "DRATINI",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 98,
        "name": "KRABBY",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 54,
        "name": "PSYDUCK",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 79,
        "name": "SLOWPOKE",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      }
    ],
    "isSafari": true
  },
  {
    "mapId": 219,
    "mapName": "SAFARI_ZONE_WEST",
    "displayName": "Safari Zone West",
    "isOverworld": false,
    "overworldWaypoint": {
      "x": 128,
      "y": 39
    },
    "species": [
      {
        "speciesId": 84,
        "name": "DODUO",
        "minLevel": 26,
        "maxLevel": 26,
        "encounterType": "grass"
      },
      {
        "speciesId": 102,
        "name": "EXEGGCUTE",
        "minLevel": 24,
        "maxLevel": 26,
        "encounterType": "grass"
      },
      {
        "speciesId": 115,
        "name": "KANGASKHAN",
        "minLevel": 28,
        "maxLevel": 28,
        "encounterType": "grass"
      },
      {
        "speciesId": 29,
        "name": "NIDORAN_F",
        "minLevel": 25,
        "maxLevel": 25,
        "encounterType": "grass"
      },
      {
        "speciesId": 32,
        "name": "NIDORAN_M",
        "minLevel": 25,
        "maxLevel": 25,
        "encounterType": "grass"
      },
      {
        "speciesId": 30,
        "name": "NIDORINA",
        "minLevel": 33,
        "maxLevel": 33,
        "encounterType": "grass"
      },
      {
        "speciesId": 33,
        "name": "NIDORINO",
        "minLevel": 33,
        "maxLevel": 33,
        "encounterType": "grass"
      },
      {
        "speciesId": 128,
        "name": "TAUROS",
        "minLevel": 26,
        "maxLevel": 26,
        "encounterType": "grass"
      },
      {
        "speciesId": 49,
        "name": "VENOMOTH",
        "minLevel": 31,
        "maxLevel": 31,
        "encounterType": "grass"
      },
      {
        "speciesId": 48,
        "name": "VENONAT",
        "minLevel": 23,
        "maxLevel": 23,
        "encounterType": "grass"
      },
      {
        "speciesId": 147,
        "name": "DRATINI",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 98,
        "name": "KRABBY",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 54,
        "name": "PSYDUCK",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 79,
        "name": "SLOWPOKE",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      }
    ],
    "isSafari": true
  },
  {
    "mapId": 220,
    "mapName": "SAFARI_ZONE_CENTER",
    "displayName": "Safari Zone Center",
    "isOverworld": false,
    "overworldWaypoint": {
      "x": 128,
      "y": 39
    },
    "species": [
      {
        "speciesId": 113,
        "name": "CHANSEY",
        "minLevel": 23,
        "maxLevel": 23,
        "encounterType": "grass"
      },
      {
        "speciesId": 102,
        "name": "EXEGGCUTE",
        "minLevel": 24,
        "maxLevel": 25,
        "encounterType": "grass"
      },
      {
        "speciesId": 29,
        "name": "NIDORAN_F",
        "minLevel": 22,
        "maxLevel": 22,
        "encounterType": "grass"
      },
      {
        "speciesId": 32,
        "name": "NIDORAN_M",
        "minLevel": 22,
        "maxLevel": 22,
        "encounterType": "grass"
      },
      {
        "speciesId": 30,
        "name": "NIDORINA",
        "minLevel": 31,
        "maxLevel": 31,
        "encounterType": "grass"
      },
      {
        "speciesId": 33,
        "name": "NIDORINO",
        "minLevel": 31,
        "maxLevel": 31,
        "encounterType": "grass"
      },
      {
        "speciesId": 47,
        "name": "PARASECT",
        "minLevel": 30,
        "maxLevel": 30,
        "encounterType": "grass"
      },
      {
        "speciesId": 127,
        "name": "PINSIR",
        "minLevel": 23,
        "maxLevel": 23,
        "encounterType": "grass"
      },
      {
        "speciesId": 111,
        "name": "RHYHORN",
        "minLevel": 25,
        "maxLevel": 25,
        "encounterType": "grass"
      },
      {
        "speciesId": 123,
        "name": "SCYTHER",
        "minLevel": 23,
        "maxLevel": 23,
        "encounterType": "grass"
      },
      {
        "speciesId": 48,
        "name": "VENONAT",
        "minLevel": 22,
        "maxLevel": 22,
        "encounterType": "grass"
      },
      {
        "speciesId": 147,
        "name": "DRATINI",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 98,
        "name": "KRABBY",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 54,
        "name": "PSYDUCK",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 79,
        "name": "SLOWPOKE",
        "minLevel": 15,
        "maxLevel": 15,
        "encounterType": "super_rod"
      }
    ],
    "isSafari": true
  },
  {
    "mapId": 226,
    "mapName": "CERULEAN_CAVE_2F",
    "displayName": "Cerulean Cave 2F",
    "isOverworld": false,
    "overworldWaypoint": {
      "x": 174,
      "y": -187
    },
    "species": [
      {
        "speciesId": 113,
        "name": "CHANSEY",
        "minLevel": 56,
        "maxLevel": 56,
        "encounterType": "grass"
      },
      {
        "speciesId": 132,
        "name": "DITTO",
        "minLevel": 55,
        "maxLevel": 60,
        "encounterType": "grass"
      },
      {
        "speciesId": 85,
        "name": "DODRIO",
        "minLevel": 51,
        "maxLevel": 51,
        "encounterType": "grass"
      },
      {
        "speciesId": 101,
        "name": "ELECTRODE",
        "minLevel": 52,
        "maxLevel": 52,
        "encounterType": "grass"
      },
      {
        "speciesId": 64,
        "name": "KADABRA",
        "minLevel": 51,
        "maxLevel": 51,
        "encounterType": "grass"
      },
      {
        "speciesId": 105,
        "name": "MAROWAK",
        "minLevel": 52,
        "maxLevel": 52,
        "encounterType": "grass"
      },
      {
        "speciesId": 112,
        "name": "RHYDON",
        "minLevel": 52,
        "maxLevel": 52,
        "encounterType": "grass"
      },
      {
        "speciesId": 49,
        "name": "VENOMOTH",
        "minLevel": 51,
        "maxLevel": 51,
        "encounterType": "grass"
      },
      {
        "speciesId": 40,
        "name": "WIGGLYTUFF",
        "minLevel": 54,
        "maxLevel": 54,
        "encounterType": "grass"
      },
      {
        "speciesId": 99,
        "name": "KINGLER",
        "minLevel": 23,
        "maxLevel": 23,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 117,
        "name": "SEADRA",
        "minLevel": 23,
        "maxLevel": 23,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 119,
        "name": "SEAKING",
        "minLevel": 23,
        "maxLevel": 23,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 80,
        "name": "SLOWBRO",
        "minLevel": 23,
        "maxLevel": 23,
        "encounterType": "super_rod"
      }
    ],
    "requiresSurf": true,
    "requiresChampion": true
  },
  {
    "mapId": 227,
    "mapName": "CERULEAN_CAVE_B1F",
    "displayName": "Cerulean Cave B1F",
    "isOverworld": false,
    "overworldWaypoint": {
      "x": 174,
      "y": -187
    },
    "species": [
      {
        "speciesId": 24,
        "name": "ARBOK",
        "minLevel": 57,
        "maxLevel": 57,
        "encounterType": "grass"
      },
      {
        "speciesId": 113,
        "name": "CHANSEY",
        "minLevel": 64,
        "maxLevel": 64,
        "encounterType": "grass"
      },
      {
        "speciesId": 132,
        "name": "DITTO",
        "minLevel": 63,
        "maxLevel": 67,
        "encounterType": "grass"
      },
      {
        "speciesId": 101,
        "name": "ELECTRODE",
        "minLevel": 55,
        "maxLevel": 55,
        "encounterType": "grass"
      },
      {
        "speciesId": 105,
        "name": "MAROWAK",
        "minLevel": 55,
        "maxLevel": 55,
        "encounterType": "grass"
      },
      {
        "speciesId": 47,
        "name": "PARASECT",
        "minLevel": 64,
        "maxLevel": 64,
        "encounterType": "grass"
      },
      {
        "speciesId": 26,
        "name": "RAICHU",
        "minLevel": 64,
        "maxLevel": 64,
        "encounterType": "grass"
      },
      {
        "speciesId": 112,
        "name": "RHYDON",
        "minLevel": 55,
        "maxLevel": 55,
        "encounterType": "grass"
      },
      {
        "speciesId": 28,
        "name": "SANDSLASH",
        "minLevel": 57,
        "maxLevel": 57,
        "encounterType": "grass"
      },
      {
        "speciesId": 99,
        "name": "KINGLER",
        "minLevel": 23,
        "maxLevel": 23,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 117,
        "name": "SEADRA",
        "minLevel": 23,
        "maxLevel": 23,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 119,
        "name": "SEAKING",
        "minLevel": 23,
        "maxLevel": 23,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 80,
        "name": "SLOWBRO",
        "minLevel": 23,
        "maxLevel": 23,
        "encounterType": "super_rod"
      }
    ],
    "requiresSurf": true,
    "requiresChampion": true
  },
  {
    "mapId": 228,
    "mapName": "CERULEAN_CAVE_1F",
    "displayName": "Cerulean Cave 1F",
    "isOverworld": false,
    "overworldWaypoint": {
      "x": 174,
      "y": -187
    },
    "species": [
      {
        "speciesId": 24,
        "name": "ARBOK",
        "minLevel": 52,
        "maxLevel": 52,
        "encounterType": "grass"
      },
      {
        "speciesId": 132,
        "name": "DITTO",
        "minLevel": 53,
        "maxLevel": 53,
        "encounterType": "grass"
      },
      {
        "speciesId": 85,
        "name": "DODRIO",
        "minLevel": 49,
        "maxLevel": 49,
        "encounterType": "grass"
      },
      {
        "speciesId": 42,
        "name": "GOLBAT",
        "minLevel": 46,
        "maxLevel": 46,
        "encounterType": "grass"
      },
      {
        "speciesId": 97,
        "name": "HYPNO",
        "minLevel": 46,
        "maxLevel": 46,
        "encounterType": "grass"
      },
      {
        "speciesId": 64,
        "name": "KADABRA",
        "minLevel": 49,
        "maxLevel": 49,
        "encounterType": "grass"
      },
      {
        "speciesId": 82,
        "name": "MAGNETON",
        "minLevel": 46,
        "maxLevel": 46,
        "encounterType": "grass"
      },
      {
        "speciesId": 47,
        "name": "PARASECT",
        "minLevel": 52,
        "maxLevel": 52,
        "encounterType": "grass"
      },
      {
        "speciesId": 26,
        "name": "RAICHU",
        "minLevel": 53,
        "maxLevel": 53,
        "encounterType": "grass"
      },
      {
        "speciesId": 28,
        "name": "SANDSLASH",
        "minLevel": 52,
        "maxLevel": 52,
        "encounterType": "grass"
      },
      {
        "speciesId": 49,
        "name": "VENOMOTH",
        "minLevel": 49,
        "maxLevel": 49,
        "encounterType": "grass"
      },
      {
        "speciesId": 99,
        "name": "KINGLER",
        "minLevel": 23,
        "maxLevel": 23,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 117,
        "name": "SEADRA",
        "minLevel": 23,
        "maxLevel": 23,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 119,
        "name": "SEAKING",
        "minLevel": 23,
        "maxLevel": 23,
        "encounterType": "super_rod"
      },
      {
        "speciesId": 80,
        "name": "SLOWBRO",
        "minLevel": 23,
        "maxLevel": 23,
        "encounterType": "super_rod"
      }
    ],
    "requiresSurf": true,
    "requiresChampion": true
  },
  {
    "mapId": 232,
    "mapName": "ROCK_TUNNEL_B1F",
    "displayName": "Rock Tunnel B1F",
    "isOverworld": false,
    "overworldWaypoint": {
      "x": 278,
      "y": -173
    },
    "species": [
      {
        "speciesId": 74,
        "name": "GEODUDE",
        "minLevel": 16,
        "maxLevel": 18,
        "encounterType": "grass"
      },
      {
        "speciesId": 66,
        "name": "MACHOP",
        "minLevel": 15,
        "maxLevel": 17,
        "encounterType": "grass"
      },
      {
        "speciesId": 95,
        "name": "ONIX",
        "minLevel": 13,
        "maxLevel": 17,
        "encounterType": "grass"
      },
      {
        "speciesId": 41,
        "name": "ZUBAT",
        "minLevel": 16,
        "maxLevel": 18,
        "encounterType": "grass"
      }
    ]
  }
];

export const POKEMON_EVOLUTIONS: readonly PokemonEvolutionEntry[] = [
  {
    "sourceId": 1,
    "targetId": 2,
    "targetName": "IVYSAUR",
    "method": "level",
    "level": 16
  },
  {
    "sourceId": 2,
    "targetId": 3,
    "targetName": "VENUSAUR",
    "method": "level",
    "level": 32
  },
  {
    "sourceId": 4,
    "targetId": 5,
    "targetName": "CHARMELEON",
    "method": "level",
    "level": 16
  },
  {
    "sourceId": 5,
    "targetId": 6,
    "targetName": "CHARIZARD",
    "method": "level",
    "level": 36
  },
  {
    "sourceId": 7,
    "targetId": 8,
    "targetName": "WARTORTLE",
    "method": "level",
    "level": 16
  },
  {
    "sourceId": 8,
    "targetId": 9,
    "targetName": "BLASTOISE",
    "method": "level",
    "level": 36
  },
  {
    "sourceId": 10,
    "targetId": 11,
    "targetName": "METAPOD",
    "method": "level",
    "level": 7
  },
  {
    "sourceId": 11,
    "targetId": 12,
    "targetName": "BUTTERFREE",
    "method": "level",
    "level": 10
  },
  {
    "sourceId": 13,
    "targetId": 14,
    "targetName": "KAKUNA",
    "method": "level",
    "level": 7
  },
  {
    "sourceId": 14,
    "targetId": 15,
    "targetName": "BEEDRILL",
    "method": "level",
    "level": 10
  },
  {
    "sourceId": 16,
    "targetId": 17,
    "targetName": "PIDGEOTTO",
    "method": "level",
    "level": 18
  },
  {
    "sourceId": 17,
    "targetId": 18,
    "targetName": "PIDGEOT",
    "method": "level",
    "level": 36
  },
  {
    "sourceId": 19,
    "targetId": 20,
    "targetName": "RATICATE",
    "method": "level",
    "level": 20
  },
  {
    "sourceId": 21,
    "targetId": 22,
    "targetName": "FEAROW",
    "method": "level",
    "level": 20
  },
  {
    "sourceId": 23,
    "targetId": 24,
    "targetName": "ARBOK",
    "method": "level",
    "level": 22
  },
  {
    "sourceId": 25,
    "targetId": 26,
    "targetName": "RAICHU",
    "method": "item",
    "itemName": "THUNDERSTONE"
  },
  {
    "sourceId": 27,
    "targetId": 28,
    "targetName": "SANDSLASH",
    "method": "level",
    "level": 22
  },
  {
    "sourceId": 29,
    "targetId": 30,
    "targetName": "NIDORINA",
    "method": "level",
    "level": 16
  },
  {
    "sourceId": 30,
    "targetId": 31,
    "targetName": "NIDOQUEEN",
    "method": "item",
    "itemName": "MOON STONE"
  },
  {
    "sourceId": 32,
    "targetId": 33,
    "targetName": "NIDORINO",
    "method": "level",
    "level": 16
  },
  {
    "sourceId": 33,
    "targetId": 34,
    "targetName": "NIDOKING",
    "method": "item",
    "itemName": "MOON STONE"
  },
  {
    "sourceId": 35,
    "targetId": 36,
    "targetName": "CLEFABLE",
    "method": "item",
    "itemName": "MOON STONE"
  },
  {
    "sourceId": 37,
    "targetId": 38,
    "targetName": "NINETALES",
    "method": "item",
    "itemName": "FIRE STONE"
  },
  {
    "sourceId": 39,
    "targetId": 40,
    "targetName": "WIGGLYTUFF",
    "method": "item",
    "itemName": "MOON STONE"
  },
  {
    "sourceId": 41,
    "targetId": 42,
    "targetName": "GOLBAT",
    "method": "level",
    "level": 22
  },
  {
    "sourceId": 43,
    "targetId": 44,
    "targetName": "GLOOM",
    "method": "level",
    "level": 21
  },
  {
    "sourceId": 44,
    "targetId": 45,
    "targetName": "VILEPLUME",
    "method": "item",
    "itemName": "LEAF STONE"
  },
  {
    "sourceId": 46,
    "targetId": 47,
    "targetName": "PARASECT",
    "method": "level",
    "level": 24
  },
  {
    "sourceId": 48,
    "targetId": 49,
    "targetName": "VENOMOTH",
    "method": "level",
    "level": 31
  },
  {
    "sourceId": 50,
    "targetId": 51,
    "targetName": "DUGTRIO",
    "method": "level",
    "level": 26
  },
  {
    "sourceId": 52,
    "targetId": 53,
    "targetName": "PERSIAN",
    "method": "level",
    "level": 28
  },
  {
    "sourceId": 54,
    "targetId": 55,
    "targetName": "GOLDUCK",
    "method": "level",
    "level": 33
  },
  {
    "sourceId": 56,
    "targetId": 57,
    "targetName": "PRIMEAPE",
    "method": "level",
    "level": 28
  },
  {
    "sourceId": 58,
    "targetId": 59,
    "targetName": "ARCANINE",
    "method": "item",
    "itemName": "FIRE STONE"
  },
  {
    "sourceId": 60,
    "targetId": 61,
    "targetName": "POLIWHIRL",
    "method": "level",
    "level": 25
  },
  {
    "sourceId": 61,
    "targetId": 62,
    "targetName": "POLIWRATH",
    "method": "item",
    "itemName": "WATER STONE"
  },
  {
    "sourceId": 63,
    "targetId": 64,
    "targetName": "KADABRA",
    "method": "level",
    "level": 16
  },
  {
    "sourceId": 64,
    "targetId": 65,
    "targetName": "ALAKAZAM",
    "method": "trade"
  },
  {
    "sourceId": 66,
    "targetId": 67,
    "targetName": "MACHOKE",
    "method": "level",
    "level": 28
  },
  {
    "sourceId": 67,
    "targetId": 68,
    "targetName": "MACHAMP",
    "method": "trade"
  },
  {
    "sourceId": 69,
    "targetId": 70,
    "targetName": "WEEPINBELL",
    "method": "level",
    "level": 21
  },
  {
    "sourceId": 70,
    "targetId": 71,
    "targetName": "VICTREEBEL",
    "method": "item",
    "itemName": "LEAF STONE"
  },
  {
    "sourceId": 72,
    "targetId": 73,
    "targetName": "TENTACRUEL",
    "method": "level",
    "level": 30
  },
  {
    "sourceId": 74,
    "targetId": 75,
    "targetName": "GRAVELER",
    "method": "level",
    "level": 25
  },
  {
    "sourceId": 75,
    "targetId": 76,
    "targetName": "GOLEM",
    "method": "trade"
  },
  {
    "sourceId": 77,
    "targetId": 78,
    "targetName": "RAPIDASH",
    "method": "level",
    "level": 40
  },
  {
    "sourceId": 79,
    "targetId": 80,
    "targetName": "SLOWBRO",
    "method": "level",
    "level": 37
  },
  {
    "sourceId": 81,
    "targetId": 82,
    "targetName": "MAGNETON",
    "method": "level",
    "level": 30
  },
  {
    "sourceId": 84,
    "targetId": 85,
    "targetName": "DODRIO",
    "method": "level",
    "level": 31
  },
  {
    "sourceId": 86,
    "targetId": 87,
    "targetName": "DEWGONG",
    "method": "level",
    "level": 34
  },
  {
    "sourceId": 88,
    "targetId": 89,
    "targetName": "MUK",
    "method": "level",
    "level": 38
  },
  {
    "sourceId": 90,
    "targetId": 91,
    "targetName": "CLOYSTER",
    "method": "item",
    "itemName": "WATER STONE"
  },
  {
    "sourceId": 92,
    "targetId": 93,
    "targetName": "HAUNTER",
    "method": "level",
    "level": 25
  },
  {
    "sourceId": 93,
    "targetId": 94,
    "targetName": "GENGAR",
    "method": "trade"
  },
  {
    "sourceId": 96,
    "targetId": 97,
    "targetName": "HYPNO",
    "method": "level",
    "level": 26
  },
  {
    "sourceId": 98,
    "targetId": 99,
    "targetName": "KINGLER",
    "method": "level",
    "level": 28
  },
  {
    "sourceId": 100,
    "targetId": 101,
    "targetName": "ELECTRODE",
    "method": "level",
    "level": 30
  },
  {
    "sourceId": 102,
    "targetId": 103,
    "targetName": "EXEGGUTOR",
    "method": "item",
    "itemName": "LEAF STONE"
  },
  {
    "sourceId": 104,
    "targetId": 105,
    "targetName": "MAROWAK",
    "method": "level",
    "level": 28
  },
  {
    "sourceId": 109,
    "targetId": 110,
    "targetName": "WEEZING",
    "method": "level",
    "level": 35
  },
  {
    "sourceId": 111,
    "targetId": 112,
    "targetName": "RHYDON",
    "method": "level",
    "level": 42
  },
  {
    "sourceId": 116,
    "targetId": 117,
    "targetName": "SEADRA",
    "method": "level",
    "level": 32
  },
  {
    "sourceId": 118,
    "targetId": 119,
    "targetName": "SEAKING",
    "method": "level",
    "level": 33
  },
  {
    "sourceId": 120,
    "targetId": 121,
    "targetName": "STARMIE",
    "method": "item",
    "itemName": "WATER STONE"
  },
  {
    "sourceId": 129,
    "targetId": 130,
    "targetName": "GYARADOS",
    "method": "level",
    "level": 20
  },
  {
    "sourceId": 133,
    "targetId": 136,
    "targetName": "FLAREON",
    "method": "item",
    "itemName": "FIRE STONE"
  },
  {
    "sourceId": 133,
    "targetId": 135,
    "targetName": "JOLTEON",
    "method": "item",
    "itemName": "THUNDERSTONE"
  },
  {
    "sourceId": 133,
    "targetId": 134,
    "targetName": "VAPOREON",
    "method": "item",
    "itemName": "WATER STONE"
  },
  {
    "sourceId": 138,
    "targetId": 139,
    "targetName": "OMASTAR",
    "method": "level",
    "level": 40
  },
  {
    "sourceId": 140,
    "targetId": 141,
    "targetName": "KABUTOPS",
    "method": "level",
    "level": 40
  },
  {
    "sourceId": 147,
    "targetId": 148,
    "targetName": "DRAGONAIR",
    "method": "level",
    "level": 30
  },
  {
    "sourceId": 148,
    "targetId": 149,
    "targetName": "DRAGONITE",
    "method": "level",
    "level": 55
  }
];

export const STATIC_AND_GIFT_TARGETS: readonly StaticPokemonTarget[] = [
  {
    id: "gift_eevee",
    speciesIds: [133],
    displayName: "Eevee (Celadon Mansion)",
    targetMapId: 132,
    overworldWaypoint: { x: 124, y: -123 },
    actorHints: ["EEVEE", "POKE_BALL", "BALL"],
    minRecommendedLevel: 25,
    completionFlag: "EVENT_GOT_EEVEE",
  },
  {
    id: "gift_fighting_dojo",
    speciesIds: [106, 107],
    displayName: "Hitmonlee / Hitmonchan (Fighting Dojo)",
    targetMapId: 177,
    overworldWaypoint: { x: 196, y: -123 },
    actorHints: ["HITMONLEE", "HITMONCHAN", "POKE_BALL", "KARATE"],
    minRecommendedLevel: 35,
    completionFlag: "EVENT_GOT_HITMONLEE_OR_HITMONCHAN",
  },
  {
    id: "gift_lapras",
    speciesIds: [131],
    displayName: "Lapras (Silph Co. 7F)",
    targetMapId: 212,
    overworldWaypoint: { x: 188, y: -105 },
    actorHints: ["SILPH_WORKER", "LAPRAS", "GIFT"],
    minRecommendedLevel: 35,
    completionFlag: "EVENT_GOT_LAPRAS",
  },
  {
    id: "static_snorlax_route12",
    speciesIds: [143],
    displayName: "Snorlax (Route 12)",
    targetMapId: 9999,
    overworldWaypoint: { x: 280, y: -38 },
    actorHints: ["SNORLAX"],
    minRecommendedLevel: 30,
    requiredItem: "POKE FLUTE",
    completionFlag: "EVENT_BEAT_ROUTE12_SNORLAX",
  },
  {
    id: "static_snorlax_route16",
    speciesIds: [143],
    displayName: "Snorlax (Route 16)",
    targetMapId: 9999,
    overworldWaypoint: { x: 86, y: -108 },
    actorHints: ["SNORLAX"],
    minRecommendedLevel: 30,
    requiredItem: "POKE FLUTE",
    completionFlag: "EVENT_BEAT_ROUTE16_SNORLAX",
  },
  {
    id: "gift_cinnabar_fossil",
    speciesIds: [138, 140, 142],
    displayName: "Revive Fossil (Cinnabar Lab)",
    targetMapId: 170,
    overworldWaypoint: { x: 6, y: 119 },
    actorHints: ["SCIENTIST", "FOSSIL"],
    minRecommendedLevel: 35,
    requiresSurf: true,
  },
  {
    id: "legendary_zapdos",
    speciesIds: [145],
    displayName: "Zapdos (Power Plant)",
    targetMapId: 83,
    overworldWaypoint: { x: 276, y: -161 },
    actorHints: ["ZAPDOS", "BIRD"],
    minRecommendedLevel: 50,
    requiresSurf: true,
    completionFlag: "EVENT_BEAT_POWER_PLANT_ZAPDOS",
  },
  {
    id: "legendary_articuno",
    speciesIds: [144],
    displayName: "Articuno (Seafoam Islands)",
    targetMapId: 162,
    overworldWaypoint: { x: 50, y: 118 },
    actorHints: ["ARTICUNO", "BIRD"],
    minRecommendedLevel: 50,
    requiresSurf: true,
    completionFlag: "EVENT_BEAT_SEAFOAM_ISLANDS_ARTICUNO",
  },
  {
    id: "legendary_moltres",
    speciesIds: [146],
    displayName: "Moltres (Victory Road)",
    targetMapId: 194,
    overworldWaypoint: { x: -46, y: -177 },
    actorHints: ["MOLTRES", "BIRD"],
    minRecommendedLevel: 50,
    requiresAllBadges: true,
    completionFlag: "EVENT_BEAT_VICTORY_ROAD_MOLTRES",
  },
  {
    id: "legendary_mewtwo",
    speciesIds: [150],
    displayName: "Mewtwo (Cerulean Cave)",
    targetMapId: 227,
    overworldWaypoint: { x: 174, y: -187 },
    actorHints: ["MEWTWO"],
    minRecommendedLevel: 65,
    requiresSurf: true,
    requiresChampion: true,
    completionFlag: "EVENT_BEAT_MEWTWO",
  },
];
