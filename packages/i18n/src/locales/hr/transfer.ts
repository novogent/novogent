import type { Translated } from "../../translation";

export const transfer: Translated = {
  title: "Preseljenje i predaja",
  intro:
    "Preselite ovaj radni prostor na drugu instalaciju Novogenta ili ga predajte nekome drugom.",
  settings: {
    title: "Postavke radnog prostora",
    explain:
      "Ovlasti Botova, ciljevi i projekti, kome svaki Bot odgovara i koja su mu zaduženja te proračuni, sve u jednoj datoteci. Drugi Novogent sve to uvozi kao promjene svojeg vlasnika, a svaka se može poništiti u povijesti promjena. Ljudi, radna mjesta i povijest ostaju ovdje.",
    export: "Izvezi postavke",
    exporting: "Izvoz…",
    exportFailed: "Postavke nisu izvezene. Pokušajte ponovno.",
    import: "Uvezi postavke",
    importing: "Uvoz…",
    ownerOnly: "Postavke može uvesti samo vlasnik.",
    notSettings: "To nije Novogentova datoteka s postavkama.",
    tooLong: "Tekst ovlasti u toj je datoteci predug za upute Botovima.",
    unreachable:
      "Botovi trenutačno nisu dostupni pa ništa nije uvezeno. Pokušajte ponovno za koji trenutak.",
    importFailed: "Postavke nisu uvezene. Pokušajte ponovno.",
    done: "Postavke su uvezene.",
    broughtIn: "Uvezeno: {{list}}.",
    nothing: "Ovaj radni prostor već ima te postavke.",
    match:
      "Još ništa nije promijenjeno. Za svakog Bota iz datoteke ovdje odaberite po jednog Bota, svaki put drugog. Botovi s istim ID-om zadržavaju postavke iz datoteke.",
    choose: "Odaberite Bota",
    notEnough:
      "Nema dovoljno dostupnih Botova. Povežite njihova računala ili uvezite datoteke Botova koji nedostaju pa ponovno odaberite datoteku s postavkama.",
    cycle:
      "S ovim odabirom Botovi bi u krug odgovarali jedni drugima. Provjerite odabrane Botove i strukturu tima.",
    summary: {
      policy: "ovlasti Botova",
      goals_one: "{{count}} cilj",
      goals_few: "{{count}} cilja",
      goals_other: "{{count}} ciljeva",
      projects_one: "{{count}} projekt",
      projects_few: "{{count}} projekta",
      projects_other: "{{count}} projekata",
      bots_one: "mjesto u timu i zaduženja {{count}} Bota",
      bots_few: "mjesto u timu i zaduženja {{count}} Bota",
      bots_other: "mjesto u timu i zaduženja {{count}} Botova",
      budgets_one: "{{count}} proračun",
      budgets_few: "{{count}} proračuna",
      budgets_other: "{{count}} proračuna",
    },
  },
  bots: {
    title: "Botovi",
    explain:
      "Svaki Bot seli se u vlastitoj datoteci, zajedno s uputama, memorijom, vještinama i rutinama. Ključevi i prijave ostaju ovdje.",
    export: "Izvezi",
    exportFailed: "Bot {{name}} nije izvezen. Pokušajte ponovno.",
    import: "Uvezi Bota iz datoteke",
  },
  owner: {
    title: "Vlasnici",
    you: "Vi ste vlasnik ove instalacije: pozivate ljude, mijenjate ovlasti i proračune i odgovarate na ono što Botovi pitaju vlasnike.",
    member:
      "Vlasnici pozivaju ljude, mijenjaju ovlasti i proračune i odgovaraju na ono što Botovi pitaju vlasnike.",
    unknown: "Popis vlasnika trenutačno se ne može učitati.",
    nobody: "Prvo nekoga pozovite: vlasnik može postati samo osoba s računom.",
    switch: "{{name}} ima ulogu vlasnika",
    last: "Instalacija mora imati barem jednog vlasnika.",
    made: "{{name}} sada ima ulogu vlasnika.",
    removed: "{{name}} sada ima ulogu člana.",
    failed: "Promjena nije uspjela. Pokušajte ponovno.",
  },
  webhooks: {
    title: "Webhookovi koje treba obnoviti",
    explain:
      "Netko tko više nije vlasnik zna tajne ključeve ovih webhookova i još uvijek može pokretati rutine. Otvorite svaki, izradite novi tajni ključ i zalijepite ga u uslugu koja ga poziva.",
    unknown: "Trenutačno se ne može provjeriti kojim webhookovima treba novi tajni ključ.",
  },
};
