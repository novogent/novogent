import { personId } from "@novogent/api/schemas/person";
import type { Audience } from "@novogent/api/schemas/shared";
import { useAddPeople, useJoinedWords, useLeaving, useReadBy } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { ListGroup, Row } from "@novogent/ui-native/components/list";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { LogOut, UserPlus } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { usePeoplePictures } from "@/components/chat/speaker";
import { PersonMark } from "@/components/marks";
import { go, swap } from "@/lib/go";
import { useSession } from "@/lib/session";

import { Confirm } from "./delete-confirm";
import { LinePill } from "./line-pill";
import { PeoplePicker } from "./people-picker";

/** Over the composer of a conversation several people read: who gets the next message. */
export function AudienceLine({ audience, onOpen }: { audience: Audience; onOpen: () => void }) {
  const readBy = useReadBy(audience, useSession().person.id);
  const pictures = usePeoplePictures(true);
  return (
    <LinePill
      testID="audience"
      words={readBy}
      onPress={onOpen}
      art={
        <View className="flex-row">
          {audience.people.slice(0, 3).map(({ id, name }, index) => (
            <View key={id} style={{ marginStart: index === 0 ? 0 : -6 }}>
              <PersonMark name={name} picture={pictures.get(personId(id)) ?? null} size={20} />
            </View>
          ))}
        </View>
      }
    />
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
  const me = useSession().person.id;
  const pictures = usePeoplePictures(true);
  const joinedWords = useJoinedWords(audience);
  const { asked, setAsked, busy, end } = useLeaving({
    id,
    onLeft: () => {
      onChanged();
      swap("/");
    },
    onChanged,
  });
  const [adding, setAdding] = useState(false);
  const alone = audience.people.length < 2;
  const hosts = audience.host === me;
  const more = () => {
    const search = new URLSearchParams();
    for (const bot of botIds) search.append("bots", bot);
    for (const person of audience.people) if (person.id !== me) search.append("people", person.id);
    onChanged();
    go(`/groups/new?${search.toString()}`);
  };

  return (
    <View className="gap-3">
      <ListGroup
        title={t("groups.people.title")}
        footer={t(audience.everyone ? "groups.people.footerEveryone" : "groups.people.footer")}
      >
        {audience.people.map((person) => {
          const { id: userId, name } = person;
          const mine = userId === me;
          return (
            <Row
              key={userId}
              testID={`participant-${userId}`}
              leading={
                <PersonMark
                  name={name}
                  picture={pictures.get(personId(userId)) ?? null}
                  size={28}
                />
              }
              title={mine ? t("groups.people.you", { name }) : name}
              subtitle={joinedWords(person) ?? undefined}
              trailing={
                !mine && hosts ? (
                  <Button
                    testID={`remove-person-${userId}`}
                    variant="quiet"
                    size="sm"
                    accessibilityLabel={t("groups.people.removeNamed", { name })}
                    onPress={() => setAsked({ id: userId, name, me: false })}
                  >
                    {t("groups.people.remove")}
                  </Button>
                ) : undefined
              }
            />
          );
        })}
      </ListGroup>
      {asked ? (
        <Confirm
          testID="confirm-end"
          title={
            asked.me
              ? t("groups.people.leaveTitle")
              : t("groups.people.removeTitle", { name: asked.name })
          }
          body={asked.me ? t("groups.people.leaveBody") : t("groups.people.removeBody")}
          action={asked.me ? t("groups.people.leave") : t("groups.people.remove")}
          busy={busy}
          onConfirm={() => void end(asked)}
          onCancel={() => setAsked(null)}
        />
      ) : adding ? (
        <AddPeople id={id} onClose={() => setAdding(false)} onChanged={onChanged} />
      ) : (
        <View className="flex-row flex-wrap gap-2">
          {hosts ? (
            <Button testID="add-people" icon={UserPlus} onPress={() => setAdding(true)}>
              {t("groups.people.add")}
            </Button>
          ) : (
            <Button testID="more-people" icon={UserPlus} onPress={more}>
              {t("groups.people.startMore")}
            </Button>
          )}
          {alone ? null : (
            <Button
              testID="leave"
              variant="quietDanger"
              icon={LogOut}
              onPress={() => setAsked({ id: me, name: "", me: true })}
            >
              {t("groups.people.leave")}
            </Button>
          )}
        </View>
      )}
    </View>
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
    <View className="gap-4">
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
      <View className="flex-row flex-wrap justify-end gap-2">
        <Button onPress={onClose} disabled={busy}>
          {t("groups.sheet.cancel")}
        </Button>
        <Button
          testID="confirm-add"
          variant="primary"
          disabled={count === 0}
          busy={busy}
          onPress={() => void add()}
        >
          {t("groups.people.addConfirm")}
        </Button>
      </View>
    </View>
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
      <Sheet open={open} onClose={() => setOpen(false)} title={t("groups.people.title")}>
        <View className="px-4">
          <AudienceList
            id={topic}
            botIds={[botId]}
            audience={audience}
            onChanged={() => {
              setOpen(false);
              onChanged();
            }}
          />
        </View>
      </Sheet>
    </>
  );
}
