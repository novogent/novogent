import type { Translated } from "../../translation";

export const onboarding: Translated = {
  skip: "Preskoči",
  welcome: {
    title: "Upoznajte Novogent",
    body: "Botovi koji rade za vas, na vašem računaru.",
    start: "Počni",
  },
  look: {
    title: "Prilagodite ga sebi",
    body: "Izaberite jezik i izgled. Možete da ih promenite kad god želite u podešavanjima.",
    detected: "Prema jeziku ovog uređaja.",
    fallback: "Novogent još ne govori jezik ovog uređaja, pa počinje na engleskom.",
    continue: "Nastavi",
  },
  ready: {
    title: "Priprema je u toku",
    body: "Novogent se povezuje sa Hermesom.",
    slow: "Još traje. Prvo pokretanje može da potraje minut ili dva.",
    failedTitle: "Hermes nije dostupan",
    failedBody:
      "Novogent server ne može da dođe do Hermesa. Proverite da li Hermes radi i pokušajte ponovo.",
    retry: "Pokušaj ponovo",
    later: "Preskoči za sada",
  },
  connect: {
    title: "Povežite model",
    body: "Vašim Botovima je za razmišljanje potreban model. Možete da ga promenite kad god želite u podešavanjima.",
    checking: "Proverava se da li Hermes može da ga koristi…",
    unusable:
      "Usluga {{name}} je povezana, ali Hermes još ne može da je koristi. Probajte drugi način ili preskočite i rešite to u podešavanjima.",
    unusableUnnamed:
      "Ta usluga je povezana, ali Hermes još ne može da je koristi. Probajte drugi način ili preskočite i rešite to u podešavanjima.",
    unreachable:
      "Model ne može da se proveri jer Hermes nije dostupan. Proverite da li radi i pokušajte ponovo.",
    localUnsupported:
      "Ovaj Hermes ne može da pokreće modele na ovom serveru. Izaberite drugi način.",
    localEmpty: "Hermes nema model koji može da stane na ovaj server. Izaberite drugi način.",
    localStarting: "Pokreće se preuzimanje…",
  },
  name: {
    title: "Kako će se zvati vaš Bot?",
    body: "Prvo ćete pisati ovom Botu. Možete da mu promenite ime kad god želite.",
  },
  purpose: {
    title: "Za šta želite da koristite Novogent?",
    body: "Vaš izbor utiče na meni i prvo ćaskanje sa Botom. Sve funkcije su vam uvek dostupne.",
    personal: {
      title: "Lični asistent",
      body: "Da mi planira dan i prati obaveze.",
    },
    study: {
      title: "Učenje i istraživanje",
      body: "Da mi sređuje materijal za čitanje i prati šta učim.",
    },
    freelance: {
      title: "Honorarni rad i projekti",
      body: "Da mi pomaže oko klijenata i rokova.",
    },
    company: {
      title: "Firma i tim",
      body: "Da delim posao sa timom i Botovima.",
    },
    custom: {
      title: "Nešto drugo",
      body: "Reći ću svom Botu šta imam na umu.",
    },
  },
  done: {
    title: "Bot {{name}} je spreman",
    body: "Recite svom Botu u čemu vam prvo treba pomoć.",
    meet: "Upoznaj Bota {{name}}",
    needsModel: "Povežite model u podešavanjima da bi vaš Bot mogao da odgovara.",
    start: "Započni ćaskanje",
    lookFailed: "Glavni Bot nije dobio ime i izgled. Možete da ih promenite na njegovoj stranici.",
    setupFailed:
      "Bot {{name}} nije uspeo da započne ćaskanje. Pokušajte ponovo ili preskočite da otvorite ćaskanje.",
  },
  arrived: {
    title_one: "Evo ko je već ovde",
    title_few: "Evo ko je već ovde",
    title_other: "Evo ko je već ovde",
    withChats: "{{who}}, zajedno sa svim ćaskanjima.",
    ready_one: "Spremno za ćaskanje: {{who}}.",
    ready_few: "Spremno za ćaskanje: {{who}}.",
    ready_other: "Spremno za ćaskanje: {{who}}.",
    more_one: "još {{count}}",
    more_few: "još {{count}}",
    more_other: "još {{count}}",
    faces: "+{{count}}",
    counts: "{{bots}} · {{chats}}",
    bots_one: "{{count}} Bot",
    bots_few: "{{count}} Bota",
    bots_other: "{{count}} Botova",
    chats_one: "{{count}} ćaskanje",
    chats_few: "{{count}} ćaskanja",
    chats_other: "{{count}} ćaskanja",
    chatsCapped: "Više od 100 ćaskanja",
    openChat: "Započni ćaskanje",
    openRoster: "Pogledaj svoje Botove",
  },
  waiting: {
    title: "Vaš radni prostor se još podešava",
    body: "Osoba koja podešava Novogent još nije završila. Kad završi, ova stranica će sama nastaviti dalje.",
    model: "Još nedostaje model kojim će Botovi razmišljati.",
    bot: "Glavni Bot se još priprema.",
    lookAround: "Ipak razgledaj",
  },
};
