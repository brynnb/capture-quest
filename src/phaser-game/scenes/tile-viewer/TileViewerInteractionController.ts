import {sendPickupCommand} from "../../services/InventoryCommandService";
import { Scene } from "phaser";
import {WorldSocket} from "@/net/index";
import usePlayerCharacterStore from "@/stores/PlayerCharacterStore";
import useGameScreenStore from "@/stores/GameScreenStore";
import {readTrainerInteraction} from "../../services/TrainerInteractionService";
import { PhaserActor } from "@/net/generated/world_api";
import usePokemonPCStore from "@/stores/PokemonPCStore";
import type { PCInteractionSource } from "@/net/generated/world_api";
import useGameStatusStore from "@/stores/GameStatusStore";
import useAutoplayStore from "@/stores/AutoplayStore";
import usePlayerInteractionStore from "@/stores/PlayerInteractionStore";
import usePokemonDialogueStore from "@/stores/PokemonDialogueStore";
import useSlotMachineStore from "@/stores/SlotMachineStore";
import { TILE_SIZE } from "../../constants";
import { CameraController } from "../../controllers/CameraController";
import {
  CONFIRM_INSTANT_WARP_EVENT,
  isCompactTouchLayout,
} from "../../instantWarp";
import { PlayerMovementController } from "../../controllers/PlayerMovementController";
import { WarpManager } from "../../managers";
import { UiManager } from "../../managers/UiManager";
import { MapDataService } from "../../services/MapDataService";
import { MapRenderer } from "../../renderers/MapRenderer";
import {
  fetchDialogueWithBranching,
  parseDialogueText,
} from "../../services/DialogueService";
import {
  sendDialogueChoice,
} from "../../services/PhaserNetworkService";
import * as PhaserNet from "../../services/PhaserNetworkService";
import { TileViewerOverlays } from "./TileViewerOverlays";
import {
  MOBILE_INTERACT_EVENT,
  MOBILE_MOVE_EVENT,
  type MobileMovementDirection,
} from "../../mobileControls";
import type { WorldInputFreezeReason } from "../../utils/worldInputGuard";

type MovementDirection = "UP" | "DOWN" | "LEFT" | "RIGHT";

const MOVEMENT_KEY_DIRECTIONS = {
  KeyW: "UP",
  KeyA: "LEFT",
  KeyS: "DOWN",
  KeyD: "RIGHT",
  ArrowUp: "UP",
  ArrowLeft: "LEFT",
  ArrowDown: "DOWN",
  ArrowRight: "RIGHT",
} as const;
type MovementKeyCode = keyof typeof MOVEMENT_KEY_DIRECTIONS;


interface TileViewerInteractionDeps {
  scene: Scene;
  mapDataService: () => MapDataService;
  mapRenderer: () => MapRenderer;
  uiManager: () => UiManager;
  cameraController: () => CameraController;
  playerMovementController: () => PlayerMovementController;
  warpManager: () => WarpManager;
  overlays: () => TileViewerOverlays;
  getPlayerActor: () => PhaserActor | null;
  actors: () => PhaserActor[];
  viewedMapIds: () => Set<number>;
  currentActorById: (actorId: number) => PhaserActor | null;
  isWorldInputFrozen: () => boolean;
  getWorldInputFreezeReason: () => WorldInputFreezeReason | null;
  getDisplayedMapId: () => number | null;
  ensureDisplayedTileAvailable: (x: number, y: number) => Promise<boolean>;
}

export class TileViewerInteractionController {
  private cursors?: Phaser.Types.Input.Keyboard.CursorKeys;
  // Insertion order records physical presses, independently of key repeat.
  // A tile-boundary continuation reads this directly, even while moving.
  private readonly heldMovementKeys = new Set<MovementKeyCode>();
  private keyboardListenersBound = false;
  private spaceKey?: Phaser.Input.Keyboard.Key;
  private suppressNextWorldPointerUp = false;
  private instantWarpRequestGeneration = 0;
  private instantWarpActivation: AbortController | null = null;
  private actorInteractionDemand: AbortController | null = null;
  private actorInteractionGeneration = 0;

