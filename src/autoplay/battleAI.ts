import type { MoveDTO, PokemonDTO } from "@/net/generated/world_api";
import type { CQInventoryItem } from "@/stores/CQInventoryStore";
import { ITEM_TYPE_MEDICINE, ITEM_TYPE_POKEBALL } from "@/stores/CQInventoryStore";
import type { AutoplayCatchRule, AutoplayMoveLearning } from "@/stores/AutoplayStore";

// Gen 1 15-type effectiveness chart (attacker -> defender -> multiplier)
const TYPE_CHART: Record<string, Record<string, number>> = {
  NORMAL: { ROCK: 0.5, GHOST: 0 },
  FIRE: { FIRE: 0.5, WATER: 0.5, GRASS: 2, ICE: 2, BUG: 2, ROCK: 0.5, DRAGON: 0.5 },
  WATER: { FIRE: 2, WATER: 0.5, GRASS: 0.5, GROUND: 2, ROCK: 2, DRAGON: 0.5 },
  ELECTRIC: { WATER: 2, ELECTRIC: 0.5, GRASS: 0.5, GROUND: 0, FLYING: 2, DRAGON: 0.5 },
  GRASS: { FIRE: 0.5, WATER: 2, GRASS: 0.5, POISON: 0.5, GROUND: 2, FLYING: 0.5, BUG: 0.5, ROCK: 2, DRAGON: 0.5 },
  ICE: { WATER: 0.5, GRASS: 2, ICE: 0.5, GROUND: 2, FLYING: 2, DRAGON: 2 },
  FIGHTING: { NORMAL: 2, ICE: 2, POISON: 0.5, FLYING: 0.5, PSYCHIC: 0.5, BUG: 0.5, ROCK: 2, GHOST: 0 },
  POISON: { GRASS: 2, POISON: 0.5, GROUND: 0.5, BUG: 2, ROCK: 0.5, GHOST: 0.5 },
  GROUND: { FIRE: 2, ELECTRIC: 2, GRASS: 0.5, POISON: 2, FLYING: 0, BUG: 0.5, ROCK: 2 },
  FLYING: { ELECTRIC: 0.5, GRASS: 2, FIGHTING: 2, BUG: 2, ROCK: 0.5 },
  PSYCHIC: { FIGHTING: 2, POISON: 2, PSYCHIC: 0.5 },
  BUG: { FIRE: 0.5, GRASS: 2, FIGHTING: 0.5, POISON: 2, FLYING: 0.5, PSYCHIC: 2, GHOST: 0.5 },
  ROCK: { FIRE: 2, ICE: 2, FIGHTING: 0.5, GROUND: 0.5, FLYING: 2, BUG: 2 },
  GHOST: { NORMAL: 0, PSYCHIC: 0, GHOST: 2 },
  DRAGON: { DRAGON: 2 },
};

const PROTECTED_HM_MOVES = new Set(["CUT", "FLY", "SURF", "STRENGTH", "FLASH"]);

// Rare / legendary / Safari / starter species IDs in Gen 1 Pokédex
const RARE_SPECIES_IDS = new Set([
  1, 4, 7, 25, 113, 115, 123, 127, 128, 131, 132, 133, 138, 140, 142, 143, 144, 145, 146, 147, 148, 149, 150, 151,
]);

const LEGENDARY_SPECIES_IDS = new Set([144, 145, 146, 150, 151]);

export function typeEffectiveness(moveType: string, defType1: string, defType2?: string): number {
  const atk = (moveType || "NORMAL").toUpperCase();
  const d1 = (defType1 || "NORMAL").toUpperCase();
  const d2 = (defType2 || "").toUpperCase();
  const chart = TYPE_CHART[atk] ?? {};
  let mult = chart[d1] ?? 1;
  if (d2 && d2 !== d1 && d2 !== "NONE") {
    mult *= chart[d2] ?? 1;
  }
  return mult;
}

export function scoreMove(attacker: PokemonDTO, defender: PokemonDTO, move: MoveDTO): number {
  if (!move || move.pp <= 0) return -1;
  const moveType = (move.type || "NORMAL").toUpperCase();
  const eff = typeEffectiveness(moveType, defender.type1, defender.type2);
  if (move.power <= 0) {
    // Status moves get a modest fallback score if no damaging move is effective
    return 10;
  }
  if (eff === 0) return 0;
  const stab =
    moveType === (attacker.type1 || "").toUpperCase() ||
    moveType === (attacker.type2 || "").toUpperCase()
      ? 1.5
      : 1.0;
  const acc = move.accuracy > 0 ? Math.min(100, move.accuracy) / 100 : 1;
  return move.power * stab * eff * acc;
}

