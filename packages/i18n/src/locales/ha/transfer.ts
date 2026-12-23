import type { Translated } from "../../translation";

export const transfer: Translated = {
  title: "Ƙaura da miƙawa",
  intro: "Ku matsar da wannan wurin aiki zuwa wani Novogent, ko ku miƙa shi ga wani.",
  settings: {
    title: "Saitunan wurin aiki",
    explain:
      "Manufar aiki, burika da shirye-shirye, wanda kowane Bot ke ƙarƙashinsa da abin da yake kula da shi, da kasafin kuɗi, duka a fayil ɗaya. Wani Novogent zai karɓe su a matsayin canje-canjen mai mallakarsa, kuma za a iya warware kowanne a tarihin canje-canje. Mutane, muƙamai da tarihi za su zauna a nan.",
    export: "Fitar da saituna",
    exporting: "Ana fitarwa…",
    exportFailed: "An kasa fitar da saitunan. Ku sake gwadawa.",
    import: "Shigo da saituna",
    importing: "Ana shigowa da su…",
    ownerOnly: "Mai mallaka kaɗai ke shigo da saituna.",
    notSettings: "Wannan ba fayil ɗin saitunan Novogent ba ne.",
    tooLong: "Manufar aikin da ke fayil ɗin ta yi tsawo da yawa ga umarnin Bots.",
    unreachable:
      "Yanzu ba za a iya karanta Bots ba, don haka ba a shigo da komai ba. Ku sake gwadawa nan da ɗan lokaci.",
    importFailed: "An kasa shigo da saitunan. Ku sake gwadawa.",
    done: "An shigo da saituna.",
    broughtIn: "An shigo da: {{list}}.",
    nothing: "Wannan wurin aiki na da waɗannan saitunan tuni.",
    match:
      "Babu abin da ya canza tukuna. Ku zaɓi Bot dabam a nan ga kowane Bot da ke fayil ɗin. Bots masu ID iri ɗaya za su riƙe saitunansu na fayil ɗin.",
    choose: "Zaɓi Bot",
    notEnough:
      "Bots da ake da su ba su isa ba. Ku haɗa kwamfutocinsu ko ku shigo da fayilolin Bots da ba su nan, sannan ku sake zaɓar fayil ɗin saituna.",
    cycle:
      "Da wannan zaɓin, wasu Bots za su kasance ƙarƙashin juna. Ku duba Bots da kuka zaɓa da tsarin tawaga.",
    summary: {
      policy: "manufar aiki",
      goals_one: "buri {{count}}",
      goals_other: "burika {{count}}",
      projects_one: "shiri {{count}}",
      projects_other: "shirye-shirye {{count}}",
      bots_one: "matsayi da bayanin Bot {{count}}",
      bots_other: "matsayi da bayanan Bots {{count}}",
      budgets_one: "kasafin kuɗi {{count}}",
      budgets_other: "kasafin kuɗi {{count}}",
    },
  },
  bots: {
    title: "Bots",
    explain:
      "Kowane Bot na ƙaura da fayil ɗinsa, tare da umarninsa, ƙwaƙwalwarsa, ƙwarewarsa da ayyukan kullum. Mabuɗai da bayanan shiga za su zauna a nan.",
    export: "Fitar",
    exportFailed: "An kasa fitar da {{name}}. Ku sake gwadawa.",
    import: "Shigo da fayil ɗin Bot",
  },
  owner: {
    title: "Masu mallaka",
    you: "Kuna cikin masu mallakar wannan Novogent: kuna gayyatar mutane, kuna canza manufar aiki da kasafin kuɗi, kuma kuna amsa tambayoyin Bots ga masu mallaka.",
    member:
      "Masu mallaka na gayyatar mutane, suna canza manufar aiki da kasafin kuɗi, kuma suna amsa tambayoyin Bots gare su.",
    unknown: "Yanzu ba za a iya karanta jerin masu mallaka ba.",
    nobody: "Ku fara gayyatar wani: mai asusu kaɗai zai iya zama mai mallaka.",
    switch: "Mai mallaka: {{name}}",
    last: "Dole a sami aƙalla mai mallaka ɗaya.",
    made: "Yanzu {{name}} na cikin masu mallaka.",
    removed: "Yanzu {{name}} na cikin mambobi.",
    failed: "An kasa canza wannan. Ku sake gwadawa.",
  },
  webhooks: {
    title: "Webhooks da za a sabunta",
    explain:
      "Wani da ba ya cikin masu mallaka yanzu ya san bayanan sirrin waɗannan webhooks ɗin, kuma har yanzu zai iya fara ayyukan kullum. Ku buɗe kowanne, ku ƙirƙiri sabon bayanin sirri, ku manna shi a sabis ɗin da ke kiransa.",
    unknown: "Yanzu ba za a iya duba webhooks da ke buƙatar sabon bayanin sirri ba.",
  },
};
