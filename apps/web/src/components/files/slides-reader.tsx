import { useAccessStatus, useSlides } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Spinner } from "@novogent/ui/components/spinner";
import { lazy, Suspense, useState } from "react";

import type { FileMarks } from "@/components/marks/marking";
import { EmptyState, ListSkeleton } from "@/components/states";

import { DocumentsSetup } from "./documents-setup";
import type { FileSource } from "./viewers";

const PdfReader = lazy(() => import("./pdf-reader"));

/** The text of each slide, for slides that cannot be drawn. */
function SlideWords({ slides }: { slides: readonly (readonly string[])[] }) {
  const { t } = useTranslation();
  return (
    <ol data-slide-words className="card overflow-hidden">
      {slides.map((lines, index) => (
        // oxlint-disable-next-line react/no-array-index-key -- a slide has no name but its place
        <li key={index} className="px-4 py-3 not-first:separator-t">
          <h3 className="text-footnote font-semibold text-ink-2">
            {t("files.slides.slide", { page: index + 1 })}
          </h3>
          {lines.length > 0 ? (
            <p dir="auto" className="mt-1 text-body break-words whitespace-pre-line">
              {lines.join("\n")}
            </p>
          ) : (
            <p className="mt-1 text-subhead text-ink-3">{t("files.slides.empty")}</p>
          )}
        </li>
      ))}
    </ol>
  );
}

/**
 * A file of slides, drawn by the server as one page for each. While it draws, the page says so;
 * where it cannot, the text of each slide stands in with a download, and an owner whose server has
 * no program for it can set that up from here.
 */
export default function SlidesReader({
  source,
  marks,
  onBroken,
}: {
  source: FileSource;
  marks: FileMarks | null;
  onBroken: () => void;
}) {
  const { t } = useTranslation();
  const { owner } = useAccessStatus();
  const [setup, setSetup] = useState(false);
  const slides = useSlides(source.key("slides"), source.slides);
  const view = slides.data;
  if (slides.isError && !view)
    return <EmptyState action={source.elsewhere}>{t("files.view.loadError")}</EmptyState>;
  if (!view || view.state === "preparing")
    return (
      <EmptyState role="status" data-slides="preparing" art={<Spinner className="text-ink-2" />}>
        {t("files.slides.preparing")}
      </EmptyState>
    );
  if (view.state === "ready")
    return (
      <div data-slides="ready">
        <Suspense fallback={<ListSkeleton label={t("common.loading")} rows={6} />}>
          <PdfReader bytes={view.bytes} marks={marks} onError={onBroken} strip />
        </Suspense>
      </div>
    );
  return (
    <div data-slides="words" className="flex flex-col gap-3">
      <EmptyState
        action={
          <div className="flex flex-wrap justify-center gap-2">
            {source.elsewhere}
            {owner && view.reason === "noProgram" ? (
              <Button data-action="set-up-documents" onClick={() => setSetup(true)}>
                {t("files.documents.open")}
              </Button>
            ) : null}
          </div>
        }
      >
        {t(`files.slides.${view.reason}`)}{" "}
        {t(view.slides ? "files.slides.words" : "files.slides.wordless")}
      </EmptyState>
      {view.slides ? <SlideWords slides={view.slides} /> : null}
      <DocumentsSetup open={setup} onOpenChange={setSetup} />
    </div>
  );
}
