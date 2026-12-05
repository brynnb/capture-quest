import {openPrizeWindow} from "../services/GameCornerCommandService";
import {readCurrentGameplayState} from "@/phaser-game/services/GameplayRecoveryService";
import { ActorReadView } from "../services/ActorReadView";
import { bindInventoryScene } from "@/phaser-game/services/InventoryCommandService";
import { bindBattleScene } from "@/phaser-game/services/BattleCommandService";
import type { PhaserMapInfo } from "@/net/generated/protocol";
import { Scene } from "phaser";
import {
  DEFAULT_ZOOM,
  FOLLOW_ZOOM,
  OVERWORLD_MODE,
  TILE_SIZE,
} from "../constants";
import { CameraController } from "../controllers/CameraController";
import { PlayerMovementController } from "../controllers/PlayerMovementController";
import { MapRenderer, type MapItem } from "../renderers/MapRenderer";
import { MapDataService } from "../services/MapDataService";
import { MapLoader } from "../services/MapLoader";
import { TileManager, ActorManager, UiManager, WarpManager } from "../managers";
import * as PhaserNet from "../services/PhaserNetworkService";

import {
  PhaserTile,
  PhaserActor,
  PhaserWarp,
} from "@/net/generated/world_api";
import * as OpCodes from "@/net/generated/opcodes";

import useGameStatusStore from "@/stores/GameStatusStore";
import usePlayerCharacterStore from "@/stores/PlayerCharacterStore";
import usePokeBattleStore from "@/stores/PokeBattleStore";
import useAudioActivityStore from "@/stores/AudioActivityStore";
import useTileEditorStore from "@/stores/TileEditorStore";
import { autoplayController } from "@/autoplay/AutoplayController";
import {
  getWorldInputFreezeReason,
} from "../utils/worldInputGuard";
import type { WorldInputFreezeReason } from "../utils/worldInputGuard";
import { CutsceneSpriteController } from "./tile-viewer/CutsceneSpriteController";
import { ProceduralOverworldPreview } from "./tile-viewer/ProceduralOverworldPreview";
import { TileViewerDebugOverlay } from "./tile-viewer/TileViewerDebugOverlay";
import { TileViewerEventBridge } from "./tile-viewer/TileViewerEventBridge";
import { TileViewerInteractionController } from "./tile-viewer/TileViewerInteractionController";
import { TileViewerOverlays } from "./tile-viewer/TileViewerOverlays";
import { TileViewerWarpEvents } from "./tile-viewer/TileViewerWarpEvents";
import { TrainerEncounterPresenter } from "./tile-viewer/TrainerEncounterPresenter";
import { captureTileStamp } from "./tile-viewer/tileEditorStamp";
import {
  clearCaptureQuestTileViewerDiagnostics,
  emitCaptureQuestTestEvent,
  warpToMap,
  setCaptureQuestTileViewerDiagnostics,
  type CaptureQuestTestActor,
} from "@/testing/capturequestTestBridge";
import type { EngineProbeCommand } from "@/testing/engineProbe";

export interface TileUpdateEvent {
  tileId: number;
  newTileImageId: number;
}

export interface ActorUpdateEvent {
  actor: PhaserActor;
}

type TileEditorUndoTileEntry = { x: number; y: number; tileImageId: number };
type TileEditorOptimisticKind = "place" | "erase" | "undo";
type TileEditorOptimisticEntry = {
  kind: TileEditorOptimisticKind;
  oldTiles: TileEditorUndoTileEntry[];
  newTiles: TileEditorUndoTileEntry[];
  mapId: number;
};

function tileEditorOptimisticKindForOpcode(opcode: unknown): TileEditorOptimisticKind | null {
  switch (opcode) {
    case OpCodes.TileEditorPlaceResponse:
      return "place";
    case OpCodes.TileEditorEraseResponse:
      return "erase";
    case OpCodes.TileEditorUndoResponse:
      return "undo";
    default:
      return null;
  }
}

