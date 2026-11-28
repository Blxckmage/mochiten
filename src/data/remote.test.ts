import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DefaultSettings, type Game } from "../../shared/game";
import {
  type ClientRoomMessage,
  handleRoomMessage,
  type RoomStore,
} from "../../shared/room";
import { none, some } from "../lib/option";
import { remoteRepository, type RoomRepository } from "./remote";

const game: Game = {
  bottomWind: "1",
  round: 1,
  roundWind: "1",
  repeats: 0,
  scores: [25000, 25000, 25000, 25000],
  riichiSticks: 0,
  riichi: [false, false, false, false],
  settings: DefaultSettings,
};

const rooms = new Map<string, RoomStore>();
const sockets = new Map<string, Set<FakeWebSocket>>();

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

class FakeWebSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;

  readyState = FakeWebSocket.CONNECTING;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  private code: string;
  private store: RoomStore | undefined;

  constructor(url: string) {
    this.code = url.split("/")[2];
    this.store = rooms.get(this.code);
    const peers = sockets.get(this.code) ?? new Set<FakeWebSocket>();
    peers.add(this);
    sockets.set(this.code, peers);
    queueMicrotask(() => {
      this.readyState = FakeWebSocket.OPEN;
      this.onopen?.();
    });
  }

  send(data: string) {
    const message = JSON.parse(data) as ClientRoomMessage;
    const store = this.store;
    queueMicrotask(() => {
      void (async () => {
        const reply = store
          ? await handleRoomMessage(store, message)
          : ({ t: "error", code: "room-not-found" } as const);
        const encoded = JSON.stringify(reply);
        const targets =
          message.t === "mutate" && reply.t === "state"
            ? (sockets.get(this.code) ?? [])
            : [this];
        for (const target of targets) {
          target.onmessage?.({ data: encoded });
        }
      })();
    });
  }

  close() {
    this.readyState = FakeWebSocket.CLOSED;
    sockets.get(this.code)?.delete(this);
    this.onclose?.();
  }
}

const originalWebSocket = globalThis.WebSocket;
const opened: RoomRepository[] = [];

function connect(code: string): RoomRepository {
  const repository = remoteRepository(code);
  opened.push(repository);
  return repository;
}

beforeEach(() => {
  rooms.clear();
  sockets.clear();
  globalThis.WebSocket = FakeWebSocket as unknown as typeof WebSocket;
});

afterEach(() => {
  for (const repository of opened) {
    repository.close();
  }
  opened.length = 0;
  globalThis.WebSocket = originalWebSocket;
});

describe("remote repository against an in-memory room server", () => {
  it("joins a Room and sees its current Compass", async () => {
    rooms.set("ABCDEF", memoryStore(game));

    expect(await connect("ABCDEF").getGame("ABCDEF")).toEqual(some(game));
  });

  it("broadcasts a score change to a second Client", async () => {
    rooms.set("ABCDEF", memoryStore(game));
    const first = connect("ABCDEF");
    const second = connect("ABCDEF");
    expect(await first.getGame("ABCDEF")).toEqual(some(game));
    expect(await second.getGame("ABCDEF")).toEqual(some(game));

    const updated = { ...game, scores: [30000, 24000, 21000, 25000] };
    await first.setGame("ABCDEF", updated);

    await vi.waitFor(async () => {
      expect(await second.getGame("ABCDEF")).toEqual(some(updated));
    });
  });

  it("reports an unknown Room Code as absent", async () => {
    expect(await connect("ZZZZZZ").getGame("ZZZZZZ")).toEqual(none());
  });
});
