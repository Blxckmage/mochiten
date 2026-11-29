import { type Game, isGame } from "./game";

export const ROOM_PROTOCOL_VERSION = 1;
export const ROOM_CODE_LENGTH = 6;
// Omits look-alikes: 0/O and 1/I.
export const ROOM_CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

export const ROOM_INITIAL_VERSION = 0;
// Tunable Pen timing: #1 calls these starting values, not contracts.
export const PEN_TTL_MS = 30_000;
export const PEN_HEARTBEAT_MS = 10_000;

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

export type ClientId = string;

export type ClientRoomMessage =
  | { t: "hello"; protocol: number }
  | { t: "acquire" }
  | { t: "mutate"; game: Game; version?: number }
  | { t: "one-tap"; game: Game; version?: number }
  | { t: "release" }
  | { t: "heartbeat" }
  | { t: "takeover"; from: ClientId | null };

export type RoomErrorCode =
  | "room-not-found"
  | "invalid-message"
  | "protocol-mismatch";

export type ServerRoomMessage =
  | { t: "welcome"; clientId: ClientId }
  | { t: "state"; game: Game; pen: ClientId | null }
  | { t: "version"; version: number }
  | { t: "pen"; holder: ClientId | null }
  | { t: "blocked"; holder: ClientId | null }
  | { t: "pen-lost"; winner: ClientId }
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
  if (message.t === "mutate" || message.t === "one-tap") {
    return (
      isGame(message.game) &&
      (message.version === undefined || typeof message.version === "number")
    );
  }
  if (message.t === "takeover") {
    return message.from === null || typeof message.from === "string";
  }
  return (
    message.t === "acquire" ||
    message.t === "release" ||
    message.t === "heartbeat"
  );
}

export interface RoomStore {
  get: () => Promise<Game | undefined>;
  set: (game: Game) => Promise<void>;
}

export interface PenView {
  holder: ClientId | null;
  clientId: ClientId | null;
  deniedBy: ClientId | null;
}

export type PenResult = { ok: true } | { ok: false; holder: ClientId | null };

export interface PenSession {
  holder: ClientId | null;
  expiresAt: number;
}

export function createPenSession(): PenSession {
  return { holder: null, expiresAt: 0 };
}

export interface VersionState {
  value: number;
}

export function createVersionState(): VersionState {
  return { value: ROOM_INITIAL_VERSION };
}

export interface RoomContext {
  store: RoomStore;
  penState: PenSession;
  version: VersionState;
  now: () => number;
}

export interface RoomDelivery {
  // null broadcasts to every connected Client.
  target: ClientId | null;
  message: ServerRoomMessage;
}

function expirePen(ctx: RoomContext): RoomDelivery[] {
  const { penState, now } = ctx;
  if (penState.holder == null || now() < penState.expiresAt) {
    return [];
  }
  penState.holder = null;
  penState.expiresAt = 0;
  return [{ target: null, message: { t: "pen", holder: null } }];
}

function blocked(client: ClientId, holder: ClientId | null): RoomDelivery[] {
  return [{ target: client, message: { t: "blocked", holder } }];
}

// The Version travels just before its state so a Client acting on that state
// already knows which Version the write must be based on.
function stateWithVersion(
  target: ClientId | null,
  game: Game,
  pen: ClientId | null,
  version: number,
): RoomDelivery[] {
  return [
    { target, message: { t: "version", version } },
    { target, message: { t: "state", game, pen } },
  ];
}

