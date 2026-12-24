import { pairingLink } from "@novogent/core/pairing-link";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { useMutation } from "@tanstack/react-query";
import { Smartphone } from "lucide-react";
import { useEffect, useState } from "react";

import { CodeFrame } from "@/components/messaging/qr-code";
import { ListGroup, Row, Tile } from "@/components/settings/list";

import { makePairingCode, useDevices } from "./queries";

const SIZE = 232;
/** How often the page looks whether the phone arrived. */
const LOOK_MS = 3_000;

/** Signs the person's phone in: a code on this screen, which the phone scans. */
export function PairPhoneSection({ devices }: { devices: readonly { token: string }[] }) {
  const { t } = useTranslation();
  const [known, setKnown] = useState<ReadonlySet<string>>(new Set());
  const [expired, setExpired] = useState(false);
  const make = useMutation({
    mutationFn: makePairingCode,
    onMutate: () => {
      setKnown(new Set(devices.map((device) => device.token)));
      setExpired(false);
    },
  });
  const { code = null, addresses = [], expiresAt = null } = make.data ?? {};
  const done = code !== null && devices.some((device) => !known.has(device.token));
  const waiting = code !== null && !done && !expired;
  useDevices(waiting ? LOOK_MS : undefined);

  useEffect(() => {
    if (!waiting || !expiresAt) return;
    const timer = setTimeout(() => setExpired(true), expiresAt.getTime() - Date.now());
    return () => clearTimeout(timer);
  }, [waiting, expiresAt]);

  return (
    <div className="space-y-2">
      <ListGroup title={t("security.pairing.title")}>
        <Row
          icon={
            <Tile>
              <Smartphone />
            </Tile>
          }
          title={done ? t("security.pairing.done") : t("security.pairing.body")}
          trailing={
            code !== null && !done ? null : (
              <Button
                size="sm"
                data-action="pair-phone"
                busy={make.isPending}
                onClick={() => make.mutate()}
              >
                {t("security.pairing.show")}
              </Button>
            )
          }
        />
        {code !== null && !done ? (
          <div data-pairing className="space-y-3 px-4 pt-2 pb-4">
            <CodeFrame
              qr={pairingLink({ addresses, code })}
              size={SIZE}
              expired={expired}
              face={null}
              onNewCode={() => make.mutate()}
            />
            <p className="mx-auto max-w-sm text-center text-footnote text-pretty text-ink-2">
              {t("security.pairing.scan")}
            </p>
          </div>
        ) : null}
      </ListGroup>
      <p role="status" className="sr-only">
        {done ? t("security.pairing.done") : ""}
      </p>
      {make.isError || (make.data && code === null) ? (
        <p role="alert" className="px-4 text-footnote text-pretty text-danger">
          {t(make.isError ? "security.pairing.failed" : "security.pairing.unreachable")}
        </p>
      ) : null}
    </div>
  );
}
