import type { LinkedMemorySpace } from "@novogent/api/schemas/memory";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { ORPCError } from "@orpc/client";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { ListGroup, Row } from "@/components/settings/list";
import { client, orpc } from "@/utils/orpc";

import { useMemoryService } from "./use-memory-service";

type Problem = "keyRefused" | "conflict" | "notReachable" | "failed" | null;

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
  const queryClient = useQueryClient();
  const [removing, setRemoving] = useState(false);
  const remove = async () => {
    setRemoving(true);
    try {
      await client.memory.removeLinkedSpace({ id: space.id });
      toast(t("memory.setup.linked.removed"));
      await queryClient.invalidateQueries({ queryKey: orpc.memory.service.key() });
    } catch {
      toast.error(t("memory.setup.linked.removeFailed"));
    }
    setRemoving(false);
  };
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
          onClick={() => void remove()}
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
  const queryClient = useQueryClient();
  const [label, setLabel] = useState("");
  const [workspace, setWorkspace] = useState("");
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem>(null);
  const ready =
    label.trim().length > 0 && workspace.trim().length > 0 && key.trim().length > 0 && !busy;

  const submit = async () => {
    if (!ready) return;
    setBusy(true);
    setProblem(null);
    try {
      await client.memory.addLinkedSpace({
        label: label.trim(),
        workspace: workspace.trim(),
        key: key.trim(),
      });
      setLabel("");
      setWorkspace("");
      setKey("");
      toast.success(t("memory.setup.linked.added"));
      await queryClient.invalidateQueries({ queryKey: orpc.memory.service.key() });
    } catch (error) {
      setProblem(
        error instanceof ORPCError && error.code === "MEMORY_KEY_REFUSED"
          ? "keyRefused"
          : error instanceof ORPCError && error.code === "MEMORY_SPACE_CONFLICT"
            ? "conflict"
            : error instanceof ORPCError && error.code === "MEMORY_NOT_REACHABLE"
              ? "notReachable"
              : "failed",
      );
    }
    setBusy(false);
  };

  return (
    <form
      id="memory-linked-add"
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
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
            value={label}
            maxLength={120}
            onChange={(event) => {
              setLabel(event.target.value);
              setProblem(null);
            }}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
          />
        )}
      </Field>
      <Field
        label={t("memory.setup.linked.workspace")}
        hint={t("memory.setup.linked.workspaceHint")}
        error={problem === "conflict" ? t("memory.setup.linked.conflict") : null}
      >
        {({ id, describedBy, invalid }) => (
          <Input
            id={id}
            autoComplete="off"
            spellCheck={false}
            value={workspace}
            maxLength={500}
            onChange={(event) => {
              setWorkspace(event.target.value);
              setProblem(null);
            }}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
          />
        )}
      </Field>
      <Field
        label={t("memory.setup.linked.key")}
        hint={t("memory.setup.linked.keyHint")}
        error={problem === "keyRefused" ? t("memory.setup.linked.keyRefused") : null}
      >
        {({ id, describedBy, invalid }) => (
          <Input
            id={id}
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={key}
            maxLength={4000}
            onChange={(event) => {
              setKey(event.target.value);
              setProblem(null);
            }}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
          />
        )}
      </Field>
      {problem === "notReachable" || problem === "failed" ? (
        <p role="alert" className="px-4 text-footnote text-danger">
          {problem === "notReachable"
            ? t("memory.setup.linked.notReachable")
            : t("memory.setup.linked.failed")}
        </p>
      ) : null}
      <Button variant="primary" size="lg" type="submit" disabled={!ready} busy={busy}>
        {busy ? t("memory.setup.linked.submitting") : t("memory.setup.linked.submit")}
      </Button>
    </form>
  );
}
