import type {
  LookoutAnswer,
  LookoutDepth,
  LookoutNote,
  LookoutTag,
} from "@novogent/api/schemas/lookout";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { Text } from "@novogent/ui-native/components/text";
import { Lightbulb, TriangleAlert } from "lucide-react-native";
import { useState } from "react";
import { ScrollView, useWindowDimensions, View } from "react-native";

import { Markdown } from "./markdown";

/** What the chat tray needs to show the lookout's note and act on it. */
export interface TrayNote {
  /** The note showing beside the chat, or null. */
  note: LookoutNote | null;
  /** The message box holds the note's quote, so the tray leaves it out. */
  carrying: boolean;
  botName: string;
  /** Shows the explanation the note came with. */
  open: () => void;
  /** Rewrites the explanation more plainly or in more detail; false when none came. */
  explain: (depth: LookoutDepth) => Promise<boolean>;
  answer: (answer: LookoutAnswer) => void;
  /**
   * Quotes the note in the empty message box, ready for the person's words to the Bot; false when
   * the box holds text.
   */
  ask: () => boolean;
  turnOff: () => void;
}

/** A note about the work itself warns; one about how something works informs. */
export function LookoutIcon({ tag }: { tag: LookoutTag }) {
  return tag === "heads_up" ? (
    <Icon icon={TriangleAlert} size={16} tone="warning" />
  ) : (
    <Icon icon={Lightbulb} size={16} />
  );
}

/**
 * The note opened in the chat tray: its line and, once the person opens it, the title and
 * explanation it came with, with the person's answers. Each answer closes the note; asking for it
 * more plainly or in more detail rewrites the explanation in place.
 */
export function LookoutPanel({
  note,
  botName,
  open,
  explain,
  answer,
  ask,
  turnOff,
}: { note: LookoutNote } & Pick<
  TrayNote,
  "botName" | "open" | "explain" | "answer" | "ask" | "turnOff"
>) {
  const { t } = useTranslation();
  const { height } = useWindowDimensions();
  const [writing, setWriting] = useState(false);
  const [failed, setFailed] = useState(false);
  const [boxFull, setBoxFull] = useState(false);
  const write = (depth: LookoutDepth) => {
    setWriting(true);
    setFailed(false);
    setBoxFull(false);
    void explain(depth).then((done) => {
      setWriting(false);
      setFailed(!done);
    });
  };
  return (
    <View
      testID="lookout"
      accessibilityLabel={t("chat.lookout.label")}
      className="gap-2 px-2.5 pt-2 pb-1"
    >
      <View accessible className="flex-row items-center gap-1.5">
        <LookoutIcon tag={note.tag} />
        <Text size="caption" tone="ink-2" strong>
          {t(`chat.lookout.${note.tag}`)}
        </Text>
      </View>
      {note.opened ? (
        <>
          <Text size="subhead" strong accessibilityRole="header">
            {note.title}
          </Text>
          <ScrollView nestedScrollEnabled style={{ maxHeight: Math.min(height * 0.4, 320) }}>
            <Markdown text={note.explanation} />
          </ScrollView>
        </>
      ) : (
        <Text size="subhead">{note.learn}</Text>
      )}
      {writing ? (
        <Text size="footnote" tone="ink-2" accessibilityLiveRegion="polite">
          {t("chat.lookout.writing")}
        </Text>
      ) : failed || boxFull ? (
        <Text size="footnote" tone="danger" accessibilityRole="alert">
          {t(failed ? "chat.lookout.failed" : "chat.lookout.boxHasText")}
        </Text>
      ) : null}
      <View className="flex-row flex-wrap items-center gap-x-1.5 gap-y-3 py-1.5">
        {note.opened ? (
          <>
            <Button testID="lookout-understood" size="sm" onPress={() => answer("understood")}>
              {t("chat.lookout.understood")}
            </Button>
            <Button testID="lookout-ask" size="sm" onPress={() => setBoxFull(!ask())}>
              {t("chat.lookout.ask", { name: botName })}
            </Button>
            <Button size="sm" variant="quiet" disabled={writing} onPress={() => write("simpler")}>
              {t("chat.lookout.simpler")}
            </Button>
            <Button size="sm" variant="quiet" disabled={writing} onPress={() => write("detail")}>
              {t("chat.lookout.detail")}
            </Button>
            <Button size="sm" variant="quiet" onPress={() => answer("not_relevant")}>
              {t("chat.lookout.notRelevant")}
            </Button>
          </>
        ) : (
          <>
            <Button testID="lookout-more" size="sm" onPress={open}>
              {t("chat.lookout.more")}
            </Button>
            <Button size="sm" variant="quiet" onPress={() => answer("known")}>
              {t("chat.lookout.known")}
            </Button>
            <Button size="sm" variant="quiet" onPress={() => answer("dismissed")}>
              {t("chat.lookout.dismiss")}
            </Button>
          </>
        )}
        <Button size="sm" variant="quiet" onPress={turnOff}>
          {t("chat.lookout.off")}
        </Button>
      </View>
    </View>
  );
}
