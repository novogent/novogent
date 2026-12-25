import { useMyMail } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { useId, useState } from "react";

import { TextField } from "@/components/connections/fields";
import { ListGroup, Row } from "@/components/settings/list";
import { Loaded, Notice } from "@/components/states";

/**
 * The addresses a person forwards mail to their Bots from. `link` is the key of the link a mail
 * brought them here with; pressing the button confirms it, opening the page alone does not.
 */
export function MyMail({ link, onLinkUsed }: { link?: string; onLinkUsed: () => void }) {
  const { t } = useTranslation();
  const heading = useId();
  const [text, setText] = useState("");
  const [tried, setTried] = useState(false);
  const mail = useMyMail();
  const { list, add, remove, confirm } = mail;
  const known = mail.isAddress(text);
  return (
    <>
      {link ? (
        <section
          id="mail-confirm"
          aria-labelledby={heading}
          className="rounded-xl bg-accent-soft p-4"
        >
          <h2 id={heading} className="text-body font-semibold">
            {t("mail.my.confirmTitle")}
          </h2>
          <p className="mt-1 text-subhead text-pretty text-ink-2">{t("mail.my.confirmBody")}</p>
          {mail.confirmProblem ? (
            <Notice tone="danger" className="mt-3">
              {mail.confirmProblem}
            </Notice>
          ) : null}
          <div className="mt-3 flex justify-end">
            <Button
              variant="primary"
              busy={confirm.isPending}
              onClick={() => confirm.mutate(link, { onSuccess: onLinkUsed })}
            >
              {t("mail.my.confirm")}
            </Button>
          </div>
        </section>
      ) : null}
      <Loaded query={list} failed={t("mail.my.loadError")} rows={2}>
        {(addresses) => (
          <ListGroup>
            {addresses.length === 0 ? (
              <li className="px-4 py-3 text-subhead text-ink-2">{t("mail.my.empty")}</li>
            ) : (
              addresses.map(({ address, confirmed }) => (
                <Row
                  key={address}
                  title={address}
                  subtitle={t(confirmed ? "mail.my.confirmed" : "mail.my.waiting")}
                  wrap
                  folds
                  trailing={
                    <span className="flex gap-1">
                      {confirmed ? null : (
                        <Button
                          size="sm"
                          busy={add.isPending && add.variables === address}
                          disabled={add.isPending}
                          onClick={() => add.mutate(address)}
                        >
                          {t("mail.my.again")}
                          <span className="sr-only"> {address}</span>
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="quietDanger"
                        aria-label={t("mail.my.removeLabel", { address })}
                        busy={remove.isPending && remove.variables === address}
                        disabled={remove.isPending}
                        onClick={() => remove.mutate(address)}
                      >
                        {t("mail.my.remove")}
                      </Button>
                    </span>
                  }
                />
              ))
            )}
          </ListGroup>
        )}
      </Loaded>
      <form
        id="mail-add"
        noValidate
        className="card space-y-4 p-4"
        onSubmit={(event) => {
          event.preventDefault();
          setTried(true);
          if (known && !add.isPending) add.mutate(text, { onSuccess: () => setText("") });
        }}
      >
        <TextField
          id="mail-own-address"
          label={t("mail.my.label")}
          hint={t("mail.my.hint")}
          error={tried && text && !known ? t("mail.setUp.invalid") : null}
          inputMode="email"
          autoComplete="email"
          autoCapitalize="off"
          spellCheck={false}
          maxLength={254}
          value={text}
          onChange={setText}
        />
        {mail.addProblem ? <Notice tone="danger">{mail.addProblem}</Notice> : null}
        <div className="flex justify-end">
          <Button
            type="submit"
            variant="primary"
            busy={add.isPending}
            disabled={text.trim() === ""}
          >
            {t("mail.my.add")}
          </Button>
        </div>
      </form>
    </>
  );
}
