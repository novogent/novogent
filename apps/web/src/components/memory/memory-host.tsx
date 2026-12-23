import type { MemoryHostProblem } from "@novogent/api/schemas/memory";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { Spinner } from "@novogent/ui/components/spinner";
import { cn } from "@novogent/ui/lib/utils";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Loaded } from "@/components/states";
import { client, orpc } from "@/utils/orpc";

import { useKeeperDraft, useKeptNote } from "./turning-on";

const DOCKER_INSTALL = "https://docs.docker.com/get-started/get-docker/";

type Run =
  | { step: "check" | "download" | "start" | "wait" | "connect" }
  | { problem: MemoryHostProblem }
  | null;

/**
 * Memory run by Novogent itself (ADR-026): one press sets Honcho up in Docker on the server's
 * machine and turns memory on with it, once memory's models are picked. A setup goes on when the
 * page closes, and the page follows it again when it opens.
 */
export function MemoryHost() {
  const { t } = useTranslation();
  const host = useQuery({ ...orpc.memory.host.queryOptions(), meta: { ownErrorState: true } });
  return (
    <section aria-labelledby="memory-host" className="space-y-2">
      <h2 id="memory-host" className="px-4 text-footnote font-semibold text-ink-2">
        {t("memory.host.title")}
      </h2>
      <Loaded query={host} failed={t("memory.host.loadFailed")} rows={1}>
        {(data) =>
          data.blocked === "notInstalled" || data.blocked === "unsupported" ? (
            <p className="px-4 text-subhead text-pretty text-ink-2">
              {t(`memory.host.blocked.${data.blocked}`)}
            </p>
          ) : data.blocked ? (
            <Blocked
              blocked={data.blocked}
              checking={host.isFetching}
              onCheck={() => void host.refetch()}
            />
          ) : (
            <SetUp running={data.setup.state === "running"} />
          )
        }
      </Loaded>
    </section>
  );
}

function Blocked({
  blocked,
  checking,
  onCheck,
}: {
  blocked: "noDocker" | "dockerStopped" | "dockerDenied";
  checking: boolean;
  onCheck: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="space-y-3 px-4">
      <p className="text-subhead text-pretty text-ink-2">{t(`memory.host.blocked.${blocked}`)}</p>
      <div className="flex flex-wrap gap-2">
        {blocked === "noDocker" ? (
          <a
            href={DOCKER_INSTALL}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(buttonVariants({ variant: "secondary", size: "md" }))}
          >
            {t("memory.host.installDocker")}
            <ArrowUpRight aria-hidden />
          </a>
        ) : null}
        <Button variant="secondary" size="md" busy={checking} onClick={onCheck}>
          {t("memory.host.check")}
        </Button>
      </div>
    </div>
  );
}

function SetUp({ running }: { running: boolean }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const keeper = useKeeperDraft();
  const keptNote = useKeptNote();
  const model = useQuery({ ...orpc.memory.model.queryOptions(), meta: { ownErrorState: true } });
  const [run, setRun] = useState<Run>(null);
  const following = useRef(false);
  const ready = Boolean(model.data?.chat && model.data.embedding);

  const follow = async () => {
    if (following.current) return;
    following.current = true;
    setRun({ step: "check" });
    try {
      for await (const event of await client.memory.setUpHere({ keeper: keeper() })) {
        if (event.type === "step") setRun({ step: event.step });
        else if (event.type === "failed") setRun({ problem: event.problem });
        else {
          setRun(null);
          toast.success(t("memory.setup.turnedOn"), {
            description: t("memory.setup.turnedOnBody"),
          });
          keptNote(event.failed);
          await queryClient.invalidateQueries();
        }
      }
    } catch {
      setRun({ problem: "failed" });
    } finally {
      following.current = false;
    }
  };

  // A setup started before this page opened (or before a reload) is followed again.
  const resume = useRef(follow);
  resume.current = follow;
  useEffect(() => {
    if (running) void resume.current();
  }, [running]);

  const step = run && "step" in run ? run.step : null;
  const problem = run && "problem" in run ? run.problem : null;
  return (
    <div className="space-y-3 px-4">
      <p className="text-subhead text-pretty text-ink-2">{t("memory.host.body")}</p>
      {step ? (
        <div className="flex items-center gap-2 text-footnote">
          <Spinner className="size-3.5 text-ink-2" />
          <span role="status" className="min-w-0 text-pretty text-ink-2">
            {t(`memory.host.steps.${step}`)}
          </span>
        </div>
      ) : null}
      {problem ? (
        <p role="alert" className="text-footnote text-pretty text-danger">
          {t(`memory.host.problems.${problem}`)}
        </p>
      ) : null}
      <Button
        id="memory-set-up"
        variant="primary"
        size="lg"
        disabled={!ready || step !== null}
        busy={step !== null}
        onClick={() => void follow()}
      >
        {problem ? t("memory.host.again") : t("memory.host.action")}
      </Button>
      {!ready && !model.isPending ? (
        <p className="text-footnote text-pretty text-ink-2">{t("memory.host.needsModels")}</p>
      ) : null}
    </div>
  );
}
