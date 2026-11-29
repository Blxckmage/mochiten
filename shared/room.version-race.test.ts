import { describe, expect, it } from "vitest";

import { DefaultSettings, type Game } from "./game";
import {
  ROOM_PROTOCOL_VERSION,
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

type FakeSocket = RoomSocket & { received: ServerRoomMessage[] };

function socket(): FakeSocket {
  return {
    received: [],
    send(data) {
      this.received.push(JSON.parse(data) as ServerRoomMessage);
    },
  };
}

function memoryStore(initial: Game): RoomStore {
  let current = initial;
  return {
    get: () => Promise.resolve(current),
    set: (next) => {
      current = next;
      return Promise.resolve();
    },
  };
}

async function join(server: RoomServer, sockets: FakeSocket[]) {
  const client = socket();
  sockets.push(client);
  const clientId = server.connect(client);
  await server.receive(
    client,
    JSON.stringify({ t: "hello", protocol: ROOM_PROTOCOL_VERSION }),
  );
  return { socket: client, clientId };
}

describe("concurrent writes to a Room", () => {
  it("refuses a mutation that became stale while an earlier write was in flight", async () => {
    const gate = deferred();
    let firstWriteStarted!: () => void;
    const started = new Promise<void>((done) => {
      firstWriteStarted = done;
    });
    let current = game;
    const writes: Game[] = [];
    const store: RoomStore = {
      get: () => Promise.resolve(current),
      set: async (next) => {
        writes.push(next);
        if (writes.length === 1) {
          firstWriteStarted();
          await gate.promise;
        }
        current = next;
      },
    };

    const sockets: FakeSocket[] = [];
    const server = new RoomServer(store, () => sockets);
    const holder = await join(server, sockets);
    await server.receive(holder.socket, JSON.stringify({ t: "acquire" }));

    const firstWrite = { ...game, scores: [30000, 24000, 21000, 25000] };
    const lateWrite = { ...game, scores: [1, 2, 3, 4] };

    const first = server.receive(
      holder.socket,
      JSON.stringify({ t: "mutate", game: firstWrite, version: 0 }),
    );
    await started;
    const late = server.receive(
      holder.socket,
      JSON.stringify({ t: "mutate", game: lateWrite, version: 0 }),
    );
    gate.resolve();
    await Promise.all([first, late]);

    // A late joiner reads the Room through the hello handshake, not storage.
    const lateJoiner = await join(server, sockets);
    const messages = [...holder.socket.received, ...lateJoiner.socket.received];
    const stateGames = messages
      .filter((message): message is Extract<ServerRoomMessage, { t: "state" }> =>
        message.t === "state",
      )
      .map((message) => message.game);

    expect(messages).toContainEqual({ t: "version", version: 1 });
    expect(stateGames).toContainEqual(firstWrite);
    expect(stateGames).not.toContainEqual(lateWrite);
    expect(messages).not.toContainEqual({ t: "version", version: 2 });
  });

  it("blocks one of two one-taps arriving together and names the Pen holder", async () => {
    const sockets: FakeSocket[] = [];
    const server = new RoomServer(memoryStore(game), () => sockets);
    const first = await join(server, sockets);
    const second = await join(server, sockets);
    const firstGame = { ...game, scores: [1, 2, 3, 4] };
    const secondGame = { ...game, scores: [5, 6, 7, 8] };

    await Promise.all([
      server.receive(
        first.socket,
        JSON.stringify({ t: "one-tap", game: firstGame }),
      ),
      server.receive(
        second.socket,
        JSON.stringify({ t: "one-tap", game: secondGame }),
      ),
    ]);

    const messages = [...first.socket.received, ...second.socket.received];
    const blocked = messages.filter(
      (message): message is Extract<ServerRoomMessage, { t: "blocked" }> =>
        message.t === "blocked",
    );
    const stateGames = messages
      .filter((message): message is Extract<ServerRoomMessage, { t: "state" }> =>
        message.t === "state",
      )
      .map((message) => message.game);
    expect(blocked).toHaveLength(1);
    expect([first.clientId, second.clientId]).toContain(blocked[0].holder);

    const winningGame =
      blocked[0].holder === first.clientId ? firstGame : secondGame;
    const losingGame =
      blocked[0].holder === first.clientId ? secondGame : firstGame;
    expect(stateGames).toContainEqual(winningGame);
    expect(stateGames).not.toContainEqual(losingGame);
  });
});
