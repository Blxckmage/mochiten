import { useEffect, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate, useParams } from "react-router-dom";

import { isRoomCode } from "../../shared/room";
import Button from "../components/Button";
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
  const repository = useMemo(() => remoteRepository(code), [code]);
  useEffect(() => () => repository.close(), [repository]);
  const status = repository.useStatus();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const created = (location.state as { created?: boolean } | null)?.created;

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
