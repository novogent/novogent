import { fileSize } from "@novogent/core";
import {
  handedVersionKey,
  useFileBots,
  useFileTime,
  useHandedFile,
  useSayBot,
  type VersionRow,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants, IconButton } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { useMutation } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowDownToLine, Ellipsis, FileText, RotateCcw, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { Sheet } from "@/components/bot-page/sheet";
import { Page } from "@/components/page";
import { LinkRow, ListGroup, Tile } from "@/components/settings/list";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/shell/menu";
import { EmptyState, ListSkeleton, LoadError } from "@/components/states";
import { saveFile } from "@/lib/save-file";
import { client } from "@/utils/orpc";

import { FileContent, type FileSource } from "./viewers";

const BACK = { to: "/files/handed-over" } as const;

/**
 * A file a Bot handed over: the version that shows, the versions kept of it, and the files of
 * nearly its name beside it. Side by side where there is room; on a phone the versions come first
 * and picking one brings it into view.
 */
export function HandedFileView({ id }: { id: string }) {
  const { t, i18n } = useTranslation();
  const page = useHandedFile(id);
  const { file, rows, shown } = page;
  const bots = useFileBots();
  const sayBot = useSayBot();
  const fileTime = useFileTime();
  const navigate = useNavigate();
  const reader = useRef<HTMLElement>(null);
  const [asking, setAsking] = useState(false);
  const data = file.data;

  if (!data || page.missing)
    return (
      <Page title={t("files.versions.title")} back={BACK}>
        {page.missing ? (
          <EmptyState id="handed-missing">{t("files.versions.missing")}</EmptyState>
        ) : file.isError ? (
          <LoadError message={t("files.versions.loadError")} onRetry={() => void file.refetch()} />
        ) : (
          <ListSkeleton label={t("common.loading")} rows={4} />
        )}
      </Page>
    );

  const pick = (row: VersionRow) => {
    page.pick(row.version.id);
    // Beside the list nothing moves; under it, the version would open out of sight.
    reader.current?.scrollIntoView({ block: "nearest" });
  };
  return (
    <Page
      title={data.name}
      intro={t("files.handedOver.by", { bot: sayBot(bots.get(data.botId)?.name, data.botId) })}
      back={BACK}
      width="wide"
      actions={
        data.canForget ? (
          <Menu>
            <MenuTrigger
              render={
                <IconButton
                  variant="raised"
                  data-action="file-options"
                  label={t("files.versions.options")}
                />
              }
            >
              <Ellipsis aria-hidden />
            </MenuTrigger>
            <MenuContent align="end">
              <MenuItem
                data-action="forget-versions"
                icon={<Trash2 aria-hidden />}
                onClick={() => setAsking(true)}
              >
                {t("files.versions.forget")}
              </MenuItem>
            </MenuContent>
          </Menu>
        ) : null
      }
    >
      <div className="grid items-start gap-6 min-[900px]:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6 min-[900px]:order-last">
          <ListGroup title={t("files.versions.count", { count: rows.length })} footer={page.note}>
            {rows.map((row) => (
              <VersionItem
                key={row.version.id}
                row={row}
                current={row.version.id === shown?.version.id}
                onPick={() => pick(row)}
              />
            ))}
          </ListGroup>
          {data.others.length ? (
            <ListGroup title={t("files.versions.others")} footer={t("files.versions.othersNote")}>
              {data.others.map((other) => (
                <LinkRow
                  key={other.id}
                  to="/files/handed/$fileId"
                  params={{ fileId: other.id }}
                  icon={
                    <Tile>
                      <FileText />
                    </Tile>
                  }
                  title={other.name}
                  subtitle={`${fileTime(other.at)} · ${t("files.versions.count", { count: other.count })}`}
                />
              ))}
            </ListGroup>
          ) : null}
        </div>
        <section
          ref={reader}
          aria-label={shown?.when ?? data.name}
          className="flex min-w-0 scroll-mt-20 flex-col gap-4"
        >
          {shown ? (
            <ShownVersion
              key={shown.version.id}
              id={id}
              name={data.name}
              chat={{ botId: data.botId, topic: data.topic }}
              row={shown}
              // An older one that is the newest kept can still take a larger file's place.
              onUse={data.canUse && !shown.newest ? () => page.use.mutate(shown.version.id) : null}
              busy={page.use.isPending}
            />
          ) : (
            <EmptyState>
              {t("files.versions.onlyListed", {
                size: fileSize(rows[0]?.version.size ?? 0, i18n.language),
              })}
            </EmptyState>
          )}
          {data.canUse ? null : (
            <p className="px-1 text-footnote text-pretty text-ink-2">
              {t("files.versions.problem.elsewhere")}
            </p>
          )}
        </section>
      </div>
      {asking ? (
        <ForgetSheet
          name={data.name}
          busy={page.forget.isPending}
          onClose={() => setAsking(false)}
          onConfirm={() =>
            page.forget.mutate(undefined, {
              onSuccess: () => void navigate({ ...BACK, replace: true }),
            })
          }
        />
      ) : null}
    </Page>
  );
}