  isInstantWarpPending(): boolean { return this.instantWarpActivation !== null; }
  private instantWarpTargetUnsubscribe: (() => void) | null = null;
  private instantWarpErrorTimer: Phaser.Time.TimerEvent | null = null;
  private readonly pointerUpHandler = (pointer: Phaser.Input.Pointer) => {
    this.handlePointerUp(pointer);
  };
  private readonly actorClickHandler = (actor: PhaserActor) => {
    void this.handleActorClicked(actor);
  };
  private readonly mapInteractivePointerDownHandler = () => {
    const gameStatus = useGameStatusStore.getState();
    if (gameStatus.isWarpMode || gameStatus.isTileManagerOpen) return;
    this.suppressNextWorldPointerUp = true;
  };
  private readonly confirmInstantWarpHandler = () => {
    void this.confirmPendingInstantWarp();
  };
  private readonly focusedButtonSpaceHandler = (event: KeyboardEvent) => {
    this.handleFocusedButtonSpace(event);
  };
  private readonly mobileMoveHandler = (event: Event) => {
    const direction = (event as CustomEvent<MobileMovementDirection>).detail;
    if (!["UP", "DOWN", "LEFT", "RIGHT"].includes(direction)) return;
    this.deps.playerMovementController().handleKeyboardMove(direction);
  };
  private readonly mobileInteractHandler = () => {
    this.activatePrimaryInteraction();
  };
  private readonly movementKeyDownHandler = (event: KeyboardEvent) => {
    const code = this.movementKeyCode(event);
    if (!code) return;
    if (!this.isKeyboardMovementAvailable()) {
      this.resetHeldMovementKeys();
      return;
    }
    if (event.repeat || this.heldMovementKeys.has(code)) return;
    this.heldMovementKeys.add(code);
  };
  private readonly movementKeyUpHandler = (event: KeyboardEvent) => {
    const code = this.movementKeyCode(event);
    if (code) this.heldMovementKeys.delete(code);
  };
  private readonly resetHeldMovementKeys = () => {
    this.heldMovementKeys.clear();
  };
  private readonly keyboardFocusHandler = () => {
    if (this.isTextInputFocused()) this.resetHeldMovementKeys();
  };
  private readonly keyboardVisibilityHandler = () => {
    if (document.hidden) this.resetHeldMovementKeys();
  };

  constructor(private readonly deps: TileViewerInteractionDeps) {}

  setup(): void {
    this.setupKeyboardInput();
    this.deps.scene.input.on("pointerup", this.pointerUpHandler);
    this.deps.scene.events.on(
      "actorClicked",
      this.actorClickHandler,
    );
    this.deps.scene.events.on(
      "mapInteractivePointerDown",
      this.mapInteractivePointerDownHandler,
    );
    window.addEventListener("keydown", this.focusedButtonSpaceHandler, true);
    window.addEventListener(MOBILE_MOVE_EVENT, this.mobileMoveHandler);
    window.addEventListener(MOBILE_INTERACT_EVENT, this.mobileInteractHandler);
    window.addEventListener(
      CONFIRM_INSTANT_WARP_EVENT,
      this.confirmInstantWarpHandler,
    );
    this.instantWarpTargetUnsubscribe = useGameStatusStore.subscribe(
      (state) => state.pendingInstantWarpTarget,
      (target) => {
        if (!target) {
          this.deps.uiManager().clearInstantWarpTarget();
          return;
        }
        this.deps.uiManager().showInstantWarpTarget(
          target.x,
          target.y,
          this.deps.cameraController().getZoom(),
        );
      },
    );
    const target = useGameStatusStore.getState().pendingInstantWarpTarget;
    if (target) {
      this.deps.uiManager().showInstantWarpTarget(
        target.x,
        target.y,
        this.deps.cameraController().getZoom(),
      );
    }
  }

  cleanup(): void {
    this.cleanupKeyboardInput();
    this.actorInteractionGeneration += 1;
    this.actorInteractionDemand?.abort();
    this.actorInteractionDemand = null;
    this.instantWarpRequestGeneration += 1;
    this.instantWarpActivation?.abort();
    this.clearInstantWarpLoadError();
    this.deps.scene.input.off("pointerup", this.pointerUpHandler);
    this.deps.scene.events.off("actorClicked", this.actorClickHandler);
    this.deps.scene.events.off(
      "mapInteractivePointerDown",
      this.mapInteractivePointerDownHandler,
    );
    window.removeEventListener("keydown", this.focusedButtonSpaceHandler, true);
    window.removeEventListener(MOBILE_MOVE_EVENT, this.mobileMoveHandler);
    window.removeEventListener(MOBILE_INTERACT_EVENT, this.mobileInteractHandler);
    window.removeEventListener(
      CONFIRM_INSTANT_WARP_EVENT,
      this.confirmInstantWarpHandler,
    );
    this.instantWarpTargetUnsubscribe?.();
    this.instantWarpTargetUnsubscribe = null;
    this.deps.uiManager().clearInstantWarpTarget();
    this.suppressNextWorldPointerUp = false;
  }

