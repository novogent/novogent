import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Switch } from "@novogent/ui/components/switch";
import { Check, Copy, Download, TriangleAlert } from "lucide-react";
import { useId, useState } from "react";

import { useCopy } from "@/components/chat/use-copy";
import { ListGroup, Row } from "@/components/settings/list";
import { Notice } from "@/components/states";

/**
 * The recovery key, shown once: the owner copies or saves it and says so before backups use it.
 * `replacing` warns that the backups made so far still need the key they were made with.
 */
export function RecoveryKey({
  recoveryKey,
  replacing,
  busy,
  onConfirm,
}: {
  recoveryKey: string;
  replacing: boolean;
  busy: boolean;
  onConfirm: () => void;
}) {
  const { t } = useTranslation();
  const { copied, copy } = useCopy();
  const [saved, setSaved] = useState(false);
  const titleId = useId();

  const saveFile = () => {
    const file = new Blob([t("settings.backups.key.fileText", { key: recoveryKey })], {
      type: "text/plain",
    });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = t("settings.backups.key.fileName");
    link.click();
    URL.revokeObjectURL(link.href);
  };

  return (
    <section id="backup-recovery-key" aria-labelledby={titleId} className="space-y-4">
      <div className="space-y-3 card px-4 py-4">
        <h2 id={titleId} className="text-body font-semibold">
          {t("settings.backups.key.title")}
        </h2>
        <p className="text-subhead text-pretty text-ink-2">{t("settings.backups.key.body")}</p>
        <output className="block rounded-lg bg-fill-2 px-3 py-3 font-mono text-footnote [overflow-wrap:anywhere] select-all">
          {recoveryKey}
        </output>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void copy(recoveryKey)}>
            {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
            {copied ? t("settings.backups.key.copied") : t("settings.backups.key.copy")}
          </Button>
          <Button onClick={saveFile}>
            <Download aria-hidden />
            {t("settings.backups.key.save")}
          </Button>
        </div>
      </div>
      {replacing ? (
        <Notice tone="warning" icon={<TriangleAlert />}>
          {t("settings.backups.key.replacing")}
        </Notice>
      ) : null}
      <ListGroup>
        <Row
          title={t("settings.backups.key.saved")}
          wrap
          trailing={
            <Switch
              checked={saved}
              onCheckedChange={setSaved}
              label={t("settings.backups.key.saved")}
            />
          }
        />
      </ListGroup>
      <Button variant="primary" size="form" disabled={!saved || busy} onClick={onConfirm}>
        {replacing ? t("settings.backups.key.useNew") : t("settings.backups.key.turnOn")}
      </Button>
    </section>
  );
}
