import { iconButtonVariants } from "@novogent/ui/components/button";
import { ChevronLeft } from "lucide-react";
import { useEffect, useRef } from "react";

import { RunDetail } from "@/components/routines/run-detail";

import type { PanelRun } from "./panel-run";

const iconButton = iconButtonVariants({ size: "sm" });

/** A routine run read inside the side panel, with the way back to the tab under it. */
export function RunReader({
  run,
  botName,
  backLabel,
  onBack,
}: {
  run: PanelRun;
  botName: string;
  backLabel: string;
  onBack: () => void;
}) {
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => back.current?.focus(), [run.key]);
  return (
    <div data-panel-run={run.name} className="flex flex-col gap-2 px-3 pt-1">
      <div className="flex items-center gap-1">
        <button
          ref={back}
          type="button"
          data-panel-back
          onClick={onBack}
          aria-label={backLabel}
          title={backLabel}
          className={iconButton}
        >
          <ChevronLeft aria-hidden strokeWidth={2} />
        </button>
      </div>
      <RunDetail
        name={run.name}
        at={run.at}
        text={run.text}
        run={run.run}
        botName={botName}
        className="px-1"
      />
    </div>
  );
}
