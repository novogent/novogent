import { filePageAddress, nameOf, viewerOf } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import {
  Button,
  buttonVariants,
  IconButton,
  iconButtonVariants,
} from "@novogent/ui/components/button";
import { Spinner } from "@novogent/ui/components/spinner";
import { useMutation } from "@tanstack/react-query";
import {
  AppWindow,
  ArrowDownToLine,
  Check,
  FolderOpen,
  Link2,
  PackageOpen,
  SquareArrowOutUpRight,
  SquareMousePointer,
  type LucideIcon,
} from "lucide-react";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { toast } from "sonner";

import { useCopy } from "@/components/chat/use-copy";
import { MenuItem } from "@/components/shell/menu";
import { openOnComputer, type OpenFileRequest } from "@/lib/desktop";
import { client } from "@/utils/orpc";

import { useFileArchives } from "./archives";
import { fileUrl, useDownload } from "./shared";

/** A file as the folder listed it: what opening it on this computer checks the copy against. */
export interface ListedFile {
  path: string;
  size: number | null;
  at: number | null;
}

// Viewers whose file the server's file route shows in a browser tab rather than saving it.
const IN_A_TAB = new Set(["pdf", "image", "svg", "audio", "video", "markdown", "csv", "html"]);
const TEXT_IN_A_TAB = new Set(["json", "code", "text"]);

/** True for a viewer whose file a browser tab can show from the server's file route. */
export const opensInTab = (viewer: string) => IN_A_TAB.has(viewer) || TEXT_IN_A_TAB.has(viewer);

/**
 * A button of the file's action row, or a round icon button with its words as its name. `busy`
 * shows a spinner in place of the icon; the caller decides what it disables meanwhile.
 */
export function ActionPill({
  icon: Icon,
  label,
  busy = false,
  compact,
  primary,
  ...props
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-label" | "title"> & {
  icon: LucideIcon;
  label: string;
  busy?: boolean;
  compact?: boolean;
  primary?: boolean;
}) {
  const icon = busy ? <Spinner /> : <Icon aria-hidden strokeWidth={2} />;
  if (compact)
    return (
      <IconButton
        label={label}
        variant={primary ? "primary" : "filled"}
        aria-busy={busy || undefined}
        {...props}
      >
        {icon}
      </IconButton>
    );
  return (
    <Button
      variant={primary ? "primary" : "secondary"}
      icon={icon}
      aria-busy={busy || undefined}
      {...props}
    >
      {label}
    </Button>
  );
}

export function DownloadButton({
  path,
  primary,
  compact,
}: {
  path: string;
  primary?: boolean;
  compact?: boolean;
}) {
  const { t } = useTranslation();
  const download = useDownload();
  return (
    <ActionPill
      data-action="download"
      icon={ArrowDownToLine}
      label={t("files.download")}
      busy={download.isPending}
      disabled={download.isPending}
      primary={primary}
      compact={compact}
      onClick={() => download.mutate(path)}
    />
  );
}

/** Unpacks a zip into a folder beside it, for one that is open. */
export function UnpackButton({ path }: { path: string }) {
  const { t } = useTranslation();
  const { unpack } = useFileArchives();
  return (
    <ActionPill
      data-action="unpack"
      icon={PackageOpen}
      label={t("files.archive.unpack")}
      busy={unpack.isPending}
      disabled={unpack.isPending}
      onClick={() => unpack.mutate(path)}
    />
  );
}

/**
 * Opens a file on this computer through the desktop app: the real file when the server runs here,
 * otherwise a read-only copy, which a toast names so nobody expects an edit to reach the company.
 */
export function useOpenOnComputer() {
  const { t } = useTranslation();
  return useMutation({
    mutationFn: async ({ file, how }: { file: ListedFile; how: OpenFileRequest["how"] }) => {
      if (!openOnComputer) throw new Error("not in the desktop app");
      const serverPath = await client.files.locate({ path: file.path }).then(
        (found) => found.absolute,
        () => null,
      );
      return openOnComputer({
        path: file.path,
        size: file.size ?? 0,
        at: file.at,
        serverPath,
        how,
      });
    },
    onSuccess: (result, { file, how }) => {
      const name = nameOf(file.path);
      if (result.ok) {
        if (result.where === "copy" && how !== "reveal") toast(t("files.open.copy", { name }));
        return;
      }
      if (result.problem === "cancelled") return;
      const said = {
        unsafe: t("files.open.unsafe", { name }),
        download: t("files.open.download", { name }),
        "no-app": t("files.open.noApp", { name }),
        failed: t("files.open.failed", { name }),
      }[result.problem];
      toast.error(said);
    },
    onError: (_error, { file }) => toast.error(t("files.open.failed", { name: nameOf(file.path) })),
  });
}

