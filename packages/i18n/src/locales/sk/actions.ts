import type { Translated } from "../../translation";

export const actions: Translated = {
  open: "Činnosť Bota {{name}}",
  openNote_one: "Posledný deň",
  openNote_few: "Posledné {{count}} dni",
  openNote_many: "Posledných {{count}} dňa",
  openNote_other: "Posledných {{count}} dní",
  title: "Činnosť Bota {{name}}",
  intro_one:
    "Všetky nástroje, ktoré {{name}} používa, aj s časom, od najnovších. Novogent uchováva len krátke zhrnutie, a to jeden deň.",
  intro_few:
    "Všetky nástroje, ktoré {{name}} používa, aj s časom, od najnovších. Novogent uchováva len krátke zhrnutie, a to {{count}} dni.",
  intro_many:
    "Všetky nástroje, ktoré {{name}} používa, aj s časom, od najnovších. Novogent uchováva len krátke zhrnutie, a to {{count}} dňa.",
  intro_other:
    "Všetky nástroje, ktoré {{name}} používa, aj s časom, od najnovších. Novogent uchováva len krátke zhrnutie, a to {{count}} dní.",
  empty_one: "Bot {{name}} za posledný deň nepoužil žiadny nástroj.",
  empty_few: "Bot {{name}} za posledné {{count}} dni nepoužil žiadny nástroj.",
  empty_many: "Bot {{name}} za posledných {{count}} dňa nepoužil žiadny nástroj.",
  empty_other: "Bot {{name}} za posledných {{count}} dní nepoužil žiadny nástroj.",
  loadFailed: "Činnosť Bota {{name}} sa teraz nedá načítať.",
  error: "Zlyhalo",
  blocked: "Zastavené ešte pred spustením",
  private: "V konverzácii niekoho iného",
  earlier: "Zobraziť staršie",
};
