import type { HubScan, HubSkill } from "@novogent/api/schemas/abilities";
import { readableName } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Input } from "@novogent/ui/components/field";
import { Spinner } from "@novogent/ui/components/spinner";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Search, ShieldAlert, ShieldCheck, ShieldX } from "lucide-react";
import { useState } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { Notice } from "@/components/states";
import { orpc } from "@/utils/orpc";

import { useRefreshWhenDone, whileRunning } from "./install-progress";

const TRUST = new Set(["builtin", "trusted", "community"]);
const SEVERITY = new Set(["critical", "high", "medium", "low"]);

/** Finds know-how in Hermes's skills hub and installs it into this Bot after Hermes's scan. */
export function SkillHubSheet({
  botId,
  name,
  open,
  onOpenChange,
}: {
  botId: string;
  name: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      width="wide"
      title={t("abilities.hub.title")}
      description={t("abilities.hub.subtitle", { name })}
    >
      <HubBody botId={botId} name={name} />
    </Sheet>
  );
}

function HubBody({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState("");
  const [term, setTerm] = useState("");
  const [picked, setPicked] = useState<HubSkill | null>(null);
  const results = useQuery({
    ...orpc.abilities.hubSearch.queryOptions({ input: { botId, query: term } }),
    enabled: term !== "",
    staleTime: 60_000,
    meta: { ownErrorState: true },
  });

  if (picked) {
    return <HubDetail botId={botId} name={name} skill={picked} onBack={() => setPicked(null)} />;
  }

  return (
    <div className="pb-1">
      <form
        role="search"
        className="relative mb-4"
        onSubmit={(event) => {
          event.preventDefault();
          setTerm(draft.trim());
        }}
      >
        <Search
          className="pointer-events-none absolute start-4 top-1/2 size-4.5 -translate-y-1/2 text-ink-3"
          aria-hidden
        />
        <label className="sr-only" htmlFor="hub-search">
          {t("abilities.hub.search")}
        </label>
        <Input
          id="hub-search"
          type="search"
          value={draft}
          maxLength={100}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={t("abilities.hub.search")}
          autoComplete="off"
          enterKeyHint="search"
          className="ps-11"
        />
      </form>

      {term === "" ? (
        <p className="px-1 text-subhead text-pretty text-ink-2">{t("abilities.hub.hint")}</p>
      ) : results.isPending ? (
        <p role="status" className="px-1 text-subhead text-ink-2">
          {t("abilities.hub.searching")}
        </p>
      ) : results.isError ? (
        <p role="alert" className="px-1 text-subhead text-danger">
          {t("abilities.hub.searchFailed")}
        </p>
      ) : results.data.length === 0 ? (
        <p role="status" className="px-1 text-subhead text-ink-2">
          {t("abilities.hub.noMatch", { query: term })}
        </p>
      ) : (
        <ul className="card overflow-hidden">
          {results.data.map((skill) => (
            <li key={skill.identifier} className="not-first:separator-t">
              <button
                type="button"
                onClick={() => setPicked(skill)}
                className="pressable flex min-h-15 w-full items-center gap-2 px-4 py-2.5 text-start"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body font-medium">
                    {readableName(skill.name)}
                  </span>
                  {skill.description ? (
                    <span className="line-clamp-2 text-footnote text-ink-2">
                      {skill.description}
                    </span>
                  ) : null}
                  <span className="block text-caption text-ink-3">
                    {skill.installed ? t("abilities.hub.installed") : trustOf(skill, t)}
                  </span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-ink-3" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function trustOf(skill: HubSkill, t: (key: string) => string): string {
  return t(`abilities.hub.trust.${TRUST.has(skill.trust) ? skill.trust : "community"}`);
}

function HubDetail({
  botId,
  name,
  skill,
  onBack,
}: {
  botId: string;
  name: string;
  skill: HubSkill;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  const owner = access.data?.superadmin === true;
  const scan = useQuery({
    ...orpc.abilities.hubScan.queryOptions({
      input: { botId, identifier: skill.identifier },
    }),
    staleTime: 5 * 60_000,
    meta: { ownErrorState: true },
  });
  const install = useMutation(orpc.abilities.hubInstall.mutationOptions());
  const action = install.data?.action;
  const progress = useQuery({
    ...orpc.abilities.hubInstallState.queryOptions({ input: { botId, action: action ?? "-" } }),
    enabled: action !== undefined,
    refetchInterval: whileRunning,
    meta: { ownErrorState: true },
  });
  const state = progress.data?.state;
  useRefreshWhenDone(state, [orpc.abilities.skills.queryKey({ input: { botId } })]);

  const installed = skill.installed || state === "done";
  const installing = install.isPending || (action !== undefined && (!state || state === "running"));
  const refusal =
    install.error instanceof ORPCError && install.error.code === "BLOCKED"
      ? t("abilities.hub.blocked")
      : install.isError || state === "failed" || progress.isError
        ? t("abilities.hub.installFailed")
        : null;
  const blocked = scan.data?.policy === "block";

  return (
    <div className="pb-1">
      <Button
        variant="accent"
        icon={<ChevronLeft aria-hidden className="rtl:rotate-180" />}
        onClick={onBack}
        className="-ms-3 mb-3"
      >
        {t("abilities.hub.back")}
      </Button>
      <h3 className="text-body font-semibold">{readableName(skill.name)}</h3>
      {skill.description ? (
        <p className="mt-1 text-subhead text-pretty text-ink-2">{skill.description}</p>
      ) : null}
      <p className="mt-1 text-footnote text-ink-3">
        {trustOf(skill, t)}
        {skill.source ? ` · ${skill.source}` : ""}
      </p>

      <div className="mt-5">
        {scan.isPending ? (
          <Notice role="status" icon={<Spinner />}>
            {t("abilities.hub.scanning")}
          </Notice>
        ) : scan.isError ? (
          <Notice tone="danger">{t("abilities.hub.scanFailed")}</Notice>
        ) : (
          <ScanResult scan={scan.data} />
        )}
      </div>

      <div className="mt-6">
        {installed ? (
          <p role="status" className="text-center text-subhead text-ink-2">
            {t("abilities.hub.installedFor", { name })}
          </p>
        ) : (
          <>
            {refusal ? (
              <p role="alert" className="mb-2.5 text-center text-footnote text-danger">
                {refusal}
              </p>
            ) : !owner && access.isSuccess ? (
              <p className="mb-2.5 text-center text-footnote text-pretty text-ink-2">
                {t("abilities.hub.ownerOnly")}
              </p>
            ) : null}
            <Button
              variant="primary"
              size="lg"
              disabled={!owner || !scan.isSuccess || blocked || installing}
              onClick={() => install.mutate({ botId, identifier: skill.identifier })}
            >
              {installing ? t("abilities.hub.installing") : t("abilities.hub.install")}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

function ScanResult({ scan }: { scan: HubScan }) {
  const { t } = useTranslation();
  const Icon =
    scan.policy === "block" ? ShieldX : scan.policy === "ask" ? ShieldAlert : ShieldCheck;
  const tone =
    scan.policy === "block"
      ? "text-danger"
      : scan.policy === "ask"
        ? "text-warning"
        : "text-accent";
  return (
    <div className="rounded-xl bg-fill-1 px-4 py-3">
      <p className="flex items-start gap-2 text-subhead font-medium">
        <Icon className={`mt-0.5 size-4.5 shrink-0 ${tone}`} aria-hidden />
        {t(`abilities.hub.policy.${scan.policy}`)}
      </p>
      {scan.findings.length > 0 ? (
        <ul className="mt-2 flex flex-col gap-1.5">
          {scan.findings.map((finding, index) => (
            <li key={index} className="text-footnote text-pretty text-ink-2">
              <span className="font-medium text-ink">
                {SEVERITY.has(finding.severity)
                  ? t(`abilities.hub.severity.${finding.severity}`)
                  : finding.severity}
              </span>
              {` · ${finding.description}`}
              {finding.file ? <span className="text-ink-3">{` (${finding.file})`}</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