/**
 * A file's menu items that open it on this computer, for the desktop app: in its own app and in the
 * file manager, and with `choose` with another program. `open` is the menu owner's, so a pick
 * outlives the menu closing.
 */
export function OpenOnComputerItems({
  file,
  open,
  choose = false,
}: {
  file: ListedFile;
  open: ReturnType<typeof useOpenOnComputer>;
  choose?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <>
      <MenuItem
        data-action="open-here"
        icon={<AppWindow aria-hidden />}
        onClick={() => open.mutate({ file, how: "open" })}
      >
        {t("files.open.here")}
      </MenuItem>
      <MenuItem
        data-action="reveal"
        icon={<FolderOpen aria-hidden />}
        onClick={() => open.mutate({ file, how: "reveal" })}
      >
        {t("files.open.reveal")}
      </MenuItem>
      {choose ? (
        <MenuItem
          data-action="open-with"
          icon={<SquareMousePointer aria-hidden />}
          onClick={() => open.mutate({ file, how: "choose" })}
        >
          {t("files.open.choose")}
        </MenuItem>
      ) : null}
    </>
  );
}

/**
 * The ways to open a file outside this page. In the desktop app: in its own app, in the file
 * manager and with another program; in a browser: a new tab for what a browser shows.
 */
export function OpenButtons({ file, compact }: { file: ListedFile; compact?: boolean }) {
  const { t } = useTranslation();
  const open = useOpenOnComputer();
  const busy = (how: OpenFileRequest["how"]) => open.isPending && open.variables?.how === how;
  if (openOnComputer)
    return (
      <>
        <ActionPill
          data-action="open-here"
          icon={AppWindow}
          label={t("files.open.here")}
          compact={compact}
          busy={busy("open")}
          disabled={open.isPending}
          onClick={() => open.mutate({ file, how: "open" })}
        />
        <ActionPill
          data-action="reveal"
          icon={FolderOpen}
          label={t("files.open.reveal")}
          compact={compact}
          busy={busy("reveal")}
          disabled={open.isPending}
          onClick={() => open.mutate({ file, how: "reveal" })}
        />
        <ActionPill
          data-action="open-with"
          icon={SquareMousePointer}
          label={t("files.open.choose")}
          compact={compact}
          busy={busy("choose")}
          disabled={open.isPending}
          onClick={() => open.mutate({ file, how: "choose" })}
        />
      </>
    );
  if (!opensInTab(viewerOf(nameOf(file.path)))) return null;
  return (
    <a
      href={fileUrl(file.path)}
      target="_blank"
      rel="noopener noreferrer"
      data-action="new-tab"
      aria-label={compact ? t("files.open.newTab") : undefined}
      title={compact ? t("files.open.newTab") : undefined}
      className={compact ? iconButtonVariants({ variant: "filled" }) : buttonVariants()}
    >
      <SquareArrowOutUpRight aria-hidden strokeWidth={2} />
      {compact ? null : t("files.open.newTab")}
    </a>
  );
}

/** Copies the address of the file's page, for a teammate signed in to the same company. */
export function CopyLinkButton({ path, compact }: { path: string; compact?: boolean }) {
  const { t } = useTranslation();
  const { copied, copy } = useCopy();
  const label = copied ? t("files.open.copied") : t("files.open.copyLink");
  return (
    <ActionPill
      data-action="copy-link"
      icon={copied ? Check : Link2}
      label={label}
      compact={compact}
      onClick={() => void copy(filePageAddress(window.location.origin, path))}
    />
  );
}

/** A file's way out of this page: download, open elsewhere and copy its link. */
export function FileActions({
  file,
  compact,
  children,
}: {
  file: ListedFile;
  compact?: boolean;
  /** Actions of the page itself (edit, history), shown before the ways out. */
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {children}
      <DownloadButton path={file.path} compact={compact} />
      <OpenButtons file={file} compact={compact} />
      <CopyLinkButton path={file.path} compact={compact} />
    </div>
  );
}
