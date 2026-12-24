import { type HomeChoiceState, useHomeChoiceOf } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Select } from "@novogent/ui-native/components/select";
import { ListSkeleton, LoadError, Notice } from "@novogent/ui-native/components/states";
import { TriangleAlert } from "lucide-react-native";
import { View } from "react-native";

import { useBotMachines } from "@/components/roster/machines";
import { useShell } from "@/components/shell/shell-context";

export { homeOf } from "@novogent/core/queries";

/** Checks profile names and connection status against the same live roster. */
export const useHomeChoice = (home: string): HomeChoiceState =>
  useHomeChoiceOf(home, useShell().roster, useBotMachines());

/** The computer a Bot goes to, and what to do while that one does not answer. */
export function HomeChoice({
  id,
  choice,
  onChange,
  disabled = false,
  label,
}: {
  id: string;
  choice: HomeChoiceState;
  onChange: (home: string) => void;
  disabled?: boolean;
  label?: string;
}) {
  const { t } = useTranslation();
  if (!choice.visible) return null;
  const { home, options, selected, status, retry } = choice;
  const missing = t("roster.machine.missing", { id: home.slice(-6) });
  return (
    <View className="gap-3">
      {options.size > 1 ? (
        <Select
          testID={id}
          label={label ?? t("roster.machine.label")}
          value={selected?.value ?? null}
          placeholder={missing}
          options={[...options.values()]}
          disabled={disabled || status !== "ready"}
          onChange={onChange}
        />
      ) : null}
      {status === "loading" ? (
        <ListSkeleton rows={2} />
      ) : status !== "ready" ? (
        <LoadError
          message={t(
            status === "offline" ? "roster.state.offlineTitle" : "roster.state.unreachableTitle",
          )}
          onRetry={retry}
        />
      ) : !selected ? (
        <Notice
          tone="warning"
          icon={TriangleAlert}
          action={
            options.size === 1 ? (
              <Button
                size="sm"
                disabled={disabled || options.get("primary")?.disabled}
                onPress={() => onChange("primary")}
              >
                {t("roster.machine.primary")}
              </Button>
            ) : undefined
          }
        >
          {missing}
        </Notice>
      ) : selected.detail ? (
        <LoadError message={selected.detail} onRetry={retry} />
      ) : null}
    </View>
  );
}
