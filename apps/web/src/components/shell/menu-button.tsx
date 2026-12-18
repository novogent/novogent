import { useTranslation } from "@novogent/i18n";
import { Menu } from "lucide-react";

import { CompanyLogoMark, useCompanyLook } from "@/components/company/appearance";
import { NovogentMark } from "@/components/novogent-mark";

import { setMenuOpen, useMenuOpen } from "./menu-state";

/**
 * Opens the phone's menu from the start of a tab page's bar: the company's round tile (its logo on
 * its colour, else Novogent's mark on a white disc), with the menu's mark in the ink at its corner.
 */
export function MenuButton() {
  const { t } = useTranslation();
  const open = useMenuOpen();
  const look = useCompanyLook();
  return (
    <button
      type="button"
      data-menu-open
      aria-label={t("shell.menu.open")}
      aria-haspopup="dialog"
      aria-expanded={open}
      onClick={() => setMenuOpen(true)}
      className="pressable relative grid size-11 flex-none place-items-center rounded-full"
    >
      {look ? (
        <CompanyLogoMark
          look={look}
          className="size-11 rounded-full"
          empty={<NovogentMark className="size-6" />}
        />
      ) : (
        <span aria-hidden className="grid size-11 place-items-center rounded-full bg-elevated">
          <NovogentMark className="size-6 text-ink" />
        </span>
      )}
      <span
        aria-hidden
        className="absolute -end-0.5 -bottom-0.5 grid size-4.5 place-items-center rounded-full bg-accent text-accent-ink ring-2 ring-bg"
      >
        <Menu className="size-2.5" strokeWidth={3} />
      </span>
    </button>
  );
}
