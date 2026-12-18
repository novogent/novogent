import { RELEASES, whatsNewFor, type Release } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { ChevronRight, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { orpc } from "@/utils/orpc";

/** Records that the signed-in person has read the notes up to the running version. */
function useMarkRead() {
  const queryClient = useQueryClient();
  return useMutation({
    ...orpc.settings.markWhatsNew.mutationOptions(),
    onSuccess: (read) => queryClient.setQueryData(orpc.settings.whatsNew.queryKey(), read),
  });
}

/**
 * Opens "What's new" once after Novogent is updated, on whichever device the person uses next.
 * A first visit, or an update whose releases brought no notes, is recorded as read in silence.
 */
export function WhatsNewOnUpdate() {
  const state = useQuery({
    ...orpc.settings.whatsNew.queryOptions(),
    staleTime: Number.POSITIVE_INFINITY,
    meta: { ownErrorState: true },
  });
  const mark = useMarkRead();
  const [open, setOpen] = useState(true);
  const marked = useRef(false);
  const current = state.data?.current;
  const unread = state.data ? whatsNewFor(state.data.current, state.data.seen) : null;

  useEffect(() => {
    if (!current || !unread?.mark || marked.current) return;
    marked.current = true;
    mark.mutate({ version: current });
  }, [current, unread?.mark, mark]);

  if (!current || !unread || unread.releases.length === 0) return null;
  return (
    <WhatsNewSheet
      open={open}
      releases={unread.releases}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next && !marked.current) {
          marked.current = true;
          mark.mutate({ version: current });
        }
      }}
    />
  );
}

/** The notes of the running version, for the About page to open again. */
export function currentRelease(version: string): Release[] {
  return RELEASES.filter((release) => release.version === version);
}

/** The notes of one or more releases, newest first, each thing with a way to its page. */
export function WhatsNewSheet({
  open,
  onOpenChange,
  releases,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  releases: readonly Release[];
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const newest = releases[0]?.version ?? "";

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("settings.whatsNew.heading", { version: newest })}
      description={t("settings.whatsNew.intro")}
      footer={
        <Button variant="primary" size="lg" data-whats-new-done onClick={() => onOpenChange(false)}>
          {t("settings.whatsNew.done")}
        </Button>
      }
    >
      <div data-whats-new={newest} className="flex flex-col gap-5">
        {releases.map((release) => (
          <section key={release.version} aria-label={release.version}>
            {releases.length > 1 ? (
              <h3 className="mb-2 px-3 text-footnote font-semibold text-ink-2 tabular-nums">
                {release.version}
              </h3>
            ) : null}
            <ul className="flex flex-col gap-3">
              {release.notes.map((note) => (
                <li key={note.id} data-note={note.id} className="flex items-start gap-3 card p-3">
                  <span className="grid size-8 flex-none place-items-center rounded-md bg-accent-soft text-accent">
                    <Sparkles aria-hidden className="size-4" strokeWidth={2} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-subhead font-medium text-pretty">{t(note.title)}</p>
                    <p className="mt-0.5 text-footnote text-pretty text-ink-2">{t(note.body)}</p>
                  </div>
                  {note.page ? (
                    <a
                      href={note.page}
                      onClick={(event) => {
                        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey)
                          return;
                        event.preventDefault();
                        onOpenChange(false);
                        router.history.push(note.page ?? "/");
                      }}
                      aria-label={`${t("settings.whatsNew.open")}: ${t(note.title)}`}
                      className={cn(buttonVariants({ variant: "accent" }), "self-center")}
                    >
                      {t("settings.whatsNew.open")}
                      <ChevronRight aria-hidden />
                    </a>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Sheet>
  );
}
