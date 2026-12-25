import type { KeptMail } from "@novogent/api/schemas/mail";
import { useOtherMail, usePeople } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field } from "@novogent/ui/components/field";
import { Select } from "@novogent/ui/components/select";
import { useState } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { ListGroup } from "@/components/settings/list";
import { Loaded, Notice } from "@/components/states";

/** Mail to the Bot that started nothing, for an owner: who wrote, why it was left, and what to do. */
export function OtherMail({ botId }: { botId: string }) {
  const { t } = useTranslation();
  const { list, remove, add, addProblem, words } = useOtherMail(botId);
  const [adding, setAdding] = useState<KeptMail | null>(null);
  const close = () => {
    setAdding(null);
    add.reset();
  };
  return (
    <div id="mail-others">
      <Loaded query={list} failed={t("mail.others.loadError")} rows={2}>
        {(mails) => (
          <ListGroup title={t("mail.others.title")} footer={t("mail.others.note")}>
            {mails.length === 0 ? (
              <li className="px-4 py-3 text-subhead text-ink-2">{t("mail.others.empty")}</li>
            ) : (
              mails.map((mail) => {
                const { subject, from, why } = words(mail);
                return (
                  <li
                    key={mail.id}
                    data-mail={mail.id}
                    data-reason={mail.reason}
                    className="px-4 py-3 not-first:separator-t"
                  >
                    <p className="text-subhead font-medium break-words">{subject}</p>
                    <p className="text-footnote break-all text-ink-2">{from}</p>
                    <p className="text-footnote text-pretty text-ink-2">{why}</p>
                    <div className="mt-1.5 flex flex-wrap gap-2">
                      {mail.reason === "unknown" && mail.from ? (
                        <Button size="sm" data-action="add-sender" onClick={() => setAdding(mail)}>
                          {t("mail.others.add")}
                          <span className="sr-only"> {mail.from}</span>
                        </Button>
                      ) : null}
                      <Button
                        size="sm"
                        variant="quietDanger"
                        data-action="delete-mail"
                        aria-label={t("mail.others.deleteLabel", { subject })}
                        busy={remove.isPending && remove.variables === mail.id}
                        disabled={remove.isPending}
                        onClick={() => remove.mutate(mail.id)}
                      >
                        {t("mail.others.delete")}
                      </Button>
                    </div>
                  </li>
                );
              })
            )}
          </ListGroup>
        )}
      </Loaded>
      <Sheet
        open={adding !== null}
        onOpenChange={(open) => {
          if (!open) close();
        }}
        title={t("mail.others.addTitle")}
        description={adding ? t("mail.others.addNote", { address: adding.from }) : undefined}
      >
        {adding ? (
          <WhoseAddress
            busy={add.isPending}
            problem={addProblem}
            onPick={(userId) => add.mutate({ mail: adding, userId }, { onSuccess: close })}
          />
        ) : null}
      </Sheet>
    </div>
  );
}

function WhoseAddress({
  busy,
  problem,
  onPick,
}: {
  busy: boolean;
  problem: string | null;
  onPick: (userId: string) => void;
}) {
  const { t } = useTranslation();
  const { open } = usePeople(true);
  const [picked, setPicked] = useState<string | null>(null);
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (picked && !busy) onPick(picked);
      }}
    >
      <Field label={t("mail.others.person")}>
        {({ id }) => (
          <Select
            id={id}
            name="mail-person"
            value={picked}
            placeholder={t("mail.others.choose")}
            options={open.map((person) => ({
              value: person.id,
              label: person.name,
              detail: person.email,
            }))}
            onValueChange={setPicked}
          />
        )}
      </Field>
      {problem ? <Notice tone="danger">{problem}</Notice> : null}
      <div className="flex justify-end">
        <Button type="submit" variant="primary" busy={busy} disabled={!picked}>
          {t("mail.others.send")}
        </Button>
      </div>
    </form>
  );
}
