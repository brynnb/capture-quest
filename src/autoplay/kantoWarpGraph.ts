// Auto-generated Kanto interior warp adjacency graph from pokemon.db
import { UNIFIED_OVERWORLD_MAP_ID } from "@/phaser-game/constants";

export const INTERIOR_WARP_ADJACENCY: Record<number, readonly number[]> = {
  "37": [
    38
  ],
  "38": [
    37
  ],
  "46": [
    197
  ],
  "47": [
    51
  ],
  "50": [
    51
  ],
  "51": [
    47,
    50
  ],
  "52": [
    53
  ],
  "53": [
    52
  ],
  "59": [
    60
  ],
  "60": [
    59,
    61
  ],
  "61": [
    60
  ],
  "71": [
    119
  ],
  "74": [
    119
  ],
  "77": [
    121
  ],
  "78": [
    121
  ],
  "80": [
    121
  ],
  "82": [
    232
  ],
  "84": [
    86
  ],
  "85": [
    197
  ],
  "86": [
    84
  ],
  "87": [
    195
  ],
  "94": [
    95
  ],
  "95": [
    94,
    96,
    98,
    100,
    102
  ],
  "96": [
    95,
    97,
    101,
    103
  ],
  "97": [
    96,
    99
  ],
  "98": [
    95,
    104
  ],
  "99": [
    97
  ],
  "100": [
    95
  ],
  "101": [
    96
  ],
  "102": [
    95
  ],
  "103": [
    96
  ],
  "104": [
    98
  ],
  "108": [
    194
  ],
  "113": [
    120,
    247
  ],
  "118": [
    120
  ],
  "119": [
    71,
    74
  ],
  "120": [
    113,
    118
  ],
  "121": [
    77,
    80
  ],
  "122": [
    123,
    127
  ],
  "123": [
    122,
    124,
    127
  ],
  "124": [
    123,
    125,
    127
  ],
  "125": [
    124,
    127,
    136
  ],
  "126": [
    136
  ],
  "127": [
    122
  ],
  "128": [
    129
  ],
  "129": [
    128,
    130
  ],
  "130": [
    129,
    131
  ],
  "131": [
    130,
    132
  ],
  "132": [
    131
  ],
  "135": [
    199
  ],
  "136": [
    125,
    126,
    127
  ],
  "142": [
    143
  ],
  "143": [
    142,
    144
  ],
  "144": [
    143,
    145
  ],
  "145": [
    144,
    146
  ],
  "146": [
    145,
    147
  ],
  "147": [
    146,
    148
  ],
  "148": [
    147
  ],
  "156": [
    220
  ],
  "159": [
    160,
    192
  ],
  "160": [
    159,
    161
  ],
  "161": [
    160,
    162
  ],
  "162": [
    161
  ],
  "165": [
    214,
    216
  ],
  "167": [
    168,
    169,
    170
  ],
  "168": [
    167
  ],
  "169": [
    167
  ],
  "170": [
    167
  ],
  "174": [
    245
  ],
  "175": [
    176
  ],
  "176": [
    175
  ],
  "178": [
    178
  ],
  "181": [
    207,
    208,
    236
  ],
  "184": [
    185
  ],
  "185": [
    184
  ],
  "186": [
    187
  ],
  "187": [
    186
  ],
  "190": [
    191
  ],
  "191": [
    190
  ],
  "192": [
    159
  ],
  "194": [
    108,
    198
  ],
  "195": [
    87
  ],
  "197": [
    46,
    85
  ],
  "198": [
    194
  ],
  "199": [
    135,
    200,
    203
  ],
  "200": [
    199,
    201,
    203
  ],
  "201": [
    200,
    202
  ],
  "202": [
    201,
    203
  ],
  "203": [
    199
  ],
  "207": [
    181,
    208,
    211,
    213,
    236
  ],
  "208": [
    207,
    208,
    209,
    210,
    212,
    233,
    236
  ],
  "209": [
    208,
    210,
    211,
    234,
    236
  ],
  "210": [
    208,
    209,
    211,
    212,
    233,
    236
  ],
  "211": [
    207,
    209,
    210,
    212,
    236
  ],
  "212": [
    208,
    210,
    211,
    213,
    235,
    236
  ],
  "213": [
    207,
    212,
    213,
    233,
    236
  ],
  "214": [
    165,
    215
  ],
  "215": [
    214
  ],
  "216": [
    165
  ],
  "217": [
    218,
    220,
    224
  ],
  "218": [
    217,
    219,
    220,
    225
  ],
  "219": [
    218,
    220,
    222,
    223
  ],
  "220": [
    156,
    217,
    218,
    219,
    221
  ],
  "221": [
    220
  ],
  "222": [
    219
  ],
  "223": [
    219
  ],
  "224": [
    217
  ],
  "225": [
    218
  ],
  "226": [
    228
  ],
  "227": [
    228
  ],
  "228": [
    226,
    227
  ],
  "232": [
    82
  ],
  "233": [
    208,
    210,
    213,
    234,
    236
  ],
  "234": [
    209,
    233,
    235,
    236
  ],
  "235": [
    212,
    234,
    236
  ],
  "236": [
    237
  ],
  "245": [
    174,
    246
  ],
  "246": [
    245,
    247
  ],
  "247": [
    113,
    246
  ]
};

export function isOverworldMapId(mapId: number): boolean {
  return mapId === UNIFIED_OVERWORLD_MAP_ID || (mapId >= 0 && mapId <= 36);
}

/**
 * BFS over Kanto's interior warp graph to find the immediate next mapId
 * to warp into when navigating from fromMapId toward toMapId.
 */
export function findNextInteriorMapStep(fromMapId: number, toMapId: number): number | null {
  const normFrom = isOverworldMapId(fromMapId) ? UNIFIED_OVERWORLD_MAP_ID : fromMapId;
  const normTo = isOverworldMapId(toMapId) ? UNIFIED_OVERWORLD_MAP_ID : toMapId;
  if (normFrom === normTo) return null;

  const queue: Array<{ mapId: number; firstStep: number | null }> = [
    { mapId: normFrom, firstStep: null },
  ];
  const visited = new Set<number>([normFrom]);

  while (queue.length > 0) {
    const cur = queue.shift()!;
    const neighbors = INTERIOR_WARP_ADJACENCY[cur.mapId] ?? [];
    for (const next of neighbors) {
      const firstStep = cur.firstStep ?? next;
      if (next === normTo) return firstStep;
      if (next === UNIFIED_OVERWORLD_MAP_ID) continue;
      if (visited.has(next)) continue;
      visited.add(next);
      queue.push({ mapId: next, firstStep });
    }
  }
  return null;
}
