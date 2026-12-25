import type { ComputerSignIn } from "@novogent/api/schemas/computer";
import { useSignIns } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Globe } from "lucide-react";
import { useRef, useState } from "react";

import { EmptyState, Notice } from "@/components/states";

/**
 * The websites the Bot's browser is signed in to. Signing out cannot be undone, so a row asks once
 * and names the other addresses that go with it. Nothing shows when the browser keeps no sign-ins.
 */
export function BotSignIns({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const signIns = useSignIns(botId);
  const { list, sites } = signIns;
  // Whether there is anything to show is known only once it is read.
  if (sites === null || list.isPending) return null;

  return (
    <section aria-labelledby="bot-sign-ins" id="bot-sign-ins-section" className="space-y-2">
      <h2 id="bot-sign-ins" className="px-1 text-footnote font-medium text-ink-2">
        {t("passwords.signIns.title")}
      </h2>
      {!sites ? (
        <Notice
          role="alert"
          tone="warning"
          action={
            <Button variant="accent" size="sm" onClick={() => void list.refetch()}>
              {t("common.retry")}
            </Button>
          }
        >
          {t("passwords.signIns.loadError")}
        </Notice>
      ) : sites.length === 0 ? (
        <EmptyState>{t("passwords.signIns.empty", { name })}</EmptyState>
      ) : (
        <ul className="card overflow-hidden">
          {sites.map((each) => (
            <SiteRow
              key={each.site}
              item={each}
              details={signIns.details(each)}
              along={signIns.along(each)}
              busy={signIns.ending === each.site}
              onSignOut={() => signIns.signOut(each.site)}
            />
          ))}
        </ul>
      )}
      <p className="px-1 text-footnote text-pretty text-ink-2">
        {t("passwords.signIns.note", { name })}
      </p>
    </section>
  );
}

function SiteRow({
  item,
  details,
  along,
  busy,
  onSignOut,
}: {
  item: ComputerSignIn;
  details: string;
  along: string | null;
  busy: boolean;
  onSignOut: () => void;
}) {
  const { t } = useTranslation();
  const [asking, setAsking] = useState(false);
  // Cancelling the question puts focus back on the button it replaced.
  const refocus = useRef(false);
  const { site } = item;

  return (
    <li className="not-first:separator-t" data-site={site}>
      <div className="flex min-h-15 items-center gap-3 px-4 py-2">
        <span
          aria-hidden
          className="grid size-10 shrink-0 place-items-center rounded-md bg-fill-2 text-ink-2"
        >
          <Globe className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-body font-medium">{site}</span>
          <span className="block text-footnote text-ink-2">{details}</span>
        </span>
        {asking || item.waiting ? null : (
          <Button
            ref={(node) => {
              if (!node || !refocus.current) return;
              refocus.current = false;
              node.focus();
            }}
            onClick={() => setAsking(true)}
            aria-label={t("passwords.signIns.signOutOf", { site })}
          >
            {t("passwords.signIns.signOut")}
          </Button>
        )}
      </div>
      {asking && !item.waiting ? (
        <div className="flex flex-wrap items-center gap-2 px-4 pb-3" role="group">
          <p className="w-full text-footnote text-pretty text-ink-2">
            {t("passwords.signIns.ask")}
            {along ? ` ${along}` : null}
          </p>
          <Button variant="danger" busy={busy} disabled={busy} onClick={onSignOut}>
            {t("passwords.signIns.signOut")}
          </Button>
          <Button
            onClick={() => {
              refocus.current = true;
              setAsking(false);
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
