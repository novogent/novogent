import type { NovogentUpdates } from "@novogent/api/schemas/updates";
import { useTranslation } from "@novogent/i18n";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ShieldAlert } from "lucide-react";

import { RAIL_LINK_ACTIVE, railItem, railName, type RailPlace } from "@/components/shell/rail-item";
import { Notice } from "@/components/states";
import { orpc } from "@/utils/orpc";

/** The server itself looks for a release every six hours. */
const READ_EVERY_MS = 15 * 60_000;

/** Why a security update does not install itself and only a person gets it done, or null. */
function needOf({ waiting, running, way }: NovogentUpdates) {
  if (!waiting || running || waiting.urgency === "ordinary") return null;
  // Whoever went back from a release chose that.
  if (!waiting.hold || waiting.hold === "ordinary" || waiting.hold === "takenBack") return null;
  if (waiting.hold !== "way") return waiting.hold;
  return way === "container" || way === "noService" ? way : null;
}

/** The security update that waits for a person; null for everyone but the company's owners. */
function useSecurityUpdate() {
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  const { data } = useQuery({
    ...orpc.updates.state.queryOptions(),
    enabled: access.data?.superadmin === true,
    refetchInterval: READ_EVERY_MS,
    meta: { ownErrorState: true },
  });
  const need = data && needOf(data);
  return need && data.waiting ? { need, waiting: data.waiting } : null;
}

/** A row of the page rail that stays on every page until the update is installed. */
export function SecurityUpdateRow({ place }: { place: RailPlace }) {
  const { t } = useTranslation();
  const update = useSecurityUpdate();
  if (!update) return null;
  const title = t("settings.updates.tell.needsTitle", { version: update.waiting.version });
  return (
    <Link
      to="/settings/server"
      activeOptions={RAIL_LINK_ACTIVE}
      data-security-update=""
      title={title}
      className={railItem(place)}
    >
      <ShieldAlert strokeWidth={1.8} aria-hidden className="size-4.5 flex-none text-warning" />
      <span className={railName(place)}>
        {t(`settings.updates.urgency.${update.waiting.urgency}`)}
      </span>
    </Link>
  );
}

/** The same in words: what waits and what the owner does about it. */
export function SecurityUpdateNotice({ className }: { className?: string }) {
  const { t } = useTranslation();
  const update = useSecurityUpdate();
  if (!update) return null;
  const { need, waiting } = update;
  return (
    <Notice
      tone="warning"
      role="status"
      icon={<ShieldAlert />}
      data-security-notice={need}
      className={className}
    >
      <Link to="/settings/server" className="font-medium underline underline-offset-2">
        {t("settings.updates.tell.needsTitle", { version: waiting.version })}
      </Link>
      <p className="mt-0.5">
        {need === "failed"
          ? t("settings.updates.hold.failed")
          : t(`settings.updates.tell.needs.${need}`, { hermes: waiting.minHermes })}
      </p>
    </Notice>
  );
}
