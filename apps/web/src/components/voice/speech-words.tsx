import { SPEECH_WORDS_MAX, type SpeechWord } from "@novogent/api/schemas/voice";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { Input } from "@novogent/ui/components/field";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { ButtonRow } from "@/components/settings/list";
import { ListSkeleton } from "@/components/states";
import { orpc } from "@/utils/orpc";

interface Draft {
  key: number;
  word: string;
  heardAs: string;
}

/** The names and terms the person taught speech-to-text: a row of their account that opens the list. */
export function SpeechWordsRow() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const words = useQuery({ ...orpc.voice.words.queryOptions(), meta: { ownErrorState: true } });
  const count = words.data?.length;
  return (
    <>
      <ButtonRow
        id="speech-words"
        title={t("voice.words.title")}
        detail={
          count === undefined
            ? undefined
            : count
              ? t("voice.words.count", { count })
              : t("voice.words.none")
        }
        onClick={() => setOpen(true)}
        chevron
      />
      <WordsSheet
        open={open}
        onOpenChange={setOpen}
        words={words.data}
        failed={words.isError && !words.data}
      />
    </>
  );
}

function WordsSheet({
  open,
  onOpenChange,
  words,
  failed,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  words: SpeechWord[] | undefined;
  failed: boolean;
}) {
  const { t } = useTranslation();
  const formId = useId();
  const queryClient = useQueryClient();
  const save = useMutation(orpc.voice.setWords.mutationOptions());
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("voice.words.title")}
      description={t("voice.words.note")}
      footer={
        <div>
          {save.isError ? (
            <p role="alert" className="mb-2.5 text-center text-footnote text-danger">
              {t("voice.words.saveFailed")}
            </p>
          ) : null}
          <Button
            type="submit"
            form={formId}
            data-action="save-speech-words"
            variant="primary"
            size="lg"
            busy={save.isPending}
            disabled={!words}
          >
            {t("voice.words.save")}
          </Button>
        </div>
      }
    >
      {words ? (
        <WordsForm
          id={formId}
          words={words}
          onSave={(next) =>
            save.mutate(
              { words: next },
              {
                onSuccess: (kept) => {
                  queryClient.setQueryData(orpc.voice.words.queryKey(), kept);
                  onOpenChange(false);
                },
              },
            )
          }
        />
      ) : failed ? (
        <p role="alert" className="text-footnote text-danger">
          {t("voice.words.loadFailed")}
        </p>
      ) : (
        <ListSkeleton label={t("common.loading")} rows={3} />
      )}
    </Sheet>
  );
}

function WordsForm({
  id,
  words,
  onSave,
}: {
  id: string;
  words: SpeechWord[];
  onSave: (words: SpeechWord[]) => void;
}) {
  const { t } = useTranslation();
  const next = useRef(0);
  const row = (word = "", heardAs = ""): Draft => ({ key: next.current++, word, heardAs });
  const [rows, setRows] = useState<Draft[]>(() =>
    words.length ? words.map((each) => row(each.word, each.heardAs ?? "")) : [row()],
  );
  const [added, setAdded] = useState<number | null>(null);
  const fields = useRef(new Map<number, HTMLInputElement>());
  useEffect(() => {
    if (added !== null) fields.current.get(added)?.focus();
  }, [added]);

  const change = (key: number, patch: Partial<Draft>) =>
    setRows((current) => current.map((each) => (each.key === key ? { ...each, ...patch } : each)));
  const add = () => {
    const made = row();
    setRows((current) => [...current, made]);
    setAdded(made.key);
  };

  return (
    <form
      id={id}
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        onSave(
          rows.flatMap(({ word, heardAs }) =>
            word.trim() ? [{ word: word.trim(), heardAs: heardAs.trim() || null }] : [],
          ),
        );
      }}
    >
      <ul className="space-y-2">
        {rows.map((each) => (
          <li key={each.key} data-speech-word className="flex items-center gap-2">
            <Input
              ref={(element) => {
                if (element) fields.current.set(each.key, element);
                else fields.current.delete(each.key);
              }}
              value={each.word}
              maxLength={60}
              aria-label={t("voice.words.word")}
              placeholder={t("voice.words.word")}
              autoComplete="off"
              spellCheck={false}
              onChange={(event) => change(each.key, { word: event.target.value })}
            />
            <Input
              value={each.heardAs}
              maxLength={60}
              aria-label={t("voice.words.heardAs")}
              placeholder={t("voice.words.heardAs")}
              autoComplete="off"
              spellCheck={false}
              onChange={(event) => change(each.key, { heardAs: event.target.value })}
            />
            <IconButton
              size="sm"
              label={
                each.word.trim()
                  ? t("voice.words.remove", { word: each.word.trim() })
                  : t("voice.words.removeEmpty")
              }
              onClick={() => setRows((current) => current.filter(({ key }) => key !== each.key))}
            >
              <X aria-hidden />
            </IconButton>
          </li>
        ))}
      </ul>
      <Button
        data-action="add-speech-word"
        icon={<Plus aria-hidden />}
        disabled={rows.length >= SPEECH_WORDS_MAX}
        onClick={add}
      >
        {t("voice.words.add")}
      </Button>
    </form>
  );
}
