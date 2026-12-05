import React, { useEffect, useRef, useState } from "react";
import styled, { css, keyframes } from "styled-components";
import AudioManager from "@/services/audio/AudioManager";
import { GameFrameOverlay } from "@/components/Interface/GameFrameOverlay";

const TRADE_CLUB_MUSIC = "/sound/pokemon/music/pokecenter.ogg";
// In original Pokémon Red/Blue, Evolution uses MUSIC_SAFARI_ZONE.
const EVOLUTION_MUSIC = "/sound/pokemon/music/safari_zone.ogg";

const SFX_TRADE_MACHINE = "/sound/pokemon/sfx/trade_machine.ogg";
const SFX_BALL_POOF = "/sound/pokemon/sfx/ball_poof.ogg";
const SFX_TELEPORT_UP = "/sound/pokemon/sfx/teleport_enter_1.ogg";
const SFX_TELEPORT_DOWN = "/sound/pokemon/sfx/teleport_exit_1.ogg";
const SFX_TRADE_FANFARE = "/sound/pokemon/sfx/level_up.ogg";
const SFX_EVO_FANFARE = "/sound/pokemon/sfx/caught_mon.ogg";

export interface TradeSequenceProps {
  mode: "trade";
  partnerName: string;
  sentSpeciesId: number;
  sentName: string;
  receivedSpeciesId: number;
  receivedName: string;
  evolvedSpeciesId?: number;
  evolvedFromName?: string;
  evolvedToName?: string;
  onComplete: () => void;
}

export interface EvolutionSequenceProps {
  mode: "evolution";
  fromSpeciesId: number;
  fromName: string;
  toSpeciesId: number;
  toName: string;
  onComplete: () => void;
}

export type TradeAndEvolutionStageProps =
  | TradeSequenceProps
  | EvolutionSequenceProps;

type StagePhase =
  | "send_shrink"
  | "send_beam"
  | "link_cable"
  | "receive_beam"
  | "receive_reveal"
  | "evo_intro"
  | "evo_morph"
  | "evo_done"
  | "trade_done";

/* --- Keyframes --- */

const shrinkIntoBall = keyframes`
  0% { transform: scale(1); filter: brightness(1); opacity: 1; }
  55% { transform: scale(1.08); filter: brightness(3.2) saturate(0.2); opacity: 1; }
  100% { transform: scale(0.15); filter: brightness(4); opacity: 0; }
`;

const revealFromBall = keyframes`
  0% { transform: scale(0.15); filter: brightness(4); opacity: 0; }
  50% { transform: scale(1.12); filter: brightness(2.4); opacity: 1; }
  100% { transform: scale(1); filter: brightness(1); opacity: 1; }
`;

const ballShootUp = keyframes`
  0% { transform: translate(-50%, 0) scale(1); opacity: 1; }
  20% { transform: translate(-50%, -6px) scale(1.08); opacity: 1; }
  100% { transform: translate(-50%, -180px) scale(0.85); opacity: 0.9; }
`;

const ballDropDown = keyframes`
  0% { transform: translate(-50%, -180px) scale(0.85); opacity: 0.9; }
  75% { transform: translate(-50%, 0) scale(1.05); opacity: 1; }
  90% { transform: translate(-50%, -8px) scale(1); opacity: 1; }
  100% { transform: translate(-50%, 0) scale(1); opacity: 1; }
`;

const streakRight = keyframes`
  0% { left: -44px; opacity: 0.2; }
  15% { opacity: 1; }
  85% { opacity: 1; }
  100% { left: calc(100% + 44px); opacity: 0.2; }
`;

const streakLeft = keyframes`
  0% { right: -44px; opacity: 0.2; }
  15% { opacity: 1; }
  85% { opacity: 1; }
  100% { right: calc(100% + 44px); opacity: 0.2; }
`;

const beamFlowUp = keyframes`
  0% { background-position: 0 0; }
  100% { background-position: 0 -64px; }
`;

const beamFlowDown = keyframes`
  0% { background-position: 0 -64px; }
  100% { background-position: 0 0; }
`;

const flashBurst = keyframes`
  0% { opacity: 0; }
  25% { opacity: 0.95; }
  100% { opacity: 0; }
`;

const rotateRays = keyframes`
  0% { transform: translate(-50%, -50%) rotate(0deg); }
  100% { transform: translate(-50%, -50%) rotate(360deg); }
`;

const evoPulse = keyframes`
  0%, 100% { transform: scale(0.96); }
  50% { transform: scale(1.08); }
`;

