import { connectionName } from "@novogent/core";
import { isSecureOrigin, useBotConnections } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { ListSkeleton, LoadError, Notice } from "@novogent/ui-native/components/states";
import { router } from "expo-router";
import { Plug, Search, TriangleAlert } from "lucide-react-native";

import { BotFace } from "@/components/bot-face";
import { useBotRights } from "@/components/bot-page/rights";
import { back, type Path } from "@/lib/go";

import { AddressForm } from "./address-form";
import { BotSubpage, useBotOf } from "./bot-subpage";
import { ConnectionDetail } from "./connection-detail";
import { ConnectionsList } from "./connections-list";
import {
  openAndConnect,
  useReturnOrigin,
  useSignInEnds,
  useSignInWindow,
  useWantedConnect,
} from "./sign-in-window";

/** A Bot's connections: the list, one of them, or the form that adds one by its address. */
export function ConnectionsScreen({
  botId,
  connection,
  byAddress,
}: {
  botId: string;
  connection: string | undefined;
  byAddress: boolean;
}) {
  const { t } = useTranslation();
  const { name, others } = useBotOf(botId);
  const owner = useBotRights(botId).may("owner");
  const home: Path = `/bots/${botId}/connections`;
  const pageOf = (id: string): Path => `${home}?connection=${encodeURIComponent(id)}`;
  const returnOrigin = useReturnOrigin();
  const page = useBotConnections({
    botId,
    name,
    returnOrigin,
    openWindow: useSignInWindow(connection ? pageOf(connection) : home),
    onRemoved: () => back(home),
  });
  const { overview, data } = page;
  useSignInEnds(Object.values(page.attempts).some((attempt) => attempt.phase === "signing-in"));

  useWantedConnect(connection ? pageOf(connection) : null, (signIn) => {
    if (connection) page.connect(connection, signIn);
  });

  const body = () => {
    if (overview.isPending) return <ListSkeleton rows={5} />;
    if (overview.isError)
      return (
        <LoadError
          art={<BotFace botId={botId} size={48} state="offline" />}
          message={t("connections.loadError")}
          onRetry={() => void overview.refetch()}
        />
      );
    if (!data) return <Notice icon={Plug}>{t("connections.unavailable")}</Notice>;

    if (byAddress && owner)
      return (
        <AddressForm
          name={name}
          taken={page.taken}
          busy={page.adding}
          onAdd={(input) =>
            void page.addByAddress(input).then((added) => {
              // The same page goes on, because it follows the sign-in it has just opened.
              if (added) router.setParams({ connection: input.name, add: undefined });
            })
          }
        />
      );

    if (connection) {
      const entry = page.entryOf(connection);
      const own = page.ownOf(connection);
      if (!entry && !own)
        return (
          <Notice icon={Search}>
            {t("connections.noMatch", { query: connectionName(connection) })}
          </Notice>
        );
      return (
        <ConnectionDetail
          botId={botId}
          name={name}
          connection={connection}
          entry={entry}
          own={own}
          canChange={owner}
          attempt={page.attempts[connection]}
          others={others}
          onConnect={(signIn) => page.connect(connection, signIn)}
          onReopen={() => page.reopen(connection)}
          onCancel={() => page.cancel(connection)}
          onToggle={(enabled) => page.toggle(connection, enabled)}
          onRemove={() => page.remove(connection)}
        />
      );
    }

    return (
      <ConnectionsList
        botId={botId}
        name={name}
        catalog={page.catalog}
        own={data.connections}
        canChange={owner}
        health={page.health}
        attempts={page.attempts}
        onToggle={page.toggle}
        onConnect={(entry) => openAndConnect(pageOf(entry.name), entry.signIn === "browser")}
      />
    );
  };

  return (
    <BotSubpage
      botId={botId}
      title={byAddress && owner ? t("connections.address.title") : t("connections.title")}
      intro={connection || byAddress ? undefined : t("connections.intro", { name })}
      home={connection || byAddress ? home : undefined}
    >
      {isSecureOrigin(returnOrigin) ? null : (
        <Notice tone="warning" icon={TriangleAlert}>
          {t("connections.insecure")}
        </Notice>
      )}
      {body()}
    </BotSubpage>
  );
}