function numberOrNull(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

export class TileViewer extends Scene {
  private inventorySceneUnsubscribe: (() => void) | null = null;
  private battleSceneUnsubscribe: (() => void) | null = null;

  // Services and managers
  private mapDataService: MapDataService;
  private tileManager!: TileManager;
  private actorManager!: ActorManager;
  private mapRenderer!: MapRenderer;
  private cameraController!: CameraController;
  private playerMovementController!: PlayerMovementController;
  private uiManager!: UiManager;
  private warpManager!: WarpManager;
  private mapLoader!: MapLoader;
  private overlays!: TileViewerOverlays;
  private interactionController!: TileViewerInteractionController;
  private proceduralOverworldPreview!: ProceduralOverworldPreview;
  private trainerEncounterPresenter!: TrainerEncounterPresenter;
  private cutsceneController!: CutsceneSpriteController;
  private warpEvents!: TileViewerWarpEvents;
  private eventBridge!: TileViewerEventBridge;
  private debugOverlay!: TileViewerDebugOverlay;

  // Data
  private tiles: PhaserTile[] = [];
  private mapInfo: PhaserMapInfo | null = null;
  private items: MapItem[] = [];
  private actors: PhaserActor[] = [];
  private actorDespawnMarkers = new Map<number, object>();
  private actorCache: Map<number, PhaserActor> = new Map();
  private playerActor: PhaserActor | null = null; // Store player separately so it's never lost
  private warps: PhaserWarp[] = [];
  private tileLookup: Map<string, PhaserTile> = new Map();
  private serverPlayerMovementUnsubscribe: (() => void) | null = null;
  private actorUpdateUnsubscribe: (() => void) | null = null;
  private actorDespawnUnsubscribe: (() => void) | null = null;
  private gameStatusUnsubscribe: (() => void) | null = null;
  private battleInputFreezeUnsubscribe: (() => void) | null = null;
  private readonly cutUseHandler=(event:Event)=>{const detail=(event as CustomEvent<{targetX?:number;targetY?:number}>).detail;const movement=this.playerMovementController;const point=movement.getCurrentPosition();const direction=movement.getCurrentDirection();const dx=direction==="LEFT"?-1:direction==="RIGHT"?1:0;const dy=direction==="UP"?-1:direction==="DOWN"?1:0;void movement.cut(detail?.targetX??point.x+dx,detail?.targetY??point.y+dy,direction);};
  private readonly warpHomeUseHandler=()=>{void this.playerMovementController.warpHome();};
  private readonly fieldTravelUseHandler=(event:Event)=>{const detail=(event as CustomEvent<{moveName:string;destination?:{mapId:number;x:number;y:number}}>).detail;const move=detail?.moveName;if(move==="DIG" || move==="TELEPORT" || move==="FLY")void this.playerMovementController.travelByMove(move,detail.destination);};
  private readonly stateFieldUseHandler=(event:Event)=>{const move=(event as CustomEvent<{moveName:string}>).detail?.moveName;if(move==="STRENGTH" || move==="FLASH")void this.playerMovementController.activateFieldState(move);};
  private readonly fishingUseHandler=(event:Event)=>{void this.playerMovementController.fish((event as CustomEvent<{instanceId:number}>).detail.instanceId);};
  private readonly bicycleUseHandler = (event: Event) => {
    const instanceId = (event as CustomEvent<{ instanceId: number }>).detail?.instanceId;
    if (Number.isSafeInteger(instanceId) && instanceId > 0) {
      void this.playerMovementController.changeBicyclePreference(instanceId);
    }
  };
  private readonly escapeRopeUseHandler = (event: Event) => {
    const instanceId = (event as CustomEvent<{ instanceId: number }>).detail?.instanceId;
    if (Number.isSafeInteger(instanceId) && instanceId > 0) void this.playerMovementController.useEscapeRope(instanceId);
  };
  private bicycleStateUnsubscribe: (() => void) | null = null;
  private trainerEncounterUnsubscribe: (() => void) | null = null;
  private cutsceneInputLocked: boolean = false;

  // View mode tracking
  private isOverworldMode: boolean = OVERWORLD_MODE;
  private isMapOverviewMode: boolean = false;
  private interiorMapBeforeOverview: number | null = null;
  private mapOverviewTransitionInProgress = false;
  private viewedMapIds: Set<number> = new Set();
  public mapLoadInProgress: boolean = false;
  public warpDestX: number | null = null;
  public warpDestY: number | null = null;
  public warpAnimationStartX: number | null = null;
  public warpAnimationStartY: number | null = null;
  public warpAnimationDestX: number | null = null;
  public warpAnimationDestY: number | null = null;
  public warpAnimationDirection: string | null = null;
  private warpExitInputLocked: boolean = false;

  // Phaser elements
  private mapContainer!: Phaser.GameObjects.Container;

  // Loading text for preload phase
  private preloadText!: Phaser.GameObjects.Text;

  constructor() {
    super("TileViewer");
    this.mapDataService = new MapDataService();

  }

  private toTestActor(actor: PhaserActor): CaptureQuestTestActor {
    return {
      id: actor.id,
      internalId: actor.internalId ?? null,
      name: actor.name ?? null,
      text: actor.text ?? null,
      type: actor.objectType,
      mapId: actor.mapId ?? null,
      x: actor.x ?? null,
      y: actor.y ?? null,
      direction: actor.actionDirection ?? null,
    };
  }

  private updateLocalPlayerBicycleSprite(isBicycleActive: boolean): void {
    if (!this.playerActor || !this.mapRenderer) return;
    if (this.playerMovementController?.getIsSurfing()) return;

    const spriteName = isBicycleActive
      ? "SPRITE_RED_BIKE"
      : this.defaultPlayerSpriteName();
    const nextActor = this.mapRenderer.updateActorSpriteName(
      this.playerActor.id,
      spriteName,
      this.playerActor.actionDirection ?? undefined,
    );
    if (!nextActor) return;

    this.playerActor = nextActor;
    const actorIndex = this.actors.findIndex(
      (actor) => actor.id === nextActor.id,
    );
    if (actorIndex !== -1) {
      this.actors[actorIndex] = nextActor;
    }
  }

  private defaultPlayerSpriteName(): string {
    const gender = Number(
      usePlayerCharacterStore.getState().characterProfile?.gender ?? 0,
    );
    if (gender === 1) return "SPRITE_BEAUTY";
    if (gender === 2) return "SPRITE_BLUENB";
    return "SPRITE_BLUE";
  }

  private installTestDiagnostics(): void {
    setCaptureQuestTileViewerDiagnostics({
      getState: () => {
        const position = this.playerMovementController?.getCurrentPosition();
        const playerMapId = this.playerMovementController?.getCurrentMapId();
        const playerDirection =
          this.playerMovementController?.getCurrentDirection() ??
          this.playerActor?.actionDirection ??
          null;
        const playerSpriteName = this.playerActor?.id
          ? this.mapRenderer?.getActorSpriteName(this.playerActor.id)
          : this.playerActor?.spriteName;
        const playerSprite = this.playerActor?.id
          ? this.mapRenderer?.getActorSprite(this.playerActor.id)
          : undefined;
        const spriteFrameName = playerSprite?.frame?.name;
        const spriteFrame =
          typeof spriteFrameName === "number"
            ? spriteFrameName
            : typeof spriteFrameName === "string" && spriteFrameName !== ""
              ? Number.parseInt(spriteFrameName, 10)
              : null;
        const mapId =
          this.mapInfo?.id ??
          this.game.registry.get("currentMapId") ??
          playerMapId ??
          null;

        return {
          map: {
            id: mapId,
            name: this.mapInfo?.name ?? null,
            isLoading: this.mapLoadInProgress,
          },
          player: {
            id: this.playerActor?.id ?? null,
            internalId: this.playerActor?.internalId ?? null,
            name: this.playerActor?.name ?? null,
            x: position?.x ?? this.playerActor?.x ?? null,
            y: position?.y ?? this.playerActor?.y ?? null,
            direction: playerDirection,
            spriteFrame:
              spriteFrame !== null && Number.isFinite(spriteFrame)
                ? spriteFrame
                : null,
            spriteFlipX: playerSprite?.flipX ?? null,
            isSurfing: this.playerMovementController?.getIsSurfing() ?? false,
            isCycling: playerSpriteName?.includes("BIKE") ?? false,
            isMoving: this.playerMovementController?.getIsMoving() ?? false,
          },
          visibleActors: this.actors.map((actor) => this.toTestActor(actor)),
          warps: this.warps.map((warp) => ({
            id: warp.id,
            x: warp.x,
            y: warp.y,
            sourceMapId: warp.sourceMapId,
            destinationMapId: warp.destinationMapId ?? null,
            destinationMap: warp.destinationMap ?? null,
            destinationX: warp.destinationX ?? null,
            destinationY: warp.destinationY ?? null,
            warpType: warp.warpType,
            warpDirection: warp.warpDirection ?? null,
          })),
          worldInput: {
            frozen: this.isWorldInputFrozen(),
            reason: this.getWorldInputFreezeReason(),
          },
          ui: {
            cameraZoom: this.cameraController?.getZoom() ?? null,
            cameraScrollX: this.cameras.main?.scrollX ?? null,
            cameraScrollY: this.cameras.main?.scrollY ?? null,
            instantWarpTargetVisible:
              this.uiManager?.isInstantWarpTargetVisible() ?? false,
          },
        };
      },
      getEngineProbeSource: () => ({
        tiles: this.tiles,
        actors: this.actors,
        warps: this.warps,
      }),
      sendCommand: async (command: EngineProbeCommand) => {
        if ("press" in command) {
          if (command.press === "SPACE") {
            for (const eventType of ["keydown", "keyup"]) {
              const eventInit = {
                key: " ",
                code: "Space",
                bubbles: true,
              };
              window.dispatchEvent(new KeyboardEvent(eventType, eventInit));
              document.dispatchEvent(new KeyboardEvent(eventType, eventInit));
            }
            return { ok: true };
          }
          const moved = this.playerMovementController.handleKeyboardMove(
            command.press,
          );
          return {
            ok: moved,
            error: moved ? undefined : "Movement was blocked",
          };
        }

        if ("clickTile" in command) {
          this.playerMovementController.handleTileClick(
            command.clickTile.x * TILE_SIZE + TILE_SIZE / 2,
            command.clickTile.y * TILE_SIZE + TILE_SIZE / 2,
          );
          return { ok: true };
        }

        if ("face" in command) {
          this.playerMovementController.syncDirection(command.face);
          return { ok: true };
        }

        if ("useFieldMove" in command) {
          const direction =
            this.playerMovementController.getCurrentDirection().toUpperCase();
          const position = this.playerMovementController.getCurrentPosition();
          const dx = direction === "LEFT" ? -1 : direction === "RIGHT" ? 1 : 0;
          const dy = direction === "UP" ? -1 : direction === "DOWN" ? 1 : 0;
          if(command.useFieldMove.moveName.toUpperCase()==="CUT")void this.playerMovementController.cut(command.useFieldMove.targetX??position.x+dx,command.useFieldMove.targetY??position.y+dy,direction);
          else if(["DIG","TELEPORT"].includes(command.useFieldMove.moveName.toUpperCase()))void this.playerMovementController.travelByMove(command.useFieldMove.moveName.toUpperCase() as "DIG"|"TELEPORT");
          else if(["STRENGTH","FLASH"].includes(command.useFieldMove.moveName.toUpperCase()))void this.playerMovementController.activateFieldState(command.useFieldMove.moveName.toUpperCase() as "STRENGTH"|"FLASH");
          else return {ok:false,error:"Use the owned FLY destination selector."};
          return { ok: true };
        }

        if ("warpTo" in command) {
          await warpToMap(command.warpTo.mapId, command.warpTo.x, command.warpTo.y, command.warpTo.direction);
          return { ok: true };
        }

        return undefined;
      },
      overlayTextToViewport: text => {
        const item=this.children.list.find(child=>child instanceof Phaser.GameObjects.Text && child.text===text && child.visible && child.active && child.scrollFactorX===0 && child.scrollFactorY===0 && child.depth>=9999) as Phaser.GameObjects.Text|undefined;
        if(!item)return null;
        const camera=this.cameras.getCamera("UICamera");if(!camera)return null;const origin=camera.getWorldPoint(0,0);const nextX=camera.getWorldPoint(1,0);const nextY=camera.getWorldPoint(0,1);
        const point={x:(item.x-origin.x+camera.scrollX)/(nextX.x-origin.x),y:(item.y-origin.y+camera.scrollY)/(nextY.y-origin.y)};
        const canvas=this.game.canvas;const rect=canvas.getBoundingClientRect();
        return{x:rect.left+point.x*rect.width/canvas.width,y:rect.top+point.y*rect.height/canvas.height};
      },
      tileToViewport: (tileX, tileY) => {
        const camera = this.cameras.main;
        const canvas = this.game.canvas;
        if (!camera || !canvas) return null;

        const worldX = tileX * TILE_SIZE + TILE_SIZE / 2;
        const worldY = tileY * TILE_SIZE + TILE_SIZE / 2;
        const worldAtOrigin = camera.getWorldPoint(0, 0);
        const worldAtScreenX = camera.getWorldPoint(1, 0);
        const worldAtScreenY = camera.getWorldPoint(0, 1);
        const worldPerScreenX = worldAtScreenX.x - worldAtOrigin.x;
        const worldPerScreenY = worldAtScreenY.y - worldAtOrigin.y;
        if (worldPerScreenX === 0 || worldPerScreenY === 0) return null;

        const screenX = (worldX - worldAtOrigin.x) / worldPerScreenX;
        const screenY = (worldY - worldAtOrigin.y) / worldPerScreenY;
        const rect = canvas.getBoundingClientRect();
        const gameWidth = canvas.width || this.scale.gameSize.width || rect.width;
        const gameHeight =
          canvas.height || this.scale.gameSize.height || rect.height;

        return {
          x: rect.left + screenX * (rect.width / gameWidth),
          y: rect.top + screenY * (rect.height / gameHeight),
        };
      },
      centerTileInView: (tileX, tileY) => {
        this.cameraController.centerOnMap(
          tileX * TILE_SIZE + TILE_SIZE / 2,
          tileY * TILE_SIZE + TILE_SIZE / 2,
        );
      },
    });
  }

  preload() {
    // Create a simple loading text for the preload phase with a fallback font
    this.preloadText = this.add.text(10, 50, "Loading...", {
      fontFamily: "monospace, Arial",
      fontSize: "18px",
      color: "#ffffff",
      backgroundColor: "#000000",
      padding: { x: 5, y: 5 },
    });
    this.preloadText.setScrollFactor(0);
    this.preloadText.setDepth(1000);

    // Initialize managers
    this.tileManager = new TileManager(this);
    this.actorManager = new ActorManager(this);

    // index.css is imported by the application entry point, so Vite publishes
    // the font face as part of the hashed production stylesheet. Loading a
    // source-tree CSS URL here breaks in production, where /src does not exist.
    if (document.fonts) {
      void document.fonts.load("12px 'Pokemon GB'").then(
        () => this.uiManager?.refreshTextElements(),
        (error: unknown) => {
          console.warn("Pokemon font failed to load, using fallback fonts", error);
        },
      );
    }

    // Add error handler for the item-marker (poke_ball) image
    this.load.on("loaderror", (fileObj: Phaser.Loader.File) => {
      if (fileObj.key === "item-marker") {
        console.warn("Failed to load poke_ball.png, using fallback");
      }
    });

    // Preload common tiles and core cutscene NPC sprites (Oak, Blue, Elite Four, etc.)
    this.tileManager.preloadCommonTiles();
    this.actorManager.queueCutsceneSpritePreloads();
  }

  create(data?: Record<string, unknown>) {
    console.log("Creating TileViewer scene", data);

    // Ensure we're starting with a clean state
    this.tiles = [];
    this.items = [];
    this.warps = [];
    this.actors = [];
    this.mapInfo = null;
    this.tileLookup.clear();

    // Restart emits shutdown, while game destruction emits destroy directly.
    // Both must retire window/store subscriptions before another game is created.
    this.events.once("shutdown", this.cleanupResources, this);
    this.events.once("destroy", this.cleanupResources, this);
    this.events.on("prerender", this.snapCameraToScreenPixels, this);

    // Create map container - ensure any existing one is destroyed first
    const existingContainer = this.children.getByName("mapContainer");
    if (existingContainer) {
      console.log("Found existing map container, destroying it");
      existingContainer.destroy();
    }

    // Create a fresh map container
    this.mapContainer = this.add.container(0, 0);
    this.mapContainer.name = "mapContainer"; // Add a name for easier debugging

    // Initialize managers and controllers
    this.mapRenderer = new MapRenderer(
      this,
      this.mapContainer,
      this.actorManager,
    );
    this.mapRenderer.localPlayerInternalId =
      usePlayerCharacterStore.getState().characterProfile?.id ?? null;
    this.cameraController = new CameraController(this);
    this.playerMovementController = new PlayerMovementController(this);
    this.playerMovementController.setInputFrozenChecker(() =>
      this.isWorldInputFrozen(),
    );
    this.overlays = new TileViewerOverlays(this,elements=>this.cameraController.configureUIElements(elements));
    this.proceduralOverworldPreview = new ProceduralOverworldPreview({
      scene: this,
      mapRenderer: () => this.mapRenderer,
      tiles: () => this.tiles,
      mapInfo: () => this.mapInfo,
      isOverworldMode: () => this.isOverworldMode,
      tileLookup: () => this.tileLookup,
    });
    this.proceduralOverworldPreview.register();
    this.trainerEncounterPresenter = new TrainerEncounterPresenter({
      scene: this,
      mapRenderer: () => this.mapRenderer,
      setInputLocked: (locked) => this.setCutsceneInputLocked(locked),
    });

    // Ensure camera follow is enabled by default when entering the world
    useGameStatusStore.getState().setCameraFollowEnabled(true);

    // Subscribe to real-time actor updates from WebTransport
    this.serverPlayerMovementUnsubscribe = PhaserNet.onServerPlayerMovement((position) => {
      const player = this.playerActor;
      if (!player || player.id !== position.actorId || this.playerMovementController.getCurrentMapId() !== position.mapId) return;
      this.handleActorUpdate({ actor: { ...player, x: position.x, y: position.y, mapId: position.mapId, actionDirection: position.direction, moveSpeed: position.moveSpeed, spriteName: position.spriteName } }, position.pathFinished);
    });
    this.actorUpdateUnsubscribe = PhaserNet.onActorUpdate((actor) => {
      this.handleActorUpdate({ actor });
      // If this was our player, we might need to update follow
      if (actor.objectType === "player" && actor.id === this.playerActor?.id) {
        this.updateCameraFollow();
      }
    });

    // Subscribe to actor despawn events
    this.actorDespawnUnsubscribe = PhaserNet.onActorDespawn(
      (data: { id: number }) => {
        this.handleActorDespawn(data.id);
      },
    );

    // Subscribe to trainer encounter notifications (Phase 4.6)
    this.trainerEncounterUnsubscribe = PhaserNet.onTrainerEncounter((data) => {
      void this.trainerEncounterPresenter.handleEncounter(data);
    });

    // Connect movement controller callbacks
    const movementController = this.mapRenderer.getMovementController();
    movementController.setOnStepComplete((actorId, x, y, direction, kind) => {
      this.playerMovementController.onStepComplete(actorId, x, y, direction, kind);
    });

    // Subscribe to game status changes (for camera follow toggle)
    this.gameStatusUnsubscribe = useGameStatusStore.subscribe(
      (state) => state.isCameraFollowEnabled,
      (enabled) => {
        void this.handleCameraFollowChange(enabled);
      },
    );

    let wasInBattle = usePokeBattleStore.getState().isInBattle;
    this.battleInputFreezeUnsubscribe = usePokeBattleStore.subscribe((state) => {
      if (state.isInBattle && !wasInBattle) {
        this.cancelWorldInput();
      }
      wasInBattle = state.isInBattle;
    });
    window.addEventListener("cq:fishingUse",this.fishingUseHandler);
    window.addEventListener("cq:stateFieldUse",this.stateFieldUseHandler);
    window.addEventListener("cq:warpHomeUse",this.warpHomeUseHandler);
    window.addEventListener("cq:fieldTravelUse",this.fieldTravelUseHandler);
    window.addEventListener("cq:cutUse",this.cutUseHandler);
    window.addEventListener("cq:bicycleUse", this.bicycleUseHandler);
    window.addEventListener("cq:escapeRopeUse", this.escapeRopeUseHandler);
    this.bicycleStateUnsubscribe = useAudioActivityStore.subscribe((state) => {
      this.updateLocalPlayerBicycleSprite(state.isBicycleActive);
    });

    this.warpEvents = new TileViewerWarpEvents({
      scene: this,
      mapDataService: this.mapDataService,
      mapRenderer: () => this.mapRenderer,
      playerMovementController: () => this.playerMovementController,
      getPlayerActor: () => this.playerActor,
      setPlayerActor: (actor) => {
        this.playerActor = actor;
      },
      resetScene: (resetCamera) => this.resetScene(resetCamera),
    });
    this.warpEvents.register();
    this.inventorySceneUnsubscribe = bindInventoryScene();
    this.battleSceneUnsubscribe = bindBattleScene(position => this.warpEvents.reconcileOwnedPosition(position), () => this.playerMovementController.capturePositionView());

    this.eventBridge = new TileViewerEventBridge({
      scene: this,
      overlays: this.overlays,
      mapRenderer: () => this.mapRenderer,
      actors: () => this.actors,
      resetScene: (resetCamera) => this.resetScene(resetCamera),
    });
    this.eventBridge.register();

    // Subscribe to pushed actor lists (e.g. player spawn)
    this.playerMovementController.setActorReconciler(signal => this.reconcileActors(signal));
    this.playerMovementController.setTileReconciler((mapId,x,y,scope,signal)=>this.reconcileCutTile(mapId,x,y,scope,signal));

    // Check if we have data passed from resetScene
    let destinationMapId = null;
    let useOverworldSavedCamera = null;

    if (data) {
      destinationMapId = data.destinationMapId;
      useOverworldSavedCamera = data.useOverworldSavedCamera;

      // If we have destination coordinates, store them to apply when player actor arrives
      if (data.destinationX !== undefined && data.destinationY !== undefined) {
        const pendingX =
          data.destinationX !== null ? Number(data.destinationX) : null;
        const pendingY =
          data.destinationY !== null ? Number(data.destinationY) : null;
        this.warpManager.setPendingWarpPosition(pendingX, pendingY);
        // Also store on scene directly so MapLoader can use them independently
        this.warpDestX = pendingX;
        this.warpDestY = pendingY;
        this.warpAnimationStartX = numberOrNull(data.warpAnimationStartX);
        this.warpAnimationStartY = numberOrNull(data.warpAnimationStartY);
        this.warpAnimationDestX = numberOrNull(data.warpAnimationDestX);
        this.warpAnimationDestY = numberOrNull(data.warpAnimationDestY);
        this.warpAnimationDirection =
          typeof data.warpAnimationDirection === "string"
            ? data.warpAnimationDirection
            : null;
        console.log(
          `[TileViewer] Set pending warp destination: (${pendingX}, ${pendingY})`,
        );
      }
    } else {
      // Fall back to registry if no data was passed
      destinationMapId = this.game.registry.get("destinationMapId");
      useOverworldSavedCamera = this.game.registry.get(
        "useOverworldSavedCamera",
      );
    }

    // Check if we should preserve camera state
    const shouldPreserveCamera =
      useOverworldSavedCamera === true ||
      destinationMapId !== null;

    // Only reset the camera if we're not returning to overworld or warping to a map
    if (!shouldPreserveCamera) {
      this.cameraController.resetCamera();
    }

    this.uiManager = new UiManager(this);

    // Initialize WarpManager and MapLoader (after uiManager is created)
    this.warpManager = new WarpManager(
      this,
      this.mapDataService,
      this.cameraController,
      this.playerMovementController,
      this.uiManager,
      {
        waitForPlayerIdle: () => this.playerActor?.id == null
          ? Promise.resolve() : this.mapRenderer.waitForActorIdle(this.playerActor.id),
      },
    );
    this.playerMovementController.setWarpTileChecker((x, y) =>
      this.warpManager?.hasWarpAt(x, y) ?? false,
    );
    this.playerMovementController.setWarpAtProvider((x, y) =>
      this.warpManager?.getWarpAt(x, y) ?? null,
    );
    this.playerMovementController.setWarpActivator((warp, direction) =>
      this.warpManager?.activateWarp(warp, direction, "keyboard"),
    );
    this.debugOverlay = new TileViewerDebugOverlay({
      scene: this,
      uiManager: () => this.uiManager,
      cameraController: () => this.cameraController,
      tileLookup: () => this.tileLookup,
      items: () => this.items,
      mapInfo: () => this.mapInfo,
      warps: () => this.warps,
      actors: () => this.actors,
    });

    this.mapLoader = new MapLoader(
      this,
      this.mapDataService,
      this.tileManager,
      this.actorManager,
      this.mapRenderer,
      this.mapContainer,
      this.cameraController,
      this.playerMovementController,
      this.uiManager,
      {
        getState: () => ({
          tiles: this.tiles,
          items: this.items,
          warps: this.warps,
          actors: this.actors,
          mapInfo: this.mapInfo,
          isOverworldMode: this.isOverworldMode,
          isMapOverviewMode: this.isMapOverviewMode,
          viewedMapIds: this.viewedMapIds,
        }),
        setState: (partial) => {
          const previousMapId = this.mapInfo?.id ?? null;
          if (partial.tiles !== undefined) {
            this.proceduralOverworldPreview?.clear();
            this.tiles = partial.tiles;
            this.tileLookup.clear();
            for (const t of partial.tiles) {
              this.tileLookup.set(`${t.x},${t.y}`, t);
            }
          }
          if (partial.items !== undefined) this.items = partial.items;
          if (partial.warps !== undefined) {
            this.warps = partial.warps;
            this.warpManager.setWarps(partial.warps);
            emitCaptureQuestTestEvent("cq:warpsChanged", {
              count: partial.warps.length,
            });
          }
          if (partial.actors !== undefined) this.actors = partial.actors;
          if (partial.mapInfo !== undefined) {
            this.mapInfo = partial.mapInfo;
            if (partial.mapInfo && partial.mapInfo.id !== previousMapId) {
              emitCaptureQuestTestEvent("cq:mapChanged", {
                id: partial.mapInfo.id,
                name: partial.mapInfo.name,
              });
            }
          }
          if (partial.isOverworldMode !== undefined)
            this.isOverworldMode = partial.isOverworldMode;
          if (partial.isMapOverviewMode !== undefined)
            this.isMapOverviewMode = partial.isMapOverviewMode;
          if (partial.viewedMapIds !== undefined)
            this.viewedMapIds = partial.viewedMapIds;
        },
        getPlayerActor: () => this.playerActor,
        updateCameraFollow: () => this.updateCameraFollow(),
        removeMapLegend: () => this.debugOverlay.removeMapLegend(),
        createMapLegend: (maps) => this.debugOverlay.createMapLegend(maps),
        captureActorReadView: () => this.captureActorReadView(),
      },
    );
    this.installTestDiagnostics();

    // Try to refresh UI elements if the font is already loaded
    try {
      if (document.fonts && document.fonts.check("12px 'Pokemon GB'")) {
        console.log("Pokemon font already loaded, refreshing UI");
        this.uiManager.refreshTextElements();
      }
    } catch (e) {
      console.warn("Font check not supported:", e);
    }

    this.interactionController = new TileViewerInteractionController({
      scene: this,
      mapDataService: () => this.mapDataService,
      mapRenderer: () => this.mapRenderer,
      uiManager: () => this.uiManager,
      cameraController: () => this.cameraController,
      playerMovementController: () => this.playerMovementController,
      warpManager: () => this.warpManager,
      overlays: () => this.overlays,
      getPlayerActor: () => this.playerActor,
      actors: () => this.actors,
      viewedMapIds: () => this.viewedMapIds,
      currentActorById: (actorId) => this.currentActorById(actorId),
      isWorldInputFrozen: () => this.isWorldInputFrozen(),
      getWorldInputFreezeReason: () => this.getWorldInputFreezeReason(),
      getDisplayedMapId: () => this.mapInfo?.id ?? null,
      ensureDisplayedTileAvailable: async (x, y) =>
        this.mapRenderer.getTileAt(x, y) != null ||
        (await this.mapLoader.ensureOverworldTileAvailable(x, y)),
    });
    this.playerMovementController.setHeldKeyboardDirectionProvider(() =>
      this.interactionController.getKeyboardDirection(),
    );
    this.interactionController.setup();

    autoplayController.registerSceneBridge({
      getCurrentMapId: () => this.mapInfo?.id ?? 0,
      getPlayerPosition: () => {
        const pos = this.playerMovementController?.getCurrentPosition();
        return pos ? { x: pos.x, y: pos.y } : null;
      },
      getActors: () => this.actors,
      getWarps: () => this.warpManager?.getWarps() ?? [],
      getTiles: () => this.tiles,
      isMoving: () => this.playerMovementController?.getIsMoving() ?? false,
      isInputFrozen: () => this.isWorldInputFrozen(),
      walkToTile: (tileX, tileY) => {
        this.playerMovementController?.handleTileClick(
          tileX * TILE_SIZE + TILE_SIZE / 2,
          tileY * TILE_SIZE + TILE_SIZE / 2,
        );
      },
      interactWithActor: (actor) => {
        this.events.emit("actorClicked", actor);
      },
      activateWarp: (warp) => {
        this.events.emit("warpClicked", warp);
      },
    });

    // Configure camera to ignore UI elements
    this.cameraController.configureIgnoreElements(
      this.uiManager.getUiElements(),
      this.mapContainer,
      this.uiManager.getWorldOverlayElements(),
    );

    this.debugOverlay.register();

    // Handle warp click event via WarpManager
    this.warpManager.setupWarpClickHandler();
    this.warpManager.setupKeyboardWarpHandlers();

    this.cutsceneController = new CutsceneSpriteController({
      onPrizeVendor: (window, signal) => openPrizeWindow(window, (menu, owned) => this.overlays.showPrizeMenu(menu, owned), signal),
      onReconcile: async (position,signal) => {
        await this.warpEvents.reconcileOwnedPosition(position);
        if(signal.aborted || !this.sys.isActive())throw new DOMException("World view retired","AbortError");
        await this.reconcileResidentTiles(signal);
      },
      scene: this,
      mapContainer: () => this.mapContainer,
      actorManager: () => this.actorManager,
      mapRenderer: () => this.mapRenderer,
      getPlayerActor: () => this.playerActor,
      syncPlayerMovement: (x, y, direction) => {
        this.playerMovementController.syncPosition(x, y);
        this.playerMovementController.syncDirection(direction);
        // These tiles are cutscene presentation. Only token completion applies
        // the server-issued relative movement and rewards in its transaction.
      },
      setInputLocked: (locked) => this.setCutsceneInputLocked(locked),
      onHideObject: (actorId) => this.handleActorDespawn(actorId),
    });
    this.cutsceneController.registerCallbacks();

    // Handle window resize
    this.scale.on("resize", this.handleResize, this);

    // Set initial zoom based on view mode
    this.cameraController.setViewMode(this.isOverworldMode);

    // Remove preload text
    if (this.preloadText) {
      this.preloadText.destroy();
    }

    // Observe committed updates before any awaited initial map preparation.
    this.setupWorldTileUpdates();

    if (destinationMapId !== null && destinationMapId !== undefined) {
      // We're coming from a warp, load the destination map
      const mapId = parseInt(destinationMapId.toString(), 10);
      const isOverworldDest = this.mapDataService.isOverworld(mapId);

      console.log(`Loading destination map ${mapId} from warp (overworld: ${isOverworldDest})`);

      if (isOverworldDest) {
        // Warping to overworld
        this.isOverworldMode = true;
        this.cameraController.setViewMode(true);
        this.mapLoader.loadOverworldData();
      } else {
        // Warping to interior map
        this.isOverworldMode = false;
        this.cameraController.setViewMode(false);
        this.mapLoader.loadMapData(mapId);
      }

      // Clear registry flags after loading
      this.game.registry.remove("useOverworldSavedCamera");
      this.game.registry.remove("destinationMapId");
      this.game.registry.remove("destinationX");
      this.game.registry.remove("destinationY");
      this.game.registry.remove("warpAnimationStartX");
      this.game.registry.remove("warpAnimationStartY");
      this.game.registry.remove("warpAnimationDestX");
      this.game.registry.remove("warpAnimationDestY");
      this.game.registry.remove("warpAnimationDirection");
    } else {
      // Normal startup - check character's current map to decide what to load
      const profile = usePlayerCharacterStore.getState().characterProfile;
      const charMapId = profile?.mapId ?? profile?.zoneId;
      const isCharOnOverworld =
        !charMapId || this.mapDataService.isOverworld(charMapId);

      if (isCharOnOverworld) {
        // Character is on an overworld map (or unknown) - load overworld
        this.isOverworldMode = true;
        this.cameraController.setViewMode(true);
        this.mapLoader.loadOverworldData();
      } else {
        // Character is on an interior map - load that map directly
        console.log(
          `[TileViewer] Character is on interior map ${charMapId}, loading it`,
        );
        this.isOverworldMode = false;
        this.cameraController.setViewMode(false);
        this.mapLoader.loadMapData(charMapId);
      }

      // Clear registry flags after loading
      this.game.registry.remove("useOverworldSavedCamera");
      this.game.registry.remove("destinationMapId");
    }

    // Set up tile editor listeners (broadcast, undo, drag painting, cursor preview)
    this.setupTileEditorListeners();
  }

  updateCameraFollow() {
    const isFollowEnabled = useGameStatusStore.getState().isCameraFollowEnabled;

    if (isFollowEnabled) {
      if (this.playerActor) {
        const sprite = this.mapRenderer.getActorSprite(this.playerActor.id);

        if (sprite) {
          this.cameraController.setZoom(FOLLOW_ZOOM);
          // Snap instantly to the player
          this.cameraController.centerOnMap(sprite.x, sprite.y);
          // Start following
          this.cameraController.follow(sprite);

          // Also check if movement controller needs sprite refresh (e.g. after map load)
          this.playerMovementController.setPlayer(
            this.playerActor.id,
            this.playerActor.x ?? 0,
            this.playerActor.y ?? 0,
            this.playerActor.mapId,
            this.mapRenderer,
          );

          return;
        }
      }
    } else {
      this.cameraController.stopFollow();
      // Revert to overworld zoom if we were in overworld mode
      if (this.isOverworldMode) {
        this.cameraController.setZoom(DEFAULT_ZOOM);
      }
    }
  }

  private async handleCameraFollowChange(enabled: boolean): Promise<void> {
    if (this.mapOverviewTransitionInProgress) return;

    if (!enabled && !this.isOverworldMode) {
      const interiorMapId = this.playerMovementController.getCurrentMapId();
      if (interiorMapId == null || this.mapDataService.isOverworld(interiorMapId)) {
        this.updateCameraFollow();
        return;
      }

      this.mapOverviewTransitionInProgress = true;
      this.interiorMapBeforeOverview = interiorMapId;
      useGameStatusStore.getState().clearPendingInstantWarpTarget();
      this.cancelWorldInput();
      try {
        await this.mapLoader.loadOverworldData({ viewOnly: true });
      } finally {
        this.mapOverviewTransitionInProgress = false;
        if (useGameStatusStore.getState().isCameraFollowEnabled) {
          await this.handleCameraFollowChange(true);
        }
      }
      return;
    }

    if (enabled && this.isMapOverviewMode && this.interiorMapBeforeOverview != null) {
      this.mapOverviewTransitionInProgress = true;
      const interiorMapId = this.interiorMapBeforeOverview;
      useGameStatusStore.getState().clearPendingInstantWarpTarget();
      try {
        await this.mapLoader.loadMapData(interiorMapId);
        this.interiorMapBeforeOverview = null;
      } finally {
        this.mapOverviewTransitionInProgress = false;
      }
      return;
    }

    this.updateCameraFollow();
  }

  handleTileUpdate(event: TileUpdateEvent) {
    // Find the tile in our local data
    const tileIndex = this.tiles.findIndex((tile) => tile.id === event.tileId);

    if (tileIndex !== -1) {
      // Update the tile image ID in our local data
      this.tiles[tileIndex].tileImageId = event.newTileImageId;

      // Get the tile's position
      const tile = this.tiles[tileIndex];

      // Update the tile sprite in the renderer
      this.mapRenderer.updateTile(tile.x, tile.y, event.newTileImageId);
    }
  }

  // --- Tile Editor ---

  private tileTextureUpdateTokens = new Map<string,symbol>();
  private worldTileUpdateHandler: ((e: Event) => void) | null = null;
  private tileEditorMutationRejectedHandler: ((e: Event) => void) | null = null;
  private tileEditorMutationAcceptedHandler: ((e: Event) => void) | null = null;
  private tileEditorUndoHandler: ((e: Event) => void) | null = null;
  private tileImageReplacedHandler: ((e: Event) => void) | null = null;
  private tileEditorPointerMoveHandler: ((pointer: Phaser.Input.Pointer) => void) | null = null;
  private tileEditorPointerDownHandler: ((pointer: Phaser.Input.Pointer) => void) | null = null;
  private tileEditorPointerUpHandler: ((pointer: Phaser.Input.Pointer) => void) | null = null;
  private tileEditorStoreUnsubscribe: (() => void) | null = null;
  private tileEditorLastPointerTile: { x: number; y: number } | null = null;
  private tileEditorStampCaptureStart: { x: number; y: number } | null = null;
  private readonly tileEditorViewMapPointers = new Set<number>();
  private tileEditorDragging = false;
  private tileEditorDragBatchOld: { x: number; y: number; tileImageId: number }[] = [];
  private tileEditorDragBatchNew: { x: number; y: number; tileImageId: number }[] = [];
  private tileEditorFlushTimer: ReturnType<typeof setTimeout> | null = null;
  private tileEditorPendingOptimisticEntries: TileEditorOptimisticEntry[] = [];
  private getTileEditorStore() {
    return useTileEditorStore;
  }

  private getTileCollisionType(tileImageId: number): number {
    const store = this.getTileEditorStore();
    if (!store) return 1; // Default to walkable if store not loaded yet
    const props = store.getState().tileProperties as { tileImageId: number; collisionType: number }[];
    const prop = props.find((p: { tileImageId: number }) => p.tileImageId === tileImageId);
    return prop ? prop.collisionType : 1; // Default to walkable if not found
  }

  private getTileRawFootTileId(tileImageId: number): number | undefined {
    const store = this.getTileEditorStore();
    if (!store) return undefined;
    const props = store.getState().tileProperties as { tileImageId: number; rawFootTileId?: number }[];
    return props.find((p: { tileImageId: number }) => p.tileImageId === tileImageId)?.rawFootTileId;
  }

  private getTileTalkOverTile(tileImageId: number): boolean {
    const store = this.getTileEditorStore();
    if (!store) return false;
    const props = store.getState().tileProperties as { tileImageId: number; talkOverTile?: boolean }[];
    return props.find((p: { tileImageId: number }) => p.tileImageId === tileImageId)?.talkOverTile === true;
  }

  private takeTileEditorPendingOptimisticEntry(kind: TileEditorOptimisticKind): TileEditorOptimisticEntry | null {
    const index = this.tileEditorPendingOptimisticEntries.findIndex((entry) => entry.kind === kind);
    if (index === -1) return null;
    const [entry] = this.tileEditorPendingOptimisticEntries.splice(index, 1);
    return entry ?? null;
  }

  private applyTileEditorStoredTile(tile: TileEditorUndoTileEntry) {
    if (tile.tileImageId === 0) {
      this.mapRenderer.removeTile(tile.x, tile.y);
      this.tileLookup.delete(`${tile.x},${tile.y}`);
      this.playerMovementController.updateCollisionTile(tile.x, tile.y, 0, true);
      return;
    }

    this.mapRenderer.loadTileTextureIfNeeded(tile.tileImageId).then(() => {
      this.mapRenderer.addTile(tile.x, tile.y, tile.tileImageId);
    });
    this.updateTileEditorLookup(tile.x, tile.y, tile.tileImageId);
    this.playerMovementController.updateCollisionTile(
      tile.x,
      tile.y,
      this.getTileCollisionType(tile.tileImageId),
      false,
      this.getTileRawFootTileId(tile.tileImageId),
      this.getTileTalkOverTile(tile.tileImageId),
    );
  }

  private canUseAdminTileTools(): boolean {
    return (usePlayerCharacterStore.getState().characterProfile?.gm ?? 0) > 0;
  }

  private updateTileEditorLookup(
    x: number,
    y: number,
    tileImageId: number,
    collisionType = this.getTileCollisionType(tileImageId),
    rawFootTileId = this.getTileRawFootTileId(tileImageId),
    talkOverTile = this.getTileTalkOverTile(tileImageId),
  ) {
    const key = `${x},${y}`;
    const existing = this.tileLookup.get(key);
    if (existing) {
      existing.tileImageId = tileImageId;
      existing.collisionType = collisionType;
      existing.rawFootTileId = rawFootTileId;
      existing.talkOverTile = talkOverTile;
      existing.contentOrigin = "user";
      return;
    }

    this.tileLookup.set(key, {
      id: -(Math.abs(x * 100000 + y) + 1),
      x,
      y,
      tileImageId,
      mapId: 9999,
      collisionType,
      rawFootTileId,
      talkOverTile,
      isNativeGameData: false,
      coordinateOrigin: "user",
      contentOrigin: "user",
    });
  }

  private setupWorldTileUpdates():void {
    if(this.worldTileUpdateHandler)return;
    // Broadcast handler: committed world tile updates from the server
    this.worldTileUpdateHandler = (e: Event) => {
      const payload = (e as CustomEvent).detail as {
        tiles: { x: number; y: number; tileImageId: number; collisionType: number; rawFootTileId?: number; talkOverTile?: boolean; erased?: boolean }[];
        mapId: number;
      };
      if (!payload || !Array.isArray(payload.tiles)) return;
      this.mapLoader.recordCommittedTileUpdates(payload.mapId,payload.tiles);
      const viewCurrent=this.mapLoader.captureTilePresentationView(payload.mapId);
      if(!viewCurrent())return;
      for (const tile of payload.tiles) {
        const key=`${tile.x},${tile.y}`;
        this.tileTextureUpdateTokens.delete(key);
        if (tile.erased || tile.tileImageId === 0) {
          this.mapRenderer.removeTile(tile.x, tile.y);
          this.tileLookup.delete(`${tile.x},${tile.y}`);
          this.playerMovementController.updateCollisionTile(tile.x, tile.y, 0, true);
        } else {
          const token=Symbol();this.tileTextureUpdateTokens.set(key,token);
          this.mapRenderer.loadTileTextureIfNeeded(tile.tileImageId).then(() => {
            if(viewCurrent() && this.tileTextureUpdateTokens.get(key)===token)this.mapRenderer.addTile(tile.x,tile.y,tile.tileImageId);
          }).catch(error=>{
            if(viewCurrent() && this.tileTextureUpdateTokens.get(key)===token)console.error("[WorldTiles] Texture update failed:",error);
          }).finally(()=>{
            if(this.tileTextureUpdateTokens.get(key)===token)this.tileTextureUpdateTokens.delete(key);
          });
          this.updateTileEditorLookup(
            tile.x,
            tile.y,
            tile.tileImageId,
            tile.collisionType,
            tile.rawFootTileId,
            tile.talkOverTile === true,
          );
          this.playerMovementController.updateCollisionTile(
            tile.x,
            tile.y,
            tile.collisionType,
            false,
            tile.rawFootTileId,
            tile.talkOverTile === true,
          );
        }
      }
    };
    window.addEventListener("worldTileUpdate", this.worldTileUpdateHandler);
  }

  setupTileEditorListeners() {
    this.tileEditorStoreUnsubscribe = useTileEditorStore.subscribe(
      (state, previous) => {
        if (
          state.selectedTool === previous.selectedTool &&
          state.selectedTileImageId === previous.selectedTileImageId &&
          state.brushSize === previous.brushSize &&
          state.selectedStamp === previous.selectedStamp
        ) {
          return;
        }

        if (state.selectedTileImageId !== previous.selectedTileImageId && state.selectedTileImageId) {
          void this.mapRenderer.loadTileTextureIfNeeded(state.selectedTileImageId);
        }
        if (state.selectedStamp !== previous.selectedStamp && state.selectedStamp) {
          const textureLoads = [...new Set(
            state.selectedStamp.tileImageIds.flat().filter((tileImageId) => tileImageId > 0),
          )].map((tileImageId) => this.mapRenderer.loadTileTextureIfNeeded(tileImageId));
          void Promise.all(textureLoads).then(() => {
            if (this.tileEditorLastPointerTile && useTileEditorStore.getState().selectedStamp === state.selectedStamp) {
              this.updateTileEditorCursorPreview(
                this.tileEditorLastPointerTile.x,
                this.tileEditorLastPointerTile.y,
              );
            }
          });
        }
        if (this.tileEditorLastPointerTile) {
          this.updateTileEditorCursorPreview(
            this.tileEditorLastPointerTile.x,
            this.tileEditorLastPointerTile.y,
          );
        }
      },
    );



    this.tileEditorMutationRejectedHandler = (e: Event) => {
      const detail = (e as CustomEvent).detail as { opcode?: number } | undefined;
      const kind = tileEditorOptimisticKindForOpcode(detail?.opcode);
      if (!kind) return;

      const pending = this.takeTileEditorPendingOptimisticEntry(kind);
      if (!pending) return;

      const store = this.getTileEditorStore();
      if (kind === "undo") {
        for (const tile of pending.newTiles) {
          this.applyTileEditorStoredTile(tile);
        }
        store?.getState().pushUndo({
          oldTiles: pending.oldTiles,
          newTiles: pending.newTiles,
          mapId: pending.mapId,
        });
        return;
      }

      for (const tile of pending.oldTiles) {
        this.applyTileEditorStoredTile(tile);
      }
      store?.getState().popUndo();
    };
    window.addEventListener("tileEditorMutationRejected", this.tileEditorMutationRejectedHandler);

    this.tileEditorMutationAcceptedHandler = (e: Event) => {
      const detail = (e as CustomEvent).detail as { opcode?: number } | undefined;
      const kind = tileEditorOptimisticKindForOpcode(detail?.opcode);
      if (kind) {
        this.takeTileEditorPendingOptimisticEntry(kind);
      }
    };
    window.addEventListener("tileEditorMutationAccepted", this.tileEditorMutationAcceptedHandler);

    // Undo handler: user clicked undo in the toolbar
    this.tileEditorUndoHandler = (e: Event) => {
      const entry = (e as CustomEvent).detail as {
        oldTiles: TileEditorUndoTileEntry[];
        newTiles: TileEditorUndoTileEntry[];
        mapId: number;
      };
      if (!entry || !Array.isArray(entry.oldTiles)) return;

      // Apply old tiles locally
      for (const tile of entry.oldTiles) {
        this.applyTileEditorStoredTile(tile);
      }

      this.tileEditorPendingOptimisticEntries.push({
        kind: "undo",
        oldTiles: entry.oldTiles,
        newTiles: entry.newTiles ?? [],
        mapId: entry.mapId,
      });

      // Send undo to server
      import("@/components/TileEditor/TileEditorNetwork").then((mod) => {
        mod.sendTileUndo(entry.oldTiles, entry.mapId);
      });
    };
    window.addEventListener("tileEditorUndo", this.tileEditorUndoHandler);

    // Pointer move for cursor preview
    this.tileEditorPointerMoveHandler = (pointer: Phaser.Input.Pointer) => {
      if (!useGameStatusStore.getState().isTileManagerOpen || !this.canUseAdminTileTools()) {
        this.mapRenderer.hideCursorPreview();
        return;
      }

      const worldPoint = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
      const tileX = Math.floor(worldPoint.x / TILE_SIZE);
      const tileY = Math.floor(worldPoint.y / TILE_SIZE);
      this.tileEditorLastPointerTile = { x: tileX, y: tileY };
      const { selectedTool, selectedStamp } = useTileEditorStore.getState();
      if (selectedTool === "stamp" && !selectedStamp && this.tileEditorStampCaptureStart) {
        this.mapRenderer.showStampCapturePreview(
          this.tileEditorStampCaptureStart.x,
          this.tileEditorStampCaptureStart.y,
          tileX,
          tileY,
        );
      } else {
        this.updateTileEditorCursorPreview(tileX, tileY);
      }

      // Handle drag painting
      if (this.tileEditorDragging && (selectedTool === "single" || selectedTool === "brush" || selectedTool === "eraser")) {
        this.applyTileEditorAction(tileX, tileY);
      }
    };
    this.input.on("pointermove", this.tileEditorPointerMoveHandler);

    // Pointer down for drag start
    this.tileEditorPointerDownHandler = (pointer: Phaser.Input.Pointer) => {
      const gameStatus = useGameStatusStore.getState();
      if (!gameStatus.isTileManagerOpen || !this.canUseAdminTileTools()) return;
      const { selectedTool, selectedStamp } = useTileEditorStore.getState();
      const worldPoint = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
      const tileX = Math.floor(worldPoint.x / TILE_SIZE);
      const tileY = Math.floor(worldPoint.y / TILE_SIZE);
      this.tileEditorLastPointerTile = { x: tileX, y: tileY };

      // In View Map, a press may become a camera pan. Defer all mutations
      // until pointer-up so dragging never paints the tile under the finger.
      if (!gameStatus.isCameraFollowEnabled) {
        this.tileEditorViewMapPointers.add(pointer.id);
        return;
      }

      if (selectedTool === "single" || selectedTool === "brush" || selectedTool === "eraser") {
        this.tileEditorDragging = true;
        this.tileEditorDragBatchOld = [];
        this.tileEditorDragBatchNew = [];
        this.applyTileEditorAction(tileX, tileY);
      } else if (selectedTool === "stamp" && !selectedStamp) {
        this.tileEditorStampCaptureStart = { x: tileX, y: tileY };
        this.mapRenderer.showStampCapturePreview(tileX, tileY, tileX, tileY);
      } else {
        this.handleTileEditorClick(worldPoint.x, worldPoint.y);
      }
    };
    this.input.on("pointerdown", this.tileEditorPointerDownHandler);

    // Pointer up for drag end + flush batch
    this.tileEditorPointerUpHandler = (pointer: Phaser.Input.Pointer) => {
      if (this.tileEditorViewMapPointers.delete(pointer.id)) {
        const wasCameraGesture = this.cameraController.consumePointerGesture(pointer.id);
        if (wasCameraGesture) {
          this.mapRenderer.hideCursorPreview();
          return;
        }

        const worldPoint = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
        const tileX = Math.floor(worldPoint.x / TILE_SIZE);
        const tileY = Math.floor(worldPoint.y / TILE_SIZE);
        const { selectedTool, selectedStamp } = useTileEditorStore.getState();

        if (selectedTool === "single" || selectedTool === "brush" || selectedTool === "eraser") {
          this.tileEditorDragBatchOld = [];
          this.tileEditorDragBatchNew = [];
          this.applyTileEditorAction(tileX, tileY);
          this.flushTileEditorBatch();
        } else if (selectedTool === "stamp" && !selectedStamp) {
          this.tileEditorStampCaptureStart = { x: tileX, y: tileY };
          this.captureTileEditorStamp(tileX, tileY);
        } else {
          this.handleTileEditorClick(worldPoint.x, worldPoint.y);
        }
        this.updateTileEditorCursorPreview(tileX, tileY);
        return;
      }

      if (this.tileEditorDragging) {
        this.tileEditorDragging = false;
        this.flushTileEditorBatch();
      }
      if (this.tileEditorStampCaptureStart) {
        const worldPoint = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
        this.captureTileEditorStamp(
          Math.floor(worldPoint.x / TILE_SIZE),
          Math.floor(worldPoint.y / TILE_SIZE),
        );
      }
    };
    this.input.on("pointerup", this.tileEditorPointerUpHandler);
    this.input.on("pointerupoutside", this.tileEditorPointerUpHandler);

    // Tile image replaced handler: bust Phaser texture cache and re-render
    this.tileImageReplacedHandler = (e: Event) => {
      const { tileImageId } = (e as CustomEvent).detail as { tileImageId: number };
      if (!tileImageId) return;
      this.mapLoader.invalidateOverworldOverviewCatalog();
      const tileKey = `tile-${tileImageId}`;
      // Remove the old texture so Phaser re-fetches it
      if (this.textures.exists(tileKey)) {
        this.textures.remove(tileKey);
      }
      // Reload the texture with a cache-buster query param
      import("@/phaser-game/api/tileService").then(({ getTileImageUrl }) => {
        const url = getTileImageUrl(tileImageId) + `&edit=${Date.now()}`;
        this.load.image(tileKey, url);
        this.load.once("complete", () => {
          // Re-render all tiles using this tileImageId
          this.mapRenderer.refreshTilesWithImage(tileImageId);
        });
        this.load.start();
      });
    };
    window.addEventListener("tileImageReplaced", this.tileImageReplacedHandler);
  }

  cleanupTileEditorListeners() {
    if (this.worldTileUpdateHandler) {
      window.removeEventListener("worldTileUpdate", this.worldTileUpdateHandler);
      this.worldTileUpdateHandler = null;
      this.tileTextureUpdateTokens.clear();
    }
    if (this.tileEditorMutationRejectedHandler) {
      window.removeEventListener("tileEditorMutationRejected", this.tileEditorMutationRejectedHandler);
      this.tileEditorMutationRejectedHandler = null;
    }
    if (this.tileEditorMutationAcceptedHandler) {
      window.removeEventListener("tileEditorMutationAccepted", this.tileEditorMutationAcceptedHandler);
      this.tileEditorMutationAcceptedHandler = null;
    }
    if (this.tileEditorUndoHandler) {
      window.removeEventListener("tileEditorUndo", this.tileEditorUndoHandler);
      this.tileEditorUndoHandler = null;
    }
    if (this.tileEditorFlushTimer) {
      clearTimeout(this.tileEditorFlushTimer);
      this.tileEditorFlushTimer = null;
    }
    if (this.tileEditorPointerMoveHandler) {
      this.input.off("pointermove", this.tileEditorPointerMoveHandler);
      this.tileEditorPointerMoveHandler = null;
    }
    if (this.tileEditorPointerDownHandler) {
      this.input.off("pointerdown", this.tileEditorPointerDownHandler);
      this.tileEditorPointerDownHandler = null;
    }
    if (this.tileEditorPointerUpHandler) {
      this.input.off("pointerup", this.tileEditorPointerUpHandler);
      this.input.off("pointerupoutside", this.tileEditorPointerUpHandler);
      this.tileEditorPointerUpHandler = null;
    }
    this.tileEditorDragging = false;
    this.tileEditorStoreUnsubscribe?.();
    this.tileEditorStoreUnsubscribe = null;
    this.tileEditorLastPointerTile = null;
    this.tileEditorStampCaptureStart = null;
    this.tileEditorViewMapPointers.clear();
    if (this.tileImageReplacedHandler) {
      window.removeEventListener("tileImageReplaced", this.tileImageReplacedHandler);
      this.tileImageReplacedHandler = null;
    }
    this.mapRenderer.hideCursorPreview();
  }

  private updateTileEditorCursorPreview(tileX: number, tileY: number) {
    if (!useGameStatusStore.getState().isTileManagerOpen || !this.canUseAdminTileTools()) {
      this.mapRenderer.hideCursorPreview();
      return;
    }

    const { selectedTool, selectedTileImageId, brushSize, selectedStamp } =
      useTileEditorStore.getState();

    if (selectedTool === "eyedropper") {
      this.mapRenderer.showEyedropperPreview(tileX, tileY);
      return;
    }

    if (selectedTool === "eraser") {
      this.mapRenderer.showEraserPreview(tileX, tileY, brushSize);
      return;
    }
    if (selectedTool === "stamp") {
      if (selectedStamp) {
        this.mapRenderer.showStampPreview(
          tileX,
          tileY,
          selectedStamp.tileImageIds,
          selectedStamp.widthTiles,
          selectedStamp.heightTiles,
        );
      } else {
        this.mapRenderer.hideCursorPreview();
      }
      return;
    }
    if (!selectedTileImageId) {
      this.mapRenderer.hideCursorPreview();
      return;
    }

    const size = selectedTool === "brush" ? brushSize : 1;
    this.mapRenderer.showCursorPreview(tileX, tileY, selectedTileImageId, size);
    void this.mapRenderer.loadTileTextureIfNeeded(selectedTileImageId).then((loaded) => {
      const current = useTileEditorStore.getState();
      if (
        loaded &&
        this.tileEditorLastPointerTile?.x === tileX &&
        this.tileEditorLastPointerTile?.y === tileY &&
        current.selectedTileImageId === selectedTileImageId &&
        current.selectedTool === selectedTool &&
        (selectedTool !== "brush" || current.brushSize === size)
      ) {
        this.mapRenderer.showCursorPreview(tileX, tileY, selectedTileImageId, size);
      }
    });
  }

  private captureTileEditorStamp(endX: number, endY: number) {
    const start = this.tileEditorStampCaptureStart;
    this.tileEditorStampCaptureStart = null;
    if (!start) return;

    const captured = captureTileStamp(
      start,
      { x: endX, y: endY },
      (x, y) => this.mapRenderer.getTileImageIdAt(x, y),
    );
    if (!captured) {
      console.warn("[TileEditor] Stamp selection is limited to 500 tiles");
      this.mapRenderer.hideCursorPreview();
      return;
    }

    if (captured.populatedTiles === 0) {
      this.mapRenderer.hideCursorPreview();
      return;
    }

    const stamp = useTileEditorStore.getState().addCapturedStamp(
      captured.tileImageIds,
      captured.widthTiles,
      captured.heightTiles,
    );
    for (const tileImageId of new Set(stamp.tileImageIds.flat().filter(Boolean))) {
      void this.mapRenderer.loadTileTextureIfNeeded(tileImageId);
    }
    this.updateTileEditorCursorPreview(endX, endY);
  }

  private applyTileEditorAction(tileX: number, tileY: number) {
    if (!this.canUseAdminTileTools()) return;
    const store = this.getTileEditorStore();
    if (!store) return;
    const { selectedTool, selectedTileImageId, brushSize: bs } = store.getState();

    const size = (selectedTool === "brush" || selectedTool === "eraser") ? bs : 1;
    const halfBrush = Math.floor(size / 2);

    for (let dy = 0; dy < size; dy++) {
      for (let dx = 0; dx < size; dx++) {
        const tx = tileX - halfBrush + dx;
        const ty = tileY - halfBrush + dy;

        // Skip if already in this drag batch
        if (this.tileEditorDragBatchNew.some((t) => t.x === tx && t.y === ty)) continue;

        const oldTileImageId = this.mapRenderer.getTileImageIdAt(tx, ty);

        if (selectedTool === "eraser") {
          if (oldTileImageId === 0) continue; // Already empty
          this.mapRenderer.removeTile(tx, ty);
          this.tileLookup.delete(`${tx},${ty}`);
          this.playerMovementController.updateCollisionTile(tx, ty, 0, true);
          this.tileEditorDragBatchOld.push({ x: tx, y: ty, tileImageId: oldTileImageId });
          this.tileEditorDragBatchNew.push({ x: tx, y: ty, tileImageId: 0 });
        } else if (selectedTileImageId) {
          if (oldTileImageId === selectedTileImageId) continue; // Same tile
          const rendered = this.mapRenderer.addTile(tx, ty, selectedTileImageId);
          if (!rendered) {
            void this.mapRenderer.loadTileTextureIfNeeded(selectedTileImageId).then((loaded) => {
              if (loaded) this.mapRenderer.addTile(tx, ty, selectedTileImageId);
            });
          }
          this.updateTileEditorLookup(tx, ty, selectedTileImageId);
          const ct = this.getTileCollisionType(selectedTileImageId);
          this.playerMovementController.updateCollisionTile(
            tx,
            ty,
            ct,
            false,
            this.getTileRawFootTileId(selectedTileImageId),
            this.getTileTalkOverTile(selectedTileImageId),
          );
          this.tileEditorDragBatchOld.push({ x: tx, y: ty, tileImageId: oldTileImageId });
          this.tileEditorDragBatchNew.push({ x: tx, y: ty, tileImageId: selectedTileImageId });
        }
      }
    }

    // Schedule a flush every 100ms during drag
    if (!this.tileEditorFlushTimer && this.tileEditorDragBatchNew.length > 0) {
      this.tileEditorFlushTimer = setTimeout(() => {
        this.flushTileEditorBatch();
        this.tileEditorFlushTimer = null;
      }, 100);
    }
  }

  private flushTileEditorBatch() {
    if (this.tileEditorDragBatchNew.length === 0) return;

    const mapId = 9999; // Overworld only
    const store = this.getTileEditorStore();
    if (!store) return;

    const undoEntry = {
      oldTiles: [...this.tileEditorDragBatchOld],
      newTiles: [...this.tileEditorDragBatchNew],
      mapId,
    };

    store.getState().pushUndo(undoEntry);

    // Separate into place and erase batches
    const placeTiles = this.tileEditorDragBatchNew.filter((t) => t.tileImageId !== 0);
    const eraseTiles = this.tileEditorDragBatchNew.filter((t) => t.tileImageId === 0);
    const oldTilesByCoord = new Map(
      undoEntry.oldTiles.map((tile) => [`${tile.x},${tile.y}`, tile]),
    );
    const oldTilesFor = (tiles: TileEditorUndoTileEntry[]) =>
      tiles.map((tile) => oldTilesByCoord.get(`${tile.x},${tile.y}`) ?? {
        x: tile.x,
        y: tile.y,
        tileImageId: 0,
      });

    import("@/components/TileEditor/TileEditorNetwork").then((mod) => {
      if (placeTiles.length > 0) {
        this.tileEditorPendingOptimisticEntries.push({
          kind: "place",
          oldTiles: oldTilesFor(placeTiles),
          newTiles: placeTiles,
          mapId,
        });
        mod.sendTilePlace(placeTiles, mapId);
      }
      if (eraseTiles.length > 0) {
        this.tileEditorPendingOptimisticEntries.push({
          kind: "erase",
          oldTiles: oldTilesFor(eraseTiles),
          newTiles: eraseTiles,
          mapId,
        });
        mod.sendTileErase(eraseTiles.map((t) => ({ x: t.x, y: t.y })), mapId);
      }
    });

    this.tileEditorDragBatchOld = [];
    this.tileEditorDragBatchNew = [];
  }

  handleTileEditorClick(worldX: number, worldY: number) {
    if (!this.canUseAdminTileTools()) return;

    const tileX = Math.floor(worldX / TILE_SIZE);
    const tileY = Math.floor(worldY / TILE_SIZE);

    const store = this.getTileEditorStore();
    if (!store) return;
    const { selectedTool, selectedTileImageId } = store.getState();

    if (selectedTool === "eyedropper") {
      const sampledTileImageId = this.mapRenderer.getTileImageIdAt(tileX, tileY);
      if (sampledTileImageId > 0) {
        store.getState().setSelectedTileImageId(sampledTileImageId);
        store.getState().setSelectedTool("single");
      }
      return;
    }

    if (selectedTool === "fill") {
      if (!selectedTileImageId) return;
      const mapId = 9999;

      // Send fill request to server (server does the BFS)
      import("@/components/TileEditor/TileEditorNetwork").then((mod) => {
        mod.sendTileFill(tileX, tileY, selectedTileImageId, mapId);
      });

      // We can't do optimistic fill locally (server determines the region),
      // so we rely on the broadcast to update the local map.
      return;
    }

    if (selectedTool === "stamp") {
      const { selectedStamp } = store.getState();
      if (!selectedStamp) return;
      const mapId = 9999;

      // Place all stamp tiles at once, centered on cursor
      const placeTiles: { x: number; y: number; tileImageId: number }[] = [];
      const oldTiles: { x: number; y: number; tileImageId: number }[] = [];
      const offsetX = Math.floor(selectedStamp.widthTiles / 2);
      const offsetY = Math.floor(selectedStamp.heightTiles / 2);

      for (let row = 0; row < selectedStamp.heightTiles; row++) {
        for (let col = 0; col < selectedStamp.widthTiles; col++) {
          const tx = tileX - offsetX + col;
          const ty = tileY - offsetY + row;
          const tid = selectedStamp.tileImageIds[row][col];
          if (!tid) continue;

          const oldTid = this.mapRenderer.getTileImageIdAt(tx, ty);
          oldTiles.push({ x: tx, y: ty, tileImageId: oldTid });
          placeTiles.push({ x: tx, y: ty, tileImageId: tid });

          // Optimistic local update
          this.mapRenderer.loadTileTextureIfNeeded(tid).then(() => {
            this.mapRenderer.addTile(tx, ty, tid);
          });
          this.updateTileEditorLookup(tx, ty, tid);
          const ct = this.getTileCollisionType(tid);
          this.playerMovementController.updateCollisionTile(
            tx,
            ty,
            ct,
            false,
            this.getTileRawFootTileId(tid),
            this.getTileTalkOverTile(tid),
          );
        }
      }

      if (placeTiles.length > 0) {
        const undoEntry = { oldTiles, newTiles: placeTiles, mapId };
        store.getState().pushUndo(undoEntry);
        this.tileEditorPendingOptimisticEntries.push({
          kind: "place",
          oldTiles,
          newTiles: placeTiles,
          mapId,
        });

        // Send to server
        import("@/components/TileEditor/TileEditorNetwork").then((mod) => {
          mod.sendTilePlace(placeTiles, mapId);
        });
      }
      return;
    }

    // For single/brush/eraser, the drag handler already handles it via applyTileEditorAction
    // But for a simple click (no drag), we need to apply once
    this.tileEditorDragBatchOld = [];
    this.tileEditorDragBatchNew = [];
    this.applyTileEditorAction(tileX, tileY);
    this.flushTileEditorBatch();
  }

  private async reconcileResidentTiles(signal: AbortSignal): Promise<void> {
    const map = this.mapInfo;
    if (!map) throw new Error("Resident map view unavailable");
    if (map.isOverworld === 1) {
      await this.mapLoader.reconcileResidentChunks(signal);
      return;
    }
    const characterId=usePlayerCharacterStore.getState().characterProfile.id;
    const viewCurrent=this.mapLoader.captureTilePresentationView(map.id);
    const current=()=>!signal.aborted && this.sys.isActive() && viewCurrent() && usePlayerCharacterStore.getState().characterProfile.id===characterId;
    const tiles=await this.mapDataService.fetchTiles(map.id,signal);
    const images=await this.mapDataService.fetchTileImages();if(!current())throw new DOMException("Tile recovery view retired","AbortError");
    await this.tileManager.loadTileImages(images);if(!current())throw new DOMException("Tile recovery view retired","AbortError");
    if(!this.mapDataService.isTileReadCurrent(tiles))throw new Error("Tile recovery overtaken; retry current view before unlocking");
    const next=new Map(tiles.map(tile=>[`${tile.x},${tile.y}`,tile]));
    const edits: {x:number;y:number;tileImageId:number;collisionType:number;rawFootTileId?:number;talkOverTile?:boolean;erased?:boolean}[]=[];
    for(const [key,tile] of this.tileLookup){if(!next.has(key))edits.push({x:tile.x,y:tile.y,tileImageId:0,collisionType:0,erased:true});}
    for(const tile of tiles){
      const old=this.tileLookup.get(`${tile.x},${tile.y}`);
      if(!old || old.tileImageId!==tile.tileImageId || old.collisionType!==tile.collisionType || old.rawFootTileId!==tile.rawFootTileId || old.talkOverTile!==tile.talkOverTile)edits.push({x:tile.x,y:tile.y,tileImageId:tile.tileImageId,collisionType:tile.collisionType,rawFootTileId:tile.rawFootTileId,talkOverTile:tile.talkOverTile});
    }
    if(edits.length)this.worldTileUpdateHandler?.(new CustomEvent("worldTileUpdate",{detail:{mapId:map.id,tiles:edits}}));
    if(current())this.tiles=tiles;
  }

  private async reconcileCutTile(mapId:number,x:number,y:number,scope:string,signal:AbortSignal):Promise<boolean>{

      const character=usePlayerCharacterStore.getState().characterProfile.id;
      const current=()=>!signal.aborted && this.sys.isActive() && this.playerMovementController.getCurrentMapId()===mapId && usePlayerCharacterStore.getState().characterProfile.id===character;
      this.mapLoader.invalidateOwnedTileProjection(mapId,x,y);
      const tiles=await this.mapDataService.fetchTilesInBounds(mapId,{minX:x,maxX:x,minY:y,maxY:y},signal);
      if(!current())return false;
      if(tiles.length!==1)throw new Error("CUT target square is unavailable");
      const tile=tiles[0];await this.mapRenderer.loadTileTextureIfNeeded(tile.tileImageId);if(!current())return false;
      // Texture work is asynchronous. Validate the visit after it settles,
      // immediately before changing presentation/collision, not before the wait.
      const owned=await readCurrentGameplayState(signal);if(!current() || owned.cutScope!==scope)return false;
      this.mapRenderer.addTile(tile.x,tile.y,tile.tileImageId);
      this.updateTileEditorLookup(tile.x,tile.y,tile.tileImageId,tile.collisionType,tile.rawFootTileId,tile.talkOverTile);
      this.playerMovementController.updateCollisionTile(tile.x,tile.y,tile.collisionType,false,tile.rawFootTileId,tile.talkOverTile);
      return true;
  }

  private async reconcileActors(signal: AbortSignal): Promise<void> {
    const mapId = this.mapInfo?.id ?? this.playerMovementController.getCurrentMapId();
    const characterId = usePlayerCharacterStore.getState().characterProfile.id;
    const readView = new ActorReadView(this.actorCache, this.actorDespawnMarkers);
    const current = () => !signal.aborted && this.sys.isActive()
      && (this.mapInfo?.id ?? this.playerMovementController.getCurrentMapId()) === mapId
      && usePlayerCharacterStore.getState().characterProfile.id === characterId;
    const incoming = await this.mapDataService.fetchActors(mapId, signal);
    if (!current()) return;
    const changes = readView.changes(incoming, this.actorCache, this.actorDespawnMarkers);
    for (const actor of changes.removals) {
      if (!this.isLocalPlayerActor(actor) && this.actorBelongsToLoadedView(actor)) this.handleActorDespawn(actor.id);
    }
    this.applyActorSnapshot(changes.updates, current);
  }

  private applyActorSnapshot(actors: PhaserActor[], current: () => boolean): void {
    for (const actor of actors) {
      if (!current()) return;
      this.handleActorUpdate({ actor });
    }
  }

  private isLocalPlayerActor(actor: PhaserActor): boolean {
    const localCharId = usePlayerCharacterStore.getState().characterProfile?.id;
    return actor.objectType === "player" && actor.internalId === localCharId;
  }

  private actorBelongsToLoadedView(actor: PhaserActor): boolean {
    return (
      this.viewedMapIds.has(actor.mapId) ||
      (this.isOverworldMode && this.mapDataService.isOverworld(actor.mapId))
    );
  }

  private shouldRenderActorInCurrentView(actor: PhaserActor): boolean {
    if (this.isMapOverviewMode && this.isLocalPlayerActor(actor)) {
      return false;
    }
    return this.isLocalPlayerActor(actor) || this.actorBelongsToLoadedView(actor);
  }

  private currentActorById(actorId: number): PhaserActor | null {
    return (
      this.actorCache.get(actorId) ??
      this.actors.find((actor) => actor.id === actorId) ??
      null
    );
  }

  private cacheActor(actor: PhaserActor): PhaserActor {
    const existing = this.actorCache.get(actor.id);
    const cached = existing ? { ...existing, ...actor } : { ...actor };
    this.actorCache.set(actor.id, cached);
    return cached;
  }

  private captureActorReadView(): (actors: PhaserActor[]) => PhaserActor[] {
    const readView = new ActorReadView(this.actorCache, this.actorDespawnMarkers);
    return actors => {
      const changes = readView.changes(actors, this.actorCache, this.actorDespawnMarkers);
      for (const actor of changes.removals) {
        if (!this.isLocalPlayerActor(actor) && this.actorBelongsToLoadedView(actor)) this.actorCache.delete(actor.id);
      }
      for (const actor of changes.updates) {
        const cached = this.cacheActor(actor);
        if (this.isLocalPlayerActor(cached)) this.playerActor = cached;
      }
      return [...this.actorCache.values()].filter(actor => this.shouldRenderActorInCurrentView(actor));
    };
  }

  handleActorDespawn(actorId: number) {
    this.actorDespawnMarkers.set(actorId, {});
    this.actorCache.delete(actorId);
    if (!this.mapRenderer || !this.sys.isActive()) return;

    console.log(`[TileViewer] Despawning actor ${actorId}`);

    // Remove from local data
    this.actors = this.actors.filter((actor) => actor.id !== actorId);
    this.playerMovementController.removeBlockingActor(actorId);

    // Remove from renderer
    this.mapRenderer.removeActor(actorId);

    // If it was the player, we might need a special check (though usually they just relog)
    if (this.playerActor && this.playerActor.id === actorId) {
      this.playerActor = null;
    }

    emitCaptureQuestTestEvent("cq:actorDespawned", { id: actorId });
    emitCaptureQuestTestEvent("cq:actorsChanged", {
      actors: this.actors.map((actor) => this.toTestActor(actor)),
    });
  }

  handleActorUpdate(event: ActorUpdateEvent, serverPathFinished?: boolean) {
    const serverControlled = serverPathFinished !== undefined;
    const projectedSource = this.playerMovementController.getCurrentPosition();
    const incomingActor = event.actor;
    const isLocalUpdate = this.isLocalPlayerActor(incomingActor);
    if (isLocalUpdate && this.isWarpExitAnimationPending()) {
      return;
    }
    let actorForCache = incomingActor;

    if (isLocalUpdate && !serverControlled && incomingActor.x != null && incomingActor.y != null) {
      const current = this.playerMovementController.getCurrentPosition();
      actorForCache = {
        ...incomingActor,
        x: current.x,
        y: current.y,
        mapId: this.playerMovementController.getCurrentMapId(),
      };
    }

    const actor = this.cacheActor(actorForCache);

    // Safety check: ensure the scene is still active and mapRenderer exists
    if (!this.mapRenderer || !this.sys.isActive()) return;
    if (!this.shouldRenderActorInCurrentView(actor)) {
      if (!isLocalUpdate) {
        this.actorCache.delete(actor.id);
        this.actors = this.actors.filter(
          (existingActor) => existingActor.id !== actor.id,
        );
        this.mapRenderer.removeActor(actor.id);
        emitCaptureQuestTestEvent("cq:actorDespawned", {
          id: actor.id,
          reason: "leftLoadedView",
        });
        emitCaptureQuestTestEvent("cq:actorsChanged", {
          actors: this.actors.map((existingActor) =>
            this.toTestActor(existingActor),
          ),
        });
      }
      this.playerMovementController.removeBlockingActor(actor.id);
      return;
    }
    this.playerMovementController.updateBlockingActor(actor);

    // Check regular actors
    const actorIndex = this.actors.findIndex(
      (existingActor) => existingActor.id === actor.id,
    );

    if (actorIndex !== -1) {
      // Store the old position
      const oldX = this.actors[actorIndex].x ?? 0;
      const oldY = this.actors[actorIndex].y ?? 0;
      const oldSpriteName = this.actors[actorIndex].spriteName;

      // Update the actor position and animation properties in our local data.
      this.actors[actorIndex] = actor;
      if (this.isLocalPlayerActor(actor)) {
        this.playerActor = actor;
      }
      emitCaptureQuestTestEvent("cq:actorUpdated", this.toTestActor(actor));
      emitCaptureQuestTestEvent("cq:actorsChanged", {
        actors: this.actors.map((existingActor) =>
          this.toTestActor(existingActor),
        ),
      });
      if (oldSpriteName !== actor.spriteName) {
        this.mapRenderer.refreshActorSprite(actor);
      }
      this.mapRenderer.getMovementController().updateActorMetadata(actor);

      if (isLocalUpdate) {
        if (!serverControlled) return;
        // Retire ordinary prediction/tweens before projecting a committed server
        // path. Actor refreshes keep the existing local-position preservation.
        this.mapRenderer.snapActorPosition(actor.id, projectedSource.x, projectedSource.y, actor.actionDirection ?? "DOWN");
        if (projectedSource.x === actor.x && projectedSource.y === actor.y) {
          this.playerMovementController.syncDirection(actor.actionDirection ?? "DOWN");
          if (!serverPathFinished) this.playerMovementController.beginServerMovement(false);
          return;
        }
        this.playerMovementController.beginServerMovement(serverPathFinished!);
        this.mapRenderer.updateActorPosition(actor.id, projectedSource.x, projectedSource.y, actor.x ?? 0, actor.y ?? 0, actor.actionDirection, actor, { serverControlled: true });
        return;
      }

      // Update the actor sprite in the renderer
      if (oldX !== actor.x || oldY !== actor.y) {
        // Position changed, use position update method to animate the movement
        this.mapRenderer.updateActorPosition(
          actor.id,
          oldX,
          oldY,
          actor.x ?? 0,
          actor.y ?? 0,
          actor.actionDirection,
          actor,
        );
      } else if (actor.actionDirection != null) {
        // Only direction changed
        const controller = this.mapRenderer.getMovementController();
        controller.handleDirectionUpdate(
          actor.id,
          actor.actionDirection,
        );
      } else if (actor.frame != null || actor.flipX != null) {
        // Only animation changed, update the sprite directly
        this.mapRenderer.updateActorAnimation(
          actor.id,
          actor.frame,
          actor.flipX,
        );
      }
    } else {
      // If the actor isn't in our local data, it might be a new actor moving into view
      this.actors.push(actor);
      this.playerMovementController.updateBlockingActor(actor);
      emitCaptureQuestTestEvent("cq:actorSpawned", this.toTestActor(actor));
      emitCaptureQuestTestEvent("cq:actorsChanged", {
        actors: this.actors.map((existingActor) =>
          this.toTestActor(existingActor),
        ),
      });

      // Preload the actor sprite and then render it
      const characterId = usePlayerCharacterStore.getState().characterProfile.id;
      this.actorManager.preloadActorSprites([actor]).then(() => {
        if (!this.sys.isActive() || this.actorCache.get(actor.id) !== actor
          || usePlayerCharacterStore.getState().characterProfile.id !== characterId
          || !this.shouldRenderActorInCurrentView(actor)) return;
        this.mapRenderer.renderActor(actor);
      });
    }
  }

  handleResize() {
    this.cameraController.handleResize();
    this.uiManager.handleResize();
    this.overlays?.positionSafariHUD();
  }

  private snapCameraToScreenPixels(): void {
    const camera = this.cameras?.main;
    if (!camera || camera.zoom < 1) return;
    const zoom = camera.zoom;
    camera.scrollX = Math.round(camera.scrollX * zoom) / zoom;
    camera.scrollY = Math.round(camera.scrollY * zoom) / zoom;
  }

  update() {
    this.interactionController?.update();
    this.mapLoader?.updateOverworldStreaming();
  }

  public getWorldInputFreezeReason(): WorldInputFreezeReason | null {
    if (this.mapLoadInProgress || this.interactionController?.isInstantWarpPending()) return "map_loading";
    const existingReason = getWorldInputFreezeReason({
      cutsceneInputLocked: this.cutsceneInputLocked || this.warpExitInputLocked,
    });
    if (existingReason) return existingReason;
    return useGameStatusStore.getState().isCameraFollowEnabled
      ? null
      : "map_view";
  }

  public isWorldInputFrozen(): boolean {
    return this.warpManager?.isActivationPending() === true || this.getWorldInputFreezeReason() !== null;
  }

  private setCutsceneInputLocked(locked: boolean): void {
    this.cutsceneInputLocked = locked;
    if (locked) {
      this.cancelWorldInput();
    }
  }

  private setWarpExitInputLocked(locked: boolean): void {
    this.warpExitInputLocked = locked;
    if (locked) {
      this.cancelWorldInput();
    }
  }

  private isWarpExitAnimationPending(): boolean {
    return (
      this.warpExitInputLocked ||
      this.warpAnimationStartX != null ||
      this.warpAnimationStartY != null
    );
  }

  public async playPendingWarpExitAnimation(delayMs = 0): Promise<void> {
    const startX = this.warpAnimationStartX;
    const startY = this.warpAnimationStartY;
    const destX = this.warpAnimationDestX;
    const destY = this.warpAnimationDestY;
    const direction = this.warpAnimationDirection ?? "DOWN";

    this.warpAnimationStartX = null;
    this.warpAnimationStartY = null;
    this.warpAnimationDestX = null;
    this.warpAnimationDestY = null;
    this.warpAnimationDirection = null;

    if (
      startX == null ||
      startY == null ||
      destX == null ||
      destY == null ||
      !this.playerActor
    ) {
      return;
    }

    this.setWarpExitInputLocked(true);
    try {
      if (delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
      if (!this.sys.isActive() || !this.playerActor) return;

      this.playerActor.x = startX;
      this.playerActor.y = startY;
      this.playerActor.actionDirection = direction;
      this.playerMovementController.syncPosition(startX, startY);
      this.playerMovementController.syncDirection(direction);
      this.mapRenderer.snapActorPosition(
        this.playerActor.id,
        startX,
        startY,
        direction,
        this.playerActor,
      );

      await this.playerMovementController.animateCommittedStepToward(
        destX,
        destY,
        direction,
      );

      if (!this.sys.isActive() || !this.playerActor) return;

      this.playerActor.x = destX;
      this.playerActor.y = destY;
      this.playerActor.actionDirection = direction;
      this.playerMovementController.syncPosition(destX, destY);
      this.playerMovementController.syncDirection(direction);
      this.mapRenderer.snapActorPosition(
        this.playerActor.id,
        destX,
        destY,
        direction,
        this.playerActor,
      );
      this.updateCameraFollow();
    } finally {
      this.setWarpExitInputLocked(false);
    }
  }

  private cancelWorldInput(): void {
    this.playerMovementController?.stopMovement();
    this.warpManager?.cancelPendingWarp();
  }

  cleanupResources() {
    autoplayController.registerSceneBridge(null);
    this.actorDespawnMarkers.clear();
    window.removeEventListener("cq:fishingUse",this.fishingUseHandler);
    window.removeEventListener("cq:stateFieldUse",this.stateFieldUseHandler);
    window.removeEventListener("cq:warpHomeUse",this.warpHomeUseHandler);
    window.removeEventListener("cq:fieldTravelUse",this.fieldTravelUseHandler);
    window.removeEventListener("cq:cutUse",this.cutUseHandler);
    window.removeEventListener("cq:bicycleUse", this.bicycleUseHandler);
    window.removeEventListener("cq:escapeRopeUse", this.escapeRopeUseHandler);
    this.playerMovementController?.retireFieldCommands();
    this.inventorySceneUnsubscribe?.();
    this.inventorySceneUnsubscribe = null;
    this.battleSceneUnsubscribe?.();
    this.battleSceneUnsubscribe = null;
    // Explicit reset also cleans up before Phaser shutdown. Remove both hooks
    // so subsequent create calls install exactly one pair for the new lifetime.
    this.events.off("shutdown", this.cleanupResources, this);
    this.events.off("destroy", this.cleanupResources, this);
    this.warpExitInputLocked = false;
    clearCaptureQuestTileViewerDiagnostics();

    // Reduced logging
    if (process.env.NODE_ENV === "development") {
      console.log("Cleaning up resources");
    }

    this.interactionController?.cleanup();
    this.mapLoader?.cleanup();
    this.warpEvents?.cleanup();
    this.eventBridge?.cleanup();
    this.debugOverlay?.cleanup();
    this.proceduralOverworldPreview?.unregister();
    this.proceduralOverworldPreview?.clear();
    this.trainerEncounterPresenter?.cleanup();
    this.overlays?.cleanup();
    this.cutsceneController?.cleanup();

    // Clean up WebTransport subscriptions
    this.serverPlayerMovementUnsubscribe?.();
    this.serverPlayerMovementUnsubscribe = null;
    if (this.actorUpdateUnsubscribe) {
      this.actorUpdateUnsubscribe();
      this.actorUpdateUnsubscribe = null;
    }

    if (this.actorDespawnUnsubscribe) {
      this.actorDespawnUnsubscribe();
      this.actorDespawnUnsubscribe = null;
    }


    if (this.gameStatusUnsubscribe) {
      this.gameStatusUnsubscribe();
      this.gameStatusUnsubscribe = null;
    }

    if (this.battleInputFreezeUnsubscribe) {
      this.battleInputFreezeUnsubscribe();
      this.battleInputFreezeUnsubscribe = null;
    }

    if (this.bicycleStateUnsubscribe) {
      this.bicycleStateUnsubscribe();
      this.bicycleStateUnsubscribe = null;
    }

    if (this.trainerEncounterUnsubscribe) {
      this.trainerEncounterUnsubscribe();
      this.trainerEncounterUnsubscribe = null;
    }

    if (this.uiManager) {
      this.uiManager.destroy();
    }

    // Clean up tile editor listeners
    this.cleanupTileEditorListeners();

    // Clear any pending warp state
    if (this.warpManager) {
      this.warpManager.cleanup();
    }

    if (this.playerMovementController) {
      this.playerMovementController.clear();
    }

    // Clean up other resources
    if (this.mapRenderer) {
      try {
        this.mapRenderer.clear();
      } catch (error) {
        console.error("Error clearing map renderer:", error);
      }
    }

    if (this.tileManager) {
      try {
        this.tileManager.clearCache();
      } catch (error) {
        console.error("Error clearing tile manager cache:", error);
      }
    }

    if (this.actorManager) {
      try {
        this.actorManager.clearCache();
      } catch (error) {
        console.error("Error clearing actor manager cache:", error);
      }
    }

    // Clear all data
    this.tiles = [];
    this.items = [];
    this.warps = [];
    this.actors = [];
    this.tileLookup.clear();

    // Remove the map container and all its children
    if (this.mapContainer) {
      try {
        this.mapContainer.removeAll(true);
        this.mapContainer.destroy();
      } catch (error) {
        console.error("Error destroying map container:", error);
      }
    }

    // Remove resize and prerender listeners
    this.scale.off("resize", this.handleResize, this);
    this.events.off("prerender", this.snapCameraToScreenPixels, this);

    // Remove all event listeners
    this.input.off("pointermove");
    this.events.off("warpClicked");
  }

  resetScene(resetCamera: boolean = true) {
    useGameStatusStore.getState().setWarpMode(false);

    // First, store any data we need to pass to the new scene
    const data = {
      destinationMapId: this.game.registry.get("destinationMapId"),
      useOverworldSavedCamera: this.game.registry.get(
        "useOverworldSavedCamera",
      ),
      destinationX: this.game.registry.get("destinationX"),
      destinationY: this.game.registry.get("destinationY"),
      warpAnimationStartX: this.game.registry.get("warpAnimationStartX"),
      warpAnimationStartY: this.game.registry.get("warpAnimationStartY"),
      warpAnimationDestX: this.game.registry.get("warpAnimationDestX"),
      warpAnimationDestY: this.game.registry.get("warpAnimationDestY"),
      warpAnimationDirection: this.game.registry.get("warpAnimationDirection"),
    };

    // Only reset the camera if explicitly requested AND we're not trying to preserve state
    const preservingCameraState =
      data.useOverworldSavedCamera === true;

    if (resetCamera && !preservingCameraState && this.cameraController) {
      this.cameraController.resetCamera();
    }

    // Clean up resources
    this.cleanupResources();

    // Use a simpler approach - just restart the scene once
    this.scene.restart(data);
  }
}
