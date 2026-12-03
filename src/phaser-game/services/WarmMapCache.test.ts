import { afterEach, describe, expect, it } from "vitest";
import { warmMapCache } from "./WarmMapCache";
import type { PhaserMapInfo } from "@/net/generated/protocol";
import type { PhaserTile, PhaserWarp } from "@/net/generated/world_api";

const makeMapInfo = (id: number, name: string): PhaserMapInfo => ({
  id,
  name,
  width: 16,
  height: 16,
  isOverworld: id === 9999 ? 1 : 0,
});

const makeTile = (id: number, x: number, y: number, mapId: number): PhaserTile => ({
  id,
  x,
  y,
  tileImageId: 592,
  mapId,
  collisionType: 1,
  talkOverTile: false,
  isNativeGameData: true,
  coordinateOrigin: "native",
  contentOrigin: "native",
});

const makeWarp = (id: number, destMapId: number): PhaserWarp => ({
  id,
  x: 1,
  y: 1,
  destinationMapId: destMapId,
  destinationX: 2,
  destinationY: 2,
} as PhaserWarp);

describe("WarmMapCache", () => {
  afterEach(() => {
    warmMapCache.clear();
  });

  it("retains overworld metadata, chunks, and preloaded interiors for the same character", () => {
    const owInfo = makeMapInfo(9999, "Unified Overworld");
    const owWarps = [makeWarp(1, 38)];
    warmMapCache.setOverworldMeta(7, owInfo, owWarps);
    warmMapCache.setOverworldChunk(7, "0:0", {
      bounds: { minX: 0, minY: 0, maxX: 63, maxY: 63 },
      tiles: [makeTile(1, 5, 5, 9999)],
      renderBounds: { minX: 0, minY: 0, maxX: 64, maxY: 64 },
      renderTiles: [makeTile(1, 5, 5, 9999)],
    });
    warmMapCache.setInterior(7, 38, {
      mapInfo: makeMapInfo(38, "REDS_HOUSE_1F"),
      tiles: [makeTile(2, 1, 1, 38)],
      warps: [makeWarp(2, 39)],
    });

    expect(warmMapCache.getOverworldMeta(7)?.mapInfo.id).toBe(9999);
    expect(warmMapCache.getAllOverworldChunks(7)).toHaveLength(1);
    expect(warmMapCache.getInterior(7, 38)?.mapInfo.name).toBe("REDS_HOUSE_1F");

    // Switching characters isolates cached data
    expect(warmMapCache.getOverworldMeta(8)).toBeNull();
    expect(warmMapCache.getAllOverworldChunks(8)).toHaveLength(0);
    expect(warmMapCache.getInterior(8, 38)).toBeUndefined();
  });

  it("invalidates only affected overworld chunks or the targeted interior", () => {
    warmMapCache.setOverworldChunk(7, "0:0", {
      bounds: { minX: 0, minY: 0, maxX: 63, maxY: 63 },
      tiles: [makeTile(1, 5, 5, 9999)],
      renderBounds: { minX: 0, minY: 0, maxX: 64, maxY: 64 },
      renderTiles: [makeTile(1, 5, 5, 9999)],
    });
    warmMapCache.setOverworldChunk(7, "2:0", {
      bounds: { minX: 128, minY: 0, maxX: 191, maxY: 63 },
      tiles: [makeTile(2, 130, 5, 9999)],
      renderBounds: { minX: 127, minY: 0, maxX: 192, maxY: 64 },
      renderTiles: [makeTile(2, 130, 5, 9999)],
    });
    warmMapCache.setInterior(7, 38, {
      mapInfo: makeMapInfo(38, "REDS_HOUSE_1F"),
      tiles: [],
      warps: [],
    });
    warmMapCache.setInterior(7, 39, {
      mapInfo: makeMapInfo(39, "REDS_HOUSE_2F"),
      tiles: [],
      warps: [],
    });

    warmMapCache.invalidateOverworldTileAt(10, 10);
    expect(warmMapCache.getOverworldChunk(7, "0:0")).toBeUndefined();
    expect(warmMapCache.getOverworldChunk(7, "2:0")).toBeDefined();

    warmMapCache.invalidateInterior(38);
    expect(warmMapCache.getInterior(7, 38)).toBeUndefined();
    expect(warmMapCache.getInterior(7, 39)).toBeDefined();
  });
});
