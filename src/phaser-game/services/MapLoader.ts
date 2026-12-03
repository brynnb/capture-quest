import {presentOwnedSafariExit} from "./BattleCommandService";
import { readCurrentGameplayState, applyGameplaySnapshot } from "./GameplayRecoveryService";
import type { PhaserMapInfo } from "@/net/generated/protocol";
import { Scene } from "phaser";
import {
  DEFAULT_ZOOM,
  TILE_SIZE,
  UNIFIED_OVERWORLD_MAP_ID,
} from "../constants";
import { CameraController } from "../controllers/CameraController";
import { PlayerMovementController } from "../controllers/PlayerMovementController";
import { MapRenderer, type MapItem } from "../renderers/MapRenderer";
import { OverworldOverviewLayer } from "../renderers/OverworldOverviewLayer";
import { MapDataService } from "./MapDataService";
import {
  OverworldChunkStream,
  type CommittedOverworldTileUpdate,
} from "./OverworldChunkStream";
import {
  OVERWORLD_CHUNK_SIZE_TILES,
  overworldChunksCoveringBounds,
  type CameraWorldView,
  type InclusiveTileBounds,
} from "./OverworldChunkPlanner";
import { warmMapCache } from "./WarmMapCache";
import { TileManager, ActorManager, UiManager } from "../managers";
import useGameStatusStore from "@/stores/GameStatusStore";
import usePlayerCharacterStore from "@/stores/PlayerCharacterStore";
import * as PhaserNet from "./PhaserNetworkService";
import type {
  PhaserTile,
  PhaserActor,
  PhaserWarp,
} from "@/net/generated/world_api";
import { RuntimeAssetReloadRequestedError } from "./RuntimeAssetCompatibility";

export interface MapLoaderState {
  tiles: PhaserTile[];
  items: MapItem[];
  warps: PhaserWarp[];
  actors: PhaserActor[];
  mapInfo: PhaserMapInfo | null;
  isOverworldMode: boolean;
  isMapOverviewMode: boolean;
  viewedMapIds: Set<number>;
}

interface MapLoadOptions {
  viewOnly?: boolean;
}

const OVERWORLD_STREAM_UPDATE_INTERVAL_MS = 100;

