import type { AppSummary } from "@novogent/api/schemas/apps";
import { personId } from "@novogent/api/schemas/person";
import { useAppAudience, useAudienceWords } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import { SearchField } from "@novogent/ui-native/components/search-field";
import { Segmented } from "@novogent/ui-native/components/segmented";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { ListSkeleton, LoadError, Notice } from "@novogent/ui-native/components/states";
import { Switch } from "@novogent/ui-native/components/switch";
import { Text } from "@novogent/ui-native/components/text";
import { Building2, Info, Lock, Users } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { usePeoplePictures } from "@/components/chat/speaker";
import { PersonMark } from "@/components/marks";
import { useSession } from "@/lib/session";

/** Who opens the app, as a row; its person and the owners change it in a sheet. */
export function AppSharing({ app }: { app: AppSummary }) {
  const { t } = useTranslation();
  const { person } = useSession();
  const words = useAudienceWords(person.id);
  const [open, setOpen] = useState(false);
  const { everyone, people, decides, opens } = app.access;
  return (
    <>
      <ListGroup
        title={t("apps.sharing.title")}
        footer={opens ? undefined : t("apps.sharing.closedToYou")}
      >
        <Row
          testID="app-sharing"
          leading={<Tile icon={everyone ? Building2 : people ? Users : Lock} />}
          title={words(app.access)}
          opens={decides}
          onPress={decides ? () => setOpen(true) : undefined}
        />
      </ListGroup>
      {decides ? <SharingSheet app={app} open={open} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

const CHOICES = ["people", "everyone"] as const;

/** Everyone or chosen people; each change saves at once and an owner undoes it in the change log. */
function SharingSheet({
  app,
  open,
  onClose,
}: {
  app: AppSummary;
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const audience = useAppAudience(app, open);
  const { person, shown, query, setQuery, found } = audience;
  const pictures = usePeoplePictures(open);
  const mark = (id: string, name: string) => (
    <PersonMark name={name} picture={pictures.get(personId(id)) ?? null} size={32} />
  );
  return (
    <Sheet open={open} onClose={onClose} title={t("apps.sharing.sheetTitle", { app: app.title })}>
      <View testID="app-sharing-sheet" className="gap-5 px-5">
        <Text size="subhead" tone="ink-2">
          {t("apps.sharing.sheetIntro")}
        </Text>
        {audience.failed ? (
          <LoadError message={t("apps.sharing.loadError")} onRetry={audience.again} />
        ) : !shown ? (
          <ListSkeleton rows={3} />
        ) : (
          <>
            <Segmented
              legend={t("apps.sharing.title")}
              value={shown.everyone ? "everyone" : "people"}
              onChange={(value) => audience.setEveryone(value === "everyone")}
              options={CHOICES.map((value) => ({
                value,
                label: t(`apps.sharing.choice.${value}`),
              }))}
            />
            {shown.everyone ? (
              <Text size="footnote" tone="ink-2" className="px-1">
                {t("apps.sharing.everyoneHint")}
              </Text>
            ) : (
              <>
                {audience.searches ? (
                  <SearchField label={t("apps.sharing.search")} value={query} onChange={setQuery} />
                ) : null}
                {person || found.length > 0 ? (
                  <ListGroup>
                    {person ? (
                      <Row
                        leading={mark(person.id, person.name)}
                        title={person.name}
                        detail={t("apps.sharing.itsPerson")}
                      />
                    ) : null}
                    {found.map(({ id, name }) => (
                      <Row
                        key={id}
                        testID={`share-${id}`}
                        leading={mark(id, name)}
                        title={name}
                        trailing={
                          <Switch
                            checked={shown.people.includes(id)}
                            busy={audience.busy}
                            label={t("apps.sharing.switch", { name, app: app.title })}
                            onCheckedChange={(on) => audience.setPerson(id, on)}
                          />
                        }
                      />
                    ))}
                  </ListGroup>
                ) : null}
                {audience.alone ? <Notice icon={Info}>{t("apps.sharing.noOthers")}</Notice> : null}
              </>
            )}
          </>
        )}
      </View>
    </Sheet>
  );
}
