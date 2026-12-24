import { useConnectWays, useServiceConnected } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Icon } from "@novogent/ui-native/components/icon";
import { ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { ListSkeleton, LoadError } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import {
  ChevronDown,
  ChevronUp,
  Cpu,
  KeyRound,
  type LucideIcon,
  Server,
  UserRound,
} from "lucide-react-native";
import { type ReactNode, useRef, useState } from "react";
import { Pressable, View } from "react-native";

import { go, type Path } from "@/lib/go";

import { KeyPanel } from "./key-panel";
import { homeSearch, useModelHome } from "./model-home";
import { ServerPanel } from "./server-panel";
import { SignInPanel } from "./sign-in-panel";

type Way = "account" | "key" | "server";

/** The page of the models that run on a computer of the installation. */
export const localModelsPath = (home: string): Path => {
  const search = new URLSearchParams(homeSearch(home)).toString();
  return search ? `/settings/local-models?${search}` : "/settings/local-models";
};

/** "Add a service": the ways to give Bots another model, one open at a time. */
export function AddService({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const scope = useModelHome();
  const { home } = scope;
  const [opened, setOpened] = useState<Way | null>("account");
  const toLocal = useRef(false);
  const ways = useConnectWays(home, open);
  const connected = useServiceConnected(scope, () => onOpenChange(false));
  const card = (way: Way) => ({
    id: `way-${way}`,
    title: t(`accounts.ways.${way}`),
    body: t(`accounts.ways.${way}Body`),
    open: opened === way,
    onToggle: () => setOpened(opened === way ? null : way),
  });

  return (
    <Sheet
      open={open}
      onClose={() => onOpenChange(false)}
      onGone={() => {
        if (toLocal.current) go(localModelsPath(home));
        toLocal.current = false;
      }}
      title={t("accounts.add")}
    >
      <View className="gap-2 px-4 pb-2">
        <Text size="subhead" tone="ink-2" className="px-1 pb-1">
          {t("accounts.addBody")}
        </Text>
        {ways.isPending ? (
          <ListSkeleton rows={3} />
        ) : ways.isError ? (
          <LoadError message={t("accounts.ways.loadError")} onRetry={() => void ways.refetch()} />
        ) : (
          <>
            <WayCard icon={UserRound} {...card("account")}>
              <SignInPanel
                ways={ways.data.signIns}
                terminal={ways.data.terminal}
                onConnected={(name) => connected(name)}
              />
            </WayCard>
            <WayCard icon={KeyRound} {...card("key")}>
              <KeyPanel
                ways={ways.data.keys}
                notHere={ways.data.notHere}
                onConnected={(name, verified) => connected(name, !verified)}
              />
            </WayCard>
            <WayCard icon={Server} {...card("server")}>
              <ServerPanel onConnected={(name: string) => connected(name)} />
            </WayCard>
            <ListGroup>
              <Row
                testID="way-local"
                leading={<Tile icon={Cpu} />}
                title={t("accounts.ways.local")}
                subtitle={t("accounts.ways.localBody")}
                opens
                onPress={() => {
                  toLocal.current = true;
                  onOpenChange(false);
                }}
              />
            </ListGroup>
          </>
        )}
      </View>
    </Sheet>
  );
}

/** One way to connect, folded to its title until opened. */
export function WayCard({
  id,
  icon,
  title,
  body,
  open,
  onToggle,
  children,
}: {
  id: string;
  icon: LucideIcon;
  title: string;
  body: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <View
      className={`overflow-hidden rounded-3xl border ${open ? "border-line-strong bg-elevated" : "border-line bg-elevated"}`}
    >
      <Pressable
        testID={id}
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${body}`}
        accessibilityState={{ expanded: open }}
        onPress={onToggle}
        className="min-h-16 flex-row items-center gap-3 px-4 py-3 active:bg-fill-2"
      >
        <Tile icon={icon} />
        <View className="flex-1">
          <Text strong>{title}</Text>
          <Text size="footnote" tone="ink-2">
            {body}
          </Text>
        </View>
        <Icon icon={open ? ChevronUp : ChevronDown} size={18} tone="ink-3" />
      </Pressable>
      {open ? <View className="px-4 pt-1 pb-4">{children}</View> : null}
    </View>
  );
}