  update(): void {
    this.deps.uiManager().updateInstantWarpTargetZoom(
      this.deps.cameraController().getZoom(),
    );
    this.handleKeyboardInteract();

    const movement = this.deps.playerMovementController();
    // The controller owns visual/input guards. Its public busy state also
    // includes pending receipts, which must not delay a fresh movement intent.
    // Sampling here still retires held keys promptly when a panel opens.
    const dir = this.getKeyboardDirection();
    if (dir) {
      useAutoplayStore.getState().notifyManualInput();
      movement.handleKeyboardMove(dir);
    }

    if (
      this.cursors &&
      !useGameStatusStore.getState().isCameraFollowEnabled &&
      !this.isTextInputFocused()
    ) {
      this.deps.cameraController().update(this.cursors);
    }
  }

  getKeyboardDirection(): MovementDirection | null {
    if (!this.isKeyboardMovementAvailable()) {
      this.resetHeldMovementKeys();
      return null;
    }
    const followCamera = useGameStatusStore.getState().isCameraFollowEnabled;
    const held = Array.from(this.heldMovementKeys);
    for (let i = held.length - 1; i >= 0; i--) {
      const code = held[i];
      // Arrow keys pan the free camera; WASD keeps its existing behavior.
      if (code.startsWith("Arrow") && !followCamera) continue;
      return MOVEMENT_KEY_DIRECTIONS[code];
    }
    return null;
  }

  private isKeyboardMovementAvailable(): boolean {
    return Boolean(this.deps.scene.input.keyboard) &&
      this.deps.scene.input.keyboard?.enabled !== false &&
      this.deps.scene.sys.isActive() &&
      !document.hidden &&
      !this.isTextInputFocused() &&
      !this.deps.isWorldInputFrozen();
  }

  private movementKeyCode(event: KeyboardEvent): MovementKeyCode | null {
    const code = event.code || (event.key.length === 1
      ? `Key${event.key.toUpperCase()}` : event.key);
    return Object.prototype.hasOwnProperty.call(MOVEMENT_KEY_DIRECTIONS, code)
      ? code as MovementKeyCode : null;
  }

  private cleanupKeyboardInput(): void {
    this.resetHeldMovementKeys();
    if (!this.keyboardListenersBound) return;
    window.removeEventListener("keydown", this.movementKeyDownHandler, true);
    window.removeEventListener("keyup", this.movementKeyUpHandler, true);
    window.removeEventListener("blur", this.resetHeldMovementKeys);
    document.removeEventListener("focusin", this.keyboardFocusHandler);
    document.removeEventListener("visibilitychange", this.keyboardVisibilityHandler);
    this.deps.scene.events.off("pause", this.resetHeldMovementKeys);
    this.deps.scene.events.off("sleep", this.resetHeldMovementKeys);
    this.keyboardListenersBound = false;
  }

  private setupKeyboardInput(): void {
    if (!this.deps.scene.input.keyboard || this.keyboardListenersBound) return;

    this.resetHeldMovementKeys();
    window.addEventListener("keydown", this.movementKeyDownHandler, true);
    window.addEventListener("keyup", this.movementKeyUpHandler, true);
    window.addEventListener("blur", this.resetHeldMovementKeys);
    document.addEventListener("focusin", this.keyboardFocusHandler);
    document.addEventListener("visibilitychange", this.keyboardVisibilityHandler);
    this.deps.scene.events.on("pause", this.resetHeldMovementKeys);
    this.deps.scene.events.on("sleep", this.resetHeldMovementKeys);
    this.keyboardListenersBound = true;
    this.cursors = this.deps.scene.input.keyboard.createCursorKeys();
    this.spaceKey = this.deps.scene.input.keyboard.addKey(
      Phaser.Input.Keyboard.KeyCodes.SPACE,
      false,
    );
    this.deps.scene.input.keyboard.removeCapture([
      Phaser.Input.Keyboard.KeyCodes.UP,
      Phaser.Input.Keyboard.KeyCodes.DOWN,
      Phaser.Input.Keyboard.KeyCodes.LEFT,
      Phaser.Input.Keyboard.KeyCodes.RIGHT,
      Phaser.Input.Keyboard.KeyCodes.SPACE,
    ]);
  }

