import { serviceIdSchema } from "@novogent/api/schemas/service-id";
import type { Repair } from "@novogent/api/schemas/repairs";
import { repairStanding } from "@novogent/core";
import { useRepairTitle, useRunAgain, useWaitingRepair } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { Link } from "@tanstack/react-router";
import { CircleAlert, CircleCheck } from "lucide-react";

import { openSignInWindow } from "@/components/connections/sign-in-window";
import { Notice } from "@/components/states";

import { RemoveItem } from "./put-off";

/**
 * What only an owner can put right before work goes on, one card for each account or connection
 * however many routines wait for it: what is wrong, what cannot run, and the press that fixes it.
 * Once it works again the card offers to run what failed, until each ran or it is left.
 */
export function Repairs({ repairs }: { repairs: readonly Repair[] }) {
  if (repairs.length === 0) return null;
  return (
    <ul id="for-you-repairs" className="flex flex-col gap-3">
      {repairs.map((repair) => (
        <li key={repair.id}>
          <RepairCard repair={repair} />
        </li>
      ))}
    </ul>
  );
}

/** A removed repair, named by what is wrong. */
export function RepairTitle({ repair }: { repair: Repair }) {
  return useRepairTitle(repair);
}

function RepairCard({ repair }: { repair: Repair }) {
  const { t } = useTranslation();
  const again = useRunAgain();
  const { title, lines, asked, signIn, checking, check, dismissing, dismiss } = useWaitingRepair(
    repair,
    {
      returnOrigin: window.location.origin,
      openWindow: openSignInWindow,
    },
  );
  return (
    <Notice
      tone={repair.fixed ? "info" : "warning"}
      icon={repair.fixed ? <CircleCheck /> : <CircleAlert />}
      data-repair={repair.fixed ? "fixed" : repair.cause}
    >
      <h2 className="font-medium">{title}</h2>
      {lines.map((line) => (
        <p key={line} className="mt-0.5 break-words text-ink-2">
          {line}
        </p>
      ))}
      {asked ? <p className="mt-0.5 text-footnote text-ink-2">{asked}</p> : null}
      <p role="status" className="mt-0.5 text-footnote empty:hidden">
        {signIn?.said}
      </p>
      {repair.fixed ? (
        <ul className="mt-2">
          {repair.routines.map((routine) => (
            <li
              key={`${routine.botId}/${routine.routineId}`}
              className="flex min-h-11 items-center gap-3 not-first:separator-t"
            >
              <span className="min-w-0 flex-1 truncate">{routine.name}</span>
              <Button
                size="sm"
                data-action="run-now"
                aria-label={t("shell.forYou.repair.runNowFor", { routine: routine.name })}
                busy={again.pending(routine)}
                onClick={() => again.start(routine)}
              >
                {t("shell.forYou.repair.runNow")}
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="mt-2.5 flex flex-wrap gap-2">
        {repair.fixed ? (
          <Button size="sm" data-action="leave" busy={dismissing} onClick={dismiss}>
            {t("shell.forYou.repair.leave")}
          </Button>
        ) : (
          <>
            {signIn ? (
              <Button
                size="sm"
                variant="primary"
                data-action="fix"
                busy={signIn.busy}
                onClick={signIn.start}
              >
                {t("shell.forYou.repair.fix.signIn")}
              </Button>
            ) : (
              <FixLink repair={repair} />
            )}
            {/* It still works, so there is nothing to check; a new sign-in takes the card away. */}
            {repair.cause === "ending" ? null : (
              <Button size="sm" data-action="check-again" busy={checking} onClick={check}>
                {t("shell.forYou.repair.checkAgain")}
              </Button>
            )}
            <RemoveItem size="sm" standing={repairStanding(repair)} />
          </>
        )}
      </div>
    </Notice>
  );
}

/** The page that puts the cause right: the connection or app, the Bot's model, or the account's sheet. */
function FixLink({ repair: { kind, cause, botId, name, service, app } }: { repair: Repair }) {
  const { t } = useTranslation();
  const look = buttonVariants({ size: "sm", variant: "primary" });
  const label = t(`shell.forYou.repair.fix.${cause}`);
  if (kind !== "account")
    return (
      <Link
        to="/bots/$botId/connections"
        params={{ botId }}
        search={app ? { app: app.slug } : { connection: name }}
        data-action="fix"
        className={look}
      >
        {label}
      </Link>
    );
  if (cause === "model")
    return (
      <Link to="/bots/$botId/about" params={{ botId }} data-action="fix" className={look}>
        {label}
      </Link>
    );
  const known = serviceIdSchema.safeParse(service);
  return (
    <Link
      to="/settings/models"
      search={known.success && cause !== "none" ? { service: known.data } : {}}
      data-action="fix"
      className={look}
    >
      {label}
    </Link>
  );
}
