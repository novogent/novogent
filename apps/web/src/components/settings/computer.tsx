import { dateFormat, dayKey } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Select } from "@novogent/ui/components/select";
import { Switch } from "@novogent/ui/components/switch";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDownToLine, Lock, Power, ScanEye } from "lucide-react";
import { useState } from "react";

import { Keys } from "@/components/palette/keys";
import { ListGroup, Row, Tile } from "@/components/settings/list";
import { updateOffer, UpdateSheet } from "@/components/update/sheet";
import {
  appLock,
  checkForUpdates,
  LOCK_AFTER,
  openAtLogin,
  screenKeys,
  showScreen,
  useDesktopUpdate,
  type LockAfter,
  type LockState,
  type OpenAtLogin,
  type UpdateStatus,
} from "@/lib/desktop";

const KEY = ["desktop", "open-at-login"] as const;
const LOCK_KEY = ["desktop", "lock"] as const;

/**
 * Settings of this computer, which only the desktop app has: the app's version with its update,
 * whether Novogent opens when the person signs in to the computer, the keys that show the screen, and
 * when it locks, each where the app can do that. Nothing in a browser.
 */
export function ComputerSettings() {
  return openAtLogin ? <ComputerGroup startup={openAtLogin} /> : null;
}

function ComputerGroup({ startup }: { startup: NonNullable<typeof openAtLogin> }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const update = useDesktopUpdate();
  const current = useQuery({
    queryKey: KEY,
    queryFn: () => startup.openAtLogin(),
    meta: { ownErrorState: true },
  });
  const locks = useQuery({
    queryKey: LOCK_KEY,
    queryFn: () => appLock?.read() ?? null,
    enabled: appLock !== null,
    meta: { ownErrorState: true },
  });
  const lock = locks.data ?? null;
  const [pending, setPending] = useState<boolean | null>(null);
  const [failed, setFailed] = useState(false);
  // Null where the app cannot open itself at login, as a development run on a Mac.
  const login = current.data ?? null;
  if (!update && login === null && !lock && !showScreen) return null;

  const change = async (next: boolean) => {
    if (pending !== null) return;
    setPending(next);
    setFailed(false);
    try {
      const state = await startup.setOpenAtLogin(next);
      queryClient.setQueryData<OpenAtLogin | null>(KEY, state);
      setFailed(state === null || (state !== "off") !== next);
    } catch {
      setFailed(true);
    } finally {
      setPending(null);
    }
  };

  const title = t("desktop.computer.openAtLogin");
  return (
    <ListGroup
      title={t("desktop.computer.title")}
      footer={
        failed ? (
          <span role="alert">{t("desktop.computer.failed")}</span>
        ) : login === "approval" ? (
          t("desktop.computer.approval")
        ) : lock ? (
          t("desktop.lock.hint")
        ) : undefined
      }
    >
      {update ? <UpdateRow status={update} /> : null}
      {login !== null ? (
        <Row
          id="desktop-open-at-login"
          icon={
            <Tile>
              <Power />
            </Tile>
          }
          title={title}
          wrap
          trailing={
            <Switch
              checked={pending ?? login !== "off"}
              onCheckedChange={(next) => void change(next)}
              label={title}
              busy={pending !== null}
            />
          }
        />
      ) : null}
      {showScreen ? (
        <Row
          id="desktop-screen"
          icon={
            <Tile>
              <ScanEye />
            </Tile>
          }
          title={t("desktop.screen.show")}
          subtitle={t(screenKeys ? "desktop.screen.keysHint" : "desktop.screen.keysTaken")}
          wrap
          trailing={
            screenKeys ? (
              <Keys combo={screenKeys.replace("CommandOrControl", "mod").toLowerCase()} />
            ) : null
          }
        />
      ) : null}
      {lock ? <LockRow state={lock} /> : null}
    </ListGroup>
  );
}

type LockChoice = "off" | `${LockAfter}`;

