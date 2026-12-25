import { type TrashRow, useTrash } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { createFileRoute } from "@tanstack/react-router";
import { Bot, Ellipsis, MessagesSquare, Trash2 } from "lucide-react";
import { useState } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { ListGroup, Row, Tile } from "@/components/settings/list";
import { SettingsPage } from "@/components/settings/settings-page";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/shell/menu";
import { EmptyState, ListSkeleton, LoadError } from "@/components/states";

export const Route = createFileRoute("/_auth/settings/deleted")({
  component: DeletedScreen,
});

/**
 * What was deleted and can still come back: Bots for owners, topics for whoever could read them.
 * Restore asks nothing; deleting for good asks once, because nothing brings it back.
 */
function DeletedScreen() {
  const { t } = useTranslation();
  const { list, bots, topics, busy, restore, purge } = useTrash();
  const [purging, setPurging] = useState<TrashRow | null>(null);
  const group = (title: string, rows: readonly TrashRow[], footer?: string) =>
    rows.length ? (
      <ListGroup title={title} footer={footer}>
        {rows.map((row) => (
          <DeletedRow
            key={row.item.id}
            row={row}
            busy={busy === row.item.id}
            disabled={busy !== null}
            onRestore={() => void restore(row)}
            onPurge={() => setPurging(row)}
          />
        ))}
      </ListGroup>
    ) : null;

  return (
    <SettingsPage title={t("trash.title")} intro={t("trash.intro")}>
      {list.isPending ? (
        <ListSkeleton label={t("common.loading")} rows={3} />
      ) : list.isError ? (
        <LoadError
          message={t("trash.loadError")}
          retry={t("common.retry")}
          onRetry={() => void list.refetch()}
        />
      ) : bots.length + topics.length === 0 ? (
        <EmptyState id="deleted-empty">{t("trash.empty")}</EmptyState>
      ) : (
        <>
          {group(t("trash.bots"), bots, t("trash.restoreNote"))}
          {group(t("trash.topics"), topics)}
        </>
      )}
      {purging ? (
        <PurgeSheet
          row={purging}
          busy={busy === purging.item.id}
          onClose={() => setPurging(null)}
          onConfirm={() =>
            void purge(purging).then((done) => {
              if (done) setPurging(null);
            })
          }
        />
      ) : null}
    </SettingsPage>
  );
}

function DeletedRow({
  row,
  busy,
  disabled,
  onRestore,
  onPurge,
}: {
  row: TrashRow;
  busy: boolean;
  disabled: boolean;
  onRestore: () => void;
  onPurge: () => void;
}) {
  const { t } = useTranslation();
  const { item, name, about, note } = row;
  return (
    <Row
      id={`deleted-${item.id}`}
      icon={<Tile>{item.kind === "bot" ? <Bot /> : <MessagesSquare />}</Tile>}
      title={name}
      subtitle={
        <>
          {about.join(" · ")}
          {note ? <span className="block text-ink">{note}</span> : null}
        </>
      }
      wrap
      folds
      trailing={
        row.canRestore || row.canPurge ? (
          <span className="flex items-center gap-1">
            {row.canRestore ? (
              <Button
                size="sm"
                data-action="restore-deleted"
                onClick={onRestore}
                busy={busy}
                disabled={disabled}
                aria-label={t("trash.restoreNamed", { name })}
              >
                {t("trash.restore")}
              </Button>
            ) : null}
            {row.canPurge ? (
              <Menu>
                <MenuTrigger
                  render={
                    <IconButton
                      data-action="deleted-options"
                      size="sm"
                      label={t("trash.options", { name })}
                      disabled={disabled}
                    />
                  }
                >
                  <Ellipsis aria-hidden />
                </MenuTrigger>
                <MenuContent align="end">
                  <MenuItem
                    data-action="purge-deleted"
                    icon={<Trash2 aria-hidden />}
                    onClick={onPurge}
                  >
                    {t("trash.purge")}
                  </MenuItem>
                </MenuContent>
              </Menu>
            ) : null}
          </span>
        ) : null
      }
    />
  );
}

/** The one question before something is deleted for good. */
function PurgeSheet({
  row,
  busy,
  onClose,
  onConfirm,
}: {
  row: TrashRow;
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
      title={t("trash.confirm.title", { name: row.name })}
      footer={
        <div className="flex flex-col-reverse gap-2 min-[640px]:flex-row min-[640px]:justify-end">
          <Button data-action="keep-deleted" disabled={busy} onClick={onClose}>
            {t("trash.confirm.cancel")}
          </Button>
          <Button
            variant="danger"
            data-action="purge-deleted-confirm"
            busy={busy}
            onClick={onConfirm}
          >
            {t("trash.confirm.confirm")}
          </Button>
        </div>
      }
    >
      <p className="text-subhead text-pretty text-ink-2">{t(`trash.confirm.${row.item.kind}`)}</p>
    </Sheet>
  );
}
