import { suggestionFor, type RosterSuggestion } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { IconButton } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { X } from "lucide-react";
import { useState, type ReactNode } from "react";

import { BotFace } from "@/components/bot-face";
import { browserStorage } from "@/components/shell/browser";
import { useShell } from "@/components/shell/shell-context";

import type { Density } from "./row";
import { useSectionActions } from "./use-section-actions";

const DISMISSED_KEY = "novogent:roster:dismissed";

function readDismissed(): Set<RosterSuggestion> {
  const raw = browserStorage.getItem(DISMISSED_KEY) ?? "";
  return new Set(
    raw
      .split(",")
      .filter((each): each is RosterSuggestion => each === "another" || each === "sort"),
  );
}

/**
 * One gentle next step under the roster: another Bot while there is only one, sections once there
 * are too many to take in at a glance. A tap does it; the cross puts it away on this device.
 */
export function Suggestion({ density }: { density: Density }) {
  const { t } = useTranslation();
  const { roster } = useShell();
  const sections = useSectionActions();
  const [dismissed, setDismissed] = useState(readDismissed);
  const roomy = density === "roomy";
  if (roster.status !== "ready") return null;
  const kind = suggestionFor({
    bots: roster.rows.length,
    sections: roster.sections.length,
    canSort: roster.canSort,
    canMake: roster.canMake,
    dismissed,
  });
  if (!kind) return null;

  const dismiss = () => {
    const next = new Set(dismissed).add(kind);
    setDismissed(next);
    browserStorage.setItem(DISMISSED_KEY, [...next].join(","));
  };
  const faces = roster.rows.slice(0, 3);
  const body: ReactNode = (
    <>
      <span className={cn("block font-semibold", roomy ? "text-body" : "text-footnote")}>
        {t(kind === "another" ? "roster.suggestion.anotherTitle" : "roster.suggestion.sortTitle")}
      </span>
      <span
        className={cn(
          "mt-0.5 block text-balance text-ink-2",
          roomy ? "text-footnote" : "text-caption",
        )}
      >
        {t(kind === "another" ? "roster.suggestion.anotherText" : "roster.suggestion.sortText")}
      </span>
      <span
        aria-hidden
        className={cn(
          "absolute flex -space-x-2",
          roomy ? "right-12 bottom-3" : "right-9 bottom-2.5",
        )}
      >
        {faces.map((row) => (
          <BotFace key={row.id} botId={row.id} hue={hueForBot(row.bot)} size={roomy ? 28 : 20} />
        ))}
      </span>
    </>
  );
  const card = cn(
    "pressable relative block w-full text-left transition-colors hover:bg-fill-1",
    roomy ? "py-4 pr-32 pl-4" : "py-3 pr-24 pl-3",
  );

  return (
    <div className={cn("animate-rise", roomy ? "px-4 pt-4" : "px-3 pt-3")}>
      <div className="relative card overflow-hidden ring-inset">
        {kind === "another" ? (
          <Link to="/bots/new" className={card}>
            {body}
          </Link>
        ) : (
          <button type="button" className={card} onClick={() => sections.startNew()}>
            {body}
          </button>
        )}
        <IconButton
          size="sm"
          label={t("roster.suggestion.dismiss")}
          onClick={dismiss}
          className={cn(
            "absolute",
            roomy ? "top-2 right-2" : "top-1 right-1 size-7 [&_svg]:size-3.5",
          )}
        >
          <X strokeWidth={2.25} aria-hidden />
        </IconButton>
      </div>
    </div>
  );
}
