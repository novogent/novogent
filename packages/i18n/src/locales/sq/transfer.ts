import type { Translated } from "../../translation";

export const transfer: Translated = {
  title: "Zhvendosja dhe dorëzimi",
  intro:
    "Zhvendose këtë hapësirë pune te një instalim tjetër i Novogent ose dorëzoja dikujt tjetër.",
  settings: {
    title: "Cilësimet e hapësirës së punës",
    explain:
      "Në një skedar të vetëm: politika operative, objektivat dhe projektet, te kush raporton çdo Bot dhe për çfarë kujdeset, si dhe buxhetet. Një Novogent tjetër i importon si ndryshime të pronarit të vet; secili del te historiku i ndryshimeve dhe mund të zhbëhet. Njerëzit, pozicionet dhe historiku mbeten këtu.",
    export: "Eksporto cilësimet",
    exporting: "Po eksportohen…",
    exportFailed: "Cilësimet nuk u eksportuan. Provo përsëri.",
    import: "Importo cilësimet",
    importing: "Po importohen…",
    ownerOnly: "Cilësimet i importon vetëm një pronar.",
    notSettings: "Ky nuk është skedar cilësimesh i Novogent.",
    tooLong: "Politika operative në atë skedar është shumë e gjatë për udhëzimet e Botëve.",
    unreachable: "Botët nuk lexohen dot tani, prandaj nuk u importua asgjë. Provo përsëri pas pak.",
    importFailed: "Cilësimet nuk u importuan. Provo përsëri.",
    done: "Cilësimet u importuan.",
    broughtIn: "U importuan: {{list}}.",
    nothing: "Kjo hapësirë pune i ka tashmë këto cilësime.",
    match:
      "Ende nuk ka ndryshuar asgjë. Për çdo Bot të skedarit zgjidh këtu një Bot të ndryshëm. Botët me të njëjtën ID marrin cilësimet e tyre nga skedari.",
    choose: "Zgjidh një Bot",
    notEnough:
      "Nuk ka mjaft Botë në dispozicion. Lidh kompjuterët e tyre ose importo skedarët e Botëve që mungojnë, pastaj zgjidhe përsëri skedarin e cilësimeve.",
    cycle:
      "Me këto zgjedhje, Botët do të raportonin në rreth te njëri-tjetri. Kontrollo Botët e zgjedhur dhe organigramën.",
    summary: {
      policy: "politika operative",
      goals_one: "{{count}} objektiv",
      goals_other: "{{count}} objektiva",
      projects_one: "{{count}} projekt",
      projects_other: "{{count}} projekte",
      bots_one: "vendi në organigramë dhe të dhënat e {{count}} Boti",
      bots_other: "vendi në organigramë dhe të dhënat e {{count}} Botëve",
      budgets_one: "{{count}} buxhet",
      budgets_other: "{{count}} buxhete",
    },
  },
  bots: {
    title: "Botët",
    explain:
      "Çdo Bot zhvendoset me skedarin e vet, bashkë me udhëzimet, kujtesën, aftësitë dhe rutinat. Çelësat dhe hyrjet mbeten këtu.",
    export: "Eksporto",
    exportFailed: "{{name}} nuk u eksportua. Provo përsëri.",
    import: "Importo një skedar Boti",
  },
  owner: {
    title: "Pronarët",
    you: "Ke rolin e pronarit në këtë instalim: fton njerëz, ndryshon politikën dhe buxhetet, dhe u përgjigjesh pyetjeve që Botët u bëjnë pronarëve.",
    member:
      "Pronarët ftojnë njerëz, ndryshojnë politikën dhe buxhetet, dhe u përgjigjen pyetjeve që u bëjnë Botët.",
    unknown: "Pronarët nuk lexohen dot tani.",
    nobody: "Më parë fto dikë: pronar bëhet vetëm kush ka llogari.",
    switch: "{{name}} ka rolin e pronarit",
    last: "Instalimit i duhet të paktën një pronar.",
    made: "{{name}} tani ka rolin e pronarit.",
    removed: "{{name}} tani ka rolin e anëtarit.",
    failed: "Ndryshimi nuk u bë. Provo përsëri.",
  },
  webhooks: {
    title: "Webhooke për t’u rinovuar",
    explain:
      "Dikush që nuk është më pronar i di sekretet e këtyre webhookeve dhe mund t’i nisë ende rutinat. Hapi një nga një, krijo një sekret të ri dhe ngjite te shërbimi që e thërret.",
    unknown: "Tani nuk kontrollohet dot cilëve webhooke u duhet një sekret i ri.",
  },
};