const twinkle = keyframes`
  0%, 100% { opacity: 0.25; transform: scale(0.85); }
  50% { opacity: 1; transform: scale(1.25); }
`;

/* --- Styled Frame (matches PokeBattleDisplay BattleWindow + DialogueBox) --- */

const StageWindow = styled.div`
  width: min(480px, calc(100vw - 24px));
  background: #f8f8f8;
  border: 4px solid #383838;
  border-radius: 8px;
  overflow: hidden;
  box-shadow: 0 12px 36px rgba(0, 0, 0, 0.58);
  pointer-events: auto;
`;

const StageCanvas = styled.div<{ $scene: "bay" | "cable" | "evolution" }>`
  position: relative;
  height: 224px;
  overflow: hidden;
  background: ${(p) =>
    p.$scene === "cable"
      ? "linear-gradient(180deg, #0b1026 0%, #16234d 48%, #0e1736 100%)"
      : p.$scene === "evolution"
        ? "radial-gradient(circle at 50% 48%, #3c4f9c 0%, #1c2454 55%, #0c1026 100%)"
        : "linear-gradient(180deg, #5aa6d6 0%, #88c8e8 56%, #74b898 56%, #5c9e82 100%)"};
`;

const LinkTube = styled.div<{ $direction: "up" | "down" | "idle" }>`
  position: absolute;
  top: 0;
  left: 50%;
  transform: translateX(-50%);
  width: 78px;
  height: 162px;
  border-left: 4px solid #383838;
  border-right: 4px solid #383838;
  background: linear-gradient(
    90deg,
    rgba(110, 232, 255, 0.35) 0%,
    rgba(225, 252, 255, 0.72) 50%,
    rgba(110, 232, 255, 0.35) 100%
  );
  box-shadow: 0 0 22px rgba(80, 220, 255, 0.55);

  &::after {
    content: "";
    position: absolute;
    inset: 0;
    background-image: repeating-linear-gradient(
      180deg,
      rgba(255, 255, 255, 0.45) 0px,
      rgba(255, 255, 255, 0.45) 6px,
      transparent 6px,
      transparent 22px
    );
    background-size: 100% 64px;
    ${(p) =>
      p.$direction === "up"
        ? css`
            animation: ${beamFlowUp} 0.45s linear infinite;
          `
        : p.$direction === "down"
          ? css`
              animation: ${beamFlowDown} 0.45s linear infinite;
            `
          : ""}
  }
`;

const TransportPad = styled.div`
  position: absolute;
  bottom: 24px;
  left: 50%;
  transform: translateX(-50%);
  width: 156px;
  height: 36px;
  border-radius: 50%;
  background: radial-gradient(circle, #d6f8ff 0%, #5bc8e8 55%, #2b6e8c 100%);
  border: 3px solid #383838;
  box-shadow: 0 6px 14px rgba(0, 0, 0, 0.32), 0 0 18px rgba(100, 230, 255, 0.65);
`;

const CenterSprite = styled.img<{ $anim?: "shrink" | "reveal" | "evo" | "none"; $silhouette?: boolean }>`
  position: absolute;
  bottom: 42px;
  left: 50%;
  transform: translateX(-50%);
  width: 112px;
  height: 112px;
  image-rendering: pixelated;
  object-fit: contain;
  z-index: 4;
  filter: ${(p) =>
    p.$silhouette
      ? "brightness(0) invert(1) drop-shadow(0 0 14px #ffe082)"
      : "drop-shadow(0 4px 10px rgba(0,0,0,0.35))"};
  ${(p) =>
    p.$anim === "shrink"
      ? css`
          transform-origin: center bottom;
          left: calc(50% - 56px);
          transform: none;
          animation: ${shrinkIntoBall} 0.9s ease-in forwards;
        `
      : p.$anim === "reveal"
        ? css`
            transform-origin: center bottom;
            left: calc(50% - 56px);
            transform: none;
            animation: ${revealFromBall} 0.85s ease-out forwards;
          `
        : p.$anim === "evo"
          ? css`
              left: calc(50% - 56px);
              transform: none;
              animation: ${evoPulse} 0.45s ease-in-out infinite;
            `
          : ""}
`;

