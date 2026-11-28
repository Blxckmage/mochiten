import { useSyncExternalStore } from "react";

import { type Game, type ScoreSettings } from "../../shared/game";
import {
  type ClientRoomMessage,
  isRoomCode,
  ROOM_PROTOCOL_VERSION,
  type ServerRoomMessage,
} from "../../shared/room";
import { none, type Option, some } from "../lib/option";
import { type IRepository } from "./interfaces";

export type RoomStatus =
  | { t: "connecting" }
  | { t: "connected" }
  | { t: "not-found" }
  | { t: "error" };

export interface RoomRepository extends IRepository {
  useStatus: () => RoomStatus;
  close: () => void;
}

function serverUrl(): string {
  return String(import.meta.env.VITE_ROOM_SERVER_URL ?? "");
}

export function roomLink(code: string): string {
  return `${window.location.origin}${window.location.pathname}#/room/${code}`;
}

export async function createRoom(game: Game): Promise<string> {
  const response = await fetch(`${serverUrl()}/rooms`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(game),
  });
  if (!response.ok) {
    throw new Error(`Room creation failed (${response.status})`);
  }
  const body: unknown = await response.json();
  if (
    typeof body !== "object" ||
    body === null ||
    !("code" in body) ||
    typeof body.code !== "string" ||
    !isRoomCode(body.code)
  ) {
    throw new Error("Room creation returned an invalid code");
  }
  return body.code;
}

export function remoteRepository(code: string): RoomRepository {
  let snapshot: Option<Game> | null = null;
  let status: RoomStatus = { t: "connecting" };
  let socket: WebSocket | null = null;
  let active = false;
  let failed = false;
  let retry: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();

  const notify = () => {
    for (const listener of listeners) {
      listener();
    }
  };

  const update = (next: Option<Game> | null, nextStatus: RoomStatus) => {
    snapshot = next;
    status = nextStatus;
    notify();
  };

  const connect = () => {
    if (failed || !active) {
      return;
    }
    const next = new WebSocket(
      `${serverUrl().replace(/^http/, "ws")}/rooms/${code}/ws`,
    );
    socket = next;
    next.onopen = () => {
      if (socket === next) {
        send({ t: "hello", protocol: ROOM_PROTOCOL_VERSION });
      }
    };
    next.onmessage = (event: MessageEvent) => {
      if (socket !== next) {
        return;
      }
      let message: ServerRoomMessage;
      try {
        message = JSON.parse(event.data as string) as ServerRoomMessage;
      } catch {
        return;
      }
      if (message.t === "state") {
        update(some(message.game), { t: "connected" });
      } else if (message.code === "room-not-found") {
        failed = true;
        update(none(), { t: "not-found" });
        next.close();
      } else {
        update(snapshot ?? none(), { t: "error" });
      }
    };
    next.onclose = () => {
      if (failed || !active || socket !== next) {
        return;
      }
      if (snapshot?.ok) {
        update(null, { t: "connecting" });
        retry = setTimeout(connect, 1000);
      } else {
        update(none(), { t: "error" });
      }
    };
  };

  const ensureConnected = () => {
    if (failed) {
      return;
    }
    active = true;
    if (socket == null || socket.readyState === WebSocket.CLOSED) {
      connect();
    }
  };

  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    ensureConnected();
    return () => listeners.delete(listener);
  };

  const send = (message: ClientRoomMessage) => {
    if (socket != null && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(message));
    }
  };

  const getGame = async (): Promise<Option<Game>> => {
    ensureConnected();
    if (status.t === "not-found" || status.t === "error") {
      return snapshot ?? none();
    }
    if (snapshot != null) {
      return snapshot;
    }
    return new Promise((resolve) => {
      const unsubscribe = subscribe(() => {
        if (snapshot != null) {
          unsubscribe();
          resolve(snapshot);
        } else if (status.t === "not-found" || status.t === "error") {
          unsubscribe();
          resolve(none());
        }
      });
    });
  };

  return {
    getGame,
    setGame(_id: string, game: Game): Promise<void> {
      ensureConnected();
      send({ t: "mutate", game });
      return Promise.resolve();
    },
    useGame: () => useSyncExternalStore(subscribe, () => snapshot),
    async getSettings(): Promise<Option<ScoreSettings>> {
      const game = await getGame();
      return game.ok ? some(game.value.settings) : none();
    },
    async setSettings(_id: string, settings: ScoreSettings): Promise<void> {
      const game = await getGame();
      if (game.ok) {
        send({ t: "mutate", game: { ...game.value, settings } });
      }
    },
    useSettings() {
      const game = useSyncExternalStore(subscribe, () => snapshot);
      return game == null ? null : game.ok ? some(game.value.settings) : none();
    },
    useStatus: () => useSyncExternalStore(subscribe, () => status),
    close(): void {
      active = false;
      if (retry != null) {
        clearTimeout(retry);
      }
      const current = socket;
      socket = null;
      current?.close();
      listeners.clear();
    },
  };
}
