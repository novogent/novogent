import { useTranslation } from "@novogent/i18n";
import { fieldClass } from "@novogent/ui/components/field";
import { cn } from "@novogent/ui/lib/utils";
import { HUE_WHEEL, readColor } from "@novogent/tokens";
import { useId, useState } from "react";

/**
 * A colour of one's own: the system's colour picker, or a colour typed as hex or rgb, which takes
 * effect on Enter or when the field loses focus. `colour` is the `#rrggbb` the picker opens on, and
 * `chosen` says it is the one in use, which the field then shows.
 */
export function ColourEntry({
  colour,
  chosen,
  onPick,
}: {
  colour: string;
  chosen: boolean;
  onPick: (colour: string) => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const shown = chosen ? colour : "";
  const [text, setText] = useState(shown);
  const [synced, setSynced] = useState(shown);
  const [invalid, setInvalid] = useState(false);
  // A colour picked elsewhere (the system picker, a swatch) replaces what the field holds.
  if (shown !== synced) {
    setSynced(shown);
    setText(shown);
  }

  const commit = () => {
    if (!text.trim()) {
      setInvalid(false);
      setText(shown);
      return;
    }
    const read = readColor(text);
    setInvalid(read === null);
    if (read === null) return;
    setText(read);
    if (read !== shown) onPick(read);
  };

  return (
    <div className="mt-1 px-1.5">
      <div className="flex items-center gap-2">
        <label
          title={t("common.colour.system")}
          className="relative pressable grid size-11 flex-none cursor-pointer place-items-center rounded-full has-focus-visible:ring-2 has-focus-visible:ring-focus-ring"
        >
          <span
            aria-hidden
            className={cn(
              "size-8 rounded-full",
              chosen && "ring-2 ring-accent ring-offset-2 ring-offset-bg",
            )}
            style={{ background: chosen ? colour : HUE_WHEEL }}
          />
          <input
            type="color"
            name="custom-colour"
            aria-label={t("common.colour.system")}
            value={colour}
            onChange={(event) => {
              setInvalid(false);
              onPick(event.target.value.toLowerCase());
            }}
            className="sr-only"
          />
        </label>
        <input
          type="text"
          name="custom-colour-text"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setInvalid(false);
          }}
          onBlur={commit}
          onKeyDown={(event) => {
            // Enter takes the colour here instead of submitting the form around the field.
            if (event.key !== "Enter") return;
            event.preventDefault();
            commit();
          }}
          aria-label={t("common.colour.label")}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? `${id}-invalid` : undefined}
          placeholder={t("common.colour.placeholder")}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          className={cn(
            fieldClass,
            "h-11 flex-1 rounded-full bg-fill-2 font-mono placeholder:font-sans placeholder:text-subhead",
          )}
        />
      </div>
      {invalid ? (
        <p id={`${id}-invalid`} role="alert" className="mt-1.5 px-4 text-footnote text-danger">
          {t("common.colour.invalid")}
        </p>
      ) : null}
    </div>
  );
}
