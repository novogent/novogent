import { dateFormat, dayKey } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Switch } from "@novogent/ui/components/switch";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDownToLine, Power } from "lucide-react";
import { useState } from "react";

import { ListGroup, Row, Tile } from "@/components/settings/list";
import { updateOffer, UpdateSheet } from "@/components/update/sheet";
import {
  checkForUpdates,
  openAtLogin,
  useDesktopUpdate,
  type OpenAtLogin,
  type UpdateStatus,
} from "@/lib/desktop";

const KEY = ["desktop", "open-at-login"] as const;

/**
 * Settings of this computer, which only the desktop app has: the app's version with its update,
 * and whether Novogent opens when the person signs in to the computer, where the app can do that.
 * Nothing in a browser.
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
  const [pending, setPending] = useState<boolean | null>(null);
  const [failed, setFailed] = useState(false);
  // Null where the app cannot open itself at login, as a development run on a Mac.
  const login = current.data ?? null;
  if (!update && login === null) return null;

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
    </ListGroup>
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
