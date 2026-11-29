import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DefaultSettings, type Game } from "../../shared/game";
import { RoomServer, type RoomSocket, type RoomStore } from "../../shared/room";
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

const servers = new Map<string, RoomServer>();
const peers = new Map<string, RoomSocket[]>();
let now = 0;

function createRoom(code: string, initial: Game = game): void {
  let current = initial;
  const store: RoomStore = {
    get: () => Promise.resolve(current),
    set: (next) => {
      current = next;
      return Promise.resolve();
    },
  };
  servers.set(
    code,
    new RoomServer(store, () => peers.get(code) ?? [], { now: () => now }),
  );
}

class FakeWebSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSED = 3;

  readyState = FakeWebSocket.CONNECTING;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  private code: string;
  private server: RoomServer | undefined;
  private serverSocket: RoomSocket;

  constructor(url: string) {
    this.code = url.split("/")[2];
    this.server = servers.get(this.code);
    this.serverSocket = {
      send: (data) => queueMicrotask(() => this.onmessage?.({ data })),
    };
    const connected = peers.get(this.code) ?? [];
    connected.push(this.serverSocket);
    peers.set(this.code, connected);
    void this.server?.connect(this.serverSocket);
    queueMicrotask(() => {
      this.readyState = FakeWebSocket.OPEN;
      this.onopen?.();
    });
  }

  send(data: string) {
    const server = this.server;
    queueMicrotask(() => {
      if (server) {
        void server.receive(this.serverSocket, data);
      } else {
        this.onmessage?.({
          data: JSON.stringify({ t: "error", code: "room-not-found" }),
        });
      }
    });
  }

  close() {
    this.readyState = FakeWebSocket.CLOSED;
    const connected = (peers.get(this.code) ?? []).filter(
      (socket) => socket !== this.serverSocket,
    );
    peers.set(this.code, connected);
    void this.server?.disconnect(this.serverSocket);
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

function expireRoom(code: string): void {
  now += 30_000;
  void servers.get(code)?.expire();
}

beforeEach(() => {
  now = 0;
  servers.clear();
  peers.clear();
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
    createRoom("ABCDEF");

    expect(await connect("ABCDEF").getGame("ABCDEF")).toEqual(some(game));
  });

  it("broadcasts a score change to a second Client", async () => {
    createRoom("ABCDEF");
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

describe("the Pen at the repository seam", () => {
  it("gives the Pen to one Client and tells a second who holds it", async () => {
    createRoom("ABCDEF");
    const first = connect("ABCDEF");
    const second = connect("ABCDEF");
    expect(await first.getGame("ABCDEF")).toEqual(some(game));
    expect(await second.getGame("ABCDEF")).toEqual(some(game));

    expect(await first.acquirePen()).toEqual({ ok: true });
    const denied = await second.acquirePen();
    expect(denied.ok).toBe(false);
    if (!denied.ok) {
      expect(denied.holder).toBe(first.getPen().clientId);
      expect(second.getPen().deniedBy).toBe(denied.holder);
    }
  });

  it("releases the Pen so another Client may take it", async () => {
    createRoom("ABCDEF");
    const first = connect("ABCDEF");
    const second = connect("ABCDEF");

    await first.acquirePen();
    await first.releasePen();

    expect(await second.acquirePen()).toEqual({ ok: true });
  });

  it("keeps showing the holder after a Viewer cancels an action", async () => {
    createRoom("ABCDEF");
    const holder = connect("ABCDEF");
    const viewer = connect("ABCDEF");
    await holder.getGame("ABCDEF");
    await viewer.getGame("ABCDEF");
    await holder.acquirePen();
    await vi.waitFor(() =>
      expect(viewer.getPen().holder).toBe(holder.getPen().clientId),
    );

    expect((await viewer.acquirePen()).ok).toBe(false);
    await viewer.releasePen();

    expect(viewer.getPen().holder).toBe(holder.getPen().clientId);
  });

  it("does not leave the Pen held if an action is cancelled before its grant lands", async () => {
    createRoom("ABCDEF");
    const client = connect("ABCDEF");
    await client.getGame("ABCDEF");

    const [acquired] = await Promise.all([
      client.acquirePen(),
      client.releasePen(),
    ]);

    expect(acquired.ok).toBe(true);
    await vi.waitFor(() => expect(client.getPen().holder).toBe(null));
  });

  it("refuses a one-tap action while another Client holds the Pen", async () => {
    createRoom("ABCDEF");
    const holder = connect("ABCDEF");
    const viewer = connect("ABCDEF");
    await holder.getGame("ABCDEF");
    await viewer.getGame("ABCDEF");
    await holder.acquirePen();
    const updated = { ...game, scores: [30000, 24000, 21000, 25000] };

    await viewer.setGame("ABCDEF", updated);

    expect(viewer.getPen().deniedBy).toBe(holder.getPen().clientId);
    expect(await connect("ABCDEF").getGame("ABCDEF")).toEqual(some(game));
  });

  it("drops a silent holder and lets a Viewer acquire after 30 seconds", async () => {
    createRoom("ABCDEF");
    const holder = connect("ABCDEF");
    const viewer = connect("ABCDEF");
    await holder.acquirePen();

    expireRoom("ABCDEF");

    await vi.waitFor(() => expect(viewer.getPen().holder).toBe(null));
    expect(await viewer.acquirePen()).toEqual({ ok: true });
  });

  it("takes over the Pen and tells the previous holder who won", async () => {
    createRoom("ABCDEF");
    const holder = connect("ABCDEF");
    const viewer = connect("ABCDEF");
    await holder.getGame("ABCDEF");
    await viewer.getGame("ABCDEF");
    await holder.acquirePen();

    expect(await viewer.takeOverPen()).toEqual({ ok: true });

    await vi.waitFor(() =>
      expect(holder.getPen().deniedBy).toBe(viewer.getPen().clientId),
    );
  });

  it("resolves two simultaneous Take overs to exactly one winner", async () => {
    createRoom("ABCDEF");
    const holder = connect("ABCDEF");
    const first = connect("ABCDEF");
    const second = connect("ABCDEF");
    await holder.getGame("ABCDEF");
    await first.getGame("ABCDEF");
    await second.getGame("ABCDEF");
    await holder.acquirePen();
    await vi.waitFor(() =>
      expect(first.getPen().holder).toBe(holder.getPen().clientId),
    );
    await vi.waitFor(() =>
      expect(second.getPen().holder).toBe(holder.getPen().clientId),
    );

    const [firstResult, secondResult] = await Promise.all([
      first.takeOverPen(),
      second.takeOverPen(),
    ]);

    expect([firstResult.ok, secondResult.ok]).toEqual([true, false]);
    if (!secondResult.ok) {
      expect(secondResult.holder).toBe(first.getPen().clientId);
    }
  });
});
