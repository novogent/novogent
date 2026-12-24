import type { Machine } from "@novogent/api/schemas/enrollment";
import { useMachinePanel, useMachines, usePluginLine } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { Monitor, Plus, RefreshCw, Server } from "lucide-react";
import { useState } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { ListSkeleton, LoadError, Notice } from "@/components/states";

import { useFormat } from "./format";
import { ButtonRow, ListGroup, Row, Tile } from "./list";

const dot = {
  online: "bg-success",
  offline: "bg-danger",
  pending: "bg-warning",
  paused: "bg-ink-3",
  unpaired: "bg-warning",
} satisfies Record<Machine["state"], string>;

const PluginStatus = ({ machine }: { machine: Machine }) => usePluginLine(machine);

function MachineStatus({ machine, details = false }: { machine: Machine; details?: boolean }) {
  const { t } = useTranslation();
  return (
    <>
      <span className="flex items-center gap-1.5">
        <span aria-hidden className={`size-2 shrink-0 rounded-full ${dot[machine.state]}`} />
        {t(`settings.machines.state.${machine.state}`)}
      </span>
      {details && !machine.primary && machine.state === "online" ? (
        <span className="mt-1 block break-words">
          <PluginStatus machine={machine} />
        </span>
      ) : null}
      {machine.state === "pending" ? (
        <span className="mt-1 block">{t("settings.machines.pending")}</span>
      ) : null}
    </>
  );
}

export function HermesMachines() {
  const { t } = useTranslation();
  const { machines, refresh, ownOnly, nameOf: name } = useMachines();
  const [selected, setSelected] = useState<string | null>(null);
  const close = () => {
    setSelected(null);
    refresh();
  };
  if (machines.isPending) return <ListSkeleton rows={2} />;
  if (!machines.data)
    return <LoadError message={t("settings.machines.loadFailed")} onRetry={refresh} />;

  const current = machines.data.find((machine) => machine.id === selected && !machine.primary);
  return (
    <section id="hermes-machines" className="space-y-3">
      <ListGroup
        title={t("settings.machines.title")}
        aside={
          <IconButton
            label={t("settings.machines.refresh")}
            size="sm"
            disabled={machines.isFetching}
            onClick={refresh}
          >
            <RefreshCw aria-hidden />
          </IconButton>
        }
      >
        {machines.data.length === 0 ? <Row title={t("settings.machines.empty")} wrap /> : null}
        {machines.data.map((machine) =>
          machine.primary ? (
            <Row
              key={machine.id}
              icon={
                <Tile>
                  <Server />
                </Tile>
              }
              title={name(machine)}
              subtitle={<MachineStatus machine={machine} />}
              detail={machine.version}
              wrap
            />
          ) : (
            <ButtonRow
              key={machine.id}
              icon={
                <Tile>
                  <Monitor />
                </Tile>
              }
              title={name(machine)}
              subtitle={<MachineStatus machine={machine} />}
              wrap
              chevron
              onClick={() => setSelected(machine.id)}
            />
          ),
        )}
        <ButtonRow
          id="pair-machine"
          title={<span className="font-medium">{t("settings.machines.add")}</span>}
          icon={
            <Tile>
              <Plus />
            </Tile>
          }
          wrap
          disabled={ownOnly}
          onClick={() => setSelected("new")}
        />
      </ListGroup>
      {machines.isError ? <Notice tone="danger">{t("settings.machines.loadFailed")}</Notice> : null}
      <Sheet
        open={selected === "new" || Boolean(current)}
        title={
          current ? (
            <span className="break-words">{name(current)}</span>
          ) : (
            t("settings.machines.add")
          )
        }
        onOpenChange={(open) => {
          if (!open && selected !== null) close();
        }}
      >
        <MachinePanel key={selected} machine={current} refresh={refresh} close={close} />
      </Sheet>
    </section>
  );
}

