import { type SignedInDevice, useDeviceLabel, useDeviceList } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { LogOut, Monitor, Smartphone } from "lucide-react";

import { useRosterWords } from "@/components/roster/words";
import { ButtonRow, ListGroup, Row, Tile } from "@/components/settings/list";

import { authCalls } from "./queries";

/** The signed-in devices, this one first, each but this one closable. */
export function DevicesSection({
  devices,
  current,
}: {
  devices: SignedInDevice[];
  current: string | null;
}) {
  const { t } = useTranslation();
  const words = useRosterWords();
  const labelOf = useDeviceLabel();
  const { sorted, signOut, signOutOthers, failure } = useDeviceList(authCalls, devices, current);
  const now = Date.now();

  return (
    <div className="space-y-2">
      <ListGroup title={t("security.devices.title")} footer={t("security.devices.footer")}>
        {sorted.map((device) => {
          const { label, phone } = labelOf(device.userAgent);
          const here = device.token === current;
          return (
            <Row
              key={device.token}
              icon={<Tile>{phone ? <Smartphone /> : <Monitor />}</Tile>}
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
