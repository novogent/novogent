import type { Translated } from "../../translation";

export const transfer: Translated = {
  title: "Kolimine ja üleandmine",
  intro: "Vii see tööruum teise Novogenti või anna see kellelegi teisele üle.",
  settings: {
    title: "Tööruumi seaded",
    explain:
      "Ühes failis on tegevuspõhimõtted, eesmärgid ja projektid, iga Boti juht ja vastutusala ning eelarved. Teises Novogentis lisanduvad need omaniku muudatustena: igaüks on muudatuste logis ja seda saab tagasi võtta. Inimesed, ametinimetused ja ajalugu jäävad siia.",
    export: "Ekspordi seaded",
    exporting: "Eksportimine…",
    exportFailed: "Seadeid ei õnnestunud eksportida. Proovi uuesti.",
    import: "Impordi seaded",
    importing: "Importimine…",
    ownerOnly: "Seadeid saab importida ainult omanik.",
    notSettings: "See pole Novogenti seadete fail.",
    tooLong: "Selle faili tegevuspõhimõtted on Bottide juhiste jaoks liiga pikad.",
    unreachable:
      "Botte ei saa praegu lugeda, nii et midagi ei imporditud. Proovi hetke pärast uuesti.",
    importFailed: "Seadeid ei õnnestunud importida. Proovi uuesti.",
    done: "Seaded imporditud.",
    broughtIn: "Imporditud: {{list}}.",
    nothing: "Need seaded on selles tööruumis juba olemas.",
    match:
      "Midagi pole veel muutunud. Vali igale failis olevale Botile siit eraldi Bot. Kui ID on sama, saab Bot oma seaded failist.",
    choose: "Vali Bot",
    notEnough:
      "Saadaolevaid Botte on liiga vähe. Ühenda nende arvutid või impordi puuduvad Bottide failid ja vali siis seadete fail uuesti.",
    cycle: "Nii tekiks juhtide ahelas ring. Kontrolli valitud Botte ja tiimi struktuuri.",
    summary: {
      policy: "tegevuspõhimõtted",
      goals_one: "{{count}} eesmärk",
      goals_other: "{{count}} eesmärki",
      projects_one: "{{count}} projekt",
      projects_other: "{{count}} projekti",
      bots_one: "{{count}} Boti juht ja vastutusala",
      bots_other: "{{count}} Boti juhid ja vastutusalad",
      budgets_one: "{{count}} eelarve",
      budgets_other: "{{count}} eelarvet",
    },
  },
  bots: {
    title: "Botid",
    explain:
      "Iga Bot kolib omaette failina koos oma juhiste, mälu, oskuste ja rutiinidega. Võtmed ja sisselogimised jäävad siia.",
    export: "Ekspordi",
    exportFailed: "Botti {{name}} ei õnnestunud eksportida. Proovi uuesti.",
    import: "Impordi Boti fail",
  },
  owner: {
    title: "Omanikud",
    you: "Oled üks selle Novogenti omanikest: kutsud inimesi, muudad tegevuspõhimõtteid ja eelarveid ning vastad, kui Botid omanikelt midagi küsivad.",
    member:
      "Omanikud kutsuvad inimesi, muudavad tegevuspõhimõtteid ja eelarveid ning vastavad, kui Botid neilt midagi küsivad.",
    unknown: "Omanikke ei saa praegu lugeda.",
    nobody: "Kutsu enne keegi: omanikuks saab ainult inimene, kellel on konto.",
    switch: "{{name}} on omanik",
    last: "Vähemalt üks omanik peab jääma.",
    made: "{{name}} on nüüd omanik.",
    removed: "{{name}} on nüüd liige.",
    failed: "Seda ei õnnestunud muuta. Proovi uuesti.",
  },
  webhooks: {
    title: "Uuendamist vajavad webhookid",
    explain:
      "Keegi, kes pole enam omanik, teab nende webhookide salavõtmeid ja saab rutiine endiselt käivitada. Ava igaüks neist, loo uus salavõti ja kleebi see teenusesse, mis webhooki kasutab.",
    unknown: "Praegu ei saa kontrollida, millised webhookid vajavad uut salavõtit.",
  },
};
