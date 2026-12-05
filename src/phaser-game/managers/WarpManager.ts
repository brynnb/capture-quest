import { Scene } from "phaser";
import { CameraController } from "../controllers/CameraController";
import { PlayerMovementController } from "../controllers/PlayerMovementController";
import { MapDataService } from "../services/MapDataService";
import { UiManager } from "./UiManager";
import useChatStore, { MessageType } from "@/stores/ChatStore";
import type { PhaserActor, PhaserWarp } from "@/net/generated/world_api";
import { isWorldInputFrozen } from "../utils/worldInputGuard";
import AudioManager from "@/services/audio/AudioManager";
import { sfxPathForConstant } from "@/services/audio/pokemonMusic";

export class WarpManager {
  private scene: Scene;
  private mapDataService: MapDataService;
  private playerMovementController: PlayerMovementController;
  private uiManager: UiManager;

  private pendingActivation: AbortController | null = null;

  // Pending warp state
  private pendingWarpX: number | null = null;
  private pendingWarpY: number | null = null;

  // Warp lookup by tile position: "x,y" -> warp data
  private warpLookup: Map<string, PhaserWarp> = new Map();

  constructor(
    scene: Scene,
    mapDataService: MapDataService,
    _cameraController: CameraController,
    playerMovementController: PlayerMovementController,
    uiManager: UiManager,
    private readonly callbacks: { waitForPlayerIdle: () => Promise<void> },
  ) {
    this.scene = scene;
    this.mapDataService = mapDataService;
    this.playerMovementController = playerMovementController;
    this.uiManager = uiManager;
    this.scene.events.once("shutdown", () => this.pendingActivation?.abort());
  }

  getPendingWarpX(): number | null {
    return this.pendingWarpX;
  }

  getPendingWarpY(): number | null {
    return this.pendingWarpY;
  }

  setPendingWarpPosition(x: number | null, y: number | null) {
    this.pendingWarpX = x;
    this.pendingWarpY = y;
  }

  isActivationPending(): boolean { return this.pendingActivation !== null; }

  cancelPendingWarp(): void {
    this.pendingActivation?.abort();
  }

  private isWorldInputFrozen(): boolean {
    const scene = this.scene as Scene & { isWorldInputFrozen?: () => boolean };
    return scene.isWorldInputFrozen?.() ?? isWorldInputFrozen();
  }

  applyPendingWarpToActor(actor: PhaserActor): boolean {
    if (this.pendingWarpX !== null && this.pendingWarpY !== null) {
      console.log(
        `[WarpManager] Applying pending warp position to player: (${this.pendingWarpX}, ${this.pendingWarpY})`,
      );
      actor.x = this.pendingWarpX;
      actor.y = this.pendingWarpY;
      this.pendingWarpX = null;
      this.pendingWarpY = null;
      return true;
    }
    return false;
  }

  /**
   * Update the warp lookup map when warps are loaded for a map.
   */
  setWarps(warps: PhaserWarp[]): void {
    this.warpLookup.clear();
    for (const w of warps) {
      this.warpLookup.set(`${w.x},${w.y}`, w);
    }
    console.log(
      `[WarpManager] Built warp lookup with ${this.warpLookup.size} entries`,
    );
  }

  hasWarpAt(x: number, y: number): boolean {
    return this.warpLookup.has(`${x},${y}`);
  }

  getWarpAt(x: number, y: number): PhaserWarp | null {
    return this.warpLookup.get(`${x},${y}`) ?? null;
  }

  getWarps(): PhaserWarp[] {
    return Array.from(this.warpLookup.values());
  }

  /**
   * Normal warp activation awaits a server-resolved, committed destination.
   */
  setupKeyboardWarpHandlers() {
    this.scene.events.on(
      "playerSteppedOnTile",
      (
        x: number,
        y: number,
        inputSource: "click" | "keyboard",
        direction: string,
        reachedMoveDestination: boolean,
      ) => {
        if (
          this.isWorldInputFrozen() ||
          (inputSource !== "keyboard" && !reachedMoveDestination)
        ) {
          return;
        }

        const warp = this.getWarpAt(x, y);
        if (!warp) return;

        const normalizedDirection = direction.trim().toUpperCase();
        const warpDirection = warp.warpDirection?.trim().toUpperCase();
        if (inputSource === "click") {
          void this.activateWarp(warp, warpDirection || normalizedDirection, "click");
          return;
        }

        if (this.isPairedWarpTileStep(warp, x, y, normalizedDirection)) return;

        if (warpDirection && warpDirection !== normalizedDirection) return;

        void this.activateWarp(warp, normalizedDirection, "keyboard");
      },
    );
  }

  private directionDelta(direction: string): { dx: number; dy: number } | null {
    if (direction === "UP") return { dx: 0, dy: -1 };
    if (direction === "DOWN") return { dx: 0, dy: 1 };
    if (direction === "LEFT") return { dx: -1, dy: 0 };
    if (direction === "RIGHT") return { dx: 1, dy: 0 };
    return null;
  }

