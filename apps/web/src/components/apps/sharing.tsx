import type { AppAudienceState, AppSummary } from "@novogent/api/schemas/apps";
import { personId } from "@novogent/api/schemas/person";
import { useTranslation } from "@novogent/i18n";
import { SearchField } from "@novogent/ui/components/search-field";
import { Segmented } from "@novogent/ui/components/segmented";
import { Switch } from "@novogent/ui/components/switch";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, Lock, Users } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Sheet } from "@/components/bot-page/sheet";
import { usePeoplePictures } from "@/components/chat/speaker";
import { PersonMark } from "@/components/person-mark";
import { ButtonRow, ListGroup, Row, Tile } from "@/components/settings/list";
import { ListSkeleton, LoadError, Notice } from "@/components/states";
import { authClient } from "@/lib/auth-client";
import { client, orpc } from "@/utils/orpc";

/** From this many people on, the sheet has a search. */
const SEARCH_FROM = 9;

type Choice = { everyone: boolean; people: string[] };

const choiceOf = (state: AppAudienceState): Choice => ({
  everyone: state.everyone,
  people: state.people.map(({ id }) => id),
});

/** Who the app is open to, in a line. */
function useAudienceWords() {
  const { t } = useTranslation();
  const me = authClient.useSession().data?.user.id;
  return ({ everyone, people, person }: AppSummary["access"]) => {
    if (everyone) return t("apps.sharing.everyone");
    if (!person)
      return people ? t("apps.sharing.people", { count: people }) : t("apps.sharing.nobody");
    const mine = person.id === me;
    if (people)
      return mine
        ? t("apps.sharing.youAnd", { count: people })
        : t("apps.sharing.personAnd", { name: person.name, count: people });
    return mine ? t("apps.sharing.onlyYou") : t("apps.sharing.onlyPerson", { name: person.name });
  };
}

/** Who opens the app, as a row; its person and the owners change it in a sheet. */
export function AppSharing({ app }: { app: AppSummary }) {
  const { t } = useTranslation();
  const words = useAudienceWords();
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
  const queryClient = useQueryClient();
  const input = { name: app.name };
  const key = orpc.apps.audience.queryKey({ input });
  const audience = useQuery({
    ...orpc.apps.audience.queryOptions({ input }),
    enabled: open,
    meta: { ownErrorState: true },
  });
  const pictures = usePeoplePictures(open);
  const [query, setQuery] = useState("");
  const save = useMutation({
    mutationFn: ({ seen, next }: { seen: Choice; next: Choice }) =>
      client.apps.setAudience({ ...input, seen, next }),
    onSuccess: (state) => {
      queryClient.setQueryData(key, state);
      void queryClient.invalidateQueries({ queryKey: orpc.apps.list.key() });
      void queryClient.invalidateQueries({ queryKey: orpc.company.audit.key() });
    },
    onError: (error) => {
      const conflict = error instanceof ORPCError && error.code === "CONFLICT";
      toast.error(t(conflict ? "apps.sharing.changedMeanwhile" : "apps.sharing.saveFailed"));
      void queryClient.invalidateQueries({ queryKey: key });
    },
  });
  const state = audience.data;
  const seen = state ? choiceOf(state) : null;
  const shown = save.isPending ? save.variables.next : seen;
  const change = (next: Choice) => {
    if (seen && !save.isPending) save.mutate({ seen, next });
  };
  const typed = query.trim().toLocaleLowerCase();
  const choices = state?.choices ?? [];
  const found = choices.filter(({ name }) => name.toLocaleLowerCase().includes(typed));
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
      {audience.isError ? (
        <LoadError message={t("apps.sharing.loadError")} onRetry={() => void audience.refetch()} />
      ) : !state || !shown ? (
        <ListSkeleton label={t("common.loading")} rows={3} />
      ) : (
        <div data-app-sharing={app.name} className="space-y-5 pt-1">
          <Segmented
            legend={t("apps.sharing.title")}
            value={shown.everyone ? "everyone" : "people"}
            onChange={(value) => change({ ...shown, everyone: value === "everyone" })}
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
              {choices.length >= SEARCH_FROM ? (
                <SearchField label={t("apps.sharing.search")} value={query} onChange={setQuery} />
              ) : null}
              <ListGroup>
                {state.person ? (
                  <Row
                    icon={mark(state.person.id, state.person.name)}
                    title={state.person.name}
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
                        busy={save.isPending}
                        label={t("apps.sharing.switch", { name, app: app.title })}
                        onCheckedChange={(on) =>
                          change({
                            everyone: false,
                            people: on
                              ? [...shown.people, id]
                              : shown.people.filter((each) => each !== id),
                          })
                        }
                      />
                    }
                  />
                ))}
              </ListGroup>
              {choices.length === 0 ? <Notice>{t("apps.sharing.noOthers")}</Notice> : null}
            </>
          )}
        </div>
      )}
    </Sheet>
  );
}
