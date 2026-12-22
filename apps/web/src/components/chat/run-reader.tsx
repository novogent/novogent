import { previewPaths } from "@novogent/core";
import { iconButtonVariants } from "@novogent/ui/components/button";
import { ChevronLeft } from "lucide-react";
import { useEffect, useRef } from "react";

import { RunDetail } from "@/components/routines/run-detail";

import type { PanelRun } from "./panel-run";
import { PreviewProvider, type PreviewChat } from "./preview-card";

const iconButton = iconButtonVariants({ size: "sm" });

/** A routine run read inside the side panel, with the way back to the tab under it. */
export function RunReader({
  run,
  preview,
  backLabel,
  onBack,
}: {
  run: PanelRun;
  preview: PreviewChat;
  backLabel: string;
  onBack: () => void;
}) {
  const back = useRef<HTMLButtonElement>(null);
  const paths = run.run?.previews ? previewPaths([run.run.previews]) : preview.paths;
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
      <PreviewProvider value={{ ...preview, paths }}>
        <RunDetail
          name={run.name}
          at={run.at}
          text={run.text}
          run={run.run}
          botName={preview.botName}
          className="px-1"
        />
      </PreviewProvider>
    </div>
  );
}
