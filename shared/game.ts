/**
 * Wind numbers, in order of East, South, West, North.
 */
export type Wind = "1" | "2" | "3" | "4";

export interface ScoreSettings {
  noYakuFu: boolean;
  noYakuDora: boolean;
  openTanyao: boolean;
  ryuuiisouHatsu: boolean;
  multiYakuman: boolean;
  doubleYakuman: boolean;
  kiriageMangan: boolean;
  kazoeYakuman: boolean;
  doubleWindFu: boolean;
  rinshanFu: boolean;
  sanma: "loss" | "bisection" | null;
  northYakuhai: boolean;
  akadora: boolean;
  usePao: boolean;
  otherScoring: boolean;
  disabledYaku: string[];
  enabledLocalYaku: string[];
}

export const DefaultSettings: ScoreSettings = {
  noYakuFu: false,
  noYakuDora: false,
  openTanyao: true,
  ryuuiisouHatsu: false,
  multiYakuman: true,
  doubleYakuman: true,
  kiriageMangan: false,
  kazoeYakuman: true,
  doubleWindFu: true,
  rinshanFu: true,
  sanma: null,
  northYakuhai: false,
  akadora: true,
  usePao: false,
  otherScoring: false,
  disabledYaku: [],
  enabledLocalYaku: [],
};

export interface Game {
  bottomWind: Wind;
  round: number;
  roundWind: Wind;
  repeats: number;
  scores: number[];
  riichiSticks: number;
  riichi: boolean[];
  settings: ScoreSettings;
}

export type PartialGame = Partial<Game> & { settings: Partial<ScoreSettings> };

export const DEFAULT_INITIAL_SCORE = 25_000;
export const DEFAULT_SANMA_INITIAL_SCORE = 35_000;

const Winds: Wind[] = ["1", "2", "3", "4"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isScoreSettings(value: unknown): value is ScoreSettings {
  if (!isRecord(value)) {
    return false;
  }
  return (
    (value.sanma === null ||
      value.sanma === "loss" ||
      value.sanma === "bisection") &&
    Array.isArray(value.disabledYaku) &&
    value.disabledYaku.every((x) => typeof x === "string") &&
    Array.isArray(value.enabledLocalYaku) &&
    value.enabledLocalYaku.every((x) => typeof x === "string")
  );
}

export function isGame(value: unknown): value is Game {
  if (!isRecord(value)) {
    return false;
  }
  return (
    Winds.includes(value.bottomWind as Wind) &&
    Winds.includes(value.roundWind as Wind) &&
    typeof value.round === "number" &&
    Number.isInteger(value.round) &&
    typeof value.repeats === "number" &&
    Number.isInteger(value.repeats) &&
    typeof value.riichiSticks === "number" &&
    Number.isInteger(value.riichiSticks) &&
    Array.isArray(value.scores) &&
    value.scores.every((x) => typeof x === "number" && Number.isFinite(x)) &&
    Array.isArray(value.riichi) &&
    value.riichi.every((x) => typeof x === "boolean") &&
    value.scores.length === value.riichi.length &&
    (value.scores.length === 3 || value.scores.length === 4) &&
    isScoreSettings(value.settings)
  );
}

// A fresh hanchan that keeps the house rules it is given. Settings are copied
// so a new Game can never change the Game it came from.
export function newGame(
  settings: ScoreSettings,
  options: { initialScore?: number; bottomWind?: Wind } = {},
): Game {
  const seats = settings.sanma ? 3 : 4;
  const initialScore =
    options.initialScore ??
    (settings.sanma ? DEFAULT_SANMA_INITIAL_SCORE : DEFAULT_INITIAL_SCORE);
  return {
    bottomWind: options.bottomWind ?? "1",
    roundWind: "1",
    round: 1,
    repeats: 0,
    scores: Array.from({ length: seats }, () => initialScore),
    riichiSticks: 0,
    riichi: Array.from({ length: seats }, () => false),
    settings: {
      ...settings,
      disabledYaku: [...settings.disabledYaku],
      enabledLocalYaku: [...settings.enabledLocalYaku],
    },
  };
}
