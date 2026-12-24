import type { Release } from "@novogent/core";
import { useWhatsNew } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Card, Tile } from "@novogent/ui-native/components/list";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { Text } from "@novogent/ui-native/components/text";
import { Sparkles } from "lucide-react-native";
import { useRef } from "react";
import { View } from "react-native";

import { go, type Path } from "@/lib/go";

/** Opens "What's new" once after Novogent is updated, on whichever device the person uses next. */
export function WhatsNewOnUpdate() {
  const news = useWhatsNew();
  if (!news) return null;
  return (
    <WhatsNewSheet
      open={news.open}
      releases={news.releases}
      onOpenChange={(next) => {
        if (!next) news.close();
      }}
    />
  );
}

/** The notes of one or more releases, newest first, each thing with a way to its page. */
export function WhatsNewSheet({
  open,
  onOpenChange,
  releases,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  releases: readonly Release[];
}) {
  const { t } = useTranslation();
  // The page opens once the sheet has left; iOS shows none over it before.
  const page = useRef<string | null>(null);
  return (
    <Sheet
      open={open}
      onClose={() => onOpenChange(false)}
      onGone={() => {
        const to = page.current;
        page.current = null;
        if (to) go(to as Path);
      }}
      title={t("settings.whatsNew.heading", { version: releases[0]?.version ?? "" })}
      footer={
        <Button
          testID="whats-new-done"
          variant="primary"
          size="lg"
          onPress={() => onOpenChange(false)}
        >
          {t("settings.whatsNew.done")}
        </Button>
      }
    >
      <View className="gap-5 px-4 pb-2">
        <Text size="subhead" tone="ink-2" className="px-1">
          {t("settings.whatsNew.intro")}
        </Text>
        {releases.map((release) => (
          <View key={release.version} className="gap-3">
            {releases.length > 1 ? (
              <Text
                size="footnote"
                tone="ink-2"
                strong
                accessibilityRole="header"
                className="px-1 tabular-nums"
              >
                {release.version}
              </Text>
            ) : null}
            {release.notes.map((note) => (
              <Card key={note.id}>
                <View className="flex-row items-start gap-3 p-3">
                  <Tile icon={Sparkles} />
                  <View className="flex-1 gap-0.5">
                    <Text size="subhead" strong>
                      {t(note.title)}
                    </Text>
                    <Text size="footnote" tone="ink-2">
                      {t(note.body)}
                    </Text>
                    {note.page ? (
                      <View className="items-start pt-2">
                        <Button
                          size="sm"
                          accessibilityLabel={`${t("settings.whatsNew.open")}: ${t(note.title)}`}
                          onPress={() => {
                            page.current = note.page ?? null;
                            onOpenChange(false);
                          }}
                        >
                          {t("settings.whatsNew.open")}
                        </Button>
                      </View>
                    ) : null}
                  </View>
                </View>
              </Card>
            ))}
          </View>
        ))}
      </View>
    </Sheet>
  );
}
