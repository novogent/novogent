import type { Translated } from "../../translation";

export const settings: Translated = {
  title: "Nustatymai",
  loadError:
    "Šiuo metu nepavyksta pasiekti serverio. Patikrinkite, ar jis veikia, ir bandykite dar kartą.",
  hermesOffline:
    "Šiuo metu nepavyksta pasiekti „Hermes“. Patikrinkite, ar jis veikia, ir bandykite dar kartą.",
  repair: {
    intro:
      "Taisant „Hermes“ surandamas iš naujo, atnaujinama jo šliuzo paslauga ir patikrinamas ryšys. Darbo erdvės duomenys nesikeičia.",
    start: "Sutaisyti ryšį",
    running: "Taisoma…",
    reason: "Ką praneša „Hermes“",
    done: "Sutaisyta. „Novogent“ vėl pasiekia „Hermes“.",
    restarting: "Sutaisyta. „Novogent“ paleidžiamas iš naujo, kad pakeitimai įsigaliotų…",
    notDone:
      "„Novogent“ vis dar nepasiekia „Hermes“. Priežastį rodo paskutiniai žingsniai viršuje.",
    failed: "Taisymas nutrūko nebaigtas. Bandykite dar kartą.",
    notInstalled: "Šis serveris veikia ne iš tokio diegimo, kurį „Novogent“ galėtų sutaisyti.",
  },
  readOnly: "Tai pakeisti gali tik „Novogent“ įdiegęs žmogus.",
  mainBot: {
    fallback: "Pagrindinis Botas",
  },
  sections: {
    label: "Nustatymų skiltys",
    setup: "Sąranka",
    account: "Paskyra",
    company: "Darbo erdvė",
    models: "Modeliai",
    notifications: "Pranešimai",
    security: "Sauga",
    remoteAccess: "Nuotolinė prieiga",
    backups: "Atsarginės kopijos",
    memory: "Atmintis",
    server: "Serveris",
    about: "Apie",
  },
  frame: {
    person: "{{name}}, {{title}}",
    line: "{{company}} · {{person}}",
  },
  index: {
    titleEmail: "{{title}} · {{email}}",
    companyAndBots: "Darbo erdvė ir Botai",
    access: "Prieiga ir sauga",
    services_one: "{{count}} paslauga",
    services_few: "{{count}} paslaugos",
    services_many: "{{count}} paslaugos",
    services_other: "{{count}} paslaugų",
    quiet: "Tyla {{start}}–{{end}}",
    devices_one: "{{count}} įrenginys",
    devices_few: "{{count}} įrenginiai",
    devices_many: "{{count}} įrenginio",
    devices_other: "{{count}} įrenginių",
    version: "Versija {{version}}",
    serverHealthy: "Veikia gerai",
    serverDegraded: "Reikia dėmesio",
    serverUnreachable: "„Hermes“ nepasiekiamas",
  },
  account: {
    title: "Paskyra",
    intro: "Jūsų vardą ir nuotrauką mato šios darbo erdvės žmonės.",
  },
  company: {
    title: "Darbo erdvė",
    intro: "Visi šios darbo erdvės žmonės mato tą patį pavadinimą, spalvą ir logotipą.",
    name: "Pavadinimas",
    nameHint: "Rodomas šalia darbo erdvės piktogramos, meniu ir puslapyje „Darbo erdvė“.",
    nameFailed: "Nepavyko išsaugoti pavadinimo. Bandykite dar kartą.",
    saveName: "Išsaugoti pavadinimą",
    timeZone: "Laiko juosta",
    timeZoneNote:
      "Pagal šį laiką vykdomos naujos rutinos ir rengiamos savaitės ataskaitos. Esamų rutinų laikas nesikeičia.",
    timeZoneFailed: "Nepavyko išsaugoti laiko juostos. Bandykite dar kartą.",
    contents: "Šioje darbo erdvėje",
    teams: "Komandos",
    budget: "Biudžetas",
    monthlyLimit: "Mėnesio limitas",
    noLimit: "Nėra",
    spent: "Išleista šį mėnesį",
    spentShare: "{{spent}} · {{share}} %",
  },
  rows: {
    models: "Modeliai",
    modelsNone: "Dar nėra",
    bots: "Botai",
    people: "Žmonės",
    transfer: "Perkėlimas ir perdavimas",
    server: "Serveris",
    remoteAccess: "Nuotolinė prieiga",
    backups: "Atsarginės kopijos",
    backupsOn: "Įjungta",
    backupsOff: "Išjungta",
    security: "Prisijungimas ir sauga",
    changes: "Pakeitimų istorija",
    about: "Apie",
  },
  chat: {
    title: "Pokalbis",
    steps: "Rodyti žingsnius, kol Botas dirba",
    stepsNote: "Išjungus matyti tik naujausias žingsnis. Palietus jį, parodomi visi.",
    lookout: "Rodyti pastabas paraštėje, kol Botas dirba",
    lookoutNote:
      "Kai Botas jums baigia ilgesnį darbą, pokalbis trumpai peržvelgiamas ir gali būti parodytas vienas dalykas, kurį būtų gaila praleisti. Tam naudojamas paties Boto modelis.",
  },
  appearance: {
    title: "Išvaizda",
    theme: "Spalvų tema",
    system: "Sistemos",
    light: "Šviesi",
    dark: "Tamsi",
    sample: "A",
    textSize: "Teksto dydis",
    small: "Mažas tekstas",
    default: "Numatytasis teksto dydis",
    large: "Didelis tekstas",
    larger: "Didesnis tekstas",
    largest: "Didžiausias tekstas",
    note: "Saugoma paskyroje, todėl visuose jūsų įrenginiuose atrodo vienodai.",
    companyColour: "Darbo erdvės spalva",
    companyColourNote:
      "Šia spalva visiems rodoma piktograma meniu viršuje. Pasirinkite tokią, kad lengvai atskirtumėte savo darbo erdves.",
    companyColourFailed: "Nepavyko pakeisti spalvos. Bandykite dar kartą.",
    companyLogo: "Darbo erdvės logotipas",
    companyLogoNote:
      "Šį logotipą visi mato plataus ekrano kairėje, naršyklės skirtuke ir darbalaukio programos darbo erdvių sąraše.",
    companyLogoFailed: "Nepavyko pakeisti logotipo. Bandykite dar kartą.",
  },
  picture: {
    choose: "Pasirinkti paveikslėlį",
    change: "Keisti",
    remove: "Pašalinti",
    unreadable:
      "„Novogent“ nepavyksta šio failo atidaryti kaip paveikslėlio. Pasirinkite PNG, JPEG, WebP arba SVG failą.",
  },
  profile: {
    title: "Profilis",
    picture: "Jūsų nuotrauka",
    pictureNote: "Visi šios darbo erdvės žmonės mato ją šalia jūsų vardo.",
    pictureFailed: "Nepavyko pakeisti nuotraukos. Bandykite dar kartą.",
    name: "Vardas",
    nameHint: "Taip jus mato šios darbo erdvės žmonės.",
    nameEmpty: "Įveskite vardą.",
    nameFailed: "Nepavyko pakeisti vardo. Bandykite dar kartą.",
    save: "Išsaugoti",
    email: "El. paštas",
  },
  language: {
    title: "Kalba",
    beta: "{{name}} (beta)",
  },
  timeZone: {
    title: "Laiko juosta",
    note: "Pagal ją rodomas ir nustatomas laikas.",
    device: "Automatinė ({{zone}})",
    server: "Serverio laikas",
    company: "Darbo erdvės laikas",
  },
  signOut: "Atsijungti",
  signingOut: "Atsijungiama…",
  signOutFailed: "Nepavyko atsijungti. Patikrinkite ryšį ir bandykite dar kartą.",
  backups: {
    title: "Atsarginės kopijos",
    intro:
      "Pagal jūsų tvarkaraštį „Novogent“ kopijuoja darbo erdvės įrašus, paskyras, darbo aplanką ir atmintį. Taip pat į kopiją įtraukiami visų prijungtų kompiuterių Botai, pokalbiai ir rutinos.",
    unavailable:
      "Šis serveris veikia be diegimo aplanko, todėl atsarginių kopijų nekuria. Kopijuokite duomenų aplanką ten, kur serveris veikia.",
    unavailableRestore:
      "Jei reikia grįžti į ankstesnę būseną, sustabdykite konteinerį, atkurkite jo duomenų tomą iš kopijos, kurią saugo jį vykdanti platforma („Docker“, „Coolify“), ir vėl jį paleiskite.",
    off: {
      title: "Kopijuokite darbo erdvę pagal tvarkaraštį",
      body: "Kiekviena kopija užšifruojama atkūrimo raktu, kurį turite tik jūs. Be rakto kopijos neatvers niekas, net „Novogent“.",
      start: "Įjungti atsargines kopijas",
    },
    key: {
      title: "Jūsų atkūrimo raktas",
      body: "Laikykite jį slaptažodžių tvarkyklėje arba išspausdinkite ir padėkite saugioje vietoje. Jis atveria visas nuo šiol sukurtas kopijas. „Novogent“ jo nesaugo ir daugiau neparodys.",
      replacing:
        "Ankstesnes kopijas ir toliau atveria tik senasis raktas. Laikykite jį, kol tų kopijų nebeliks.",
      copy: "Kopijuoti",
      copied: "Nukopijuota",
      save: "Išsaugoti kaip failą",
      fileName: "novogent-atkurimo-raktas.txt",
      fileText:
        "# „Novogent“ atkūrimo raktas\n# Atveria juo užšifruotas atsargines kopijas: novogent restore --key-file <šis failas> arba age -d -i <šis failas>.\n{{key}}\n",
      saved: "Atkūrimo raktą išsaugojau",
      turnOn: "Įjungti atsargines kopijas",
      useNew: "Naudoti naują raktą",
      failed: "Nepavyko sukurti rakto. Bandykite dar kartą.",
    },
    status: {
      title: "Būsena",
      last: "Paskutinė kopija",
      never: "Dar nėra",
      next: "Kita kopija",
      soon: "Po kelių minučių",
      running: "Kuriama atsarginė kopija",
      now: "Sukurti kopiją dabar",
      failed: "Paskutinės kopijos sukurti nepavyko",
    },
    steps: {
      hermes: "Kopijuojami Botai",
      database: "Kopijuojami „Novogent“ įrašai",
      memory: "Kopijuojama atmintis",
      archive: "Kopija šifruojama",
      folder: "Kopija įrašoma į aplanką",
      s3: "Kopija įkeliama į saugyklą",
    },
    problems: {
      off: "Atsarginės kopijos dar neturi atkūrimo rakto.",
      notInstalled: "Šis serveris atsarginių kopijų nekuria.",
      busy: "Šiuo metu kuriama kita kopija arba vyksta atkūrimas. Bandykite, kai baigsis.",
      hermes:
        "„Hermes“ nepavyko sukurti savo kopijos. Patikrinkite, ar jis veikia, ir bandykite dar kartą.",
      database: "Nepavyko nuskaityti „Novogent“ įrašų.",
      archive: "Nepavyko įrašyti kopijos. Patikrinkite, ar serverio diske yra laisvos vietos.",
    },
    missingMachines:
      "Paskutinėje kopijoje trūksta bent vieno susieto kompiuterio duomenų. Prieš atkurdami darbo erdvę, vėl prijunkite kompiuterius ir sukurkite naują kopiją.",
    missingMemory:
      "Paskutinėje kopijoje nėra atminties duomenų bazės, nes neveikė atminties paslauga. Jos būseną rasite puslapyje Nustatymai > Atmintis.",
    missingHermesFiles: "Kelių failų „Hermes“ į paskutinę kopiją neįtraukė, visa kita joje yra.",
    folderFailed: "Nepavyko įrašyti paskutinės kopijos į aplanką.",
    s3Failed: "Nepavyko įkelti paskutinės kopijos į saugyklą.",
    kept: {
      title: "Serveryje",
      footer_one:
        "Serverio aplanke {{location}}. Kiekvienoje vietoje laikoma {{count}} naujausia kopija.",
      footer_few:
        "Serverio aplanke {{location}}. Kiekvienoje vietoje laikomos {{count}} naujausios kopijos.",
      footer_many:
        "Serverio aplanke {{location}}. Kiekvienoje vietoje laikoma {{count}} naujausios kopijos.",
      footer_other:
        "Serverio aplanke {{location}}. Kiekvienoje vietoje laikoma {{count}} naujausių kopijų.",
      incomplete: "Nepilna kopija",
      memory: "su atmintimi",
      beforeRestore: "sukurta prieš atkuriant",
      download: "Atsisiųsti kopiją: {{date}}",
      none: "Pirmoji kopija atsiras čia, kai bus baigta.",
    },
    schedule: {
      title: "Kada",
      shortcuts: "Greiti pasirinkimai",
      nightly: "Kas naktį 04:00",
      sixHours: "Kas 6 val.",
      hourly: "Kas valandą",
      weekly: "Sekmadieniais 04:00",
      label: "Cron išraiška",
      hint: "Minutė, valanda, mėnesio diena, mėnuo ir savaitės diena serverio laiku ({{zone}}).",
      next: "Toliau: {{runs}}.",
      invalid:
        "Pagal tokį tvarkaraštį kopijos nebūtų kuriamos. Įveskite penkis laukus, pvz., 0 4 * * * reiškia kas naktį 04:00.",
      save: "Išsaugoti",
      footer:
        "Jei serveris buvo išjungtas ir kopijos nesukūrė, ji bus sukurta vos jam įsijungus. Paspaudę „Sukurti kopiją dabar“, kopiją gausite bet kada.",
    },
    keep: {
      title: "Kiek laikyti",
      label: "Kopijų skaičius kiekvienoje vietoje",
      roomLabel: "Didžiausias bendras kopijų dydis kiekvienoje vietoje (GB)",
      roomHint:
        "Jei limito nereikia, palikite tuščią. Pirma trinamos seniausios, o naujausia lieka, net jei yra didesnė.",
      roomInvalid: "Įveskite sveikąjį GB skaičių arba palikite tuščią.",
      hint: "Sukūrus naują kopiją, seniausia ištrinama.",
      invalid: "Įveskite sveikąjį skaičių nuo 1 iki {{max}}.",
      save: "Išsaugoti",
    },
    folder: {
      title: "Kopijuoti į aplanką",
      footer:
        "Aplankas serverio kompiuteryje, pavyzdžiui, kitame diske arba toks, kurį įkelia sinchronizavimo programa. Kiekviena kopija įrašoma ir ten.",
      label: "Aplankas",
      hint: "Visas esamo aplanko kelias, pvz., /mnt/backup/novogent",
      none: "Nėra",
      save: "Išsaugoti",
      remove: "Nebekopijuoti",
      unwritable:
        "„Novogent“ negali rašyti į šį aplanką. Patikrinkite, ar aplankas yra ir ar serveriui leidžiama į jį rašyti.",
    },
    s3: {
      title: "Kopijuoti į S3 saugyklą",
      footer:
        "„Amazon S3“, „Cloudflare R2“, „Backblaze B2“ ar bet kuri kita saugykla su S3 API. Kiekviena kopija užšifruota įkeliama ir ten.",
      endpoint: "Paslaugos adresas",
      endpointHint:
        "Pvz., https://<account>.r2.cloudflarestorage.com arba https://s3.eu-central-1.amazonaws.com",
      region: "Regionas",
      regionHint: "„Cloudflare R2“ tinka auto",
      bucket: "Bucket",
      prefix: "Aplankas (bucket viduje)",
      prefixHint: "Neprivaloma. Pabaigoje rašomas /, pvz., novogent/",
      accessKeyId: "Prieigos rakto ID",
      secretAccessKey: "Slaptasis prieigos raktas",
      secretKept: "Palikite tuščią, jei išsaugotas raktas tinka",
      save: "Patikrinti ir išsaugoti",
      remove: "Nebeįkelti",
      refused:
        "Saugykla nepriėmė raktų ({{code}}). Patikrinkite bucket pavadinimą ir rakto leidimus.",
      unreachable: "Nepavyko pasiekti saugyklos. Patikrinkite paslaugos adresą.",
      needsSecret: "Įveskite slaptąjį prieigos raktą.",
    },
    recovery: {
      title: "Atkūrimo raktas",
      newKey: "Sukurti naują atkūrimo raktą",
      newKeyHint: "Jei senąjį raktą galėjo pamatyti kas nors kitas",
    },
    turnOff: "Išjungti atsargines kopijas",
    restore: {
      title: "Atkūrimas",
      footer:
        "Pirmiausia „Novogent“ sukuria šio serverio kopiją, kad atkūrimą galėtumėte anuliuoti. Atkuriant pakeičiami darbo erdvės duomenys ir visi atjungiami. Jei po kopijos sukūrimo iš žmogaus buvo paimtas Botas, jis žmogui negrįš. Naujame kompiuteryje savo Botus iš pradžių turi tik savininkai. Visiems iš karto juos grąžinsite puslapyje „Komandos struktūra“, anuliavę pakeitimą dalyje „Naujausi struktūros pakeitimai“.",
      pairing:
        "Kiekviename susietame kompiuteryje atidarykite „Novogent“ darbalaukio programą. Naudokite to kompiuterio archyvą iš atkurtos kopijos ir naują susiejimo kodą iš darbo erdvės.",
      start: "Atkurti iš kopijos",
      startHint: "Iš serverio, aplanko, saugyklos arba failo šiame įrenginyje",
      noService: {
        title: "Šis serveris negali pats pasileisti iš naujo",
        body: "Atkurdamas kopiją „Novogent“ sustoja, o čia nėra paslaugos, kuri jį vėl paleistų. Serverio kompiuteryje įvykdykite novogent restore su kopijos failu.",
      },
      last: "Paskutinis atkūrimas",
      stages: {
        fetching: "Kopija atsisiunčiama iš saugyklos",
        opening: "Atveriama kopija",
        undoPoint: "Kopijuojami dabartiniai duomenys, kad atkūrimą būtų galima anuliuoti",
        stopping: "Stabdomas „Novogent“ ir jo Botai",
        hermes: "Atkuriami Botai",
        database: "Atkuriami „Novogent“ įrašai",
        workspace: "Atkuriamas darbo aplankas",
        memory: "Atkuriama atmintis",
        starting: "„Novogent“ vėl paleidžiamas",
      },
      restarting:
        "Kol duomenys atkuriami, „Novogent“ sustabdytas. Kai jis vėl veiks, šis puslapis atsinaujins savaime.",
      done: "Šis serveris atkurtas iš kopijos: {{date}}.",
      undo: "Jei norite tai anuliuoti, tuo pačiu atkūrimo raktu atkurkite prieš tai sukurtą kopiją ({{backup}}).",
      changedUndo:
        "Atkurta tik dalis kopijos. Jei norite grįžti atgal, tuo pačiu atkūrimo raktu atkurkite prieš tai sukurtą kopiją ({{backup}}).",
      hermesNote: "Kai kurių failų „Hermes“ neatkūrė.",
      hermesSays: "Ką pranešė „Hermes“",
      workspaceAside: "Ankstesnis darbo aplankas dabar serveryje yra čia: {{folder}}.",
      memoryFailed:
        "Nepavyko atkurti atminties. Ko jai reikia, rasite puslapyje Nustatymai > Atmintis.",
      signIn:
        "„Novogent“ vėl veikia su paskyromis iš kopijos. Prisijunkite prie bet kurios iš jų su tuometiniais duomenimis ir pamatysite, kaip baigėsi atkūrimas.",
      signInAction: "Prisijungti",
      notBack:
        "„Novogent“ dar neveikia. Po kelių minučių įkelkite šį puslapį iš naujo. Jei nepadės, paleiskite „Novogent“ serverio kompiuteryje.",
      problems: {
        notInstalled: "Šiame serveryje nėra diegimo, kurį būtų galima atkurti.",
        noService:
          "Po atkūrimo nėra paslaugos, kuri šį serverį vėl paleistų. Serverio kompiuteryje įvykdykite novogent restore.",
        busy: "Šiuo metu kuriama kopija arba vyksta kitas atkūrimas. Bandykite, kai baigsis.",
        updating: "Atnaujinamas „Hermes“. Atkurkite, kai atnaujinimas baigsis.",
        noFile: "Kopijos ankstesnėje vietoje nebėra. Pasirinkite iš naujo.",
        fetch:
          "Nepavyko atsisiųsti kopijos iš saugyklos. Patikrinkite nustatymus dalyje „Kopijuoti į S3 saugyklą“ ir bandykite dar kartą.",
        wrongKey: "Šis atkūrimo raktas kopijos neatveria.",
        notABackup: "„Novogent“ nepavyko patikrinti šios kopijos. Pasirinkite kitą pilną kopiją.",
        undoPoint:
          "Nepavyko pirmiausia nukopijuoti dabartinių duomenų, todėl niekas nebuvo atkurta.",
        hermesRefused: "„Hermes“ kopijos nepriėmė ir nieko neatkūrė. „Novogent“ liko toks pat.",
        failed: "Atkūrimas nutrūko nebaigtas.",
        lost: "Atkūrimas baigėsi, bet neaišku kaip.",
      },
      sheet: {
        title: "Atkurti iš kopijos",
        description: "Pasirinkta kopija pakeis šio serverio darbo erdvės duomenis.",
        backup: "Atsarginė kopija",
        choose: "Pasirinkti kopiją",
        loadFailed: "Šiuo metu nepavyksta parodyti kopijų.",
        none: "Kopijų čia dar nėra. Įkelkite iš šio įrenginio.",
        incomplete:
          "Darbo erdvei atkurti reikia pilnos kopijos. Pasirinkite kitą arba įkelkite failą.",
        unverified: "Nepatikrinta",
        checkOnOpen:
          "Šis failas dar nepatikrintas. Prieš keisdamas duomenis, „Novogent“ jį patikrins jūsų atkūrimo raktu.",
        places: {
          here: "Serveryje",
          folder: "Aplanke",
          s3: "Saugykloje",
        },
        unread: {
          folder: "Nepavyko nuskaityti kopijų aplanko, todėl jame esančios kopijos nerodomos.",
          s3: "Nepavyko pasiekti saugyklos, todėl joje esančios kopijos nerodomos.",
        },
        upload: "Įkelti kopijos failą",
        uploading: "Įkeliama {{name}}: {{percent}}",
        uploaded: "Iš šio įrenginio: {{name}}",
        uploadFailed: "Įkėlimas nutrūko. Bandykite dar kartą.",
        uploadNoRoom:
          "Serverio diske šiai kopijai nėra vietos. Atlaisvinkite vietos ir bandykite dar kartą.",
        cancelUpload: "Atšaukti įkėlimą",
        key: "Atkūrimo raktas",
        keyHint:
          "Raktas, kurį išsaugojote įjungdami atsargines kopijas. Prasideda AGE-SECRET-KEY-PQ-1.",
        warning:
          "„Novogent“ sukurs dabartinių duomenų kopiją, juos pakeis ir visus atjungs. Kai vėl pasileis, prisijunkite su paskyra iš kopijos.",
        run: "Atkurti",
      },
    },
    moving: {
      title: "Perkėlimas į kitą kompiuterį",
      steps:
        "Sukurkite pilną kopiją ir išjunkite senąjį serverį, kad Botai veiktų tik vienoje vietoje. Įdiekite „Novogent“ naujame kompiuteryje. Atidarykite puslapį Nustatymai > Atsarginės kopijos ir įkelkite failą arba pasirinkite jo aplanką ar saugyklą. Atkurkite naudodami savo atkūrimo raktą.",
    },
  },
  remoteAccess: {
    title: "Nuotolinė prieiga",
    intro:
      "Kaip telefonai ir kiti kompiuteriai pasiekia šį „Novogent“ namuose, biure ar bet kur kitur.",
    now: "Dabar",
    alsoAt: "Taip pat pasiekiamas adresu {{addresses}}.",
    choose: "Pakeisti į",
    kinds: {
      local: "Tik šis kompiuteris",
      lan: "Vietinis tinklas",
      cloudflare: "Cloudflare Tunnel",
      cloudflareToken: "Cloudflare Tunnel su tokenu",
      tailscale: "Tailscale",
      proxy: "Savas domenas ir reverse proxy",
    },
    hints: {
      local: "Atidaromas tik šiame kompiuteryje adresu {{address}}.",
      lan: "To paties tinklo įrenginiai atidaro {{address}}. Prieigos raktams ir pranešimams reikia HTTPS, todėl ten prisijunkite su slaptažodžiu.",
      lanNone: "Šis kompiuteris neturi vietinio tinklo adreso.",
      cloudflare:
        "Geriausia, jei jungiatės iš bet kur: nuolatinis https adresas jūsų domene, be atvirų prievadų. Reikia „Cloudflare“ paskyros, kurioje yra domenas.",
      cloudflareToken:
        "Jei tunelį kuriate patys „Cloudflare“ valdymo skydelyje, įklijuokite jo tokeną čia.",
      tailscaleReady: "Jūsų tailnet įrenginiai atidaro https://{{name}}, kol įjungtas „Tailscale“.",
      tailscaleStopped: "„Tailscale“ šiame kompiuteryje įdiegtas, bet neprijungtas.",
      tailscaleMissing: "„Tailscale“ šiame kompiuteryje neįdiegtas.",
      proxy: "„Caddy“, „nginx“ ar kitas reverse proxy, veikiantis prieš šį kompiuterį.",
    },
    hostname: "Adresas jūsų domene",
    hostnameHint:
      "Pvz., novogent.example.com, be https://. Domenas turi būti jūsų „Cloudflare“ paskyroje.",
    signedIn: "Šis kompiuteris prijungtas prie „Cloudflare“.",
    signInFirst:
      "Pirma „Cloudflare“ paprašys prisijungti: čia atsiras nuoroda, o jūs pasirinksite domeną ir patvirtinsite.",
    tokenSteps:
      "„Cloudflare“ valdymo skydelyje atidarykite Zero Trust, Networks, Tunnels ir sukurkite tunelį (Cloudflared). Pridėkite public hostname, kurio paslauga yra http://127.0.0.1:{{port}}, tada iš ten rodomos diegimo komandos nukopijuokite tokeną: ilgą tekstą po --token.",
    tokenStepsSocket:
      "„Cloudflare“ valdymo skydelyje atidarykite Zero Trust, Networks, Tunnels ir sukurkite tunelį (Cloudflared). Pridėkite public hostname, kurio paslauga yra unix:{{socket}}, tada iš ten rodomos diegimo komandos nukopijuokite tokeną: ilgą tekstą po --token.",
    token: "Tunelio tokenas",
    tokenHint: "Lieka šiame kompiuteryje, jį perskaityti gali tik „Novogent“.",
    proxyUrl: "Adresas, kurį atidaro žmonės",
    proxyUrlHint: "Pvz., https://novogent.example.com.",
    remoteProxy: "Proxy serveris veikia kitame kompiuteryje",
    remoteProxyHint: "Tada „Novogent“ pasiekiamas visame tinkle, ne tik šiame kompiuteryje.",
    proxyAddress: "Proxy kompiuterio IP adresas",
    proxyAddressHint:
      "Pvz., 192.168.1.10. „Novogent“ riboja kiekvieno lankytojo bandymus prisijungti, o kas lankosi, sužino tik iš šio adreso.",
    leaving:
      "Po pakeitimo šio puslapio adresas {{address}} nebeveiks. Tada atidarykite {{next}}. Šiame kompiuteryje visada veikia http://localhost:{{port}}.",
    passkeys:
      "Prieigos raktas veikia tik tuo adresu, kuriuo buvo sukurtas. Naujuoju adresu vieną kartą prisijunkite su slaptažodžiu ir pridėkite prieigos raktą ten.",
    apply: "Taikyti",
    applying: "Taikoma…",
    stop: "Sustabdyti",
    stopped: "Sustabdyta. Niekas nepasikeitė.",
    steps: {
      download: "Atsisiunčiama cloudflared",
      signIn: "Laukiama, kol prisijungsite prie „Cloudflare“",
      tunnel: "Kuriamas tunelis",
      route: "Adresas nukreipiamas į tunelį",
      serve: "Įjungiamas tailnet adresas",
    },
    starting: "Pradedama",
    signInTitle: "Prisijunkite prie „Cloudflare“",
    signInBody:
      "Atidarykite prisijungimo puslapį, pasirinkite domeną ir patvirtinkite. Tada šis puslapis atsinaujins savaime. Nuoroda veikia bet kuriame įrenginyje.",
    signInOpen: "Atidaryti „Cloudflare“ prisijungimą",
    restarting: "Išsaugota. „Novogent“ paleidžiamas iš naujo nauju adresu…",
    back: "Nuotolinė prieiga pakeista. „Novogent“ pasiekiamas adresu {{address}}.",
    elsewhere: "Išsaugota. Šis adresas nebeveikia, atidarykite „Novogent“ naujuoju.",
    openNew: "Atidaryti {{address}}",
    later: "Išsaugota. Įsigalios kitą kartą paleidus „Novogent“.",
    timeout: "„Novogent“ dar neveikia. Šiek tiek palaukite ir įkelkite šį puslapį iš naujo.",
    proxySettings:
      "Įrašykite šiuos nustatymus savo proxy serveryje. Jie išsaugoti ir aplanke {{folder}}.",
    done: "Atlikta",
    tryAgain: "Bandyti dar kartą",
    replaceRecord: "Nukreipti čia",
    notInstalled:
      "Šis „Novogent“ veikia be diegimo programos, pavyzdžiui, konteineryje, todėl jo adresas nustatomas ten, kur jis veikia.",
    answersAt: "Pasiekiamas adresu {{addresses}}.",
    problems: {
      busy: "Šiuo metu atliekamas kitas pakeitimas. Bandykite, kai baigsis.",
      notInstalled:
        "Šis „Novogent“ veikia be diegimo programos, todėl jo adresas nustatomas ten, kur jis veikia.",
      hostname: "Įveskite adresą, pvz., novogent.example.com, be https://.",
      token: "Tai nepanašu į tunelio tokeną.",
      proxyUrl: "Įveskite visą adresą, pvz., https://novogent.example.com.",
      proxyAddress: "Įveskite IP adresą, pvz., 192.168.1.10.",
      noLanAddress: "Šis kompiuteris neturi vietinio tinklo adreso.",
      download:
        "Nepavyko atsisiųsti cloudflared. Patikrinkite šio kompiuterio interneto ryšį ir bandykite dar kartą.",
      signIn:
        "Prisijungimas prie „Cloudflare“ nebaigtas. Bandykite dar kartą ir patvirtinkite atsidariusiame puslapyje.",
      tunnel: "„Cloudflare“ nesukūrė tunelio. Šiek tiek palaukite ir bandykite dar kartą.",
      recordExists: "{{host}} jau nukreiptas kitur. Nukreipti į šį tunelį?",
      route:
        "„Cloudflare“ nesukūrė adreso. Patikrinkite, ar domenas yra „Cloudflare“ paskyroje, prie kurios prisijungėte.",
      tailscaleMissing:
        "„Tailscale“ šiame kompiuteryje neįdiegtas. Įdiekite jį iš tailscale.com, prijunkite ir bandykite dar kartą.",
      tailscaleStopped:
        "„Tailscale“ įdiegtas, bet neprijungtas. Prijunkite jį ir bandykite dar kartą.",
      addressUsed: "Šį adresą naudoja kita darbo erdvė. Pasirinkite kitą.",
      tailscaleServe:
        "„Tailscale“ adreso neįjungė. Gali būti, kad „Tailscale“ administravimo skydelyje jūsų tailnet dar reikia įjungti HTTPS.",
      failed: "Nepavyko pakeisti nuotolinės prieigos. Bandykite dar kartą.",
    },
  },
  keepAwake: {
    title: "Neleisti šiam kompiuteriui užmigti",
    off: "Išjungta",
    offHint: "Kompiuteris užmiega pagal savo nustatymus, net kai Botai dirba.",
    working: "Kol Botai dirba",
    workingHint: "Kompiuteris neužmiega, kol jame dirba bent vienas Botas.",
    always: "Visada",
    alwaysHint: "Kompiuteris neužmiega, kol veikia „Novogent“.",
    holding: "Dabar užmigti neleidžiama.",
    resting: "Dabar kompiuteris gali užmigti.",
    lid: "Uždarius nešiojamojo kompiuterio dangtį, jis vis tiek užmigs.",
    notHere:
      "Čia „Novogent“ veikia konteineryje, todėl negali neleisti kompiuteriui užmigti. Miego nustatymus keiskite kompiuteryje, kuriame veikia konteineris.",
    failed: "Nepavyko pakeisti. Bandykite dar kartą.",
  },
  health: {
    title: "Būklė",
    logs: "Žurnalai",
    logsLine: "Ką dirbdami užrašė „Hermes“ ir šis serveris",
    hermesLogs: "Ką „Hermes“ užrašė šiame kompiuteryje",
    issues: "Nustatymų problemos",
    issuesNone: "Šiame kompiuteryje „Hermes“ neranda problemų nė vieno Boto nustatymuose.",
    issuesCount_one: "{{count}} problema",
    issuesCount_few: "{{count}} problemos",
    issuesCount_many: "{{count}} problemos",
    issuesCount_other: "{{count}} problemų",
    issuesFailed: "Nepavyko nuskaityti nustatymų problemų.",
    codex:
      "Kai naudojami „OpenAI“ modeliai, šio Boto atsakymus kuria „Codex“, o ne „Hermes“. „Novogent“ to nepalaiko: tada Botas negali naudotis savo atmintimi ir „Novogent“ įrankiais.",
    codexLeave: "Naudoti „Hermes“",
    codexLeaveFor: "Naudoti „Hermes“ Botui {{name}}",
    codexLeft: "Nuo kito atsakymo {{name}} dirbs su „Hermes“",
    codexFailed: "Nepavyko pakeisti. Bandykite dar kartą.",
    error: "Klaida",
    warning: "Įspėjimas",
    audit: "Saugos patikra",
    auditRun: "Tikrinti dabar",
    auditRunning: "Tikrinami „Hermes“ naudojami paketai…",
    auditNever: "Dar netikrinta",
    auditClean_one: "Patikrintas {{count}} paketas, žinomų pažeidžiamumų nėra",
    auditClean_few: "Patikrinti {{count}} paketai, žinomų pažeidžiamumų nėra",
    auditClean_many: "Patikrinta {{count}} paketo, žinomų pažeidžiamumų nėra",
    auditClean_other: "Patikrinta {{count}} paketų, žinomų pažeidžiamumų nėra",
    auditFound_one: "{{count}} žinomas pažeidžiamumas, patikrinta paketų: {{components}}",
    auditFound_few: "{{count}} žinomi pažeidžiamumai, patikrinta paketų: {{components}}",
    auditFound_many: "{{count}} žinomo pažeidžiamumo, patikrinta paketų: {{components}}",
    auditFound_other: "{{count}} žinomų pažeidžiamumų, patikrinta paketų: {{components}}",
    auditAt: "Patikrinta: {{day}}, {{time}}",
    auditFailed: "Patikra nebaigta. „Hermes“ pranešė:",
    auditStartFailed: "Nepavyko pradėti patikros. Bandykite dar kartą.",
    auditPrivacy:
      "„Hermes“ tikrina paketus, kuriuos šiame kompiuteryje naudoja jis pats, jo papildiniai ir numatytojo Boto jungtys. Viešai pažeidžiamumų duomenų bazei OSV.dev siunčiami tik paketų pavadinimai ir versijos.",
    fixedIn: "Ištaisyta versijoje {{versions}}",
    noFix: "Pataisytos versijos dar nėra",
    severity: {
      critical: "Kritinis",
      high: "Didelis",
      moderate: "Vidutinis",
      low: "Mažas",
      unknown: "Neįvertintas",
    },
  },
  logs: {
    title: "Žurnalai",
    intro:
      "Naujausios eilutės, pati naujausia gale. Jose gali būti to, ką Botas skaitė ar rašė, todėl jas matote tik jūs.",
    source: "Žurnalas",
    bot: "Botas",
    level: "Lygis",
    search: "Ieškoti",
    searchHint: "Rodomos tik eilutės, kuriose yra šie žodžiai.",
    refresh: "Įkelti iš naujo",
    sources: {
      errors: "Klaidos",
      agent: "Botų darbas",
      gateway: "Šliuzas",
      mcp: "Jungtys",
      update: "„Hermes“ naujiniai",
      server: "„Novogent“ serveris",
    },
    levels: {
      all: "Visi",
      info: "Informacija",
      warning: "Įspėjimai",
      error: "Klaidos",
    },
    lines: "Žurnalo eilutės",
    empty: "Tokių eilučių nėra.",
    noServerLog:
      "Šis serveris čia neįdiegtas kaip paslauga, todėl jo žurnalas yra ten, kur buvo paleistas „Novogent“.",
    failed: "Nepavyko nuskaityti žurnalo.",
  },
  server: {
    title: "Serveris",
    intro: "Kaip šiame kompiuteryje veikia „Hermes“.",
    status: "Būsena",
    healthy: "Veikia gerai",
    degraded: "Reikia dėmesio",
    hermes: "Hermes",
    plugin: "„Novogent“ papildinys",
    pluginOff: "Neįjungtas",
    pluginStopped:
      "Kol papildinys neįjungtas, darbo erdvės funkcijos paslėptos. Pokalbyje paprašykite Boto ({{name}}) „Hermes“ programoje įjungti papildinį novogent.",
    background: "Žinučių programėlės ir rutinos",
    running: "Veikia",
    stopped: "Sustabdyta",
    backgroundStopped:
      "Rutinos ir žinučių programėlės laukia, kol tai vėl veiks. Pokalbyje paprašykite Boto ({{name}}) paleisti.",
    storage: "Duomenų saugykla",
    storageOk: "Veikia gerai",
    storageDegraded: "Reikia dėmesio",
    unknown: "Nežinoma",
    apps: "Žinučių programėlės",
    appsCount: "Prijungta {{connected}} iš {{configured}}",
    memory: "Operatyvioji atmintis",
    disk: "Diskas",
    free: "Laisva {{free}} iš {{total}}",
    memoryElevated: "Operatyviosios atminties lieka mažai. Botai gali dirbti lėčiau.",
    memoryCritical:
      "Operatyvioji atmintis beveik pilna. „Hermes“ gali sustoti, kol jos atsilaisvins.",
    diskElevated: "Diske lieka mažai vietos.",
    diskCritical:
      "Diskas beveik pilnas. Kol neatlaisvinsite vietos, nauji darbai gali būti neišsaugoti.",
    data: "Kur „Hermes“ laiko duomenis",
    dataLine: "Čia „Hermes“ laiko šio kompiuterio pokalbius, atmintį, rutinas ir užduočių lentą.",
    update: "„Hermes“ naujiniai",
    checking: "Tikrinama…",
    upToDate: "Naujausia versija",
    updateAvailable: "Yra naujesnis „Hermes“",
    behind_one: "Atsilieka {{count}} pakeitimu",
    behind_few: "Atsilieka {{count}} pakeitimais",
    behind_many: "Atsilieka {{count}} pakeitimo",
    behind_other: "Atsilieka {{count}} pakeitimų",
    updateUnknown: "Šiuo metu nepavyksta patikrinti, ar yra naujinių.",
  },
  workspaces: {
    title: "Kitos šio serverio darbo erdvės",
    refresh: "Įkelti darbo erdves iš naujo",
    loadFailed: "Nepavyko įkelti darbo erdvių sąrašo. Įkelkite jį iš naujo.",
    empty: "Kitų darbo erdvių šiame serveryje nėra.",
    name: "Naujos darbo erdvės pavadinimas",
    hint: "Kiekviena darbo erdvė turi savo paskyras, Botus ir failus.",
    invalid: "Įveskite pavadinimą nuo 1 iki 80 simbolių.",
    create: "Sukurti darbo erdvę",
    making:
      "Tai gali užtrukti apie minutę, paskui erdvė atsidarys pati. Jei išeisi iš šio puslapio, ruošimas tęsis, o darbo erdvę galėsi atidaryti iš Nustatymų.",
    steps: {
      hermes: "Sava vieta „Hermes“",
      plugin: "Ryšys tarp „Hermes“ ir „Novogent“",
      start: "Duomenų bazė ir pirmasis paleidimas",
    },
    createFailed:
      "Nepavyko įsitikinti, ar darbo erdvė sukurta. Prieš bandydami dar kartą, patikrinkite sąrašą.",
    open: "Atidaryti",
    openNamed: "Atidaryti „{{name}}“",
    openFailed: "Nepavyko atidaryti darbo erdvės. Bandykite dar kartą.",
    unavailable: "Nepasiekiama. Įkelkite sąrašą iš naujo ir patikrinkite.",
  },
  machines: {
    title: "„Hermes“ kompiuteriai",
    primary: "Šis serveris",
    unnamed: "Kompiuteris {{id}}",
    add: "Susieti kitą kompiuterį",
    empty: "Susietų kompiuterių dar nėra.",
    refresh: "Įkelti kompiuterius iš naujo",
    loadFailed: "Nepavyko įkelti su šia darbo erdve susietų kompiuterių.",
    state: {
      online: "Prisijungus",
      pending: "Laukia patikros",
      offline: "Neprisijungus",
      paused: "Pristabdyta",
      unpaired: "Reikia susieti",
    },
    pending:
      "Darbai prasidės, kai „Novogent“ patikrins darbo erdvės taisykles, biudžetus, papildinius ir prieigą prie failų.",
    paused: "Prijunkite iš naujo, kad šis kompiuteris vėl pasiektų darbo erdvę.",
    unpaired: "Sukurkite naują susiejimo kodą ir vėl prijunkite šį kompiuterį.",
    address: "Kompiuterio adresas",
    version: "„Hermes“ versija",
    identity: "„Hermes“ diegimo ID",
    seen: "Paskutinį kartą prisijungta",
    never: "Niekada",
    capabilities: "Nurodytos funkcijos",
    pluginFailed: "Nepavyko patikrinti „Novogent“ papildinio.",
    noModules: "Modulių nėra",
    roster: "Botų sąrašas",
    busyInput: "Žinutės, kol Botas dirba",
    none: "Nenurodyta",
    name: "Kompiuterio pavadinimas",
    invalid:
      "Įveskite nuo 1 iki 64 simbolių. Tinka raidės, skaičiai, tarpai, taškai, pabraukimo brūkšniai, brūkšneliai ir skliaustai.",
    create: "Gauti susiejimo kodą",
    pairHelp:
      "Kitame kompiuteryje paleiskite susiejimo programos diegimą. Įveskite savo darbo erdvės HTTPS adresą ir šį vienkartinį kodą.",
    expires: "Kodas galioja iki {{time}} ir dings, kai uždarysite šį langą.",
    expired: "Kodas nebegalioja. Uždarykite šį langą ir gaukite naują.",
    pairFailed: "Nepavyko gauti kodo. Prieš bandydami dar kartą, patikrinkite kompiuterių sąrašą.",
    rename: "Pervardyti",
    save: "Išsaugoti pavadinimą",
    test: "Tikrinti ryšį",
    testing: "Tikrinamas ryšys…",
    testOk: "Kompiuteris atsakė.",
    testFailed:
      "Kompiuteris neatsako. Patikrinkite, ar veikia susiejimo programa, ir bandykite dar kartą.",
    disconnect: "Pristabdyti ryšį",
    reconnect: "Prijungti iš naujo",
    rotate: "Pakeisti susiejimo raktą",
    recoveryId: "Kompiuterio ID atkurti iš kopijos",
    rotateWarning:
      "Sukūrus kodą, dabartinis raktas iškart nustoja veikti. Kad šis kompiuteris vėl prisijungtų, jį reikės susieti iš naujo.",
    revoke: "Panaikinti prieigą",
    revokeWarning:
      "Šis kompiuteris visam laikui neteks prieigos prie darbo erdvės. Šio veiksmo nebus galima anuliuoti. Kito kompiuterio duomenys lieka jame.",
    saving: "Išsaugomi pakeitimai…",
    failed:
      "Nepavyko įsitikinti, ar pakeitimas atliktas. Prieš bandydami dar kartą, įkelkite kompiuterių sąrašą iš naujo.",
  },
  maintenanceRisk:
    "Darbai gali nutrūkti ir čia: {{names}}. Prijunkite neprisijungusius kompiuterius ir suderinkite atnaujinimą ar taisymą tuose, kurie naudoja tą patį „Hermes“.",
  unknownMachine: "neatpažintas kompiuteris",
  updates: {
    title: "„Novogent“ naujiniai",
    notSetUp:
      "Šioje versijoje automatinis atnaujinimas nenustatytas. Naujų versijų „Novogent“ pats neieško.",
    neverChecked: "Dar netikrinta",
    checked: "Versija naujausia. Paskutinį kartą tikrinta: {{time}}.",
    checkedWaiting: "Paskutinį kartą tikrinta: {{time}}",
    check: "Tikrinti dabar",
    checking: "Tikrinama…",
    checkFailed: "Nepavyko patikrinti. Bandykite dar kartą.",
    loadFailed: "Nepavyko įkelti „Novogent“ naujinių.",
    problem: {
      unreachable:
        "Paskutinį kartą tikrinant atsakymo negauta. „Novogent“ bandys dar kartą maždaug per valandą.",
      refused:
        "Paskutinį kartą tikrinant rasta tai, ko „Novogent“ kūrėjai nepasirašė. Tai nepanaudota, toliau veikia ši versija.",
      tooNew:
        "Yra nauja versija, kurios ši nemoka perskaityti. Serveryje įvykdykite novogent update arba įdiekite naujausią darbalaukio programą.",
      older: "Paskutinį kartą tikrinant rasta versija, senesnė už jau matytą. Ji nepanaudota.",
    },
    quiet: {
      unreached:
        "„Novogent“ jau dvi savaites nepasiekia naujinių adreso, todėl galbūt praleidžia saugos naujinius. Patikrinkite serverio interneto ryšį.",
      old: "„Novogent“ jau kelis mėnesius nerado nieko naujo. Jei žinote, kad yra naujesnė versija, gali būti, kad šis serveris jos nepasiekia.",
    },
    waitingTitle: "Novogent {{version}}",
    urgency: {
      urgent: "Skubus saugos naujinys",
      security: "Saugos naujinys",
      ordinary: "Nauja versija",
    },
    when: "Naujinys bus įdiegtas automatiškai, kai Botai baigs pradėtus darbus. Anksčiausiai: {{from}}. Vėliausiai: {{latest}}.",
    postponed:
      "Atidėta iki: {{from}}. Tada naujinys bus įdiegtas automatiškai. Vėliausiai: {{latest}}.",
    hold: {
      ordinary: "Naujinys bus įdiegtas, kai norėsite.",
      hermes:
        "Reikia „Hermes“ {{hermes}} arba naujesnio. Pirmiausia žemiau atnaujinkite „Hermes“. Jo atnaujinimo anuliuoti negalima, todėl „Novogent“ pats to nedaro.",
      shared:
        "Tą patį „Hermes“ naudoja ir kitas šio kompiuterio „Novogent“, todėl automatiškai nediegiama. Pasirinkite tinkamą laiką ir įdiekite čia.",
      off: "Automatinis diegimas išjungtas, todėl naujinys laukia jūsų.",
      takenBack: "Kažkas grįžo prie ankstesnės versijos, todėl ši automatiškai nediegiama.",
      failed: "Kelis kartus įdiegti nepavyko, todėl automatiškai daugiau nebandoma.",
    },
    way: {
      container:
        "Šis „Novogent“ veikia iš „Docker“ atvaizdo. Kad gautumėte naujas versijas, atnaujinkite atvaizdą ten, kur jį laikote.",
      noService:
        "Šis serveris neveikia kaip foninė paslauga, todėl pats iš naujo pasileisti negali. Kad gautumėte naujas versijas, serveryje įvykdykite novogent update.",
      development: "Tai kūrimo kopija. Naujas versijas ji gauna kartu su kodu.",
      workspace:
        "Visų šio serverio darbo erdvių naujiniais rūpinasi pirmoji. Juos rasite jos nustatymuose.",
    },
    notes: "Kas keičiasi",
    install: "Įdiegti dabar",
    postpone: "Atidėti dienai",
    installHint: "Diegiant „Novogent“ minutę ar dvi neveiks. Botai dirbs toliau.",
    failedAction: "Nepavyko. Puslapis dabar rodo tikrąją būseną.",
    running: {
      starting: "Diegiamas „Novogent {{version}}“. Ruošiamasi…",
      downloading: "Diegiamas „Novogent {{version}}“. Atsisiunčiama…",
      checking: "Diegiamas „Novogent {{version}}“. Tikrinamas atsisiųstas failas…",
      installing: "Diegiamas „Novogent {{version}}“. Minutę ar dvi „Novogent“ neveiks…",
    },
    lastDone: "„Novogent {{version}}“ įdiegtas: {{time}}.",
    lastFailed: "Nepavyko įdiegti „Novogent {{version}}“ ({{time}}). {{why}}",
    why: {
      busy: "Tuo metu buvo kuriama atsarginė kopija arba vyko kitas pakeitimas. „Novogent“ bandys dar kartą.",
      download: "Nepavyko visko atsisiųsti.",
      refused: "Atsisiųstas failas nebuvo pasirašyta versija, todėl nepanaudotas.",
      hermes: "„Hermes“ senesnis, nei reikia.",
      update: "Toliau veikia ankstesnė versija.",
      interrupted: "Diegimas nutrūko, toliau veikia ankstesnė versija.",
    },
    automatic: "Automatiškai diegti saugos naujinius",
    automaticHint:
      "Prieš kiekvieną diegimą ir po jo gausite žinutę. Kiti naujiniai lauks, kol juos įdiegsite.",
    automaticFailed: "Nepavyko pakeisti. Bandykite dar kartą.",
    tell: {
      willTitle: "„Novogent {{version}}“ ištaiso saugos problemą",
      willBody:
        "Naujinys bus įdiegtas automatiškai, kai Botai baigs pradėtus darbus. Anksčiausiai: {{from}}. Vėliausiai: {{latest}}. Atidėti galite puslapyje Nustatymai > Serveris.\n\n{{notes}}",
      newTitle: "Išleistas „Novogent {{version}}“",
      newBody: "Kai bus patogu, įdiekite puslapyje Nustatymai > Serveris.\n\n{{notes}}",
      needsTitle: "„Novogent {{version}}“ ištaiso saugos problemą ir laukia jūsų",
      needs: {
        hermes:
          "Reikia „Hermes“ {{hermes}} arba naujesnio. Jo atnaujinimo anuliuoti negalima, todėl puslapyje Nustatymai > Serveris pirmiausia atnaujinkite „Hermes“, o tada įdiekite „Novogent“.",
        shared:
          "Tą patį „Hermes“ naudoja ir kitas šio kompiuterio „Novogent“, todėl automatiškai nediegiama. Pasirinkite tinkamą laiką ir įdiekite puslapyje Nustatymai > Serveris.",
        off: "Automatinis diegimas išjungtas. Įdiekite puslapyje Nustatymai > Serveris.",
        container:
          "Šis „Novogent“ veikia iš „Docker“ atvaizdo. Atnaujinkite atvaizdą ten, kur jį laikote.",
        noService: "Kad įdiegtumėte, serveryje įvykdykite novogent update.",
      },
      doneTitle: "„Novogent {{version}}“ įdiegtas",
      doneBody: "Iki tol veikė {{from}} versija. Viskas vėl veikia.",
      failedTitle: "Nepavyko įdiegti „Novogent {{version}}“",
      failedBody:
        "Toliau veikia {{from}} versija, automatiškai „Novogent“ daugiau nebandys. Kas nutiko, matysite puslapyje Nustatymai > Serveris.",
      failedAgain:
        "Toliau veikia {{from}} versija. „Novogent“ pats bandys dar kartą. Kas nutiko, matysite puslapyje Nustatymai > Serveris.",
      quietTitle: "„Novogent“ galbūt negauna naujinių",
      quietBody:
        "Šis serveris jau seniai negavo naujų žinių apie naujinius. Priežastį rasite puslapyje Nustatymai > Serveris.",
    },
  },
  hermesUpdate: {
    start: "Atnaujinti",
    startUntested: "Vis tiek atnaujinti",
    untested: "Išleistas „Hermes“ {{version}}, su šiuo „Novogent“ dar neišbandytas",
    untestedAny: "Išleistas naujesnis „Hermes“, su šiuo „Novogent“ dar neišbandytas",
    untestedHint:
      "Išbandytą versiją gausite su „Novogent“ naujiniu. Jei „Hermes“ atnaujinsite dabar, kai kurios „Novogent“ dalys gali nebeveikti, o senosios „Hermes“ versijos „Novogent“ grąžinti negali.",
    ahead: "„Hermes“ {{version}} yra naujesnis už tą, su kuriuo išbandytas šis „Novogent“",
    aheadFine:
      "Viskas, ką „Novogent“ naudoja, tebėra. Jei „Hermes“ ką nors daro kitaip, čia to nesimatys.",
    aheadUnknown: "„Novogent“ nepavyko patikrinti, ar tebėra viskas, ką jis naudoja.",
    aheadAffected:
      "Kol neatnaujinsite „Novogent“, šios dalys gali neveikti: {{parts}}. „Hermes“ nebeturi to, ką jos naudoja.",
    part: {
      connection: "ryšys su „Hermes“",
      plugin: "„Novogent“ papildinys",
      chat: "pokalbiai",
      bots: "Botai",
      groups: "grupės",
      models: "modeliai ir paskyros",
      connections: "jungtys",
      passwords: "slaptažodžiai ir raktai",
      abilities: "gebėjimai",
      tasks: "užduotys",
      routines: "rutinos",
      memory: "atmintis",
      files: "failai",
      messaging: "žinučių programėlės",
      computer: "Botų kompiuteris",
      voice: "balsas",
      apps: "programėlės",
      settings: "serverio nustatymai",
    },
    starting: "Pradedama atnaujinti…",
    waiting: "Laukiama, kol darbą baigs {{names}}. Iki tol „Hermes“ nieko nekeičia.",
    waitingAnyone: "Laukiama, kol bus baigti vykdomi darbai. Iki tol „Hermes“ nieko nekeičia.",
    waitLeft_one:
      "Jei darbas truks ilgiau kaip {{count}} minutę, atnaujinimas sustos nieko nepakeitęs.",
    waitLeft_few:
      "Jei darbas truks ilgiau kaip {{count}} minutes, atnaujinimas sustos nieko nepakeitęs.",
    waitLeft_many:
      "Jei darbas truks ilgiau kaip {{count}} minutės, atnaujinimas sustos nieko nepakeitęs.",
    waitLeft_other:
      "Jei darbas truks ilgiau kaip {{count}} minučių, atnaujinimas sustos nieko nepakeitęs.",
    stopWork: "Sustabdyti darbus ir atnaujinti dabar",
    cancel: "Atšaukti atnaujinimą",
    cancelling: "Atnaujinimas atšaukiamas…",
    updating: "Atnaujinamas „Hermes“…",
    fitting: "„Hermes“ atnaujintas. „Novogent“ ruošiasi jį naudoti…",
    steps: "„Hermes“ žingsniai",
    passed: "Šio pasirinkimo nebėra.",
    restarting:
      "Naujas „Hermes“ įdiegtas. „Novogent“ paleidžiamas iš naujo, kad pradėtų jį naudoti…",
    restartingVersion:
      "„Hermes“ {{version}} įdiegtas. „Novogent“ paleidžiamas iš naujo, kad pradėtų jį naudoti…",
    done: "Naujas „Hermes“ paruoštas, Botai vėl pasiekiami.",
    doneVersion: "„Hermes“ {{version}} paruoštas, Botai vėl pasiekiami.",
    note: "Vieną dalyką „Hermes“ paliko jums:",
    notReached:
      "„Hermes“ atnaujintas, bet „Novogent“ jo dar nepasiekia. Sutaisykite ryšį, ir jis vėl veiks.",
    failed: "Atnaujinimas nebaigtas. Jei Botas neatsako, sutaisykite ryšį.",
    refused: "„Hermes“ nepradėjo atnaujinimo.",
    lost: "„Novogent“ nebemato, kaip vyksta atnaujinimas. Šiek tiek palaukite ir patikrinkite dar kartą, o jei Botas neatsako, sutaisykite ryšį.",
    cancelled: "Atnaujinimas atšauktas. Niekas nepasikeitė.",
    notInstalled:
      "Šis serveris veikia ne iš tokio diegimo, kurį „Novogent“ galėtų atnaujinti, todėl „Hermes“ atnaujinamas ten, kur buvo įdiegtas.",
    elsewhere:
      "Šis „Hermes“ atnaujinamas ne iš čia, o kartu su tuo, kas jį vykdo, pavyzdžiui, su konteinerio atvaizdu.",
    hermesSays: "Ką praneša „Hermes“",
  },
  whatsNew: {
    title: "Kas naujo",
    heading: "Kas naujo „Novogent“ {{version}} versijoje",
    intro: "„Novogent“ atnaujintas. Štai kas pasikeitė.",
    row: "Kas naujo",
    rowHint: "Kas atsirado šioje „Novogent“ versijoje",
    done: "Supratau",
    open: "Atidaryti",
    notes: {
      makingBot: {
        title: "Stebėkite, kaip ruošiamas naujas Botas",
        body: "Kol „Hermes“ nustato naują Botą, jo puslapyje matyti kiekvienas baigtas žingsnis. Puslapį galite palikti, Botas vis tiek bus sukurtas.",
      },
      languageLook: {
        title: "Jūsų kalba ir išvaizda nuo pat pradžių",
        body: "Naujas žmogus pirmiausia pasirenka savo įrenginio kalbą ir išvaizdą. Iš pradžių siūloma įrenginio kalba, o jei jos nėra, anglų.",
      },
      securityUpdates: {
        title: "Saugos naujiniai įdiegiami automatiškai",
        body: "„Novogent“ dabar pats įdiegia savo saugos naujinius ir apie tai praneša savininkui. Kur pats to padaryti negali, pavyzdžiui, veikdamas per „Docker“, savininkui parodo, ką daryti. Automatinį diegimą savininkas gali išjungti puslapyje Nustatymai > Serveris.",
      },
      botsCall: {
        title: "Botai gali jums paskambinti",
        body: "Botas gali paskambinti jums per „Novogent“, kai to paprašote arba kai yra kas nors svarbaus. Kurie Botai ir kada gali skambinti, pasirenkate jūs.",
      },
      setupInChat: {
        title: "Sąranka kalbantis su Botu",
        body: "Pagrindinis Botas pokalbyje padeda savininkui žingsnis po žingsnio užbaigti sąranką, o gavęs sutikimą didžiąją dalį nustato pats.",
      },
      designedCards: {
        title: "Gražesnės Botų kortelės",
        body: "Tai, ką Botas nupiešia atsakyme, dabar rodoma kortelėje su paraštėmis, savais šriftais ir piktogramomis. Botai pradeda nuo penkiolikos paruoštų dizainų ir sužino, jei tekstas buvo sunkiai įskaitomas ar netilpo į kortelę.",
      },
      cardsEverywhere: {
        title: "Nupieštoms kortelėms nieko nereikia iš išorės",
        body: "Boto nupiešta kortelė nebelaukia šriftų ar stilių iš kitos svetainės ir matoma net tada, kai „Novogent“ atidarote adresu be https.",
      },
      repliesStay: {
        title: "Atsakymai lieka vietoje",
        body: "Atsakymas ar per visą ekraną iš jo atidarytas puslapis nebeužsidaro ir akimirkai nebedingsta, kai iškart prasideda kitas Boto atsakymas.",
      },
      onAMac: {
        title: "Išbandyta „Mac“ kompiuteryje",
        body: "„Novogent“ jau išbandytas „Mac“ kompiuteryje su „Apple“ lustu: darbalaukio programa, fone veikiantis serveris, jo naujiniai ir „Cloudflare Tunnel“.",
      },
      pullToRefresh: {
        title: "Telefone patraukite žemyn, ir puslapis įsikels iš naujo",
        body: "Į telefono pradžios ekraną įtrauktoje programėlėje patraukite puslapį iš viršaus žemyn, ir jis įsikels iš naujo su naujausia versija.",
      },
      pagesAfterUpdate: {
        title: "Po atnaujinimo puslapiai atsidaro",
        body: "Prieš atnaujinimą atidarytas puslapis pats įkelia naują versiją, o ne sustoja ties klaida.",
      },
      memoryCap: {
        title: "Atmintis veikia su daugiau modelių",
        body: "Dabar atmintis kiekvieną modelį klausia taip, kaip jam įprasta, todėl ir tokie modeliai kaip „DeepSeek“ gali iš pokalbių atrinkti, ką verta įsiminti.",
      },
      notePlaces: {
        title: "Pranešimai atidaro tinkamą vietą",
        body: "Pranešimas apie Boto atsakymą atidaro pokalbį ties tuo atsakymu, taip pat ir į telefono pradžios ekraną įtrauktoje programėlėje. Prašymas perimti kompiuterio valdymą atidaro tą prašymą.",
      },
      memoryFormat: {
        title: "Atmintis mokosi su daugiau modelių",
        body: "Jei modelis nepriima atsakymo formato, kurio prašo atmintis, jis dabar atsako be jo, ir atmintis išsaugo, ką sužinojo iš pokalbių.",
      },
      liveChat: {
        title: "Matote, kaip rašomas atsakymas",
        body: "Atsakymas rodomas, kol Botas jį rašo, taip pat ir telefone. Pataisyta žinutė matoma iškart, o Boto žingsnių tekstą galima kopijuoti.",
      },
      pauseAll: {
        title: "Pristabdyti visus",
        body: "Vienas jungiklis pristabdo visus Botus: rutinos ir nauji atsakymai laukia, kol kas nors vėl leis tęsti, o jau pradėti darbai baigiami.",
      },
      forYou: {
        title: "Puslapis „Jums“ dabar yra sąrašas",
        body: "Viskas, kas laukia jūsų, yra viename sąraše, naujausia viršuje. Kiekvienas įrašas atsidaro šalia, ten pat į jį atsakote, o atsakymą galite atsiimti.",
      },
      views: {
        title: "Rodiniai Botų duomenims",
        body: "Rezultatams atsakymuose rodyti Botai gali naudoti išsaugotą rodinį. Darbo erdvės rodinius peržiūrėsite ir pašalinsite puslapyje „Rodiniai“.",
      },
      calls: {
        title: "Per skambutį Botas girdi jus iškart",
        body: "Botas klausosi, kol kalbate, atsako jūsų kalba ir pradeda kalbėti dar nebaigus kurti garso.",
      },
      planBudget: {
        title: "Kiek liko plano",
        body: "Jei Botas naudoja planą, puslapyje „Biudžetas“ matyti, kiek to plano liko.",
      },
      restoreBackup: {
        title: "Atkūrimas iš kopijos programėlėje",
        body: "Puslapyje „Atsarginės kopijos“ darbo erdvę iš kopijos galite atkurti jūs arba Botas.",
      },
      usageHistory: {
        title: "Naudojimo istorija",
        body: "Kiek Botai kainavo ir kiek tokenų sunaudojo pagal paslaugą, modelį ir Botą per 7, 30 ar 90 dienų.",
      },
      pageLinks: {
        title: "Nuorodos į reikiamą puslapį",
        body: "Kai Botas nurodo nustatymą, nuoroda atidaro tą puslapį programėlėje. Atskirai parašyta nuoroda rodoma kaip kortelė.",
      },
      reviews: {
        title: "Peržiūrėkite Boto variantus po vieną",
        body: "Kiekvienam variantui, kurį Botas prašo peržiūrėti, pritarkite, pakeiskite jį su pastaba arba praleiskite, o tada išsiųskite visus kartu.",
      },
      tasksLine: {
        title: "Neatliktos Boto užduotys virš pokalbio",
        body: "Eilutė virš žinutės laukelio rodo, ką Botui dar reikia atlikti, o kiekvieną užduotį galima iš jos atidaryti.",
      },
      learning: {
        title: "Pasirinkite, kaip Botas mokosi",
        body: "Boto atminties puslapyje įjunkite arba išjunkite savarankišką mokymąsi arba nurodykite, kad prieš ką nors įsimindamas Botas paklaustų.",
      },
      filePanel: {
        title: "Failai atsidaro šalia pokalbio",
        body: "Boto perduotas failas atsidaro šoniniame skydelyje, todėl jį perskaitote neišeidami iš pokalbio.",
      },
    },
  },
  about: {
    title: "Apie",
    versionRow: "Versija",
    hermes: "Hermes",
    connection: "Ryšys",
    connected: "Prisijungta",
    notConnected: "Neprisijungta",
    chats: "Kur laikomi jūsų pokalbiai",
    chatsLine: "„Hermes“ šiame serveryje.",
    license: "Licencija",
    licenseLine:
      "PolyForm Noncommercial 1.0.0. Komerciniam naudojimui reikia komercinės „Novogent“ licencijos.",
    diagnostics: "Atsisiųsti diagnostikos failą",
    diagnosticsPreparing: "Ruošiama…",
    diagnosticsFooter:
      "Versijos ir nustatymai, reikalingi pagalbai. Apie raktus nurodoma tik tai, ar jie yra, o žinučių, atminties ir failų čia nėra. Niekas niekur nesiunčiama.",
    diagnosticsFailed: "Nepavyko paruošti diagnostikos failo. Bandykite dar kartą.",
  },
};
