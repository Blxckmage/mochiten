import { describe, expect, it } from "vitest";

import { DefaultSettings, type Game } from "./game";
import {
  generateRoomCode,
  handleRoomMessage,
  isClientRoomMessage,
  isRoomCode,
  ROOM_CODE_ALPHABET,
  ROOM_PROTOCOL_VERSION,
  RoomServer,
  type RoomSocket,
  type RoomStore,
} from "./room";

const game: Game = {
  bottomWind: "2",
  round: 2,
  roundWind: "1",
  repeats: 1,
  scores: [25000, 25000, 25000, 25000],
  riichiSticks: 1,
  riichi: [true, false, false, false],
  settings: DefaultSettings,
};

function memoryStore(initial?: Game): RoomStore {
  let current = initial;
  return {
    get: () => Promise.resolve(current),
    set: (next) => {
      current = next;
      return Promise.resolve();
    },
  };
}

describe("room protocol", () => {
  it("sends the current Game to a joining Client", async () => {
    const store = memoryStore(game);

    expect(
      await handleRoomMessage(store, {
        t: "hello",
        protocol: ROOM_PROTOCOL_VERSION,
      }),
    ).toEqual({ t: "state", game });
  });

  it("names an unknown Room Code instead of hanging", async () => {
    expect(
      await handleRoomMessage(memoryStore(), {
        t: "hello",
        protocol: ROOM_PROTOCOL_VERSION,
      }),
    ).toEqual({ t: "error", code: "room-not-found" });
  });

  it("stores a mutation and returns the Game for broadcast", async () => {
    const store = memoryStore(game);
    const updated = { ...game, scores: [30000, 24000, 21000, 25000] };

    expect(await handleRoomMessage(store, { t: "mutate", game: updated })).toEqual(
      { t: "state", game: updated },
    );
    expect(
      await handleRoomMessage(store, {
        t: "hello",
        protocol: ROOM_PROTOCOL_VERSION,
      }),
    ).toEqual({ t: "state", game: updated });
  });

  it("broadcasts a mutation to every connected socket", async () => {
    const store = memoryStore(game);
    const first: RoomSocket & { received: string[] } = {
      received: [],
      send(data) {
        this.received.push(data);
      },
    };
    const second: RoomSocket & { received: string[] } = {
      received: [],
      send(data) {
        this.received.push(data);
      },
    };
    const server = new RoomServer(store, () => [first, second]);
    await server.connect(first);
    await server.connect(second);

    const updated = { ...game, scores: [30000, 24000, 21000, 25000] };
    await server.receive(first, JSON.stringify({ t: "mutate", game: updated }));

    for (const socket of [first, second]) {
      expect(socket.received).toContain(JSON.stringify({ t: "state", game: updated }));
    }
  });

  it("refuses a malformed Game", () => {
    expect(
      isClientRoomMessage({ t: "mutate", game: { ...game, scores: "oops" } }),
    ).toBe(false);
  });

  it("generates six-character codes without look-alikes", () => {
    const code = generateRoomCode();
    expect(code).toHaveLength(6);
    expect(isRoomCode(code)).toBe(true);
    expect([...code].every((c) => ROOM_CODE_ALPHABET.includes(c))).toBe(true);
  });
});
