import {
  SAVED_NAME_MAX,
  SAVED_TEXT_MAX,
  type SavedMessage,
} from "@novogent/api/schemas/saved-messages";
import { readableLine, searchSaved } from "@novogent/core";
import { useOwner, useSavedMessages, useSaveMessages } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, iconButtonVariants } from "@novogent/ui/components/button";
import { Field, Input, Textarea } from "@novogent/ui/components/field";
import { SearchField } from "@novogent/ui/components/search-field";
import { Switch } from "@novogent/ui/components/switch";
import { ArrowDown, ArrowUp, Bookmark, Ellipsis, Pencil, Trash2, UsersRound } from "lucide-react";
import { useId, useState } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/shell/menu";
import { EmptyState, ListSkeleton, LoadError } from "@/components/states";
import { useBotNames } from "@/lib/use-bot-names";

/** With fewer there is nothing to search for. */
const SEARCH_FROM = 6;

/**
 * The person's saved messages and those owners offer to everyone. A press puts one in the message
 * box and closes the sheet; nothing is sent. Each of the person's own has a menu to change, move and
 * delete it, and an owner offers one to everyone from there.
 */
export function SavedSheet({
  botId,
  onPick,
  onClose,
}: {
  botId: string;
  onPick: (text: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { query, all, here } = useSavedMessages(botId);
  const [words, setWords] = useState("");
  const [editing, setEditing] = useState<SavedMessage | null>(null);
  const formId = useId();
  const found = searchSaved(here, words);
  // Kept for another Bot's chats: out of reach here, and still the person's to change.
  const elsewhere = searchSaved(
    all.filter((message) => !here.includes(message)),
    words,
  );
  const saves = useSaveMessages();
  if (editing)
    return (
      <Sheet
        key="edit"
        open
        onOpenChange={(open) => (open ? undefined : setEditing(null))}
        title={t("chat.saved.edit")}
        footer={
          <Button
            variant="primary"
            size="lg"
            type="submit"
            form={formId}
            data-action="save-saved"
            busy={saves.changing}
          >
            {t("chat.saved.keep")}
          </Button>
        }
      >
        <EditSaved
          id={formId}
          message={editing}
          botId={editing.botId ?? botId}
          onSave={(change) =>
            saves.change({ id: editing.id, ...change }, { onSuccess: () => setEditing(null) })
          }
        />
      </Sheet>
    );
  return (
    <Sheet
      key="list"
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={t("chat.saved.title")}
      description={t("chat.saved.hint")}
    >
      <div data-saved-messages className="flex min-h-40 flex-col gap-3 pb-4">
        {all.length >= SEARCH_FROM ? (
          <SearchField label={t("chat.saved.search")} value={words} onChange={setWords} />
        ) : null}
        {query.isPending ? (
          <ListSkeleton rows={3} />
        ) : query.isError ? (
          <LoadError message={t("chat.saved.loadFailed")} onRetry={() => void query.refetch()} />
        ) : all.length === 0 ? (
          <EmptyState
            quiet
            art={<Bookmark aria-hidden className="size-6 text-accent" />}
            title={t("chat.saved.empty")}
          >
            {t("chat.saved.emptyHint")}
          </EmptyState>
        ) : found.length + elsewhere.length === 0 ? (
          <p role="status" className="py-6 text-center text-subhead text-ink-2">
            {t("chat.saved.nothing", { words })}
          </p>
        ) : (
          <ul className="flex flex-col">
            {[...found, ...elsewhere].map((message) => (
              <SavedRow
                key={message.id}
                message={message}
                own={all.filter(({ by }) => by === null).map(({ id }) => id)}
                saves={saves}
                onEdit={() => setEditing(message)}
                onPick={() => {
                  onPick(message.text);
                  onClose();
                }}
                onLeave={onClose}
              />
            ))}
          </ul>
        )}
      </div>
    </Sheet>
  );
}

function SavedRow({
  message,
  own,
  saves,
  onEdit,
  onPick,
  onLeave,
}: {
  message: SavedMessage;
  /** The person's own in their order, which a move changes. */
  own: string[];
  saves: ReturnType<typeof useSaveMessages>;
  onEdit: () => void;
  onPick: () => void;
  onLeave: () => void;
}) {
  const { t } = useTranslation();
  const nameOf = useBotNames();
  const { owner } = useOwner();
  const { id, name, text, botId, by, shared } = message;
  const mine = by === null;
  const at = own.indexOf(id);
  const moveTo = (place: number) => {
    const rest = own.filter((other) => other !== id);
    saves.order([...rest.slice(0, place), id, ...rest.slice(place)]);
  };
  const about = [
    botId ? t("chat.saved.onlyFor", { name: nameOf(botId) }) : null,
    mine ? (shared ? t("chat.saved.offered") : null) : t("chat.saved.from", { name: by }),
  ].filter((part) => part);
  return (
    <li className="flex items-center gap-1">
      <button
        type="button"
        data-saved={id}
        onClick={onPick}
        className="flex min-h-13 min-w-0 flex-1 flex-col justify-center rounded-lg px-3 py-2 text-start transition-colors duration-100 hover:bg-fill-1"
      >
        <span className="w-full truncate text-subhead font-medium">{name}</span>
        <span className="line-clamp-2 w-full text-footnote break-words text-ink-2">
          {readableLine(text) || text}
        </span>
        {about.length ? (
          <span className="w-full truncate text-caption text-ink-2">{about.join(" · ")}</span>
        ) : null}
      </button>
      {mine || owner ? (
        <Menu>
          <MenuTrigger
            data-saved-menu={id}
            aria-label={t("chat.saved.more", { name })}
            title={t("chat.saved.more", { name })}
            className={iconButtonVariants({ size: "sm" })}
          >
            <Ellipsis aria-hidden />
          </MenuTrigger>
          <MenuContent align="end">
            {mine ? (
              <>
                <MenuItem data-action="edit-saved" icon={<Pencil aria-hidden />} onClick={onEdit}>
                  {t("chat.saved.edit")}
                </MenuItem>
                <MenuItem
                  data-action="saved-up"
                  disabled={at <= 0}
                  icon={<ArrowUp aria-hidden />}
                  onClick={() => moveTo(at - 1)}
                >
                  {t("chat.saved.up")}
                </MenuItem>
                <MenuItem
                  data-action="saved-down"
                  disabled={at === own.length - 1}
                  icon={<ArrowDown aria-hidden />}
                  onClick={() => moveTo(at + 1)}
                >
                  {t("chat.saved.down")}
                </MenuItem>
              </>
            ) : null}
            {owner ? (
              <MenuItem
                data-action="offer-saved"
                icon={<UsersRound aria-hidden />}
                onClick={() => saves.change({ id, shared: !shared })}
              >
                {t(shared ? "chat.saved.unoffer" : "chat.saved.offer")}
              </MenuItem>
            ) : null}
            {mine ? (
              <>
                <MenuSeparator />
                {/* The sheet covers the toast that offers Undo, so deleting leaves it. */}
                <MenuItem
                  data-action="remove-saved"
                  icon={<Trash2 aria-hidden />}
                  onClick={() => {
                    saves.remove(message);
                    onLeave();
                  }}
                >
                  {t("chat.saved.remove")}
                </MenuItem>
              </>
            ) : null}
          </MenuContent>
        </Menu>
      ) : null}
    </li>
  );
}

function EditSaved({
  id,
  message,
  botId,
  onSave,
}: {
  id: string;
  message: SavedMessage;
  /** The Bot it can be tied to: the one it is tied to, else the one whose chat is open. */
  botId: string;
  onSave: (change: { name: string; text: string; botId: string | null }) => void;
}) {
  const { t } = useTranslation();
  const nameOf = useBotNames();
  const [name, setName] = useState(message.name);
  const [text, setText] = useState(message.text);
  const [tied, setTied] = useState(message.botId !== null);
  const only = t("chat.saved.onlyFor", { name: nameOf(botId) });
  return (
    <form
      id={id}
      className="flex flex-col gap-4 pb-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (name.trim() && text.trim())
          onSave({ name: name.trim(), text, botId: tied ? botId : null });
      }}
    >
      <Field label={t("chat.saved.name")}>
        {(field) => (
          <Input
            id={field.id}
            name="saved-name"
            required
            maxLength={SAVED_NAME_MAX}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        )}
      </Field>
      <Field label={t("chat.saved.text")}>
        {(field) => (
          <Textarea
            id={field.id}
            name="saved-text"
            required
            maxLength={SAVED_TEXT_MAX}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        )}
      </Field>
      <div className="flex items-center justify-between gap-3">
        <span className="min-w-0 text-subhead">{only}</span>
        <Switch checked={tied} onCheckedChange={setTied} label={only} />
      </div>
    </form>
  );
}
