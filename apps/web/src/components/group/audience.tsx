import type { Audience } from "@novogent/api/schemas/shared";
import { personId } from "@novogent/api/schemas/person";
import { useAddPeople, useJoinedWords, useLeaving, useReadBy } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { Link, useNavigate } from "@tanstack/react-router";
import { ChevronRight, LogOut, UserPlus } from "lucide-react";
import { useId, useState } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { usePeoplePictures } from "@/components/chat/speaker";
import { PersonMark } from "@/components/person-mark";
import { ListGroup } from "@/components/settings/list";
import { authClient } from "@/lib/auth-client";

import { PeoplePicker } from "./people-picker";

/** Over the composer of a conversation several people read: who gets the next message. */
export function AudienceLine({ audience, onOpen }: { audience: Audience; onOpen: () => void }) {
  const readBy = useReadBy(audience, authClient.useSession().data?.user.id);
  const pictures = usePeoplePictures(true);
  return (
    <button
      type="button"
      data-audience={audience.people.length}
      onClick={onOpen}
      className="pressable flex min-h-8 max-w-full items-center gap-2 self-start rounded-full ps-1 pe-2.5 text-caption text-ink-2 hover:bg-fill-1 pointer-coarse:min-h-11"
    >
      <span aria-hidden className="flex flex-none -space-x-1.5">
        {audience.people.slice(0, 3).map(({ id, name }) => (
          <PersonMark
            key={id}
            name={name}
            picture={pictures.get(personId(id)) ?? null}
            className="size-5 bg-fill-3 text-caption text-ink ring-2 ring-bg"
          />
        ))}
      </span>
      <span className="truncate">{readBy}</span>
      <ChevronRight aria-hidden className="size-3.5 flex-none" />
    </button>
  );
}

/**
 * Everyone who reads the conversation, and how somebody who came later got in. Its host adds
 * people, told first that they read all of it, and takes one out; anyone leaves, asked once more
 * because only the host lets them back in.
 */
