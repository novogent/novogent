import type { OpenVersion } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Check } from "lucide-react";
import type { ReactNode } from "react";

/** One line over an open file about its versions, with what the person can do about it. */
export function VersionNote({
  kind,
  children,
  actions,
}: {
  kind: string;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div
      role="status"
      data-file-version={kind}
      className="mb-3 flex animate-rise flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-fill-1 px-4 py-2.5 text-footnote text-ink-2"
    >
      <span className="min-w-0 flex-1 basis-48">{children}</span>
      {actions ? <span className="flex flex-wrap gap-2">{actions}</span> : null}
    </div>
  );
}

/**
 * What an open file says of its versions: that a newer one just took its place, waits to be shown,
 * or that the file is gone. `older` says that a comment stands on an earlier version.
 */
export function VersionLine({ version, older = false }: { version: OpenVersion; older?: boolean }) {
  const { t } = useTranslation();
  const { notice, held } = version;
  if (notice === "updated")
    return (
      <p
        role="status"
        data-file-version="updated"
        className="mb-2 flex animate-rise items-center gap-1.5 px-1 text-footnote text-ink-2"
      >
        <Check aria-hidden className="size-3.5" strokeWidth={2.5} />
        {t("files.fresh.updated")}
      </p>
    );
  if (notice === "newer")
    return (
      <VersionNote
        kind="newer"
        actions={
          <>
            <Button size="sm" data-action="show-newer" onClick={version.showNewest}>
              {t(held ? "files.fresh.showNewer" : "files.fresh.show")}
            </Button>
            {held ? (
              <Button size="sm" variant="quiet" data-action="keep-mine" onClick={version.keep}>
                {t("files.fresh.keep")}
              </Button>
            ) : null}
          </>
        }
      >
        {t(held ? "files.marks.newer" : "files.fresh.newer")}
      </VersionNote>
    );
  if (notice) return <VersionNote kind={notice}>{t(`files.fresh.${notice}`)}</VersionNote>;
  return older ? <VersionNote kind="older">{t("files.marks.older")}</VersionNote> : null;
}
