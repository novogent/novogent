import { fileCategory } from "@novogent/api/schemas/file-kinds";
import { dateFormat, type FoundLink } from "@novogent/core";
import { useChatFinds } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { FileX2, Globe, Link2, MessageSquareQuote } from "lucide-react";
import { useId, useState, type ReactNode } from "react";

import { FILE_ICONS } from "@/components/files/icons";
import { EmptyState, ListSkeleton, LoadError } from "@/components/states";

import type { PanelItem } from "./panel-file";
import type { ShowMessage } from "./use-show-row";

/** The rows a group shows before "Show all". */
const FIRST = 6;

/**
 * What the chat holds besides words, in four groups, newest first: files the Bot made, files people
 * sent, links and the web pages the Bot opened. Every row leads back to its message; an address said
 * several times is one row with its count.
 */
export function FindsList({
  botId,
  topic,
  name,
  version,
  onFile,
  onShow,
}: {
  botId: string;
  topic: string | null;
  name: string;
  version: number;
  onFile: (file: PanelItem) => void;
  onShow: ShowMessage;
}) {
  const { t } = useTranslation();
  const { query, finds, empty } = useChatFinds({ botId, topic, version });
  if (query.isError)
    return (
      <div className="px-4">
        <LoadError message={t("chat.finds.failed")} onRetry={() => void query.refetch()} />
      </div>
    );
  if (query.isPending || (empty && query.hasNextPage))
    return (
      <div className="px-4">
        <ListSkeleton label={t("common.loading")} rows={6} />
      </div>
    );
  if (empty)
    return (
      <EmptyState
        quiet
        className="px-4"
        art={<Link2 aria-hidden className="size-6 text-accent" />}
        title={t("chat.finds.empty")}
      >
        {t("chat.finds.emptyHint", { name })}
      </EmptyState>
    );
  return (
    <div data-finds className="flex flex-col gap-5 px-3 pt-1 pb-4">
      <Group
        id="made"
        title={t("chat.finds.made", { name })}
        rows={finds.made.map(({ rowId, at, name: file, file: held }) => (
          <Row
            key={`${rowId}-${file}`}
            rowId={rowId}
            at={at}
            title={file}
            icon={held ? <FileIcon name={file} /> : <FileX2 aria-hidden className={icon} />}
            note={held ? undefined : t("chat.finds.gone")}
            onOpen={
              held
                ? () =>
                    onFile({
                      kind: "chat",
                      door: held.kind === "image" ? "image" : "deliverable",
                      path: held.path,
                      name: file,
                      size: held.size,
                    })
                : undefined
            }
            onShow={onShow}
          />
        ))}
      />
      <Group
        id="sent"
        title={t("chat.finds.sent")}
        rows={finds.sent.map(({ rowId, at, file }) => (
          <Row
            key={`${rowId}-${file.path}`}
            rowId={rowId}
            at={at}
            title={file.name}
            icon={<FileIcon name={file.name} />}
            onOpen={
              // A voice note plays where it was said.
              file.kind === "audio"
                ? undefined
                : () =>
                    onFile({
                      kind: "chat",
                      door: file.kind === "image" ? "image" : "attachment",
                      path: file.path,
                      name: file.name,
                      size: null,
                    })
            }
            onShow={onShow}
          />
        ))}
      />
      <Group id="links" title={t("chat.finds.links")} rows={linkRows(finds.links, onShow)} />
      <Group
        id="pages"
        title={t("chat.finds.pages", { name })}
        rows={linkRows(finds.pages, onShow)}
      />
      {query.hasNextPage ? (
        <Button
          className="self-center"
          data-finds-earlier
          busy={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          {t("chat.finds.earlier")}
        </Button>
      ) : null}
    </div>
  );
}

const icon = "size-4.5 flex-none text-ink-2";

function FileIcon({ name }: { name: string }) {
  const Icon = FILE_ICONS[fileCategory(name)];
  return <Icon aria-hidden className={icon} strokeWidth={1.85} />;
}

const linkRows = (links: readonly FoundLink[], onShow: ShowMessage) =>
  links.map(({ href, title, host, count, rowId, at }) => (
    <Row
      key={href}
      rowId={rowId}
      at={at}
      title={title}
      icon={<Globe aria-hidden className={icon} strokeWidth={1.85} />}
      note={host}
      count={count}
      href={href}
      onShow={onShow}
    />
  ));

function Group({ id, title, rows }: { id: string; title: string; rows: ReactNode[] }) {
  const { t } = useTranslation();
  const headingId = useId();
  const [all, setAll] = useState(false);
  if (rows.length === 0) return null;
  return (
    <section data-finds-group={id} aria-labelledby={headingId}>
      <h3 id={headingId} className="px-2.5 pb-1 text-caption font-medium text-ink-2">
        {title}
      </h3>
      <ul className="flex flex-col">{all ? rows : rows.slice(0, FIRST)}</ul>
      {!all && rows.length > FIRST ? (
        <Button size="sm" variant="accent" onClick={() => setAll(true)}>
          {t("chat.finds.all", { count: rows.length })}
        </Button>
      ) : null}
    </section>
  );
}

function Row({
  rowId,
  at,
  title,
  icon: mark,
  note,
  count = 1,
  href,
  onOpen,
  onShow,
}: {
  rowId: number;
  at: number | null;
  title: string;
  icon: ReactNode;
  note?: string | undefined;
  /** How many messages name it. */
  count?: number;
  href?: string;
  onOpen?: (() => void) | undefined;
  onShow: ShowMessage;
}) {
  const { t, i18n } = useTranslation();
  const said = [
    note,
    at === null ? null : dateFormat(i18n.language, { dateStyle: "medium" }).format(at * 1000),
    count > 1 ? t("chat.finds.times", { count }) : null,
  ].filter((part) => part);
  const body = (
    <>
      {mark}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-subhead" title={title}>
          {title}
        </span>
        <span className="block truncate text-caption text-ink-2">{said.join(" · ")}</span>
      </span>
    </>
  );
  const look =
    "flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-start";
  const pressed = `${look} transition-colors duration-100 hover:bg-fill-1`;
  return (
    <li className="flex items-center gap-1">
      {href ? (
        <a href={href} target="_blank" rel="noopener noreferrer nofollow" className={pressed}>
          {body}
        </a>
      ) : onOpen ? (
        <button type="button" onClick={onOpen} className={pressed}>
          {body}
        </button>
      ) : (
        <div className={look}>{body}</div>
      )}
      <IconButton
        size="sm"
        data-finds-show={rowId}
        label={t("chat.finds.show", { title })}
        onClick={() => onShow(rowId)}
      >
        <MessageSquareQuote aria-hidden />
      </IconButton>
    </li>
  );
}
