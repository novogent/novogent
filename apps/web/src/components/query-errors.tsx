import { useQueryFailures, type Notice } from "@novogent/core/queries";
import { toast } from "sonner";

/** Shows a notice of the shared code as a toast; one with the `id` of an open toast replaces it. */
export function tell({ text, tone, action, id }: Notice & { id?: string }): void {
  const options = {
    ...(id ? { id } : {}),
    ...(action ? { action: { label: action.label, onClick: action.onPress } } : {}),
  };
  if (tone) toast[tone](text, options);
  else toast(text, options);
}

/** Says in a toast that a query failed, unless its screen shows its own error state. */
export function QueryErrors(): null {
  useQueryFailures(tell);
  return null;
}
