import type { FolderEntry } from "@novogent/api/schemas/files";
import { errorCode, fileSize, nameOf, parentOf, TEXT_EDITABLE, viewerOf } from "@novogent/core";
import {
  EDIT_LIMIT,
  useApi,
  useFileEntry,
  useFileTime,
  useFolderLabel,
  useEditing,
  useTextEdit,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { ListGroup, Row } from "@novogent/ui-native/components/list";
import { Page } from "@novogent/ui-native/components/page";
import { EmptyState, ListSkeleton, LoadError } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronUp, History, PencilLine } from "lucide-react-native";
import { type ReactNode, useState } from "react";
import { Pressable, View } from "react-native";

import { back, backTo, type Path, swap } from "@/lib/go";

import { FileActions } from "./file-actions";
import { Reader } from "./viewers";

/**
 * A text file in a plain editor. A save replaces the file without asking and offers Undo, which
 * writes the old text back; a file changed since it opened is refused rather than overwritten.
 */
function TextEditor({ path, onDone }: { path: string; onDone: () => void }) {
  const { t } = useTranslation();
  const edit = useTextEdit(path, onDone);
  const { file, text } = edit;

  if (file.isPending) return <ListSkeleton rows={4} />;
  if (file.isError)
    return <LoadError message={t("files.view.loadError")} onRetry={() => void file.refetch()} />;
  if (!file.data.editable) return <EmptyState title={t("files.view.notEditable")} />;
  return (
    <View className="gap-3">
      <Field
        testID="editor"
        label={t("files.view.editorLabel", { name: nameOf(path) })}
        error={
          edit.failed
            ? edit.changed
              ? t("files.view.changed")
              : t("files.view.saveError")
            : undefined
        }
        value={text}
        onChangeText={edit.setText}
        multiline
        autoFocus
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
      />
      <View className="flex-row flex-wrap items-center gap-2">
        <Button
          testID="editor-save"
          variant="primary"
          disabled={edit.unchanged}
          busy={edit.saving}
          onPress={edit.save}
        >
          {edit.saving ? t("files.view.saving") : t("files.view.save")}
        </Button>
        <Button testID="editor-cancel" onPress={edit.cancel}>
          {t("files.view.cancelEdit")}
        </Button>
        {edit.changed ? (
          <Button testID="editor-reload" onPress={edit.reload}>
            {t("files.view.reload")}
          </Button>
        ) : null}
      </View>
    </View>
  );
}

function FileHistory({ path }: { path: string }) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const fileTime = useFileTime();
  const history = useQuery({
    ...orpc.files.history.queryOptions({ input: { path } }),
    meta: { ownErrorState: true },
  });
  if (history.isPending) return <ListSkeleton rows={3} />;
  if (history.isError)
    return (
      <LoadError message={t("files.view.historyError")} onRetry={() => void history.refetch()} />
    );
  if (!history.data.repository) return <EmptyState title={t("files.view.noRepository")} />;
  if (history.data.commits.length === 0) return <EmptyState title={t("files.view.historyEmpty")} />;
  return (
    <ListGroup title={t("files.view.history")}>
      {history.data.commits.map((commit) => (
        <Row
          key={commit.hash}
          title={commit.subject}
          subtitle={t("files.view.commit", {
            author: commit.author,
            when: fileTime(commit.at, true),
          })}
          detail={commit.hash.slice(0, 7)}
        />
      ))}
    </ListGroup>
  );
}

/** The file's entry from its folder's listing, or the listing's loading, error and missing states. */
function WithEntry({
  path,
  children,
}: {
  path: string;
  children: (entry: FolderEntry) => ReactNode;
}) {
  const { t } = useTranslation();
  const { listing, entry } = useFileEntry(path);
  const code = listing.isError ? errorCode(listing.error) : null;
  if (listing.isPending) return <ListSkeleton rows={4} />;
  if (code === "FORBIDDEN")
    return (
      <EmptyState
        title={t("files.notGiven")}
        action={<Button onPress={() => backTo("/files")}>{t("files.title")}</Button>}
      />
    );
  if (listing.isError && code !== "NOT_FOUND")
    return (
      <LoadError
        message={code === "SERVICE_UNAVAILABLE" ? t("files.noFolder") : t("files.view.loadError")}
        onRetry={() => void listing.refetch()}
      />
    );
  if (!entry)
    return (
      <EmptyState
        title={t("files.view.missing")}
        action={<Button onPress={() => backTo("/files")}>{t("files.title")}</Button>}
      />
    );
  return children(entry);
}

