import type { Translated } from "../../translation";

export const botSettings: Translated = {
  row: "Kaip dirba {{name}}",
  rowNote: "Limitai, greitis ir kita",
  title: "Kaip dirba {{name}}",
  intro:
    "Kiekvienam nustatymui „Hermes“ parenka tinkamą reikšmę. Keiskite tik tada, kai ko nors trūksta. Pakeitimai įsigalios naujame pokalbyje arba kai „Hermes“ iš naujo atidarys šį.",
  loadError: "Nepavyko įkelti nustatymų. Patikrinkite, ar „Hermes“ veikia, ir bandykite dar kartą.",
  groups: {
    work: "Kiek laiko dirba",
    summary: "Ilgų pokalbių apibendrinimas",
    helpers: "Pagalbininkai",
    time: "Laiko limitai",
    speed: "Greitis",
    channels: "Žinučių programėlėse",
  },
  summaryNote: "Šie pakeitimai įsigalios nuo kitos žinutės.",
  helpersNote:
    "Pagalbininkai yra Boto kopijos, kurios vienu metu dirba su skirtingomis didelės užduoties dalimis.",
  known: {
    maxTurns: "Žingsniai vienai žinutei",
    maxTurnsNote:
      "Kiekvienas Boto panaudotas įrankis yra žingsnis. Pasiekęs limitą, Botas sustoja.",
    runBudget: "Laikas vienai žinutei",
    runBudgetNote: "Kai šis laikas eina į pabaigą, Botui liepiama baigti darbą.",
    summarize: "Apibendrinti ilgus pokalbius",
    summarizeNote:
      "Senesnės žinutės virsta santrauka, todėl pokalbis modeliui niekada netampa per ilgas.",
    summarizeAt: "Kada apibendrinti pokalbį",
    summarizeAtNote:
      "Pagal tai, kiek užpildyta modelio atmintis. Jei ji maža, laukiama, kol bus užpildyta bent 75 %.",
    helpersAtOnce: "Kiek pagalbininkų dirba vienu metu",
    helpersAtOnceNote:
      "Kai pagalbininkų daugiau, darbas baigiamas greičiau, bet kainuoja brangiau.",
    helperSteps: "Žingsniai vienam pagalbininkui",
    helperStepsNote: "Pasiekęs limitą, pagalbininkas sustoja.",
    questionWait: "Kiek laukti jūsų atsakymo",
    questionWaitNote: "Jei per šį laiką neatsakysite į Boto klausimą, jis dirbs toliau be jūsų.",
    helperIdle: "Kiek laukti užstrigusio pagalbininko",
    helperIdleNote: "Jei pagalbininkas tiek laiko niekur nepajuda, jis sustabdomas.",
    fast: "Greiti atsakymai",
    fastNote: "Greičiau atsakyti gali tik kai kurie modeliai, ir dažniausiai tai kainuoja daugiau.",
    streaming: "Rodyti atsakymus, kol jie rašomi",
    streamingNote:
      "Įsigalios, kai žinučių paslauga pasileis iš naujo. Tai rodo tik kai kurios programėlės.",
    interim: "Pranešti, ką daro",
    interimNote:
      "Trumpos žinutės, kurias Botas rašo dirbdamas, prieš galutinį atsakymą. Galioja ir „Novogent“.",
    footer: "Po atsakymais rodyti papildomą informaciją",
    footerNote: "Eilutė, kurioje nurodytas modelis ir kiek užpildyta jo atmintis.",
  },
  fast: {
    off: "Išjungta",
    fast: "Visada",
    auto: "Kiekvieno atsakymo pradžioje",
    cold: "Tik pirmam pokalbio atsakymui",
  },
  noLimit: "Be limito",
  steps_one: "{{count}} žingsnis",
  steps_few: "{{count}} žingsniai",
  steps_many: "{{count}} žingsnio",
  steps_other: "{{count}} žingsnių",
  helpers_one: "{{count}} pagalbininkas",
  helpers_few: "{{count}} pagalbininkai",
  helpers_many: "{{count}} pagalbininko",
  helpers_other: "{{count}} pagalbininkų",
  full: "Užpildyta {{percent}}",
  standard: "Numatytoji „Hermes“ reikšmė: {{value}}",
  reset: "Grąžinti numatytąją",
  resetNamed: "Grąžinti numatytąją reikšmę: „{{setting}}“",
  saved: "Nustatymas „{{setting}}“ išsaugotas.",
  applies: {
    now: "Įsigalios nuo kitos žinutės.",
    nextSession: "Įsigalios naujame pokalbyje arba kai „Hermes“ iš naujo atidarys šį.",
    messagingRestart: "Įsigalios, kai žinučių paslauga pasileis iš naujo.",
  },
  undo: "Anuliuoti",
  undone: "Anuliuota. Nustatymas vėl toks, koks buvo.",
  failed: "Nepavyko išsaugoti nustatymo. Bandykite dar kartą.",
  refused: "„Hermes“ šios reikšmės nepriėmė.",
  changes: "Pakeitimų istorija",
  advanced: {
    title: "Išplėstiniai nustatymai",
    note: "Visi kiti „Hermes“ nustatymai, aprašyti paties „Hermes“ žodžiais. Dėl netinkamos reikšmės Botas gali nustoti veikti.",
    search: "Ieškoti tarp visų nustatymų",
    none: "Pagal šiuos žodžius nustatymų nerasta.",
    more_one: "Yra {{count}} rezultatas. Pridėkite žodį, kad jų liktų mažiau.",
    more_few: "Yra {{count}} rezultatai. Pridėkite žodį, kad jų liktų mažiau.",
    more_many: "Yra {{count}} rezultato. Pridėkite žodį, kad jų liktų mažiau.",
    more_other: "Yra {{count}} rezultatų. Pridėkite žodį, kad jų liktų mažiau.",
    failed: "Nepavyko ieškoti nustatymų. Bandykite dar kartą.",
    elsewhere: "Kitame puslapyje",
    locked: "Užrakinta",
    secret: "Slapta",
    parts: "Kelios reikšmės",
    on: "Įjungta",
    off: "Išjungta",
    empty: "Tuščia",
    value: "Reikšmė",
    listHint: "Po vieną eilutėje.",
    anyHint: "Tekstas, skaičius, true arba false. Jei reikšmės nereikia, palikite tuščią.",
    notNumber: "Įveskite skaičių.",
    save: "Išsaugoti",
    openPage: "Atidaryti tą puslapį",
    held: {
      action: "Šis nustatymas turi savo vietą „Novogent“ ir keičiamas ten.",
      secret:
        "Čia laikomas slaptažodis arba raktas, todėl jis niekada nerodomas. Slaptažodžiai pridedami Boto puslapyje „Slaptažodžiai“.",
      shape: "Šį nustatymą sudaro kelios reikšmės, todėl čia jo pakeisti negalima.",
      bot: "Botas šito pakeisti negali.",
    },
    guard: {
      approvals:
        "Nuo to priklauso, ką Botas vykdo neklausdamas. Tai nustatoma darbo erdvės veiklos politikoje.",
      allowedCommands:
        "Čia įrašyta komanda vykdoma neklausiant. Ji pridedama, kai atsakote į Boto prašymą.",
      container:
        "Tai leistų Boto komandoms išeiti už izoliuotos aplinkos, kurioje jos vykdomos, ribų.",
      suggestions: "„Novogent“ siūlomų žinučių nerodo, todėl kiekviena jų tik kainuotų.",
      apiHost: "Šią „Hermes“ dalį naudoja pats „Novogent“.",
      remoteAccess:
        "Tai atvertų dar vieną kelią į kompiuterį. Kas gali prisijungti, nustatoma nustatymų puslapyje „Nuotolinė prieiga“.",
      skillWords:
        "„Novogent“ palieka čia pakankamai vietos, kad Botas žinotų, kada kurį įgūdį naudoti.",
    },
  },
};
