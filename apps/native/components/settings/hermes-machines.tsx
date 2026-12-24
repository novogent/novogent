import type { Machine } from "@novogent/api/schemas/enrollment";
import { useMachinePanel, useMachines, usePluginLine } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { ListSkeleton, LoadError, Notice } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import {
  Check,
  Copy,
  Info,
  Monitor,
  Plus,
  RefreshCw,
  Server,
  TriangleAlert,
} from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { MONO } from "@/components/chat/markdown";
import { useCopy } from "@/components/chat/use-copy";

import { useFormat } from "./format";
import { StatusDot, type StatusTone } from "./frame";

const DOT = {
  online: "success",
  offline: "danger",
  pending: "warning",
  paused: "quiet",
  unpaired: "warning",
} satisfies Record<Machine["state"], StatusTone>;

/** The computers whose Hermes works for this company, and pairing another one. */
export function HermesMachines() {
  const { t } = useTranslation();
  const { machines, refresh, ownOnly, nameOf } = useMachines();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  if (machines.isPending) return <ListSkeleton rows={2} />;
  if (!machines.data)
    return <LoadError message={t("settings.machines.loadFailed")} onRetry={refresh} />;
  const show = (id: string) => {
    setSelected(id);
    setOpen(true);
  };
  const close = () => {
    setOpen(false);
    refresh();
  };
  const current = machines.data.find((machine) => machine.id === selected && !machine.primary);
  const state = (machine: Machine) =>
    [
      t(`settings.machines.state.${machine.state}`),
      ...(machine.state === "pending" ? [t("settings.machines.pending")] : []),
    ].join("\n");
  return (
    <View testID="hermes-machines" className="gap-3">
      <ListGroup
        title={t("settings.machines.title")}
        aside={
          <IconButton
            icon={RefreshCw}
            label={t("settings.machines.refresh")}
            disabled={machines.isFetching}
            onPress={refresh}
          />
        }
      >
        {machines.data.length === 0 ? <Row title={t("settings.machines.empty")} /> : null}
        {machines.data.map((machine) => (
          <Row
            key={machine.id}
            testID={`machine-${machine.id}`}
            leading={<Tile icon={machine.primary ? Server : Monitor} />}
            title={nameOf(machine)}
            subtitle={state(machine)}
            detail={machine.primary ? (machine.version ?? undefined) : undefined}
            trailing={<StatusDot tone={DOT[machine.state]} />}
            {...(machine.primary ? {} : { opens: true, onPress: () => show(machine.id) })}
          />
        ))}
        <Row
          testID="pair-machine"
          leading={<Tile icon={Plus} />}
          title={t("settings.machines.add")}
          disabled={ownOnly}
          onPress={() => show("new")}
        />
      </ListGroup>
      {machines.isError ? (
        <Notice tone="danger" icon={TriangleAlert}>
          {t("settings.machines.loadFailed")}
        </Notice>
      ) : null}
      <Sheet
        open={open && (selected === "new" || current !== undefined)}
        onClose={close}
        onGone={() => setSelected(null)}
        title={current ? nameOf(current) : t("settings.machines.add")}
      >
        {selected === "new" || current ? (
          <MachinePanel key={selected} machine={current} refresh={refresh} close={close} />
        ) : null}
      </Sheet>
    </View>
  );
}

/** The sheet unmounts this panel on close, and a one-time code with it. */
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
  const panel = useMachinePanel(machine, refresh);
  const { step, busy, grant, goTo } = panel;
  if (grant)
    return (
      <View className="gap-4 px-5 pb-2">
        {grant === "expired" ? (
          <Notice tone="warning" icon={TriangleAlert}>
            {t("settings.machines.expired")}
          </Notice>
        ) : (
          <Grant code={grant.code} expiresAt={grant.expiresAt} recoveryId={machine?.id} />
        )}
        <Button size="lg" onPress={close}>
          {t("common.close")}
        </Button>
      </View>
    );
  return (
    <View className="gap-4 px-5 pb-2">
      {!machine || step === "rename" ? (
        <>
          <Field
            testID="machine-label"
            label={t("settings.machines.name")}
            error={panel.labelError ?? undefined}
            editable={!busy}
            value={panel.label}
            onChangeText={panel.setLabel}
            onSubmitEditing={() => {
              if (panel.canSave) panel.save();
            }}
            returnKeyType="done"
            autoComplete="off"
          />
          <Button
            testID={machine ? "save-machine-label" : "issue-machine-code"}
            size="lg"
            variant="primary"
            busy={busy}
            disabled={!panel.canSave}
            onPress={panel.save}
          >
            {t(machine ? "settings.machines.save" : "settings.machines.create")}
          </Button>
        </>
      ) : step === "details" ? (
        <Details machine={machine} panel={panel} />
      ) : (
        <>
          <Notice tone="warning" icon={TriangleAlert}>
            {t(`settings.machines.${step}Warning`)}
          </Notice>
          {step === "rotate" ? (
            <Button
              testID="issue-machine-code"
              size="lg"
              variant="primary"
              busy={busy}
              onPress={panel.rotate}
            >
              {t("settings.machines.create")}
            </Button>
          ) : (
            <Button
              testID="revoke-machine"
              size="lg"
              variant="danger"
              busy={busy}
              onPress={() => panel.act("revoke")}
            >
              {t("settings.machines.revoke")}
            </Button>
          )}
        </>
      )}
      {panel.failure ? (
        <Notice tone="danger" icon={TriangleAlert}>
          {panel.failure}
        </Notice>
      ) : null}
      {machine && step !== "details" ? (
        <Button size="lg" disabled={busy} onPress={() => goTo("details")}>
          {t("common.back")}
        </Button>
      ) : null}
    </View>
  );
}

