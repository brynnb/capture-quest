import type { PhaserMapInfo } from "@/net/generated/protocol";
import type { PhaserTile, PhaserWarp } from "@/net/generated/world_api";
import type { CachedTileChunk } from "./MapDataService";

export interface WarmInteriorSnapshot {
  mapInfo: PhaserMapInfo;
  tiles: PhaserTile[];
  warps: PhaserWarp[];
}

const MAX_WARM_OVERWORLD_CHUNKS = 24;
const MAX_WARM_INTERIORS = 12;

/**
 * Process-wide warm cache for the unified overworld and adjacent interiors.
 * Survives TileViewer scene restarts so stepping back outside or moving
 * between connected interior rooms only needs a quick fade to black and back.
 *
 * Scoped to the active characterId so switching characters never leaks
 * character-projected tiles or warps.
 */
class WarmMapCacheStore {
  private characterId: number | null = null;
  private overworldMapInfo: PhaserMapInfo | null = null;
  private overworldWarps: PhaserWarp[] | null = null;
  private readonly overworldChunks = new Map<string, CachedTileChunk>();
  private readonly interiors = new Map<number, WarmInteriorSnapshot>();

  private ensureCharacter(characterId: number | null | undefined): boolean {
    if (!characterId) return false;
    if (this.characterId !== characterId) {
      this.clear();
      this.characterId = characterId;
    }
    return true;
  }

  getOverworldMeta(
    characterId: number | null | undefined,
  ): { mapInfo: PhaserMapInfo; warps: PhaserWarp[] } | null {
    if (!characterId || this.characterId !== characterId) return null;
    if (!this.overworldMapInfo || !this.overworldWarps) return null;
    return {
      mapInfo: this.overworldMapInfo,
      warps: this.overworldWarps,
    };
  }

  setOverworldMeta(
    characterId: number | null | undefined,
    mapInfo: PhaserMapInfo,
    warps: PhaserWarp[],
  ): void {
    if (!this.ensureCharacter(characterId)) return;
    this.overworldMapInfo = mapInfo;
    this.overworldWarps = warps;
  }

  getOverworldChunk(
    characterId: number | null | undefined,
    key: string,
  ): CachedTileChunk | undefined {
    if (!characterId || this.characterId !== characterId) return undefined;
    const cached = this.overworldChunks.get(key);
    if (!cached) return undefined;
    this.overworldChunks.delete(key);
    this.overworldChunks.set(key, cached);
    return cached;
  }

  getAllOverworldChunks(
    characterId: number | null | undefined,
  ): Array<[string, CachedTileChunk]> {
    if (!characterId || this.characterId !== characterId) return [];
    return Array.from(this.overworldChunks.entries());
  }

  setOverworldChunk(
    characterId: number | null | undefined,
    key: string,
    chunk: CachedTileChunk,
  ): void {
    if (!this.ensureCharacter(characterId)) return;
    this.overworldChunks.delete(key);
    this.overworldChunks.set(key, chunk);
    while (this.overworldChunks.size > MAX_WARM_OVERWORLD_CHUNKS) {
      const oldest = this.overworldChunks.keys().next().value;
      if (oldest === undefined) break;
      this.overworldChunks.delete(oldest);
    }
  }

  invalidateOverworldTileAt(x: number, y: number): void {
    for (const [key, chunk] of this.overworldChunks) {
      if (
        x >= chunk.renderBounds.minX &&
        x <= chunk.renderBounds.maxX &&
        y >= chunk.renderBounds.minY &&
        y <= chunk.renderBounds.maxY
      ) {
        this.overworldChunks.delete(key);
      }
    }
  }

  getInterior(
    characterId: number | null | undefined,
    mapId: number,
  ): WarmInteriorSnapshot | undefined {
    if (!characterId || this.characterId !== characterId) return undefined;
    const cached = this.interiors.get(mapId);
    if (!cached) return undefined;
    this.interiors.delete(mapId);
    this.interiors.set(mapId, cached);
    return cached;
  }

  setInterior(
    characterId: number | null | undefined,
    mapId: number,
    snapshot: WarmInteriorSnapshot,
  ): void {
    if (!this.ensureCharacter(characterId)) return;
    this.interiors.delete(mapId);
    this.interiors.set(mapId, snapshot);
    while (this.interiors.size > MAX_WARM_INTERIORS) {
      const oldest = this.interiors.keys().next().value;
      if (oldest === undefined) break;
      this.interiors.delete(oldest);
    }
  }

  invalidateInterior(mapId: number): void {
    this.interiors.delete(mapId);
  }

  invalidateAllTiles(): void {
    this.overworldChunks.clear();
    this.interiors.clear();
  }

  clear(): void {
    this.characterId = null;
    this.overworldMapInfo = null;
    this.overworldWarps = null;
    this.overworldChunks.clear();
    this.interiors.clear();
  }
}

export const warmMapCache = new WarmMapCacheStore();
