import { writtenOut } from "@novogent/api/schemas/written-out";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { Notice } from "@/components/states";
import { TextFiles } from "@/components/text-files";
import type { client } from "@/utils/orpc";

/** What a Bot from elsewhere brings, as the server read it; `digest` names exactly these files. */
export type Arrival = Awaited<ReturnType<typeof client.botAdmin.reviewFile>>;

/** Texts that open from the list of files; every other one a Bot follows shows at once. */
const IN_THE_LIST = /^(?:skills|knowledge|preferences|scripts)\/|\.yaml$/;
/** The Bot's picture, the one file it neither reads nor runs. */
const PICTURE = /^assets\/avatar\.\w+$/;

/**
 * A Bot from another computer or a file, read before it is brought in. Everything here is text
 * somebody else wrote, so it shows as plain text, and only the owner's press brings it in. A file
 * the server sent no text for is counted at the top: the owner accepts it without having read it.
 */
export function ArrivalSheet({
  name,
  arrival,
  onClose,
  onAccept,
}: {
  /** The Bot or the file it comes from. */
  name: string;
  arrival: Arrival | null;
  onClose: () => void;
  onAccept: (digest: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <Sheet
      open={arrival !== null}
      onOpenChange={(open) => !open && onClose()}
      title={t("botEditor.arrival.title", { name })}
      description={t("botEditor.arrival.body")}
      width="wide"
      footer={
        <div className="grid gap-2 min-[900px]:flex min-[900px]:flex-row-reverse">
          <Button
            variant="primary"
            size="lg"
            name="accept-arrival"
            onClick={() => arrival && onAccept(arrival.digest)}
          >
            {t("botEditor.arrival.accept")}
          </Button>
          <Button variant="quiet" size="lg" onClick={onClose}>
            {t("botEditor.cancel")}
          </Button>
        </div>
      }
    >
      {arrival ? <Brought arrival={arrival} /> : null}
    </Sheet>
  );
}

function Brought({ arrival }: { arrival: Arrival }) {
  const { t } = useTranslation();
  const texts = new Map(arrival.instructions.map(({ file, text }) => [file, text]));
  const followed = arrival.instructions.filter(({ file }) => !IN_THE_LIST.test(file));
  const unread = arrival.files.filter((file) => !texts.has(file) && !PICTURE.test(file));
  return (
    <div id="arrival-review" className="space-y-5">
      {unread.length > 0 ? (
        <Notice tone="warning" icon={<TriangleAlert />} data-arrival-unread={unread.length}>
          {t("botEditor.arrival.unread", { count: unread.length })}
        </Notice>
      ) : null}
      <Part title={t("botEditor.fromLink.instructions")}>
        {followed.length === 0 ? (
          <Quiet>{t("botEditor.arrival.noInstructions")}</Quiet>
        ) : (
          followed.map(({ file, text }) => (
            <div key={file} className="space-y-1">
              <h4 dir="ltr" className="px-1 text-start text-footnote text-ink-2">
                {writtenOut(file)}
              </h4>
              <div
                tabIndex={0}
                className="max-h-80 overflow-y-auto rounded-xl bg-sunken px-4 py-3 text-subhead leading-relaxed whitespace-pre-wrap select-text [overflow-wrap:anywhere] focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                {writtenOut(text)}
              </div>
            </div>
          ))
        )}
      </Part>
      <Part title={t("botEditor.fromLink.skills")}>
        {arrival.skills.length === 0 ? (
          <Quiet>{t("botEditor.arrival.noSkills")}</Quiet>
        ) : (
          <>
            <p className="px-1 text-footnote text-pretty text-ink-2">
              {t("botEditor.arrival.skillsNote")}
            </p>
            <ul className="space-y-2 px-1 [overflow-wrap:anywhere]">
              {arrival.skills.map((skill) => (
                <li key={skill.name}>
                  <p className="text-subhead font-medium">{writtenOut(skill.name)}</p>
                  <p className="text-footnote text-ink-2">{writtenOut(skill.description)}</p>
                </li>
              ))}
            </ul>
          </>
        )}
      </Part>
      <Part title={t("botEditor.arrival.files", { count: arrival.files.length })}>
        <div className="rounded-xl bg-sunken px-4 py-1">
          <TextFiles
            files={arrival.files.map((path) => ({ path, content: texts.get(path) ?? null }))}
          />
        </div>
      </Part>
    </div>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="px-1 text-footnote font-medium text-ink-2">{title}</h3>
      {children}
    </section>
  );
}

function Quiet({ children }: { children: ReactNode }) {
  return <p className="px-1 text-subhead text-ink-2">{children}</p>;
}
