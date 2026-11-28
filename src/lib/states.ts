import { type Wind } from "../../shared/game";

export type CompassState = { t: "load"; id: string; oldScores?: number[] };

export type CalculatorState =
  | ({
      t: "transfer";
      id: string;
      roundWind: Wind;
      seatWind: Wind;
      winner: number;
      handleRotation: boolean;
      dealerRepeat: boolean;
      scoreRiichiSticks: boolean;
      scoreRepeatSticks: boolean;
      pao: number | null;
      roomCode?: string;
    } & ({ agari: "tsumo" } | { agari: "ron"; dealtInPlayer: number }))
  | { t: "load"; id: string };
