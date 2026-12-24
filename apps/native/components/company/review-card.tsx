import type { DecisionView, ReviewItem, ReviewVerdict } from "@novogent/api/schemas/company";
import { decisionState } from "@novogent/core";
import { type ReviewDraft, useReview } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { Icon } from "@novogent/ui-native/components/icon";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Text } from "@novogent/ui-native/components/text";
import { Check, type LucideIcon, Pencil, SkipForward, X } from "lucide-react-native";
import { View } from "react-native";

import { BotFace } from "@/components/bot-face";
import { AskDone, useAsker } from "@/components/for-you/ask-card";
import { go } from "@/lib/go";

import {
  AnswerPill,
  DecisionChat,
  decisionPath,
  DecisionSum,
  Plate,
  PlatePill,
  RowChevron,
  useDecisionWords,
} from "./decisions";

const VERDICTS = [
  {
    verdict: "approve",
    label: "company.decisions.review.approve",
    said: "company.decisions.review.approved",
    icon: Check,
  },
  {
    verdict: "change",
    label: "company.decisions.review.change",
    said: "company.decisions.review.toChange",
    icon: Pencil,
  },
  {
    verdict: "skip",
    label: "company.decisions.review.skip",
    said: "company.decisions.review.skipped",
    icon: SkipForward,
  },
] as const satisfies readonly {
  verdict: ReviewVerdict;
  label: string;
  said: string;
  icon: LucideIcon;
}[];

/**
 * Options a Bot asked a person to review, where it asked, in its chat, For you, the Hub or the
 * decision's page. Waiting, it leads with the ink plate naming the Bot and the decision, lists the
 * options, and answers in one press: approve them all, or skip them all; the pencil opens a verdict
 * and a note on each before they are sent together. Answered, it says who reviewed it and what was
 * said of each option.
 */
export function ReviewCard({
  decisionId,
  title,
  initial,
}: {
  decisionId: string;
  title: string | null;
  initial?: DecisionView;
}) {
  const { t } = useTranslation();
  const words = useDecisionWords();
  const review = useReview({ decisionId, initial, botName: words.botName });
  const { view, items, waiting, editing, ready, busy } = review;
  const asker = useAsker(view?.bot ?? null, view?.createdAt ?? null);
  const heading = view ? words.title(view) : (title ?? t("company.decisions.review.title"));
  const open = () => go(decisionPath(decisionId));

  if (view && !waiting) {
    const count = (verdict: ReviewVerdict) =>
      String(items.filter((item) => item.verdict === verdict).length);
    return (
      <View testID={`review-${decisionState(view)}`}>
        <AskDone
          botId={asker.id}
          hue={asker.hue}
          title={[words.state(view), words.amount(view)].filter(Boolean).join(" · ")}
          line={[
            view.bot && initial ? words.botName(view.bot) : null,
            t("company.decisions.review.madeLine", {
              approved: count("approve"),
              changed: count("change"),
              skipped: count("skip"),
            }),
          ]
            .filter(Boolean)
            .join(" · ")}
          action={
            <Pressable
              testID={`open-decision-${decisionId}`}
              accessibilityRole="link"
              accessibilityLabel={t("company.decisions.open")}
              onPress={open}
              className="size-11 items-center justify-center rounded-full"
            >
              <RowChevron />
            </Pressable>
          }
        >
          {items.length > 0 ? (
            <View className="px-4 pb-3">
              {items.map((item, index) => (
                <View
                  key={item.id}
                  className={`gap-1 py-2.5 ${index > 0 ? "border-t border-line" : ""}`}
                >
                  <Text size="subhead" strong>
                    {index + 1}. {item.label}
                  </Text>
                  <Said item={item} />
                </View>
              ))}
            </View>
          ) : null}
        </AskDone>
      </View>
    );
  }

  return (
    <View
      testID={`review-${view ? decisionState(view) : "loading"}`}
      accessibilityLabel={heading}
      className="rounded-3xl border-[1.5px] border-dashed border-ink bg-elevated p-1"
    >
      <Plate>
        <View className="flex-row flex-wrap items-center gap-2">
          {view?.bot ? (
            <BotFace botId={asker.id} hue={asker.hue} size={28} state="waiting" />
          ) : null}
          <View accessible className="min-w-24 flex-1">
            {view?.bot ? (
              <Text size="subhead" strong>
                {words.botName(view.bot)}
              </Text>
            ) : null}
            <Text size="footnote" tone="ink-2">
              {view ? asker.meta : t("common.loading")}
            </Text>
          </View>
          <PlatePill waiting>{t("company.decisions.review.tag")}</PlatePill>
        </View>
        {view ? <DecisionSum view={view} /> : null}
        <Pressable
          testID={`open-decision-${decisionId}`}
          accessibilityRole="link"
          accessibilityLabel={heading}
          accessibilityHint={t("company.decisions.open")}
          onPress={open}
          className="mt-2 min-h-11 flex-row items-center gap-2"
        >
          <Text size="title" className="flex-1">
            {heading}
          </Text>
          <RowChevron />
        </Pressable>
        {view?.detail ? (
          <Text size="subhead" tone="ink-2" numberOfLines={4} selectable>
            {view.detail}
          </Text>
        ) : null}
        {view?.bot && initial ? (
          <View className="-ms-3 mt-1 -mb-1 items-start">
            <DecisionChat bot={view.bot} topic={view.topic} />
          </View>
        ) : null}
      </Plate>
      {items.length > 0 ? (
        <View className="px-3 py-0.5">
          {items.map((item, index) => (
            <View
              key={item.id}
              testID={`review-item-${index}`}
              className={`gap-2 py-2.5 ${index > 0 ? "border-t border-line" : ""}`}
            >
              <View
                accessible
                accessibilityLabel={[`${index + 1}. ${item.label}`, item.detail]
                  .filter(Boolean)
                  .join(". ")}
                className="flex-row items-center gap-3"
              >
                <View className="min-h-10 min-w-10 items-center justify-center rounded-full border border-line">
                  <Text size="subhead">{index + 1}</Text>
                </View>
                <View className="flex-1">
                  <Text>{item.label}</Text>
                  {item.detail ? (
                    <Text size="subhead" tone="ink-2">
                      {item.detail}
                    </Text>
                  ) : null}
                </View>
              </View>
              {editing ? (
                <Verdict
                  item={item}
                  value={review.draftOf(item.id)}
                  disabled={busy}
                  onChange={(next) => review.change(item.id, next)}
                />
              ) : null}
            </View>
          ))}
        </View>
      ) : null}
      {view ? (
        <View className="flex-row items-center gap-2 px-1 pt-0.5 pb-1">
          <View className="flex-1">
            {editing ? (
              <AnswerPill
                testID="review-send"
                main
                busy={busy}
                disabled={!ready}
                hint={ready ? undefined : t("company.decisions.review.sendHint")}
                onPress={review.sendDrafts}
              >
                {t("company.decisions.review.send")}
              </AnswerPill>
            ) : (
              <AnswerPill
                testID="review-all"
                main
                busy={busy}
                onPress={() => review.every("approve")}
              >
                {items.length === 1
                  ? t("company.decisions.review.approve")
                  : items.length === 2
                    ? t("company.decisions.review.approveBoth")
                    : t("company.decisions.review.approveAll")}
              </AnswerPill>
            )}
          </View>
          <IconButton
            testID="review-edit"
            icon={Pencil}
            label={t("company.decisions.review.change")}
            variant={editing ? "primary" : "filled"}
            accessibilityState={{ expanded: editing, disabled: busy }}
            disabled={busy}
            onPress={review.toggleEditing}
          />
          <IconButton
            testID="review-reject"
            icon={X}
            label={t("company.decisions.review.reject")}
            variant="filled"
            disabled={busy}
            onPress={() => review.every("skip")}
          />
        </View>
      ) : null}
      {editing && !ready ? (
        <Text size="footnote" tone="ink-2" className="px-4 pt-1 pb-2">
          {t("company.decisions.review.sendHint")}
        </Text>
      ) : null}
    </View>
  );
}

