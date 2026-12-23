import { ANSWER_LENGTHS, ANSWER_TONES } from "@novogent/api/schemas/bots";
import { adviceSchema } from "@novogent/api/schemas/company";
import {
  OPEN_ANSWERS,
  type OfferAnswer,
  type OfferOutcome,
  type SettingChoice,
} from "@novogent/api/schemas/settings-offers";
import {
  EMPTY_OFFER_DRAFT,
  offerCardView,
  offerChoices,
  offeredSpend,
  type OfferDraft,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Segmented } from "@novogent/ui/components/segmented";
import { Select } from "@novogent/ui/components/select";
import { Switch } from "@novogent/ui/components/switch";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SlidersHorizontal } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { SpendInput } from "@/components/company/spend-input";
import { AskDone, useAsker } from "@/components/for-you/ask-card";
import { useNumbers } from "@/lib/use-numbers";
import { client, orpc } from "@/utils/orpc";

import { Buttons } from "./ask-card";
import { RequestEndLine, RequestFrame } from "./request-card";

/** The chat's line for a person's answer to the settings a Bot offered. */
export function OfferAnswerLine({
  answer,
  by,
  dimmed,
}: {
  answer: OfferAnswer;
  by: string | undefined;
  dimmed: boolean;
}) {
  const { t } = useTranslation();
  return (
    <RequestEndLine
      request="offers"
      call={answer.call}
      outcome={answer.outcome}
      icon={SlidersHorizontal}
      dimmed={dimmed}
    >
      {t(`chat.wake.settings.${answer.outcome}`, {
        name: by ?? t("chat.wake.settings.someone"),
        count: answer.choices.length,
      })}
    </RequestEndLine>
  );
}

/** How often and how long a card looks for an offer Hermes has not stored yet. */
const LOOK_EVERY_MS = 2000;
const LOOKS = 15;

const LENGTHS = [OPEN_ANSWERS, ...ANSWER_LENGTHS] as const;
const TONES = [OPEN_ANSWERS, ...ANSWER_TONES] as const;

/**
 * The settings a Bot offers, where it offered them in its chat: each with its own control and the
 * Bot's suggestion chosen, applied together with one press and the person's own sign-in.
 */
export function OfferCard({
  botId,
  topic,
  callId,
}: {
  botId: string;
  topic: string | null;
  callId: string;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const asker = useAsker(botId, null);
  const input = { botId, topic, callId };
  const offer = useQuery({
    ...orpc.offers.request.queryOptions({ input }),
    refetchInterval: (query) =>
      query.state.data?.state === "missing" && query.state.dataUpdateCount < LOOKS
        ? LOOK_EVERY_MS
        : false,
    meta: { ownErrorState: true },
  });
  const [draft, setDraft] = useState<OfferDraft>(EMPTY_OFFER_DRAFT);
  const [outcome, setOutcome] = useState<OfferOutcome | null>(null);
  const answer = useMutation({
    mutationFn: (sent: { revision: string; choices: SettingChoice[] | null }) =>
      client.offers.answer({ ...input, ...sent }),
    onSuccess: (result) => {
      setOutcome(result);
      void queryClient.invalidateQueries({ queryKey: orpc.offers.request.queryKey({ input }) });
      void queryClient.invalidateQueries({ queryKey: orpc.setup.key() });
      void queryClient.invalidateQueries({ queryKey: orpc.company.policy.key() });
      void queryClient.invalidateQueries({ queryKey: orpc.botAdmin.key() });
    },
    onError: () => {
      void offer.refetch();
      toast.error(t("asks.offer.failed"));
    },
  });
  const view = offerCardView(offer.data, outcome);
  if (view.kind === "hidden") return null;
  if (view.kind !== "form") {
    return (
      <div data-offer={view.kind} className="max-w-full">
        <AskDone
          botId={botId}
          hue={asker.hue}
          title={t(`asks.offer.${view.kind}`)}
          line={t(`asks.offer.${view.kind}Line`, { name: asker.name })}
          className="animate-rise"
        />
      </div>
    );
  }
  const label = t("asks.offer.title", { name: asker.name });
  const choices = offerChoices(view.suggested, draft);
  const choose = (choice: SettingChoice) =>
    setDraft((before) => ({
      ...before,
      choices: { ...before.choices, [choice.setting]: choice },
    }));
  return (
    <div data-offer="waiting" className="max-w-full">
      <RequestFrame botId={botId} asker={asker} label={label} what={null} reason={view.reason}>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (choices && !answer.isPending) answer.mutate({ revision: view.revision, choices });
          }}
        >
          <ul className="flex flex-col gap-4">
            {view.suggested.map((suggested) => (
              <OfferedSettingRow
                key={suggested.setting}
                choice={draft.choices[suggested.setting] ?? suggested}
                current={view.current.find(({ setting }) => setting === suggested.setting)}
                spend={
                  suggested.setting === "spendLimit" ? offeredSpend(suggested.value, draft) : ""
                }
                invalid={choices === null}
                onChange={choose}
                onSpend={(spend) => setDraft((before) => ({ ...before, spend }))}
              />
            ))}
          </ul>
          {view.failed ? (
            <p role="alert" className="mt-3 text-footnote text-pretty text-danger">
              {t("asks.offer.failed")}
            </p>
          ) : null}
          <Buttons>
            <Button
              variant="quiet"
              name="decline"
              disabled={answer.isPending}
              onClick={() => answer.mutate({ revision: view.revision, choices: null })}
            >
              {t("asks.notNow")}
            </Button>
            <Button
              variant="primary"
              type="submit"
              name="apply"
              busy={answer.isPending}
              disabled={!choices}
            >
              {t("asks.offer.apply")}
            </Button>
          </Buttons>
        </form>
      </RequestFrame>
    </div>
  );
}

