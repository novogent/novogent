import type { Translated } from "../../translation";

export const onboarding: Translated = {
  skip: "Overslaan",
  welcome: {
    title: "Maak kennis met Novogent",
    body: "Bots die voor je werken, op je eigen computer.",
    start: "Aan de slag",
  },
  look: {
    title: "Zoals jij het wilt",
    body: "Kies een taal en een thema. Je kunt ze altijd wijzigen in Instellingen.",
    detected: "Overgenomen van de taal van dit apparaat.",
    fallback: "Novogent spreekt de taal van dit apparaat nog niet en begint daarom in het Engels.",
    continue: "Doorgaan",
  },
  ready: {
    title: "Even voorbereiden",
    body: "Novogent maakt verbinding met Hermes.",
    slow: "Nog bezig. De eerste keer starten kan een paar minuten duren.",
    failedTitle: "Hermes is niet bereikbaar",
    failedBody:
      "De Novogent-server kan Hermes niet bereiken. Controleer of Hermes draait en probeer het opnieuw.",
    retry: "Opnieuw proberen",
    later: "Nu overslaan",
  },
  connect: {
    title: "Koppel een model",
    body: "Je Bots hebben een model nodig om na te denken. Je kunt het altijd wijzigen in Instellingen.",
    checking: "Controleren of Hermes het kan gebruiken…",
    unusable:
      "{{name}} is gekoppeld, maar Hermes kan er nog niets mee. Probeer een andere manier, of sla dit over en regel het later in Instellingen.",
    unusableUnnamed:
      "De dienst is gekoppeld, maar Hermes kan er nog niets mee. Probeer een andere manier, of sla dit over en regel het later in Instellingen.",
    unreachable:
      "Het model controleren lukt nu niet, omdat Hermes niet bereikbaar is. Controleer of Hermes draait en probeer het opnieuw.",
    localUnsupported:
      "Deze Hermes kan geen modellen op deze server draaien. Kies een andere manier.",
    localEmpty: "Hermes heeft geen modellen die op deze server passen. Kies een andere manier.",
    localStarting: "Download starten…",
  },
  name: {
    title: "Hoe gaat je Bot heten?",
    body: "Met deze Bot praat je als eerste. Je kunt de naam altijd wijzigen.",
  },
  purpose: {
    title: "Waarvoor wil je Novogent gebruiken?",
    body: "Je keuze bepaalt hoe het menu en de eerste chat met je Bot eruitzien. Je kunt altijd alles gebruiken.",
    personal: {
      title: "Persoonlijke assistent",
      body: "Mijn dag plannen en bijhouden wat ik nog moet regelen.",
    },
    study: {
      title: "Studie en onderzoek",
      body: "Mijn leeswerk ordenen en bijhouden wat ik leer.",
    },
    freelance: {
      title: "Freelancen en projecten",
      body: "Werk voor klanten en deadlines bijhouden.",
    },
    company: {
      title: "Bedrijf en team",
      body: "Werk verdelen over mijn team en Bots.",
    },
    custom: {
      title: "Iets anders",
      body: "Mijn Bot vertellen wat ik in gedachten heb.",
    },
  },
  done: {
    title: "{{name}} staat klaar",
    body: "Vertel je Bot waar je als eerste hulp bij wilt.",
    meet: "Kennismaken met {{name}}",
    needsModel: "Koppel een model in Instellingen, zodat je Bot kan antwoorden.",
    start: "Beginnen met chatten",
    lookFailed:
      "Het is niet gelukt om de hoofdbot een naam en uiterlijk te geven. Je kunt ze op de pagina van de Bot wijzigen.",
    setupFailed:
      "{{name}} kon het gesprek niet beginnen. Probeer het opnieuw of sla dit over om de chat te openen.",
  },
  arrived: {
    title_one: "Je Bot is er",
    title_other: "Je Bots zijn er",
    withChats: "Meegekomen, met alle chats: {{who}}.",
    ready_one: "{{who}} staat klaar om te chatten.",
    ready_other: "{{who}} staan klaar om te chatten.",
    more_one: "nog {{count}}",
    more_other: "nog {{count}}",
    faces: "+{{count}}",
    counts: "{{bots}} · {{chats}}",
    bots_one: "{{count}} Bot",
    bots_other: "{{count}} Bots",
    chats_one: "{{count}} chat",
    chats_other: "{{count}} chats",
    chatsCapped: "100+ chats",
    openChat: "Beginnen met chatten",
    openRoster: "Je Bots bekijken",
  },
  waiting: {
    title: "Je werkruimte wordt nog ingesteld",
    body: "Degene die Novogent heeft geïnstalleerd, is nog niet klaar. Daarna gaat deze pagina vanzelf verder.",
    model: "Nog nodig: een model waarmee de Bots kunnen nadenken.",
    bot: "De hoofdbot wordt nog klaargezet.",
    lookAround: "Toch alvast rondkijken",
  },
};
