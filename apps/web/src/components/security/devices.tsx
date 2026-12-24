import { deviceKind } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { LogOut, Monitor, Smartphone } from "lucide-react";

import { useRosterWords } from "@/components/roster/words";
import { ButtonRow, ListGroup, Row, Tile } from "@/components/settings/list";
import { authClient } from "@/lib/auth-client";
import { errorKey } from "@novogent/core/queries";

import { AUTH_KEY, AuthRefusal, unwrap } from "./queries";

interface Device {
  token: string;
  userAgent?: string | null;
  updatedAt: Date | string;
}

const PHONES = new Set(["iOS", "iPadOS", "Android"]);

/** The signed-in devices, this one first, each but this one closable. */
export function DevicesSection({
  devices,
  current,
}: {
  devices: Device[];
  current: string | null;
}) {
  const { t } = useTranslation();
  const words = useRosterWords();
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: AUTH_KEY });

  const signOut = useMutation({
    mutationFn: (token: string) => unwrap(authClient.revokeSession({ token })),
    onSuccess: refresh,
  });
  const signOutOthers = useMutation({
    mutationFn: () => unwrap(authClient.revokeOtherSessions()),
    onSuccess: refresh,
  });

  const now = Date.now();
  const sorted = [...devices].sort(
    (a, b) =>
      Number(b.token === current) - Number(a.token === current) ||
      new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  );
  const error = signOut.error ?? signOutOthers.error;
  const failure = error ? errorKey(error instanceof AuthRefusal ? error.code : undefined) : null;

  return (
    <div className="space-y-2">
      <ListGroup title={t("security.devices.title")} footer={t("security.devices.footer")}>
        {sorted.map((device) => {
          const kind = deviceKind(device.userAgent);
          const app =
            kind.app === "desktop"
              ? t("security.devices.desktop")
              : kind.app === "phone"
                ? t("security.devices.phoneApp")
                : kind.browser;
          const label =
            [app, kind.system].filter(Boolean).join(" · ") || t("security.devices.unknown");
          const here = device.token === current;
          return (
            <Row
              key={device.token}
              icon={
                <Tile>{kind.system && PHONES.has(kind.system) ? <Smartphone /> : <Monitor />}</Tile>
              }
              title={label}
              subtitle={
                here
                  ? t("security.devices.thisDevice")
                  : t("security.devices.lastActive", {
                      time: words.time(new Date(device.updatedAt).getTime(), now),
                    })
              }
              trailing={
                here ? null : (
                  <Button
                    size="sm"
                    data-action="sign-out-device"
                    disabled={signOut.isPending}
                    onClick={() => signOut.mutate(device.token)}
                  >
                    {t("security.devices.signOut")}
                    <span className="sr-only"> {label}</span>
                  </Button>
                )
              }
            />
          );
        })}
        {sorted.length > 1 ? (
          <ButtonRow
            id="sign-out-others"
            onClick={() => signOutOthers.mutate()}
            disabled={signOutOthers.isPending}
            icon={
              <Tile>
                <LogOut />
              </Tile>
            }
            title={t("security.devices.signOutOthers")}
          />
        ) : null}
      </ListGroup>
      {failure ? (
        <p role="alert" className="px-4 text-footnote text-danger">
          {t(failure)}
        </p>
      ) : null}
    </div>
  );
}
