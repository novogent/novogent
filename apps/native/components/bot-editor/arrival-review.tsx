import { writtenOut } from "@novogent/api/schemas/written-out";
import { type Arrival, arrivalParts } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { Notice } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { TriangleAlert } from "lucide-react-native";
import { type ReactNode, useState } from "react";
import { ScrollView, View } from "react-native";

import { TextFiles } from "@/components/text-files";

/**
 * A Bot from another computer or a file, read before it is brought in. Everything here is text
 * somebody else wrote, so it shows as plain text, and only the owner's press brings it in. A file
 * the server sent no text for is counted at the top: the owner accepts it without having read it.
 */
export function ArrivalSheet({
  name,
  arrival,
  onClose,
  onAccept,
}: {
  /** The Bot or the file it comes from. */
  name: string;
  arrival: Arrival | null;
  onClose: () => void;
  onAccept: (digest: string) => void;
}) {
  const { t } = useTranslation();
  // What is read stays in the sheet while it leaves.
  const [last, setLast] = useState({ name, arrival });
  if (arrival && last.arrival !== arrival) setLast({ name, arrival });
  const shown = arrival ? { name, arrival } : last;
  return (
    <Sheet
      open={arrival !== null}
      onClose={onClose}
      title={t("botEditor.arrival.title", { name: shown.name })}
      footer={
        <View className="gap-2">
          <Button
            testID="accept-arrival"
            variant="primary"
            size="lg"
            onPress={() => arrival && onAccept(arrival.digest)}
          >
            {t("botEditor.arrival.accept")}
          </Button>
          <Button variant="quiet" size="lg" onPress={onClose}>
            {t("botEditor.cancel")}
          </Button>
        </View>
      }
    >
      <View className="gap-5 px-5">
        <Text size="subhead" tone="ink-2">
          {t("botEditor.arrival.body")}
        </Text>
        {shown.arrival ? <Brought arrival={shown.arrival} /> : null}
      </View>
    </Sheet>
  );
}

function Brought({ arrival }: { arrival: Arrival }) {
  const { t } = useTranslation();
  const { followed, files, unread } = arrivalParts(arrival);
  return (
    <>
      {unread > 0 ? (
        <Notice tone="warning" icon={TriangleAlert}>
          {t("botEditor.arrival.unread", { count: unread })}
        </Notice>
      ) : null}
      <Part title={t("botEditor.fromLink.instructions")}>
        {followed.length === 0 ? (
          <Quiet>{t("botEditor.arrival.noInstructions")}</Quiet>
        ) : (
          followed.map(({ file, text }) => (
            <View key={file} className="gap-1">
              <Text size="footnote" tone="ink-2">
                {writtenOut(file)}
              </Text>
              <ReadText>{writtenOut(text)}</ReadText>
            </View>
          ))
        )}
      </Part>
      <Part title={t("botEditor.fromLink.skills")}>
        {arrival.skills.length === 0 ? (
          <Quiet>{t("botEditor.arrival.noSkills")}</Quiet>
        ) : (
          <>
            <Text size="footnote" tone="ink-2">
              {t("botEditor.arrival.skillsNote")}
            </Text>
            {arrival.skills.map((skill) => (
              <View key={skill.name}>
                <Text size="subhead" strong>
                  {writtenOut(skill.name)}
                </Text>
                <Text size="footnote" tone="ink-2">
                  {writtenOut(skill.description)}
                </Text>
              </View>
            ))}
          </>
        )}
      </Part>
      <Part title={t("botEditor.arrival.files", { count: files.length })}>
        <View className="rounded-xl bg-fill-1 px-4 py-1">
          <TextFiles files={files} />
        </View>
      </Part>
    </>
  );
}

/** A long text somebody else wrote, whole, in a box of its own that scrolls. */
export function ReadText({ children }: { children: string }) {
  return (
    <ScrollView nestedScrollEnabled className="max-h-80 rounded-xl bg-fill-1 px-4 py-3">
      <Text selectable size="subhead" className="pb-6">
        {children}
      </Text>
    </ScrollView>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="gap-2">
      <Text size="footnote" tone="ink-2" strong accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

function Quiet({ children }: { children: string }) {
  return (
    <Text size="subhead" tone="ink-2">
      {children}
    </Text>
  );
}