/** A working-folder file's reader alone, for the sheet over a chat. */
export function FileReader({ path }: { path: string }) {
  return <WithEntry path={path}>{(entry) => <Reader key={path} file={entry} />}</WithEntry>;
}

const folderAddress = (folder: string): Path =>
  folder ? `/files?path=${encodeURIComponent(folder)}` : "/files";

/** Size, last change and folder of a file, the folder a link to it. */
function FileFacts({ entry }: { entry: FolderEntry }) {
  const { t, i18n } = useTranslation();
  const fileTime = useFileTime();
  const folderLabel = useFolderLabel();
  const parent = parentOf(entry.path);
  const facts = [
    entry.size !== null ? fileSize(entry.size, i18n.language) : null,
    entry.at !== null ? t("files.changed", { when: fileTime(entry.at) }) : null,
  ].filter(Boolean);
  return (
    <View className="-mt-3 flex-row flex-wrap items-center gap-x-2 px-1">
      <Text size="footnote" tone="ink-2">
        {facts.join(" · ")}
      </Text>
      <Pressable
        testID="file-folder"
        accessibilityRole="link"
        onPress={() => backTo(folderAddress(parent))}
        className="min-h-11 justify-center active:opacity-60"
      >
        <Text size="footnote" strong>
          {t("files.view.inFolder", { folder: folderLabel(parent) })}
        </Text>
      </Pressable>
    </View>
  );
}

/**
 * One file of the working folder: its reader, its facts, the ways to open it elsewhere, an editor
 * for text and, kept in git, its history. The bar steps to the folder's previous and next file.
 */
export function FileView({ path }: { path: string }) {
  const { t } = useTranslation();
  const [showHistory, setShowHistory] = useState(false);
  const [editing, setEditing] = useEditing(path);
  const { previous, next } = useFileEntry(path);
  const name = nameOf(path);
  // The next file replaces this one, so Back still leads to where the first file was opened.
  const step = (entry: FolderEntry) => swap(`/files/view?path=${encodeURIComponent(entry.path)}`);

  return (
    <Page
      title={name}
      onBack={() => back(folderAddress(parentOf(path)))}
      actions={
        <>
          {previous ? (
            <IconButton
              testID="previous-file"
              variant="raised"
              icon={ChevronUp}
              label={t("files.view.previousFile", { name: previous.name })}
              onPress={() => step(previous)}
            />
          ) : null}
          {next ? (
            <IconButton
              testID="next-file"
              variant="raised"
              icon={ChevronDown}
              label={t("files.view.nextFile", { name: next.name })}
              onPress={() => step(next)}
            />
          ) : null}
        </>
      }
    >
      <WithEntry path={path}>
        {(entry) => (
          <>
            <FileFacts entry={entry} />
            {editing ? (
              <TextEditor path={path} onDone={() => setEditing(false)} />
            ) : (
              <>
                <Reader key={path} file={entry} />
                <FileActions file={entry}>
                  {TEXT_EDITABLE.has(viewerOf(name)) && (entry.size ?? 0) <= EDIT_LIMIT ? (
                    <Button testID="edit" icon={PencilLine} onPress={() => setEditing(true)}>
                      {t("files.view.edit")}
                    </Button>
                  ) : null}
                  <Button
                    testID="history"
                    icon={History}
                    accessibilityState={{ expanded: showHistory }}
                    onPress={() => setShowHistory((open) => !open)}
                  >
                    {t("files.view.history")}
                  </Button>
                </FileActions>
              </>
            )}
            {showHistory ? <FileHistory path={path} /> : null}
          </>
        )}
      </WithEntry>
    </Page>
  );
}
