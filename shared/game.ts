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
