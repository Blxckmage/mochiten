import { type Game,isGame } from "./game";

export const ROOM_PROTOCOL_VERSION = 1;
export const ROOM_CODE_LENGTH = 6;
// Omits look-alikes: 0/O and 1/I.
export const ROOM_CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

export function isRoomCode(value: string): boolean {
  return (
    value.length === ROOM_CODE_LENGTH &&
    [...value].every((c) => ROOM_CODE_ALPHABET.includes(c))
  );
}

export function generateRoomCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(ROOM_CODE_LENGTH));
  return Array.from(
    bytes,
    (b) => ROOM_CODE_ALPHABET[b % ROOM_CODE_ALPHABET.length],
  ).join("");
}

export type ClientRoomMessage =
  | { t: "hello"; protocol: number }
  | { t: "mutate"; game: Game };

export type RoomErrorCode =
  | "room-not-found"
  | "invalid-message"
  | "protocol-mismatch";

export type ServerRoomMessage =
  | { t: "state"; game: Game }
  | { t: "error"; code: RoomErrorCode };

export function isClientRoomMessage(
  value: unknown,
): value is ClientRoomMessage {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const message = value as Record<string, unknown>;
  if (message.t === "hello") {
    return typeof message.protocol === "number";
  }
  if (message.t === "mutate") {
    return isGame(message.game);
  }
  return false;
}

export interface RoomStore {
  get: () => Promise<Game | undefined>;
  set: (game: Game) => Promise<void>;
}

export async function handleRoomMessage(
  store: RoomStore,
  message: ClientRoomMessage,
): Promise<ServerRoomMessage> {
  if (message.t === "hello") {
    if (message.protocol !== ROOM_PROTOCOL_VERSION) {
      return { t: "error", code: "protocol-mismatch" };
    }
    const game = await store.get();
    return game ? { t: "state", game } : { t: "error", code: "room-not-found" };
  }
  await store.set(message.game);
  return { t: "state", game: message.game };
}

export interface RoomSocket {
  send: (data: string) => void;
}

// shortcut: no Pen or Version in this slice; #4 and #5 add them.
export class RoomServer {
  private store: RoomStore;
  private sockets: () => RoomSocket[];

  constructor(store: RoomStore, sockets: () => RoomSocket[]) {
    this.store = store;
    this.sockets = sockets;
  }

  async connect(socket: RoomSocket): Promise<void> {
    const reply = await handleRoomMessage(this.store, {
      t: "hello",
      protocol: ROOM_PROTOCOL_VERSION,
    });
    socket.send(JSON.stringify(reply));
  }

  async receive(socket: RoomSocket, raw: string): Promise<void> {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = null;
    }
    if (!isClientRoomMessage(parsed)) {
      socket.send(JSON.stringify({ t: "error", code: "invalid-message" }));
      return;
    }
    const reply = await handleRoomMessage(this.store, parsed);
    const data = JSON.stringify(reply);
    if (parsed.t === "mutate" && reply.t === "state") {
      for (const client of this.sockets()) {
        client.send(data);
      }
    } else {
      socket.send(data);
    }
  }
}
