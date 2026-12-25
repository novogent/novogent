import { useColleagues, useSentRequests } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { HandHelping } from "lucide-react";

import { LinkRow, ListGroup, Tile } from "@/components/settings/list";

/** The way to asking colleagues; not there while nobody else has an account. */
export function AskLink() {
  const { t } = useTranslation();
  const people = useColleagues().data?.people.length ?? 0;
  const open = (useSentRequests().data?.requests ?? []).filter(
    ({ withdrawn, due }) => !withdrawn && due > Date.now(),
  ).length;
  if (people === 0) return null;
  return (
    <ListGroup>
      <LinkRow
        id="for-you-ask-colleagues"
        to="/colleagues"
        icon={
          <Tile>
            <HandHelping />
          </Tile>
        }
        title={t("colleagues.title")}
        detail={open > 0 ? open : undefined}
      />
    </ListGroup>
  );
}
