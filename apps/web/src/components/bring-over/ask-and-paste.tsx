import { BRING_OVER_ASK } from "@novogent/core";
import type { useBringOver } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field, Textarea } from "@novogent/ui/components/field";
import { Check, Copy, Paperclip } from "lucide-react";
import { useRef } from "react";

import { useCopy } from "@/components/chat/use-copy";

/** The question for the other assistant, whole, with the button that copies it. */
export function AskCard() {
  const { t } = useTranslation();
  const { copied, copy } = useCopy();
  return (
    <section aria-labelledby="bring-over-ask" className="space-y-3 card p-4">
      <div className="space-y-1">
        <h2 id="bring-over-ask" className="text-body font-semibold">
          {t("bringOver.ask.title")}
        </h2>
        <p className="text-subhead text-pretty text-ink-2">{t("bringOver.ask.body")}</p>
      </div>
      <p
        lang="en"
        dir="ltr"
        // Scrolls on its own, so the keyboard has to reach it.
        tabIndex={0}
        role="region"
        aria-label={t("bringOver.ask.message")}
        className="max-h-44 overflow-y-auto rounded-xl bg-fill-1 px-3.5 py-3 text-footnote whitespace-pre-wrap text-ink-2 [overflow-wrap:anywhere]"
      >
        {BRING_OVER_ASK}
      </p>
      <Button
        variant="primary"
        icon={copied ? <Check aria-hidden /> : <Copy aria-hidden />}
        onClick={() => void copy(BRING_OVER_ASK)}
        data-action="copy-ask"
      >
        <span aria-live="polite">
          {copied ? t("bringOver.ask.copied") : t("bringOver.ask.copy")}
        </span>
      </Button>
    </section>
  );
}

/** Where the answer goes: pasted, or a text file's words put in the same box. */
export function PasteCard({ over }: { over: ReturnType<typeof useBringOver> }) {
  const { t } = useTranslation();
  const file = useRef<HTMLInputElement>(null);
  return (
    <form
      className="space-y-3 card p-4"
      onSubmit={(event) => {
        event.preventDefault();
        over.read();
      }}
    >
      <Field
        label={t("bringOver.paste.label")}
        hint={t("bringOver.paste.hint")}
        error={over.problem}
      >
        {({ id, describedBy, invalid }) => (
          <Textarea
            id={id}
            name="answer"
            dir="auto"
            aria-describedby={describedBy}
            aria-invalid={invalid}
            value={over.text}
            onChange={(event) => over.setText(event.target.value)}
            className="max-h-96"
          />
        )}
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" data-action="read-answer">
          {t("bringOver.paste.read")}
        </Button>
        <Button icon={<Paperclip aria-hidden />} onClick={() => file.current?.click()}>
          {t("bringOver.paste.file")}
        </Button>
        <input
          ref={file}
          type="file"
          accept=".txt,.md,.markdown,text/plain,text/markdown"
          hidden
          data-bring-over-file
          onChange={(event) => {
            const chosen = event.target.files?.[0];
            // Cleared, so choosing the same file again still reads it.
            event.target.value = "";
            if (chosen) void chosen.text().then(over.takeFile, () => over.takeFile(null));
          }}
        />
      </div>
    </form>
  );
}
