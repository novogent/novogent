import {
  type HomeChoiceState,
  type ImportProgress,
  useApi,
  useBotFile,
} from "@novogent/core/queries";
import { Card } from "@novogent/ui-native/components/list";
import { Notice } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { TriangleAlert } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { useCSSVariable } from "uniwind";

import { go } from "@/lib/go";
import { removeTemporary } from "@/lib/temporary-files";
import { type LocalFile, useFileSources, useUploadClient } from "@/lib/upload";

import { ArrivalSheet } from "./arrival-review";

/**
 * Bringing in a Bot file exported from Novogent or Hermes, once the owner read it; the Bot's chat
 * opens when it is here. How it goes stays on the page, since a file may take minutes.
 */
export function useImportBot(choice: HomeChoiceState) {
  const { tell } = useApi();
  const [progress, setProgress] = useState<ImportProgress>(null);
  const { busy, read, review, take, close } = useBotFile<LocalFile>({
    client: useUploadClient(),
    choice,
    say: (next) => {
      if (next?.state === "done") {
        setProgress(null);
        tell({ tone: "success", text: next.text });
      } else setProgress(next);
    },
    open: (botId) => go(`/bots/${botId}`),
  });
  const done = () => {
    if (read) removeTemporary(read.file.uri);
  };
  const sources = useFileSources(([file, ...rest]) => {
    for (const each of rest) removeTemporary(each.uri);
    if (file) void review(file).then((opened) => opened || removeTemporary(file.uri));
  });

  return {
    busy,
    /** Opens the phone's file picker. */
    pick: () => {
      setProgress(null);
      void sources.documents();
    },
    /** Render once on the screen. */
    input: (
      <>
        <Progress progress={progress} />
        <ArrivalSheet
          name={read?.file.name ?? ""}
          arrival={read?.arrival ?? null}
          onClose={() => {
            done();
            close();
          }}
          onAccept={(digest) => void take(digest).then(done)}
        />
      </>
    ),
  };
}

function Progress({ progress }: { progress: ImportProgress }) {
  const ink = String(useCSSVariable("--color-ink"));
  if (!progress) return null;
  if (progress.state === "failed")
    return (
      <Notice tone="danger" icon={TriangleAlert}>
        {progress.text}
      </Notice>
    );
  return (
    <Card>
      <View
        accessible
        accessibilityLiveRegion="polite"
        accessibilityLabel={progress.text}
        accessibilityState={{ busy: true }}
        className="min-h-12 flex-row items-center gap-3 px-4 py-2"
      >
        <ActivityIndicator size="small" color={ink} />
        <Text size="subhead" className="flex-1">
          {progress.text}
        </Text>
      </View>
    </Card>
  );
}
