import { createWorkspaceSchema } from "@novogent/api/schemas/workspaces";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { Spinner } from "@novogent/ui/components/spinner";
import { useMutation, useQuery } from "@tanstack/react-query";
import { PanelsTopLeft, Plus, RefreshCw } from "lucide-react";
import { useRef, useState } from "react";

import { ListSkeleton, LoadError, Notice } from "@/components/states";
import { openWorkspace } from "@/lib/desktop";
import { client, orpc } from "@/utils/orpc";

import { ListGroup, Row, Tile } from "./list";

export function Workspaces() {
  const { t } = useTranslation();
  const list = useQuery({
    ...orpc.workspaces.list.queryOptions(),
    meta: { ownErrorState: true },
    networkMode: "always",
    retry: false,
  });
  const refresh = () => list.refetch();
  const input = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [invalidName, setInvalidName] = useState(false);
  const create = useMutation(
    orpc.workspaces.create.mutationOptions({
      retry: false,
      networkMode: "always",
      onSuccess: () => setName(""),
      onSettled: refresh,
    }),
  );
  const open = useMutation({
    retry: false,
    networkMode: "always",
    // The address can carry a setup code. Keep it out of the mutation cache.
    mutationFn: async (id: string) => {
      const { url } = await client.workspaces.open({ id });
      await openWorkspace(url);
    },
    onError: refresh,
  });

  if (list.data === null) return null;
  if (list.isPending) return <ListSkeleton rows={2} />;
  if (!list.data) {
    return <LoadError message={t("settings.workspaces.loadFailed")} onRetry={refresh} />;
  }
  return (
    <section id="workspaces" className="scroll-mt-20 space-y-3">
      <ListGroup
        title={t("settings.workspaces.title")}
        aside={
          <IconButton
            size="sm"
            label={t("settings.workspaces.refresh")}
            disabled={list.isFetching}
            onClick={() => void refresh()}
          >
            <RefreshCw aria-hidden />
          </IconButton>
        }
      >
        <li className="px-4 py-3">
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (create.isPending || list.isError) return;
              const parsed = createWorkspaceSchema.safeParse({ name });
              if (!parsed.success) {
                setInvalidName(true);
                input.current?.focus();
                return;
              }
              create.mutate(parsed.data);
            }}
          >
            <Field
              id="workspace-name"
              label={t("settings.workspaces.name")}
              hint={t("settings.workspaces.hint")}
              error={invalidName ? t("settings.workspaces.invalid") : null}
            >
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  ref={input}
                  name="workspace-name"
                  autoComplete="off"
                  value={name}
                  readOnly={create.isPending}
                  aria-describedby={describedBy}
                  aria-invalid={invalid || undefined}
                  onChange={(event) => {
                    setName(event.target.value);
                    setInvalidName(false);
                    if (!create.isIdle) create.reset();
                  }}
                />
              )}
            </Field>
            <Button
              id="create-workspace"
              type="submit"
              size="lg"
              variant="primary"
              aria-busy={create.isPending}
              aria-disabled={create.isPending || list.isError}
              icon={create.isPending ? <Spinner /> : <Plus aria-hidden />}
            >
              {t("settings.workspaces.create")}
            </Button>
            <p role="status" className="text-footnote break-words text-ink-2 empty:sr-only">
              {create.isPending
                ? t("settings.workspaces.creating")
                : create.isSuccess
                  ? t("settings.workspaces.created", { name: create.data.name })
                  : null}
            </p>
            {create.isError ? (
              <Notice tone="danger">{t("settings.workspaces.createFailed")}</Notice>
            ) : null}
          </form>
        </li>
        {!list.isError && list.data.length === 0 ? (
          <Row title={t("settings.workspaces.empty")} wrap />
        ) : null}
        {list.data.map((workspace) => {
          const opening = open.isPending && open.variables === workspace.id;
          return (
            <Row
              key={workspace.id}
              icon={
                <Tile>
                  <PanelsTopLeft />
                </Tile>
              }
              title={workspace.name}
              wrap
              subtitle={
                !workspace.available ? (
                  t("settings.workspaces.unavailable")
                ) : open.isError && open.variables === workspace.id ? (
                  <span role="alert">{t("settings.workspaces.openFailed")}</span>
                ) : null
              }
              trailing={
                <Button
                  size="sm"
                  aria-label={t("settings.workspaces.openNamed", { name: workspace.name })}
                  disabled={!workspace.available}
                  aria-busy={opening}
                  aria-disabled={workspace.available ? open.isPending : undefined}
                  icon={opening ? <Spinner /> : null}
                  onClick={() => {
                    if (!open.isPending) open.mutate(workspace.id);
                  }}
                >
                  {t("settings.workspaces.open")}
                </Button>
              }
            />
          );
        })}
      </ListGroup>
      {list.isError ? <Notice tone="danger">{t("settings.workspaces.loadFailed")}</Notice> : null}
    </section>
  );
}