  private handlePointerUp(pointer: Phaser.Input.Pointer): void {
    if (this.suppressNextWorldPointerUp) {
      this.suppressNextWorldPointerUp = false;
      return;
    }
    const gameStatus = useGameStatusStore.getState();
    if (gameStatus.isTileManagerOpen) {
      // TileViewer owns editor pointer down/move/up as one coherent gesture,
      // including consuming camera-pan markers after View Map drags.
      return;
    }
    if (this.deps.cameraController().consumePointerGesture(pointer.id)) return;
    if (pointer.getDistance() >= 10) return;

    const freezeReason = this.deps.getWorldInputFreezeReason();
    if (gameStatus.isWarpMode) {
      if (freezeReason && freezeReason !== "map_view") return;
    } else if (freezeReason) {
      return;
    }

    const worldPoint = this.deps.scene.cameras.main.getWorldPoint(
      pointer.x,
      pointer.y,
    );

    useAutoplayStore.getState().notifyManualInput();

    if (gameStatus.isWarpMode) {
      void this.handleWarpModeClick(worldPoint.x, worldPoint.y);
      return;
    }

    const clickTileX = Math.floor(worldPoint.x / TILE_SIZE);
    const clickTileY = Math.floor(worldPoint.y / TILE_SIZE);
    const myCharId = usePlayerCharacterStore.getState().characterProfile.id;
    const clickedRemotePlayer = this.deps
      .actors()
      .find(
        (a) =>
          a.objectType === "player" &&
          typeof a.internalId === "number" &&
          a.internalId > 0 &&
          a.internalId !== myCharId &&
          a.x === clickTileX &&
          a.y === clickTileY,
      );
    if (clickedRemotePlayer && clickedRemotePlayer.internalId) {
      usePlayerInteractionStore.getState().openPlayerMenu({
        characterId: clickedRemotePlayer.internalId,
        actorId: clickedRemotePlayer.id,
        name: clickedRemotePlayer.name || "Trainer",
        spriteName: clickedRemotePlayer.spriteName,
      });
      return;
    }

    const pcSource = this.pcSources().find(source => source.x === clickTileX && (source.y === clickTileY || source.y + 1 === clickTileY));
    if (pcSource) {
      this.requestPokemonPCInteraction(pcSource);
      return;
    }

    const gameCornerMapId = 135;
    if (
      this.deps.viewedMapIds().has(gameCornerMapId) &&
      this.deps.overlays().isSlotMachineTile(clickTileX, clickTileY)
    ) {
      const playerPos = this.deps
        .playerMovementController()
        .getCurrentPosition();
      const dist =
        Math.abs(playerPos.x - clickTileX) + Math.abs(playerPos.y - clickTileY);
      if (dist <= 2) {
        useSlotMachineStore.getState().openSlotMachine(clickTileX, clickTileY);
        return;
      }
    }

    const clickedWarp = this.deps.warpManager().getWarpAt(clickTileX, clickTileY);
    if (clickedWarp) {
      this.deps.scene.events.emit("warpClicked", clickedWarp);
      return;
    }

    this.deps.playerMovementController().handleTileClick(
      worldPoint.x,
      worldPoint.y,
    );
  }

