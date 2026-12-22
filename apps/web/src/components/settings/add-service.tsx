import { useTranslation } from "@novogent/i18n";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronDown, ChevronRight, Cpu, KeyRound, Server, UserRound } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { ListSkeleton, LoadError } from "@/components/states";
import { orpc } from "@/utils/orpc";

import { KeyPanel } from "./key-panel";
import { Tile } from "./list";
import { homeSearch, useModelHome } from "./model-home";
import { ServerPanel } from "./server-panel";
import { SignInPanel } from "./sign-in-panel";

type Way = "account" | "key" | "server";

/** "Add a service": the ways to give Bots another model, one open at a time. */
export function AddService({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { home, toast } = useModelHome();
  const [opened, setOpened] = useState<Way | null>("account");
  const ways = useQuery({
    ...orpc.accounts.ways.queryOptions({ input: { home } }),
    enabled: open,
    meta: { ownErrorState: true },
  });

  const connected = (name: string, unverified = false) => {
    void queryClient.invalidateQueries({ queryKey: orpc.accounts.key({ input: { home } }) });
    void queryClient.invalidateQueries({ queryKey: orpc.bots.key() });
    onOpenChange(false);
    toast.success(name ? t("accounts.connectedName", { name }) : t("accounts.connected"), {
      description: unverified ? t("accounts.key.unverified") : undefined,
    });
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("accounts.add")}
      description={t("accounts.addBody")}
    >
      {ways.isPending ? (
        <ListSkeleton label={t("common.loading")} rows={3} />
      ) : ways.isError ? (
        <LoadError
          message={t("accounts.ways.loadError")}
          retry={t("common.retry")}
          onRetry={() => void ways.refetch()}
        />
      ) : (
        <div className="space-y-2">
          <WayCard
            icon={<UserRound />}
            title={t("accounts.ways.account")}
            body={t("accounts.ways.accountBody")}
            id="way-account"
            open={opened === "account"}
            onToggle={() => setOpened(opened === "account" ? null : "account")}
          >
            <SignInPanel
              ways={ways.data.signIns}
              terminal={ways.data.terminal}
              onConnected={(name) => connected(name)}
            />
          </WayCard>
          <WayCard
            icon={<KeyRound />}
            title={t("accounts.ways.key")}
            body={t("accounts.ways.keyBody")}
            id="way-key"
            open={opened === "key"}
            onToggle={() => setOpened(opened === "key" ? null : "key")}
          >
            <KeyPanel
              ways={ways.data.keys}
              notHere={ways.data.notHere}
              onConnected={(name, verified) => connected(name, !verified)}
            />
          </WayCard>
          <WayCard
            icon={<Server />}
            title={t("accounts.ways.server")}
            body={t("accounts.ways.serverBody")}
            id="way-server"
            open={opened === "server"}
            onToggle={() => setOpened(opened === "server" ? null : "server")}
          >
            <ServerPanel onConnected={(name) => connected(name)} />
          </WayCard>
          <Link
            to="/settings/local-models"
            search={homeSearch(home)}
            onClick={() => onOpenChange(false)}
            className="pressable flex min-h-16 items-center gap-3 card px-4 py-3 hover:bg-elevated-hover"
          >
            <Tile>
              <Cpu />
            </Tile>
            <span className="min-w-0 flex-1">
              <span className="block text-body font-medium">{t("accounts.ways.local")}</span>
              <span className="block text-footnote text-ink-2">{t("accounts.ways.localBody")}</span>
            </span>
            <ChevronRight className="size-4.5 shrink-0 text-ink-3" aria-hidden />
          </Link>
        </div>
      )}
    </Sheet>
  );
}

/** One way to connect, folded to its title until opened; the open card is raised. */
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
  icon: ReactNode;
  title: string;
  body: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div
      className={`overflow-hidden rounded-xl transition-[background-color,box-shadow] duration-200 ${open ? "bg-elevated shadow-float" : "bg-fill-1"}`}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={onToggle}
        className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-start focus-visible:-outline-offset-2"
      >
        <Tile>{icon}</Tile>
        <span className="min-w-0 flex-1">
          <span className="block text-body font-medium">{title}</span>
          <span className="block text-footnote text-ink-2">{body}</span>
        </span>
        <ChevronDown
          className={`size-4.5 shrink-0 text-ink-3 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
          aria-hidden
        />
      </button>
      {open ? (
        <div id={id} className="animate-fade px-4 pt-1 pb-4">
          {children}
        </div>
      ) : null}
    </div>
  );
}
