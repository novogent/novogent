import { SHAPE_SETTINGS, shapeDefaults, withSetting, type ShapeSettingId } from "@novogent/avatar";
import type { BotAvatar } from "@novogent/api/schemas/bots";
import { useTranslation } from "@novogent/i18n";
import { Slider } from "@novogent/ui/components/slider";
import { Switch } from "@novogent/ui/components/switch";
import { useId, type ReactNode } from "react";

/** What every section of the editor edits: the look, and how to change it. */
export interface LookProps {
  botId: string;
  hue: number;
  look: BotAvatar;
  /** Takes the changed look, and the Bot's hue where the change brings another. */
  onLook: (look: BotAvatar, hue?: number) => void;
}

/** A white card on the drawer's grey ground with its heading over it, and a value or reset beside. */
export function Card({
  title,
  aside,
  note,
  children,
}: {
  title: string;
  aside?: ReactNode;
  note?: ReactNode;
  children: (titleId: string) => ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id}>
      <div className="mb-1.5 flex min-h-5 items-baseline justify-between gap-3 px-1">
        <h3 id={id} className="text-footnote font-medium text-ink-2">
          {title}
        </h3>
        {aside ? <div className="min-w-0 truncate text-footnote text-ink-2">{aside}</div> : null}
      </div>
      <div className="card p-4">{children(id)}</div>
      {note ? <p className="mt-1.5 px-1 text-footnote text-pretty text-ink-2">{note}</p> : null}
    </section>
  );
}

/** A quiet word at a card's heading that puts its values back. */
export function ResetLink({ label, name, onReset }: ResetProps) {
  return (
    <button
      type="button"
      name={name}
      onClick={onReset}
      className="pressable relative rounded-sm font-medium text-ink before:absolute before:-inset-x-2 before:-inset-y-3.5"
    >
      {label}
    </button>
  );
}
interface ResetProps {
  label: string;
  name: string;
  onReset: () => void;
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
    <div
      data-habit={name}
      className="flex min-h-11 items-center justify-between gap-3 compact:min-h-9"
    >
      <span aria-hidden className="min-w-0 text-subhead text-pretty">
        {label}
      </span>
      <Switch label={label} checked={checked} onCheckedChange={onChange} />
    </div>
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
        name={id}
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
