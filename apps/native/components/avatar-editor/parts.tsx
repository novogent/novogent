import type { BotAvatar } from "@novogent/api/schemas/bots";
import { SHAPE_SETTINGS, shapeDefaults, type ShapeSettingId, withSetting } from "@novogent/avatar";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { ListGroup, Row } from "@novogent/ui-native/components/list";
import { Slider } from "@novogent/ui-native/components/slider";
import { Switch } from "@novogent/ui-native/components/switch";
import type { ReactNode } from "react";
import { View } from "react-native";

/** What every section of the editor edits: the look, and how to change it. */
export interface LookProps {
  botId: string;
  hue: number;
  look: BotAvatar;
  /** Takes the changed look, and the Bot's hue where the change brings another. */
  onLook: (look: BotAvatar, hue?: number) => void;
}

/** A white card on the editor's grey ground with its heading over it, and a value or reset beside. */
export function Card({
  title,
  aside,
  note,
  children,
}: {
  title: string;
  aside?: ReactNode;
  note?: string;
  children: ReactNode;
}) {
  return (
    <ListGroup title={title} aside={aside} footer={note}>
      <View className="gap-3 p-3">{children}</View>
    </ListGroup>
  );
}

/** A quiet word at a card's heading that puts its values back. */
export function ResetLink({
  label,
  name,
  onReset,
}: {
  label: string;
  name: string;
  onReset: () => void;
}) {
  return (
    <Button testID={name} variant="quiet" size="sm" onPress={onReset}>
      {label}
    </Button>
  );
}

/** One habit, on or off. */
export function ToggleRow({
  label,
  name,
  checked,
  onChange,
}: {
  label: string;
  name: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <Row
      title={label}
      trailing={
        <Switch
          testID={`habit-${name}`}
          label={label}
          checked={checked}
          onCheckedChange={onChange}
        />
      }
    />
  );
}

const WHOLE: ReadonlySet<ShapeSettingId> = new Set(["petals", "sides", "arms"]);

/** The sliders for some of the shape's settings, in the shape's own order. */
export function ShapeSliders({
  look,
  onLook,
  settings,
}: Pick<LookProps, "look" | "onLook"> & { settings: (id: ShapeSettingId) => boolean }) {
  const { t } = useTranslation();
  const own = shapeDefaults(look.shape, look.tune);
  return SHAPE_SETTINGS[look.shape]
    .filter(({ id }) => settings(id))
    .map(({ id, min, max, step }) => (
      <Slider
        key={id}
        testID={`shape-${id}`}
        label={t(`avatar.settings.${id}`)}
        min={min}
        max={max}
        step={step}
        value={look.tune[id] ?? own[id] ?? min}
        // Counts and angles read as they are; the rest only mean "how far along".
        format={(value) =>
          WHOLE.has(id)
            ? String(value)
            : id === "rotation"
              ? `${value}°`
              : `${Math.round(((value - min) / (max - min)) * 100)}`
        }
        onChange={(value) => onLook(withSetting(look, { [id]: value }))}
      />
    ));
}

/** The look with these settings of its shape back at the shape's own values. */
export function withoutSettings(look: BotAvatar, drop: (id: ShapeSettingId) => boolean): BotAvatar {
  const kept = Object.entries(look.tune).filter(([id]) => !drop(id as ShapeSettingId));
  return { ...look, tune: Object.fromEntries(kept) };
}

/** Where the eyes sit on the head, which the Face section holds. */
export const isEyeSetting = (id: ShapeSettingId) => id === "eyeHeight" || id === "eyeSize";
