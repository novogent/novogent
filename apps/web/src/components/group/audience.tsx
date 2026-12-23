import type { Audience } from "@novogent/api/schemas/shared";
import { personId } from "@novogent/api/schemas/person";
import { dateFormat, shownNames } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { ORPCError } from "@orpc/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { ChevronRight, LogOut, UserPlus } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { toast } from "sonner";

import { Sheet } from "@/components/bot-page/sheet";
import { usePeoplePictures } from "@/components/chat/speaker";
import { PersonMark } from "@/components/person-mark";
import { ListGroup } from "@/components/settings/list";
import { authClient } from "@/lib/auth-client";
import { client, orpc } from "@/utils/orpc";

import { PeoplePicker } from "./people-picker";
import { toggled } from "./readers-choice";

/** The names of who reads a conversation, the reader last as "you". */
function useReaders(audience: Audience): string {
  const { t, i18n } = useTranslation();
  const me = authClient.useSession().data?.user.id;
  return useMemo(() => {
    const others = audience.people.flatMap(({ id, name }) => (id === me ? [] : [name]));
    const { names, more } = shownNames(others);
    return new Intl.ListFormat(i18n.language, { style: "long", type: "conjunction" }).format([
      ...names,
      ...(more > 0 ? [t("groups.people.more", { count: more })] : []),
      t("groups.people.me"),
    ]);
  }, [audience, me, i18n.language, t]);
}

/** Over the composer of a conversation several people read: who gets the next message. */
export function AudienceLine({ audience, onOpen }: { audience: Audience; onOpen: () => void }) {
  const { t } = useTranslation();
  const readers = useReaders(audience);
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
      <span className="truncate">
        {t(audience.everyone ? "groups.people.readByEveryone" : "groups.people.readBy", {
          names: readers,
        })}
      </span>
      <ChevronRight aria-hidden className="size-3.5 flex-none" />
    </button>
  );
}

type Leaving = { id: string; name: string; me: boolean };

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
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const titleId = useId();
  const me = authClient.useSession().data?.user.id;
  const pictures = usePeoplePictures(true);
  const [asked, setAsked] = useState<Leaving | null>(null);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const alone = audience.people.length < 2;
  const hosts = me !== undefined && audience.host === me;
  const day = dateFormat(i18n.language, { dateStyle: "medium" });

  const end = async ({ id: userId, name, me: mine }: Leaving) => {
    setBusy(true);
    try {
      await client.shared.remove({ id, userId });
      setAsked(null);
      toast(mine ? t("groups.people.left") : t("groups.people.removed", { name }));
      if (mine) void navigate({ to: "/", replace: true });
      else onChanged();
      void queryClient.invalidateQueries();
    } catch {
      toast.error(t("groups.people.failed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <ListGroup
        title={t("groups.people.title")}
        footer={t(audience.everyone ? "groups.people.footerEveryone" : "groups.people.footer")}
      >
        {audience.people.map(({ id: userId, name, joined }, index) => {
          const mine = userId === me;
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
                  {userId === audience.host ? (
                    <span className="block text-footnote text-ink-2">
                      {t("groups.people.host")}
                    </span>
                  ) : joined ? (
                    <span data-joined className="block text-footnote text-ink-2">
                      {joined.by === null
                        ? t("groups.people.joined", { date: day.format(joined.at) })
                        : t("groups.people.addedBy", {
                            name: joined.by,
                            date: day.format(joined.at),
                          })}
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
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const addable = useQuery({
    ...orpc.shared.addable.queryOptions({ input: { id } }),
    meta: { ownErrorState: true },
  });
  const joining = (addable.data ?? []).filter((person) => picked.has(person.id));

  const add = async () => {
    setBusy(true);
    try {
      await client.shared.add({ id, people: joining.map((person) => person.id) });
      toast(t("groups.people.added", { count: joining.length }));
      onChanged();
      onClose();
    } catch (error) {
      void addable.refetch();
      toast.error(
        t(
          error instanceof ORPCError && error.code === "PERSON_NOT_ALLOWED"
            ? "groups.people.notAllowed"
            : "groups.people.failed",
        ),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label={t("groups.people.add")} data-add-people className="flex flex-col gap-4">
      <PeoplePicker
        people={addable.data}
        failed={addable.isError}
        onRetry={() => void addable.refetch()}
        picked={picked}
        onToggle={(person) => setPicked((prior) => toggled(prior, person))}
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
          disabled={joining.length === 0}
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
