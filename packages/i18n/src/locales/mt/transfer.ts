import type { Translated } from "../../translation";

export const transfer: Translated = {
  title: "Mexxi u għaddi",
  intro:
    "Mexxi dan l-ispazju tax-xogħol għal installazzjoni oħra ta’ Novogent jew għaddih lil xi ħadd ieħor.",
  settings: {
    title: "Settings tal-ispazju tax-xogħol",
    explain:
      "Il-politika operattiva, l-għanijiet u l-proġetti, lil min jirrapporta kull Bot u x’jieħu ħsieb, u l-baġits, f’fajl wieħed. Meta timportah f’Novogent ieħor, jidħol bħala bidliet tas-sid, kull waħda fil-kronoloġija tal-bidliet u tista’ treġġagħha lura. In-nies, ir-rwoli u l-kronoloġija jibqgħu hawn.",
    export: "Esporta s-settings",
    exporting: "Qed jesporta…",
    exportFailed: "Is-settings ma ġewx esportati. Erġa’ pprova.",
    import: "Importa s-settings",
    importing: "Qed jimporta…",
    ownerOnly: "Is-sid biss jista’ jimporta s-settings.",
    notSettings: "Dan mhux fajl tas-settings ta’ Novogent.",
    tooLong: "Il-politika operattiva f’dak il-fajl twila wisq għall-istruzzjonijiet tal-Bots.",
    unreachable:
      "Bħalissa l-Bots mhux qed jirrispondu, u għalhekk ma ġie importat xejn. Erġa’ pprova ftit ieħor.",
    importFailed: "Is-settings ma ġewx importati. Erġa’ pprova.",
    done: "Is-settings ġew importati.",
    broughtIn: "Importati: {{list}}.",
    nothing: "Dan l-ispazju tax-xogħol diġà għandu dawn is-settings.",
    match:
      "Għadu ma nbidel xejn. Għal kull Bot fil-fajl, agħżel Bot differenti hawn. Il-Bots li l-ID tagħhom jaqbel iżommu s-settings mill-fajl.",
    choose: "Agħżel Bot",
    notEnough:
      "M’hemmx biżżejjed Bots disponibbli. Qabbad il-kompjuters tagħhom jew importa l-fajls tal-Bots li huma neqsin, imbagħad erġa’ agħżel il-fajl tas-settings.",
    cycle:
      "B’dawn l-għażliet il-Bots jispiċċaw jirrapportaw lil xulxin f’ċirku. Ara liema Bots għażilt u l-organigramma.",
    summary: {
      policy: "il-politika operattiva",
      goals_one: "għan wieħed",
      goals_two: "żewġ għanijiet",
      goals_few: "{{count}} għanijiet",
      goals_many: "{{count}}-il għan",
      goals_other: "{{count}} għan",
      projects_one: "proġett wieħed",
      projects_two: "żewġ proġetti",
      projects_few: "{{count}} proġetti",
      projects_many: "{{count}}-il proġett",
      projects_other: "{{count}} proġett",
      bots_one: "il-post u r-responsabbiltajiet ta’ Bot wieħed",
      bots_two: "il-post u r-responsabbiltajiet ta’ żewġ Bots",
      bots_few: "il-post u r-responsabbiltajiet ta’ {{count}} Bots",
      bots_many: "il-post u r-responsabbiltajiet ta’ {{count}}-il Bot",
      bots_other: "il-post u r-responsabbiltajiet ta’ {{count}} Bot",
      budgets_one: "baġit wieħed",
      budgets_two: "żewġ baġits",
      budgets_few: "{{count}} baġits",
      budgets_many: "{{count}}-il baġit",
      budgets_other: "{{count}} baġit",
    },
  },
  bots: {
    title: "Bots",
    explain:
      "Kull Bot jitmexxa f’fajl għalih, bl-istruzzjonijiet, il-memorja, il-ħiliet u r-rutini tiegħu. Iċ-ċwievet u d-dettalji tal-login jibqgħu hawn.",
    export: "Esporta",
    exportFailed: "Il-fajl ta’ {{name}} ma ġiex esportat. Erġa’ pprova.",
    import: "Importa fajl ta’ Bot",
  },
  owner: {
    title: "Sidien",
    you: "Int wieħed mis-sidien ta’ din l-installazzjoni: tistieden in-nies, tibdel il-politika operattiva u l-baġits, u twieġeb dak li jistaqsu l-Bots lis-sidien.",
    member:
      "Is-sidien jistiednu n-nies, jibdlu l-politika operattiva u l-baġits, u jwieġbu dak li jistaqsuhom il-Bots.",
    unknown: "Il-lista tas-sidien mhix qed tillowdja bħalissa.",
    nobody: "L-ewwel stieden lil xi ħadd: persuna bla kont ma tistax issir sid.",
    switch: "{{name}}: sid",
    last: "L-installazzjoni trid ikollha mill-inqas sid wieħed.",
    made: "{{name}}: issa sid.",
    removed: "{{name}}: issa membru.",
    failed: "Il-bidla ma saritx. Erġa’ pprova.",
  },
  webhooks: {
    title: "Webhooks x’iġġedded",
    explain:
      "Persuna li m’għadhiex sid taf is-sigrieti ta’ dawn il-webhooks u għadha tista’ tħaddem ir-rutini. Iftaħ kull wieħed, oħloq sigriet ġdid u ppejstjah fis-servizz li jsejjaħlu.",
    unknown: "Bħalissa ma jistax jidher liema webhooks jeħtieġu sigriet ġdid.",
  },
};