export function AudienceList({
  id,
  botIds,
  audience,
  onChanged,
}: {
  /** The group, or the topic. */
  id: string;
  botIds: readonly string[];
  audience: Audience;
  onChanged: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const titleId = useId();
  const me = authClient.useSession().data?.user.id;
  const pictures = usePeoplePictures(true);
  const joinedWords = useJoinedWords(audience);
  const { asked, setAsked, busy, end } = useLeaving({
    id,
    onLeft: () => void navigate({ to: "/", replace: true }),
    onChanged,
  });
  const [adding, setAdding] = useState(false);
  const alone = audience.people.length < 2;
  const hosts = me !== undefined && audience.host === me;

  return (
    <div className="flex flex-col gap-3">
      <ListGroup
        title={t("groups.people.title")}
        footer={t(audience.everyone ? "groups.people.footerEveryone" : "groups.people.footer")}
      >
        {audience.people.map((person, index) => {
          const { id: userId, name, joined } = person;
          const mine = userId === me;
          const came = joinedWords(person);
          return (
            <li
              key={userId}
              data-participant={userId}
              className="flex min-h-13 items-center gap-3 px-4"
            >
              <PersonMark
                name={name}
                picture={pictures.get(personId(userId)) ?? null}
                className="size-7 bg-fill-3 text-caption text-ink"
              />
              <span
                className={cn(
                  "flex min-w-0 flex-1 items-center gap-2 self-stretch",
                  index < audience.people.length - 1 && "hairline-b",
                )}
              >
                <span className="min-w-0 flex-1 py-1.5">
                  <span className="block truncate text-body">
                    {mine ? t("groups.people.you", { name }) : name}
                  </span>
                  {came ? (
                    <span
                      data-joined={joined ? "" : undefined}
                      className="block text-footnote text-ink-2"
                    >
                      {came}
                    </span>
                  ) : null}
                </span>
                {!mine && hosts ? (
                  <Button
                    variant="quiet"
                    size="sm"
                    data-remove-person={userId}
                    aria-label={t("groups.people.removeNamed", { name })}
                    onClick={() => setAsked({ id: userId, name, me: false })}
                  >
                    {t("groups.people.remove")}
                  </Button>
                ) : null}
              </span>
            </li>
          );
        })}
      </ListGroup>
      {asked ? (
        <section
          role="alertdialog"
          aria-labelledby={titleId}
          aria-describedby={`${titleId}-body`}
          className="rounded-xl bg-danger-soft p-4"
        >
          <h3 id={titleId} className="text-subhead font-semibold">
            {asked.me
              ? t("groups.people.leaveTitle")
              : t("groups.people.removeTitle", { name: asked.name })}
          </h3>
          <p id={`${titleId}-body`} className="mt-1 text-subhead text-ink-2">
            {asked.me ? t("groups.people.leaveBody") : t("groups.people.removeBody")}
          </p>
          <div className="mt-4 flex flex-col-reverse gap-2 min-[640px]:flex-row min-[640px]:justify-end">
            <Button onClick={() => setAsked(null)} disabled={busy}>
              {t("groups.sheet.cancel")}
            </Button>
            <Button variant="danger" data-confirm-end onClick={() => void end(asked)} busy={busy}>
              {asked.me ? t("groups.people.leave") : t("groups.people.remove")}
            </Button>
          </div>
        </section>
      ) : adding ? (
        <AddPeople id={id} onClose={() => setAdding(false)} onChanged={onChanged} />
      ) : (
        <div className="flex flex-wrap gap-2">
          {hosts ? (
            <Button
              data-action="add-people"
              icon={<UserPlus aria-hidden />}
              onClick={() => setAdding(true)}
            >
              {t("groups.people.add")}
            </Button>
          ) : (
            <Link
              to="/groups/new"
              search={{
                bots: [...botIds],
                people: audience.people.flatMap((each) => (each.id === me ? [] : [each.id])),
              }}
              data-action="more-people"
              className={buttonVariants()}
            >
              <UserPlus aria-hidden />
              {t("groups.people.startMore")}
            </Link>
          )}
          {alone || !me ? null : (
            <Button
              variant="quietDanger"
              data-action="leave"
              icon={<LogOut aria-hidden />}
              onClick={() => setAsked({ id: me, name: "", me: true })}
            >
              {t("groups.people.leave")}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

/** The host picks who else reads the conversation from now on, with all that was said in it. */
function AddPeople({
  id,
  onClose,
  onChanged,
}: {
  id: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { t } = useTranslation();
  const { addable, picked, toggle, count, busy, add } = useAddPeople(id, () => {
    onChanged();
    onClose();
  });

  return (
    <section aria-label={t("groups.people.add")} data-add-people className="flex flex-col gap-4">
      <PeoplePicker
        people={addable.data}
        failed={addable.isError}
        onRetry={() => void addable.refetch()}
        picked={picked}
        onToggle={toggle}
        disabled={busy}
        none={t("groups.people.noneToAdd")}
        hint={t("groups.people.addHint")}
      />
      <div className="flex flex-col-reverse gap-2 min-[640px]:flex-row min-[640px]:justify-end">
        <Button onClick={onClose} disabled={busy}>
          {t("groups.sheet.cancel")}
        </Button>
        <Button
          variant="primary"
          data-confirm-add
          disabled={count === 0}
          busy={busy}
          onClick={() => void add()}
        >
          {t("groups.people.addConfirm")}
        </Button>
      </div>
    </section>
  );
}

/** Who reads a shared topic, over the line above its composer. */
export function TopicAudience({
  botId,
  topic,
  audience,
  onChanged,
}: {
  botId: string;
  topic: string;
  audience: Audience;
  onChanged: () => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <AudienceLine audience={audience} onOpen={() => setOpen(true)} />
      <Sheet open={open} onOpenChange={setOpen} title={t("groups.people.title")}>
        <AudienceList id={topic} botIds={[botId]} audience={audience} onChanged={onChanged} />
      </Sheet>
    </>
  );
}
