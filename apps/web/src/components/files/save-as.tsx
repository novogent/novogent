import type { SaveFormat } from "@novogent/api/schemas/documents";
import {
  type SavedText,
  useAccessStatus,
  useDocuments,
  useSaveDocument,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { buttonVariants, iconButtonVariants } from "@novogent/ui/components/button";
import { Spinner } from "@novogent/ui/components/spinner";
import { FileDown, FileText, Settings2 } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/shell/menu";
import { saveFile } from "@/lib/save-file";

import { DocumentsSetup } from "./documents-setup";

/**
 * The menu rows that save a text as Word or PDF, and the set-up sheet one of them opens, to put
 * beside the menu. Null where there is nothing to offer: a format the server cannot
 * write shows only to an owner, as its set-up.
 */
export function useSaveAs(
  source: SavedText | null,
): { items: ReactNode; sheet: ReactNode; busy: boolean } | null {
  const { t } = useTranslation();
  const { owner } = useAccessStatus();
  const documents = useDocuments(source !== null);
  const save = useSaveDocument((file) => saveFile(file, file.name));
  const [setup, setSetup] = useState(false);
  const state = documents.data;
  if (!source || !state) return null;
  const formats: SaveFormat[] = state.word ? (state.drawing ? ["docx", "pdf"] : ["docx"]) : [];
  const lacking = owner && formats.length < 2;
  if (formats.length === 0 && !lacking) return null;
  return {
    busy: save.isPending,
    items: (
      <>
        {formats.map((format) => (
          <MenuItem
            key={format}
            data-save-as={format}
            icon={format === "docx" ? <FileText aria-hidden /> : <FileDown aria-hidden />}
            disabled={save.isPending}
            onClick={() => save.mutate({ ...source, format })}
          >
            {t(`files.saveAs.${format}`)}
          </MenuItem>
        ))}
        {lacking ? (
          <MenuItem
            data-save-as="set-up"
            icon={<Settings2 aria-hidden />}
            onClick={() => setSetup(true)}
          >
            {t("files.saveAs.setUp")}
          </MenuItem>
        ) : null}
      </>
    ),
    sheet: <DocumentsSetup open={setup} onOpenChange={setSetup} />,
  };
}

/** Saves a report, a result or a Markdown file as a Word or PDF file on the person's device. */
export function SaveAs({
  source,
  look = "button",
  size,
}: {
  /** Null for what is not a text, which offers nothing. */
  source: SavedText | null;
  look?: "button" | "icon";
  size?: "sm";
}) {
  const { t } = useTranslation();
  const saving = useSaveAs(source);
  if (!saving) return null;
  const label = t("files.saveAs.label");
  const icon = saving.busy ? <Spinner /> : <FileDown aria-hidden strokeWidth={1.85} />;
  return (
    <>
      <Menu>
        <MenuTrigger
          data-action="save-as"
          aria-busy={saving.busy || undefined}
          aria-label={look === "icon" ? label : undefined}
          title={look === "icon" ? label : undefined}
          className={look === "icon" ? iconButtonVariants({ size }) : buttonVariants({ size })}
        >
          {icon}
          {look === "icon" ? null : label}
        </MenuTrigger>
        <MenuContent align="end">{saving.items}</MenuContent>
      </Menu>
      {saving.sheet}
    </>
  );
}