  private async handleWarpModeClick(
    worldX: number,
    worldY: number,
  ): Promise<void> {
    const requestGeneration = ++this.instantWarpRequestGeneration;
    const tileX = Math.floor(worldX / TILE_SIZE);
    const tileY = Math.floor(worldY / TILE_SIZE);
    const mapId = this.deps.getDisplayedMapId();
    const compactTouchLayout = isCompactTouchLayout();
    const gameStatus = useGameStatusStore.getState();

    // A new mobile tap supersedes the prior choice immediately. Otherwise a
    // failed or empty second tile could leave Confirm pointing at the old tile.
    if (compactTouchLayout) gameStatus.clearPendingInstantWarpTarget();
    this.clearInstantWarpLoadError();

    if (mapId == null) {
      return;
    }

    let tileAvailable: boolean;
    try {
      tileAvailable = await this.deps.ensureDisplayedTileAvailable(tileX, tileY);
    } catch (error) {
      if (requestGeneration !== this.instantWarpRequestGeneration) return;
      console.warn("[InstantWarp] Failed to verify selected tile:", error);
      this.showInstantWarpLoadError(
        "Couldn't load that tile. Tap a tile again to retry.",
      );
      return;
    }
    if (!tileAvailable) return;

    if (requestGeneration !== this.instantWarpRequestGeneration) return;

    const currentStatus = useGameStatusStore.getState();
    const freezeReason = this.deps.getWorldInputFreezeReason();
    if (
      !currentStatus.isWarpMode ||
      currentStatus.isMapLoading ||
      mapId !== this.deps.getDisplayedMapId() ||
      (freezeReason !== null && freezeReason !== "map_view")
    ) {
      return;
    }

    const target = { mapId, x: tileX, y: tileY };
    if (compactTouchLayout) {
      currentStatus.setPendingInstantWarpTarget(target);
      return;
    }

    await this.commitInstantWarp(target);
  }

  private async confirmPendingInstantWarp(): Promise<void> {
    const requestGeneration = ++this.instantWarpRequestGeneration;
    const gameStatus = useGameStatusStore.getState();
    const target = gameStatus.pendingInstantWarpTarget;
    const freezeReason = this.deps.getWorldInputFreezeReason();
    if (
      !gameStatus.isWarpMode ||
      gameStatus.isMapLoading ||
      !target ||
      (freezeReason !== null && freezeReason !== "map_view") ||
      target.mapId !== this.deps.getDisplayedMapId()
    ) {
      gameStatus.clearPendingInstantWarpTarget();
      return;
    }

    let tileAvailable: boolean;
    try {
      tileAvailable = await this.deps.ensureDisplayedTileAvailable(
        target.x,
        target.y,
      );
    } catch (error) {
      if (requestGeneration !== this.instantWarpRequestGeneration) return;
      console.warn("[InstantWarp] Failed to verify pending tile:", error);
      this.showInstantWarpLoadError(
        "Couldn't verify that tile. Tap Confirm Warp to retry.",
      );
      return;
    }

    if (!tileAvailable) {
      gameStatus.clearPendingInstantWarpTarget();
      return;
    }

    if (requestGeneration !== this.instantWarpRequestGeneration) return;

    const currentStatus = useGameStatusStore.getState();
    const currentFreezeReason = this.deps.getWorldInputFreezeReason();
    if (currentStatus.pendingInstantWarpTarget !== target) return;
    if (
      !currentStatus.isWarpMode ||
      currentStatus.isMapLoading ||
      target.mapId !== this.deps.getDisplayedMapId() ||
      (currentFreezeReason !== null && currentFreezeReason !== "map_view")
    ) {
      currentStatus.clearPendingInstantWarpTarget();
      return;
    }

    await this.commitInstantWarp(target);
  }

  private showInstantWarpLoadError(message: string): void {
    const status = useGameStatusStore.getState();
    const freezeReason = this.deps.getWorldInputFreezeReason();
    if (
      !status.isWarpMode ||
      status.isMapLoading ||
      (freezeReason !== null && freezeReason !== "map_view")
    ) {
      return;
    }

    this.clearInstantWarpLoadError();
    this.deps.uiManager().setLoadingText(message);
    this.instantWarpErrorTimer = this.deps.scene.time.delayedCall(4000, () => {
      this.instantWarpErrorTimer = null;
      if (!useGameStatusStore.getState().isMapLoading) {
        this.deps.uiManager().hideLoadingText();
      }
    });
  }

  private clearInstantWarpLoadError(): void {
    if (!this.instantWarpErrorTimer) return;
    this.instantWarpErrorTimer.destroy();
    this.instantWarpErrorTimer = null;
    if (!useGameStatusStore.getState().isMapLoading) {
      this.deps.uiManager().hideLoadingText();
    }
  }

