import { describe, expect, it } from "vitest";

import { DefaultSettings, newGame, type ScoreSettings } from "./game";

describe("a new Game", () => {
  it("keeps the house rules it is given and starts a fresh hanchan", () => {
    const settings: ScoreSettings = {
      ...DefaultSettings,
      kiriageMangan: true,
      sanma: "loss",
      disabledYaku: ["riichi"],
    };

    const game = newGame(settings);

    expect(game.settings).toEqual(settings);
    expect(game.settings).not.toBe(settings);
    expect(game.settings.disabledYaku).not.toBe(settings.disabledYaku);
    expect(game.round).toBe(1);
    expect(game.roundWind).toBe("1");
    expect(game.repeats).toBe(0);
    expect(game.riichiSticks).toBe(0);
    expect(game.scores).toEqual([35000, 35000, 35000]);
    expect(game.riichi).toEqual([false, false, false]);
  });

  it("starts a four-Seat Game at 25000", () => {
    const game = newGame(DefaultSettings);

    expect(game.scores).toEqual([25000, 25000, 25000, 25000]);
    expect(game.riichi).toEqual([false, false, false, false]);
  });

  it("uses the initial score and Seat wind chosen in the dialog", () => {
    const game = newGame(DefaultSettings, {
      initialScore: 18000,
      bottomWind: "2",
    });

    expect(game.scores).toEqual([18000, 18000, 18000, 18000]);
    expect(game.bottomWind).toBe("2");
  });
});
