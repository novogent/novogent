import { type OlderMessages, workingOn, siteOf, type TimelineEntry } from "@novogent/core";
import { useComputerStatus } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Link, useNavigate } from "@tanstack/react-router";
import { ExternalLink, FilePen, FileText, Monitor } from "lucide-react";
import { lazy, Suspense, useMemo } from "react";

import { ComputerPreview } from "@/components/computer/preview";
import { PAGE_VIEWER } from "@/components/computer/screen-stream";

import { openBeside, type PanelFile } from "./panel-file";

// Loads with the tab, so the chat keeps its bytes.
const FollowingBrief = lazy(() =>
  import("@/components/following/following-brief").then((module) => ({
    default: module.FollowingBrief,
  })),
);

const heading = "px-1 pb-1.5 text-footnote font-semibold text-ink-2";
const row =
  "flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-start text-subhead text-ink-2 transition-colors duration-100 hover:bg-fill-1 hover:text-ink";

/**
 * What the Bot works on, beside its chat: its computer's screen while it is on, the last web page
 * its browser opened, what it follows between chats and the files it changed or handed over in this
 * chat, newest first. A file opens in the panel's reader; a modified click on a working-folder file still opens the Files page.
 */
export function WorkPanel({
  botId,
  name,
  entries,
  older,
  hidden,
  onFile,
}: {
  botId: string;
  name: string;
  entries: TimelineEntry[];
  /** Reads every message before the loaded ones; null once the chat is read to its start. */
  older: OlderMessages | null;
  /** The panel reads a file over this tab, so the screen is not watched meanwhile. */
  hidden: boolean;
  onFile: (file: PanelFile) => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const working = useMemo(() => workingOn(entries), [entries]);
  const screen = useComputerStatus(botId, PAGE_VIEWER, 5000, !hidden).data;
  const live = screen?.availability === "available" && screen.running;
  return (
    <div className="flex flex-col gap-5 px-3 pt-1">
      <section aria-labelledby="work-screen">
        <h3 id="work-screen" className={heading}>
          {t("chat.workingOn.screen")}
        </h3>
        {live ? (
          <ComputerPreview
            botId={botId}
            name={name}
            status={screen}
            tag={screen.control === "bot" ? t("computer.live.live") : t("computer.state.you")}
            onOpen={() =>
              void navigate({
                to: "/bots/$botId/computer",
                params: { botId },
                search: { watch: true },
              })
            }
          />
        ) : (
          <Link to="/bots/$botId/computer" params={{ botId }} data-work="computer" className={row}>
            <Monitor aria-hidden className="size-4 flex-none" strokeWidth={1.85} />
            <span className="min-w-0 flex-1">
              {screen?.availability === "available"
                ? t("chat.workingOn.screenOff", { name })
                : t("chat.workingOn.noScreen", { name })}
            </span>
          </Link>
        )}
      </section>
      <section aria-labelledby="work-page">
        <h3 id="work-page" className={heading}>
          {t("chat.workingOn.page")}
        </h3>
        {working.page ? (
          <a
            href={working.page}
            target="_blank"
            rel="noopener noreferrer nofollow"
            data-work="page"
            className={row}
          >
            <ExternalLink aria-hidden className="size-4 flex-none text-accent" strokeWidth={1.85} />
            <span className="min-w-0 flex-1 truncate">{siteOf(working.page) ?? working.page}</span>
          </a>
        ) : (
          <p className="px-1 text-footnote text-ink-3">
            {t(older ? "chat.workingOn.noPageLately" : "chat.workingOn.noPage", { name })}
          </p>
        )}
      </section>
      <Suspense fallback={null}>
        <FollowingBrief botId={botId} name={name} />
      </Suspense>
      <section aria-labelledby="work-files">
        <h3 id="work-files" className={heading}>
          {t("chat.workingOn.files")}
        </h3>
        {working.files.length === 0 ? (
          <p className="px-1 text-footnote text-ink-3">
            {t(older ? "chat.workingOn.noFilesLately" : "chat.workingOn.noFiles", { name })}
          </p>
        ) : (
          <ul className="flex flex-col gap-px">
            {working.files.map((each) => {
              const Icon = each.changed ? FilePen : FileText;
              const folderPath = each.folderPath;
              const inner = (
                <>
                  <Icon aria-hidden className="size-4 flex-none" strokeWidth={1.85} />
                  <span className="min-w-0 flex-1 truncate">{each.name}</span>
                  <span className="flex-none text-caption text-ink-3">
                    {each.changed ? t("chat.workingOn.changed") : t("chat.workingOn.handed")}
                  </span>
                </>
              );
              return (
                <li key={each.path}>
                  {folderPath ? (
                    <Link
                      to="/files/view"
                      search={{ path: folderPath }}
                      onClick={(event) =>
                        openBeside(event, onFile, { kind: "folder", path: folderPath })
                      }
                      data-work-file={each.name}
                      title={each.path}
                      className={row}
                    >
                      {inner}
                    </Link>
                  ) : each.changed ? (
                    <span title={each.path} className={row}>
                      {inner}
                    </span>
                  ) : (
                    // Handed over from outside the working folder: read through the reply's door.
                    <button
                      type="button"
                      onClick={() =>
                        onFile({
                          kind: "chat",
                          door: "deliverable",
                          path: each.path,
                          name: each.name,
                          size: null,
                        })
                      }
                      data-work-file={each.name}
                      title={each.path}
                      className={row}
                    >
                      {inner}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
      {older && (!working.page || working.files.length === 0) ? (
        <Button
          variant="quiet"
          size="sm"
          data-work="earlier"
          busy={older.busy}
          onClick={older.load}
          className="self-start"
        >
          {t("chat.workingOn.lookEarlier")}
        </Button>
      ) : null}
    </div>
  );
}
