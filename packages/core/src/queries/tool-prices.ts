import { latinDigits } from "@novogent/api/schemas/fold-text";
import {
  TOOL_PRICE_MAX,
  type ToolPrices,
  type ToolPriceValues,
} from "@novogent/api/schemas/tool-prices";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { useApi } from "./api.ts";
import { useNumbers } from "./settings-numbers.ts";

type Unit = ToolPriceValues["unit"];

/** A typed price: null for an empty field, NaN for what is no price. A comma may stand for the dot. */
function typedPrice(text: string): number | null {
  const typed = latinDigits(text).trim().replace(",", ".");
  if (typed === "") return null;
  const value = /^\d*\.?\d+$/.test(typed) ? Number(typed) : Number.NaN;
  return value > 0 && value <= TOOL_PRICE_MAX ? value : Number.NaN;
}

/** What a connection's tools cost, and this month's sum, in words. */
export function useToolPrices(botId: string, connection: string) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const numbers = useNumbers();
  const prices = useQuery({
    ...orpc.connections.prices.queryOptions({ input: { botId, connection } }),
    meta: { ownErrorState: true },
  });
  const values = prices.data?.values ?? null;
  const price = (amount: number) =>
    values?.unit === "credit"
      ? t("connections.prices.credits", { count: amount })
      : numbers.cost(amount);
  return {
    data: prices.data,
    rows: Object.entries(values?.prices ?? {}).map(([tool, amount]) => ({
      tool,
      price: price(amount),
    })),
    spent: prices.data ? numbers.cost(prices.data.spent) : null,
  };
}

/** The form of a connection's prices, one field a tool; nothing is written before every one reads. */
export function useToolPriceForm(
  { botId, connection, prices }: { botId: string; connection: string; prices: ToolPrices },
  onDone: () => void,
) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const before = prices.values;
  const [unit, setUnit] = useState<Unit>(before?.unit ?? "usd");
  const [credit, setCredit] = useState(String(before?.creditUsd ?? ""));
  const [limit, setLimit] = useState(String(before?.chatLimit ?? ""));
  const [typed, setTyped] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      Object.entries(before?.prices ?? {}).map(([tool, amount]) => [tool, String(amount)]),
    ),
  );
  const amounts = Object.entries(typed).map(([tool, text]) => [tool, typedPrice(text)] as const);
  const priced = amounts.flatMap(([tool, amount]) =>
    amount === null || Number.isNaN(amount) ? [] : [[tool, amount] as const],
  );
  const creditUsd = unit === "credit" ? typedPrice(credit) : null;
  const chatLimit = typedPrice(limit);
  const wrong = (value: number | null) => value !== null && Number.isNaN(value);
  const needsCredit = unit === "credit" && priced.length > 0 && creditUsd === null;
  const valid =
    !needsCredit && !wrong(creditUsd) && !wrong(chatLimit) && !amounts.some(([, a]) => wrong(a));

  const write = async (values: ToolPriceValues | null) => {
    const next = await client.connections.setPrices({ botId, connection, values });
    queryClient.setQueryData(
      orpc.connections.prices.queryKey({ input: { botId, connection } }),
      next,
    );
    void queryClient.invalidateQueries({ queryKey: orpc.company.audit.key() });
  };
  const failed = () => tell({ tone: "error", text: t("connections.prices.failed") });
  const save = useMutation({
    mutationFn: write,
    onSuccess: () => {
      tell({
        text: t("connections.prices.saved"),
        action: {
          label: t("connections.prices.undo"),
          onPress: () => void write(before).catch(failed),
        },
      });
      onDone();
    },
    onError: failed,
  });
  return {
    unit,
    setUnit,
    credit,
    setCredit,
    creditError: needsCredit
      ? t("connections.prices.needsCredit")
      : wrong(creditUsd)
        ? t("connections.prices.invalid")
        : null,
    limit,
    setLimit,
    limitError: wrong(chatLimit) ? t("connections.prices.invalid") : null,
    priceOf: (tool: string) => typed[tool] ?? "",
    setPrice: (tool: string, text: string) => setTyped((now) => ({ ...now, [tool]: text })),
    errorOf: (tool: string) =>
      wrong(typedPrice(typed[tool] ?? "")) ? t("connections.prices.invalid") : null,
    ready: valid && !save.isPending,
    saving: save.isPending,
    save: () => {
      if (!valid) return;
      const values = { unit, creditUsd, prices: Object.fromEntries(priced), chatLimit };
      save.mutate(priced.length > 0 ? values : null);
    },
  };
}
