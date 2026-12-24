import type { Preset, Routine } from "@novogent/api/schemas/routines";
import { FIELD_WORDS, type GalleryKey, IDEAS, type RoutineDraft, WHEN_KINDS } from "@novogent/core";
import { type NewRoutineView, useNewRoutine } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Field as TextField } from "@novogent/ui-native/components/field";
import { Icon } from "@novogent/ui-native/components/icon";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { ListSkeleton, Notice } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { ChevronLeft, ChevronRight, TriangleAlert } from "lucide-react-native";
import { I18nManager, View } from "react-native";

import { CheckField, Choices, Field, FooterNote } from "./controls";
import { Glyph } from "./parts";
import { WhenFields } from "./when-fields";

/**
 * Sets up a routine for one Bot: first a ready-made one from the gallery (or "something else"),
 * then a short form, which also asks how results arrive and when the person hears about a run.
 */
export function NewRoutineSheet({
  botId,
  botName,
  open,
  onOpenChange,
  onCreated,
}: {
  botId: string;
  botName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (routine: Routine) => void;
}) {
  const { t } = useTranslation();
  const form = useNewRoutine({
    botId,
    botName,
    open,
    onCreated: (routine) => {
      onOpenChange(false);
      onCreated?.(routine);
    },
  });
  const { view, preset, loading, problem } = form;

  return (
    <Sheet
      open={open}
      onClose={() => onOpenChange(false)}
      title={form.title}
      footer={
        view.page === "pick" ? undefined : (
          <View>
            <FooterNote failure={form.failure} note={form.footnote} />
            <Button
              testID="add-routine"
              variant="primary"
              size="lg"
              onPress={form.submit}
              disabled={Boolean(problem) || loading}
              busy={form.pending}
            >
              {form.pending ? t("routines.form.adding") : t("routines.form.add")}
            </Button>
          </View>
        )
      }
    >
      <View className="px-5">
        {view.page === "pick" ? (
          <Gallery
            botName={botName}
            keys={form.keys}
            failed={form.galleryFailed}
            onPick={form.pick}
          />
        ) : (
          <PageForm
            key={view.page === "preset" ? view.key : "own"}
            view={view}
            preset={preset}
            loading={loading}
            draft={form.draft}
            onDraft={form.setDraft}
            botName={botName}
            channels={form.channels}
            review={form.review}
            checks={form.owner}
            past={problem === "past"}
            onBack={() => form.pick({ page: "pick" })}
            onSubmit={form.submit}
          />
        )}
      </View>
    </Sheet>
  );
}

function Gallery({
  botName,
  keys,
  failed,
  onPick,
}: {
  botName: string;
  keys: GalleryKey[];
  failed: boolean;
  onPick: (view: NewRoutineView) => void;
}) {
  const { t } = useTranslation();
  return (
    <View className="gap-2">
      <Text size="subhead" tone="ink-2" className="pb-2">
        {t("routines.gallery.intro", { name: botName })}
      </Text>
      {failed ? (
        <Notice tone="warning" icon={TriangleAlert}>
          {t("routines.gallery.failed")}
        </Notice>
      ) : null}
      {keys.map((key) => (
        <Choice
          key={key}
          id={key}
          title={t(`routines.gallery.${key}.title`)}
          description={t(`routines.gallery.${key}.description`)}
          onPress={() => onPick({ page: "preset", key })}
        />
      ))}
      <Choice
        id="own"
        title={t("routines.gallery.own.title")}
        description={t("routines.gallery.own.description", { name: botName })}
        onPress={() => onPick({ page: "own" })}
      />
    </View>
  );
}

function Choice({
  id,
  title,
  description,
  onPress,
}: {
  id: GalleryKey | "own";
  title: string;
  description: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      testID={`preset-${id}`}
      accessibilityLabel={`${title}, ${description}`}
      onPress={onPress}
      className={`min-h-16 flex-row items-center gap-3 rounded-xl p-4 ${
        id === "own" ? "border border-line-strong" : "bg-fill-1"
      }`}
    >
      <Glyph preset={id} size={36} />
      <View className="flex-1">
        <Text size="subhead" strong>
          {title}
        </Text>
        <Text size="footnote" tone="ink-2">
          {description}
        </Text>
      </View>
      <Icon icon={I18nManager.isRTL ? ChevronLeft : ChevronRight} size={16} tone="ink-3" />
    </Pressable>
  );
}

