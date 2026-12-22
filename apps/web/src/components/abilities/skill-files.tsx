import { writtenOut } from "@novogent/api/schemas/written-out";
import type { SkillDetail } from "@novogent/api/schemas/abilities";
import { fileSize } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { ButtonRow, ListGroup } from "@/components/settings/list";
import { ListSkeleton, LoadError } from "@/components/states";
import { orpc } from "@/utils/orpc";

/**
 * The files beside a piece of know-how, each opening as plain text: sharing it hands them to
 * another Bot too, and a Bot runs the scripts among them.
 */
export function SkillFiles({ botId, detail }: { botId: string; detail: SkillDetail }) {
  const { t, i18n } = useTranslation();
  const [path, setPath] = useState<string | null>(null);
  if (detail.files.length === 0) return null;
  return (
    <>
      <ListGroup title={t("abilities.skill.files")} footer={t("abilities.skill.filesNote")}>
        {detail.files.map((file) => (
          <ButtonRow
            key={file.path}
            title={<span dir="ltr">{file.path}</span>}
            wrap
            detail={fileSize(file.bytes, i18n.language)}
            chevron
            onClick={() => setPath(file.path)}
          />
        ))}
      </ListGroup>
      <Sheet
        open={path !== null}
        onOpenChange={(open) => !open && setPath(null)}
        title={
          <span dir="ltr" className="[overflow-wrap:anywhere]">
            {path}
          </span>
        }
        width="wide"
      >
        {path === null ? null : (
          <FileText botId={botId} name={detail.name} version={detail.version} path={path} />
        )}
      </Sheet>
    </>
  );
}

function FileText(input: { botId: string; name: string; version: string; path: string }) {
  const { t } = useTranslation();
  const file = useQuery({
    ...orpc.abilities.skillFile.queryOptions({ input }),
    retry: false,
    meta: { ownErrorState: true },
  });
  if (file.isPending) return <ListSkeleton rows={4} />;
  if (file.isError)
    return (
      <LoadError message={t("abilities.skill.fileFailed")} onRetry={() => void file.refetch()} />
    );
  return (
    <div
      id="skill-file-text"
      dir="ltr"
      className="rounded-xl bg-sunken px-4 py-3 font-mono text-footnote leading-relaxed whitespace-pre-wrap select-text [overflow-wrap:anywhere]"
    >
      {writtenOut(file.data.content)}
    </div>
  );
}
