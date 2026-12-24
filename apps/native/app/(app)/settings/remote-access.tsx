import {
  type AccessPhase,
  type InstalledAccess,
  useAccessChange,
  useAccessNow,
  useAccessStatus,
  useApi,
  useRemoteAccess,
} from "@novogent/core/queries";
import { joinList, useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { Card, ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import { EmptyState, Notice } from "@novogent/ui-native/components/states";
import { Switch } from "@novogent/ui-native/components/switch";
import { Text } from "@novogent/ui-native/components/text";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { openBrowserAsync } from "expo-web-browser";
import { Check, CircleAlert, Globe, Info, Share2, TriangleAlert } from "lucide-react-native";
import { Share, View } from "react-native";

import { TextInput } from "@/components/backups/places";
import { ChoiceList } from "@/components/choice-list";
import { OwnerOnly } from "@/components/settings/owner-only";
import { isLoopback, Spinner, ToolText } from "@/components/settings/server-parts";
import { SettingsPage } from "@/components/settings/settings-page";
import { doorOf } from "@/lib/address";
import { useSession } from "@/lib/session";
import { keepServer, knownWorkspace } from "@/lib/workspaces";

/**
 * Remote access (ADR-013): the owner sees how people reach this Novogent and switches it to another
 * way. The server sets the way up step by step, saves it and restarts with it.
 */
export default function RemoteAccessScreen() {
  const { t, i18n } = useTranslation();
  const access = useAccessStatus();
  const status = useRemoteAccess();
  return (
    <SettingsPage title={t("settings.remoteAccess.title")} intro={t("settings.remoteAccess.intro")}>
      <OwnerOnly access={access} status={status}>
        {(data) =>
          data.installed ? (
            <Change status={data} />
          ) : (
            <EmptyState
              art={<Tile icon={Globe} />}
              title={t("settings.remoteAccess.notInstalled")}
              body={t("settings.remoteAccess.answersAt", {
                addresses: joinList(data.addresses, i18n.language),
              })}
            />
          )
        }
      </OwnerOnly>
    </SettingsPage>
  );
}

function Current({ status }: { status: InstalledAccess }) {
  const { t } = useTranslation();
  const { kind, also } = useAccessNow(status);
  return (
    <ListGroup title={t("settings.remoteAccess.now")} footer={also}>
      <Row
        testID="remote-access-now"
        leading={<Tile icon={Globe} />}
        title={kind}
        subtitle={status.url}
      />
    </ListGroup>
  );
}

function Change({ status }: { status: InstalledAccess }) {
  const { t } = useTranslation();
  const { workspace } = useSession();
  const form = useAccessChange(status, workspace.origin);
  const { phase, kind, leaving } = form;
  if (phase.name === "running") return <Progress phase={phase} onStop={form.stop} />;
  if (phase.name === "done") return <Finished phase={phase} onClose={form.close} />;
  return (
    <>
      <Current status={status} />
      <View testID="remote-access-change" className="gap-5">
        <ChoiceList
          legend={t("settings.remoteAccess.choose")}
          value={kind}
          onChange={form.setKind}
          options={form.kinds}
        />
        {kind === "cloudflare-token" ? (
          <>
            <Text size="footnote" tone="ink-2" className="px-1">
              {form.tokenSteps}
            </Text>
            <TextInput
              label={t("settings.remoteAccess.token")}
              hint={t("settings.remoteAccess.tokenHint")}
              error={form.fieldProblem("token")}
              secureTextEntry
              value={form.token}
              maxLength={4000}
              onChangeText={form.setToken}
            />
          </>
        ) : null}
        {kind === "cloudflare" || kind === "cloudflare-token" ? (
          <TextInput
            testID="remote-access-hostname"
            label={t("settings.remoteAccess.hostname")}
            hint={form.hostnameHint}
            error={form.fieldProblem("hostname")}
            inputMode="url"
            value={form.hostname}
            maxLength={253}
            onChangeText={form.setHostname}
          />
        ) : null}
        {kind === "proxy" ? (
          <>
            <TextInput
              label={t("settings.remoteAccess.proxyUrl")}
              hint={t("settings.remoteAccess.proxyUrlHint")}
              error={form.fieldProblem("proxyUrl")}
              inputMode="url"
              value={form.proxyUrl}
              maxLength={500}
              onChangeText={form.setProxyUrl}
            />
            <ListGroup footer={t("settings.remoteAccess.remoteProxyHint")}>
              <Row
                title={t("settings.remoteAccess.remoteProxy")}
                trailing={
                  <Switch
                    checked={form.remote}
                    onCheckedChange={form.setRemote}
                    label={t("settings.remoteAccess.remoteProxy")}
                  />
                }
              />
            </ListGroup>
            {form.remote ? (
              <TextInput
                label={t("settings.remoteAccess.proxyAddress")}
                hint={t("settings.remoteAccess.proxyAddressHint")}
                error={form.fieldProblem("proxyAddress")}
                value={form.proxyAddress}
                maxLength={64}
                onChangeText={form.setProxyAddress}
              />
            ) : null}
          </>
        ) : null}

        {phase.stopped ? <Notice icon={Info}>{t("settings.remoteAccess.stopped")}</Notice> : null}
        {form.problem ? (
          <Notice
            tone="danger"
            icon={CircleAlert}
            action={
              form.replaceRecord ? (
                <Button variant="primary" size="sm" onPress={form.replaceRecord}>
                  {t("settings.remoteAccess.replaceRecord")}
                </Button>
              ) : undefined
            }
          >
            {form.problem}
          </Notice>
        ) : null}
        {leaving ? (
          <Notice tone="warning" icon={TriangleAlert}>
            {[
              leaving.next === "" || isLoopback(leaving.next)
                ? t("phone.server.leavingPhoneThere", { port: leaving.port })
                : t("phone.server.leavingPhone", leaving),
              t("settings.remoteAccess.passkeys"),
            ].join("\n")}
          </Notice>
        ) : null}
        <Button
          testID="remote-access-apply"
          variant="primary"
          size="lg"
          disabled={!form.canApply}
          onPress={form.apply}
        >
          {t("settings.remoteAccess.apply")}
        </Button>
      </View>
    </>
  );
}

function Progress({
  phase,
  onStop,
}: {
  phase: Extract<AccessPhase, { name: "running" }>;
  onStop: () => void;
}) {
  const { t } = useTranslation();
  const { steps, signIn } = phase;
  return (
    <View testID="remote-access-progress" className="gap-5">
      <View accessibilityLiveRegion="polite">
        <ListGroup>
          {steps.length === 0 ? (
            <Row leading={<Spinner />} title={t("settings.remoteAccess.starting")} />
          ) : (
            steps.map((step, index) => (
              <Row
                key={`${step}-${index}`}
                leading={
                  index === steps.length - 1 ? (
                    <Spinner />
                  ) : (
                    <Icon icon={Check} size={18} tone="success" />
                  )
                }
                title={t(`settings.remoteAccess.steps.${step}`)}
              />
            ))
          )}
        </ListGroup>
      </View>
      {steps.at(-1) === "signIn" && signIn ? (
        <Card>
          <View className="gap-3 px-4 py-4">
            <Text strong accessibilityRole="header">
              {t("settings.remoteAccess.signInTitle")}
            </Text>
            <Text size="subhead" tone="ink-2">
              {t("settings.remoteAccess.signInBody")}
            </Text>
            <Button variant="primary" size="lg" onPress={() => void openBrowserAsync(signIn)}>
              {t("settings.remoteAccess.signInOpen")}
            </Button>
            <Button size="lg" icon={Share2} onPress={() => void Share.share({ message: signIn })}>
              {t("phone.server.sendThere")}
            </Button>
          </View>
        </Card>
      ) : null}
      <Button testID="remote-access-stop" size="lg" onPress={onStop}>
        {t("settings.remoteAccess.stop")}
      </Button>
    </View>
  );
}

/**
 * Follows the workspace to its new address. The door asks there first, and a plain address has to
 * show that it knows the sign-in before the sign-in goes to it.
 */
function useFollow(addresses: readonly string[], onArrived: () => void) {
  const { t } = useTranslation();
  const { tell } = useApi();
  const queryClient = useQueryClient();
  const { workspace } = useSession();
  return useMutation({
    mutationFn: async () => {
      keepServer(workspace.id, { addresses: [...addresses] });
      const known = knownWorkspace(workspace.id);
      const origin = known ? await doorOf(known).settle({ shut: true }) : null;
      if (!origin || !addresses.includes(origin)) throw new Error("no answer at the new address");
    },
    onSuccess: () => {
      onArrived();
      void queryClient.invalidateQueries();
    },
    onError: () => tell({ tone: "error", text: t("phone.server.notThereYet") }),
  });
}

function Finished({
  phase,
  onClose,
}: {
  phase: Extract<AccessPhase, { name: "done" }>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { event, state } = phase;
  const follow = useFollow(
    event.addresses.filter((address) => !isLoopback(address)),
    onClose,
  );
  const elsewhere = state === "elsewhere";
  const onlyThere = isLoopback(event.url);
  return (
    <View testID="remote-access-done" className="gap-5">
      {state === "restarting" ? (
        <View accessibilityLiveRegion="polite">
          <ListGroup>
            <Row leading={<Spinner />} title={t("settings.remoteAccess.restarting")} />
          </ListGroup>
        </View>
      ) : elsewhere ? (
        <Notice tone="warning" icon={TriangleAlert}>
          {[
            t(onlyThere ? "phone.server.onlyThere" : "phone.server.elsewhere"),
            t("settings.remoteAccess.passkeys"),
          ].join("\n")}
        </Notice>
      ) : state === "timeout" ? (
        <Notice tone="warning" icon={TriangleAlert}>
          {t("settings.remoteAccess.timeout")}
        </Notice>
      ) : (
        <Notice icon={Check}>
          {state === "back"
            ? t("settings.remoteAccess.back", { address: event.url })
            : t("settings.remoteAccess.later")}
        </Notice>
      )}

      {event.proxy ? (
        <View className="gap-2">
          <Text size="footnote" tone="ink-2" className="px-1">
            {t("settings.remoteAccess.proxySettings", { folder: event.proxy.folder })}
          </Text>
          <View className="rounded-xl bg-fill-1 px-4 py-3">
            <ToolText>{event.proxy.caddyfile}</ToolText>
          </View>
        </View>
      ) : null}

      {elsewhere ? (
        <>
          {onlyThere ? null : (
            <Button
              testID="remote-access-follow"
              variant="primary"
              size="lg"
              busy={follow.isPending}
              onPress={() => follow.mutate()}
            >
              {t("settings.remoteAccess.openNew", { address: event.url })}
            </Button>
          )}
          <Button size="lg" icon={Share2} onPress={() => void Share.share({ message: event.url })}>
            {t("phone.server.sendThere")}
          </Button>
        </>
      ) : state !== "restarting" ? (
        <Button variant="primary" size="lg" onPress={onClose}>
          {t("settings.remoteAccess.done")}
        </Button>
      ) : null}
    </View>
  );
}
