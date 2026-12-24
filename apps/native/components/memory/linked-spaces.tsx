import type { LinkedMemorySpace } from "@novogent/api/schemas/memory";
import { useAddLinkedSpace, useRemoveLinkedSpace } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { ListGroup, Row } from "@novogent/ui-native/components/list";
import { Text } from "@novogent/ui-native/components/text";
import { View } from "react-native";

import { SecretField, TextField } from "@/components/connections/fields";

import { useMemoryService } from "./use-memory-service";

/**
 * Other computers' private memory areas this installation may read, such as the CEO's installation
 * reading every staff computer. Adding one is a superadmin action; the key stays on this server.
 */
export function LinkedSpaces() {
  const { t } = useTranslation();
  const service = useMemoryService();
  const spaces = service.data?.spaces?.linked ?? [];
  if (!service.data?.spaces) return null;
  return (
    <View testID="memory-linked" className="gap-5">
      <ListGroup title={t("memory.setup.linked.title")} footer={t("memory.setup.linked.footer")}>
        {spaces.length === 0 ? (
          <Text size="footnote" tone="ink-2" className="px-4 py-3">
            {t("memory.setup.linked.empty")}
          </Text>
        ) : (
          spaces.map((space) => <LinkedRow key={space.id} space={space} />)
        )}
      </ListGroup>
      <AddLinkedSpace />
    </View>
  );
}

function LinkedRow({ space }: { space: LinkedMemorySpace }) {
  const { t } = useTranslation();
  const { removing, remove } = useRemoveLinkedSpace(space.id);
  return (
    <Row
      title={space.label}
      subtitle={space.workspace}
      trailing={
        <Button
          size="sm"
          variant="quietDanger"
          busy={removing}
          onPress={remove}
          accessibilityLabel={t("memory.setup.linked.removeNamed", { name: space.label })}
        >
          {t("memory.setup.linked.remove")}
        </Button>
      }
    />
  );
}

function AddLinkedSpace() {
  const { t } = useTranslation();
  const form = useAddLinkedSpace();
  const { fields, set, ready, busy } = form;

  return (
    <View testID="memory-linked-add" className="gap-4">
      <Text size="footnote" tone="ink-2" strong accessibilityRole="header" className="px-1">
        {t("memory.setup.linked.add")}
      </Text>
      <TextField
        id="linked-label"
        label={t("memory.setup.linked.label")}
        hint={t("memory.setup.linked.labelHint")}
        value={fields.label}
        maxLength={120}
        onChange={(value) => set("label", value)}
        autoComplete="off"
      />
      <TextField
        id="linked-workspace"
        label={t("memory.setup.linked.workspace")}
        hint={t("memory.setup.linked.workspaceHint")}
        error={form.workspaceProblem}
        value={fields.workspace}
        maxLength={500}
        onChange={(value) => set("workspace", value)}
        autoComplete="off"
      />
      <SecretField
        id="linked-key"
        label={t("memory.setup.linked.key")}
        hint={t("memory.setup.linked.keyHint")}
        error={form.keyProblem}
        value={fields.key}
        maxLength={4000}
        onChange={(value) => set("key", value)}
      />
      {form.failure ? (
        <Text size="footnote" tone="danger" accessibilityRole="alert" className="px-1">
          {form.failure}
        </Text>
      ) : null}
      <Button
        testID="linked-add"
        variant="primary"
        size="lg"
        disabled={!ready}
        busy={busy}
        onPress={form.submit}
      >
        {busy ? t("memory.setup.linked.submitting") : t("memory.setup.linked.submit")}
      </Button>
    </View>
  );
}
