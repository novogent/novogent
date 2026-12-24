import type { AllowedPerson } from "@novogent/api/schemas/messaging";
import type { AccessRequestsState } from "@novogent/core";
import { useAllowedPerson } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { ListGroup, Row } from "@novogent/ui-native/components/list";
import { Notice } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { TriangleAlert } from "lucide-react-native";
import { View } from "react-native";

import { RequestCard } from "@/components/access/request-card";
import { PersonMark } from "@/components/marks";

/** The Bot page and each channel share the same request feed. */
export function RequestsUnavailable({ name }: { name: string }) {
  const { t } = useTranslation();
  return <Notice icon={TriangleAlert}>{t("messaging.request.botUnavailable", { name })}</Notice>;
}

/** Who is asking to message the Bot on one platform, and who it already answers there. */
export function People({
  botId,
  name,
  platform,
  access,
  allowed,
}: {
  botId: string;
  name: string;
  /** Hermes's id for the platform: `telegram`, `whatsapp`, `slack`, a plugin's. */
  platform: string;
  access: AccessRequestsState;
  allowed: AllowedPerson[];
}) {
  const { t } = useTranslation();
  const pending = access.requests.filter((request) => request.platform === platform);
  const people = allowed.filter((person) => person.platform === platform);
  const unavailable = access.status === "unreachable";
  if (pending.length === 0 && people.length === 0 && !unavailable) return null;
  return (
    <>
      {unavailable ? <RequestsUnavailable name={name} /> : null}
      {pending.length > 0 ? (
        <View className="gap-2">
          <Text size="footnote" tone="ink-2" strong accessibilityRole="header" className="px-1">
            {t("messaging.people.waiting")}
          </Text>
          {pending.map((request) => (
            <RequestCard
              key={request.requestId}
              request={request}
              access={access}
              density="compact"
            />
          ))}
        </View>
      ) : null}
      {people.length > 0 ? (
        <ListGroup title={t("messaging.people.allowed", { name })}>
          {people.map((person) => (
            <Person
              key={`${person.platform}:${person.userId}`}
              botId={botId}
              name={name}
              person={person}
            />
          ))}
        </ListGroup>
      ) : null}
    </>
  );
}

function Person({ botId, name, person }: { botId: string; name: string; person: AllowedPerson }) {
  const { t } = useTranslation();
  const { who, sure, busy, press } = useAllowedPerson(botId, name, person);
  const label = sure ? t("messaging.people.removeSure") : t("messaging.people.remove");
  return (
    <Row
      leading={<PersonMark name={who} picture={null} size={28} />}
      title={who}
      trailing={
        <Button
          testID="person-remove"
          variant={sure ? "danger" : "quiet"}
          size="sm"
          busy={busy}
          accessibilityLabel={`${label}, ${who}`}
          onPress={press}
        >
          {label}
        </Button>
      }
    />
  );
}
