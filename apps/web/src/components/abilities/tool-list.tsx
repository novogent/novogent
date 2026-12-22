import { useBotModelSearch } from "@/components/settings/model-home";
import type { ToolFamily } from "@novogent/api/schemas/abilities";
import {
  countOn,
  fallbackToolDescription,
  fallbackToolTitle,
  groupToolFamilies,
  toolFamilyKey,
  type ToolFamilyKey,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { Switch } from "@novogent/ui/components/switch";
import { cn } from "@novogent/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { TriangleAlert } from "lucide-react";
import { lazy, Suspense, useState } from "react";
import { toast } from "sonner";

import { failureOf, LoadProblem } from "@/components/memory/load-state";
import { ListGroup } from "@/components/settings/list";
import { ListSkeleton } from "@/components/states";
import { client, orpc } from "@/utils/orpc";

import { useSwitching } from "./use-switching";

const ToolSetupSheet = lazy(() =>
  import("./tool-setup-sheet").then((module) => ({ default: module.ToolSetupSheet })),
);

type Family = ToolFamily & { key: ToolFamilyKey | null };

/** The Bot's tool families by group, each on or off, with their technical names in the details. */
export function ToolList({ botId, name }: { botId: string; name: string }) {
  const { t, i18n } = useTranslation();
  // The family whose setup sheet is open, kept while it closes so its exit still plays.
  const [setupFor, setSetupFor] = useState<{ family: string; tool: string } | null>(null);
  const [setupOpen, setSetupOpen] = useState(false);
  const settings = useBotModelSearch(botId);
  const input = { botId };
  const tools = useQuery({
    ...orpc.abilities.tools.queryOptions({ input }),
    meta: { ownErrorState: true },
  });
  const titleOf = (family: Pick<ToolFamily, "label" | "name">) => {
    const key = toolFamilyKey(family.name);
    return key ? t(`abilities.families.${key}.name`) : fallbackToolTitle(family);
  };
  const switching = useSwitching<ToolFamily>({
    queryKey: orpc.abilities.tools.queryKey({ input }),
    send: async (family) => {
      const { name: tool, on } = family;
      const result = await client.abilities.setTool({ botId, name: tool, on });
      if (result.settingUp) toast(t("abilities.tools.settingUp", { name, tool: titleOf(family) }));
    },
    failed: (family) => t("abilities.tools.changeFailed", { tool: titleOf(family) }),
    retry: t("common.retry"),
  });

  return (
    <section aria-labelledby="tools-title" className="space-y-3">
      <div className="flex items-baseline justify-between gap-3 px-1">
        <h2 id="tools-title" className="text-title">
          {t("abilities.tools.title")}
        </h2>
        {tools.data && tools.data.length > 0 ? (
          <span className="shrink-0 text-footnote text-ink-2 tabular-nums">
            {t("abilities.on", { count: countOn(tools.data) })}
          </span>
        ) : null}
      </div>

      {tools.isPending ? (
        <ListSkeleton rows={5} />
      ) : tools.isError ? (
        <LoadProblem
          botId={botId}
          failure={failureOf(tools.error)}
          message={t("abilities.tools.loadFailed")}
          onRetry={() => void tools.refetch()}
        />
      ) : tools.data.length === 0 ? (
        <p className="card px-4 py-5 text-subhead text-ink-2">{t("abilities.tools.empty")}</p>
      ) : (
        <>
          <div className="space-y-6">
            {groupToolFamilies(tools.data).map(({ group, families }) => (
              <ListGroup key={group} title={t(`abilities.tools.groups.${group}`)}>
                {families.map((family) => (
                  <ToolRow
                    key={family.name}
                    family={family}
                    settings={settings}
                    title={titleOf(family)}
                    busy={switching.pending.has(family.name)}
                    onToggle={(on) => void switching.change(family, { ...family, on })}
                    onSetUp={() => {
                      setSetupFor({ family: family.name, tool: titleOf(family) });
                      setSetupOpen(true);
                    }}
                  />
                ))}
              </ListGroup>
            ))}
          </div>
          <details className="mt-6 px-2 text-footnote text-ink-2">
            <summary className="inline-flex min-h-11 cursor-pointer items-center rounded-lg px-2 font-medium text-ink-2 select-none hover:text-ink">
              {t("knowledge.details")}
            </summary>
            <ul className="mt-1 space-y-1 px-2 pb-2 [overflow-wrap:anywhere]">
              <li>{t("knowledge.freshStart", { name })}</li>
              {tools.data.map((family) => (
                <li key={family.name}>
                  {t("abilities.tools.detail", {
                    tool: titleOf(family),
                    toolset: family.name,
                    tools: new Intl.ListFormat(i18n.language, { type: "unit" }).format(
                      family.tools,
                    ),
                  })}
                </li>
              ))}
            </ul>
          </details>
        </>
      )}
      {setupFor ? (
        <Suspense fallback={null}>
          <ToolSetupSheet
            botId={botId}
            name={name}
            family={setupFor.family}
            tool={setupFor.tool}
            open={setupOpen}
            onOpenChange={setSetupOpen}
          />
        </Suspense>
      ) : null}
    </section>
  );
}

function ToolRow({
  settings,
  family,
  title,
  busy,
  onToggle,
  onSetUp,
}: {
  settings: ReturnType<typeof useBotModelSearch>;
  family: Family;
  title: string;
  busy: boolean;
  onToggle: (on: boolean) => void;
  onSetUp: () => void;
}) {
  const { t } = useTranslation();
  const description = family.key
    ? t(`abilities.families.${family.key}.description`)
    : fallbackToolDescription(family);
  // Only an owner decides what a Bot can reach, whichever way the switch goes.
  const locked = !family.canTurnOn;
  const noteId = `tool-${family.name}-note`;
  const note = locked
    ? t("abilities.tools.ownerOnly")
    : !family.ready
      ? t("abilities.tools.needsSetup")
      : null;
  return (
    <li
      data-tool={family.name}
      className="flex min-h-15 items-center gap-2 py-2.5 ps-4 pe-2 not-first:separator-t"
    >
      <div className="min-w-0 flex-1">
        <p className="truncate text-body font-medium">{title}</p>
        {description ? (
          <p className="line-clamp-2 text-footnote text-ink-2">{description}</p>
        ) : null}
        {note ? (
          <p id={noteId} className="mt-0.5 flex gap-1.5 text-footnote text-pretty text-ink-2">
            {locked ? null : (
              <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-warning" aria-hidden />
            )}
            {note}
          </p>
        ) : null}
        {locked ||
        family.ready ||
        (family.setUpElsewhere && !settings) ? null : family.setUpElsewhere ? (
          <Link
            to="/settings/models"
            search={settings ?? undefined}
            data-action="set-up-tool"
            className={cn(buttonVariants({ variant: "secondary", size: "sm" }), "mt-2")}
          >
            {t("abilities.tools.setUpInModels")}
          </Link>
        ) : (
          <Button
            variant="secondary"
            size="sm"
            data-action="set-up-tool"
            aria-describedby={noteId}
            onClick={onSetUp}
            className="mt-2"
          >
            {t("abilities.tools.setUp")}
          </Button>
        )}
      </div>
      <Switch
        checked={family.on}
        label={title}
        disabled={locked}
        busy={busy}
        describedBy={note ? noteId : undefined}
        onCheckedChange={onToggle}
      />
    </li>
  );
}
