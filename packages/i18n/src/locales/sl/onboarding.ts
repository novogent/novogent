import type { Translated } from "../../translation";

export const onboarding: Translated = {
  skip: "Preskoči",
  welcome: {
    title: "Spoznajte Novogent",
    body: "Boti, ki delajo za vas na vašem računalniku.",
    start: "Začni",
  },
  look: {
    title: "Prilagodite si ga",
    body: "Izberite jezik in videz. Kadar koli ju lahko spremenite v nastavitvah.",
    detected: "Izbrano po jeziku te naprave.",
    fallback: "Novogent še ne govori jezika te naprave, zato začne v angleščini.",
    continue: "Nadaljuj",
  },
  ready: {
    title: "Pripravljanje",
    body: "Novogent se povezuje s Hermesom.",
    slow: "Še malo. Prvi zagon lahko traja minuto ali dve.",
    failedTitle: "Hermes ni dosegljiv",
    failedBody:
      "Strežnik Novogent se ne more povezati s Hermesom. Preverite, ali Hermes deluje, in poskusite znova.",
    retry: "Poskusi znova",
    later: "Za zdaj preskoči",
  },
  connect: {
    title: "Povežite model",
    body: "Vaši Boti za razmišljanje potrebujejo model. Kadar koli ga lahko spremenite v nastavitvah.",
    checking: "Preverjanje, ali ga Hermes lahko uporablja…",
    unusable:
      "Storitev {{name}} je povezana, vendar je Hermes še ne more uporabljati. Poskusite drug način ali preskočite in to uredite v nastavitvah.",
    unusableUnnamed:
      "Storitev je povezana, vendar je Hermes še ne more uporabljati. Poskusite drug način ali preskočite in to uredite v nastavitvah.",
    unreachable:
      "Modela ni mogoče preveriti, ker Hermes ni dosegljiv. Preverite, ali deluje, in poskusite znova.",
    localUnsupported: "Ta Hermes na tem strežniku ne more zaganjati modelov. Izberite drug način.",
    localEmpty: "Hermes nima modela, ki bi ustrezal temu strežniku. Izberite drug način.",
    localStarting: "Začenjanje prenosa…",
  },
  name: {
    title: "Kako naj bo ime vašemu Botu?",
    body: "To je prvi Bot, s katerim se boste pogovarjali. Ime mu lahko kadar koli spremenite.",
  },
  purpose: {
    title: "Za kaj želite uporabljati Novogent?",
    body: "Izbira vpliva na meni in prvi klepet z vašim Botom. Na voljo so vam vse funkcije.",
    personal: {
      title: "Osebni pomočnik",
      body: "Načrtovanje dneva in pregled nad opravki.",
    },
    study: {
      title: "Učenje in raziskovanje",
      body: "Urejanje gradiva in spremljanje, kaj že znam.",
    },
    freelance: {
      title: "Samostojno delo in projekti",
      body: "Delo za stranke in roki.",
    },
    company: {
      title: "Podjetje in ekipa",
      body: "Porazdelitev dela med ekipo in Bote.",
    },
    custom: {
      title: "Nekaj drugega",
      body: "Botu povem, kaj imam v mislih.",
    },
  },
  done: {
    title: "Bot {{name}} je pripravljen",
    body: "Povejte svojemu Botu, pri čem naj vam najprej pomaga.",
    meet: "Spoznaj Bota {{name}}",
    needsModel: "V nastavitvah povežite model, da vam bo Bot lahko odgovarjal.",
    start: "Začni klepet",
    lookFailed:
      "Glavnemu Botu ni bilo mogoče nastaviti imena in videza. Spremenite ju lahko na njegovi strani.",
    setupFailed:
      "{{name}} ne more začeti pogovora. Poskusite znova ali preskočite in odprite klepet.",
  },
  arrived: {
    title_one: "Vaš Bot je tukaj",
    title_two: "Vaša Bota sta tukaj",
    title_few: "Vaši Boti so tukaj",
    title_other: "Vaši Boti so tukaj",
    withChats: "{{who}}, z vsemi klepeti vred.",
    ready_one: "{{who}} že čaka na klepet.",
    ready_two: "{{who}} že čakata na klepet.",
    ready_few: "{{who}} že čakajo na klepet.",
    ready_other: "{{who}} že čakajo na klepet.",
    more_one: "še {{count}} Bot",
    more_two: "še {{count}} Bota",
    more_few: "še {{count}} Boti",
    more_other: "še {{count}} Botov",
    faces: "+{{count}}",
    counts: "{{bots}} · {{chats}}",
    bots_one: "{{count}} Bot",
    bots_two: "{{count}} Bota",
    bots_few: "{{count}} Boti",
    bots_other: "{{count}} Botov",
    chats_one: "{{count}} klepet",
    chats_two: "{{count}} klepeta",
    chats_few: "{{count}} klepeti",
    chats_other: "{{count}} klepetov",
    chatsCapped: "Več kot 100 klepetov",
    openChat: "Začni klepet",
    openRoster: "Poglej svoje Bote",
  },
  waiting: {
    title: "Vaš delovni prostor se še pripravlja",
    body: "Oseba, ki je namestila Novogent, še ni končala. Ko bo, se ta stran nadaljuje sama.",
    model: "Manjka še model, s katerim bodo Boti razmišljali.",
    bot: "Glavni Bot se še pripravlja.",
    lookAround: "Vseeno se razglej",
  },
};
