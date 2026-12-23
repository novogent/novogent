import type { Translated } from "../../translation";

export const onboarding: Translated = {
  skip: "Praleisti",
  welcome: {
    title: "Susipažinkite su „Novogent“",
    body: "Botai, kurie dirba jums jūsų kompiuteryje.",
    start: "Pradėti",
  },
  look: {
    title: "Pritaikykite sau",
    body: "Pasirinkite kalbą ir išvaizdą. Bet kada galėsite pakeisti nustatymuose.",
    detected: "Parinkta pagal šio įrenginio kalbą.",
    fallback: "„Novogent“ šio įrenginio kalbos dar nemoka, todėl pradedama anglų kalba.",
    continue: "Tęsti",
  },
  ready: {
    title: "Ruošiama",
    body: "„Novogent“ jungiasi prie „Hermes“.",
    slow: "Dar jungiamasi. Pirmas paleidimas gali užtrukti minutę ar dvi.",
    failedTitle: "Nepavyko pasiekti „Hermes“",
    failedBody:
      "„Novogent“ serveris nepasiekia „Hermes“. Patikrinkite, ar „Hermes“ veikia, ir bandykite dar kartą.",
    retry: "Bandyti dar kartą",
    later: "Kol kas praleisti",
  },
  connect: {
    title: "Prijunkite modelį",
    body: "Kad Botai galėtų mąstyti, jiems reikia modelio. Bet kada galėsite jį pakeisti nustatymuose.",
    checking: "Tikrinama, ar „Hermes“ gali jį naudoti…",
    unusable:
      "„{{name}}“ prijungta, bet „Hermes“ dar negali šios paslaugos naudoti. Išbandykite kitą būdą arba praleiskite ir sutvarkykite nustatymuose.",
    unusableUnnamed:
      "Paslauga prijungta, bet „Hermes“ dar negali jos naudoti. Išbandykite kitą būdą arba praleiskite ir sutvarkykite nustatymuose.",
    unreachable:
      "Nepavyksta pasiekti „Hermes“ ir patikrinti modelio. Patikrinkite, ar jis veikia, ir bandykite dar kartą.",
    localUnsupported:
      "Šis „Hermes“ negali paleisti modelių šiame serveryje. Pasirinkite kitą būdą.",
    localEmpty: "„Hermes“ neturi šiam serveriui tinkamų modelių. Pasirinkite kitą būdą.",
    localStarting: "Pradedama atsisiųsti…",
  },
  name: {
    title: "Kokį vardą duosite savo Botui?",
    body: "Su šiuo Botu kalbėsitės pirmiausia. Vardą galėsite pakeisti bet kada.",
  },
  purpose: {
    title: "Kam norite naudoti „Novogent“?",
    body: "Pagal jūsų pasirinkimą pritaikomas meniu ir pirmas pokalbis su Botu. Naudotis galėsite visomis funkcijomis.",
    personal: {
      title: "Asmeninis pagalbininkas",
      body: "Planuoti dieną ir nepamiršti reikalų.",
    },
    study: {
      title: "Mokslai ir tyrimai",
      body: "Tvarkyti skaitinius ir sekti, ką jau išmokau.",
    },
    freelance: {
      title: "Individuali veikla ir projektai",
      body: "Tvarkyti klientų darbus ir terminus.",
    },
    company: {
      title: "Įmonė ir komanda",
      body: "Dalytis darbais su komanda ir Botais.",
    },
    custom: {
      title: "Kas nors kita",
      body: "Papasakoti Botui, ką turiu galvoje.",
    },
  },
  done: {
    title: "Botas {{name}} paruoštas",
    body: "Papasakokite Botui, kuo pirmiausia padėti.",
    meet: "Susipažinti su Botu {{name}}",
    needsModel: "Prijunkite modelį nustatymuose, kad Botas galėtų atsakyti.",
    start: "Pradėti pokalbį",
    lookFailed:
      "Nepavyko suteikti pagrindiniam Botui vardo ir išvaizdos. Pakeisti galite jo puslapyje.",
    setupFailed:
      "Botui {{name}} nepavyko pradėti pokalbio. Bandykite dar kartą arba praleiskite ir atidarykite pokalbį.",
  },
  arrived: {
    title_one: "Jau galite kalbėtis",
    title_few: "Jūsų Botai jau čia",
    title_many: "Jūsų Botai jau čia",
    title_other: "Jūsų Botai jau čia",
    withChats: "{{who}} atkeliavo su visais savo pokalbiais.",
    ready_one: "{{who}} laukia jūsų žinutės.",
    ready_few: "{{who}} laukia jūsų žinutės.",
    ready_many: "{{who}} laukia jūsų žinutės.",
    ready_other: "{{who}} laukia jūsų žinutės.",
    more_one: "dar {{count}} Botas",
    more_few: "dar {{count}} Botai",
    more_many: "dar {{count}} Boto",
    more_other: "dar {{count}} Botų",
    faces: "+{{count}}",
    counts: "{{bots}} · {{chats}}",
    bots_one: "{{count}} Botas",
    bots_few: "{{count}} Botai",
    bots_many: "{{count}} Boto",
    bots_other: "{{count}} Botų",
    chats_one: "{{count}} pokalbis",
    chats_few: "{{count}} pokalbiai",
    chats_many: "{{count}} pokalbio",
    chats_other: "{{count}} pokalbių",
    chatsCapped: "100+ pokalbių",
    openChat: "Pradėti pokalbį",
    openRoster: "Rodyti Botus",
  },
  waiting: {
    title: "Darbo erdvė dar ruošiama",
    body: "„Novogent“ įdiegęs žmogus dar nebaigė sąrankos. Kai baigs, šis puslapis persijungs pats.",
    model: "Dar trūksta modelio, kurį naudos Botai.",
    bot: "Pagrindinis Botas dar ruošiamas.",
    lookAround: "Apsidairyti jau dabar",
  },
};
