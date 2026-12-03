import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate, useParams } from "react-router-dom";

import { isRoomCode, type Wind } from "../../shared/room";
import Button from "../components/Button";
import { SeatLobby } from "../components/home/SeatLobby";
import { remoteRepository } from "../data/remote";
import { type CompassState } from "../lib/states";
import { DbContext } from "../providers/DbProvider";
import Compass from "./Compass";

export default function Room() {
  const { code = "" } = useParams();
  if (!isRoomCode(code)) {
    return <RoomError code={code} message="compass.roomDoesNotExist" />;
  }
  return <RoomView code={code} />;
}

function RoomView({ code }: { code: string }) {
  const [proposedSeat, setProposedSeat] = useState<Wind | undefined>();
  const [seatError, setSeatError] = useState<string | null>(null);
  const repository = useMemo(
    () => remoteRepository(code, proposedSeat),
    [code, proposedSeat],
  );
  useEffect(() => () => repository.close(), [repository]);
  const status = repository.useStatus();
  const seatAssignments = repository.useSeats();
  const presence = repository.usePresence();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const showSeatLobby = (location.state as { showSeatLobby?: boolean } | null)
    ?.showSeatLobby;
  const created = (location.state as { created?: boolean } | null)?.created;

  // A rejected proposal keeps the Lobby on screen and reconnects without a
  // Seat so the other Seats are fresh. The next pick clears the message.
  useEffect(() => {
    if (status.t !== "seat-taken") {
      return;
    }
    setSeatError("home.seatTaken");
    setProposedSeat(undefined);
  }, [status.t]);

  // Once the chosen Seat is live, drop the Lobby flag so a reload opens the
  // Compass instead of asking for a Seat again.
  useEffect(() => {
    if (
      showSeatLobby &&
      proposedSeat !== undefined &&
      status.t === "connected"
    ) {
      void navigate(`/room/${code}`, {
        replace: true,
        state: { created },
      });
    }
  }, [code, created, navigate, proposedSeat, showSeatLobby, status.t]);

  if (
    status.t === "not-found" ||
    status.t === "expired" ||
    status.t === "error"
  ) {
    return (
      <RoomError
        code={code}
        message={
          status.t === "not-found"
            ? "compass.roomDoesNotExist"
            : status.t === "expired"
              ? "compass.roomExpired"
              : "compass.roomUnavailable"
        }
      />
    );
  }

  // Keep the Lobby up while the Seat proposal connects, and if the server
  // rejects it. It closes only once a chosen Seat is connected.
  if (
    showSeatLobby &&
    (proposedSeat === undefined ||
      status.t === "connecting" ||
      status.t === "seat-taken")
  ) {
    const occupiedSeats = seatAssignments.map((assignment) => ({
      seat: assignment.seat,
      nickname:
        presence.find((entry) => entry.clientId === assignment.clientId)
          ?.nickname ?? null,
    }));

    return (
      <SeatLobby
        occupiedSeats={occupiedSeats}
        error={seatError}
        onSeatSelected={(seat: Wind) => {
          setSeatError(null);
          setProposedSeat(seat);
        }}
      />
    );
  }

  return (
    <DbContext.Provider value={repository}>
      <Compass
        gameId={`room:${code}`}
        roomCode={code}
        initialShare={created}
        onLeave={() => {
          repository.close();
          const state: CompassState = { t: "load", id: "$tools" };
          void navigate("/compass", { state, replace: true });
        }}
      />
      {status.t === "reconnecting" ? (
        <>
          {/* A dropped Client is a Viewer: the stale board stays visible but
              nothing on it can be tapped until the server resyncs. */}
          <div className="fixed inset-0 z-20 cursor-wait" aria-hidden="true" />
          <div className="fixed top-2 left-1/2 z-30 -translate-x-1/2 rounded-lg bg-amber-300 px-3 py-1 text-sm text-black shadow">
            {t("compass.reconnecting")}
          </div>
        </>
      ) : null}
    </DbContext.Provider>
  );
}

function RoomError({
  code,
  message,
}: {
  code: string;
  message:
    | "compass.roomDoesNotExist"
    | "compass.roomExpired"
    | "compass.roomUnavailable";
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const expired = message === "compass.roomExpired";
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-y-4 bg-slate-200 text-black dark:bg-gray-900 dark:text-white">
      <div className="font-mono">{t(message, { code })}</div>
      <Button
        onClick={() => {
          if (expired) {
            const state: CompassState = { t: "load", id: "$tools" };
            void navigate("/compass", { state, replace: true });
          } else {
            void navigate("/", { replace: true });
          }
        }}
      >
        {expired ? t("compass.backToCompass") : t("common.continue")}
      </Button>
    </div>
  );
}

