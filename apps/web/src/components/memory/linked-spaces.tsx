import type { LinkedMemorySpace } from "@novogent/api/schemas/memory";
import { useAddLinkedSpace, useRemoveLinkedSpace } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";

import { ListGroup, Row } from "@/components/settings/list";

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
    <section aria-labelledby="memory-linked" className="space-y-5">
      <div id="memory-linked" className="space-y-2">
        <ListGroup title={t("memory.setup.linked.title")} footer={t("memory.setup.linked.footer")}>
          {spaces.length === 0 ? (
            <li className="px-4 py-3 text-footnote text-pretty text-ink-2">
              {t("memory.setup.linked.empty")}
            </li>
          ) : (
            spaces.map((space) => <LinkedRow key={space.id} space={space} />)
          )}
        </ListGroup>
      </div>
      <AddLinkedSpace />
    </section>
  );
}

function LinkedRow({ space }: { space: LinkedMemorySpace }) {
  const { t } = useTranslation();
  const { removing, remove } = useRemoveLinkedSpace(space.id);
  return (
    <Row
      title={space.label}
      subtitle={space.workspace}
      wrap
      trailing={
        <Button
          variant="quietDanger"
          size="md"
          busy={removing}
          onClick={remove}
          aria-label={t("memory.setup.linked.removeNamed", { name: space.label })}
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
    <form
      id="memory-linked-add"
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        form.submit();
      }}
    >
      <h2 className="px-4 text-footnote font-semibold text-ink-2">
        {t("memory.setup.linked.add")}
      </h2>
      <Field label={t("memory.setup.linked.label")} hint={t("memory.setup.linked.labelHint")}>
        {({ id, describedBy, invalid }) => (
          <Input
            id={id}
            autoComplete="off"
            spellCheck={false}
            value={fields.label}
            maxLength={120}
            onChange={(event) => set("label", event.target.value)}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
          />
        )}
      </Field>
      <Field
        label={t("memory.setup.linked.workspace")}
        hint={t("memory.setup.linked.workspaceHint")}
        error={form.workspaceProblem}
      >
        {({ id, describedBy, invalid }) => (
          <Input
            id={id}
            autoComplete="off"
            spellCheck={false}
            value={fields.workspace}
            maxLength={500}
            onChange={(event) => set("workspace", event.target.value)}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
          />
        )}
      </Field>
      <Field
        label={t("memory.setup.linked.key")}
        hint={t("memory.setup.linked.keyHint")}
        error={form.keyProblem}
      >
        {({ id, describedBy, invalid }) => (
          <Input
            id={id}
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={fields.key}
            maxLength={4000}
            onChange={(event) => set("key", event.target.value)}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
          />
        )}
      </Field>
      {form.failure ? (
        <p role="alert" className="px-4 text-footnote text-danger">
          {form.failure}
        </p>
      ) : null}
      <Button variant="primary" size="lg" type="submit" disabled={!ready} busy={busy}>
        {busy ? t("memory.setup.linked.submitting") : t("memory.setup.linked.submit")}
      </Button>
    </form>
  );
}