const PokeBallGraphic = styled.div<{ $anim?: "up" | "down" | "right" | "left" }>`
  position: absolute;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  border: 3px solid #222;
  background: linear-gradient(
    180deg,
    #e53935 0%,
    #e53935 46%,
    #222 46%,
    #222 54%,
    #f8f8f8 54%,
    #f8f8f8 100%
  );
  box-shadow: 0 0 16px rgba(130, 240, 255, 0.9);
  z-index: 5;

  &::after {
    content: "";
    position: absolute;
    top: 50%;
    left: 50%;
    width: 10px;
    height: 10px;
    transform: translate(-50%, -50%);
    border-radius: 50%;
    background: #fff;
    border: 2.5px solid #222;
  }

  ${(p) =>
    p.$anim === "up"
      ? css`
          bottom: 52px;
          left: 50%;
          animation: ${ballShootUp} 1.2s ease-in forwards;
        `
      : p.$anim === "down"
        ? css`
            bottom: 52px;
            left: 50%;
            animation: ${ballDropDown} 1.2s ease-out forwards;
          `
        : p.$anim === "right"
          ? css`
              top: 66px;
              animation: ${streakRight} 1.8s linear infinite;
            `
          : p.$anim === "left"
            ? css`
                top: 124px;
                animation: ${streakLeft} 1.8s linear infinite;
              `
            : ""}
`;

const HorizontalCable = styled.div<{ $top: number; $color: string }>`
  position: absolute;
  top: ${(p) => p.$top}px;
  left: 0;
  right: 0;
  height: 10px;
  background: ${(p) => p.$color};
  border-top: 2px solid rgba(255, 255, 255, 0.55);
  border-bottom: 2px solid rgba(0, 0, 0, 0.45);
  box-shadow: 0 0 18px ${(p) => p.$color};
  opacity: 0.78;
`;

const StarDot = styled.div<{ $x: number; $y: number; $size: number; $delay: number }>`
  position: absolute;
  left: ${(p) => p.$x}%;
  top: ${(p) => p.$y}%;
  width: ${(p) => p.$size}px;
  height: ${(p) => p.$size}px;
  border-radius: 50%;
  background: #fff9c4;
  box-shadow: 0 0 8px #80deea;
  animation: ${twinkle} 1.4s ease-in-out ${(p) => p.$delay}s infinite;
`;

const EvolutionRays = styled.div`
  position: absolute;
  top: 50%;
  left: 50%;
  width: 340px;
  height: 340px;
  border-radius: 50%;
  background: repeating-conic-gradient(
    from 0deg,
    rgba(255, 232, 130, 0.28) 0deg 15deg,
    transparent 15deg 30deg
  );
  animation: ${rotateRays} 8s linear infinite;
  z-index: 1;
`;

const WhiteFlash = styled.div`
  position: absolute;
  inset: 0;
  background: #ffffff;
  z-index: 10;
  pointer-events: none;
  animation: ${flashBurst} 0.75s ease-out forwards;
`;

const StageDialogue = styled.div`
  background: #f8f8f8;
  border-top: 4px solid #383838;
  padding: 14px 18px;
  min-height: 82px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 10px;
  font-family: "Pokemon GB", "Press Start 2P", monospace;
  color: #383838;
`;

const StageText = styled.div`
  font-size: 12px;
  line-height: 1.75;
`;

const ContinueRow = styled.div`
  display: flex;
  justify-content: flex-end;
`;

const ContinueButton = styled.button`
  position: relative;
  font-family: "Pokemon GB", "Press Start 2P", monospace;
  font-size: 11px;
  padding: 8px 18px 8px 28px;
  border: 3px solid #383838;
  border-radius: 6px;
  background: #4caf50;
  color: #fff;
  cursor: pointer;

  &::before {
    content: ">";
    position: absolute;
    left: 11px;
  }

  &:hover {
    transform: scale(1.04);
  }
`;

const STARS = [
  { x: 10, y: 16, size: 4, delay: 0.1 },
  { x: 24, y: 38, size: 3, delay: 0.5 },
  { x: 38, y: 14, size: 5, delay: 0.3 },
  { x: 56, y: 24, size: 3, delay: 0.8 },
  { x: 72, y: 12, size: 4, delay: 0.2 },
  { x: 86, y: 30, size: 5, delay: 0.7 },
  { x: 18, y: 80, size: 4, delay: 0.6 },
  { x: 46, y: 84, size: 3, delay: 0.4 },
  { x: 68, y: 78, size: 5, delay: 0.9 },
  { x: 90, y: 82, size: 4, delay: 0.2 },
];

