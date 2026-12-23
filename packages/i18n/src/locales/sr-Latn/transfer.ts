import type { Translated } from "../../translation";

export const transfer: Translated = {
  title: "Premeštanje i predaja",
  intro:
    "Premestite ovaj radni prostor u drugu instalaciju Novogenta ili ga predajte nekom drugom.",
  settings: {
    title: "Podešavanja radnog prostora",
    explain:
      "Ovlašćenja Botova, ciljevi i projekti, kome svaki Bot odgovara i o čemu brine, kao i budžeti, sve u jednom fajlu. Drugi Novogent ih uvozi kao promene svog vlasnika, a svaka stoji u istoriji promena i može da se opozove. Ljudi, pozicije i istorija ostaju ovde.",
    export: "Izvezi podešavanja",
    exporting: "Izvozi se…",
    exportFailed: "Podešavanja nisu izvezena. Pokušajte ponovo.",
    import: "Uvezi podešavanja",
    importing: "Uvozi se…",
    ownerOnly: "Podešavanja može da uveze samo vlasnik.",
    notSettings: "To nije fajl sa podešavanjima Novogenta.",
    tooLong: "Ovlašćenja u tom fajlu su preduga za uputstva Botova.",
    unreachable:
      "Botovi trenutno nisu dostupni, pa ništa nije uvezeno. Pokušajte ponovo malo kasnije.",
    importFailed: "Podešavanja nisu uvezena. Pokušajte ponovo.",
    done: "Podešavanja su uvezena.",
    broughtIn: "Uvezeno: {{list}}.",
    nothing: "Ovaj radni prostor već ima ova podešavanja.",
    match:
      "Još ništa nije promenjeno. Svakom Botu iz fajla ovde dodelite po jednog Bota, svaki put drugog. Botovi čiji se ID poklapa dobijaju podešavanja iz fajla.",
    choose: "Izaberi Bota",
    notEnough:
      "Nema dovoljno dostupnih Botova. Povežite njihove računare ili uvezite fajlove Botova koji nedostaju, pa ponovo izaberite fajl sa podešavanjima.",
    cycle:
      "Ovako bi Botovi odgovarali jedan drugom ukrug. Proverite izbor Botova i strukturu tima.",
    summary: {
      policy: "ovlašćenja Botova",
      goals_one: "{{count}} cilj",
      goals_few: "{{count}} cilja",
      goals_other: "{{count}} ciljeva",
      projects_one: "{{count}} projekat",
      projects_few: "{{count}} projekta",
      projects_other: "{{count}} projekata",
      bots_one: "mesto u timu i zaduženja za {{count}} Bota",
      bots_few: "mesto u timu i zaduženja za {{count}} Bota",
      bots_other: "mesto u timu i zaduženja za {{count}} Botova",
      budgets_one: "{{count}} budžet",
      budgets_few: "{{count}} budžeta",
      budgets_other: "{{count}} budžeta",
    },
  },
  bots: {
    title: "Botovi",
    explain:
      "Svaki Bot se premešta kao zaseban fajl, sa svojim uputstvima, memorijom, veštinama i rutinama. Ključevi i prijave ostaju ovde.",
    export: "Izvezi",
    exportFailed: "Bot {{name}} nije izvezen. Pokušajte ponovo.",
    import: "Uvezi fajl Bota",
  },
  owner: {
    title: "Vlasnici",
    you: "Vi ste vlasnik ove instalacije: pozivate ljude, menjate ovlašćenja i budžete i odgovarate na ono što Botovi pitaju vlasnike.",
    member:
      "Vlasnici pozivaju ljude, menjaju ovlašćenja i budžete i odgovaraju na ono što Botovi pitaju vlasnike.",
    unknown: "Vlasnici trenutno ne mogu da se učitaju.",
    nobody: "Prvo pozovite nekoga: vlasnik može da bude samo osoba koja ima nalog.",
    switch: "{{name}} ima ulogu vlasnika",
    last: "Instalacija mora da ima bar jednog vlasnika.",
    made: "{{name}} sada ima ulogu vlasnika.",
    removed: "{{name}} sada ima ulogu člana.",
    failed: "Promena nije sačuvana. Pokušajte ponovo.",
  },
  webhooks: {
    title: "Webhookovi koje treba obnoviti",
    explain:
      "Neko ko više nije vlasnik zna tajne ključeve ovih webhookova, pa i dalje može da pokreće rutine. Otvorite svaki, napravite novi tajni ključ i nalepite ga u uslugu koja ga poziva.",
    unknown: "Trenutno ne može da se proveri kojim webhookovima je potreban novi tajni ključ.",
  },
};
