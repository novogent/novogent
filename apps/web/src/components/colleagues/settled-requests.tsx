import type { ReceivedRequest } from "@novogent/api/schemas/colleagues";
import { useAnswerRequest } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { useState } from "react";

import { ListGroup, Row } from "@/components/settings/list";

import { AnswerSheet } from "./asked-of-me";

/** What the person answered their colleagues, each to change or take back. */
export function SettledRequests({ requests }: { requests: readonly ReceivedRequest[] }) {
  const { t } = useTranslation();
  const [changing, setChanging] = useState<ReceivedRequest | null>(null);
  if (requests.length === 0) return null;
  return (
    <div id="settled-requests">
      <ListGroup title={t("colleagues.mine.settled")}>
        {requests.map((request) => (
          <Settled key={request.id} request={request} onChange={() => setChanging(request)} />
        ))}
      </ListGroup>
      {changing ? <AnswerSheet request={changing} open close={() => setChanging(null)} /> : null}
    </div>
  );
}

function Settled({ request, onChange }: { request: ReceivedRequest; onChange: () => void }) {
  const { t } = useTranslation();
  const { takeBack, busy } = useAnswerRequest(request);
  const { id, title, from, state } = request;
  return (
    <Row
      id={`settled-${id}`}
      title={title}
      subtitle={`${from.name} · ${t(`colleagues.state.${state}`)}`}
      wrap
      folds
      trailing={
        <span className="flex flex-wrap justify-end gap-2">
          <Button
            size="sm"
            variant="quiet"
            busy={busy}
            data-action="take-back"
            onClick={() => takeBack()}
          >
            {t("colleagues.answer.takeBack")}
          </Button>
          {state === "answered" ? (
            <Button size="sm" data-action="change-answer" onClick={onChange}>
              {t("colleagues.answer.change")}
            </Button>
          ) : null}
        </span>
      }
    />
  );
}
