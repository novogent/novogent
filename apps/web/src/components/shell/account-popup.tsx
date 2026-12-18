import { TEXT_SIZES, THEMES, type TextSize, type Theme } from "@novogent/core";
import { languages, useTranslation } from "@novogent/i18n";
import { Popover, PopoverContent, PopoverTrigger } from "@novogent/ui/components/popover";
import { Segmented } from "@novogent/ui/components/segmented";
import { Select } from "@novogent/ui/components/select";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  ChevronRight,
  LogOut,
  Monitor,
  Moon,
  ShieldCheck,
  Sun,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { toast } from "sonner";

import type { DeferredPopupProps } from "@/components/deferred-popup";
import { turnOff as turnOffNotifications } from "@/components/notifications/device";
import { PersonMark } from "@/components/person-mark";
import { useLanguage, useTextSize } from "@/components/settings/preferences";
import { useTheme } from "@/components/theme-provider";
import { authClient } from "@/lib/auth-client";

const THEME_ICONS: Record<Theme, LucideIcon> = { light: Sun, dark: Moon, system: Monitor };

/** Each text size drawn as itself: an "A" that big, in px so the row shows sizes, not grows. */
const SIZE_PX: Record<TextSize, number> = {
  small: 11,
  default: 13,
  large: 15,
  larger: 17,
  largest: 19,
};

/**
 * The person's account card, from their button on the rail: who is signed in, their profile and
 * sign-in, how Novogent looks to them (theme, text size, language, one press each, kept with the
 * account) and signing out.
 */
export function AccountPopup({
  name,
  email,
  picture,
  trigger,
  open,
  onOpenChange,
}: DeferredPopupProps & { name: string; email: string; picture: string | null }) {
  const { t } = useTranslation();
  const close = () => onOpenChange(false);
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger {...trigger} />
      <PopoverContent
        side="right"
        align="end"
        sideOffset={10}
        aria-label={t("shell.rail.account")}
        data-account-card=""
        className="w-80 rounded-3xl p-2"
      >
        <div className="flex items-center gap-3 px-2 pt-2 pb-3">
          <PersonMark
            name={name || email}
            picture={picture}
            className="size-11 flex-none bg-fill-2 text-body text-ink"
          />
          <div className="min-w-0">
            {name ? <p className="truncate font-heading text-body text-ink">{name}</p> : null}
            {email ? <p className="truncate text-footnote text-ink-2">{email}</p> : null}
          </div>
        </div>
        <nav aria-label={t("shell.rail.account")} className="flex flex-col">
          <CardLink to="/settings/profile" icon={UserRound} onClick={close} data-account="profile">
            {t("settings.profile.title")}
          </CardLink>
          <CardLink to="/settings/security" icon={ShieldCheck} onClick={close}>
            {t("settings.rows.security")}
          </CardLink>
        </nav>
        <Divider />
        <Look />
        <Divider />
        <SignOut />
      </PopoverContent>
    </Popover>
  );
}

function CardLink({
  to,
  icon: Icon,
  onClick,
  children,
  ...data
}: {
  to: "/settings/profile" | "/settings/security";
  icon: LucideIcon;
  onClick: () => void;
  children: ReactNode;
} & { [hook: `data-${string}`]: string | undefined }) {
  return (
    <Link to={to} onClick={onClick} className={rowClass} {...data}>
      <RowTile icon={Icon} />
      <span className="min-w-0 flex-1 truncate">{children}</span>
      <ChevronRight aria-hidden className="size-4 text-ink-3" />
    </Link>
  );
}

const rowClass =
  "pressable flex h-11 items-center gap-3 rounded-2xl px-2 text-subhead font-medium text-ink hover:bg-fill-2 focus-visible:outline-2 focus-visible:outline-focus-ring";

function RowTile({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span aria-hidden className="grid size-8 flex-none place-items-center rounded-xl bg-fill-2">
      <Icon className="size-4.5" strokeWidth={1.75} />
    </span>
  );
}

/** Theme, text size and language, each a round track whose pill slides to the person's choice. */
function Look() {
  const { t } = useTranslation();
  const { theme, setTheme } = useTheme();
  const [textSize, setTextSize] = useTextSize();
  const [language, setLanguage] = useLanguage();
  const current: Theme = THEMES.find((value) => value === theme) ?? "system";
  return (
    <section aria-labelledby="account-look" className="flex flex-col gap-3 px-2 py-3">
      <h2 id="account-look" className="sr-only">
        {t("settings.appearance.title")}
      </h2>
      <LookRow label={t("settings.appearance.theme")}>
        <Segmented<Theme>
          legend={t("settings.appearance.theme")}
          value={current}
          onChange={setTheme}
          options={THEMES.map((value) => {
            const Icon = THEME_ICONS[value];
            const name = t(`settings.appearance.${value}`);
            return {
              value,
              name,
              label: (
                <span className="flex items-center gap-1.5">
                  <Icon className="size-4" strokeWidth={1.75} />
                  {name}
                </span>
              ),
            };
          })}
        />
      </LookRow>
      <LookRow label={t("settings.appearance.textSize")}>
        <Segmented<TextSize>
          legend={t("settings.appearance.textSize")}
          value={textSize}
          onChange={setTextSize}
          options={TEXT_SIZES.map((value) => ({
            value,
            name: t(`settings.appearance.${value}`),
            label: (
              <span className="font-heading leading-none" style={{ fontSize: SIZE_PX[value] }}>
                {t("settings.appearance.sample")}
              </span>
            ),
          }))}
        />
      </LookRow>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="account-language" className="px-1 text-footnote font-medium text-ink-2">
          {t("settings.language.title")}
        </label>
        {/* Each language is named in itself, so someone who cannot read the current one finds theirs. */}
        <Select
          id="account-language"
          name="language"
          value={language}
          onValueChange={setLanguage}
          options={languages.map((value) => ({ value, label: t(`settings.language.${value}`) }))}
          className="rounded-full"
        />
      </div>
      <p className="px-1 text-caption text-ink-3">{t("settings.appearance.note")}</p>
    </section>
  );
}

function LookRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <p aria-hidden className="px-1 text-footnote font-medium text-ink-2">
        {label}
      </p>
      {children}
    </div>
  );
}

function Divider() {
  return <span aria-hidden className="mx-2 my-1.5 block h-px bg-line" />;
}

function SignOut() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const signOut = async () => {
    // Signed out, this browser stops getting the person's notifications.
    await turnOffNotifications().catch(() => undefined);
    const result = await authClient.signOut().catch(() => null);
    if (!result || result.error) {
      toast.error(t("settings.signOutFailed"));
      return;
    }
    queryClient.clear();
    await navigate({ to: "/login", replace: true });
  };
  return (
    <button
      type="button"
      data-action="sign-out"
      onClick={() => void signOut()}
      className={`${rowClass} w-full text-start`}
    >
      <RowTile icon={LogOut} />
      <span className="min-w-0 flex-1 truncate">{t("settings.signOut")}</span>
    </button>
  );
}
