import type { Translated } from "../../translation";

export const onboarding: Translated = {
  skip: "Spring over",
  welcome: {
    title: "Mød Novogent",
    body: "Bots, der arbejder for dig på din egen computer.",
    start: "Kom i gang",
  },
  look: {
    title: "Gør det til dit eget",
    body: "Vælg sprog og udseende. Du kan altid ændre det under Indstillinger.",
    detected: "Valgt efter enhedens sprog.",
    fallback: "Novogent findes ikke på enhedens sprog endnu, så du starter på engelsk.",
    continue: "Fortsæt",
  },
  ready: {
    title: "Gør klar…",
    body: "Novogent opretter forbindelse til Hermes.",
    slow: "Stadig i gang. Den første start kan tage et par minutter.",
    failedTitle: "Ingen forbindelse til Hermes",
    failedBody:
      "Novogents server har ikke forbindelse til Hermes. Tjek, at Hermes kører, og prøv igen.",
    retry: "Prøv igen",
    later: "Spring over for nu",
  },
  connect: {
    title: "Forbind en model",
    body: "Dine Bots skal have en model at tænke med. Du kan altid skifte den under Indstillinger.",
    checking: "Tjekker, at Hermes kan bruge den…",
    unusable:
      "{{name}} er forbundet, men Hermes kan ikke bruge tjenesten endnu. Prøv en anden måde, eller spring over, og få styr på det under Indstillinger.",
    unusableUnnamed:
      "Tjenesten er forbundet, men Hermes kan ikke bruge den endnu. Prøv en anden måde, eller spring over, og få styr på det under Indstillinger.",
    unreachable:
      "Modellen kan ikke tjekkes uden forbindelse til Hermes. Tjek, at Hermes kører, og prøv igen.",
    localUnsupported: "Denne Hermes kan ikke køre modeller på serveren. Vælg en anden måde.",
    localEmpty: "Hermes har ingen modeller, der passer til serveren. Vælg en anden måde.",
    localStarting: "Starter downloaden…",
  },
  name: {
    title: "Hvad skal din Bot hedde?",
    body: "Det er den Bot, du chatter med først. Du kan altid ændre navnet.",
  },
  purpose: {
    title: "Hvad vil du bruge Novogent til?",
    body: "Dit valg præger menuen og den første chat med din Bot. Du kan bruge alle funktioner uanset hvad.",
    personal: {
      title: "Personlig assistent",
      body: "Planlæg min dag, og hold styr på mine gøremål.",
    },
    study: {
      title: "Studie og research",
      body: "Hold orden på min læsning, og følg med i, hvad jeg lærer.",
    },
    freelance: {
      title: "Freelance og projekter",
      body: "Hold styr på kundeopgaver og deadlines.",
    },
    company: {
      title: "Virksomhed og team",
      body: "Fordel arbejdet mellem mit team og mine Bots.",
    },
    custom: {
      title: "Noget andet",
      body: "Jeg fortæller min Bot, hvad jeg har i tankerne.",
    },
  },
  done: {
    title: "{{name}} er klar",
    body: "Fortæl din Bot, hvad du gerne vil have hjælp til først.",
    meet: "Mød {{name}}",
    needsModel: "Forbind en model under Indstillinger, så din Bot kan svare.",
    start: "Begynd at chatte",
    lookFailed: "Hovedbotten fik ikke sit navn og udseende. Du kan ændre dem på dens side.",
    setupFailed:
      "{{name}} kunne ikke starte samtalen. Prøv igen, eller spring over for at åbne chatten.",
  },
  arrived: {
    title_one: "Din Bot er her",
    title_other: "Dine Bots er her",
    withChats: "{{who}} er flyttet med, og det samme er alle chats.",
    ready_one: "{{who}} er klar til at chatte.",
    ready_other: "{{who}} er klar til at chatte.",
    more_one: "{{count}} til",
    more_other: "{{count}} til",
    faces: "+{{count}}",
    counts: "{{bots}} · {{chats}}",
    bots_one: "{{count}} Bot",
    bots_other: "{{count}} Bots",
    chats_one: "{{count}} chat",
    chats_other: "{{count}} chats",
    chatsCapped: "100+ chats",
    openChat: "Begynd at chatte",
    openRoster: "Se dine Bots",
  },
  waiting: {
    title: "Dit arbejdsområde er ved at blive sat op",
    body: "Den, der har installeret Novogent, er ikke færdig endnu. Siden går selv videre, når alt er klar.",
    model: "Mangler stadig: en model, dine Bots kan tænke med.",
    bot: "Hovedbotten er stadig ved at blive gjort klar.",
    lookAround: "Se dig omkring imens",
  },
};