/** When the app locks. The Mac asks for the person's finger before a change holds. */
function LockRow({ state }: { state: LockState }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [asking, setAsking] = useState(false);
  const title = t("desktop.lock.setting");
  const change = async (choice: LockChoice) => {
    if (!appLock || asking) return;
    setAsking(true);
    try {
      const next = await appLock.set(LOCK_AFTER.find((after) => `${after}` === choice) ?? null);
      queryClient.setQueryData<LockState | null>(LOCK_KEY, next);
    } finally {
      setAsking(false);
    }
  };
  return (
    <Row
      id="desktop-lock"
      icon={
        <Tile>
          <Lock />
        </Tile>
      }
      title={title}
      wrap
      trailing={
        <Select<LockChoice>
          aria-label={title}
          name="desktop-lock"
          disabled={asking}
          value={state.after === null ? "off" : `${state.after}`}
          onValueChange={(choice) => void change(choice)}
          options={[
            { value: "off", label: t("desktop.lock.off") },
            ...LOCK_AFTER.map((after) => ({
              value: `${after}` as const,
              label: after ? t("desktop.lock.after", { count: after }) : t("desktop.lock.screen"),
            })),
          ]}
          className="w-52 shrink-0 rounded-full"
        />
      }
    />
  );
}

/**
 * The app's version and where its update stands, with "Check now", or "Update now" opening the
 * update sheet once an update waits. A copy that does not update itself says so and checks nothing.
 */
function UpdateRow({ status }: { status: UpdateStatus }) {
  const { t, i18n } = useTranslation();
  const [sheet, setSheet] = useState(false);
  const [asking, setAsking] = useState(false);
  const language = i18n.resolvedLanguage ?? i18n.language;
  const offer = updateOffer(status);

  const checked = (at: number): string => {
    const today = dayKey(at) === dayKey(Date.now());
    return dateFormat(language, {
      ...(today ? {} : { day: "numeric", month: "short" }),
      hour: "numeric",
      minute: "2-digit",
    }).format(at);
  };
  const line = (): string => {
    if (status.phase === "ready" && status.next)
      return t("desktop.updates.ready", { version: status.next });
    if (status.local) return t("desktop.updates.localReady", status.local);
    if (!status.supported) return t("desktop.updates.unsupported");
    switch (status.phase) {
      case "checking":
      case "ready":
        return t("desktop.updates.checking");
      case "downloading":
        if (!status.next) return t("desktop.updates.checking");
        return status.percent === null
          ? t("desktop.updates.downloading", { version: status.next })
          : t("desktop.updates.downloadingPercent", {
              version: status.next,
              percent: new Intl.NumberFormat(language, {
                style: "percent",
                maximumFractionDigits: 0,
              }).format(status.percent / 100),
            });
      case "failed":
        return t("desktop.updates.failed");
      case "idle":
        return status.checkedAt === null
          ? t("desktop.updates.notChecked")
          : t("desktop.updates.upToDate", { when: checked(status.checkedAt) });
    }
  };

  const check = async () => {
    if (!checkForUpdates || asking) return;
    setAsking(true);
    try {
      await checkForUpdates();
    } catch {
      // The status the app reports next says the check failed.
    } finally {
      setAsking(false);
    }
  };

  return (
    <>
      <Row
        id="desktop-updates"
        icon={
          <Tile>
            <ArrowDownToLine />
          </Tile>
        }
        title={t("desktop.updates.current", { version: status.version })}
        subtitle={
          <span aria-live="polite" data-update-phase={status.phase}>
            {line()}
          </span>
        }
        wrap
        trailing={
          offer ? (
            <Button
              variant="primary"
              size="sm"
              aria-haspopup="dialog"
              data-update-open=""
              onClick={() => setSheet(true)}
            >
              {t("desktop.updates.install")}
            </Button>
          ) : status.supported && checkForUpdates ? (
            <Button
              size="sm"
              data-update-check=""
              busy={asking}
              disabled={status.phase === "checking" || status.phase === "downloading"}
              onClick={() => void check()}
            >
              {t("desktop.updates.check")}
            </Button>
          ) : null
        }
      />
      {offer ? <UpdateSheet offer={offer} open={sheet} onOpenChange={setSheet} /> : null}
    </>
  );
}