const ITEM = "flex min-h-14 w-full flex-col justify-center px-4 py-2 text-start";

/** One version: a press shows it; one too large to copy is only listed. */
function VersionItem({
  row,
  current,
  onPick,
}: {
  row: VersionRow;
  current: boolean;
  onPick: () => void;
}) {
  const { t } = useTranslation();
  const words = (
    <>
      <span className="text-subhead font-medium">
        {row.newest ? t("files.versions.newest", { when: row.when }) : row.when}
      </span>
      <span className="text-footnote text-pretty text-ink-2">{row.about}</span>
    </>
  );
  return (
    <li data-version={row.version.id} className="not-first:separator-t">
      {row.version.kept ? (
        <button
          type="button"
          aria-current={current ? "true" : undefined}
          onClick={onPick}
          className={cn(
            ITEM,
            "transition-colors select-none hover:bg-fill-2 focus-visible:-outline-offset-2 active:bg-fill-2",
            current && "bg-accent-soft",
          )}
        >
          {words}
        </button>
      ) : (
        <div className={ITEM}>{words}</div>
      )}
    </li>
  );
}

function ShownVersion({
  id,
  name,
  chat,
  row,
  onUse,
  busy,
}: {
  id: string;
  name: string;
  chat: { botId: string; topic: string | null };
  row: VersionRow;
  /** Puts it back in the file's place; null for the newest, or where the server cannot. */
  onUse: (() => void) | null;
  busy: boolean;
}) {
  const { t } = useTranslation();
  const { version } = row;
  const read = async (signal?: AbortSignal): Promise<Blob> => {
    const got = await client.fileVersions.open({ id, version: version.id }, { signal });
    return new Blob([await got.arrayBuffer()], { type: got.type });
  };
  const save = useMutation({
    mutationFn: async () => saveFile(await read(), name),
    onError: () => toast.error(t("files.sent.failed", { name })),
  });
  const download = (
    <Button
      data-action="download-version"
      busy={save.isPending}
      onClick={() => save.mutate()}
      icon={<ArrowDownToLine aria-hidden strokeWidth={1.85} />}
    >
      {t("files.download")}
    </Button>
  );
  const source: FileSource = {
    name,
    size: version.size,
    key: (as) => [...handedVersionKey(id, version.id), as],
    read,
    page: null,
    slides: async (signal) =>
      client.files.sentSlides({ file: new File([await read(signal)], name) }, { signal }),
    src: null,
    elsewhere: download,
  };
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {onUse ? (
          <Button
            variant="primary"
            data-action="use-version"
            busy={busy}
            onClick={onUse}
            icon={<RotateCcw aria-hidden strokeWidth={1.85} />}
          >
            {t("files.versions.use")}
          </Button>
        ) : null}
        {download}
        {version.rowId === null ? null : (
          <Link
            to="/bots/$botId"
            params={{ botId: chat.botId }}
            search={{ row: version.rowId, topic: chat.topic ?? undefined }}
            data-action="show-in-chat"
            className={buttonVariants({ variant: "quiet" })}
          >
            {t("files.versions.showInChat")}
          </Link>
        )}
      </div>
      <FileContent source={source} />
    </>
  );
}

/** The one question before the kept versions go, because nothing brings them back. */
function ForgetSheet({
  name,
  busy,
  onClose,
  onConfirm,
}: {
  name: string;
  busy: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Sheet
      open
      onOpenChange={(next) => {
        if (!next && !busy) onClose();
      }}
      title={t("files.versions.confirm.title", { name })}
      footer={
        <div className="flex flex-col-reverse gap-2 min-[640px]:flex-row min-[640px]:justify-end">
          <Button data-action="keep-versions" disabled={busy} onClick={onClose}>
            {t("files.versions.confirm.cancel")}
          </Button>
          <Button
            variant="danger"
            data-action="forget-versions-confirm"
            busy={busy}
            onClick={onConfirm}
          >
            {t("files.versions.confirm.confirm")}
          </Button>
        </div>
      }
    >
      <p className="text-subhead text-pretty text-ink-2">{t("files.versions.confirm.text")}</p>
    </Sheet>
  );
}