function Verdict({
  item,
  value,
  disabled,
  onChange,
}: {
  item: ReviewItem;
  value: ReviewDraft;
  disabled: boolean;
  onChange: (next: Partial<ReviewDraft>) => void;
}) {
  const { t } = useTranslation();
  return (
    <View className="gap-2">
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={t("company.decisions.review.verdicts", { item: item.label })}
        className="flex-row flex-wrap gap-1.5"
      >
        {VERDICTS.map(({ verdict, label, icon }) => {
          const on = value.verdict === verdict;
          return (
            <Pressable
              key={verdict}
              testID={`verdict-${verdict}`}
              accessibilityRole="radio"
              accessibilityState={{ checked: on, disabled }}
              accessibilityLabel={t(label)}
              disabled={disabled}
              onPress={() => onChange({ verdict })}
              className={`min-h-11 flex-row items-center gap-1.5 rounded-full px-3.5 ${
                on ? "bg-accent" : "bg-fill-2"
              }`}
            >
              <Icon icon={icon} size={14} tone={on ? "accent-ink" : "ink"} />
              <Text size="subhead" tone={on ? "accent-ink" : "ink"}>
                {t(label)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {value.verdict ? (
        <Field
          testID="review-note"
          label={t("company.decisions.review.note", { item: item.label })}
          placeholder={
            value.verdict === "change"
              ? t("company.decisions.review.changePlaceholder")
              : t("company.decisions.review.notePlaceholder")
          }
          value={value.note}
          onChangeText={(note) => onChange({ note })}
          editable={!disabled}
          multiline={value.verdict === "change"}
          maxLength={1000}
        />
      ) : null}
    </View>
  );
}

function Said({ item }: { item: ReviewItem }) {
  const { t } = useTranslation();
  const shown = VERDICTS.find((each) => each.verdict === item.verdict);
  if (!shown) return null;
  const tone = item.verdict === "approve" ? "ink" : "ink-2";
  return (
    <>
      <View testID={`said-${item.verdict}`} accessible className="flex-row items-center gap-1.5">
        <Icon icon={shown.icon} size={14} tone={tone} />
        <Text size="footnote" strong tone={tone}>
          {t(shown.said)}
        </Text>
      </View>
      {item.note ? (
        <Text size="footnote" selectable>
          {item.note}
        </Text>
      ) : null}
    </>
  );
}
