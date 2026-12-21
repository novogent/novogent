import { useShell } from "@/components/shell/shell-context";

/** Only the company roster identifies the main Bot. Each Hermes home has a default profile. */
export function useMainBot(): { id: string; name: string } | null {
  const main = useShell().roster.rows.filter((row) => row.bot.isDefault);
  return main.length === 1 ? (main[0]?.bot ?? null) : null;
}
