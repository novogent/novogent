import type { Translated } from "../../translation";

export const transfer: Translated = {
  title: "Selitev in predaja",
  intro:
    "Preselite ta delovni prostor v drugo namestitev Novogenta ali ga predajte nekomu drugemu.",
  settings: {
    title: "Nastavitve delovnega prostora",
    explain:
      "Pravilnik delovanja, cilji, projekti, proračuni ter podatki o tem, kdo je vodja posameznega Bota in za kaj Bot skrbi, vse v eni datoteki. Drugi Novogent nastavitve uvozi kot spremembe svojega lastnika; vsaka je v zgodovini sprememb in jo je mogoče razveljaviti. Ljudje, nazivi in zgodovina ostanejo tukaj.",
    export: "Izvozi nastavitve",
    exporting: "Izvažanje…",
    exportFailed: "Nastavitev ni bilo mogoče izvoziti. Poskusite znova.",
    import: "Uvozi nastavitve",
    importing: "Uvažanje…",
    ownerOnly: "Nastavitve lahko uvozi samo lastnik.",
    notSettings: "To ni datoteka z nastavitvami Novogenta.",
    tooLong: "Pravilnik delovanja v tej datoteki je predolg za navodila Botov.",
    unreachable:
      "Podatkov o Botih trenutno ni mogoče prebrati, zato ni nič uvoženo. Poskusite znova čez trenutek.",
    importFailed: "Nastavitev ni bilo mogoče uvoziti. Poskusite znova.",
    done: "Nastavitve so uvožene.",
    broughtIn: "Uvoženo: {{list}}.",
    nothing: "Ta delovni prostor že ima te nastavitve.",
    match:
      "Nič še ni spremenjeno. Za vsakega Bota iz datoteke izberite Bota v tem delovnem prostoru, vsakič drugega. Boti z enakim ID-jem obdržijo svoje nastavitve iz datoteke.",
    choose: "Izberi Bota",
    notEnough:
      "Na voljo ni dovolj Botov. Povežite njihove računalnike ali uvozite datoteke manjkajočih Botov, nato znova izberite datoteko z nastavitvami.",
    cycle:
      "S to izbiro bi nastal krog, v katerem so Boti vodje drug drugemu. Preverite izbrane Bote in organigram.",
    summary: {
      policy: "pravilnik delovanja",
      goals_one: "{{count}} cilj",
      goals_two: "{{count}} cilja",
      goals_few: "{{count}} cilji",
      goals_other: "{{count}} ciljev",
      projects_one: "{{count}} projekt",
      projects_two: "{{count}} projekta",
      projects_few: "{{count}} projekti",
      projects_other: "{{count}} projektov",
      bots_one: "vodja in vpis za {{count}} Bota",
      bots_two: "vodje in vpisi za {{count}} Bota",
      bots_few: "vodje in vpisi za {{count}} Bote",
      bots_other: "vodje in vpisi za {{count}} Botov",
      budgets_one: "{{count}} proračun",
      budgets_two: "{{count}} proračuna",
      budgets_few: "{{count}} proračuni",
      budgets_other: "{{count}} proračunov",
    },
  },
  bots: {
    title: "Boti",
    explain:
      "Vsak Bot se preseli kot svoja datoteka z navodili, spominom, veščinami in rutinami. Ključi in prijave ostanejo tukaj.",
    export: "Izvozi",
    exportFailed: "Bota {{name}} ni bilo mogoče izvoziti. Poskusite znova.",
    import: "Uvozi datoteko Bota",
  },
  owner: {
    title: "Lastniki",
    you: "V tej namestitvi imate vlogo lastnika: vabite ljudi, spreminjate pravilnik in proračune ter odgovarjate na vprašanja, ki jih Boti postavijo lastnikom.",
    member:
      "Lastniki vabijo ljudi, spreminjajo pravilnik in proračune ter odgovarjajo na vprašanja, ki jim jih postavijo Boti.",
    unknown: "Seznama lastnikov trenutno ni mogoče prebrati.",
    nobody: "Najprej koga povabite: lastnik lahko postane samo oseba z računom.",
    switch: "{{name}} ima vlogo lastnika",
    last: "Namestitev potrebuje vsaj enega lastnika.",
    made: "{{name}} ima zdaj vlogo lastnika.",
    removed: "{{name}} ima zdaj vlogo člana.",
    failed: "Tega ni bilo mogoče spremeniti. Poskusite znova.",
  },
  webhooks: {
    title: "Webhooki, ki jih je treba obnoviti",
    explain:
      "Nekdo, ki ni več lastnik, pozna skrivne ključe teh webhookov in lahko še vedno zažene rutine. Odprite vsakega, ustvarite nov skrivni ključ in ga prilepite v storitev, ki ga kliče.",
    unknown: "Trenutno ni mogoče preveriti, kateri webhooki potrebujejo nov skrivni ključ.",
  },
};
