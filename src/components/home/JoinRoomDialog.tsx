import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { isRoomCode, ROOM_CODE_LENGTH } from "../../../shared/room";
import Button from "../Button";
import CustomDialog from "../layout/CustomDialog";

export function JoinRoomDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [invalid, setInvalid] = useState(false);

  const submit = () => {
    const normalized = code.trim().toUpperCase();
    if (!isRoomCode(normalized)) {
      setInvalid(true);
      return;
    }
    void navigate(`/room/${normalized}`, { replace: true });
  };

  return (
    <CustomDialog title={t("home.joinRoom")} onClose={onClose}>
      <div className="flex flex-col items-center justify-center gap-y-4">
        <p className="text-xl lg:text-2xl">{t("home.enterRoomCode")}</p>
        {code && (
          <div className="font-mono text-7xl tracking-widest text-slate-900 dark:text-slate-100">
            {code.trim().toUpperCase()}
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <input
            autoFocus
            value={code}
            maxLength={ROOM_CODE_LENGTH}
            className="h-14 w-64 rounded-xl bg-slate-300 p-2 text-center font-mono text-3xl tracking-widest uppercase dark:bg-sky-900"
            onChange={(e) => {
              setCode(e.target.value);
              setInvalid(false);
            }}
          />
        </form>
        {invalid && (
          <div className="text-red-500">{t("home.invalidRoomCode")}</div>
        )}
        <Button onClick={submit}>{t("common.continue")}</Button>
      </div>
    </CustomDialog>
  );
}
