import { rememberRequest } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui/components/button";
import { Input } from "@novogent/ui/components/field";
import { ArrowUp, Check, CircleAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { useSentFrom } from "@/lib/sent-from";
import { client } from "@/utils/orpc";

/**
 * "Tell {name} something to remember": the words go to the Bot Chat as a request, and the Bot
 * saves them with its own memory tool. `onSent` lets the list watch for the new entry.
 */
export function RememberField({
  botId,
  name,
  onSent,
}: {
  botId: string;
  name: string;
  onSent: () => void;
}) {
  const { t } = useTranslation();
  const sentFrom = useSentFrom();
  const [text, setText] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const ready = text.trim().length > 0 && state !== "sending";

  useEffect(() => () => clearTimeout(timer.current), []);

  const submit = async () => {
    if (!ready) return;
    setState("sending");
    try {
      const from = await sentFrom({ botId, topic: null });
      await client.bots.send({ botId, text: rememberRequest(text), ...from });
      setText("");
      setState("sent");
      onSent();
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setState("idle"), 4000);
    } catch {
      setState("failed");
    }
  };

  const placeholder = t("memory.remember.placeholder", { name });
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="relative">
        <label className="sr-only" htmlFor="remember">
          {placeholder}
        </label>
        <Input
          id="remember"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            if (state === "sent" || state === "failed") setState("idle");
          }}
          maxLength={2000}
          enterKeyHint="send"
          autoComplete="off"
          placeholder={state === "sent" ? "" : placeholder}
          aria-describedby="remember-status"
          className="pe-13"
        />
        <IconButton
          type="submit"
          variant="primary"
          size="sm"
          disabled={!ready}
          label={t("memory.remember.send")}
          className="absolute end-2 top-2 disabled:opacity-0"
        >
          <ArrowUp strokeWidth={2.25} aria-hidden />
        </IconButton>
      </div>
      <p id="remember-status" role="status" className="mt-2 min-h-5 px-4 text-footnote">
        {state === "sent" ? (
          <span className="inline-flex animate-fade items-center gap-1.5 text-ink-2">
            <Check className="size-3.5 text-success" strokeWidth={2.5} aria-hidden />
            {t("memory.remember.sent", { name })}
          </span>
        ) : state === "failed" ? (
          <span className="inline-flex items-center gap-1.5 text-ink">
            <CircleAlert className="size-3.5 text-danger" aria-hidden />
            {t("memory.remember.failed")}
          </span>
        ) : null}
      </p>
    </form>
  );
}
