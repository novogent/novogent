import type {
  SecretAction,
  SecretAskedField,
  SecretOutcome,
  SecretRequest,
} from "@novogent/api/schemas/secret-requests";

/**
 * What the card of a Bot's request for a secret shows. `hidden`: the chat does not hold the
 * request (yet), so there is nothing to draw. A form names its action and the hosts the value goes
 * to as the server read them from the request; `reason` and the fields' labels are the Bot's own
 * words. `refused`: the action did not take the last answer, and the person can type it again.
 */
export type SecretCardView =
  | { kind: "hidden" }
  | {
      kind: "form";
      action: SecretAction;
      hosts: string[];
      reason: string;
      fields: SecretAskedField[];
      refused: boolean;
    }
  | { kind: "forbidden" }
  | { kind: "saved" }
  | { kind: "answered" };

/**
 * The card's state from the request as the server reads it and from how this person's own answer
 * went. Their answer wins over the request read before it: a saved card stays saved.
 */
export function secretCardView(
  request: SecretRequest | undefined,
  outcome: SecretOutcome | null,
): SecretCardView {
  if (outcome?.outcome === "done") return { kind: "saved" };
  if (outcome?.outcome === "answered" || request?.state === "answered") return { kind: "answered" };
  if (!request || request.state === "missing") return { kind: "hidden" };
  if (!request.allowed || outcome?.outcome === "forbidden") return { kind: "forbidden" };
  return {
    kind: "form",
    action: request.action,
    hosts: request.hosts,
    reason: request.reason,
    fields: request.fields,
    refused: request.refused || outcome?.outcome === "refused",
  };
}

/** Whether every field the card asks for holds something to send. */
export function secretValuesReady(
  fields: readonly SecretAskedField[],
  values: Readonly<Record<string, string>>,
): boolean {
  return fields.every((field) => (values[field.name] ?? "").trim().length > 0);
}