  private async commitInstantWarp(target: {
    mapId: number;
    x: number;
    y: number;
  }): Promise<void> {
    if (this.instantWarpActivation) return;
    const abort = new AbortController();
    this.instantWarpActivation = abort;
    const movement = this.deps.playerMovementController();
    movement.stopMovement();
    let settleTimer: ReturnType<typeof setTimeout> | undefined;
    try {
      const actor = this.deps.getPlayerActor();
      if (actor) {
        await Promise.race([
          this.deps.mapRenderer().waitForActorIdle(actor.id),
          new Promise<never>((_, reject) => {
            settleTimer = setTimeout(() => reject(new Error("Movement did not settle")), 1200);
          }),
        ]);
      }
      if (abort.signal.aborted || !this.deps.scene.sys.isActive()) return;
      const result = await this.deps.mapDataService().instantWarp(
        target.mapId, target.x, target.y, movement.getCurrentDirection(), abort.signal,
      );
      if (abort.signal.aborted || !this.deps.scene.sys.isActive()) return;
      useGameStatusStore.getState().setWarpMode(false);
      window.dispatchEvent(new CustomEvent("warpTileTeleport", {
        detail: { ...result, serverCommitted: true },
      }));
      if (movement.getCurrentMapId() === result.mapId) {
        useGameStatusStore.getState().setCameraFollowEnabled(true);
        await movement.reconcileActors(abort.signal);
      }
    } catch (error) {
      if (!abort.signal.aborted) {
        console.warn("[InstantWarp] Activation failed:", error);
        // Release input before showing an error so Confirm/tap can retry.
        this.instantWarpActivation = null;
        this.showInstantWarpLoadError("Couldn't warp to that tile. Try again.");
      }
    } finally {
      if (settleTimer !== undefined) clearTimeout(settleTimer);
      if (this.instantWarpActivation === abort) this.instantWarpActivation = null;
    }
  }

  private async handleActorClicked(actor: PhaserActor): Promise<void> {
    if (this.deps.isWorldInputFrozen()) return;
    const myCharId = usePlayerCharacterStore.getState().characterProfile.id;
    if (
      actor.objectType === "player" &&
      typeof actor.internalId === "number" &&
      actor.internalId > 0 &&
      actor.internalId !== myCharId
    ) {
      usePlayerInteractionStore.getState().openPlayerMenu({
        characterId: actor.internalId,
        actorId: actor.id,
        name: actor.name || "Trainer",
        spriteName: actor.spriteName,
      });
      return;
    }
    this.actorInteractionGeneration += 1;
    this.actorInteractionDemand?.abort();
    const demand=new AbortController();this.actorInteractionDemand=demand;
    try {
      if (!(await this.ensureActorInteractionReachable(actor)) || demand.signal.aborted) return;
      await this.performActorInteraction(actor,demand.signal);
    } catch(error) {
      if(!demand.signal.aborted && !(error instanceof DOMException && error.name==="AbortError"))console.warn("[TileViewer] Interaction could not complete:",error);
    } finally {if(this.actorInteractionDemand===demand)this.actorInteractionDemand=null;}
  }

