import { hueName } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { BOT_HUES, hueHex, inkOn } from "@novogent/tokens";
import { Button } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImagePlus } from "lucide-react";
import { useEffect, useId, useState, type CSSProperties, type ReactNode } from "react";

import { ColourEntry } from "@/components/colour-entry";
import { RadioGrid } from "@/components/radio-grid";
import { PictureChoice } from "@/components/settings/picture-choice";
import { useDesktopCompanies } from "@/lib/desktop";
import { orpc } from "@/utils/orpc";

/** How a company looks: a palette hue, and a `#rrggbb` of the owner's own that replaces it. */
export interface CompanyLook {
  hue: number | null;
  colour: string | null;
}

/** How this company looks, as its server keeps it, its name and logo with it; null until read. */
export function useCompanyLook(): {
  name: string | null;
  hue: number;
  colour: string | null;
  logo: string | null;
} | null {
  const appearance = useQuery({
    ...orpc.company.appearance.queryOptions(),
    meta: { ownErrorState: true },
  });
  return appearance.data ?? null;
}

/**
 * What the company is called: the name its owner gave it, else, in the desktop app, the address
 * the app knows it by; null in a browser while it has no name.
 */
export function useCompanyName(): string | null {
  const look = useCompanyLook();
  const desktop = useDesktopCompanies()?.find((each) => each.current)?.label ?? null;
  return look?.name ?? desktop;
}

/**
 * The company's colour filling its tile, the one place it shows: a colour of the owner's own
 * exactly, else its palette hue's, with the ink that reads on it; a quiet fill before either is known.
 */
function companyPaint(look: CompanyLook): { className: string; style?: CSSProperties } {
  const colour = look.colour ?? (look.hue === null ? null : hueHex(look.hue));
  if (colour === null) return { className: "bg-fill-3 text-ink-2" };
  return {
    className: inkOn(colour) === "dark" ? "on-light text-ink" : "on-dark text-ink",
    style: { background: colour },
  };
}

/** The longest company name the server keeps (`companyNameSchema`). */
const NAME_MAX = 80;

/** The owner's name for the company, which the rail, the menus and the Company page show. */
export function CompanyName() {
  const look = useCompanyLook();
  if (look === null) return null;
  // Keyed on the stored name, so a name saved elsewhere starts the field over.
  return <NameForm key={look.name ?? ""} saved={look.name ?? ""} />;
}

function NameForm({ saved }: { saved: string }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState(saved);
  const save = useMutation(
    orpc.company.setName.mutationOptions({
      onSuccess: (look) => queryClient.setQueryData(orpc.company.appearance.queryKey(), look),
    }),
  );
  const next = draft.trim();
  return (
    <form
      data-company-name
      className="space-y-3 card p-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (next !== saved) save.mutate({ name: next || null });
      }}
    >
      <Field
        label={t("settings.company.name")}
        hint={t("settings.company.nameHint")}
        error={save.isError ? t("settings.company.nameFailed") : null}
      >
        {({ id, describedBy, invalid }) => (
          <Input
            id={id}
            name="company-name"
            autoComplete="organization"
            maxLength={NAME_MAX}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
          />
        )}
      </Field>
      <Button
        variant="primary"
        size="lg"
        type="submit"
        disabled={next === saved}
        busy={save.isPending}
      >
        {t("settings.company.saveName")}
      </Button>
    </form>
  );
}

