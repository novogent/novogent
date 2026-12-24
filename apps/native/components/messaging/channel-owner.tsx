import type { MessagingOverview } from "@novogent/api/schemas/messaging";
import { useChannelOwners } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Card } from "@novogent/ui-native/components/list";
import { Text } from "@novogent/ui-native/components/text";
import { View } from "react-native";

import { TextField } from "@/components/connections/fields";

/**
 * Names somebody who runs every command on a platform and answers the steps that wait for approval
 * there, by the platform's own id. Until somebody is named, those steps wait: the people a platform
 * lets in may only talk to the Bot. An owner also says here which of them is their own account, so
 * that what it writes to the Bot alone is their work.
 */
export function ChannelOwner({
  botId,
  name,
  platform,
  platformName,
  overview,
  ownNumber = false,
}: {
  botId: string;
  name: string;
  /** Hermes's id for the platform. */
  platform: string;
  platformName: string;
  overview: Pick<MessagingOverview, "owners" | "accounts" | "provesSender">;
  /** The Bot answers in the linked person's own chat, so nobody else is ever named there. */
  ownNumber?: boolean;
}) {
  const { t } = useTranslation();
  const form = useChannelOwners({ botId, platform, platformName, overview });
  const { phone, proven, people } = form;
  if (ownNumber && people.length === 0) return null;
  const notes = [
    ownNumber ? null : t("messaging.owner.note", { name, platform: platformName }),
    !ownNumber && platform === "telegram" ? t("messaging.owner.linked") : null,
    proven && people.length > 0 ? t("messaging.owner.accountNote", { name }) : null,
  ].filter(Boolean);
  return (
    <View testID="channel-owner" className="gap-3">
      <View className="gap-1 px-1">
        <Text size="footnote" tone="ink-2" strong accessibilityRole="header">
          {t("messaging.owner.title", { platform: platformName })}
        </Text>
        {notes.length > 0 ? (
          <Text size="footnote" tone="ink-2">
            {notes.join(" ")}
          </Text>
        ) : null}
      </View>
      {people.length > 0 ? (
        <Card>
          {people.map((each, index) => (
            <View key={each.id}>
              {index > 0 ? <View className="mx-4 h-px bg-line" /> : null}
              <View className="gap-2 px-4 py-2.5">
                <View>
                  <Text size="subhead" selectable style={{ writingDirection: "ltr" }}>
                    {each.shown}
                  </Text>
                  {each.whose ? (
                    <Text size="footnote" tone="ink-2">
                      {each.whose}
                    </Text>
                  ) : null}
                </View>
                <View className="flex-row flex-wrap gap-2">
                  {each.claimable ? (
                    <Button
                      size="sm"
                      busy={each.claiming}
                      disabled={form.busy}
                      accessibilityLabel={t(
                        each.claimed
                          ? "messaging.owner.unclaimNamed"
                          : "messaging.owner.claimNamed",
                        { id: each.shown },
                      )}
                      onPress={each.claim}
                    >
                      {t(each.claimed ? "messaging.owner.unclaim" : "messaging.owner.claim")}
                    </Button>
                  ) : null}
                  {ownNumber && each.decides ? null : (
                    <Button
                      size="sm"
                      variant="quietDanger"
                      busy={each.removing}
                      disabled={form.busy}
                      accessibilityLabel={t("messaging.owner.removeNamed", { id: each.shown })}
                      onPress={each.remove}
                    >
                      {t("messaging.people.remove")}
                    </Button>
                  )}
                </View>
              </View>
            </View>
          ))}
        </Card>
      ) : null}
      {ownNumber ? null : (
        <>
          <TextField
            id="channel-owner-id"
            label={t(phone ? "messaging.owner.phone" : "messaging.owner.field", {
              platform: platformName,
            })}
            hint={phone ? t("messaging.owner.phoneHint") : undefined}
            error={form.problem}
            value={form.typed}
            onChange={form.setTyped}
            onSubmitEditing={form.add}
            maxLength={200}
            keyboardType={phone ? "phone-pad" : undefined}
            autoComplete="off"
          />
          <Button
            testID="channel-owner-add"
            size="lg"
            busy={form.adding}
            disabled={!form.ready}
            onPress={form.add}
          >
            {t("messaging.owner.add")}
          </Button>
        </>
      )}
    </View>
  );
}
