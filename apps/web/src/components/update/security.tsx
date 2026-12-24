import { useSecurityUpdate } from "@novogent/core/queries";
import { Link } from "@tanstack/react-router";
import { ShieldAlert } from "lucide-react";

import { RAIL_LINK_ACTIVE, railItem, railName, type RailPlace } from "@/components/shell/rail-item";
import { Notice } from "@/components/states";

/** A row of the page rail that stays on every page until the update is installed. */
export function SecurityUpdateRow({ place }: { place: RailPlace }) {
  const update = useSecurityUpdate();
  if (!update) return null;
  return (
    <Link
      to="/settings/server"
      activeOptions={RAIL_LINK_ACTIVE}
      data-security-update=""
      title={update.title}
      className={railItem(place)}
    >
      <ShieldAlert strokeWidth={1.8} aria-hidden className="size-4.5 flex-none text-warning" />
      <span className={railName(place)}>{update.urgency}</span>
    </Link>
  );
}

/** The same in words: what waits and what the owner does about it. */
export function SecurityUpdateNotice({ className }: { className?: string }) {
  const update = useSecurityUpdate();
  if (!update) return null;
  return (
    <Notice
      tone="warning"
      role="status"
      icon={<ShieldAlert />}
      data-security-notice={update.need}
      className={className}
    >
      <Link to="/settings/server" className="font-medium underline underline-offset-2">
        {update.title}
      </Link>
      <p className="mt-0.5">{update.body}</p>
    </Notice>
  );
}
