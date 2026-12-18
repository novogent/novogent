import type { PasswordItem } from "@novogent/api/schemas/passwords";
import { siteName } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button, iconButtonVariants } from "@novogent/ui/components/button";
import { CreditCard, KeyRound, MapPin, Trash2 } from "lucide-react";
import { useRef, useState } from "react";

import { ListGroup } from "@/components/settings/list";

const ICONS = { login: KeyRound, card: CreditCard, address: MapPin } as const;

/** The Bot's saved items, grouped by kind; items from a password manager are read here only. */
export function PasswordList({
  items,
  sourceNames,
  removing,
  onRemove,
}: {
  items: PasswordItem[];
  sourceNames: Record<string, string>;
  removing: string | null;
  onRemove: (item: PasswordItem) => void;
}) {
  const { t } = useTranslation();
  const own = items.filter((item) => item.source === "own");
  const groups = [
    { id: "login", title: t("passwords.logins"), items: own.filter((i) => i.kind === "login") },
    { id: "card", title: t("passwords.cards"), items: own.filter((i) => i.kind === "card") },
    {
      id: "address",
      title: t("passwords.addresses"),
      items: own.filter((i) => i.kind === "address"),
    },
  ];
  const external = new Map<string, PasswordItem[]>();
  for (const item of items) {
    if (item.source !== "own")
      external.set(item.source, [...(external.get(item.source) ?? []), item]);
  }

  return (
    <>
      {groups.map((group) =>
        group.items.length === 0 ? null : (
          <ListGroup key={group.id} title={group.title}>
            {group.items.map((item) => (
              <Row
                key={item.id}
                item={item}
                removing={removing === item.id}
                onRemove={() => onRemove(item)}
              />
            ))}
          </ListGroup>
        ),
      )}
      {[...external].map(([source, list]) => (
        <ListGroup
          key={source}
          title={t("passwords.fromSource", { source: sourceNames[source] ?? source })}
        >
          {list.map((item) => (
            <Row key={item.id} item={item} removing={false} />
          ))}
        </ListGroup>
      ))}
    </>
  );
}

function Row({
  item,
  removing,
  onRemove,
}: {
  item: PasswordItem;
  removing: boolean;
  onRemove?: () => void;
}) {
  const { t } = useTranslation();
  const [confirming, setConfirming] = useState(false);
  // Cancelling the question puts focus back on the remove button, which it replaced.
  const refocus = useRef(false);
  const Icon = ICONS[item.kind];
  const details = [
    siteName(item.site),
    item.identifier,
    item.hasCode ? t("passwords.withCode") : null,
  ].filter(Boolean);

  return (
    <li className="not-first:separator-t">
      <div className="flex min-h-15 items-center gap-3 py-2 ps-4 pe-2">
        <span
          aria-hidden
          className="grid size-10 shrink-0 place-items-center rounded-md bg-fill-2 text-ink-2"
        >
          <Icon className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-body font-medium">{item.label}</span>
          {details.length > 0 ? (
            <span className="block truncate text-footnote text-ink-2">{details.join(" · ")}</span>
          ) : null}
        </span>
        {onRemove && !confirming ? (
          <button
            type="button"
            ref={(node) => {
              if (!node || !refocus.current) return;
              refocus.current = false;
              node.focus();
            }}
            onClick={() => setConfirming(true)}
            aria-label={t("passwords.remove", { label: item.label })}
            title={t("passwords.remove", { label: item.label })}
            className={iconButtonVariants({ size: "md" })}
          >
            <Trash2 aria-hidden />
          </button>
        ) : null}
      </div>
      {confirming ? (
        <div className="flex flex-wrap items-center gap-2 px-4 pb-3" role="group">
          <p className="w-full text-footnote text-ink-2">{t("passwords.removeNote")}</p>
          <Button variant="danger" disabled={removing} onClick={onRemove}>
            {t("passwords.removeConfirm")}
          </Button>
          <Button
            onClick={() => {
              refocus.current = true;
              setConfirming(false);
            }}
            autoFocus
          >
            {t("passwords.form.cancel")}
          </Button>
        </div>
      ) : null}
    </li>
  );
}
