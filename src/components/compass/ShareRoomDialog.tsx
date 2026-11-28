import { useState } from "react";
import { useTranslation } from "react-i18next";

import { roomLink } from "../../data/remote";
import Button from "../Button";
import CustomDialog from "../layout/CustomDialog";

export function ShareRoomDialog({
  code,
  onClose,
}: {
  code: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);

  const link = roomLink(code);

  return (
    <CustomDialog title={t("compass.shareRoom")} onClose={onClose}>
      <div className="flex flex-col items-center justify-center gap-y-4">
        <p className="text-xl lg:text-2xl">{t("compass.roomCode")}</p>
        <div className="font-mono text-4xl tracking-widest lg:text-6xl">
          {code}
        </div>
        <p className="text-xl lg:text-2xl">{t("compass.roomLink")}</p>
        <input
          readOnly
          value={link}
          className="w-full rounded-xl bg-slate-300 p-2 text-center font-mono text-base dark:bg-sky-900"
          onFocus={(e) => e.target.select()}
        />
        <Button
          onClick={() => {
            void navigator.clipboard?.writeText(link);
            setCopied(true);
          }}
        >
          {copied ? t("compass.copied") : t("compass.copy")}
        </Button>
      </div>
    </CustomDialog>
  );
}
