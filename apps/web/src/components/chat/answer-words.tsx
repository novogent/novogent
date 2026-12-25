import { fileCategory } from "@novogent/api/schemas/file-kinds";
import { CARD_ANSWER_MAX } from "@novogent/api/schemas/hub";
import { withFiles, type AnswerFile } from "@novogent/core";
import type { ComingFile, FieldFiles } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui/components/button";
import { Textarea } from "@novogent/ui/components/field";
import { Spinner } from "@novogent/ui/components/spinner";
import { cn } from "@novogent/ui/lib/utils";
import { Paperclip, RotateCw, X } from "lucide-react";
import { useRef, useState, type ComponentProps, type DragEvent } from "react";

import { FILE_ICONS } from "@/components/files/icons";
import { useShell } from "@/components/shell/shell-context";

/**
 * The field for an answer in a person's own words. A picture or another file goes with it pasted,
 * dropped or picked, for whoever may give Bots files; the answer names each one's path.
 */
export function AnswerWords({
  value,
  files,
  disabled,
  onValue,
  className,
  ...field
}: Omit<ComponentProps<typeof Textarea>, "value" | "onChange" | "maxLength"> & {
  value: string;
  files: FieldFiles;
  onValue: (value: string) => void;
}) {
  const { t } = useTranslation();
  // The server takes files into the attachments from whoever gives some Bot work.
  const gives = useShell().roster.rows.some((row) => row.can.assign);
  const picker = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const takes = gives && !disabled;
  const dragged = (event: DragEvent) => takes && event.dataTransfer.types.includes("Files");
  const paths = files.given.map(({ path }) => path);
  return (
    <div
      className="flex min-w-0 flex-1 flex-col gap-2"
      onDragOver={(event) => {
        if (!dragged(event)) return;
        // The chat behind this field takes files too; here they belong to the answer.
        event.preventDefault();
        event.stopPropagation();
        setOver(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={(event) => {
        setOver(false);
        if (!dragged(event)) return;
        event.preventDefault();
        event.stopPropagation();
        files.attach([...event.dataTransfer.files]);
      }}
    >
      <Textarea
        {...field}
        value={value}
        disabled={disabled}
        maxLength={Math.max(0, CARD_ANSWER_MAX - withFiles(" ", paths).length)}
        onChange={(event) => onValue(event.target.value)}
        onPaste={(event) => {
          const pasted = [...event.clipboardData.files];
          if (!takes || pasted.length === 0) return;
          event.preventDefault();
          files.attach(pasted);
        }}
        className={cn(className, over && "ring-2 ring-focus-ring")}
      />
      {gives ? (
        <div className="flex flex-wrap items-center gap-2">
          <IconButton
            variant="filled"
            data-answer-attach
            label={t("asks.files.attach")}
            disabled={disabled}
            onClick={() => picker.current?.click()}
          >
            <Paperclip aria-hidden strokeWidth={1.8} />
          </IconButton>
          <input
            ref={picker}
            type="file"
            multiple
            hidden
            onChange={(event) => {
              files.attach([...(event.target.files ?? [])]);
              event.target.value = "";
            }}
          />
          {files.given.map((file) => (
            <FileChip
              key={file.path}
              file={file}
              name={file.name}
              files={files}
              disabled={disabled}
            />
          ))}
          {files.coming.map((file) => (
            <FileChip
              key={file.key}
              file={file}
              name={file.file.name}
              files={files}
              disabled={disabled}
            />
          ))}
        </div>
      ) : null}
      {files.coming.some(({ failed }) => failed) ? (
        <p role="alert" className="text-footnote text-pretty text-danger">
          {t("asks.files.failed")}
        </p>
      ) : null}
    </div>
  );
}

const PART =
  "grid h-11 w-10 flex-none place-items-center rounded-full text-ink-2 outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50";

function FileChip({
  file,
  name,
  files,
  disabled,
}: {
  file: AnswerFile | ComingFile;
  name: string;
  files: FieldFiles;
  disabled: boolean | undefined;
}) {
  const { t } = useTranslation();
  const Icon = FILE_ICONS[fileCategory(name)];
  const coming = "key" in file ? file : null;
  const failed = coming?.failed === true;
  return (
    <span
      data-answer-file={coming ? (failed ? "failed" : "uploading") : "given"}
      aria-busy={(coming !== null && !failed) || undefined}
      className="flex h-11 max-w-full min-w-0 animate-pop items-center gap-2 rounded-full bg-fill-2 ps-3.5"
    >
      {coming && !failed ? (
        <Spinner className="size-4 flex-none" />
      ) : (
        <Icon
          aria-hidden
          strokeWidth={1.8}
          className={cn("size-4 flex-none", failed ? "text-danger" : "text-ink-2")}
        />
      )}
      <span className="min-w-0 flex-1 truncate text-footnote compact:text-subhead">{name}</span>
      <span className="flex flex-none">
        {coming && failed ? (
          <button
            type="button"
            disabled={disabled}
            aria-label={t("asks.files.retry", { name })}
            title={t("asks.files.retry", { name })}
            onClick={() => files.retry(coming.key)}
            className={PART}
          >
            <RotateCw aria-hidden className="size-3.5" strokeWidth={2} />
          </button>
        ) : null}
        <button
          type="button"
          disabled={disabled}
          aria-label={t("shell.give.detach", { name })}
          title={t("shell.give.detach", { name })}
          onClick={() => files.remove(file)}
          className={PART}
        >
          <X aria-hidden className="size-3.5" strokeWidth={2} />
        </button>
      </span>
    </span>
  );
}
