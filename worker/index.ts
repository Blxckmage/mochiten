import { type Game, isGame } from "../shared/game";
import {
  generateRoomCode,
  isRoomCode,
  RoomServer,
  type RoomStore,
} from "../shared/room";

interface Env {
  ROOMS: DurableObjectNamespace;
}

function json(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "content-type": "application/json" },
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "POST" && url.pathname === "/rooms") {
      let game: unknown;
      try {
        game = await request.json();
      } catch {
        return new Response("Invalid JSON", { status: 400 });
      }
      if (!isGame(game)) {
        return new Response("Invalid Game", { status: 400 });
      }
      const code = generateRoomCode();
      const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
      const init = await stub.fetch("https://room/init", {
        method: "POST",
        body: JSON.stringify(game),
      });
      return init.ok
        ? json({ code })
        : new Response("Room conflict", { status: 409 });
    }

    const match = url.pathname.match(/^\/rooms\/([^/]+)(\/ws)?$/);
    if (!match || !isRoomCode(match[1])) {
      return new Response("Not found", { status: 404 });
    }
    return env.ROOMS.get(env.ROOMS.idFromName(match[1])).fetch(request);
  },
};

export class Room {
  private state: DurableObjectState;
  private store: RoomStore;
  private server: RoomServer;

  constructor(state: DurableObjectState) {
    this.state = state;
    this.store = {
      get: () => state.storage.get<Game>("game"),
      set: (game) => state.storage.put("game", game),
    };
    this.server = new RoomServer(this.store, () => state.getWebSockets(), {
      expiry: {
        get: () => state.storage.get<number>("expiresAt"),
        set: (expiresAt) => state.storage.put("expiresAt", expiresAt),
      },
    });
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/init" && request.method === "POST") {
      if ((await this.store.get()) != null) {
        return new Response("Room exists", { status: 409 });
      }
      let game: unknown;
      try {
        game = await request.json();
      } catch {
        return new Response("Invalid JSON", { status: 400 });
      }
      if (!isGame(game)) {
        return new Response("Invalid Game", { status: 400 });
      }
      await this.store.set(game);
      await this.scheduleAlarm();
      return json({ ok: true });
    }

    if (url.pathname.endsWith("/ws")) {
      const pair = new WebSocketPair();
      this.state.acceptWebSocket(pair[1]);
      return new Response(null, { status: 101, webSocket: pair[0] });
    }

    if (request.method === "GET") {
      await this.server.start();
      if (this.server.isExpired()) {
        return new Response("Room expired", { status: 410 });
      }
      const game = await this.store.get();
      return game ? json(game) : new Response("Not found", { status: 404 });
    }

    return new Response("Not found", { status: 404 });
  }

  async webSocketOpen(socket: WebSocket) {
    await this.server.start();
    this.server.connect(socket);
  }

  async webSocketMessage(socket: WebSocket, message: string | ArrayBuffer) {
    await this.server.receive(
      socket,
      typeof message === "string" ? message : "",
    );
    await this.scheduleAlarm();
  }

  async alarm() {
    await this.server.expire();
    await this.scheduleAlarm();
  }

  private async scheduleAlarm() {
    await this.server.start();
    const at = this.server.alarmAt;
    if (at == null) {
      await this.state.storage.deleteAlarm();
    } else {
      await this.state.storage.setAlarm(at);
    }
  }

  async webSocketClose(socket: WebSocket) {
    this.server.disconnect(socket);
    await this.scheduleAlarm();
    socket.close();
  }

  async webSocketError(socket: WebSocket) {
    this.server.disconnect(socket);
    await this.scheduleAlarm();
    socket.close();
  }
}
