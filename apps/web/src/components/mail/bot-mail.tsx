import type { BotMailAddress } from "@novogent/api/schemas/mail";
import { mailContact } from "@novogent/core";
import { useBotMail, useMailSetUp } from "@novogent/core/queries";
import { joinList, useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { CircleAlert } from "lucide-react";
import { useState } from "react";

import { useBotRights } from "@/components/bot-page/rights";
import { useCopy } from "@/components/chat/use-copy";
import { BotSubpage, useBotOf } from "@/components/connections/bot-subpage";
import { InlineConfirm } from "@/components/messaging/confirm";
import { LinkRow, ListGroup } from "@/components/settings/list";
import { EmptyState, Loaded, Notice } from "@/components/states";

import { MailSetUpForm } from "./mail-set-up";
import { OtherMail } from "./other-mail";

/**
 * A Bot's mail address (/bots/<id>/mail): what people forward mail to, which of the reader's
 * addresses start work, and for an owner the mailbox behind it and the mail that started nothing.
 */
export function BotMailScreen({ botId }: { botId: string }) {
  const { t } = useTranslation();
  const { name } = useBotOf(botId);
  const owner = useBotRights(botId).may("owner");
  const { query, trouble, looked } = useBotMail(botId);
  const [changing, setChanging] = useState(false);
  return (
    <BotSubpage botId={botId} title={t("mail.title")} intro={<p>{t("mail.intro", { name })}</p>}>
      <Loaded query={query} failed={t("mail.loadError")} rows={2}>
        {(held) =>
          held.address === null ? (
            owner ? (
              <MailSetUpForm botId={botId} name={name} onDone={() => undefined} />
            ) : (
              <EmptyState title={t("mail.notSetUp.title", { name })}>
                {t("mail.notSetUp.body")}
              </EmptyState>
            )
          ) : (
            <>
              {trouble ? (
                <Notice tone="warning" icon={<CircleAlert />} data-mail-trouble={held.trouble}>
                  {trouble}
                </Notice>
              ) : null}
              <AddressCard name={name} address={held.address} looked={looked} held={held} />
              <ListGroup
                footer={
                  held.mine.length > 0 ? <MineCounts addresses={held.mine} /> : t("mail.mine.none")
                }
              >
                <LinkRow id="mail-mine" to="/settings/mail" title={t("mail.mine.open")} />
              </ListGroup>
              {owner ? (
                <>
                  <OtherMail botId={botId} />
                  {changing ? (
                    <MailSetUpForm
                      botId={botId}
                      name={name}
                      mailbox={held.mailbox}
                      address={held.address === held.mailbox ? "" : held.address}
                      onDone={() => setChanging(false)}
                      onCancel={() => setChanging(false)}
                    />
                  ) : (
                    <MailboxActions botId={botId} name={name} onChange={() => setChanging(true)} />
                  )}
                </>
              ) : null}
            </>
          )
        }
      </Loaded>
    </BotSubpage>
  );
}

function MineCounts({ addresses }: { addresses: string[] }) {
  const { t, i18n } = useTranslation();
  return t("mail.mine.counts", { addresses: joinList(addresses, i18n.language) });
}

function AddressCard({
  name,
  address,
  looked,
  held,
}: {
  name: string;
  address: string;
  looked: string;
  held: BotMailAddress;
}) {
  const { t } = useTranslation();
  const { copied, copy } = useCopy();
  return (
    <section aria-label={t("mail.title")} className="card space-y-3 p-4">
      <div>
        <p
          id="mail-address-shown"
          className="font-heading text-title break-all select-text"
          translate="no"
        >
          {address}
        </p>
        <p className="mt-1 text-footnote text-ink-2">{looked}</p>
        {held.mailbox && held.mailbox !== address ? (
          <p className="text-footnote break-words text-ink-2">
            {t("mail.address.behind", { mailbox: held.mailbox })}
          </p>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" data-action="copy-address" onClick={() => void copy(address)}>
          <span aria-live="polite">{t(copied ? "mail.address.copied" : "mail.address.copy")}</span>
        </Button>
        <a
          href={`data:text/vcard;charset=utf-8,${encodeURIComponent(mailContact(name, address))}`}
          download={`${name.replace(/[\\/:*?"<>|]/g, " ").trim() || "Bot"}.vcf`}
          data-action="save-contact"
          className={buttonVariants()}
        >
          {t("mail.address.contact")}
        </a>
      </div>
    </section>
  );
}

function MailboxActions({
  botId,
  name,
  onChange,
}: {
  botId: string;
  name: string;
  onChange: () => void;
}) {
  const { t } = useTranslation();
  const { turnOff } = useMailSetUp(botId, name, () => undefined);
  return (
    <div className="flex flex-wrap gap-2">
      <Button data-action="change-mailbox" onClick={onChange}>
        {t("mail.setUp.change")}
      </Button>
      <InlineConfirm
        trigger={(open, ref) => (
          <Button ref={ref} variant="quietDanger" data-action="turn-off-mail" onClick={open}>
            {t("mail.turnOff.action")}
          </Button>
        )}
        title={t("mail.turnOff.title")}
        body={t("mail.turnOff.body", { name })}
        confirm={t("mail.turnOff.confirm")}
        working={t("mail.turnOff.confirm")}
        failed={t("mail.turnOff.failed")}
        onConfirm={turnOff}
      />
    </div>
  );
}