/** The sheet unmounts this panel on close. A one-time code never enters the query or mutation cache. */
function MachinePanel({
  machine,
  refresh,
  close,
}: {
  machine: Machine | undefined;
  refresh: () => void;
  close: () => void;
}) {
  const { t } = useTranslation();
  const format = useFormat();
  const panel = useMachinePanel(machine, refresh);
  const { step, goTo, label, busy, grant, act } = panel;

  if (grant) {
    return (
      <div className="space-y-4">
        {grant === "expired" ? (
          <Notice tone="warning" role="status">
            {t("settings.machines.expired")}
          </Notice>
        ) : (
          <>
            <p className="text-subhead text-pretty">{t("settings.machines.pairHelp")}</p>
            {machine ? (
              <div className="space-y-1">
                <p className="text-footnote text-ink-2">{t("settings.machines.recoveryId")}</p>
                <span
                  id="machine-recovery-id"
                  dir="ltr"
                  className="font-mono text-subhead break-all select-all"
                >
                  {machine.id}
                </span>
              </div>
            ) : null}
            <div className="rounded-xl bg-sunken p-4 text-center">
              <span
                id="machine-code"
                dir="ltr"
                className="font-mono text-headline tracking-code break-all tabular-nums select-all"
              >
                {grant.code}
              </span>
            </div>
            <p className="text-footnote text-pretty text-ink-2">
              {t("settings.machines.expires", { time: format.time(new Date(grant.expiresAt)) })}
            </p>
          </>
        )}
        <Button size="lg" onClick={close}>
          {t("common.close")}
        </Button>
      </div>
    );
  }

  const seen = machine?.lastSeenAt == null ? null : new Date(machine.lastSeenAt);
  return (
    <div className="space-y-4">
      {!machine || step === "rename" ? (
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            panel.save();
          }}
        >
          <Field id="machine-label" label={t("settings.machines.name")} error={panel.labelError}>
            {({ id, describedBy, invalid }) => (
              <Input
                id={id}
                value={label}
                disabled={busy}
                onChange={(event) => panel.setLabel(event.target.value)}
                aria-describedby={describedBy}
                aria-invalid={invalid || undefined}
                autoComplete="off"
              />
            )}
          </Field>
          <Button
            type="submit"
            id={machine ? undefined : "issue-machine-code"}
            size="lg"
            variant="primary"
            busy={busy}
            disabled={!panel.canSave}
          >
            {machine ? t("settings.machines.save") : t("settings.machines.create")}
          </Button>
        </form>
      ) : step === "revoke" || step === "rotate" ? (
        <>
          <Notice tone="warning">
            {step === "rotate"
              ? t("settings.machines.rotateWarning")
              : t("settings.machines.revokeWarning")}
          </Notice>
          {step === "rotate" ? (
            <Button
              id="issue-machine-code"
              size="lg"
              variant="primary"
              busy={busy}
              onClick={panel.rotate}
            >
              {t("settings.machines.create")}
            </Button>
          ) : (
            <Button size="lg" variant="danger" busy={busy} onClick={() => act("revoke")}>
              {t("settings.machines.revoke")}
            </Button>
          )}
        </>
      ) : (
        <>
          <div className="text-subhead text-ink-2">
            <MachineStatus machine={machine} details />
          </div>
          <ListGroup>
            {machine.address ? (
              <Row
                title={t("settings.machines.address")}
                subtitle={<span className="break-all">{machine.address}</span>}
                wrap
              />
            ) : null}
            <Row
              title={t("settings.machines.version")}
              subtitle={machine.version ?? t("settings.server.unknown")}
              wrap
            />
            <Row
              title={t("settings.machines.seen")}
              subtitle={
                seen ? `${format.day(seen)} · ${format.time(seen)}` : t("settings.machines.never")
              }
              wrap
            />
            <Row
              title={t("settings.machines.identity")}
              subtitle={<span className="font-mono break-all">{machine.identity}</span>}
              wrap
            />
            <Row
              title={t("settings.machines.capabilities")}
              subtitle={
                machine.capabilities
                  .map((feature) => t(`settings.machines.${feature}`))
                  .join(" · ") || t("settings.machines.none")
              }
              wrap
            />
          </ListGroup>
          {machine.state === "paused" || machine.state === "unpaired" ? (
            <Notice>{t(`settings.machines.${machine.state}`)}</Notice>
          ) : null}
          <ListGroup>
            {machine.state !== "unpaired" ? (
              <>
                {machine.state !== "paused" ? (
                  <ButtonRow
                    disabled={busy}
                    title={t("settings.machines.test")}
                    onClick={() => act("test")}
                  />
                ) : null}
                <ButtonRow
                  disabled={busy}
                  title={
                    machine.state === "paused"
                      ? t("settings.machines.reconnect")
                      : t("settings.machines.disconnect")
                  }
                  onClick={() => act(machine.state === "paused" ? "reconnect" : "disconnect")}
                />
              </>
            ) : null}
            <ButtonRow
              disabled={busy}
              title={t("settings.machines.rename")}
              chevron
              onClick={() => goTo("rename")}
            />
            <ButtonRow
              disabled={busy}
              title={t("settings.machines.rotate")}
              wrap
              chevron
              onClick={() => goTo("rotate")}
            />
          </ListGroup>
          {panel.doing ? (
            <p role="status" className="text-subhead text-ink-2">
              {panel.doing}
            </p>
          ) : panel.tested ? (
            <Notice role="status" tone={panel.tested.ok ? "info" : "warning"}>
              {panel.tested.words}
            </Notice>
          ) : null}
          <Button size="lg" variant="quietDanger" disabled={busy} onClick={() => goTo("revoke")}>
            {t("settings.machines.revoke")}
          </Button>
        </>
      )}
      {panel.failure ? <Notice tone="danger">{panel.failure}</Notice> : null}
      {step !== "details" ? (
        <Button size="lg" disabled={busy} onClick={() => goTo("details")}>
          {t("common.back")}
        </Button>
      ) : null}
    </div>
  );
}
