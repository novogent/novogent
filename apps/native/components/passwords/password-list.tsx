import type { PasswordItem } from "@novogent/api/schemas/passwords";
import { usePasswordDetails, usePasswordGroups } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui-native/components/button";
import { ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import { CreditCard, KeyRound, MapPin, Trash2 } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { AskRemove } from "./ask-remove";

const ICONS = { login: KeyRound, card: CreditCard, address: MapPin } as const;

/** The Bot's saved items, grouped by kind; items from a password manager are read here only. */
export function PasswordList({
  items,
  sourceNames,
  removing,
  onRemove,
}: {
  items: PasswordItem[];
  sourceNames: Record<string, string>;
  removing: string | null;
  onRemove: (item: PasswordItem) => void;
}) {
  const { own, external } = usePasswordGroups(items, sourceNames);
  return (
    <>
      {own.map((group) => (
        <ListGroup key={group.id} title={group.title}>
          {group.items.map((item) => (
            <PasswordRow
              key={item.id}
              item={item}
              removing={removing === item.id}
              onRemove={() => onRemove(item)}
            />
          ))}
        </ListGroup>
      ))}
      {external.map((group) => (
        <ListGroup key={group.id} title={group.title}>
          {group.items.map((item) => (
            <PasswordRow key={item.id} item={item} removing={false} />
          ))}
        </ListGroup>
      ))}
    </>
  );
}

function PasswordRow({
  item,
  removing,
  onRemove,
}: {
  item: PasswordItem;
  removing: boolean;
  onRemove?: () => void;
}) {
  const { t } = useTranslation();
  const [confirming, setConfirming] = useState(false);
  const details = usePasswordDetails(item);
  return (
    <View>
      <Row
        testID="password-item"
        leading={<Tile icon={ICONS[item.kind]} />}
        title={item.label}
        subtitle={details || undefined}
        trailing={
          onRemove && !confirming ? (
            <IconButton
              testID="password-remove"
              icon={Trash2}
              label={t("passwords.remove", { label: item.label })}
              onPress={() => setConfirming(true)}
            />
          ) : undefined
        }
      />
      {confirming && onRemove ? (
        <AskRemove
          note={t("passwords.removeNote")}
          confirm={t("passwords.removeConfirm")}
          busy={removing}
          onRemove={onRemove}
          onCancel={() => setConfirming(false)}
        />
      ) : null}
    </View>
  );
}
