import { type Game, type ScoreSettings } from "../../shared/game";
import {
  type PenResult,
  type PenView,
  type PresenceEntry,
  type SeatAssignment,
} from "../../shared/room";

export type { PenResult, PenView, PresenceEntry, SeatAssignment, ClientId } from "../../shared/room";
import { type Option } from "../lib/option";

export type RepositoryProvider = () => IRepository;

export interface IRepository {
  getGame: (id: string) => Promise<Option<Game>>;
  setGame: (id: string, game: Game) => Promise<void>;
  useGame: (id: string, options?: { enabled: boolean }) => Option<Game> | null;

  getSettings: (id: string) => Promise<Option<ScoreSettings>>;
  setSettings: (id: string, settings: ScoreSettings) => Promise<void>;
  useSettings: (
    id: string,
    options?: { enabled: boolean },
  ) => Option<ScoreSettings> | null;

  // Seat tracking: one Client owns one Seat (GLOSSARY.md, `Seat`). A Client is
  // not a Seat: the presence list and the seat list are separate. Returns the
  // seats for every Client that has chosen a position, keyed by ClientId.
  getSeats: () => SeatAssignment[];
  useSeats: () => SeatAssignment[];
  getSeat: (clientId: string) => SeatAssignment | undefined;
  useSeat: (clientId: string) => SeatAssignment | undefined;

  getPen: () => PenView;
  usePen: () => PenView;
  // The connected phones and their labels. Local mode has no presence list.
  getPresence: () => PresenceEntry[];
  usePresence: () => PresenceEntry[];
  acquirePen: () => Promise<PenResult>;
  releasePen: () => Promise<void>;
  takeOverPen: () => Promise<PenResult>;
}
