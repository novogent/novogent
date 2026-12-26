import type { SentRequest } from "@novogent/api/schemas/colleagues";
import { useAskedOfMe, useColleagues, useSentRequests } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton, MainAction } from "@novogent/ui/components/button";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { HandHelping, Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { AskSheet } from "@/components/colleagues/ask-sheet";
import { AskedOfMe } from "@/components/colleagues/asked-of-me";
import { SentRequests } from "@/components/colleagues/sent-requests";
import { SettledRequests } from "@/components/colleagues/settled-requests";
import { IconDisc } from "@/components/icon-disc";
import { Page } from "@/components/page";
import { useWide } from "@/components/shell/browser";
import { EmptyState, Loaded, LoadError } from "@/components/states";

export const Route = createFileRoute("/_auth/colleagues")({
  validateSearch: (search: Record<string, unknown>): { open?: string } => ({
    open:
      typeof search.open === "string" && /^[\w-]{1,64}$/.test(search.open)
        ? search.open
        : undefined,
  }),
  component: ColleaguesScreen,
});

/**
 * Ask colleagues: what they ask of the person, the person's own requests with everybody's answer in
 * one place, and what the person answered. `open` names the own request that stands open.
 */
function ColleaguesScreen() {
  const { t } = useTranslation();
  const { open } = Route.useSearch();
  const navigate = useNavigate();
  const wide = useWide();
  const people = useColleagues();
  const sent = useSentRequests();
  const mine = useAskedOfMe();
  const [asking, setAsking] = useState(false);
  const alone = people.data?.people.length === 0;
  const requests = sent.data?.requests ?? [];
  const ask = () => setAsking(true);
  const asked = ({ id, answers }: SentRequest) => {
    setAsking(false);
    toast(t("colleagues.ask.sent", { count: answers.length }));
    void navigate({ to: "/colleagues", search: { open: id }, replace: true });
  };
  const add = !alone && requests.length > 0;
  return (
    <Page
      title={t("colleagues.title")}
      intro={t("colleagues.intro")}
      back={{ to: "/waiting" }}
      actions={
        add && !wide ? (
          <IconButton
            variant="primary"
            label={t("colleagues.ask.action")}
            data-action="ask-colleagues"
            onClick={ask}
          >
            <Plus aria-hidden strokeWidth={2} />
          </IconButton>
        ) : undefined
      }
      aside={
        add && wide ? (
          <MainAction data-action="ask-colleagues" icon={<Plus aria-hidden />} onClick={ask}>
            {t("colleagues.ask.action")}
          </MainAction>
        ) : undefined
      }
    >
      <AskedOfMe requests={mine.open} />
      {mine.failed && !sent.isError ? (
        <LoadError message={t("colleagues.mine.loadFailed")} onRetry={mine.reread} />
      ) : null}
      <Loaded query={sent} failed={t("colleagues.loadFailed")}>
        {() =>
          requests.length > 0 ? (
            <SentRequests key={open} requests={requests} open={open} />
          ) : (
            <EmptyState
              id="colleagues-empty"
              art={<IconDisc icon={HandHelping} />}
              title={t("colleagues.empty")}
              action={
                alone ? undefined : (
                  <Button
                    variant="primary"
                    data-action="ask-colleagues"
                    icon={<Plus aria-hidden strokeWidth={2} />}
                    onClick={ask}
                  >
                    {t("colleagues.ask.action")}
                  </Button>
                )
              }
            >
              {t(alone ? "colleagues.nobody" : "colleagues.emptyDetail")}
            </EmptyState>
          )
        }
      </Loaded>
      <SettledRequests requests={mine.settled} />
      <AskSheet open={asking} onOpenChange={setAsking} onAsked={asked} />
    </Page>
  );
}