function numberOrNull(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

export class MapLoader {
  private scene: Scene;
  private mapDataService: MapDataService;
  private tileManager: TileManager;
  private actorManager: ActorManager;
  private mapRenderer: MapRenderer;
  private cameraController: CameraController;
  private playerMovementController: PlayerMovementController;
  private uiManager: UiManager;

  // Callbacks to update TileViewer state
  private setState: (partial: Partial<MapLoaderState>) => void;
  private getState: () => MapLoaderState;
  private getPlayerActor: () => PhaserActor | null;
  private updateCameraFollow: () => void;
  private removeMapLegend: () => void;
  private createMapLegend: (maps: PhaserMapInfo[]) => void;
  private captureActorReadView: () => (actors: PhaserActor[]) => PhaserActor[];
  private mapLoadGeneration = 0;
  private mapLoadingOwner: symbol | null = null;
  private silentRevealTimer: ReturnType<typeof setTimeout> | null = null;
  private mapRequestAbort: AbortController | null = null;
  private preloadAbort: AbortController | null = null;
  private overworldChunkStream: OverworldChunkStream | null = null;
  private readonly overworldOverviewLayer: OverworldOverviewLayer;
  private lastOverworldStreamUpdateAt = 0;

  constructor(
    scene: Scene,
    mapDataService: MapDataService,
    tileManager: TileManager,
    actorManager: ActorManager,
    mapRenderer: MapRenderer,
    mapContainer: Phaser.GameObjects.Container,
    cameraController: CameraController,
    playerMovementController: PlayerMovementController,
    uiManager: UiManager,
    callbacks: {
      getState: () => MapLoaderState;
      setState: (partial: Partial<MapLoaderState>) => void;
      getPlayerActor: () => PhaserActor | null;
      updateCameraFollow: () => void;
      removeMapLegend: () => void;
      createMapLegend: (maps: PhaserMapInfo[]) => void;
      captureActorReadView: () => (actors: PhaserActor[]) => PhaserActor[];
    },
  ) {
    this.scene = scene;
    this.mapDataService = mapDataService;
    this.tileManager = tileManager;
    this.actorManager = actorManager;
    this.mapRenderer = mapRenderer;
    this.overworldOverviewLayer = new OverworldOverviewLayer(
      scene,
      mapContainer,
      OVERWORLD_CHUNK_SIZE_TILES,
    );
    this.cameraController = cameraController;
    this.playerMovementController = playerMovementController;
    this.uiManager = uiManager;
    this.getState = callbacks.getState;
    this.setState = callbacks.setState;
    this.getPlayerActor = callbacks.getPlayerActor;
    this.updateCameraFollow = callbacks.updateCameraFollow;
    this.removeMapLegend = callbacks.removeMapLegend;
    this.createMapLegend = callbacks.createMapLegend;
    this.captureActorReadView = callbacks.captureActorReadView;
  }

  async loadMapData(mapId: number) {
    const loadGeneration = ++this.mapLoadGeneration;
    const quickTransition = this.consumeQuickWarpTransition();
    this.beginLoading(loadGeneration, () => { void this.loadMapData(mapId); }, quickTransition);
    let readyForWorldInput = false;
    this.cancelBackgroundPreloads();
    this.mapRequestAbort?.abort();
    const mapRequestAbort = new AbortController();
    this.mapRequestAbort = mapRequestAbort;
    this.stopOverworldStreaming();
    this.mapDataService.beginOwnedTileView();
    (this.scene as any).mapLoadInProgress = true; // eslint-disable-line @typescript-eslint/no-explicit-any
    try {
      // Check if network is ready
      if (!this.mapDataService.isReady()) {
        throw new Error("The server connection is not ready.");
      }
      await this.mapDataService.ensureRuntimeTileCatalogCurrent(!quickTransition);
      if (!this.isLoadCurrent(loadGeneration)) return;

      // Show loading text
      this.setLoadingText("Loading your destination...");

      // Always clear existing data
      this.mapRenderer.clearLocalActorPositionOverrides();
      this.mapRenderer.clear();
      const localPlayer = this.getPlayerActor();
      const playerActors = localPlayer ? [localPlayer] : [];

      // Remove any map legend (which is only present in overworld view)
      this.removeMapLegend();

      // Update state
      const viewedMapIds = new Set<number>();
      viewedMapIds.add(mapId);
      this.setState({
        tiles: [],
        items: [],
        warps: [],
        actors: playerActors,
        isOverworldMode: false,
        isMapOverviewMode: false,
        viewedMapIds,
      });

      // Set camera to non-overworld mode - this will save the overworld camera state if needed
      this.cameraController.setViewMode(false);

      // Await the explicit arrival command before read-only metadata/actor queries.
      const sceneForDest = this.scene as any; // eslint-disable-line @typescript-eslint/no-explicit-any
      const warpDX = sceneForDest.warpDestX ?? undefined;
      const warpDY = sceneForDest.warpDestY ?? undefined;
      const characterId = usePlayerCharacterStore.getState().characterProfile?.id;
      const warmInterior = warmMapCache.getInterior(characterId, mapId);
      const cached = this.mapDataService.getSnapshot(mapId);
      const hasWarpDestination = warpDX !== undefined && warpDY !== undefined;
      await this.mapDataService.prepareMapLoad(mapId, mapRequestAbort.signal);
      if (!this.isLoadCurrent(loadGeneration)) return;
      const mapInfo = warmInterior
        ? warmInterior.mapInfo
        : hasWarpDestination || !cached
          ? await this.mapDataService.fetchMapInfo(mapId, mapRequestAbort.signal)
          : cached.mapInfo;
      if (!this.isLoadCurrent(loadGeneration)) return;

      if (!mapInfo) {
        throw new Error(`Map ${mapId} not found`);
      }

      this.setState({ mapInfo });
      void useGameStatusStore.getState().setCurrentMap(mapId);

      this.setLoadingText("Loading terrain...");

      // Reuse preloaded interior tiles when available, otherwise fetch from server
      let tiles = warmInterior
        ? (this.mapDataService.adoptWarmTiles?.(warmInterior.tiles) ?? warmInterior.tiles)
        : await this.mapDataService.fetchTiles(mapId, mapRequestAbort.signal);
      if (!this.isLoadCurrent(loadGeneration)) return;

      this.setLoadingText("Loading terrain...");

      // Fetch tile images
      const tileImagesData = await this.mapDataService.fetchTileImages();
      if (!this.isLoadCurrent(loadGeneration)) return;

      // Load tile images
      await this.tileManager.loadTileImages(tileImagesData);
      if (!this.isLoadCurrent(loadGeneration)) return;

      this.setLoadingText("Preparing the area...");

      let items: any[] = []; // eslint-disable-line @typescript-eslint/no-explicit-any
      try {
        // Fetch items
        const allItems = await this.mapDataService.fetchItems();
        if (!this.isLoadCurrent(loadGeneration)) return;

        // Filter items for this map
        if (Array.isArray(allItems)) {
          items = allItems.filter((item: any) => item.mapId === mapId); // eslint-disable-line @typescript-eslint/no-explicit-any
        }
      } catch (itemError) {
        console.error("Error loading items:", itemError);
      }
      if (!this.isLoadCurrent(loadGeneration)) return;

      this.setLoadingText("Preparing the area...");

      let warps: PhaserWarp[] = [];
      try {
        // Reuse preloaded warps when available, otherwise fetch for this map
        warps = warmInterior
          ? warmInterior.warps
          : await this.mapDataService.fetchWarps(mapId, mapRequestAbort.signal);
      } catch (warpError) {
        // A failed owned read is not an empty warp catalog. Let the existing
        // map-load failure boundary own retry/retirement.
        throw warpError;
      }
      if (!this.isLoadCurrent(loadGeneration)) return;

      this.setLoadingText("Preparing characters...");

      const prepareActors = this.captureActorReadView();
      let actors = [...playerActors];
      try {
        // Fetch actors for this map (includes static and walking)
        const allActors = await this.mapDataService.fetchActors(mapId, mapRequestAbort.signal);
        if (!this.isLoadCurrent(loadGeneration)) return;
        // Initialize with default if null, but preserve existing actors (like player)

        if (allActors.length > 0) {
          this.setLoadingText(
            "Preparing characters...",
          );
          await this.actorManager.preloadActorSprites(allActors);
          if (!this.isLoadCurrent(loadGeneration)) return;
        }

        // Fresh server actors replace startup snapshots with the same identity.
        allActors.forEach((actor) => {
          const index = actors.findIndex((a) => a.id === actor.id);
          if (index < 0) actors.push(actor);
          else actors[index] = actor;
        });
      } catch (actorError) {
        // A missing actor snapshot is not a successfully prepared world.
        // Keep the loading owner and let the same explicit retry recover it.
        throw actorError;
      }
      if (!this.isLoadCurrent(loadGeneration)) return;

      // Apply warp destination coordinates to the player actor before rendering.
      // The scene stores warpDestX/warpDestY directly so we don't depend on
      // timing of the onActors broadcast or warpManager pending state.
      const sceneAny = this.scene as any; // eslint-disable-line @typescript-eslint/no-explicit-any
      if (sceneAny.warpDestX !== null && sceneAny.warpDestX !== undefined &&
          sceneAny.warpDestY !== null && sceneAny.warpDestY !== undefined) {
        const warpX = sceneAny.warpDestX;
        const warpY = sceneAny.warpDestY;
        const renderX = numberOrNull(sceneAny.warpAnimationStartX) ?? warpX;
        const renderY = numberOrNull(sceneAny.warpAnimationStartY) ?? warpY;
        const playerInList = actors.find((a) => a.objectType === "player");
        if (playerInList) {
          console.log(`[MapLoader] Overriding player position with warp destination: (${renderX}, ${renderY}) (was ${playerInList.x}, ${playerInList.y})`);
          playerInList.x = renderX;
          playerInList.y = renderY;
        }
        // Also update the scene's local playerActor reference
        if (sceneAny.playerActor) {
          sceneAny.playerActor.x = renderX;
          sceneAny.playerActor.y = renderY;
        }
        // Clear after applying
        sceneAny.warpDestX = null;
        sceneAny.warpDestY = null;
      }

      tiles=await this.prepareTilePresentation(mapId,tiles,mapRequestAbort.signal);
      if(!this.isLoadCurrent(loadGeneration))return;
      if(!this.mapDataService.isTileReadCurrent(tiles))throw new Error("Tile view changed before map publication");
      actors = prepareActors(actors);

      this.mapDataService.setSnapshot(mapId, {
        mapInfo,
        tiles,
        warps,
        actors: actors.filter((actor) => actor.objectType !== "player"),
      });
      warmMapCache.setInterior(characterId, mapId, { mapInfo, tiles, warps });

      // Update state with all loaded data
      this.setState({ tiles, items, warps, actors });

      // Render the map with all actors
      const mapBounds = this.mapRenderer.renderMap(tiles, items, warps, actors);

      // Update collision map for movement
      this.playerMovementController.buildCollisionMap(tiles);
      this.playerMovementController.setBlockingActors(actors);

      const playerActor = this.getPlayerActor();
      if (playerActor) {
        this.playerMovementController.setPlayer(
          playerActor.id,
          playerActor.x ?? 0,
          playerActor.y ?? 0,
          playerActor.mapId,
          this.mapRenderer,
        );
      }

      // Center camera and start following the player if enabled
      if (useGameStatusStore.getState().isCameraFollowEnabled && playerActor) {
        this.updateCameraFollow();
      } else if (mapBounds.centerX !== undefined && mapBounds.centerY !== undefined) {
        // Fall back to centering on the map if follow is disabled or no player
        this.cameraController.centerOnMap(mapBounds.centerX, mapBounds.centerY);
      }

      // Apply preserved facing direction from warp
      this.applyDestinationDirection();

      // Remove any map legend
      this.removeMapLegend();

      // Update mode text to show we're viewing a specific map
      if (mapInfo && mapInfo.name) {
        this.uiManager.setModeText(`Map View: ${mapInfo.name}`);
      }

      // Fade in from black (matches the fade-out in TileViewerWarpEvents)
      this.scene.cameras.main.fadeIn(quickTransition ? 160 : 200, 0, 0, 0);

      this.setLoadingText("Preparing your character...");
      await (this.scene as any).playPendingWarpExitAnimation?.(quickTransition ? 160 : 200); // eslint-disable-line @typescript-eslint/no-explicit-any
      if (!this.isLoadCurrent(loadGeneration)) return;
      await this.recoverLoadedOwnership(loadGeneration, mapRequestAbort.signal);
      if (!this.isLoadCurrent(loadGeneration)) return;
      if (mapInfo.name) {
        PhaserNet.requestMapScripts(mapInfo.name);
      }
      await this.waitForPresentedFrame(mapRequestAbort.signal, !quickTransition);
      if (!this.isLoadCurrent(loadGeneration)) return;
      readyForWorldInput = true;
      void this.preloadAdjacentMaps(mapId, warps, loadGeneration);
    } catch (error: unknown) {
      if (!this.isLoadCurrent(loadGeneration)) return;
      if (error instanceof RuntimeAssetReloadRequestedError) {
        this.setLoadingText("Updating game assets...");
        return;
      }
      console.error("Error loading map data:", error);
      this.showLoadingFailure("The world could not be loaded. Please try again.");
    } finally {
      if (this.isLoadCurrent(loadGeneration) && readyForWorldInput) {
        this.finishLoading();
      }
    }
  }

  async loadOverworldData(options: MapLoadOptions = {}) {
    const loadGeneration = ++this.mapLoadGeneration;
    const quickTransition = !options.viewOnly && this.consumeQuickWarpTransition();
    this.beginLoading(loadGeneration, () => { void this.loadOverworldData(options); }, quickTransition);
    this.cancelBackgroundPreloads();
    this.mapRequestAbort?.abort();
    const mapRequestAbort = new AbortController();
    this.mapRequestAbort = mapRequestAbort;
    let readyForWorldInput = false;
    this.stopOverworldStreaming();
    this.mapDataService.beginOwnedTileView();
    this.mapDataService.hydrateWarmOverworldChunks?.();
    (this.scene as any).mapLoadInProgress = true; // eslint-disable-line @typescript-eslint/no-explicit-any
    try {
      // Check if network is ready
      if (!this.mapDataService.isReady()) {
        throw new Error("The server connection is not ready.");
      }
      await this.mapDataService.ensureRuntimeTileCatalogCurrent(!quickTransition);
      if (!this.isLoadCurrent(loadGeneration)) return;

      // Show loading text
      this.setLoadingText("Loading the overworld...");

      // Always clear existing data
      this.mapRenderer.clearLocalActorPositionOverrides();
      this.mapRenderer.clear();
      const localPlayer = this.getPlayerActor();
      const playerActors = options.viewOnly ? [] : localPlayer ? [localPlayer] : [];

      // Map ID for the unified overworld
      const mapId = UNIFIED_OVERWORLD_MAP_ID;

      // Update state
      const viewedMapIds = new Set<number>();
      viewedMapIds.add(mapId);
      this.setState({
        tiles: [],
        items: [],
        warps: [],
        actors: playerActors,
        isOverworldMode: true,
        isMapOverviewMode: options.viewOnly === true,
        viewedMapIds,
      });

      // Set camera to overworld mode
      this.cameraController.setViewMode(true);

      this.setLoadingText("Loading your destination...");

      // Overview fetches metadata only. Gameplay loads first await arrival.
      const sceneForDest = this.scene as any; // eslint-disable-line @typescript-eslint/no-explicit-any
      const warpDX = sceneForDest.warpDestX ?? undefined;
      const warpDY = sceneForDest.warpDestY ?? undefined;
      const characterId = usePlayerCharacterStore.getState().characterProfile?.id;
      const warmOverworld = warmMapCache.getOverworldMeta(characterId);
      const cached = this.mapDataService.getSnapshot(mapId);
      const hasWarpDestination = warpDX !== undefined && warpDY !== undefined;
      if (!options.viewOnly) {
        await this.mapDataService.prepareMapLoad(mapId, mapRequestAbort.signal);
        if (!this.isLoadCurrent(loadGeneration)) return;
      }
      const mapInfo = warmOverworld
        ? warmOverworld.mapInfo
        : hasWarpDestination || !cached
          ? await this.mapDataService.fetchMapInfo(mapId, mapRequestAbort.signal)
          : cached.mapInfo;
      if (!this.isLoadCurrent(loadGeneration)) return;
      this.setState({ mapInfo });
      if (!options.viewOnly) {
        void useGameStatusStore.getState().setCurrentMap(mapId);
      }

      // Exact tiles are loaded after camera placement from aligned chunks.
      // Keeping this base render tile-free avoids allocating one texture for
      // the complete overworld before the camera-derived stream is ready.
      const character = usePlayerCharacterStore.getState().characterProfile;
      const centerX = Math.round(numberOrNull(warpDX) ?? numberOrNull(character.x) ?? 0);
      const centerY = Math.round(numberOrNull(warpDY) ?? numberOrNull(character.y) ?? 0);
      const tiles: PhaserTile[] = [];

      // Items are no longer fetched separately - they come as part of NPCs/objects
      const items: any[] = []; // eslint-disable-line @typescript-eslint/no-explicit-any

      this.setLoadingText("Preparing the area...");

      // Load actors and warps for the unified map
      const prepareActors = this.captureActorReadView();
      const allActors = options.viewOnly && cached
        ? cached.actors
        : await this.mapDataService.fetchActors(mapId, mapRequestAbort.signal);
      if (!this.isLoadCurrent(loadGeneration)) return;
      const warps = warmOverworld
        ? warmOverworld.warps
        : await this.mapDataService.fetchWarps(mapId, mapRequestAbort.signal);
      if (!this.isLoadCurrent(loadGeneration)) return;
      warmMapCache.setOverworldMeta(characterId, mapInfo, warps);

      // Preload actor sprites before rendering
      if (allActors.length > 0) {
        this.setLoadingText(
          "Preparing characters...",
        );
        await this.actorManager.preloadActorSprites(allActors);
        if (!this.isLoadCurrent(loadGeneration)) return;
      }

      // Fresh server actors replace startup snapshots with the same identity.
      let actors = [...playerActors];
      allActors.forEach((actor) => {
        const index = actors.findIndex((a) => a.id === actor.id);
        if (index < 0) actors.push(actor);
        else actors[index] = actor;
      });

      // Apply warp destination coordinates to the player actor (same as loadMapData)
      const sceneAnyOW = this.scene as any; // eslint-disable-line @typescript-eslint/no-explicit-any
      if (sceneAnyOW.warpDestX !== null && sceneAnyOW.warpDestX !== undefined &&
          sceneAnyOW.warpDestY !== null && sceneAnyOW.warpDestY !== undefined) {
        const warpX = sceneAnyOW.warpDestX;
        const warpY = sceneAnyOW.warpDestY;
        const renderX = numberOrNull(sceneAnyOW.warpAnimationStartX) ?? warpX;
        const renderY = numberOrNull(sceneAnyOW.warpAnimationStartY) ?? warpY;
        const pl = actors.find((a) => a.objectType === "player");
        if (pl) {
          console.log(`[MapLoader] Overriding player position with warp destination (overworld): (${renderX}, ${renderY}) (was ${pl.x}, ${pl.y})`);
          pl.x = renderX;
          pl.y = renderY;
          pl.mapId = UNIFIED_OVERWORLD_MAP_ID;
        }
        if (sceneAnyOW.playerActor) {
          sceneAnyOW.playerActor.x = renderX;
          sceneAnyOW.playerActor.y = renderY;
          sceneAnyOW.playerActor.mapId = UNIFIED_OVERWORLD_MAP_ID;
        }
        sceneAnyOW.warpDestX = null;
        sceneAnyOW.warpDestY = null;
      }

      actors = prepareActors(actors);

      this.mapDataService.setSnapshot(mapId, {
        mapInfo,
        tiles: [],
        warps,
        actors: actors.filter((actor) => actor.objectType !== "player"),
      });

      // Update state
      this.setState({ tiles, items, warps, actors });

      // Render the map with all actors
      const explicitTileBounds =
        mapInfo.tileMinX !== undefined && mapInfo.tileMinY !== undefined &&
        mapInfo.tileMaxX !== undefined && mapInfo.tileMaxY !== undefined
          ? {
              minX: mapInfo.tileMinX,
              minY: mapInfo.tileMinY,
              maxX: mapInfo.tileMaxX,
              maxY: mapInfo.tileMaxY,
            }
          : undefined;
      const mapBounds = this.mapRenderer.renderMap(
        tiles,
        items,
        warps,
        actors,
        explicitTileBounds,
      );

      // Update collision map for movement
      if (!options.viewOnly) {
        this.playerMovementController.buildCollisionMap(tiles);
        this.playerMovementController.setBlockingActors(actors);
      }

      const playerActor = this.getPlayerActor();
      if (!options.viewOnly && playerActor) {
        this.playerMovementController.setPlayer(
          playerActor.id,
          playerActor.x ?? 0,
          playerActor.y ?? 0,
          playerActor.mapId,
          this.mapRenderer,
        );
      }

      // Check if we're explicitly told to use the saved camera
      const useSavedCamera =
        this.scene.game.registry.get("useOverworldSavedCamera") === true;

      // Get any specific destination map ID
      const destinationMapIdStr =
        this.scene.game.registry.get("destinationMapId");

      // Get the current camera state from registry
      const savedCameraState = this.scene.game.registry.get(
        "overworldCameraState",
      );

      // Restore saved camera position only when explicitly requested by map-view UI.
      // Normal gameplay loads should fall back to player follow/default zoom.
      let restored = false;
      if (options.viewOnly && savedCameraState?.saved) {
        restored = this.cameraController.restoreOverworldCameraState();
      } else if (useSavedCamera) {
        // Explicitly requested restoration (e.g. from "Back to Overworld" button)
        if (savedCameraState && savedCameraState.saved) {
          restored = this.cameraController.restoreOverworldCameraState();
        }
        this.scene.game.registry.remove("useOverworldSavedCamera");
      } else if (savedCameraState && savedCameraState.saved) {
        this.cameraController.clearOverworldCameraState();
      }

      // Check if we have a specific destination map to center on
      if (destinationMapIdStr && !restored) {
        const destMapId = parseInt(destinationMapIdStr.toString(), 10);
        console.log(
          `Centering on destination map ${destMapId} at (${centerX}, ${centerY})`,
        );
        this.cameraController.centerOnMap(
          centerX * TILE_SIZE + TILE_SIZE / 2,
          centerY * TILE_SIZE + TILE_SIZE / 2,
        );
        this.cameraController.setZoom(1.0);
        restored = true;
      }

      // Only center the camera on the entire overworld if we couldn't restore or center on a specific map
      if (
        !restored &&
        mapBounds.centerX !== undefined &&
        mapBounds.centerY !== undefined
      ) {
        this.cameraController.centerOnMap(mapBounds.centerX, mapBounds.centerY);
        // Set default zoom since we're centering
        this.cameraController.setZoom(DEFAULT_ZOOM);
      }

      // Create a legend for the maps
      this.createMapLegend([mapInfo]);

      // Apply preserved facing direction from warp
      if (!options.viewOnly) {
        this.applyDestinationDirection();
      }

      // Update mode text
      this.uiManager.setModeText("Overworld View");

      // Re-apply camera follow if enabled (overrides the zoom/center settings above)
      if (!options.viewOnly && useGameStatusStore.getState().isCameraFollowEnabled && playerActor) {
        console.log(`[MapLoader] Re-applying camera follow after map load`);
        this.updateCameraFollow();
      }

      const tileBounds = this.overworldBoundsFromMapInfo(mapInfo);
      if (!tileBounds) {
        throw new Error("Unified overworld map info did not include tile bounds");
      }
      this.overworldChunkStream = new OverworldChunkStream({
        mapBounds: tileBounds,
        viewOnly: options.viewOnly === true,
        mapDataService: this.mapDataService,
        tileManager: this.tileManager,
        mapRenderer: this.mapRenderer,
        movementController: this.playerMovementController,
        overviewLayer: this.overworldOverviewLayer,
        onTilesChanged: (streamedTiles) => {
          if (
            loadGeneration === this.mapLoadGeneration &&
            this.getState().mapInfo?.id === UNIFIED_OVERWORLD_MAP_ID
          ) {
            this.setState({ tiles: streamedTiles });
          }
        },
      });
      this.setLoadingText("Loading nearby terrain...");
      // Phaser rebuilds the camera transform in preRender. setZoom, centering,
      // restored scroll and following above do not immediately update the
      // matrix used by getWorldPoint. Observe one owned frame while covered,
      // then plan the actual viewport instead of the previous indoor frame.
      await this.waitForPresentedFrame(mapRequestAbort.signal, false);
      if (!this.isLoadCurrent(loadGeneration)) return;
      const initialCamera = this.currentCameraWorldView();
      await this.overworldChunkStream.initialize(initialCamera);
      if (loadGeneration !== this.mapLoadGeneration) return;

      // Fade in from black (matches the fade-out in TileViewerWarpEvents)
      this.scene.cameras.main.fadeIn(quickTransition ? 160 : 200, 0, 0, 0);

      this.setLoadingText("Preparing your character...");
      await (this.scene as any).playPendingWarpExitAnimation?.(quickTransition ? 160 : 200); // eslint-disable-line @typescript-eslint/no-explicit-any
      if (!this.isLoadCurrent(loadGeneration)) return;
      if (!options.viewOnly) {
        await this.recoverLoadedOwnership(loadGeneration, mapRequestAbort.signal);
        if (!this.isLoadCurrent(loadGeneration)) return;
      }
      await this.waitForPresentedFrame(mapRequestAbort.signal, !quickTransition);
      if (!this.isLoadCurrent(loadGeneration)) return;
      readyForWorldInput = true;
    } catch (error: unknown) {
      if (!this.isLoadCurrent(loadGeneration)) return;
      if (error instanceof RuntimeAssetReloadRequestedError) {
        this.setLoadingText("Updating game assets...");
        return;
      }
      // Initialization may already have installed actors and an empty base
      // collision map. Tear down every partial exact/overview layer and leave
      // world input frozen so the player cannot walk through an unverified map.
      this.stopOverworldStreaming();
      if (!options.viewOnly) {
        this.playerMovementController.buildCollisionMap([]);
      }
      this.setState({ tiles: [] });
      console.error("Error loading overworld data:", error);
      this.showLoadingFailure("The world could not be loaded. Please try again.");
    } finally {
      if (this.isLoadCurrent(loadGeneration) && readyForWorldInput) {
        this.finishLoading();
      }
    }
  }

  private consumeQuickWarpTransition(): boolean {
    const registry = this.scene?.game?.registry;
    if (!registry || typeof registry.get !== "function") return false;
    const isQuick = registry.get("quickWarpTransition") === true;
    if (isQuick) {
      registry.remove?.("quickWarpTransition");
    }
    return isQuick;
  }

  private clearSilentRevealTimer(): void {
    if (this.silentRevealTimer !== null) {
      clearTimeout(this.silentRevealTimer);
      this.silentRevealTimer = null;
    }
  }

  private beginLoading(generation: number, retry: () => void, silent = false): void {
    this.clearSilentRevealTimer();
    const owner = Symbol("map loading");
    this.mapLoadingOwner = owner;
    useGameStatusStore.getState().beginMapLoading(owner, () => {
      if (this.mapLoadingOwner === owner && this.isLoadCurrent(generation)) retry();
    }, silent);
    if (silent) {
      this.silentRevealTimer = setTimeout(() => {
        this.silentRevealTimer = null;
        if (this.mapLoadingOwner === owner && this.isLoadCurrent(generation)) {
          useGameStatusStore.getState().revealMapLoading(owner);
        }
      }, 1200);
    }
  }

  private setLoadingText(message: string): void {
    this.uiManager.setLoadingText(message);
    if (this.mapLoadingOwner) {
      useGameStatusStore.getState().updateMapLoading(this.mapLoadingOwner, message);
    }
  }

  private showLoadingFailure(message: string): void {
    this.clearSilentRevealTimer();
    this.uiManager.setLoadingText(message);
    if (this.mapLoadingOwner) {
      useGameStatusStore.getState().updateMapLoading(this.mapLoadingOwner, message, true);
    }
  }

  private finishLoading(): void {
    this.clearSilentRevealTimer();
    this.uiManager.hideLoadingText();
    (this.scene as any).mapLoadInProgress = false; // eslint-disable-line @typescript-eslint/no-explicit-any
    if (this.mapLoadingOwner) useGameStatusStore.getState().finishMapLoading(this.mapLoadingOwner);
  }

  private waitForPresentedFrame(signal: AbortSignal, waitForFade = true): Promise<void> {
    return new Promise((resolve, reject) => {
      const events = this.scene.game.events;
      const cleanup = () => {
        events.off("postrender", presented);
        signal.removeEventListener("abort", aborted);
      };
      const presented = () => {
        // Keep the opaque DOM cover until Phaser has actually drawn the map
        // and the previous warp's black camera fade has finished.
        if (waitForFade && this.scene.cameras.main.fadeEffect.isRunning) return;
        cleanup();
        resolve();
      };
      const aborted = () => {
        cleanup();
        reject(new DOMException("Map view retired", "AbortError"));
      };
      if (signal.aborted) { aborted(); return; }
      signal.addEventListener("abort", aborted, { once: true });
      events.on("postrender", presented);
    });
  }

  private async recoverLoadedOwnership(generation: number, signal: AbortSignal): Promise<void> {
    const snapshot = await readCurrentGameplayState(signal, () => this.playerMovementController.capturePositionView());
    if (!this.isLoadCurrent(generation) || signal.aborted) return;
    // Project pose before resuming battle/plan presentation. A route may have
    // advanced before the local actor or its notification subscriber existed.
    this.playerMovementController.projectOwnedPosition(snapshot.position);
    if (!this.isLoadCurrent(generation) || signal.aborted) return;
    applyGameplaySnapshot(snapshot);
    presentOwnedSafariExit(snapshot,signal);
  }

  updateOverworldStreaming(): void {
    if (
      (this.scene as any).mapLoadInProgress || // eslint-disable-line @typescript-eslint/no-explicit-any
      !this.overworldChunkStream ||
      this.getState().mapInfo?.id !== UNIFIED_OVERWORLD_MAP_ID
    ) {
      return;
    }
    const now = this.scene.time.now;
    if (
      now - this.lastOverworldStreamUpdateAt <
      OVERWORLD_STREAM_UPDATE_INTERVAL_MS
    ) {
      return;
    }
    this.lastOverworldStreamUpdateAt = now;
    this.overworldChunkStream.update(this.currentCameraWorldView());
  }

  ensureOverworldTileAvailable(x: number, y: number): Promise<boolean> {
    return this.overworldChunkStream?.ensureTileAvailable(x, y) ??
      Promise.resolve(false);
  }

  invalidateOverworldTileAt(x: number, y: number): void {
    this.overworldChunkStream?.invalidateAt(x, y);
  }

  private async prepareTilePresentation(mapId:number,tiles:PhaserTile[],signal:AbortSignal):Promise<PhaserTile[]>{
    // Tile/image/actor preparation can be overtaken by a committed update.
    // Re-read under the same owner; never publish a stale initialization array.
    for(let attempt=0;attempt<2;attempt++){
      if(signal.aborted)throw new DOMException("Map retired","AbortError");
      if(this.mapDataService.isTileReadCurrent(tiles))return tiles;
      tiles=await this.mapDataService.fetchTiles(mapId,signal);
      const images=await this.mapDataService.fetchTileImages();
      if(signal.aborted)throw new DOMException("Map retired","AbortError");
      await this.tileManager.loadTileImages(images);
    }
    if(signal.aborted)throw new DOMException("Map retired","AbortError");
    if(!this.mapDataService.isTileReadCurrent(tiles))throw new Error("Tiles changed during image preparation; retry map loading");
    return tiles;
  }

  async reconcileResidentChunks(signal: AbortSignal): Promise<void> {
    const generation = this.mapLoadGeneration;
    if (!this.overworldChunkStream) throw new Error("Resident chunk owner unavailable");
    await this.overworldChunkStream.reconcileResidentView(signal);
    if (signal.aborted || !this.isLoadCurrent(generation)) {
      throw new DOMException("Map recovery retired", "AbortError");
    }
  }

  // CUT changes the current character projection, not the authored world.
  // Invalidate cached chunks/snapshots without installing a persistent edit.
  invalidateOwnedTileProjection(mapId:number,x:number,y:number):void {
    this.mapDataService.recordCommittedTileUpdate();
    if(mapId===UNIFIED_OVERWORLD_MAP_ID){
      warmMapCache.invalidateOverworldTileAt(x,y);
      this.overworldChunkStream?.invalidateAt(x,y);
    } else {
      warmMapCache.invalidateInterior(mapId);
    }
  }

  recordCommittedTileUpdates(mapId:number,updates:readonly CommittedOverworldTileUpdate[]):void {
    this.mapDataService.recordCommittedTileUpdate();
    if(mapId===UNIFIED_OVERWORLD_MAP_ID){
      for(const u of updates) warmMapCache.invalidateOverworldTileAt(u.x,u.y);
      this.applyCommittedOverworldTileUpdates(updates);
    } else {
      warmMapCache.invalidateInterior(mapId);
    }
  }

  captureTilePresentationView(mapId:number):()=>boolean {
    const generation=this.mapLoadGeneration;
    return ()=>{
      const map=this.getState().mapInfo;
      return this.isLoadCurrent(generation) && !!map && (map.id===mapId || mapId===UNIFIED_OVERWORLD_MAP_ID && map.isOverworld===1);
    };
  }

  applyCommittedOverworldTileUpdates(
    updates: readonly CommittedOverworldTileUpdate[],
  ): void {
    this.overworldChunkStream?.applyCommittedTileUpdates(updates);
  }

  invalidateOverworldOverviewCatalog(): void {
    this.overworldChunkStream?.invalidateOverviewCatalog();
  }

  getOverworldChunkStatus() {
    return this.overworldChunkStream?.getStatus() ?? null;
  }

  cleanup(): void {
    this.mapLoadGeneration += 1;
    this.clearSilentRevealTimer();
    this.cancelBackgroundPreloads();
    this.mapRequestAbort?.abort();
    this.mapRequestAbort = null;
    this.stopOverworldStreaming();
    (this.scene as any).mapLoadInProgress = false; // eslint-disable-line @typescript-eslint/no-explicit-any
    if (this.mapLoadingOwner) useGameStatusStore.getState().finishMapLoading(this.mapLoadingOwner);
    this.mapLoadingOwner = null;
  }

  private cancelBackgroundPreloads(): void {
    this.preloadAbort?.abort();
    this.preloadAbort = null;
  }

  /**
   * Quietly preloads connected interior spaces (and the overworld exit chunk
   * if an exit door leads back outside) so stepping through adjacent doors is
   * an instant fade-to-black-and-back transition.
   */
  private async preloadAdjacentMaps(
    currentMapId: number,
    warps: readonly PhaserWarp[],
    generation: number,
  ): Promise<void> {
    if (!warps || warps.length === 0) return;
    const characterId = usePlayerCharacterStore.getState().characterProfile?.id;
    if (!characterId) return;

    this.cancelBackgroundPreloads();
    const abort = new AbortController();
    this.preloadAbort = abort;
    const signal = abort.signal;

    const adjacentInteriorIds: number[] = [];
    const seenInteriors = new Set<number>([currentMapId]);
    const overworldExitPoints: Array<{ x: number; y: number }> = [];

    for (const warp of warps) {
      const destId = warp.destinationMapId;
      if (destId === undefined || destId === null) continue;
      if (this.mapDataService.isOverworld?.(destId)) {
        if (
          typeof warp.destinationX === "number" &&
          typeof warp.destinationY === "number"
        ) {
          overworldExitPoints.push({
            x: warp.destinationX,
            y: warp.destinationY,
          });
        }
      } else if (!seenInteriors.has(destId) && adjacentInteriorIds.length < 6) {
        seenInteriors.add(destId);
        adjacentInteriorIds.push(destId);
      }
    }

    const stillActive = () =>
      !signal.aborted &&
      this.isLoadCurrent(generation) &&
      usePlayerCharacterStore.getState().characterProfile?.id === characterId;

    // 1. Ensure overworld metadata + exit chunk(s) are warm if this interior exits outside
    if (overworldExitPoints.length > 0 && stillActive()) {
      try {
        let meta = warmMapCache.getOverworldMeta(characterId);
        if (!meta) {
          const [owInfo, owWarps] = await Promise.all([
            this.mapDataService.fetchMapInfo(UNIFIED_OVERWORLD_MAP_ID, signal),
            this.mapDataService.fetchWarps(UNIFIED_OVERWORLD_MAP_ID, signal),
          ]);
          if (!stillActive()) return;
          warmMapCache.setOverworldMeta(characterId, owInfo, owWarps);
          meta = { mapInfo: owInfo, warps: owWarps };
        }
        const owBounds = this.overworldBoundsFromMapInfo(meta.mapInfo);
        if (owBounds && typeof this.mapDataService.fetchTilesInBounds === "function") {
          for (const pt of overworldExitPoints.slice(0, 2)) {
            if (!stillActive()) return;
            const chunks = overworldChunksCoveringBounds(
              { minX: pt.x, minY: pt.y, maxX: pt.x, maxY: pt.y },
              owBounds,
            );
            for (const chunk of chunks) {
              if (!stillActive()) return;
              if (warmMapCache.getOverworldChunk(characterId, chunk.key)) continue;
              const renderBounds = {
                minX: Math.max(owBounds.minX, chunk.bounds.minX - 1),
                minY: Math.max(owBounds.minY, chunk.bounds.minY - 1),
                maxX: Math.min(owBounds.maxX, chunk.bounds.maxX + 1),
                maxY: Math.min(owBounds.maxY, chunk.bounds.maxY + 1),
              };
              const renderTiles = await this.mapDataService.fetchTilesInBounds(
                UNIFIED_OVERWORLD_MAP_ID,
                renderBounds,
                signal,
              );
              if (!stillActive()) return;
              const exactTiles = renderTiles.filter(
                (t) =>
                  t.x >= chunk.bounds.minX &&
                  t.x <= chunk.bounds.maxX &&
                  t.y >= chunk.bounds.minY &&
                  t.y <= chunk.bounds.maxY,
              );
              warmMapCache.setOverworldChunk(characterId, chunk.key, {
                bounds: chunk.bounds,
                tiles: exactTiles,
                renderBounds,
                renderTiles,
              });
              const tileImages = await this.mapDataService.fetchTileImages();
              if (!stillActive()) return;
              await this.tileManager.loadTileImages(tileImages);
            }
          }
        }
      } catch {
        // Background preload failures are non-fatal; live load will fetch on demand.
      }
    }

    // 2. Preload adjacent interior rooms (tiles, metadata, warps, tile textures, actor sprites)
    for (const destMapId of adjacentInteriorIds) {
      if (!stillActive()) return;
      if (warmMapCache.getInterior(characterId, destMapId)) continue;
      try {
        const [adjInfo, adjTiles, adjWarps, adjActors] = await Promise.all([
          this.mapDataService.fetchMapInfo(destMapId, signal),
          this.mapDataService.fetchTiles(destMapId, signal),
          this.mapDataService.fetchWarps(destMapId, signal),
          this.mapDataService.fetchActors(destMapId, signal).catch(() => []),
        ]);
        if (!stillActive()) return;
        warmMapCache.setInterior(characterId, destMapId, {
          mapInfo: adjInfo,
          tiles: adjTiles,
          warps: adjWarps,
        });
        const tileImages = await this.mapDataService.fetchTileImages();
        if (!stillActive()) return;
        await this.tileManager.loadTileImages(tileImages);
        if (!stillActive()) return;
        if (adjActors.length > 0) {
          await this.actorManager.preloadActorSprites(adjActors);
        }
      } catch {
        // Ignore background preload errors for individual adjacent rooms.
      }
    }
  }

  private isLoadCurrent(loadGeneration: number): boolean {
    return loadGeneration === this.mapLoadGeneration;
  }

  private stopOverworldStreaming(): void {
    this.overworldChunkStream?.stop();
    this.overworldChunkStream = null;
    this.overworldOverviewLayer.clear();
    this.lastOverworldStreamUpdateAt = 0;
  }

  private currentCameraWorldView(): CameraWorldView {
    const camera = this.scene.cameras.main;
    const topLeft = camera.getWorldPoint(0, 0);
    const bottomRight = camera.getWorldPoint(camera.width, camera.height);
    return {
      x: topLeft.x,
      y: topLeft.y,
      width: Math.max(1, bottomRight.x - topLeft.x),
      height: Math.max(1, bottomRight.y - topLeft.y),
    };
  }

  private overworldBoundsFromMapInfo(
    mapInfo: PhaserMapInfo,
  ): InclusiveTileBounds | null {
    if (
      mapInfo.tileMinX === undefined ||
      mapInfo.tileMinY === undefined ||
      mapInfo.tileMaxX === undefined ||
      mapInfo.tileMaxY === undefined
    ) {
      return null;
    }
    return {
      minX: mapInfo.tileMinX,
      minY: mapInfo.tileMinY,
      maxX: mapInfo.tileMaxX,
      maxY: mapInfo.tileMaxY,
    };
  }

  /**
   * Apply the preserved facing direction from a warp transition.
   * Reads destinationDirection from the registry and updates the player actor's
   * sprite direction so they face the same way they were facing when entering.
   */
  private applyDestinationDirection() {
    const direction = this.scene.game.registry.get("destinationDirection");
    if (!direction) return;

    this.scene.game.registry.remove("destinationDirection");

    const playerActor = this.getPlayerActor();
    if (!playerActor) return;

    // Update the actor data
    playerActor.actionDirection = direction;

    // Update the actor movement controller's sprite direction
    const movementController = this.mapRenderer.getMovementController();
    if (movementController) {
      movementController.handleDirectionUpdate(playerActor.id, direction);
    }

    // Also sync the player movement controller's internal direction
    this.playerMovementController.syncDirection(direction);

    console.log(
      `[MapLoader] Applied preserved facing direction: ${direction}`,
    );
  }
}