/** The owner's choice of the company's colour, from the palette or their own, which everyone sees. */
export function CompanyColour() {
  const { t } = useTranslation();
  const id = useId();
  const queryClient = useQueryClient();
  const look = useCompanyLook();
  const save = useMutation(
    orpc.company.setAppearance.mutationOptions({
      onSuccess: (appearance) =>
        queryClient.setQueryData(orpc.company.appearance.queryKey(), appearance),
    }),
  );
  if (look === null) return null;
  const shown = save.isPending ? save.variables : look;

  return (
    <div className="space-y-2">
      <p id={`${id}-label`} className="px-4 text-footnote font-semibold text-ink-2">
        {t("settings.appearance.companyColour")}
      </p>
      <div data-company-colour-picker className="card p-2">
        <RadioGrid
          labelledBy={`${id}-label`}
          className="grid grid-cols-6 justify-items-center gap-y-1"
          options={BOT_HUES}
          // A colour of the owner's own checks no palette hue.
          value={shown.colour === null ? shown.hue : -1}
          onChange={(hue) => {
            if (hue !== shown.hue || shown.colour !== null) save.mutate({ hue, colour: null });
          }}
          label={(option) => t(`botEditor.colours.${hueName(option)}`)}
          render={(option, selected) => (
            <span className="relative grid size-11 place-items-center">
              <span
                aria-hidden
                className={`absolute inset-1.25 rounded-full border-2 border-ink transition-[opacity,transform] duration-300 ease-out ${selected ? "scale-100 opacity-100" : "scale-75 opacity-0"}`}
              />
              <span
                aria-hidden
                className="size-5.5 rounded-full"
                style={{ background: hueHex(option) }}
              />
            </span>
          )}
        />
        <ColourEntry
          colour={shown.colour ?? hueHex(shown.hue)}
          chosen={shown.colour !== null}
          onPick={(colour) => save.mutate({ hue: shown.hue, colour })}
        />
      </div>
      {save.isError ? (
        <p role="alert" className="px-4 text-footnote text-danger">
          {t("settings.appearance.companyColourFailed")}
        </p>
      ) : (
        <p className="px-4 text-footnote text-ink-2">
          {t("settings.appearance.companyColourNote")}
        </p>
      )}
    </div>
  );
}

/**
 * The company's logo round on its colour, which shows through a logo's clear parts; without a
 * logo, `empty` or the initial of a desktop workspace on the colour.
 */
export function CompanyLogoMark({
  look,
  className,
  empty = look.label ? (/[\p{L}\p{N}]/u.exec(look.label)?.[0] ?? "?").toLocaleUpperCase() : null,
}: {
  look: CompanyLook & { logo: string | null; label?: string };
  className: string;
  empty?: ReactNode;
}) {
  const paint = companyPaint(look);
  return (
    <span
      aria-hidden
      data-company-tile
      className={cn(
        "grid shrink-0 place-items-center overflow-hidden rounded-md",
        paint.className,
        className,
      )}
      style={paint.style}
    >
      {look.logo ? (
        <img src={look.logo} alt="" data-company-logo className="size-full object-contain" />
      ) : (
        empty
      )}
    </span>
  );
}

/** The owner's logo for the company, which everyone sees beside its colour. */
export function CompanyLogo() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const look = useCompanyLook();
  const save = useMutation(
    orpc.company.setLogo.mutationOptions({
      onSuccess: (appearance) =>
        queryClient.setQueryData(orpc.company.appearance.queryKey(), appearance),
    }),
  );
  if (look === null) return null;
  const shown = save.isPending ? { ...look, logo: save.variables.logo } : look;
  return (
    <PictureChoice
      label={t("settings.appearance.companyLogo")}
      action="company-logo"
      fit="contain"
      chosen={shown.logo !== null}
      saving={save.isPending}
      failed={save.isError ? t("settings.appearance.companyLogoFailed") : null}
      note={t("settings.appearance.companyLogoNote")}
      onPick={(logo) => save.mutate({ logo })}
      mark={
        <CompanyLogoMark
          look={shown}
          className="size-16"
          empty={<ImagePlus className="size-6" strokeWidth={1.75} />}
        />
      }
    />
  );
}

/**
 * The browser tab shows the company's logo once it has one, so a person with several companies
 * open tells their tabs apart; Novogent's icon comes back when the logo goes.
 */
export function useCompanyFavicon(): void {
  const logo = useCompanyLook()?.logo ?? null;
  useEffect(() => {
    if (logo === null) return;
    // The build's icons step out while the logo is in, since a browser picks among all of them.
    const built = [...document.head.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]')];
    for (const link of built) link.remove();
    const own = document.createElement("link");
    own.rel = "icon";
    own.href = logo;
    own.dataset.companyFavicon = "";
    document.head.append(own);
    return () => {
      own.remove();
      document.head.append(...built);
    };
  }, [logo]);
}
