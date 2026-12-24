import { MOST_GROWTH } from "@novogent/ui-native/large-text";
import { cutQuote, type DraftQuote, MAX_QUOTES, nthOf, QUOTE_NOTE_CHARS } from "@novogent/core";
import { useApi } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { Text } from "@novogent/ui-native/components/text";
import { MessageCircleQuestion, TextQuote, Trash2, X } from "lucide-react-native";
import { type ReactNode, useCallback, useState } from "react";
import { Platform, Pressable, TextInput, View } from "react-native";

/** Where quoted words stand: the reply's paragraph and which of the same words in it. */
export type QuoteSource = NonNullable<DraftQuote["from"]>;
/** A microphone that adds what it hears to the words being written. */
type Mic = (onText: (text: string) => void) => ReactNode;

/** Asks about words of a reply beside the running work. */
export interface Asking {
  send: (quote: DraftQuote, question: string) => void;
  mic?: Mic;
}

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`.slice(0, 32);

const withHeard = (words: string, heard: string) =>
  words.trim() ? `${words.trimEnd()} ${heard}` : heard;

/**
 * The passages of replies a person quotes in their next message: each stands as a numbered chip in
 * the message box and takes a comment of its own, which is kept as it is typed.
 */
export function useQuotes({
  quotes,
  onQuotes,
  focus,
  clean = (text) => text,
  mic,
}: {
  quotes: DraftQuote[];
  onQuotes: (change: (quotes: DraftQuote[]) => DraftQuote[]) => void;
  /** Puts the cursor back into the message box. */
  focus: () => void;
  /** What a quote leaves out of the words (a group's mentions). */
  clean?: (text: string) => string;
  mic?: Mic;
}): {
  add: (text: string, from?: QuoteSource) => void;
  strip: ReactNode;
  surface: ReactNode;
} {
  const { t } = useTranslation();
  const { tell } = useApi();
  const [open, setOpen] = useState<string | null>(null);
  const count = quotes.length;

  const add = useCallback(
    (text: string, from?: QuoteSource) => {
      if (count >= MAX_QUOTES) {
        tell({ tone: "error", text: t("chat.quotes.tooMany", { count: MAX_QUOTES }) });
        return;
      }
      const words = cutQuote(clean(text));
      if (!words) return;
      onQuotes((all) => [...all, { id: newId(), text: words, note: "", from: from ?? null }]);
      focus();
    },
    [count, onQuotes, clean, focus, tell, t],
  );
  const remove = (id: string) => {
    onQuotes((all) => all.filter((quote) => quote.id !== id));
    setOpen((now) => (now === id ? null : now));
  };
  const note = (id: string, words: string) =>
    onQuotes((all) =>
      all.map((quote) =>
        quote.id === id ? { ...quote, note: words.slice(0, QUOTE_NOTE_CHARS) } : quote,
      ),
    );
  const opened = quotes.find((quote) => quote.id === open);

  const strip = count ? (
    <View accessibilityLabel={t("chat.quotes.label")} className="flex-row flex-wrap gap-2">
      {quotes.map((quote, index) => (
        <View key={quote.id} className="max-w-full flex-row items-center rounded-xl bg-fill-1">
          <Pressable
            testID={`quote-${index + 1}`}
            accessibilityRole="button"
            accessibilityLabel={t("chat.quotes.open", { number: index + 1, words: quote.text })}
            accessibilityValue={quote.note.trim() ? { text: quote.note } : undefined}
            onPress={() => setOpen(quote.id)}
            className="min-h-11 shrink flex-row items-center gap-2 py-1.5 ps-2.5 active:opacity-70"
          >
            <QuoteNumber number={index + 1} />
            <View className="max-w-56 shrink">
              <Text size="footnote" tone="ink-2" numberOfLines={1}>
                {quote.text}
              </Text>
              {quote.note.trim() ? (
                <Text size="footnote" strong numberOfLines={1}>
                  {quote.note}
                </Text>
              ) : null}
            </View>
          </Pressable>
          <IconButton
            icon={X}
            label={t("chat.quotes.remove", { number: index + 1 })}
            onPress={() => remove(quote.id)}
          />
        </View>
      ))}
    </View>
  ) : null;

  const surface = (
    <Sheet
      open={opened !== undefined}
      onClose={() => setOpen(null)}
      title={t("chat.quotes.comment")}
      action={
        opened ? (
          <IconButton
            icon={Trash2}
            label={t("chat.quotes.drop")}
            onPress={() => remove(opened.id)}
          />
        ) : undefined
      }
      footer={
        <Button testID="quote-done" variant="primary" size="lg" onPress={() => setOpen(null)}>
          {t("chat.quotes.done")}
        </Button>
      }
    >
      {opened ? (
        <WordsForm
          words={opened.text}
          value={opened.note}
          onValue={(words) => note(opened.id, words)}
          label={t("chat.quotes.comment")}
          placeholder={t("chat.quotes.placeholder")}
          maxLength={QUOTE_NOTE_CHARS}
          mic={mic?.((heard) => note(opened.id, withHeard(opened.note, heard)))}
        />
      ) : null}
    </Sheet>
  );
  return { add, strip, surface };
}

function QuoteNumber({ number }: { number: number }) {
  return (
    <View className="size-5 items-center justify-center rounded-full bg-accent">
      <Text size="caption" tone="accent-ink" strong maxFontSizeMultiplier={1.2}>
        {String(number)}
      </Text>
    </View>
  );
}

/** Words about quoted words: the quote, the field and a microphone. */
function WordsForm({
  words,
  value,
  onValue,
  label,
  placeholder,
  maxLength,
  mic,
}: {
  words: string;
  value: string;
  onValue: (value: string) => void;
  label: string;
  placeholder: string;
  maxLength?: number;
  mic: ReactNode;
}) {
  return (
    <View className="gap-3 px-5">
      <View className="border-s-2 border-line-strong ps-3">
        <Text size="subhead" tone="ink-2" numberOfLines={4}>
          {words}
        </Text>
      </View>
      <Field
        testID="quote-words"
        label={label}
        value={value}
        onChangeText={onValue}
        placeholder={placeholder}
        maxLength={maxLength}
        multiline
        autoFocus
      />
      {mic ? <View className="self-end">{mic}</View> : null}
    </View>
  );
}

/**
 * A reply's words to pick from, opened by a held press on it: the picked ones are quoted in the
 * next message, asked about beside the running work, or copied with the phone's own menu.
 */
export function SelectWords({
  id,
  text,
  open,
  onClose,
  onQuote,
  asking,
}: {
  /** The reply's paragraph, by which a quote finds its words again. */
  id: string;
  text: string;
  open: boolean;
  onClose: () => void;
  onQuote: (text: string, from: QuoteSource) => void;
  asking?: Asking;
}) {
  const { t } = useTranslation();
  const [range, setRange] = useState({ start: 0, end: 0 });
  const [asked, setAsked] = useState<{ quote: DraftQuote; question: string } | null>(null);
  const picked = text.slice(range.start, range.end).trim();
  const from = (): QuoteSource => ({
    id,
    nth: nthOf(text, cutQuote(picked), text.slice(0, range.start)),
  });
  const close = () => {
    onClose();
    setRange({ start: 0, end: 0 });
    setAsked(null);
  };
  return (
    <Sheet
      open={open}
      onClose={close}
      title={asked ? t("chat.quotes.ask") : t("phone.chat.select")}
      footer={
        asked ? (
          <Button
            testID="ask-aside"
            variant="primary"
            size="lg"
            disabled={!asked.question.trim()}
            onPress={() => {
              asking?.send(asked.quote, asked.question.trim());
              close();
            }}
          >
            {t("chat.quotes.send")}
          </Button>
        ) : (
          <View className="gap-2">
            <Button
              testID="quote-selected"
              variant="primary"
              size="lg"
              icon={TextQuote}
              disabled={!picked}
              onPress={() => {
                const place = from();
                close();
                onQuote(picked, place);
              }}
            >
              {t("chat.actions.quote")}
            </Button>
            {asking ? (
              <Button
                testID="ask-selected"
                size="lg"
                icon={MessageCircleQuestion}
                disabled={!picked}
                onPress={() =>
                  setAsked({
                    quote: { id: "aside", text: cutQuote(picked), note: "", from: from() },
                    question: "",
                  })
                }
              >
                {t("chat.quotes.ask")}
              </Button>
            ) : null}
          </View>
        )
      }
    >
      {asked ? (
        <WordsForm
          words={asked.quote.text}
          value={asked.question}
          onValue={(question) => setAsked({ ...asked, question })}
          label={t("chat.quotes.ask")}
          placeholder={t("chat.quotes.askPlaceholder")}
          mic={asking?.mic?.((heard) =>
            setAsked((now) => now && { ...now, question: withHeard(now.question, heard) }),
          )}
        />
      ) : (
        <View className="gap-2 px-5">
          <Text size="footnote" tone="ink-2">
            {t("phone.chat.selectHint")}
          </Text>
          <TextInput
            maxFontSizeMultiplier={MOST_GROWTH}
            testID="reply-words"
            accessibilityLabel={t("phone.chat.select")}
            multiline
            scrollEnabled={false}
            // Android picks no words in a field that is off, so its keyboard and changes are.
            editable={Platform.OS === "android"}
            showSoftInputOnFocus={false}
            value={text}
            onSelectionChange={(event) => setRange(event.nativeEvent.selection)}
            className="rounded-xl bg-fill-1 px-3.5 py-3 font-regular text-body text-ink"
          />
        </View>
      )}
    </Sheet>
  );
}