/** One setting: its name, the control its own page has for it, and what stands now. */
function OfferedSettingRow({
  choice,
  current,
  spend,
  invalid,
  onChange,
  onSpend,
}: {
  choice: SettingChoice;
  current: SettingChoice | undefined;
  spend: string;
  invalid: boolean;
  onChange: (choice: SettingChoice) => void;
  onSpend: (spend: string) => void;
}) {
  const { t } = useTranslation();
  const { cost } = useNumbers();
  const id = useId();
  const words = ({ setting, value }: SettingChoice): string => {
    switch (setting) {
      case "answerLength":
        return t(`botEditor.lengths.${value}`);
      case "answerTone":
        return t(`botEditor.tones.${value}`);
      case "advice":
        return t(`company.policy.advice.${value}`);
      case "spendLimit":
        return cost(value);
      case "holdSends":
        return t(value ? "asks.offer.on" : "asks.offer.off");
    }
  };
  const row = (title: string, control: ReactNode, { inline = false, field = false } = {}) => (
    <li data-setting={choice.setting} data-value={String(choice.value)}>
      <div className={inline ? "flex items-center justify-between gap-3" : "space-y-2"}>
        <div className="min-w-0">
          {field ? (
            <label htmlFor={id} className="block text-subhead font-medium text-pretty">
              {title}
            </label>
          ) : (
            <p className="text-subhead font-medium text-pretty">{title}</p>
          )}
          {current && current.value !== choice.value ? (
            <p className="text-footnote text-ink-2">
              {t("asks.offer.now", { value: words(current) })}
            </p>
          ) : null}
        </div>
        {control}
      </div>
    </li>
  );
  switch (choice.setting) {
    case "answerLength":
      return row(
        t("botEditor.length"),
        <Segmented
          legend={t("botEditor.length")}
          value={choice.value}
          options={LENGTHS.map((value) => ({
            value,
            label: t(`botEditor.lengths.${value}`),
            name: t(`botEditor.lengths.${value}`),
          }))}
          onChange={(value) => onChange({ setting: "answerLength", value })}
        />,
      );
    case "answerTone":
      return row(
        t("botEditor.tone"),
        <Select
          id={id}
          value={choice.value}
          options={TONES.map((value) => ({ value, label: t(`botEditor.tones.${value}`) }))}
          onValueChange={(value) => onChange({ setting: "answerTone", value })}
          data-name="offer-tone"
        />,
        { field: true },
      );
    case "advice":
      return row(
        t("company.policy.advice.question"),
        <Segmented
          legend={t("company.policy.advice.question")}
          value={choice.value}
          options={adviceSchema.options.map((value) => ({
            value,
            label: t(`company.policy.advice.${value}`),
            name: t(`company.policy.advice.${value}Name`),
          }))}
          onChange={(value) => onChange({ setting: "advice", value })}
        />,
      );
    case "spendLimit":
      return row(
        t("asks.offer.spendLimit"),
        <>
          <SpendInput
            id={id}
            errorId={`${id}-error`}
            value={spend}
            invalid={invalid}
            onChange={onSpend}
            full
          />
          {invalid ? (
            <p id={`${id}-error`} role="alert" className="text-footnote text-danger">
              {t("company.policy.spend.invalid")}
            </p>
          ) : null}
        </>,
        { field: true },
      );
    case "holdSends":
      return row(
        t("company.policy.sends.title"),
        <Switch
          checked={choice.value}
          label={t("company.policy.sends.title")}
          onCheckedChange={(value) => onChange({ setting: "holdSends", value })}
        />,
        { inline: true },
      );
  }
}