export function chooseBestMoveIndex(attacker: PokemonDTO, defender: PokemonDTO): number {
  if (!attacker.moves || attacker.moves.length === 0) return 0;
  let bestIdx = 0;
  let bestScore = -1;
  for (let i = 0; i < attacker.moves.length; i++) {
    const s = scoreMove(attacker, defender, attacker.moves[i]);
    if (s > bestScore) {
      bestScore = s;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export function chooseBestSwitchSlot(
  party: readonly PokemonDTO[],
  activeIndex: number,
  enemy: PokemonDTO | null,
): number {
  let bestSlot = -1;
  let bestScore = -Infinity;
  for (let i = 0; i < party.length; i++) {
    const mon = party[i];
    if (i === activeIndex || !mon || mon.curHp <= 0) continue;
    const hpRatio = mon.maxHp > 0 ? mon.curHp / mon.maxHp : 0;
    let matchup = mon.level * 2 + hpRatio * 30;
    if (enemy) {
      const bestMove = mon.moves?.[chooseBestMoveIndex(mon, enemy)];
      if (bestMove) {
        matchup += scoreMove(mon, enemy, bestMove) * 0.5;
      }
      const enemyThreat = Math.max(
        typeEffectiveness(enemy.type1, mon.type1, mon.type2),
        enemy.type2 ? typeEffectiveness(enemy.type2, mon.type1, mon.type2) : 1,
      );
      if (enemyThreat >= 2) matchup -= 25;
      if (enemyThreat <= 0.5) matchup += 15;
    }
    if (matchup > bestScore) {
      bestScore = matchup;
      bestSlot = i;
    }
  }
  return bestSlot;
}

export function shouldAttemptCatch(
  enemy: PokemonDTO,
  battleType: "wild" | "trainer" | "safari" | null,
  catchRule: AutoplayCatchRule,
  ownedSpeciesIds: ReadonlySet<number>,
): boolean {
  if (battleType !== "wild" && battleType !== "safari") return false;
  if (catchRule === "never") return false;
  if (catchRule === "unowned" && ownedSpeciesIds.has(enemy.id)) return false;
  if (catchRule === "rare_only" && !RARE_SPECIES_IDS.has(enemy.id)) return false;
  if (battleType === "safari") return true;
  // In standard wild battles, throw once HP <= 55% or enemy is low level (<= 6)
  const hpRatio = enemy.maxHp > 0 ? enemy.curHp / enemy.maxHp : 1;
  return hpRatio <= 0.55 || enemy.level <= 6;
}

export function chooseBestBall(
  inventory: readonly CQInventoryItem[],
  enemyId: number,
): CQInventoryItem | null {
  const balls = inventory.filter(
    (entry) =>
      entry.item?.itemType === ITEM_TYPE_POKEBALL &&
      (entry.instance?.quantity ?? 0) > 0,
  );
  if (balls.length === 0) return null;
  const isLegendary = LEGENDARY_SPECIES_IDS.has(enemyId);
  const rank = (name: string): number => {
    const n = name.toUpperCase();
    if (n.includes("MASTER")) return isLegendary ? 100 : -1;
    if (n.includes("ULTRA")) return 30;
    if (n.includes("GREAT")) return 20;
    if (n.includes("POKE")) return 10;
    return 5;
  };
  let best: CQInventoryItem | null = null;
  let bestRank = -1;
  for (const b of balls) {
    const r = rank(b.item?.name ?? "");
    if (r > bestRank) {
      bestRank = r;
      best = b;
    }
  }
  return best;
}

export function chooseBestHealingItem(
  inventory: readonly CQInventoryItem[],
  missingHp: number,
): CQInventoryItem | null {
  const meds = inventory.filter(
    (entry) =>
      entry.item?.itemType === ITEM_TYPE_MEDICINE &&
      (entry.instance?.quantity ?? 0) > 0,
  );
  const healPower = (name: string): number => {
    const n = name.toUpperCase();
    if (n.includes("FULL RESTORE") || n.includes("MAX POTION")) return 999;
    if (n.includes("HYPER POTION")) return 200;
    if (n.includes("SUPER POTION")) return 50;
    if (n.includes("LEMONADE")) return 80;
    if (n.includes("SODA POP")) return 60;
    if (n.includes("FRESH WATER")) return 50;
    if (n === "POTION") return 20;
    return 0;
  };
  const usable = meds
    .map((m) => ({ item: m, power: healPower(m.item?.name ?? "") }))
    .filter((m) => m.power > 0)
    .sort((a, b) => a.power - b.power);
  if (usable.length === 0) return null;
  // Pick the smallest potion that covers missingHp, or the strongest available
  const fit = usable.find((u) => u.power >= missingHp);
  return (fit ?? usable[usable.length - 1]).item;
}

export function chooseMoveSlotToReplace(
  pokemon: PokemonDTO,
  newMoveName: string,
  mode: AutoplayMoveLearning,
): number {
  if (mode === "keep_current") return -1;
  if (!pokemon.moves || pokemon.moves.length < 4) return pokemon.moves?.length ?? 0;

  let weakestSlot = -1;
  let weakestScore = Infinity;
  for (let i = 0; i < pokemon.moves.length; i++) {
    const m = pokemon.moves[i];
    if (PROTECTED_HM_MOVES.has((m.name || "").toUpperCase())) continue;
    const stab =
      (m.type || "").toUpperCase() === (pokemon.type1 || "").toUpperCase() ||
      (m.type || "").toUpperCase() === (pokemon.type2 || "").toUpperCase()
        ? 1.35
        : 1.0;
    const score = m.power > 0 ? m.power * stab : 15;
    if (score < weakestScore) {
      weakestScore = score;
      weakestSlot = i;
    }
  }
  if (weakestSlot < 0) return -1;
  // Only replace if the weakest existing move is low-power/status (<= 55) or HM/signature upgrade
  if (weakestScore <= 55 || PROTECTED_HM_MOVES.has(newMoveName.toUpperCase())) {
    return weakestSlot;
  }
  return -1;
}
