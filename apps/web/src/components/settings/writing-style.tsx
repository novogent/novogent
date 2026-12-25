import { STYLE_MAX } from "@novogent/api/schemas/writing-style";
import type { useWritingPage } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field, Textarea } from "@novogent/ui/components/field";
import { useState } from "react";

/** The person's own words on how they write, which no Bot changes. */
export function OwnWords({ page }: { page: ReturnType<typeof useWritingPage> }) {
  const { t } = useTranslation();
  const [text, setText] = useState(page.lines);
  return (
    <form
      className="card space-y-4 p-4"
      aria-label={t("readyJobs.style.own")}
      onSubmit={(event) => {
        event.preventDefault();
        page.save.mutate(text);
      }}
    >
      <Field label={t("readyJobs.style.label")} hint={t("readyJobs.style.hint")}>
        {({ id, describedBy }) => (
          <Textarea
            id={id}
            aria-describedby={describedBy}
            name="writing-style"
            rows={5}
            maxLength={STYLE_MAX}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        )}
      </Field>
      <div className="flex justify-end">
        <Button
          type="submit"
          variant="primary"
          busy={page.save.isPending}
          disabled={text.trim() === page.lines.trim()}
        >
          {t("readyJobs.style.save")}
        </Button>
      </div>
    </form>
  );
}