  private async performActorInteraction(actor: PhaserActor, signal:AbortSignal): Promise<void> {
    const source={x:actor.x,y:actor.y,mapId:actor.mapId,text:actor.text,trainerClass:actor.trainerClass,party:actor.trainerPartyIndex};
    const player=this.deps.playerMovementController().getCurrentPosition();
    const displayedMap=this.deps.getDisplayedMapId();
    const interactionGeneration=this.actorInteractionGeneration;
    const transportGeneration=WorldSocket.sessionGeneration;
    const characterId=usePlayerCharacterStore.getState().characterProfile.id;
    const screen=useGameScreenStore.getState().currentScreen;
    const current=()=>{
      const target=this.deps.currentActorById(actor.id);
      const position=this.deps.playerMovementController().getCurrentPosition();
      return !signal.aborted && this.actorInteractionGeneration===interactionGeneration && WorldSocket.sessionGeneration===transportGeneration && usePlayerCharacterStore.getState().characterProfile.id===characterId && useGameScreenStore.getState().currentScreen===screen && this.deps.getDisplayedMapId()===displayedMap && position.x===player.x && position.y===player.y && !!target && target.x===source.x && target.y===source.y && target.mapId===source.mapId && target.text===source.text && target.trainerClass===source.trainerClass && target.trainerPartyIndex===source.party;
    };
    if (this.isBikeShopClerk(actor)) {
      const startedScript = await PhaserNet.tryScriptedEventInteraction(actor.id);
      if (startedScript || !current()) return;

      console.warn("[TileViewer] Bike Shop clerk has no eligible scripted event");
      return;
    }

    if (actor.spriteName === "SPRITE_CLERK") {
      const startedScript = await PhaserNet.tryScriptedEventInteraction(actor.id);
      if (startedScript || !current()) return;

      console.log(`[TileViewer] Clerk clicked on map ${actor.mapId}, opening shop`);
      await PhaserNet.sendCQMerchantOpen(actor.id);
      return;
    }

    const elevatorMapIds = [127, 203, 236];
    if (actor.objectType === "sign" && elevatorMapIds.includes(actor.mapId)) {
      console.log(`[TileViewer] Elevator panel clicked on map ${actor.mapId}`);
      await this.deps.playerMovementController().useElevator((floors,signal)=>this.deps.overlays().showElevatorMenu(floors,signal));
      return;
    }

    const startedScript = await PhaserNet.tryScriptedEventInteraction(actor.id);
    if (startedScript || !current()) return;

    if (actor.trainerClass && actor.trainerPartyIndex !== undefined) {
      const trainer = await readTrainerInteraction(actor.id,signal);
      if(!current() || this.deps.isWorldInputFrozen())return;
      if (trainer?.success) {
        const lines = trainer.dialogue
          ? parseDialogueText(trainer.dialogue)
          : [];
        const startBattle = () => {
          if (current() && trainer.shouldBattle) {
            PhaserNet.sendTrainerBattleStart(actor.id);
          }
        };
        if (lines.length > 0) {
          usePokemonDialogueStore
            .getState()
            .openDialogue(lines, null, actor.id, startBattle);
        } else {
          startBattle();
        }
        return;
      }
    }

    if (actor.objectType === "item") {
      console.log(
        `[TileViewer] Item ball clicked: ${actor.name} (actor ${actor.id})`,
      );
      void sendPickupCommand(actor.id,signal=>this.deps.playerMovementController().reconcileActors(signal));
      return;
    }

    if (!actor.text) {
      console.log(`[TileViewer] Actor ${actor.name} has no text constant`);
      return;
    }

    console.log(
      `[TileViewer] Actor clicked: ${actor.name} (${actor.objectType}), text: ${actor.text}`,
    );

    const result = await fetchDialogueWithBranching(actor.text,signal);
    if(!current() || this.deps.isWorldInputFrozen())return;
    if (result.lines.length === 0) {
      console.warn(`[TileViewer] No dialogue found for ${actor.text}`);
      return;
    }

    const speakerName = actor.objectType === "sign" ? null : actor.name || null;
    if (result.hasBranching && result.branchingPrompt) {
      const textConstant = actor.text;
      const actorId = actor.id;
      const prompt = result.branchingPrompt;
      usePokemonDialogueStore
        .getState()
        .openDialogue(result.lines, speakerName, actor.id, () => {
          usePokemonDialogueStore.getState().showChoice(prompt, (yes) => {
            sendDialogueChoice(textConstant, yes, actorId);
          });
        });
      return;
    }

    usePokemonDialogueStore
      .getState()
      .openDialogue(result.lines, speakerName, actor.id);
  }

  private handleKeyboardInteract(): void {
    if (!this.spaceKey) return;
    if (!Phaser.Input.Keyboard.JustDown(this.spaceKey)) return;
    this.activatePrimaryInteraction();
  }

  public activatePrimaryInteraction(): void {
    if (this.isTextInputFocused()) return;
    if (this.deps.isWorldInputFrozen()) return;
    if (this.deps.playerMovementController().getIsMoving()) return;

    const position = this.deps.playerMovementController().getCurrentPosition();
    const pcSource = this.pcSources().find(source => source.x === position.x && source.y + 1 === position.y);
    if (pcSource) {
      this.requestPokemonPCInteraction(pcSource);
      return;
    }

    const actor = this.findInteractableActorInFront();
    if (!actor) {
      this.deps.playerMovementController().handleFieldMoveInteractionInFront();
      return;
    }

    this.deps.scene.events.emit("actorClicked", actor);
  }

  private handleFocusedButtonSpace(event: KeyboardEvent): void {
    if (event.key !== " " && event.code !== "Space") return;

    const activeEl = document.activeElement;
    if (!(activeEl instanceof HTMLElement)) return;
    if (!this.isButtonLikeElement(activeEl)) return;

    event.preventDefault();
    activeEl.blur();
  }

  private isTextInputFocused(): boolean {
    const activeEl = document.activeElement;
    if (!activeEl) return false;
    return (
      activeEl.tagName === "INPUT" ||
      activeEl.tagName === "TEXTAREA" ||
      (activeEl instanceof HTMLElement && activeEl.isContentEditable)
    );
  }

