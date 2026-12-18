import { botButtonName } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Spinner } from "@novogent/ui/components/spinner";
import { Check } from "lucide-react";
import { useEffect, useState } from "react";

/** How far making a Bot has come. */
export type CreatePhase = "idle" | "busy" | "born";

/**
 * The new Bot screen's one action. While Hermes sets the Bot up (it can take a while) it says so,
 * and after 5 s and 20 s it says it is still at it; once the Bot exists it turns into a check.
 */
export function CreateButton({
  form,
  name,
  phase,
  disabled,
}: {
  form: string;
  name: string;
  phase: CreatePhase;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  const short = botButtonName(name);
  return (
    <Button
      type="submit"
      form={form}
      variant="primary"
      size="lg"
      disabled={disabled && phase === "idle"}
      // Working or done, it stays at full strength and only stops taking presses.
      aria-disabled={phase !== "idle" || undefined}
      className="aria-disabled:opacity-100"
    >
      {phase === "born" ? (
        <>
          <Check className="animate-pop" strokeWidth={2.5} aria-hidden />
          <span className="sr-only" role="status">
            {t("botEditor.created")}
          </span>
        </>
      ) : phase === "busy" ? (
        <SettingUp name={short} />
      ) : short ? (
        t("botEditor.create", { name: short })
      ) : (
        t("botEditor.createBot")
      )}
    </Button>
  );
}

function SettingUp({ name }: { name: string | null }) {
  const { t } = useTranslation();
  const [step, setStep] = useState(0);
  useEffect(() => {
    const timers = [setTimeout(() => setStep(1), 5000), setTimeout(() => setStep(2), 20_000)];
    return () => timers.forEach(clearTimeout);
  }, []);
  const line =
    step === 0
      ? name
        ? t("botEditor.settingUp", { name })
        : t("botEditor.settingUpBot")
      : step === 1
        ? t("botEditor.takingAMoment")
        : name
          ? t("botEditor.stillSettingUp", { name })
          : t("botEditor.stillSettingUpBot");
  return (
    <span className="inline-flex min-w-0 items-center gap-2.5" role="status">
      <Spinner />
      <span key={step} className="animate-rise truncate">
        {line}
      </span>
    </span>
  );
}
