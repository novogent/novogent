import {
  ATTACHMENTS_FOLDER,
  UPLOAD_CHUNK_BYTES,
  UPLOAD_MAX_BYTES,
} from "@novogent/api/schemas/files";
import { useTranslation } from "@novogent/i18n";
import { useEffect, useRef, useState } from "react";

import { uploadFile, type AnswerFile } from "../index.ts";
import { useApi } from "./api.ts";
import type { Written } from "./kept-answers.ts";

/** A file on its way into an answer, or one that did not get there. */
export interface ComingFile {
  key: string;
  file: File;
  failed: boolean;
}

/** The files of one answer field. */
export interface FieldFiles {
  given: readonly AnswerFile[];
  coming: readonly ComingFile[];
  attach: (files: readonly File[]) => void;
  retry: (key: string) => void;
  /** Takes away a file by its path once it landed, by its key before. */
  remove: (file: AnswerFile | ComingFile) => void;
}

/**
 * The files given with an answer. Each uploads into the working folder's attachments as soon as it
 * is given, so an answer kept on this device keeps them too. One that fails says so and holds
 * nothing up: the words go without it.
 */
export function useAnswerFiles(
  written: Written,
  change: (next: (written: Written) => Written) => void,
): { of: (field: string) => FieldFiles; uploading: boolean } {
  const { t } = useTranslation();
  const { client, tell } = useApi();
  const [coming, setComing] = useState<(ComingFile & { field: string })[]>([]);
  const uploads = useRef(new Map<string, AbortController>());
  const keys = useRef(0);
  useEffect(() => {
    const running = uploads.current;
    return () => {
      for (const upload of running.values()) upload.abort();
    };
  }, []);

  const drop = (key: string) => {
    uploads.current.get(key)?.abort();
    uploads.current.delete(key);
    setComing((all) => all.filter((each) => each.key !== key));
  };
  const upload = async (field: string, key: string, file: File) => {
    const controller = new AbortController();
    uploads.current.set(key, controller);
    try {
      const { path } = await uploadFile({
        client,
        file,
        parent: ATTACHMENTS_FOLDER,
        name: file.name,
        chunkBytes: UPLOAD_CHUNK_BYTES,
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      change((was) => ({
        ...was,
        files: { ...was.files, [field]: [...(was.files[field] ?? []), { name: file.name, path }] },
      }));
      drop(key);
    } catch {
      if (controller.signal.aborted) return;
      setComing((all) => all.map((each) => (each.key === key ? { ...each, failed: true } : each)));
    }
  };

  return {
    uploading: coming.some(({ failed }) => !failed),
    of: (field) => ({
      given: written.files[field] ?? [],
      coming: coming.filter((each) => each.field === field),
      attach: (files) => {
        const tooLarge = files.find(({ size }) => size > UPLOAD_MAX_BYTES);
        if (tooLarge)
          tell({ tone: "error", text: t("files.uploads.tooBig", { name: tooLarge.name }) });
        for (const file of files.filter(({ size }) => size <= UPLOAD_MAX_BYTES)) {
          keys.current += 1;
          const key = `file-${keys.current}`;
          setComing((all) => [...all, { key, file, failed: false, field }]);
          void upload(field, key, file);
        }
      },
      retry: (key) => {
        const again = coming.find((each) => each.key === key);
        if (!again) return;
        setComing((all) =>
          all.map((each) => (each.key === key ? { ...each, failed: false } : each)),
        );
        void upload(field, key, again.file);
      },
      remove: (file) => {
        if ("key" in file) return drop(file.key);
        change((was) => ({
          ...was,
          files: {
            ...was.files,
            [field]: (was.files[field] ?? []).filter(({ path }) => path !== file.path),
          },
        }));
      },
    }),
  };
}
