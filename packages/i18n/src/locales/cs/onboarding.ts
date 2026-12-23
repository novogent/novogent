import type { Translated } from "../../translation";

export const onboarding: Translated = {
  skip: "Přeskočit",
  welcome: {
    title: "Seznamte se s Novogentem",
    body: "Boti, kteří pro vás pracují na vašem vlastním počítači.",
    start: "Začít",
  },
  look: {
    title: "Přizpůsobte si Novogent",
    body: "Vyberte jazyk a vzhled. Obojí můžete kdykoli změnit v Nastavení.",
    detected: "Podle jazyka tohoto zařízení.",
    fallback: "Jazyk tohoto zařízení Novogent zatím neumí, takže začíná v angličtině.",
    continue: "Pokračovat",
  },
  ready: {
    title: "Příprava",
    body: "Novogent se připojuje k Hermesu.",
    slow: "Pořád to běží. První spuštění může trvat minutu nebo dvě.",
    failedTitle: "Hermes neodpovídá",
    failedBody:
      "Server Novogentu se nemůže spojit s Hermesem. Zkontrolujte, jestli Hermes běží, a zkuste to znovu.",
    retry: "Zkusit znovu",
    later: "Zatím přeskočit",
  },
  connect: {
    title: "Propojte model",
    body: "Vaši Boti potřebují model, aby mohli přemýšlet. Kdykoli ho můžete změnit v Nastavení.",
    checking: "Kontrola, jestli ho Hermes může použít…",
    unusable:
      "Služba {{name}} je propojená, ale Hermes ji zatím nemůže použít. Zkuste to jinak, nebo krok přeskočte a vyřešte to v Nastavení.",
    unusableUnnamed:
      "Služba je propojená, ale Hermes ji zatím nemůže použít. Zkuste to jinak, nebo krok přeskočte a vyřešte to v Nastavení.",
    unreachable:
      "Model nejde ověřit, Hermes neodpovídá. Zkontrolujte, jestli běží, a zkuste to znovu.",
    localUnsupported: "Tento Hermes na tomto serveru modely spouštět neumí. Vyberte jinou možnost.",
    localEmpty:
      "Hermes nemá žádný model, který by se na tento server vešel. Vyberte jinou možnost.",
    localStarting: "Zahajování stahování…",
  },
  name: {
    title: "Jak se má váš Bot jmenovat?",
    body: "Právě s tímto Botem začnete chatovat. Jméno mu můžete kdykoli změnit.",
  },
  purpose: {
    title: "K čemu chcete Novogent používat?",
    body: "Podle toho se připraví nabídka a první chat s vaším Botem. Všechny funkce máte k dispozici tak jako tak.",
    personal: {
      title: "Osobní asistent",
      body: "Plánovat můj den a hlídat, co je potřeba zařídit.",
    },
    study: {
      title: "Studium a výzkum",
      body: "Uspořádat, co čtu, a sledovat, co se učím.",
    },
    freelance: {
      title: "Práce na volné noze",
      body: "Řídit zakázky pro klienty a hlídat termíny.",
    },
    company: {
      title: "Firma a tým",
      body: "Rozdělovat práci mezi můj tým a Boty.",
    },
    custom: {
      title: "Něco jiného",
      body: "Popsat Botovi, co mám v plánu.",
    },
  },
  done: {
    title: "Bot {{name}} je připravený",
    body: "Napište mu, s čím chcete nejdřív pomoct.",
    meet: "Seznámit se s Botem {{name}}",
    needsModel: "Aby vám Bot mohl odpovídat, propojte v Nastavení model.",
    start: "Začít chatovat",
    lookFailed:
      "Hlavnímu Botovi se nepodařilo nastavit jméno a vzhled. Změníte je na jeho stránce.",
    setupFailed:
      "Bot {{name}} nedokázal začít konverzaci. Zkuste to znovu, nebo krok přeskočte a otevřete chat.",
  },
  arrived: {
    title_one: "Váš Bot je tady",
    title_few: "Vaši Boti jsou tady",
    title_many: "Vaši Boti jsou tady",
    title_other: "Vaši Boti jsou tady",
    withChats: "Přesunuto i se všemi chaty: {{who}}.",
    ready_one: "{{who}} je v chatu k dispozici.",
    ready_few: "{{who}} jsou v chatu k dispozici.",
    ready_many: "{{who}} jsou v chatu k dispozici.",
    ready_other: "{{who}} jsou v chatu k dispozici.",
    more_one: "{{count}} další",
    more_few: "{{count}} další",
    more_many: "{{count}} dalšího",
    more_other: "{{count}} dalších",
    faces: "+{{count}}",
    counts: "{{bots}} · {{chats}}",
    bots_one: "{{count}} Bot",
    bots_few: "{{count}} Boti",
    bots_many: "{{count}} Bota",
    bots_other: "{{count}} Botů",
    chats_one: "{{count}} chat",
    chats_few: "{{count}} chaty",
    chats_many: "{{count}} chatu",
    chats_other: "{{count}} chatů",
    chatsCapped: "Přes 100 chatů",
    openChat: "Začít chatovat",
    openRoster: "Zobrazit Boty",
  },
  waiting: {
    title: "Váš pracovní prostor se ještě připravuje",
    body: "Ten, kdo nainstaloval Novogent, ještě nastavení nedokončil. Až bude hotové, tato stránka bude sama pokračovat.",
    model: "Ještě chybí model, který budou Boti používat.",
    bot: "Hlavní Bot se ještě připravuje.",
    lookAround: "Přesto se rozhlédnout",
  },
};