function PageForm({
  view,
  preset,
  loading,
  draft,
  onDraft,
  botName,
  channels,
  review,
  checks,
  past,
  onBack,
  onSubmit,
}: {
  view: Exclude<NewRoutineView, { page: "pick" }>;
  preset: Preset | undefined;
  loading: boolean;
  draft: RoutineDraft;
  onDraft: (draft: RoutineDraft) => void;
  botName: string;
  channels: { id: string; name: string }[];
  review: boolean;
  /** Only an owner sets a check, which runs on the server itself. */
  checks: boolean;
  past: boolean;
  onBack: () => void;
  onSubmit: () => void;
}) {
  const { t } = useTranslation();
  return (
    <View className="gap-6">
      <View className="gap-2 rounded-xl bg-fill-1 p-4">
        <View className="flex-row items-center gap-3">
          <Glyph preset={view.page === "preset" ? view.key : "own"} />
          <Text size="footnote" tone="ink-2" className="flex-1">
            {view.page === "own"
              ? t("routines.gallery.own.description", { name: botName })
              : t(`routines.gallery.${view.key}.description`)}
          </Text>
        </View>
        <View className="items-start">
          <Button testID="change-preset" size="sm" onPress={onBack}>
            {t("routines.gallery.change")}
          </Button>
        </View>
      </View>

      {loading ? (
        <ListSkeleton rows={2} />
      ) : (
        <>
          {view.page === "own" ? (
            <View className="gap-2">
              <TextField
                testID="routine-what"
                label={t("routines.form.what", { name: botName })}
                value={draft.instruction}
                onChangeText={(instruction) => onDraft({ ...draft, instruction })}
                placeholder={t("routines.form.whatHint")}
                maxLength={8000}
                multiline
              />
              {draft.instruction.trim() ? null : (
                <View
                  accessibilityLabel={t("routines.ideas.label")}
                  className="flex-row flex-wrap gap-2"
                >
                  {IDEAS.map((idea) => (
                    <Pressable
                      key={idea}
                      onPress={() => onDraft({ ...draft, instruction: t(idea) })}
                      className="min-h-control-md justify-center rounded-full bg-fill-2 px-4 py-1.5"
                    >
                      <Text size="footnote" tone="ink-2">
                        {t(idea)}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>
          ) : (
            preset?.fields.map((field) => (
              <PresetInput
                key={field.name}
                preset={view.key}
                field={field}
                value={draft.values[field.name] ?? ""}
                onChange={(value) =>
                  onDraft({ ...draft, values: { ...draft.values, [field.name]: value } })
                }
                onEnter={onSubmit}
              />
            ))
          )}
          <WhenFields
            draft={draft}
            onChange={onDraft}
            kinds={view.page === "own" ? WHEN_KINDS : ["time"]}
            singleDay={preset?.days === "one"}
            botName={botName}
            channels={channels}
            review={review}
            past={past}
            notify
          />
          {checks ? (
            <CheckField
              value={draft.check}
              onChange={(check) => onDraft({ ...draft, check })}
              botName={botName}
            />
          ) : null}
        </>
      )}
    </View>
  );
}

/** One of a ready-made routine's own fields, in Novogent's words when it has them. */
function PresetInput({
  preset,
  field,
  value,
  onChange,
  onEnter,
}: {
  preset: GalleryKey;
  field: Preset["fields"][number];
  value: string;
  onChange: (value: string) => void;
  onEnter: () => void;
}) {
  const { t } = useTranslation();
  const words = FIELD_WORDS[preset][field.name];
  const label = words ? t(words.label) : field.label.replace(/[?…:]+$/, "");
  if (field.kind === "choice") {
    const options = words?.options;
    return (
      <Field label={label}>
        <Choices
          label={label}
          value={value || field.options[0] || ""}
          onChange={onChange}
          options={field.options.map((option) => {
            const optionKey = options?.[option];
            return { value: option, label: optionKey ? t(optionKey) : option };
          })}
        />
      </Field>
    );
  }
  return (
    <TextField
      testID={`preset-field-${field.name}`}
      label={label}
      value={value}
      onChangeText={onChange}
      maxLength={500}
      autoComplete="off"
      returnKeyType="done"
      onSubmitEditing={onEnter}
      placeholder={words?.placeholder ? t(words.placeholder) : field.help || field.default}
    />
  );
}
