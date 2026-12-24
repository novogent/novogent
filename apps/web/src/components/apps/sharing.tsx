import type { AppSummary } from "@novogent/api/schemas/apps";
import { personId } from "@novogent/api/schemas/person";
import { useAppAudience, useAudienceWords } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { SearchField } from "@novogent/ui/components/search-field";
import { Segmented } from "@novogent/ui/components/segmented";
import { Switch } from "@novogent/ui/components/switch";
import { Building2, Lock, Users } from "lucide-react";
import { useState } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { usePeoplePictures } from "@/components/chat/speaker";
import { PersonMark } from "@/components/person-mark";
import { ButtonRow, ListGroup, Row, Tile } from "@/components/settings/list";
import { ListSkeleton, LoadError, Notice } from "@/components/states";
import { authClient } from "@/lib/auth-client";

/** Who opens the app, as a row; its person and the owners change it in a sheet. */
export function AppSharing({ app }: { app: AppSummary }) {
  const { t } = useTranslation();
  const words = useAudienceWords(authClient.useSession().data?.user.id);
  const [open, setOpen] = useState(false);
  const { everyone, people, decides } = app.access;
  const row = {
    id: "app-sharing",
    icon: <Tile>{everyone ? <Building2 /> : people ? <Users /> : <Lock />}</Tile>,
    title: words(app.access),
    wrap: true,
  };
  return (
    <>
      <ListGroup
        title={t("apps.sharing.title")}
        footer={app.access.opens ? undefined : t("apps.sharing.closedToYou")}
      >
        {decides ? <ButtonRow {...row} chevron onClick={() => setOpen(true)} /> : <Row {...row} />}
      </ListGroup>
      {decides ? <SharingSheet app={app} open={open} onOpenChange={setOpen} /> : null}
    </>
  );
}

/** Everyone or chosen people; each change saves at once and an owner undoes it in the change log. */
function SharingSheet({
  app,
  open,
  onOpenChange,
}: {
  app: AppSummary;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const audience = useAppAudience(app, open);
  const { person, shown, query, setQuery, found } = audience;
  const pictures = usePeoplePictures(open);
  const mark = (id: string, name: string) => (
    <PersonMark
      name={name}
      picture={pictures.get(personId(id)) ?? null}
      className="size-7 bg-fill-3 text-caption text-ink"
    />
  );
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("apps.sharing.sheetTitle", { app: app.title })}
      description={t("apps.sharing.sheetIntro")}
    >
      {audience.failed ? (
        <LoadError message={t("apps.sharing.loadError")} onRetry={audience.again} />
      ) : !shown ? (
        <ListSkeleton label={t("common.loading")} rows={3} />
      ) : (
        <div data-app-sharing={app.name} className="space-y-5 pt-1">
          <Segmented
            legend={t("apps.sharing.title")}
            value={shown.everyone ? "everyone" : "people"}
            onChange={(value) => audience.setEveryone(value === "everyone")}
            options={(["people", "everyone"] as const).map((value) => ({
              value,
              label: t(`apps.sharing.choice.${value}`),
              name: t(`apps.sharing.choice.${value}`),
            }))}
          />
          {shown.everyone ? (
            <p className="px-1 text-footnote text-pretty text-ink-2">
              {t("apps.sharing.everyoneHint")}
            </p>
          ) : (
            <>
              {audience.searches ? (
                <SearchField label={t("apps.sharing.search")} value={query} onChange={setQuery} />
              ) : null}
              <ListGroup>
                {person ? (
                  <Row
                    icon={mark(person.id, person.name)}
                    title={person.name}
                    detail={t("apps.sharing.itsPerson")}
                  />
                ) : null}
                {found.map(({ id, name }) => (
                  <Row
                    key={id}
                    id={`share-${id}`}
                    icon={mark(id, name)}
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
              {audience.alone ? <Notice>{t("apps.sharing.noOthers")}</Notice> : null}
            </>
          )}
        </div>
      )}
    </Sheet>
  );
}