  private isPairedWarpTileStep(
    targetWarp: PhaserWarp,
    targetX: number,
    targetY: number,
    direction: string,
  ): boolean {
    const delta = this.directionDelta(direction);
    if (!delta) return false;

    const previousWarp = this.getWarpAt(targetX - delta.dx, targetY - delta.dy);
    if (!previousWarp) return false;

    const previousDirection = previousWarp.warpDirection?.trim().toUpperCase();
    const targetDirection = targetWarp.warpDirection?.trim().toUpperCase();
    if (
      (previousDirection && previousDirection === direction) ||
      (targetDirection && targetDirection === direction)
    ) {
      return false;
    }
    if (previousWarp.sourceMapId !== targetWarp.sourceMapId) return false;
    if (previousWarp.destinationMapId !== targetWarp.destinationMapId) {
      return false;
    }
    if (
      previousWarp.destinationX == null ||
      previousWarp.destinationY == null ||
      targetWarp.destinationX == null ||
      targetWarp.destinationY == null
    ) {
      return false;
    }

    const destinationDx = targetWarp.destinationX - previousWarp.destinationX;
    const destinationDy = targetWarp.destinationY - previousWarp.destinationY;
    const sameDestination = destinationDx === 0 && destinationDy === 0;
    const parallelDestination =
      destinationDx === delta.dx && destinationDy === delta.dy;
    return sameDestination || parallelDestination;
  }

  private normalizeWarpType(warp: PhaserWarp): "door" | "carpet" {
    const type = warp.warpType?.trim().toLowerCase();
    return type === "carpet" || type === "directional" ? "carpet" : "door";
  }

  private blockedDirectionalCarpetEntries(
    warp: PhaserWarp,
  ): Array<{ x: number; y: number }> {
    if (
      this.normalizeWarpType(warp) !== "carpet" ||
      this.playerMovementController.isWalkable(warp.x, warp.y)
    ) {
      return [];
    }

    return [
      { x: warp.x, y: warp.y - 1 },
      { x: warp.x, y: warp.y + 1 },
      { x: warp.x - 1, y: warp.y },
      { x: warp.x + 1, y: warp.y },
    ].filter((entry) =>
      this.playerMovementController.isWalkable(entry.x, entry.y),
    );
  }

  private doorActivationTiles(warp: PhaserWarp): Array<{ x: number; y: number }> {
    // Prefer standing on the door tile itself or directly in front (south) of
    // a building doorway so clicking a door from the side walks around to the
    // front instead of entering through a side wall.
    const frontTiles = [
      { x: warp.x, y: warp.y },
      { x: warp.x, y: warp.y + 1 },
    ].filter((tile) => this.playerMovementController.isWalkable(tile.x, tile.y));
    if (frontTiles.length > 0) {
      return frontTiles;
    }

    return [
      { x: warp.x, y: warp.y - 1 },
      { x: warp.x - 1, y: warp.y },
      { x: warp.x + 1, y: warp.y },
    ].filter((tile) => this.playerMovementController.isWalkable(tile.x, tile.y));
  }

  private canActivateWarpFromPosition(
    warp: PhaserWarp,
    x: number,
    y: number,
  ): boolean {
    const distance = Math.abs(x - warp.x) + Math.abs(y - warp.y);
    if (this.normalizeWarpType(warp) === "carpet") {
      if (distance === 0) return true;
      return this.blockedDirectionalCarpetEntries(warp).some(
        (entry) => entry.x === x && entry.y === y,
      );
    }
    return this.doorActivationTiles(warp).some(
      (entry) => entry.x === x && entry.y === y,
    );
  }

  private findWarpActivationTarget(
    warp: PhaserWarp,
    playerPos: { x: number; y: number },
  ): { x: number; y: number } | null {
    if (this.normalizeWarpType(warp) === "carpet") {
      if (this.playerMovementController.isWalkable(warp.x, warp.y)) {
        return { x: warp.x, y: warp.y };
      }
      const candidates = this.blockedDirectionalCarpetEntries(warp);
      if (candidates.length === 0) return null;
      candidates.sort((a, b) => {
        const aDistance =
          Math.abs(a.x - playerPos.x) + Math.abs(a.y - playerPos.y);
        const bDistance =
          Math.abs(b.x - playerPos.x) + Math.abs(b.y - playerPos.y);
        return aDistance - bDistance;
      });
      return candidates[0];
    }

    const candidates = this.doorActivationTiles(warp);
    if (candidates.length === 0) return null;
    candidates.sort((a, b) => {
      const aDistance =
        Math.abs(a.x - playerPos.x) + Math.abs(a.y - playerPos.y);
      const bDistance =
        Math.abs(b.x - playerPos.x) + Math.abs(b.y - playerPos.y);
      return aDistance - bDistance;
    });
    return candidates[0];
  }

