import { usePairPhone } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Smartphone } from "lucide-react";

import { CodeFrame } from "@/components/messaging/qr-code";
import { ListGroup, Row, Tile } from "@/components/settings/list";

import { authCalls } from "./queries";

const SIZE = 232;

/** Signs the person's phone in: a code on this screen, which the phone scans. */
export function PairPhoneSection({ devices }: { devices: readonly { token: string }[] }) {
  const { t } = useTranslation();
  const { make, making, done, expired, link, problem } = usePairPhone(authCalls, devices);

  return (
    <div className="space-y-2">
      <ListGroup title={t("security.pairing.title")}>
        <Row
          icon={
            <Tile>
              <Smartphone />
            </Tile>
          }
          wrap
          title={done ? t("security.pairing.done") : t("security.pairing.body")}
          trailing={
            link ? null : (
              <Button size="sm" data-action="pair-phone" busy={making} onClick={make}>
                {t("security.pairing.show")}
              </Button>
            )
          }
        />
        {link ? (
          <div data-pairing className="space-y-3 px-4 pt-2 pb-4">
            <CodeFrame qr={link} size={SIZE} expired={expired} face={null} onNewCode={make} />
            <p className="mx-auto max-w-sm text-center text-footnote text-pretty text-ink-2">
              {t("security.pairing.scan")}
            </p>
          </div>
        ) : null}
      </ListGroup>
      <p role="status" className="sr-only">
        {done ? t("security.pairing.done") : ""}
      </p>
      {problem ? (
        <p role="alert" className="px-1 text-footnote text-pretty text-danger">
          {t(`security.pairing.${problem}`)}
        </p>
      ) : null}
    </div>
  );
}
