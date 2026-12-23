import type { Translated } from "../../translation";

export const onboarding: Translated = {
  skip: "Preskočiť",
  welcome: {
    title: "Zoznámte sa s Novogentom",
    body: "Boty, ktoré pre vás pracujú na vašom vlastnom počítači.",
    start: "Začať",
  },
  look: {
    title: "Prispôsobte si ho",
    body: "Vyberte jazyk a vzhľad. Zmeniť ich môžete kedykoľvek v nastaveniach.",
    detected: "Podľa jazyka tohto zariadenia.",
    fallback: "Jazyk tohto zariadenia Novogent zatiaľ nepozná, preto začína v angličtine.",
    continue: "Pokračovať",
  },
  ready: {
    title: "Pripravuje sa",
    body: "Novogent sa pripája k Hermesu.",
    slow: "Ešte to trvá. Prvé spustenie môže zabrať minútu či dve.",
    failedTitle: "Nepodarilo sa spojiť s Hermesom",
    failedBody:
      "Server Novogentu sa nevie spojiť s Hermesom. Skontrolujte, či Hermes beží, a skúste to znova.",
    retry: "Skúsiť znova",
    later: "Zatiaľ preskočiť",
  },
  connect: {
    title: "Pripojte model",
    body: "Vaše Boty potrebujú model, s ktorým budú premýšľať. Zmeniť ho môžete kedykoľvek v nastaveniach.",
    checking: "Kontroluje sa, či ho Hermes môže používať…",
    unusable:
      "Služba {{name}} je pripojená, ale Hermes ju zatiaľ nemôže používať. Skúste inú možnosť alebo tento krok preskočte a vyriešte to v nastaveniach.",
    unusableUnnamed:
      "Služba je pripojená, ale Hermes ju zatiaľ nemôže používať. Skúste inú možnosť alebo tento krok preskočte a vyriešte to v nastaveniach.",
    unreachable:
      "Model sa nedá skontrolovať, lebo Hermes neodpovedá. Skontrolujte, či beží, a skúste to znova.",
    localUnsupported: "Tento Hermes nedokáže na tomto serveri spúšťať modely. Vyberte inú možnosť.",
    localEmpty:
      "Hermes nemá žiadny model, ktorý by sa na tento server zmestil. Vyberte inú možnosť.",
    localStarting: "Spúšťa sa sťahovanie…",
  },
  name: {
    title: "Ako sa má volať váš Bot?",
    body: "S týmto Botom si budete písať ako s prvým. Meno môžete kedykoľvek zmeniť.",
  },
  purpose: {
    title: "Na čo chcete Novogent používať?",
    body: "Podľa toho sa upraví ponuka a prvý čet s vaším Botom. Používať môžete všetky funkcie.",
    personal: {
      title: "Osobný asistent",
      body: "Naplánovať si deň a mať prehľad o povinnostiach.",
    },
    study: {
      title: "Štúdium a výskum",
      body: "Usporiadať si čítanie a sledovať, čo sa učím.",
    },
    freelance: {
      title: "Freelance a projekty",
      body: "Mať pod kontrolou prácu pre klientov a termíny.",
    },
    company: {
      title: "Firma a tím",
      body: "Rozdeliť prácu medzi tím a Boty.",
    },
    custom: {
      title: "Niečo iné",
      body: "Povedať Botovi, čo mám na mysli.",
    },
  },
  done: {
    title: "Bot {{name}} je pripravený",
    body: "Povedzte svojmu Botovi, s čím vám má pomôcť ako prvé.",
    meet: "Spoznajte Bota {{name}}",
    needsModel: "Aby váš Bot mohol odpovedať, pripojte v nastaveniach model.",
    start: "Začať konverzáciu",
    lookFailed:
      "Hlavnému Botovi sa nepodarilo nastaviť meno a vzhľad. Zmeniť ich môžete na jeho stránke.",
    setupFailed:
      "Bot {{name}} nedokázal začať konverzáciu. Skúste to znova alebo tento krok preskočte a otvorte čet.",
  },
  arrived: {
    title_one: "Váš Bot je tu",
    title_few: "Vaše Boty sú tu",
    title_many: "Vaše Boty sú tu",
    title_other: "Vaše Boty sú tu",
    withChats: "Aj so všetkými četmi: {{who}}.",
    ready_one: "{{who}} čaká na vašu prvú správu.",
    ready_few: "{{who}} čakajú na vašu prvú správu.",
    ready_many: "{{who}} čakajú na vašu prvú správu.",
    ready_other: "{{who}} čakajú na vašu prvú správu.",
    more_one: "{{count}} ďalší",
    more_few: "{{count}} ďalšie",
    more_many: "{{count}} ďalšieho",
    more_other: "{{count}} ďalších",
    faces: "+{{count}}",
    counts: "{{bots}} · {{chats}}",
    bots_one: "{{count}} Bot",
    bots_few: "{{count}} Boty",
    bots_many: "{{count}} Bota",
    bots_other: "{{count}} Botov",
    chats_one: "{{count}} čet",
    chats_few: "{{count}} čety",
    chats_many: "{{count}} četu",
    chats_other: "{{count}} četov",
    chatsCapped: "100+ četov",
    openChat: "Začať konverzáciu",
    openRoster: "Zobraziť Boty",
  },
  waiting: {
    title: "Váš pracovný priestor sa ešte nastavuje",
    body: "Kto inštaluje Novogent, ešte neskončil. Keď bude všetko hotové, táto stránka bude sama pokračovať.",
    model: "Ešte chýba model, s ktorým budú Boty premýšľať.",
    bot: "Hlavný Bot sa ešte pripravuje.",
    lookAround: "Aj tak sa porozhliadnuť",
  },
};
