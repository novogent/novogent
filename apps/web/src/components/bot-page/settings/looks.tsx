import { useLooking } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Switch } from "@novogent/ui/components/switch";
import { useId } from "react";

import { ListGroup } from "@/components/settings/list";

/** Whether the Bot looks at its finished documents before it hands them over. */
export function LooksSetting({ botId }: { botId: string }) {
  const { t } = useTranslation();
  const { on, busy, change } = useLooking(botId);
  const note = useId();
  if (on === null) return null;
  const name = t("botSettings.looks");
  return (
    <ListGroup>
      <li
        data-setting="look_at_documents"
        className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3"
      >
        <div className="min-w-0 flex-1 basis-48">
          <p className="text-body">{name}</p>
          <p id={note} className="mt-0.5 text-footnote text-pretty text-ink-2">
            {t("botSettings.looksNote")}
          </p>
        </div>
        <Switch checked={on} onCheckedChange={change} label={name} describedBy={note} busy={busy} />
      </li>
    </ListGroup>
  );
}