  private isButtonLikeElement(element: HTMLElement): boolean {
    if (element.tagName === "BUTTON") return true;
    if (element.getAttribute("role") === "button") return true;
    if (element.tagName !== "INPUT") return false;

    const type = (element.getAttribute("type") || "text").toLowerCase();
    return ["button", "submit", "reset", "image"].includes(type);
  }

  private isBikeShopClerk(actor: PhaserActor): boolean {
    return (
      actor.spriteName === "SPRITE_BIKE_SHOP_CLERK" ||
      actor.text === "TEXT_BIKESHOP_CLERK" ||
      actor.name === "BikeShop_NPC_1"
    );
  }

  private pcSources(): PCInteractionSource[] {
    const mapId = this.deps.getPlayerActor()?.mapId;
    return usePokemonPCStore.getState().sources.filter(source => source.mapId === mapId);
  }

  private requestPokemonPCInteraction(source: PCInteractionSource): void {
    const movement = this.deps.playerMovementController();
    const openPC = () => {
      if (!this.pcSources().some(current => current.id === source.id)) return;
      if (movement.faceTile(source.x,source.y)) void PhaserNet.sendPokemonPCOpen(source.id);
    };
    const player = movement.getCurrentPosition();
    if (player.x === source.x && player.y === source.y+1) { openPC(); return; }
    if (!movement.requestPathToTile(source.x,source.y+1,openPC)) console.warn("[TileViewer] PC is not reachable from here");
  }

  private findInteractableActorInFront(): PhaserActor | null {
    const movement = this.deps.playerMovementController();
    const position = movement.getCurrentPosition();
    const direction = movement.getCurrentDirection();
    const delta = this.directionDelta(direction);
    if (!delta) return null;

    const targetX = position.x + delta.dx;
    const targetY = position.y + delta.dy;
    const actorTiles = [{ x: targetX, y: targetY }];
    if (movement.isTalkOverTile(targetX, targetY)) {
      actorTiles.push({ x: targetX + delta.dx, y: targetY + delta.dy });
    }

    return (
      this.deps.actors().find((actor) => {
        if (!this.shouldPathBeforeActorInteraction(actor)) return false;
        const actorPosition = this.deps
          .mapRenderer()
          .getActorTilePosition(actor.id);
        const actorX = actorPosition?.x ?? actor.x;
        const actorY = actorPosition?.y ?? actor.y;
        return actorTiles.some((tile) => actorX === tile.x && actorY === tile.y);
      }) ?? null
    );
  }

  private directionDelta(direction: string): { dx: number; dy: number } | null {
    switch (direction.toUpperCase()) {
      case "UP":
        return { dx: 0, dy: -1 };
      case "DOWN":
        return { dx: 0, dy: 1 };
      case "LEFT":
        return { dx: -1, dy: 0 };
      case "RIGHT":
        return { dx: 1, dy: 0 };
      default:
        return null;
    }
  }

  private async ensureActorInteractionReachable(actor: PhaserActor): Promise<boolean> {
    if (!this.shouldPathBeforeActorInteraction(actor)) {
      return true;
    }

    const actorId = actor.id;
    const currentActor = this.deps.currentActorById(actorId) ?? actor;
    if (currentActor.x == null || currentActor.y == null) {
      return true;
    }

    const movement = this.deps.playerMovementController();
    if (movement.canInteractWithTile(currentActor.x, currentActor.y)) {
      movement.faceInteractionTarget(currentActor.x, currentActor.y);
      return true;
    }

    const generation=this.actorInteractionGeneration;
    movement.requestInteractionPathToMovingTarget(
      () => {
        const latestActor = this.deps.currentActorById(actorId) ?? actor;
        if (latestActor.x == null || latestActor.y == null) {
          return null;
        }
        return { x: latestActor.x, y: latestActor.y };
      },
      () => {
        const current=this.deps.currentActorById(actorId);
        if(current && generation===this.actorInteractionGeneration)void this.handleActorClicked(current);
      },
    );
    return false;
  }

  private shouldPathBeforeActorInteraction(actor: PhaserActor): boolean {
    if (actor.objectType === "player") return false;

    return Boolean(
      actor.objectType === "item" ||
        actor.objectType === "npc" ||
        actor.objectType === "sign" ||
        actor.objectType === "pc" ||
        actor.text ||
        actor.trainerClass,
    );
  }
}
