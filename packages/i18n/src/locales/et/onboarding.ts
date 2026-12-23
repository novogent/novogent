import type { Translated } from "../../translation";

export const onboarding: Translated = {
  skip: "Jäta vahele",
  welcome: {
    title: "Saa tuttavaks: Novogent",
    body: "Botid teevad töö sinu eest ära, sinu enda arvutis.",
    start: "Alusta",
  },
  look: {
    title: "Sea enda järgi",
    body: "Vali keel ja kujundus. Saad neid seadetes igal ajal muuta.",
    detected: "Võetud selle seadme keelest.",
    fallback: "Novogent ei räägi veel selle seadme keelt, seega on alguses inglise keel.",
    continue: "Jätka",
  },
  ready: {
    title: "Ettevalmistamine",
    body: "Novogent ühendub Hermesega.",
    slow: "Veel käib. Esimene käivitus võib võtta minuti või paar.",
    failedTitle: "Hermesega ei saanud ühendust",
    failedBody:
      "Novogenti server ei saa Hermesega ühendust. Kontrolli, kas Hermes töötab, ja proovi uuesti.",
    retry: "Proovi uuesti",
    later: "Jäta praegu vahele",
  },
  connect: {
    title: "Ühenda mudel",
    body: "Sinu Botidel on mõtlemiseks vaja mudelit. Saad seda seadetes igal ajal vahetada.",
    checking: "Kontrollimine, kas Hermes saab seda kasutada…",
    unusable:
      "{{name}} on ühendatud, kuid Hermes ei saa seda veel kasutada. Proovi teist viisi või jäta vahele ja lahenda see seadetes.",
    unusableUnnamed:
      "Teenus on ühendatud, kuid Hermes ei saa seda veel kasutada. Proovi teist viisi või jäta vahele ja lahenda see seadetes.",
    unreachable:
      "Mudeli kontrollimiseks ei saa Hermesega ühendust. Kontrolli, kas see töötab, ja proovi uuesti.",
    localUnsupported: "See Hermes ei saa selles serveris mudeleid käivitada. Vali teine viis.",
    localEmpty: "Hermesel pole ühtegi mudelit, mis sellesse serverisse mahuks. Vali teine viis.",
    localStarting: "Allalaadimise alustamine…",
  },
  name: {
    title: "Mis saab sinu Boti nimeks?",
    body: "Sinu esimene vestlus on selle Botiga. Tema nime saad igal ajal muuta.",
  },
  purpose: {
    title: "Milleks tahad Novogenti kasutada?",
    body: "Sinu valikust sõltuvad menüü ja esimene vestlus Botiga. Kasutada saad kõiki võimalusi.",
    personal: {
      title: "Isiklik abiline",
      body: "Plaanin oma päeva ja hoian toimetustel silma peal.",
    },
    study: {
      title: "Õppimine ja uurimistöö",
      body: "Hoian lugemisvara korras ja jälgin, mida õpin.",
    },
    freelance: {
      title: "Vabakutseline töö ja projektid",
      body: "Haldan klienditöid ja tähtaegu.",
    },
    company: {
      title: "Ettevõte ja tiim",
      body: "Jagan tööd oma tiimi ja Bottide vahel.",
    },
    custom: {
      title: "Midagi muud",
      body: "Räägin oma Botile, mis mul mõttes on.",
    },
  },
  done: {
    title: "{{name}} on valmis",
    body: "Räägi oma Botile, milles kõigepealt abi vajad.",
    meet: "Saa tuttavaks: {{name}}",
    needsModel: "Ühenda seadetes mudel, et Bot saaks vastata.",
    start: "Alusta vestlust",
    lookFailed: "Põhibotile ei õnnestunud nime ja välimust anda. Saad neid muuta tema lehel.",
    setupFailed:
      "{{name}} ei saanud vestlust alustada. Proovi uuesti või jäta vahele, et vestlus avada.",
  },
  arrived: {
    title_one: "Sinu Bot on kohal",
    title_other: "Sinu Botid on kohal",
    withChats: "Kohal koos kõigi vestlustega: {{who}}.",
    ready_one: "{{who}} on valmis vestlema.",
    ready_other: "{{who}} on valmis vestlema.",
    more_one: "veel {{count}}",
    more_other: "veel {{count}}",
    faces: "+{{count}}",
    counts: "{{bots}} · {{chats}}",
    bots_one: "{{count}} Bot",
    bots_other: "{{count}} Botti",
    chats_one: "{{count}} vestlus",
    chats_other: "{{count}} vestlust",
    chatsCapped: "100+ vestlust",
    openChat: "Alusta vestlust",
    openRoster: "Vaata oma Botte",
  },
  waiting: {
    title: "Sinu tööruumi alles seadistatakse",
    body: "Novogenti seadistaja pole veel lõpetanud. Kui ta on valmis, läheb see leht ise edasi.",
    model: "Veel puudu: mudel, millega Botid mõtlevad.",
    bot: "Põhibot valmistub alles.",
    lookAround: "Vaata ikkagi ringi",
  },
};