/** The one-time code the other computer asks for, and which computer it brings back. */
function Grant({
  code,
  expiresAt,
  recoveryId,
}: {
  code: string;
  expiresAt: number;
  recoveryId: string | undefined;
}) {
  const { t } = useTranslation();
  const format = useFormat();
  const { copied, copy } = useCopy();
  return (
    <>
      <Text size="subhead">{t("settings.machines.pairHelp")}</Text>
      {recoveryId ? (
        <View className="gap-1">
          <Text size="footnote" tone="ink-2">
            {t("settings.machines.recoveryId")}
          </Text>
          <Text size="subhead" selectable style={MONO}>
            {recoveryId}
          </Text>
        </View>
      ) : null}
      <View className="items-center gap-3 rounded-xl bg-fill-1 p-4">
        <Text testID="machine-code" size="headline" selectable style={MONO} className="text-center">
          {code}
        </Text>
        <Button size="sm" icon={copied ? Check : Copy} onPress={() => void copy(code)}>
          {t(copied ? "phone.server.codeCopied" : "phone.server.copyCode")}
        </Button>
      </View>
      <Text size="footnote" tone="ink-2">
        {t("settings.machines.expires", { time: format.time(new Date(expiresAt)) })}
      </Text>
    </>
  );
}

function PluginLine({ machine }: { machine: Machine }) {
  return (
    <Text size="footnote" tone="ink-2">
      {usePluginLine(machine)}
    </Text>
  );
}

function Details({
  machine,
  panel,
}: {
  machine: Machine;
  panel: ReturnType<typeof useMachinePanel>;
}) {
  const { t } = useTranslation();
  const format = useFormat();
  const { busy, goTo, act, doing, tested } = panel;
  const { state } = machine;
  const seen = machine.lastSeenAt == null ? null : new Date(machine.lastSeenAt);
  return (
    <>
      <View className="gap-1">
        <View className="flex-row items-center gap-2">
          <StatusDot tone={DOT[state]} />
          <Text size="subhead">{t(`settings.machines.state.${state}`)}</Text>
        </View>
        {state === "online" ? <PluginLine machine={machine} /> : null}
        {state === "pending" ? (
          <Text size="footnote" tone="ink-2">
            {t("settings.machines.pending")}
          </Text>
        ) : null}
      </View>
      <ListGroup>
        {machine.address ? (
          <Row title={t("settings.machines.address")} subtitle={machine.address} />
        ) : null}
        <Row
          title={t("settings.machines.version")}
          subtitle={machine.version ?? t("settings.server.unknown")}
        />
        <Row
          title={t("settings.machines.seen")}
          subtitle={
            seen ? `${format.day(seen)} · ${format.time(seen)}` : t("settings.machines.never")
          }
        />
        <Row title={t("settings.machines.identity")} subtitle={machine.identity} />
        <Row
          title={t("settings.machines.capabilities")}
          subtitle={
            machine.capabilities.map((each) => t(`settings.machines.${each}`)).join(" · ") ||
            t("settings.machines.none")
          }
        />
      </ListGroup>
      {state === "paused" || state === "unpaired" ? (
        <Notice icon={Info}>{t(`settings.machines.${state}`)}</Notice>
      ) : null}
      <ListGroup>
        {state !== "paused" && state !== "unpaired" ? (
          <Row
            testID="test-machine"
            title={t("settings.machines.test")}
            disabled={busy}
            onPress={() => act("test")}
          />
        ) : null}
        {state !== "unpaired" ? (
          <Row
            title={t(
              state === "paused" ? "settings.machines.reconnect" : "settings.machines.disconnect",
            )}
            disabled={busy}
            onPress={() => act(state === "paused" ? "reconnect" : "disconnect")}
          />
        ) : null}
        <Row
          title={t("settings.machines.rename")}
          disabled={busy}
          opens
          onPress={() => goTo("rename")}
        />
        <Row
          title={t("settings.machines.rotate")}
          disabled={busy}
          opens
          onPress={() => goTo("rotate")}
        />
      </ListGroup>
      {doing ? (
        <Text size="subhead" tone="ink-2" accessibilityLiveRegion="polite">
          {doing}
        </Text>
      ) : tested ? (
        <Notice tone={tested.ok ? "info" : "warning"} icon={tested.ok ? Check : TriangleAlert}>
          {tested.words}
        </Notice>
      ) : null}
      <Button size="lg" variant="quietDanger" disabled={busy} onPress={() => goTo("revoke")}>
        {t("settings.machines.revoke")}
      </Button>
    </>
  );
}