export const TradeAndEvolutionStage: React.FC<TradeAndEvolutionStageProps> = (props) => {
  const [phase, setPhase] = useState<StagePhase>(
    props.mode === "trade" ? "send_shrink" : "evo_intro",
  );
  const [flashKey, setFlashKey] = useState(0);
  const [morphShowTarget, setMorphShowTarget] = useState(false);
  const previousMusicRef = useRef<string | null>(null);

  const hasTradeEvolution =
    props.mode === "trade" &&
    Boolean(props.evolvedSpeciesId && props.evolvedFromName && props.evolvedToName);

  const evoFromId =
    props.mode === "evolution" ? props.fromSpeciesId : props.receivedSpeciesId;
  const evoFromName =
    props.mode === "evolution"
      ? props.fromName
      : props.evolvedFromName || props.receivedName;
  const evoToId =
    props.mode === "evolution"
      ? props.toSpeciesId
      : props.evolvedSpeciesId || props.receivedSpeciesId;
  const evoToName =
    props.mode === "evolution"
      ? props.toName
      : props.evolvedToName || props.receivedName;

  // Save current overworld/battle music on mount and restore it on unmount
  useEffect(() => {
    const audio = AudioManager;
    previousMusicRef.current = audio.getCurrentMusicTrack();

    if (props.mode === "trade") {
      audio.playMusic(TRADE_CLUB_MUSIC, 0, true);
    } else {
      audio.playMusic(EVOLUTION_MUSIC, 0, true);
    }

    return () => {
      const prev = previousMusicRef.current;
      if (prev && prev !== TRADE_CLUB_MUSIC && prev !== EVOLUTION_MUSIC) {
        audio.playMusic(prev, 0, true);
      } else {
        audio.stopMusic(true);
      }
    };
  }, [props.mode]);

  // Master timeline choreography
  useEffect(() => {
    const audio = AudioManager;
    const timers: ReturnType<typeof setTimeout>[] = [];

    if (props.mode === "trade") {
      // 1. Shrink into Poké Ball
      setPhase("send_shrink");
      void audio.playSFX(SFX_BALL_POOF, 0.65);
      setFlashKey((k) => k + 1);

      // 2. Shoot up Link Cable tube
      timers.push(
        setTimeout(() => {
          setPhase("send_beam");
          void audio.playSFX(SFX_TELEPORT_UP, 0.65);
          void audio.playSFX(SFX_TRADE_MACHINE, 0.55);
        }, 950),
      );

      // 3. Starfield Link Cable crossing
      timers.push(
        setTimeout(() => {
          setPhase("link_cable");
          void audio.playSFX(SFX_TRADE_MACHINE, 0.6);
        }, 2200),
      );

      // 4. Incoming Poké Ball drops down Link Cable tube
      timers.push(
        setTimeout(() => {
          setPhase("receive_beam");
          void audio.playSFX(SFX_TELEPORT_DOWN, 0.65);
        }, 4400),
      );

      // 5. Reveal received Pokémon with flash & fanfare
      timers.push(
        setTimeout(() => {
          setPhase("receive_reveal");
          setFlashKey((k) => k + 1);
          void audio.playSFX(SFX_BALL_POOF, 0.65);
          void audio.playSFX(SFX_TRADE_FANFARE, 0.7);
        }, 5650),
      );

      // 6. Either trigger Gen 1 Trade Evolution or finish trade
      timers.push(
        setTimeout(() => {
          if (hasTradeEvolution) {
            setPhase("evo_intro");
            audio.playMusic(EVOLUTION_MUSIC, 0, true);
          } else {
            setPhase("trade_done");
          }
        }, 7300),
      );
    }

    return () => {
      timers.forEach(clearTimeout);
    };
  }, [props.mode, hasTradeEvolution]);

  // Evolution sequence choreography (accelerating Gen 1 silhouette morph -> flash -> fanfare)
  useEffect(() => {
    if (phase !== "evo_intro" && phase !== "evo_morph") return;
    const audio = AudioManager;
    const timers: ReturnType<typeof setTimeout>[] = [];

    if (phase === "evo_intro") {
      timers.push(setTimeout(() => setPhase("evo_morph"), 1450));
      return () => timers.forEach(clearTimeout);
    }

    // Accelerating toggle intervals like Pokémon Red/Blue
    const toggleDelays = [
      240, 480, 700, 900, 1080, 1240, 1380, 1510, 1620, 1720, 1810, 1890,
      1960, 2025, 2085, 2140, 2190, 2240, 2290, 2340,
    ];
    toggleDelays.forEach((ms, idx) => {
      timers.push(
        setTimeout(() => {
          setMorphShowTarget(idx % 2 === 1);
        }, ms),
      );
    });

    timers.push(
      setTimeout(() => {
        setMorphShowTarget(true);
        setFlashKey((k) => k + 1);
        setPhase("evo_done");
        audio.stopMusic(false);
        void audio.playSFX(SFX_EVO_FANFARE, 0.75);
      }, 2520),
    );

    return () => timers.forEach(clearTimeout);
  }, [phase]);

  // Allow Enter / Space / Escape to close once finished
  const isFinished = phase === "trade_done" || phase === "evo_done";
  useEffect(() => {
    if (!isFinished) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " " || e.key === "Escape") {
        e.preventDefault();
        props.onComplete();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isFinished, props]);

  const sceneType: "bay" | "cable" | "evolution" =
    phase === "link_cable"
      ? "cable"
      : phase === "evo_intro" || phase === "evo_morph" || phase === "evo_done"
        ? "evolution"
        : "bay";

  let message = "";
  if (props.mode === "trade") {
    if (phase === "send_shrink" || phase === "send_beam") {
      message = `Sending ${props.sentName} to ${props.partnerName}...`;
    } else if (phase === "link_cable") {
      message = `${props.sentName} and ${props.receivedName} are being traded via Link Cable!`;
    } else if (phase === "receive_beam") {
      message = `Receiving ${props.receivedName} from ${props.partnerName}...`;
    } else if (phase === "receive_reveal" || phase === "trade_done") {
      message = `Take good care of ${props.receivedName}!`;
    }
  }
  if (phase === "evo_intro" || phase === "evo_morph") {
    message = `What? ${evoFromName} is evolving!`;
  } else if (phase === "evo_done") {
    message = `Congratulations! Your ${evoFromName} evolved into ${evoToName}!`;
  }

  return (
    <GameFrameOverlay $zIndex={2300}>
      <StageWindow>
        <StageCanvas $scene={sceneType}>
          {sceneType === "bay" && (
            <>
              <LinkTube
                $direction={
                  phase === "send_beam"
                    ? "up"
                    : phase === "receive_beam"
                      ? "down"
                      : "idle"
                }
              />
              <TransportPad />
              {props.mode === "trade" && phase === "send_shrink" && (
                <CenterSprite
                  src={`/assets/pokemon/front/${props.sentSpeciesId}.png`}
                  alt={props.sentName}
                  $anim="shrink"
                />
              )}
              {phase === "send_beam" && <PokeBallGraphic $anim="up" />}
              {phase === "receive_beam" && <PokeBallGraphic $anim="down" />}
              {props.mode === "trade" &&
                (phase === "receive_reveal" || phase === "trade_done") && (
                  <CenterSprite
                    src={`/assets/pokemon/front/${props.receivedSpeciesId}.png`}
                    alt={props.receivedName}
                    $anim={phase === "receive_reveal" ? "reveal" : "none"}
                  />
                )}
            </>
          )}

          {sceneType === "cable" && (
            <>
              {STARS.map((s, i) => (
                <StarDot key={i} $x={s.x} $y={s.y} $size={s.size} $delay={s.delay} />
              ))}
              <HorizontalCable $top={78} $color="#29b6f6" />
              <HorizontalCable $top={136} $color="#ffca28" />
              <PokeBallGraphic $anim="right" />
              <PokeBallGraphic $anim="left" />
            </>
          )}

          {sceneType === "evolution" && (
            <>
              <EvolutionRays />
              {STARS.map((s, i) => (
                <StarDot key={i} $x={s.x} $y={s.y} $size={s.size} $delay={s.delay} />
              ))}
              <TransportPad
                style={{
                  background:
                    "radial-gradient(circle, #fff8e1 0%, #ffd54f 55%, #b28704 100%)",
                }}
              />
              {phase === "evo_intro" && (
                <CenterSprite
                  src={`/assets/pokemon/front/${evoFromId}.png`}
                  alt={evoFromName}
                  $anim="none"
                />
              )}
              {phase === "evo_morph" && (
                <CenterSprite
                  src={`/assets/pokemon/front/${morphShowTarget ? evoToId : evoFromId}.png`}
                  alt={morphShowTarget ? evoToName : evoFromName}
                  $anim="evo"
                  $silhouette
                />
              )}
              {phase === "evo_done" && (
                <CenterSprite
                  src={`/assets/pokemon/front/${evoToId}.png`}
                  alt={evoToName}
                  $anim="reveal"
                />
              )}
            </>
          )}

          {flashKey > 0 && <WhiteFlash key={flashKey} />}
        </StageCanvas>

        <StageDialogue>
          <StageText>{message}</StageText>
          {isFinished && (
            <ContinueRow>
              <ContinueButton onClick={props.onComplete}>CONTINUE</ContinueButton>
            </ContinueRow>
          )}
        </StageDialogue>
      </StageWindow>
    </GameFrameOverlay>
  );
};

export default TradeAndEvolutionStage;
