import type { Translated } from "../../translation";

export const botSettings: Translated = {
  row: "Hoe {{name}} werkt",
  rowNote: "Limieten, snelheid en meer",
  title: "Hoe {{name}} werkt",
  intro:
    "Hermes kiest voor elk van deze instellingen een goede waarde. Wijzig er alleen een als je iets mist. Een wijziging gaat in bij de volgende nieuwe chat of zodra Hermes deze chat opnieuw opent.",
  loadError:
    "De instellingen laden is niet gelukt. Controleer of Hermes draait en probeer het opnieuw.",
  groups: {
    work: "Hoelang de Bot doorwerkt",
    summary: "Lange chats samenvatten",
    helpers: "Helpers",
    time: "Tijdslimieten",
    speed: "Snelheid",
    channels: "In berichtenapps",
  },
  summaryNote: "Wijzigingen hier gaan in vanaf het volgende bericht.",
  helpersNote:
    "Helpers zijn kopieën van de Bot die tegelijk aan onderdelen van een grote taak werken.",
  known: {
    maxTurns: "Stappen per bericht",
    maxTurnsNote: "Elke tool die de Bot gebruikt, telt als een stap. Bij de limiet stopt de Bot.",
    runBudget: "Tijd per bericht",
    runBudgetNote: "Als deze tijd bijna om is, krijgt de Bot de vraag om af te ronden.",
    summarize: "Lange chats samenvatten",
    summarizeNote:
      "Oudere berichten worden samengevat, zodat een chat nooit te lang wordt voor het model.",
    summarizeAt: "Samenvatten zodra het geheugen van het model zo vol is",
    summarizeAtNote:
      "Bij modellen met een klein geheugen gebeurt dit pas als het minstens 75% vol is.",
    helpersAtOnce: "Aantal helpers tegelijk",
    helpersAtOnceNote: "Met meer helpers is het werk eerder klaar, maar het kost ook meer.",
    helperSteps: "Stappen per helper",
    helperStepsNote: "Bij de limiet stopt een helper.",
    questionWait: "Wachten op je antwoord",
    questionWaitNote: "Als de Bot je iets vraagt, gaat die na deze tijd zonder je antwoord verder.",
    helperIdle: "Wachten op een vastgelopen helper",
    helperIdleNote: "Een helper die zo lang niet verder komt, wordt gestopt.",
    fast: "Snelle antwoorden",
    fastNote: "Alleen sommige modellen kunnen sneller antwoorden, en meestal kost dat meer.",
    streaming: "Antwoorden tonen terwijl ze worden geschreven",
    streamingNote:
      "Gaat in zodra de berichtenapps opnieuw starten. Alleen sommige apps kunnen dit tonen.",
    interim: "Tussendoor vertellen wat de Bot doet",
    interimNote:
      "Korte berichten terwijl de Bot werkt, vóór het uiteindelijke antwoord. Ook in Novogent.",
    footer: "Details onder antwoorden zetten",
    footerNote: "Een regel met het model en hoe vol het geheugen daarvan is.",
  },
  fast: {
    off: "Uit",
    fast: "Altijd",
    auto: "Begin van elk antwoord",
    cold: "Eerste antwoord in een chat",
  },
  noLimit: "Geen limiet",
  steps_one: "{{count}} stap",
  steps_other: "{{count}} stappen",
  helpers_one: "{{count}} helper",
  helpers_other: "{{count}} helpers",
  full: "{{percent}} vol",
  standard: "Standaard in Hermes: {{value}}",
  reset: "Terug naar standaard",
  resetNamed: "“{{setting}}” terug naar standaard",
  saved: "“{{setting}}” opgeslagen.",
  applies: {
    now: "Dit gaat in vanaf het volgende bericht.",
    nextSession: "Dit gaat in bij de volgende nieuwe chat of zodra Hermes deze chat opnieuw opent.",
    messagingRestart: "Dit gaat in zodra de berichtenapps opnieuw starten.",
  },
  undo: "Ongedaan maken",
  undone: "Ongedaan gemaakt. De instelling is weer zoals die was.",
  failed: "De instelling opslaan is niet gelukt. Probeer het opnieuw.",
  refused: "Hermes accepteert deze waarde niet.",
  changes: "Logboek",
  advanced: {
    title: "Geavanceerd",
    note: "Alle andere instellingen van Hermes, in de woorden van Hermes zelf. Met een verkeerde waarde kan de Bot stoppen met werken.",
    search: "Alle instellingen doorzoeken",
    none: "Geen instelling gevonden met deze woorden.",
    more_one: "Er is {{count}} resultaat. Voeg een woord toe om er minder te zien.",
    more_other: "Er zijn {{count}} resultaten. Voeg een woord toe om er minder te zien.",
    failed: "De instellingen doorzoeken is niet gelukt. Probeer het opnieuw.",
    elsewhere: "Op een andere pagina",
    locked: "Vergrendeld",
    secret: "Geheim",
    parts: "Meerdere waarden",
    on: "Aan",
    off: "Uit",
    empty: "Leeg",
    value: "Waarde",
    listHint: "Eén per regel.",
    anyHint: "Tekst, een getal, true of false. Laat dit leeg voor geen waarde.",
    notNumber: "Vul een getal in.",
    save: "Opslaan",
    openPage: "Die pagina openen",
    held: {
      action: "Deze instelling heeft een eigen plek in Novogent. Daar kun je die wijzigen.",
      secret:
        "Hier staat een wachtwoord of sleutel, dus de waarde wordt nooit getoond. Wachtwoorden voeg je toe op de pagina Wachtwoorden van de Bot.",
      shape: "Deze instelling bestaat uit meerdere waarden en kan hier dus niet worden gewijzigd.",
      bot: "Een Bot kan dit niet wijzigen.",
    },
    guard: {
      approvals:
        "Dit bepaalt wat een Bot uitvoert zonder te vragen. Je stelt het in bij het beleid van je bedrijf.",
      allowedCommands:
        "Een commando in deze lijst wordt uitgevoerd zonder te vragen. Je voegt er een toe als je antwoordt op een verzoek van de Bot.",
      container:
        "Hiermee zouden commando’s van de Bot buiten de afgesloten omgeving kunnen komen waarin ze worden uitgevoerd.",
      suggestions: "Novogent toont geen voorgestelde berichten. Ze zouden dus alleen geld kosten.",
      apiHost: "Novogent gebruikt dit deel van Hermes zelf.",
      remoteAccess:
        "Hiermee zou er nog een toegang tot de computer opengaan. Wie erin mag, bepaal je in Instellingen bij Toegang op afstand.",
      skillWords:
        "Novogent houdt dit ruim genoeg, zodat de Bot weet wanneer elke vaardigheid van pas komt.",
    },
  },
};
