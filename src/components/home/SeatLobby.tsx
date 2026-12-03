import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { type Wind } from "../../../shared/room";
import Button from "../Button";
import CustomDialog from "../layout/CustomDialog";

export interface SeatLobbyProps {
  onSeatSelected: (seat: Wind) => void | Promise<void>;
  occupiedSeats: Array<{ seat: Wind; nickname: string | null }>;
  error?: string | null;
}

export function SeatLobby({
  onSeatSelected,
  occupiedSeats,
  error: externalError,
}: SeatLobbyProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // A rejection arrives as a status change from the Room, not from a thrown
  // call, so clear the busy state when it lands.
  useEffect(() => {
    if (externalError) {
      setLoading(false);
    }
  }, [externalError]);

  const seats: Wind[] = ["1", "2", "3", "4"];

  const handleSeatClick = async (seat: Wind) => {
    setLoading(true);
    setError(null);
    try {
      await onSeatSelected(seat);
    } catch (err) {
      setLoading(false);
      setError(
        err instanceof Error ? err.message : t("home.seatSelectionFailed")
      );
    }
  };

  const handleBack = () => {
    navigate(-1);
  };

  const shownError = externalError ?? error;

  return (
    <CustomDialog title={t("home.selectSeat")} onClose={handleBack}>
      <div className="flex flex-col items-center justify-center gap-y-6">
        <p className="text-lg">{t("home.selectYourSeat")}</p>

        {/* Seat grid: 2x2 */}
        <div className="grid grid-cols-2 gap-6">
          {seats.map((seat) => {
            const occupant = occupiedSeats.find(
              (assignment) => assignment.seat === seat
            );
            const isOccupied = occupant !== undefined;
            return (
              <button
                key={seat}
                onClick={() => handleSeatClick(seat)}
                disabled={isOccupied || loading}
                className={`flex h-24 w-24 flex-col items-center justify-center rounded-xl transition-all ${
                  isOccupied
                    ? "cursor-not-allowed bg-gray-400 text-gray-600 dark:bg-gray-700 dark:text-gray-500"
                    : loading
                      ? "cursor-wait bg-slate-300 dark:bg-sky-900"
                      : "cursor-pointer bg-slate-300 hover:bg-slate-400 dark:bg-sky-900 dark:hover:bg-sky-800"
                }`}
              >
                <div className="font-mono text-2xl font-bold">S{seat}</div>
                <div className="text-xs">
                  {isOccupied
                    ? occupant.nickname
                      ? t("home.occupiedBy", { nickname: occupant.nickname })
                      : t("home.occupied")
                    : t("home.free")}
                </div>
              </button>
            );
          })}
        </div>

        {shownError && <div className="text-sm text-red-500">{shownError}</div>}

        <Button onClick={handleBack}>{t("common.back")}</Button>
      </div>
    </CustomDialog>
  );
}