export async function handleRoomMessage(
  ctx: RoomContext,
  message: ClientRoomMessage,
  client: ClientId,
): Promise<RoomDelivery[]> {
  const expired = expirePen(ctx);
  if (message.t === "hello") {
    if (message.protocol !== ROOM_PROTOCOL_VERSION) {
      return [
        { target: client, message: { t: "error", code: "protocol-mismatch" } },
      ];
    }
    const game = await ctx.store.get();
    return game
      ? [
          ...expired,
          ...stateWithVersion(
            client,
            game,
            ctx.penState.holder,
            ctx.version.value,
          ),
        ]
      : [
          {
            target: client,
            message: { t: "error", code: "room-not-found" },
          },
        ];
  }
  if (message.t === "acquire") {
    if (ctx.penState.holder != null && ctx.penState.holder !== client) {
      return [...expired, ...blocked(client, ctx.penState.holder)];
    }
    ctx.penState.holder = client;
    ctx.penState.expiresAt = ctx.now() + PEN_TTL_MS;
    const game = (await ctx.store.get())!;
    return [
      ...expired,
      ...stateWithVersion(client, game, client, ctx.version.value),
      { target: null, message: { t: "pen", holder: client } },
    ];
  }
  if (message.t === "heartbeat") {
    if (ctx.penState.holder === client) {
      ctx.penState.expiresAt = ctx.now() + PEN_TTL_MS;
    }
    return expired;
  }
  if (message.t === "takeover") {
    const previous = ctx.penState.holder;
    // A stale claim is fine once the previous holder has gone silent.
    if (previous != null && previous !== message.from && expired.length === 0) {
      return [...expired, ...blocked(client, previous)];
    }
    ctx.penState.holder = client;
    ctx.penState.expiresAt = ctx.now() + PEN_TTL_MS;
    const game = (await ctx.store.get())!;
    const replies: RoomDelivery[] = [
      ...expired,
      ...stateWithVersion(client, game, client, ctx.version.value),
    ];
    if (previous != null && previous !== client) {
      replies.push({
        target: previous,
        message: { t: "pen-lost", winner: client },
      });
    }
    replies.push({ target: null, message: { t: "pen", holder: client } });
    return replies;
  }
  if (message.t === "release") {
    if (ctx.penState.holder !== client) {
      return expired;
    }
    ctx.penState.holder = null;
    ctx.penState.expiresAt = 0;
    return [...expired, { target: null, message: { t: "pen", holder: null } }];
  }
  // From here the message is a mutation. A write based on an older Version is
  // refused before anything is stored, and answers with the current Game so
  // the Client replaces its view instead of retrying the same write.
  if (message.version !== undefined && message.version !== ctx.version.value) {
    const current = await ctx.store.get();
    return current
      ? [
          ...expired,
          ...stateWithVersion(
            client,
            current,
            ctx.penState.holder,
            ctx.version.value,
          ),
        ]
      : [
          ...expired,
          { target: client, message: { t: "error", code: "room-not-found" } },
        ];
  }
  if (
    message.t === "one-tap" &&
    ctx.penState.holder != null &&
    ctx.penState.holder !== client
  ) {
    return [...expired, ...blocked(client, ctx.penState.holder)];
  }
  if (message.t === "one-tap") {
    // Reserve before the async write: two one-taps must not both apply.
    ctx.penState.holder = client;
    ctx.penState.expiresAt = ctx.now() + PEN_TTL_MS;
    await ctx.store.set(message.game);
    ctx.version.value += 1;
    if (ctx.penState.holder === client) {
      ctx.penState.holder = null;
      ctx.penState.expiresAt = 0;
    }
    return [
      ...expired,
      ...stateWithVersion(null, message.game, null, ctx.version.value),
    ];
  }
  if (ctx.penState.holder !== client) {
    return [...expired, ...blocked(client, ctx.penState.holder)];
  }
  await ctx.store.set(message.game);
  ctx.version.value += 1;
  ctx.penState.expiresAt = ctx.now() + PEN_TTL_MS;
  return [
    ...expired,
    ...stateWithVersion(null, message.game, client, ctx.version.value),
  ];
}

export interface RoomSocket {
  send: (data: string) => void;
}

export class RoomServer {
  private store: RoomStore;
  private sockets: () => RoomSocket[];
  private clients = new Map<RoomSocket, ClientId>();
  private penState = createPenSession();
  private versionState = createVersionState();
  private now: () => number;
  private nextClient = 1;
  private tail: Promise<void> = Promise.resolve();
  private inFlight = 0;

  constructor(
    store: RoomStore,
    sockets: () => RoomSocket[],
    options: { now?: () => number } = {},
  ) {
    this.store = store;
    this.sockets = sockets;
    this.now = options.now ?? Date.now;
  }

  private context(): RoomContext {
    return {
      store: this.store,
      penState: this.penState,
      version: this.versionState,
      now: this.now,
    };
  }

  private register(socket: RoomSocket): ClientId {
    const existing = this.clients.get(socket);
    if (existing) {
      return existing;
    }
    const client = `phone-${this.nextClient++}`;
    this.clients.set(socket, client);
    return client;
  }

  private deliver(deliveries: RoomDelivery[]): void {
    for (const { target, message } of deliveries) {
      const data = JSON.stringify(message);
      if (target === null) {
        for (const socket of this.sockets()) {
          socket.send(data);
        }
      } else {
        for (const [socket, client] of this.clients) {
          if (client === target) {
            socket.send(data);
          }
        }
      }
    }
  }

  get alarmAt(): number | null {
    return this.penState.holder == null ? null : this.penState.expiresAt;
  }

  expire(now: number = this.now()): void {
    this.deliver(expirePen({ ...this.context(), now: () => now }));
  }

  disconnect(socket: RoomSocket): void {
    const client = this.clients.get(socket);
    this.clients.delete(socket);
    if (client == null || this.penState.holder !== client) {
      return;
    }
    this.penState.holder = null;
    this.penState.expiresAt = 0;
    this.deliver([{ target: null, message: { t: "pen", holder: null } }]);
  }

  connect(socket: RoomSocket): ClientId {
    const client = this.register(socket);
    socket.send(JSON.stringify({ t: "welcome", clientId: client }));
    return client;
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
    const message = parsed;
    // A one-tap arriving while the Room is busy must be told the Pen is taken
    // instead of being queued behind a write it cannot safely be based on.
    if (this.inFlight > 0 && message.t === "one-tap") {
      const client = this.register(socket);
      this.deliver([
        {
          target: client,
          message: { t: "blocked", holder: this.penState.holder },
        },
      ]);
      return;
    }
    // One Room, one writer: handle messages in arrival order so a Version
    // check cannot interleave with an earlier write's store.set.
    this.inFlight += 1;
    const next = this.tail.then(async () => {
      try {
        const client = this.register(socket);
        this.deliver(await handleRoomMessage(this.context(), message, client));
      } finally {
        this.inFlight -= 1;
      }
    });
    this.tail = next.catch(() => {});
    return next;
  }
}
