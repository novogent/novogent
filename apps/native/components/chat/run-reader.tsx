import { previewPaths } from "@novogent/core";
import { View } from "react-native";

import { RunDetail } from "@/components/routines/run-detail";
import type { Path } from "@/lib/go";

import { ReaderHead } from "./panel-reader";
import type { PanelRun } from "./panel-run";
import { type PreviewChat, PreviewProvider } from "./preview-card";

/** A routine run read inside the panel, with the way back to the tab under it. */
export function RunReader({
  run,
  preview,
  backLabel,
  onBack,
  onLeave,
}: {
  run: PanelRun;
  preview: PreviewChat;
  backLabel: string;
  onBack: () => void;
  /** Opens a page once the panel has left. */
  onLeave: (path: Path) => void;
}) {
  const paths = run.run?.previews ? previewPaths([run.run.previews]) : preview.paths;
  return (
    <View testID="panel-run" className="gap-2 pb-4">
      <ReaderHead title={run.name} backLabel={backLabel} onBack={onBack} />
      <PreviewProvider value={{ ...preview, paths }}>
        <View className="px-5">
          <RunDetail
            name={run.name}
            at={run.at}
            text={run.text}
            run={run.run}
            botName={preview.botName}
            heading={false}
            onGo={onLeave}
          />
        </View>
      </PreviewProvider>
    </View>
  );
}
