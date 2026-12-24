import { useMemoryHost, useMemoryHostSetup } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { Spinner } from "@novogent/ui/components/spinner";
import { cn } from "@novogent/ui/lib/utils";
import { ArrowUpRight } from "lucide-react";
import { toast } from "sonner";

import { Loaded } from "@/components/states";

import { useKeptNote } from "./turning-on";

const DOCKER_INSTALL = "https://docs.docker.com/get-started/get-docker/";

/**
 * Memory run by Novogent itself (ADR-026): one press sets Honcho up in Docker on the server's
 * machine and turns memory on with it, once memory's models are picked. A setup goes on when the
 * page closes, and the page follows it again when it opens.
 */
export function MemoryHost() {
  const { t } = useTranslation();
  const host = useMemoryHost();
  return (
    <section aria-labelledby="memory-host" className="space-y-2">
      <h2 id="memory-host" className="px-1 text-footnote font-medium text-ink-2">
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
  const keptNote = useKeptNote();
  const { step, problem, ready, needsModels, start } = useMemoryHostSetup(running, (failed) => {
    toast.success(t("memory.setup.turnedOn"), { description: t("memory.setup.turnedOnBody") });
    keptNote(failed);
  });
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
        size="form"
        disabled={!ready}
        busy={step !== null}
        onClick={start}
      >
        {problem ? t("memory.host.again") : t("memory.host.action")}
      </Button>
      {needsModels ? (
        <p className="text-footnote text-pretty text-ink-2">{t("memory.host.needsModels")}</p>
      ) : null}
    </div>
  );
}