  private directionFromPositionToWarp(
    warp: PhaserWarp,
    playerPos: { x: number; y: number },
  ): string | undefined {
    if (warp.x === playerPos.x && warp.y === playerPos.y) {
      return warp.warpDirection?.trim().toUpperCase() || undefined;
    }
    if (warp.x === playerPos.x && warp.y === playerPos.y - 1) return "UP";
    if (warp.x === playerPos.x && warp.y === playerPos.y + 1) return "DOWN";
    if (warp.x === playerPos.x - 1 && warp.y === playerPos.y) return "LEFT";
    if (warp.x === playerPos.x + 1 && warp.y === playerPos.y) return "RIGHT";
    return warp.warpDirection?.trim().toUpperCase() || undefined;
  }

  async activateWarp(warp: PhaserWarp, direction?: string, inputSource: "click" | "keyboard" = "click"): Promise<void> {
    if (!warp || this.pendingActivation || this.isWorldInputFrozen()) return;
    const normalizedDirection = direction?.trim().toUpperCase()
      || this.directionFromPositionToWarp(warp, this.playerMovementController.getCurrentPosition()) || "DOWN";
    const abort = new AbortController();
    this.pendingActivation = abort;
    this.playerMovementController.stopMovement();
    try {
      // Finish the source animation/report before the server can commit the warp;
      // a delayed source report must not arrive after the committed destination.
      let idleTimer: ReturnType<typeof setTimeout> | undefined;
      try {
        await Promise.race([
          this.callbacks.waitForPlayerIdle(),
          new Promise<never>((_, reject) => { idleTimer = setTimeout(() => reject(new Error("Warp source movement did not settle")), 1200); }),
        ]);
      } finally { if (idleTimer !== undefined) clearTimeout(idleTimer); }
      if (abort.signal.aborted || !this.scene.sys.isActive()) return;
      const committed = await this.mapDataService.activateWarp(warp.id, normalizedDirection, inputSource, abort.signal);
      if (abort.signal.aborted || !this.scene.sys.isActive()) return;
      const detail: Record<string, unknown> = { ...committed, serverCommitted: true };
      const warpSfx = sfxPathForConstant(
        this.mapDataService.isOverworld(committed.mapId) ? "SFX_GO_OUTSIDE" : "SFX_GO_INSIDE",
      );
      if (warpSfx) { void AudioManager.playSFX(warpSfx, 0.85); detail.sfxAlreadyPlayed = true; }
      window.dispatchEvent(new CustomEvent("warpTileTeleport", { detail }));
    } catch (error) {
      if (!abort.signal.aborted) {
        const message = error instanceof Error ? error.message : "Could not activate warp";
        useChatStore.getState().addMessage(message, MessageType.SYSTEM_ERROR);
      }
    } finally {
      if (this.pendingActivation === abort) this.pendingActivation = null;
    }
  }

  setupWarpClickHandler() {
    this.scene.events.on("warpClicked", (warp: PhaserWarp) => {
      if (this.isWorldInputFrozen()) return;
      console.log("[WarpManager] Warp clicked, pathing player to door:", warp);

      if (
        !warp ||
        warp.destinationMapId === undefined ||
        warp.destinationMapId === null
      ) {
        if (warp && warp.destinationMap) {
          const errorMsg = `Error: Warp destination ${warp.destinationMap} is not configured in database.`;
          console.error(errorMsg, warp);
          useChatStore
            .getState()
            .addMessage(errorMsg, MessageType.SYSTEM_ERROR);
          this.uiManager.setLoadingText(errorMsg);
        } else {
          console.warn("Invalid warp data or missing destination map ID", warp);
        }
        return;
      }

      const playerPos = this.playerMovementController.getCurrentPosition();
      if (this.canActivateWarpFromPosition(warp, playerPos.x, playerPos.y)) {
        console.log(
          `[WarpManager] Player already near warp, requesting server activation`,
        );
        this.activateWarp(warp, this.directionFromPositionToWarp(warp, playerPos));
        return;
      }

      const walkTarget = this.findWarpActivationTarget(warp, playerPos);
      if (!walkTarget) {
        console.warn(
          `[WarpManager] No walkable activation tile for warp (${warp.x}, ${warp.y}), cannot path`,
        );
        return;
      }

      console.log(
        `[WarpManager] Pathing to tile (${walkTarget.x}, ${walkTarget.y}) near warp (${warp.x}, ${warp.y})`,
      );
      if (!this.playerMovementController.requestMoveTo(
        walkTarget.x,
        walkTarget.y,
        this.playerMovementController.getCurrentMapId(),
        "click",
        warp.id,
      )) {
        return;
      }
      if (walkTarget.x !== warp.x || walkTarget.y !== warp.y) {
        this.playerMovementController.setArrivalCallback((x, y) => {
          if (x !== walkTarget.x || y !== walkTarget.y) {
            return false;
          }
          if (!this.isWorldInputFrozen()) {
            this.activateWarp(
              warp,
              this.directionFromPositionToWarp(warp, { x, y }),
            );
          }
          return true;
        });
      }
    });
  }

  cleanup() {
    this.pendingWarpX = null;
    this.pendingWarpY = null;
    this.warpLookup.clear();
    this.scene.events.off("warpClicked");
    this.scene.events.off("playerSteppedOnTile");
    this.scene.events.off("playerFacedDirection");
  }
}
