import { describe, expect, it } from "vitest";

import { DefaultSettings, type Game } from "./game";
import {
  RoomServer,
  type RoomSocket,
  type RoomStore,
  type ServerRoomMessage,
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

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function socket(): RoomSocket & { received: ServerRoomMessage[] } {
  return {
    received: [],
    send(data) {
      this.received.push(JSON.parse(data) as ServerRoomMessage);
    },
  };
}

describe("concurrent writes to a Room", () => {
  it("refuses a mutation that became stale while an earlier write was in flight", async () => {
    const gate = deferred();
    let started!: () => void;
    const inFlight = new Promise<void>((done) => {
      started = done;
    });
    let current = game;
    const writes: Game[] = [];
    const store: RoomStore = {
      get: () => Promise.resolve(current),
      set: async (next) => {
        writes.push(next);
        if (writes.length === 1) {
          started();
          await gate.promise;
        }
        current = next;
      },
    };

    const sockets: RoomSocket[] = [];
    const server = new RoomServer(store, () => sockets);
    const client = socket();
    sockets.push(client);
    await server.receive(client, JSON.stringify({ t: "acquire" }));

    const firstWrite = { ...game, scores: [30000, 24000, 21000, 25000] };
    const lateWrite = { ...game, scores: [1, 2, 3, 4] };

    // Both mutations are sent at Version 0. Hold the first one in flight so
    // the second is delivered before the first has finished being applied.
    const first = server.receive(
      client,
      JSON.stringify({ t: "mutate", game: firstWrite, version: 0 }),
    );
    await inFlight;
    const late = server.receive(
      client,
      JSON.stringify({ t: "mutate", game: lateWrite, version: 0 }),
    );
    gate.resolve();
    await Promise.all([first, late]);

    expect(writes).toEqual([firstWrite]);
    expect(client.received).not.toContainEqual({ t: "version", version: 2 });
  });
});
