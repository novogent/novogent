import type { AppSummary } from "@novogent/api/schemas/apps";
import { fileSize } from "@novogent/core";
import {
  useAppHistory,
  useAppMaker,
  useAppProblems,
  useCollectionName,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Icon } from "@novogent/ui-native/components/icon";
import { LoadError, Notice } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { Lock, TriangleAlert } from "lucide-react-native";
import { View } from "react-native";

import { AppIcon } from "@/components/app-icon";
import { useBotNames } from "@/components/company/rule-change";
import { useRosterWords } from "@/components/roster/words";

import { AppAsking } from "./asking";
import { Fact, FactPills, FactsCard } from "./facts";
import { OpenList } from "./open-list";
import { AppSharing } from "./sharing";

/** The published apps as rows of one card; a press opens an app's facts, `current` the open one. */
export function AppList({
  apps,
  current,
  onOpen,
}: {
  apps: readonly AppSummary[];
  current: string | null;
  onOpen: (name: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <OpenList
      label={t("apps.title")}
      kind="app"
      current={current}
      onOpen={onOpen}
      rows={apps.map((app) => ({
        name: app.name,
        title: app.title,
        about: app.description || app.name,
        notes: [
          app.problems.length > 0 ? t("apps.problems.title") : null,
          app.access.opens ? null : t("apps.sharing.closedToYou"),
        ].filter((note) => note !== null),
        leading: (
          <View className="size-9 items-center justify-center rounded-xl bg-fill-1">
            <AppIcon mask={app.iconMask} size={18} color="--color-ink" />
          </View>
        ),
        trailing: (
          <>
            {app.problems.length > 0 ? (
              <Icon icon={TriangleAlert} size={16} tone="warning" />
            ) : null}
            {app.access.opens ? null : <Icon icon={Lock} size={16} tone="ink-3" />}
          </>
        ),
      }))}
    />
  );
}

/**
 * What went wrong in the app: what its publish found in the build, then what its page threw or
 * failed to call while people used this version, the latest first. The Bot that keeps the app reads
 * the same list with `apps.problems`.
 */
function Problems({ app }: { app: AppSummary }) {
  const { t } = useTranslation();
  const { isPending, failed, retry, seen } = useAppProblems(app);
  if (failed && app.problems.length === 0)
    return <LoadError message={t("apps.problems.loadError")} onRetry={retry} />;
  if (app.problems.length === 0 && seen.length === 0)
    return (
      <Text testID="app-problems-none" size="footnote" tone="ink-2" className="px-1">
        {isPending ? t("common.loading") : t("apps.problems.none")}
      </Text>
    );
  return (
    <View testID="app-problems" className="gap-2">
      <Text size="footnote" tone="ink-2" strong accessibilityRole="header" className="px-1">
        {t("apps.problems.title")}
      </Text>
      {app.problems.map(({ file, message }) => (
        <Notice key={`${file}:${message}`} tone="warning" icon={TriangleAlert}>
          {file ? `${file}\n${message}` : message}
        </Notice>
      ))}
      {seen.map(({ key, message, line }) => (
        <Notice key={key} tone="warning" icon={TriangleAlert}>
          {`${message.length > MESSAGE_MAX ? `${message.slice(0, MESSAGE_MAX)}…` : message}\n${line}`}
        </Notice>
      ))}
    </View>
  );
}

/** About four lines of a page's error, which can hold its whole stack. */
const MESSAGE_MAX = 200;

/**
 * One app open on the Apps page: what it is and where it comes from, what it may reach and keep,
 * and what went wrong in it.
 */
export function AppDetail({ app }: { app: AppSummary }) {
  const { t, i18n } = useTranslation();
  const words = useRosterWords();
  const botName = useBotNames();
  const maker = useAppMaker(botName);
  const collectionName = useCollectionName();
  const locale = i18n.resolvedLanguage ?? i18n.language;
  const versions = useAppHistory(app.name, app.access.opens)?.length;
  const none = t("apps.facts.none");
  const sizeOf = ({ files, bytes }: { files: number; bytes: number }) =>
    t("apps.facts.files", { count: files, size: fileSize(bytes, locale) });
  return (
    <View className="gap-4">
      <AppSharing app={app} />
      {app.ask ? <AppAsking app={app} /> : null}
      <FactsCard
        footer={[
          t("apps.by", { name: maker(app.by) }),
          t("apps.changed", { when: words.time(app.at, Date.now()) }),
          versions && versions > 1 ? t("apps.versions", { count: versions }) : null,
        ]
          .filter(Boolean)
          .join(" · ")}
      >
        <Fact label={t("apps.facts.bot")} value={botName(app.bot)} />
        <Fact label={t("apps.facts.folder")} value={app.folder} selectable />
        <Fact label={t("apps.facts.collections")}>
          <FactPills items={app.collections.map(collectionName)} empty={none} />
        </Fact>
        <Fact label={t("apps.facts.actions")}>
          <FactPills items={app.actions} empty={none} />
        </Fact>
        <Fact label={t("apps.facts.network")}>
          <FactPills items={app.network} empty={t("apps.facts.noNetwork")} />
        </Fact>
        <Fact label={t("apps.facts.build")} value={sizeOf(app)} />
        <Fact
          label={t("apps.facts.backend")}
          value={app.backend ? sizeOf(app.backend) : t("apps.facts.noBackend")}
          note={app.backend ? t("apps.facts.backendNote") : undefined}
        />
      </FactsCard>
      {app.access.opens ? <Problems app={app} /> : null}
    </View>
  );
}
