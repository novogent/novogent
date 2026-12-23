import type { Translated } from "../../translation";

export const settings: Translated = {
  title: "Beállítások",
  loadError: "A szerver most nem érhető el. Ellenőrizd, hogy fut-e, majd próbáld újra.",
  hermesOffline: "A Hermes most nem érhető el. Ellenőrizd, hogy fut-e, majd próbáld újra.",
  repair: {
    intro:
      "A javítás újra megkeresi a Hermest, frissíti az átjárószolgáltatását, és ellenőrzi a kapcsolatot. A munkaterület adatai változatlanok maradnak.",
    start: "Kapcsolat javítása",
    running: "Javítás…",
    reason: "A Hermes válasza",
    done: "Kész a javítás. A Novogent újra eléri a Hermest.",
    restarting: "Kész a javítás. A Novogent most újraindul…",
    notDone:
      "A Novogent még mindig nem éri el a Hermest. A fenti utolsó lépésekből kiderül, miért.",
    failed: "A javítás félbeszakadt. Próbáld újra.",
    notInstalled: "Ez a szerver nem olyan telepítésből fut, amelyet a Novogent meg tud javítani.",
  },
  readOnly: "Ezt csak az módosíthatja, aki a Novogentet telepítette.",
  mainBot: {
    fallback: "A fő Botod",
  },
  sections: {
    label: "A beállítások részei",
    setup: "Beállítás",
    account: "Fiók",
    company: "Munkaterület",
    models: "Modellek",
    notifications: "Értesítések",
    security: "Biztonság",
    remoteAccess: "Távoli elérés",
    backups: "Biztonsági mentések",
    memory: "Memória",
    server: "Szerver",
    about: "Névjegy",
  },
  frame: {
    person: "{{name}}, {{title}}",
    line: "{{company}} · {{person}}",
  },
  index: {
    titleEmail: "{{title}} · {{email}}",
    companyAndBots: "Munkaterület és Botok",
    access: "Hozzáférés és biztonság",
    services_one: "{{count}} szolgáltatás",
    services_other: "{{count}} szolgáltatás",
    quiet: "Csendes: {{start}}–{{end}}",
    devices_one: "{{count}} készülék",
    devices_other: "{{count}} készülék",
    version: "Verzió: {{version}}",
    serverHealthy: "Rendben működik",
    serverDegraded: "Figyelmet igényel",
    serverUnreachable: "A Hermes nem érhető el",
  },
  account: {
    title: "Fiók",
    intro: "A munkaterület tagjai ezen a néven és ezzel a képpel látnak.",
  },
  company: {
    title: "Munkaterület",
    intro: "A munkaterületen mindenki ugyanazt a nevet, színt és logót látja.",
    name: "Név",
    nameHint: "A munkaterület ikonja mellett, a menükben és a „Munkaterület” oldalon jelenik meg.",
    nameFailed: "A nevet nem sikerült menteni. Próbáld újra.",
    saveName: "Név mentése",
    timeZone: "Időzóna",
    timeZoneNote:
      "Az új rutinok és a heti jelentések ehhez igazodnak. A meglévő rutinok megtartják a sajátjukat.",
    timeZoneFailed: "Az időzónát nem sikerült menteni. Próbáld újra.",
    contents: "Ezen a munkaterületen",
    teams: "Csapatok",
    budget: "Költségkeret",
    monthlyLimit: "Havi limit",
    noLimit: "Nincs",
    spent: "Havi költés",
    spentShare: "{{spent}} · {{share}}%",
  },
  rows: {
    models: "Modellek",
    modelsNone: "Még nincs",
    bots: "Botok",
    people: "Emberek",
    transfer: "Költöztetés és átadás",
    server: "Szerver",
    remoteAccess: "Távoli elérés",
    backups: "Biztonsági mentések",
    backupsOn: "Bekapcsolva",
    backupsOff: "Kikapcsolva",
    security: "Bejelentkezés és biztonság",
    changes: "Változásnapló",
    about: "Névjegy",
  },
  chat: {
    title: "Csevegés",
    steps: "Lépések megjelenítése munka közben",
    stepsNote:
      "Kikapcsolva csak a legutóbbi lépés látszik. Koppints rá, ha mindet látni szeretnéd.",
    lookout: "Széljegyzetek munka közben",
    lookoutNote:
      "Amikor egy Bot hosszabb munkát fejez be neked, egy gyors ellenőrzés átnézi a csevegést, és szól, ha van valami, amiről kár lenne lemaradnod. Ez is a Bot saját modelljével fut.",
  },
  appearance: {
    title: "Megjelenés",
    theme: "Színmód",
    system: "Rendszer",
    light: "Világos",
    dark: "Sötét",
    sample: "A",
    textSize: "Betűméret",
    small: "Kis betűk",
    default: "Alapértelmezett betűméret",
    large: "Nagy betűk",
    larger: "Nagyobb betűk",
    largest: "Legnagyobb betűk",
    note: "A fiókodhoz tartozik, így minden készüléken ugyanazt látod, ahol bejelentkezel.",
    companyColour: "A munkaterület színe",
    companyColourNote:
      "A menü tetején lévő ikon mindenkinél ilyen színű. Olyat válassz, amelyről könnyen megismered ezt a munkaterületet.",
    companyColourFailed: "A színt nem sikerült módosítani. Próbáld újra.",
    companyLogo: "A munkaterület logója",
    companyLogoNote:
      "Mindenki ezt a logót látja széles képernyőn a bal oldalon, a böngészőlapon és az asztali alkalmazás munkaterületei között.",
    companyLogoFailed: "A logót nem sikerült módosítani. Próbáld újra.",
  },
  picture: {
    choose: "Kép kiválasztása",
    change: "Módosítás",
    remove: "Eltávolítás",
    unreadable:
      "A Novogent nem tudja képként megnyitni ezt a fájlt. Válassz PNG-, JPEG-, WebP- vagy SVG-fájlt.",
  },
  profile: {
    title: "Profil",
    picture: "Profilkép",
    pictureNote: "A munkaterületen mindenki a neved mellett látja.",
    pictureFailed: "A képet nem sikerült módosítani. Próbáld újra.",
    name: "Név",
    nameHint: "Ezen a néven látnak a munkaterületen.",
    nameEmpty: "Írj be egy nevet.",
    nameFailed: "A nevet nem sikerült módosítani. Próbáld újra.",
    save: "Mentés",
    email: "E-mail-cím",
  },
  language: {
    title: "Nyelv",
    beta: "{{name}} (béta)",
  },
  timeZone: {
    title: "Időzóna",
    note: "Minden időpontot eszerint látsz és adsz meg.",
    device: "Automatikus ({{zone}})",
    server: "A szerver ideje",
    company: "A munkaterület ideje",
  },
  signOut: "Kijelentkezés",
  signingOut: "Kijelentkezés…",
  signOutFailed: "Nem sikerült kijelentkezni. Ellenőrizd a kapcsolatot, és próbáld újra.",
  backups: {
    title: "Biztonsági mentések",
    intro:
      "A Novogent a megadott ütemezés szerint biztonsági mentést készít a munkaterület adatairól, fiókjairól, munkamappájáról és memóriájáról, valamint a csatlakoztatott számítógépek Botjairól, beszélgetéseiről és rutinjairól.",
    unavailable:
      "Ez a szerver telepítési mappa nélkül fut, ezért nem készít biztonsági mentést. Mentsd az adatmappát ott, ahol a szerver fut.",
    unavailableRestore:
      "Ha egy korábbi állapothoz szeretnél visszatérni, állítsd le a konténert, állítsd vissza az adatkötetét a futtató platform (Docker, Coolify) mentéséből, majd indítsd el újra.",
    off: {
      title: "Rendszeres mentés a munkaterületről",
      body: "Minden mentést egy helyreállítási kulcs titkosít, amely csak nálad van meg. Enélkül senki sem tudja megnyitni a mentést, a Novogent sem.",
      start: "Biztonsági mentés bekapcsolása",
    },
    key: {
      title: "A helyreállítási kulcsod",
      body: "Tartsd jelszókezelőben, vagy nyomtasd ki, és tedd biztonságos helyre. Mostantól minden mentést ez nyit. A Novogent nem őrzi meg, és többé nem tudja megmutatni.",
      replacing:
        "A korábbi mentéseket továbbra is csak a régi kulcs nyitja. Őrizd meg, amíg azok a mentések megvannak.",
      copy: "Másolás",
      copied: "Másolva",
      save: "Mentés fájlba",
      fileName: "novogent-helyreallitasi-kulcs.txt",
      fileText:
        "# Novogent helyreállítási kulcs\n# Az ezzel készült mentéseket nyitja: novogent restore --key-file <ez a fájl>, vagy age -d -i <ez a fájl>.\n{{key}}\n",
      saved: "Elmentettem a helyreállítási kulcsot",
      turnOn: "Biztonsági mentés bekapcsolása",
      useNew: "Új kulcs használata",
      failed: "Nem sikerült kulcsot létrehozni. Próbáld újra.",
    },
    status: {
      title: "Állapot",
      last: "Legutóbbi mentés",
      never: "Még nincs",
      next: "Következő mentés",
      soon: "Néhány percen belül",
      running: "Biztonsági mentés folyamatban",
      now: "Biztonsági mentés most",
      failed: "A legutóbbi mentés nem sikerült",
    },
    steps: {
      hermes: "Botok mentése",
      database: "A Novogent adatainak mentése",
      memory: "Memória mentése",
      archive: "A mentés titkosítása",
      folder: "Másolás a mappába",
      s3: "Feltöltés a tárhelyre",
    },
    problems: {
      off: "A biztonsági mentésekhez még nincs helyreállítási kulcs.",
      notInstalled: "Ez a szerver nem készít biztonsági mentést.",
      busy: "Már folyamatban van egy mentés vagy visszaállítás. Próbáld újra, ha befejeződött.",
      hermes:
        "A Hermes nem tudott mentést készíteni magáról. Ellenőrizd, hogy fut-e, majd próbáld újra.",
      database: "A Novogent adatait nem sikerült beolvasni.",
      archive:
        "A mentést nem sikerült kiírni. Ellenőrizd, van-e elég szabad hely a szerver lemezén.",
    },
    missingMachines:
      "A legutóbbi mentésből hiányoznak egy vagy több párosított számítógép adatai. Csatlakoztasd őket újra, és készíts új mentést, mielőtt visszaállítod a munkaterületet.",
    missingMemory:
      "A memória adatbázisa nincs benne a legutóbbi mentésben, mert a memória szolgáltatása nem futott. Az állapotát itt látod: Beállítások > Memória.",
    missingHermesFiles:
      "A Hermes néhány fájlt kihagyott a legutóbbi mentésből, minden más benne van.",
    folderFailed: "A legutóbbi mentést nem sikerült a mappába másolni.",
    s3Failed: "A legutóbbi mentést nem sikerült feltölteni a tárhelyre.",
    kept: {
      title: "A szerveren",
      footer: "Helye a szerveren: {{location}}. Mindenhol a legújabb {{count}} mentés marad meg.",
      incomplete: "Hiányos mentés",
      memory: "memóriával együtt",
      beforeRestore: "visszaállítás előtt készült",
      download: "Mentés letöltése: {{date}}",
      none: "Az első mentés itt jelenik meg, amint elkészült.",
    },
    schedule: {
      title: "Mikor",
      shortcuts: "Gyakori ütemezések",
      nightly: "Minden éjjel 04:00-kor",
      sixHours: "6 óránként",
      hourly: "Óránként",
      weekly: "Vasárnaponként 04:00-kor",
      label: "Cron-kifejezés",
      hint: "Perc, óra, a hónap napja, hónap és a hét napja, a szerver ideje szerint ({{zone}}).",
      next: "Következő: {{runs}}.",
      invalid:
        "Ez az ütemezés soha nem futna le. Öt mezőt írj be. Ha például minden éjjel 04:00-kor szeretnél mentést, ezt: 0 4 * * *.",
      save: "Mentés",
      footer:
        "Ha a szerver ki volt kapcsolva, a kimaradt mentés elkészül, amint újra fut. A „Biztonsági mentés most” gombbal bármikor készíthetsz egyet.",
    },
    keep: {
      title: "Megőrzés",
      label: "Megőrzött mentések száma helyenként",
      roomLabel: "A mentések legnagyobb összmérete helyenként, GB-ban",
      roomHint:
        "Ha nem kell limit, hagyd üresen. Először a legrégebbiek törlődnek, a legújabb pedig akkor is megmarad, ha ennél nagyobb.",
      roomInvalid: "Egész számot adj meg GB-ban, vagy hagyd üresen.",
      hint: "Amikor új mentés készül, a legrégebbi törlődik.",
      invalid: "Egész számot adj meg 1 és {{max}} között.",
      save: "Mentés",
    },
    folder: {
      title: "Másolás mappába",
      footer:
        "Egy mappa a szerver számítógépén, például egy másik lemezen, vagy olyan, amelyet egy szinkronizáló alkalmazás feltölt. Minden mentés oda is átkerül.",
      label: "Mappa",
      hint: "Egy létező mappa teljes elérési útja, például /mnt/backup/novogent",
      none: "Nincs",
      save: "Mentés",
      remove: "Másolás leállítása",
      unwritable:
        "A Novogent nem tud írni ebbe a mappába. Ellenőrizd, hogy létezik-e, és hogy a szerver írhat-e bele.",
    },
    s3: {
      title: "Másolás S3-tárhelyre",
      footer:
        "Amazon S3, Cloudflare R2, Backblaze B2 vagy bármilyen tárhely, amely ismeri az S3 API-t. Minden mentés oda is felkerül, titkosítva.",
      endpoint: "Végpont",
      endpointHint:
        "Például https://<account>.r2.cloudflarestorage.com vagy https://s3.eu-central-1.amazonaws.com",
      region: "Régió",
      regionHint: "Cloudflare R2 esetén auto",
      bucket: "Tároló",
      prefix: "Mappa a tárolóban",
      prefixHint: "Nem kötelező, / jelre végződik, például novogent/",
      accessKeyId: "Hozzáférési kulcs azonosítója",
      secretAccessKey: "Titkos hozzáférési kulcs",
      secretKept: "Hagyd üresen, ha a mentett kulcs maradjon",
      save: "Ellenőrzés és mentés",
      remove: "Feltöltés leállítása",
      refused:
        "A tárhely elutasította a kulcsokat ({{code}}). Ellenőrizd a tárolót és a kulcs engedélyeit.",
      unreachable: "A tárhely nem érhető el. Ellenőrizd a végpontot.",
      needsSecret: "Add meg a titkos hozzáférési kulcsot.",
    },
    recovery: {
      title: "Helyreállítási kulcs",
      newKey: "Új helyreállítási kulcs létrehozása",
      newKeyHint: "Ha a mostanit más is láthatta",
    },
    turnOff: "Biztonsági mentés kikapcsolása",
    restore: {
      title: "Visszaállítás",
      footer:
        "A Novogent előbb erről a szerverről is mentést készít, így a visszaállítás visszavonható. A visszaállítás lecseréli a munkaterület adatait, és mindenkit kijelentkeztet. Akitől a mentés óta elvettek egy Botot, az nem kapja vissza. Új számítógépen eleinte csak a tulajdonosok tartják meg a Botjaikat. Ha a „Csapatfelépítés” oldalon, a „Legutóbbi módosítások a csapatfelépítésben” részben visszavonod ezt, mindenki egyszerre visszakapja a sajátjait.",
      pairing:
        "Minden párosított számítógépen nyisd meg a Novogent asztali alkalmazást. Használd a visszaállított mentésből az adott számítógép saját archívumát és egy új párosítási kódot a munkaterületről.",
      start: "Visszaállítás mentésből",
      startHint: "A szerverről, a mappából, a tárhelyről vagy egy fájlból ezen a készüléken",
      noService: {
        title: "Ez a szerver nem tudja újraindítani magát",
        body: "A visszaállításhoz a Novogent leáll, és itt nincs szolgáltatás, amely újra elindítaná. Futtasd a novogent restore parancsot a mentés fájljával a szerver számítógépén.",
      },
      last: "Legutóbbi visszaállítás",
      stages: {
        fetching: "A mentés letöltése a tárhelyről",
        opening: "A mentés megnyitása",
        undoPoint: "Mentés a jelenlegi állapotról, hogy a visszaállítás visszavonható legyen",
        stopping: "A Novogent és a Botok leállítása",
        hermes: "Botok visszaállítása",
        database: "A Novogent adatainak visszaállítása",
        workspace: "Munkamappa visszaállítása",
        memory: "Memória visszaállítása",
        starting: "A Novogent újraindítása",
      },
      restarting:
        "A visszaállítás idejére a Novogent leállt. Amint újra fut, ez az oldal magától folytatódik.",
      done: "A szerver visszaállítva ebből a mentésből: {{date}}.",
      undo: "Ha visszavonnád, állítsd vissza az előtte készült mentést ({{backup}}) ugyanazzal a helyreállítási kulccsal.",
      changedUndo:
        "A mentésnek csak egy része állt vissza. Ha az előző állapotot szeretnéd, állítsd vissza az előtte készült mentést ({{backup}}) ugyanazzal a helyreállítási kulccsal.",
      hermesNote: "A Hermes néhány fájlt kihagyott.",
      hermesSays: "A Hermes válasza",
      workspaceAside: "Az itteni korábbi munkamappa új helye a szerveren: {{folder}}.",
      memoryFailed:
        "A memóriát nem sikerült visszaállítani. Itt látod, mire van szüksége: Beállítások > Memória.",
      signIn:
        "A Novogent újra fut, a mentésben lévő fiókokkal. Jelentkezz be az egyikkel, az akkori adataival, és megtudod, hogyan zárult a visszaállítás.",
      signInAction: "Bejelentkezés",
      notBack:
        "A Novogent még nem indult újra. Töltsd újra ezt az oldalt néhány perc múlva. Ha akkor sem elérhető, indítsd el a Novogentet a szerver számítógépén.",
      problems: {
        notInstalled: "Ezen a szerveren nincs visszaállítható telepítés.",
        noService:
          "Visszaállítás után semmi sem indítja újra ezt a szervert. Futtasd a novogent restore parancsot a szerver számítógépén.",
        busy: "Már folyamatban van egy mentés vagy egy másik visszaállítás. Próbáld újra, ha befejeződött.",
        updating: "A Hermes éppen frissül. Várd meg a frissítés végét a visszaállítással.",
        noFile: "A mentés már nincs ott, ahol volt. Válaszd ki újra.",
        fetch:
          "A mentést nem sikerült letölteni a tárhelyről. Ellenőrizd a „Másolás S3-tárhelyre” részt, majd próbáld újra.",
        wrongKey: "Ez a helyreállítási kulcs nem nyitja a mentést.",
        notABackup:
          "A Novogent nem tudta ellenőrizni ezt a mentést. Válassz egy másik, teljes mentést.",
        undoPoint:
          "A jelenlegi állapotról nem sikerült mentést készíteni, ezért semmi sem állt vissza.",
        hermesRefused:
          "A Hermes elutasította a mentést, és semmit sem állított vissza. Ez a Novogent változatlan.",
        failed: "A visszaállítás félbeszakadt.",
        lost: "A visszaállítás véget ért, de az eredménye nem ismert.",
      },
      sheet: {
        title: "Visszaállítás mentésből",
        description: "A kiválasztott mentés lecseréli a munkaterület adatait ezen a szerveren.",
        backup: "Biztonsági mentés",
        choose: "Válassz egy mentést",
        loadFailed: "A biztonsági mentések most nem tölthetők be.",
        none: "Itt még nincs mentés. Tölts fel egyet erről a készülékről.",
        incomplete:
          "A munkaterület visszaállításához teljes mentés kell. Válassz egy másikat, vagy tölts fel egy fájlt.",
        unverified: "Nincs ellenőrizve",
        checkOnOpen:
          "Ez a fájl még nincs ellenőrizve. A Novogent a helyreállítási kulcsoddal ellenőrzi, mielőtt bármilyen adatot lecserélne.",
        places: {
          here: "A szerveren",
          folder: "A mappában",
          s3: "A tárhelyen",
        },
        unread: {
          folder:
            "Azt a mappát, ahová a mentések másolata kerül, nem sikerült beolvasni, ezért az ottani mentések nem látszanak.",
          s3: "A tárhely nem érhető el, ezért az ottani mentések nem látszanak.",
        },
        upload: "Mentésfájl feltöltése",
        uploading: "Feltöltés: {{name}}, {{percent}}",
        uploaded: "Erről a készülékről: {{name}}",
        uploadFailed: "A feltöltés félbeszakadt. Próbáld újra.",
        uploadNoRoom:
          "A szerver lemezén nincs elég hely ehhez a mentéshez. Szabadíts fel helyet, és próbáld újra.",
        cancelUpload: "Feltöltés megszakítása",
        key: "Helyreállítási kulcs",
        keyHint:
          "Az a kulcs, amelyet a biztonsági mentés bekapcsolásakor mentettél el. Így kezdődik: AGE-SECRET-KEY-PQ-1.",
        warning:
          "A Novogent mentést készít a jelenlegi adatokról, lecseréli őket, és mindenkit kijelentkeztet. Az újraindulás után egy olyan fiókkal jelentkezz be, amely a mentésben szerepel.",
        run: "Visszaállítás",
      },
    },
    moving: {
      title: "Átköltözés másik számítógépre",
      steps:
        "Készíts teljes biztonsági mentést, és kapcsold ki a régi szervert, hogy a Botok csak egy helyen fussanak. Telepítsd a Novogentet az új számítógépre. A „Beállítások” oldalon nyisd meg a „Biztonsági mentések” részt, és töltsd fel a fájlt, vagy válaszd ki a mappáját vagy a tárhelyét. Végül állítsd vissza a helyreállítási kulcsoddal.",
    },
  },
  remoteAccess: {
    title: "Távoli elérés",
    intro:
      "Így éri el ezt a Novogentet a telefonod és a többi számítógép, otthonról, az irodából vagy bárhonnan.",
    now: "Jelenleg",
    alsoAt: "Itt is elérhető: {{addresses}}.",
    choose: "Váltás erre",
    kinds: {
      local: "Csak ez a számítógép",
      lan: "Helyi hálózat",
      cloudflare: "Cloudflare Tunnel",
      cloudflareToken: "Cloudflare Tunnel tokennel",
      tailscale: "Tailscale",
      proxy: "Saját domain és reverse proxy",
    },
    hints: {
      local: "Csak ezen a számítógépen nyílik meg, itt: {{address}}.",
      lan: "Az azonos hálózaton lévő készülékek itt nyitják meg: {{address}}. Az azonosítókulcshoz és az értesítésekhez HTTPS kell, ezért ott a jelszavaddal jelentkezz be.",
      lanNone: "Ennek a számítógépnek nincs helyi hálózati címe.",
      cloudflare:
        "Ajánlott, ha bárhonnan el szeretnéd érni: állandó https-cím a saját domaineden, nyitott port nélkül. Olyan Cloudflare-fiók kell hozzá, amelyben a domain is benne van.",
      cloudflareToken:
        "Ha a Cloudflare irányítópultján hoztál létre alagutat, ide illeszd be a tokenjét.",
      tailscaleReady:
        "A tailneten lévő készülékeid itt nyitják meg, amíg a Tailscale be van kapcsolva: https://{{name}}.",
      tailscaleStopped: "A Tailscale telepítve van ezen a számítógépen, de nem csatlakozik.",
      tailscaleMissing: "A Tailscale nincs telepítve ezen a számítógépen.",
      proxy: "Caddy, nginx vagy más reverse proxy, amelyet ez előtt a számítógép előtt futtatsz.",
    },
    hostname: "Cím a domaineden",
    hostnameHint:
      "Például novogent.example.com, https:// nélkül. A domainnek a Cloudflare-fiókodban kell lennie.",
    signedIn: "Ez a számítógép be van jelentkezve a Cloudflare-be.",
    signInFirst:
      "A Cloudflare előbb bejelentkezést kér: itt megjelenik egy link, te pedig kiválasztod a domaint, és jóváhagyod.",
    tokenSteps:
      "A Cloudflare irányítópultján nyisd meg a Zero Trust, Networks, Tunnels részt, és hozz létre egy alagutat (Cloudflared). Adj hozzá egy public hostname-et, amelynek a szolgáltatása http://127.0.0.1:{{port}}, majd másold ki a tokent az ott látható telepítési parancsból: ez a --token utáni hosszú szöveg.",
    tokenStepsSocket:
      "A Cloudflare irányítópultján nyisd meg a Zero Trust, Networks, Tunnels részt, és hozz létre egy alagutat (Cloudflared). Adj hozzá egy public hostname-et, amelynek a szolgáltatása unix:{{socket}}, majd másold ki a tokent az ott látható telepítési parancsból: ez a --token utáni hosszú szöveg.",
    token: "Az alagút tokenje",
    tokenHint: "Ezen a számítógépen marad, és csak a Novogent tudja elolvasni.",
    proxyUrl: "A cím, amelyet az emberek megnyitnak",
    proxyUrlHint: "Például https://novogent.example.com.",
    remoteProxy: "A proxy egy másik számítógépen fut",
    remoteProxyHint:
      "Ilyenkor a Novogent a hálózatról is fogad kapcsolatokat, nem csak erről a számítógépről.",
    proxyAddress: "A proxy számítógépének IP-címe",
    proxyAddressHint:
      "Például 192.168.1.10. A Novogent látogatónként korlátozza a bejelentkezési kísérleteket, és csak erről a címről tudja meg, ki a látogató.",
    leaving:
      "Ennek az oldalnak a címe ({{address}}) a módosítás után nem működik. Utána ezt nyisd meg: {{next}}. Ezen a számítógépen mindig megnyílik itt: http://localhost:{{port}}.",
    passkeys:
      "Az azonosítókulcs csak azon a címen működik, ahol létrehoztad. Az új címen jelentkezz be egyszer a jelszavaddal, és ott is adj hozzá egyet.",
    apply: "Alkalmazás",
    applying: "Alkalmazás…",
    stop: "Leállítás",
    stopped: "Leállítva. Semmi sem változott.",
    steps: {
      download: "A cloudflared letöltése",
      signIn: "Várakozás a Cloudflare-bejelentkezésre",
      tunnel: "Az alagút beállítása",
      route: "A cím átirányítása az alagútra",
      serve: "A tailnet-cím bekapcsolása",
    },
    starting: "Indítás",
    signInTitle: "Bejelentkezés a Cloudflare-be",
    signInBody:
      "Nyisd meg a bejelentkezést, válaszd ki a domaint, és hagyd jóvá. Utána ez az oldal magától továbblép. A link bármelyik készüléken működik.",
    signInOpen: "Cloudflare-bejelentkezés megnyitása",
    restarting: "Mentve. A Novogent újraindul az új címmel…",
    back: "A távoli elérés módosult. A Novogent itt érhető el: {{address}}.",
    elsewhere: "Mentve. Ez a cím mostantól nem működik, nyisd meg a Novogentet az új címén.",
    openNew: "Megnyitás: {{address}}",
    later: "Mentve. A Novogent következő indításakor lép életbe.",
    timeout: "A Novogent még nem indult újra. Várj egy kicsit, majd töltsd újra ezt az oldalt.",
    proxySettings:
      "Add meg ezeket a beállításokat a proxydban. Itt is megtalálod őket: {{folder}}.",
    done: "Kész",
    tryAgain: "Újra",
    replaceRecord: "Átirányítás ide",
    notInstalled:
      "Ez a Novogent a telepítő nélkül fut, például konténerben, ezért a címét ott kell beállítani, ahol fut.",
    answersAt: "Itt érhető el: {{addresses}}.",
    problems: {
      busy: "Már folyamatban van egy másik módosítás. Próbáld újra, ha befejeződött.",
      notInstalled:
        "Ez a Novogent a telepítő nélkül fut, ezért a címét ott kell beállítani, ahol fut.",
      hostname: "Ilyen címet adj meg: novogent.example.com, https:// nélkül.",
      token: "Ez nem tűnik egy alagút tokenjének.",
      proxyUrl: "Teljes címet adj meg, például https://novogent.example.com.",
      proxyAddress: "IP-címet adj meg, például 192.168.1.10.",
      noLanAddress: "Ennek a számítógépnek nincs helyi hálózati címe.",
      download:
        "Nem sikerült letölteni a cloudflared programot. Ellenőrizd a számítógép internetkapcsolatát, és próbáld újra.",
      signIn:
        "A Cloudflare-bejelentkezés nem fejeződött be. Próbáld újra, és hagyd jóvá a megnyíló oldalon.",
      tunnel: "A Cloudflare nem állította be az alagutat. Próbáld újra egy kicsit később.",
      recordExists: "Ez a cím már máshová mutat: {{host}}. Átirányítod erre az alagútra?",
      route:
        "A Cloudflare nem hozta létre a címet. Ellenőrizd, hogy a domain abban a Cloudflare-fiókban van-e, amellyel bejelentkeztél.",
      tailscaleMissing:
        "A Tailscale nincs telepítve ezen a számítógépen. Telepítsd a tailscale.com oldalról, csatlakoztasd, majd próbáld újra.",
      tailscaleStopped:
        "A Tailscale telepítve van, de nem csatlakozik. Csatlakoztasd, majd próbáld újra.",
      addressUsed: "Ezt a címet egy másik munkaterület használja. Válassz másikat.",
      tailscaleServe:
        "A Tailscale nem nyitotta meg a címet. Lehet, hogy a tailneten be kell kapcsolni a HTTPS-t a Tailscale adminisztrációs felületén.",
      failed: "A távoli elérést nem sikerült módosítani. Próbáld újra.",
    },
  },
  keepAwake: {
    title: "A számítógép ébren tartása",
    off: "Kikapcsolva",
    offHint: "A számítógép a saját beállításai szerint alszik el, akkor is, ha dolgoznak a Botok.",
    working: "Amíg a Botok dolgoznak",
    workingHint: "A számítógép ébren marad, amíg bármelyik Bot dolgozik rajta.",
    always: "Mindig",
    alwaysHint: "A számítógép ébren marad, amíg a Novogent fut.",
    holding: "Most ébren marad.",
    resting: "Most elalhat.",
    lid: "Ha lehajtod a laptop fedelét, akkor is elalszik.",
    notHere:
      "A Novogent itt konténerben fut, ezért nem tudja ébren tartani a számítógépet. Az alvó állapotot azon a számítógépen állítsd be, amelyik a konténert futtatja.",
    failed: "Nem sikerült módosítani. Próbáld újra.",
  },
  health: {
    title: "Rendszerállapot",
    logs: "Naplók",
    logsLine: "Amit a Hermes és ez a szerver működés közben feljegyzett",
    hermesLogs: "Amit a Hermes ezen a számítógépen naplózott",
    issues: "Beállítási hibák",
    issuesNone: "A Hermes ezen a számítógépen egyik Bot beállításaiban sem talált hibát.",
    issuesCount_one: "{{count}} hiba",
    issuesCount_other: "{{count}} hiba",
    issuesFailed: "Nem sikerült beolvasni a beállítási hibákat.",
    codex:
      "OpenAI-modelleknél a Hermes helyett a Codex válaszol ennek a Botnak a nevében. A Novogent ezt nem támogatja: a Bot így nem használhatja a memóriáját és a Novogent eszközeit.",
    codexLeave: "A Hermes használata",
    codexLeaveFor: "{{name}}: a Hermes használata",
    codexLeft: "{{name}} a következő válaszától a Hermest használja",
    codexFailed: "Nem sikerült módosítani. Próbáld újra.",
    error: "Hiba",
    warning: "Figyelmeztetés",
    audit: "Biztonsági ellenőrzés",
    auditRun: "Ellenőrzés most",
    auditRunning: "A Hermes csomagjainak ellenőrzése…",
    auditNever: "Még nem volt ellenőrzés",
    auditClean_one: "{{count}} csomagban nincs ismert sebezhetőség",
    auditClean_other: "{{count}} csomagban nincs ismert sebezhetőség",
    auditFound_one: "{{count}} ismert sebezhetőség, {{components}} csomag ellenőrizve",
    auditFound_other: "{{count}} ismert sebezhetőség, {{components}} csomag ellenőrizve",
    auditAt: "Ellenőrizve: {{day}}, {{time}}",
    auditFailed: "Az ellenőrzés nem fejeződött be. A Hermes válasza:",
    auditStartFailed: "Nem sikerült elindítani az ellenőrzést. Próbáld újra.",
    auditPrivacy:
      "A Hermes a saját csomagjait ellenőrzi ezen a számítógépen, valamint azokat, amelyeket a bővítményei és az alapértelmezett Bot kapcsolatai használnak. Csak a csomagok nevét és verzióját küldi el az OSV.dev nyilvános sebezhetőségi adatbázisnak.",
    fixedIn: "Javítva ebben a verzióban: {{versions}}",
    noFix: "Még nincs javított verzió",
    severity: {
      critical: "Kritikus",
      high: "Súlyos",
      moderate: "Közepes",
      low: "Enyhe",
      unknown: "Nincs besorolva",
    },
  },
  logs: {
    title: "Naplók",
    intro:
      "A legfrissebb sorok, a legújabb a végén. Az is benne lehet, amit egy Bot olvasott vagy írt, ezért csak te látod őket.",
    source: "Napló",
    bot: "Bot",
    level: "Szint",
    search: "Keresés",
    searchHint: "Csak azok a sorok látszanak, amelyekben ezek a szavak szerepelnek.",
    refresh: "Újratöltés",
    sources: {
      errors: "Hibák",
      agent: "A Botok munkája",
      gateway: "Átjáró",
      mcp: "Kapcsolatok",
      update: "Hermes-frissítések",
      server: "Novogent-szerver",
    },
    levels: {
      all: "Mind",
      info: "Információ",
      warning: "Figyelmeztetések",
      error: "Hibák",
    },
    lines: "Naplósorok",
    empty: "Nincs ilyen sor.",
    noServerLog:
      "Ez a szerver itt nem szolgáltatásként van telepítve, ezért a naplója ott van, ahol a Novogentet elindították.",
    failed: "Nem sikerült beolvasni a naplót.",
  },
  server: {
    title: "Szerver",
    intro: "Így működik a Hermes ezen a számítógépen.",
    status: "Állapot",
    healthy: "Rendben működik",
    degraded: "Figyelmet igényel",
    hermes: "Hermes",
    plugin: "Novogent-bővítmény",
    pluginOff: "Nincs bekapcsolva",
    pluginStopped:
      "A munkaterület funkciói rejtve maradnak, amíg a bővítmény nincs bekapcsolva. Kérd meg {{name}} Botot a csevegésben, hogy kapcsolja be a novogent bővítményt a Hermesben.",
    background: "Üzenetküldők és rutinok",
    running: "Fut",
    stopped: "Leállítva",
    backgroundStopped:
      "A rutinok és az üzenetküldők várnak, amíg újra nem fut. Kérd meg {{name}} Botot a csevegésben, hogy indítsa el.",
    storage: "Tárolás",
    storageOk: "Rendben",
    storageDegraded: "Figyelmet igényel",
    unknown: "Ismeretlen",
    apps: "Üzenetküldők",
    appsCount: "{{connected}} / {{configured}} csatlakoztatva",
    memory: "RAM",
    disk: "Lemez",
    free: "{{free}} szabad, összesen {{total}}",
    memoryElevated: "Kevés a szabad RAM. A Botok lelassulhatnak.",
    memoryCritical: "A RAM majdnem betelt. A Hermes leállhat, amíg fel nem szabadul valamennyi.",
    diskElevated: "Kevés a szabad hely a lemezen.",
    diskCritical:
      "A lemez majdnem betelt. Lehet, hogy az új munka nem menthető, amíg nem szabadítasz fel helyet.",
    data: "Hol tárolja a Hermes az adatokat",
    dataLine:
      "A Hermes itt tartja a számítógép csevegéseit, memóriáját, rutinjait és feladattábláját.",
    update: "Hermes-frissítések",
    checking: "Ellenőrzés…",
    upToDate: "Naprakész",
    updateAvailable: "Elérhető egy újabb Hermes",
    behind_one: "{{count}} módosítással lemaradva",
    behind_other: "{{count}} módosítással lemaradva",
    updateUnknown: "Most nem sikerült frissítést keresni.",
  },
  workspaces: {
    title: "A szerver többi munkaterülete",
    refresh: "Munkaterületek újratöltése",
    loadFailed: "A munkaterületek listája nem tölthető be. Próbáld újratölteni.",
    empty: "Ez az egyetlen munkaterület ezen a szerveren.",
    name: "Az új munkaterület neve",
    hint: "Minden munkaterületnek saját fiókjai, Botjai és fájljai vannak.",
    invalid: "1 és 80 karakter közötti nevet adj meg.",
    create: "Munkaterület létrehozása",
    making:
      "Ez körülbelül egy percig tarthat, utána magától megnyílik. Ha elhagyod ezt az oldalt, az előkészítés folytatódik, és a munkaterületet a Beállításokból nyithatod meg.",
    steps: {
      hermes: "Saját helye a Hermesben",
      plugin: "A Hermes és a Novogent közötti kapcsolat",
      start: "Az adatbázisa és az első indítás",
    },
    createFailed:
      "Nem tudni biztosan, hogy létrejött-e az új munkaterület. Nézd meg a listát, mielőtt újra próbálod.",
    open: "Megnyitás",
    openNamed: "Megnyitás: {{name}}",
    openFailed: "Nem sikerült megnyitni ezt a munkaterületet. Próbáld újra.",
    unavailable: "Nem érhető el. Töltsd újra a listát az ismételt ellenőrzéshez.",
  },
  machines: {
    title: "Hermes-számítógépek",
    primary: "Ez a szerver",
    unnamed: "Számítógép: {{id}}",
    add: "Másik számítógép párosítása",
    empty: "Még nincs párosított számítógép.",
    refresh: "Számítógépek újratöltése",
    loadFailed: "A munkaterülethez kapcsolt számítógépek nem tölthetők be.",
    state: {
      online: "Online",
      pending: "Ellenőrzésre vár",
      offline: "Offline",
      paused: "Szünetel",
      unpaired: "Párosítani kell",
    },
    pending:
      "A munka szünetel, amíg a Novogent ellenőrzi a munkaterület szabályait, a költségkereteket, a bővítményeket és a fájlhozzáférést.",
    paused: "Csatlakoztasd újra, hogy ez a számítógép ismét elérje a munkaterületet.",
    unpaired: "Hozz létre új párosítási kódot, hogy újra csatlakoztathasd ezt a számítógépet.",
    address: "A számítógép címe",
    version: "Hermes-verzió",
    identity: "A Hermes-telepítés azonosítója",
    seen: "Utolsó kapcsolat",
    never: "Még soha",
    capabilities: "Jelentett funkciók",
    pluginFailed: "Nem sikerült ellenőrizni a Novogent-bővítményt.",
    noModules: "Nincs modul",
    roster: "Botok listája",
    busyInput: "Üzenetek, amíg egy Bot dolgozik",
    none: "Nem jelentett funkciót",
    name: "A számítógép neve",
    invalid:
      "1–64 karaktert írj be. Betű, szám, szóköz, pont, aláhúzás, kötőjel és zárójel lehet benne.",
    create: "Párosítási kód kérése",
    pairHelp:
      "Nyisd meg a társalkalmazás telepítőjét a másik számítógépen. Add meg a munkaterület HTTPS-címét és ezt az egyszer használható kódot.",
    expires: "A kód eddig érvényes: {{time}}. Ha bezárod ezt az ablakot, eltűnik.",
    expired: "A kód lejárt. Zárd be ezt az ablakot, és kérj újat.",
    pairFailed:
      "Nem sikerült kódot kérni. Nézd meg a számítógépek listáját, mielőtt újra próbálod.",
    rename: "Átnevezés",
    save: "Név mentése",
    test: "Kapcsolat ellenőrzése",
    testing: "Kapcsolat ellenőrzése…",
    testOk: "A számítógép válaszolt.",
    testFailed: "Nem érkezett válasz. Ellenőrizd, hogy fut-e a társalkalmazás, és próbáld újra.",
    disconnect: "Kapcsolat szüneteltetése",
    reconnect: "Újracsatlakoztatás",
    rotate: "Párosítási kulcs cseréje",
    recoveryId: "Számítógép-azonosító a mentésből való visszaállításhoz",
    rotateWarning:
      "Az új kód létrehozásakor a mostani kulcs azonnal érvényét veszti. A számítógép csak új párosítás után csatlakozhat újra.",
    revoke: "Hozzáférés megvonása",
    revokeWarning:
      "Ezzel a számítógép végleg elveszíti a hozzáférését ehhez a munkaterülethez. Ez nem vonható vissza. A másik számítógépen lévő adatok ott maradnak.",
    saving: "Módosítások mentése…",
    failed:
      "Nem tudni biztosan, hogy a módosítás megtörtént-e. Töltsd újra a számítógépek listáját, mielőtt újra próbálod.",
  },
  maintenanceRisk:
    "A karbantartás ezeken a gépeken is megszakíthatja a munkát: {{names}}. Csatlakoztasd újra az offline gépeket, és hangold össze a frissítést vagy a javítást azokon, amelyek közös Hermest használnak.",
  unknownMachine: "ismeretlen gép",
  updates: {
    title: "Novogent-frissítések",
    notSetUp:
      "Ebben a verzióban nincsenek beállítva az automatikus frissítések. Magától nem keres új verziót.",
    neverChecked: "Még nem volt ellenőrzés",
    checked: "Naprakész. Utolsó ellenőrzés: {{time}}.",
    checkedWaiting: "Utolsó ellenőrzés: {{time}}",
    check: "Ellenőrzés most",
    checking: "Ellenőrzés…",
    checkFailed: "Nem sikerült frissítést keresni. Próbáld újra.",
    loadFailed: "Nem sikerült betölteni a Novogent frissítéseit.",
    problem: {
      unreachable:
        "Az utolsó ellenőrzéskor nem érkezett válasz. A Novogent nagyjából egy órán belül újra próbálja.",
      refused:
        "Az utolsó ellenőrzés olyasmit talált, amit nem a Novogent készítői írtak alá. A Novogent nem használta fel, és továbbra is ez a verzió fut.",
      tooNew:
        "Megjelent egy új verzió, amelyet ez a mostani nem tud beolvasni. Futtasd a szerveren a novogent update parancsot, vagy telepítsd a legújabb asztali alkalmazást.",
      older:
        "Az utolsó ellenőrzés régebbi verziót talált, mint amilyet a Novogent már látott, ezért nem használta fel.",
    },
    quiet: {
      unreached:
        "A Novogent két hete nem éri el a frissítési címét, ezért biztonsági frissítésekről maradhat le. Ellenőrizd a szerver internetkapcsolatát.",
      old: "A Novogent hónapok óta nem talált semmi újat. Ha tudsz újabb verzióról, ez a szerver talán nem éri el.",
    },
    waitingTitle: "Novogent {{version}}",
    urgency: {
      urgent: "Sürgős biztonsági frissítés",
      security: "Biztonsági frissítés",
      ordinary: "Új verzió",
    },
    when: "Magától települ, amint a Botjaid befejezték, amin dolgoznak. Legkorábban: {{from}}. Legkésőbb: {{latest}}.",
    postponed: "Elhalasztva eddig: {{from}}. Utána magától települ, legkésőbb: {{latest}}.",
    hold: {
      ordinary: "Akkor települ, amikor te szeretnéd.",
      hermes:
        "Hermes {{hermes}} vagy újabb kell hozzá. Előbb frissítsd lent a Hermest. A Hermes frissítése nem vonható vissza, ezért a Novogent nem végzi el magától.",
      shared:
        "Ugyanezt a Hermest egy másik Novogent is használja ezen a számítógépen, ezért ez a verzió nem települ magától. Válassz egy alkalmas időpontot, és telepítsd itt.",
      off: "Az automatikus telepítés ki van kapcsolva, ezért rád vár.",
      takenBack: "Valaki visszatért az ezt megelőző verzióra, ezért nem települ magától.",
      failed: "Többször sem sikerült telepíteni, ezért a Novogent magától nem próbálja újra.",
    },
    way: {
      container:
        "Ez a Novogent Docker-lemezképből fut. Az új verziókhoz ott frissítsd a lemezképet, ahol futtatod.",
      noService:
        "Ennek a szervernek nincs háttérszolgáltatása, ezért nem tudja újraindítani magát. Az új verziókhoz futtasd a szerveren a novogent update parancsot.",
      development: "Ez egy fejlesztői példány. Az új verziókat a kódjával együtt kapja meg.",
      workspace:
        "Ezen a szerveren az első munkaterület intézi a frissítéseket az összes többi helyett is. Ha látni szeretnéd őket, nyisd meg annak a munkaterületnek a beállításait.",
    },
    notes: "Mi változik",
    install: "Telepítés most",
    postpone: "Halasztás egy nappal",
    installHint:
      "Telepítés közben a Novogent egy-két percig nem érhető el. A Botjaid közben tovább dolgoznak.",
    failedAction: "Ez nem sikerült. Az oldalon most a tényleges állapotot látod.",
    running: {
      starting: "Novogent {{version}} telepítése. Előkészítés…",
      downloading: "Novogent {{version}} telepítése. Letöltés…",
      checking: "Novogent {{version}} telepítése. A letöltött fájl ellenőrzése…",
      installing: "Novogent {{version}} telepítése. A Novogent egy-két percig nem lesz elérhető…",
    },
    lastDone: "A Novogent {{version}} telepítve: {{time}}.",
    lastFailed: "A Novogent {{version}} telepítése nem sikerült: {{time}}. {{why}}",
    why: {
      busy: "Éppen biztonsági mentés vagy más módosítás futott. A Novogent újra próbálja.",
      download: "A letöltés nem fejeződött be.",
      refused: "A letöltött fájl nem az aláírt verzió volt, ezért a Novogent nem használta fel.",
      hermes: "A Hermes régebbi, mint ami kell hozzá.",
      update: "Továbbra is a korábbi verzió fut.",
      interrupted: "Félbeszakadt, továbbra is a korábbi verzió fut.",
    },
    automatic: "Biztonsági frissítések automatikus telepítése",
    automaticHint:
      "Mindegyik előtt és után üzenetet kapsz. A többi frissítés megvárja, hogy te telepítsd.",
    automaticFailed: "Nem sikerült módosítani. Próbáld újra.",
    tell: {
      willTitle: "A Novogent {{version}} biztonsági hibát javít",
      willBody:
        "Magától települ, amint a Botjaid befejezték, amin dolgoznak. Legkorábban: {{from}}. Legkésőbb: {{latest}}. Itt halaszthatod el: Beállítások > Szerver.\n\n{{notes}}",
      newTitle: "Megjelent a Novogent {{version}}",
      newBody: "Telepítsd, amikor neked megfelel, itt: Beállítások > Szerver.\n\n{{notes}}",
      needsTitle: "A Novogent {{version}} biztonsági hibát javít, és rád vár",
      needs: {
        hermes:
          "Hermes {{hermes}} vagy újabb kell hozzá. A Hermes frissítése nem vonható vissza, ezért előbb te frissítsd a Hermest, majd telepítsd a Novogentet itt: Beállítások > Szerver.",
        shared:
          "Ugyanezt a Hermest egy másik Novogent is használja ezen a számítógépen, ezért ez a verzió nem települ magától. Válassz egy alkalmas időpontot, és telepítsd itt: Beállítások > Szerver.",
        off: "Az automatikus telepítés ki van kapcsolva. Itt telepítheted: Beállítások > Szerver.",
        container:
          "Ez a Novogent Docker-lemezképből fut. Ott frissítsd a lemezképet, ahol futtatod.",
        noService: "A telepítéshez futtasd a szerveren a novogent update parancsot.",
      },
      doneTitle: "A Novogent {{version}} telepítve",
      doneBody: "A korábbi verzió {{from}} volt. Minden újra fut.",
      failedTitle: "A Novogent {{version}} telepítése nem sikerült",
      failedBody:
        "Továbbra is a korábbi verzió fut ({{from}}), és a Novogent magától nem próbálja újra. Itt látod, mi történt: Beállítások > Szerver.",
      failedAgain:
        "Továbbra is a korábbi verzió fut ({{from}}). A Novogent magától újra próbálja. Itt látod, mi történt: Beállítások > Szerver.",
      quietTitle: "A Novogent frissítésekről maradhat le",
      quietBody:
        "Ez a szerver régóta nem kapott friss értesítést a frissítésekről. Itt látod, miért: Beállítások > Szerver.",
    },
  },
  hermesUpdate: {
    start: "Frissítés",
    startUntested: "Frissítés mindenképp",
    untested: "Megjelent a Hermes {{version}}, de ezzel a Novogenttel még nincs tesztelve",
    untestedAny: "Megjelent egy újabb Hermes, de ezzel a Novogenttel még nincs tesztelve",
    untestedHint:
      "A tesztelt verziót egy Novogent-frissítés hozza majd el. Ha most frissíted a Hermest, a Novogent egyes részei leállhatnak, és a Novogent nem tudja visszaállítani a régi Hermest.",
    ahead: "A Hermes {{version}} újabb, mint amivel ezt a Novogentet tesztelték",
    aheadFine:
      "Minden megvan, amit a Novogent hív. Az itt nem látszik, ha a Hermes működése változott.",
    aheadUnknown: "A Novogent nem tudta ellenőrizni, hogy megvan-e még minden, amit hív.",
    aheadAffected:
      "Ezek a részek talán nem működnek, amíg nem frissíted a Novogentet: {{parts}}. A Hermes már nem kínál valamit, amit hívnak.",
    part: {
      connection: "Hermes-kapcsolat",
      plugin: "a Novogent bővítménye a Hermesben",
      chat: "csevegés",
      bots: "Botok",
      groups: "csoportok",
      models: "modellek és fiókok",
      connections: "kapcsolatok",
      passwords: "jelszavak és kulcsok",
      abilities: "készségek",
      tasks: "feladatok",
      routines: "rutinok",
      memory: "memória",
      files: "fájlok",
      messaging: "üzenetküldők",
      computer: "a Botok számítógépe",
      voice: "hang",
      apps: "alkalmazások",
      settings: "szerverbeállítások",
    },
    starting: "Frissítés indítása…",
    waiting:
      "Várakozás, amíg befejezik a munkájukat: {{names}}. A Hermes addig semmin sem változtat.",
    waitingAnyone:
      "Várakozás a folyamatban lévő munka végére. A Hermes addig semmin sem változtat.",
    waitLeft_one:
      "Ha a munka {{count}} percnél tovább tart, a frissítés leáll, és semmi sem változik.",
    waitLeft_other:
      "Ha a munka {{count}} percnél tovább tart, a frissítés leáll, és semmi sem változik.",
    stopWork: "Munka leállítása és frissítés most",
    cancel: "Frissítés megszakítása",
    cancelling: "Frissítés megszakítása…",
    updating: "A Hermes frissítése…",
    fitting: "A Hermes frissült. A Novogent felkészül a használatára…",
    steps: "A Hermes lépései",
    passed: "Ez a lehetőség már nem érhető el.",
    restarting: "Az új Hermes telepítve. A Novogent most újraindul…",
    restartingVersion: "A Hermes {{version}} telepítve. A Novogent most újraindul…",
    done: "Az új Hermes használatra kész, és a Botjaid újra elérhetők.",
    doneVersion: "A Hermes {{version}} használatra kész, és a Botjaid újra elérhetők.",
    note: "A Hermes egy teendőt hagyott neked:",
    notReached: "A Hermes frissült, de a Novogent még nem éri el. A kapcsolat javítása segít.",
    failed: "A frissítés nem fejeződött be. Ha egy Bot nem válaszol, javítsd meg a kapcsolatot.",
    refused: "A Hermes nem indította el a frissítést.",
    lost: "A Novogent szem elől tévesztette a frissítést. Nézz vissza kicsit később, és ha egy Bot nem válaszol, javítsd meg a kapcsolatot.",
    cancelled: "A frissítés megszakítva. Semmi sem változott.",
    notInstalled:
      "Ez a szerver nem olyan telepítésből fut, amelyet a Novogent frissíteni tud, ezért a Hermest ott kell frissíteni, ahol telepítették.",
    elsewhere:
      "Ez a Hermes nem innen frissül, hanem azzal együtt, ami futtatja, például a konténer lemezképével.",
    hermesSays: "A Hermes válasza",
  },
  whatsNew: {
    title: "Újdonságok",
    heading: "A Novogent {{version}} újdonságai",
    intro: "A Novogent frissült. Ezeket hozta magával.",
    row: "Újdonságok",
    rowHint: "Mit hozott a Novogent mostani verziója",
    done: "Értem",
    open: "Megnyitás",
    notes: {
      makingBot: {
        title: "Kövesd, ahogy elkészül az új Bot",
        body: "Amíg a Hermes beállítja az új Botot, az oldalán minden lépés megjelenik, amint kész van. Nyugodtan továbbmehetsz, a Bot akkor is elkészül.",
      },
      languageLook: {
        title: "A saját nyelved és megjelenésed már az elejétől",
        body: "Az új emberek először a készülékük nyelvét és megjelenését választják ki. A nyelv alapból a készüléké, vagy ha az nem elérhető, az angol.",
      },
      securityUpdates: {
        title: "A biztonsági frissítések maguktól települnek",
        body: "A Novogent mostantól maga telepíti a saját biztonsági frissítéseit, és szól róluk a tulajdonosnak. Ahol erre nincs mód, például a Dockerben, a tulajdonos értesítést kap arról, mi a teendő. Az automatikus telepítést a tulajdonos itt kapcsolhatja ki: Beállítások > Szerver.",
      },
      botsCall: {
        title: "A Botok fel is hívhatnak",
        body: "Egy Bot felhívhat a Novogentben, ha te kérted, vagy ha valami fontos történt. Te döntöd el, melyik Bot hívhat, és mikor.",
      },
      setupInChat: {
        title: "Beállítás egy Bottal beszélgetve",
        body: "A fő Bot a csevegésben végigvezeti a tulajdonost a beállításon, és ha igent kap, a nagy részét maga végzi el.",
      },
      designedCards: {
        title: "Szebb kártyák a Botjaidtól",
        body: "Amit egy Bot a válaszába rajzol, mostantól szellős margójú kártyán jelenik meg, saját betűtípusokkal és ikonokkal. A Botok tizenöt előre elkészített tervből indulnak ki, és megtudják, ha a szöveg nehezen olvasható volt, vagy kilógott a kártyáról.",
      },
      cardsEverywhere: {
        title: "A rajzolt kártyák nem várnak külső oldalakra",
        body: "A Botok rajzolta kártyák már nem várnak más oldalról érkező betűtípusokra vagy stílusokra, és akkor is megjelennek, ha https nélküli címen nyitod meg a Novogentet.",
      },
      repliesStay: {
        title: "A válaszok a helyükön maradnak",
        body: "Egy válasz vagy egy belőle teljes képernyőn megnyitott oldal már nem záródik be és nem tűnik el egy pillanatra, ha a Bot következő válasza rögtön utána elkezdődik.",
      },
      onAMac: {
        title: "Macen is kipróbálva",
        body: "A Novogent már Apple chipes Macen is futott: az asztali alkalmazás, a háttérben futó szerver, a frissítései és a Cloudflare Tunnel is.",
      },
      pullToRefresh: {
        title: "Telefonon lehúzással is újratölthetsz",
        body: "A telefon főképernyőjéhez adott alkalmazásban húzd le az oldalt a tetejétől, és újratöltődik a legújabb verzióval.",
      },
      pagesAfterUpdate: {
        title: "Az oldalak frissítés után is megnyílnak",
        body: "Ha egy oldal frissítés előttről maradt nyitva, magától betölti az új verziót, és nem akad el egy hibánál.",
      },
      memoryCap: {
        title: "A memória több modellel működik",
        body: "A memória most minden modelltől úgy kér választ, ahogy az adott modell várja, így például a DeepSeek is ki tudja szűrni a beszélgetések tanulságait.",
      },
      notePlaces: {
        title: "Az értesítések a saját helyükre visznek",
        body: "Egy Bot válaszáról szóló értesítés pont annál a válasznál nyitja meg a csevegést, a telefon főképernyőjéhez adott alkalmazásban is. Ha egy Bot azt kéri, hogy vedd át a számítógép irányítását, az a kérés nyílik meg.",
      },
      memoryFormat: {
        title: "A memória több modellel tanul",
        body: "Ha egy memóriamodell nem fogadja el a kért válaszformátumot, most anélkül válaszol, így a memória megőrzi a beszélgetések tanulságait.",
      },
      liveChat: {
        title: "Válaszok, amelyeket követni tudsz",
        body: "A válasz úgy jelenik meg, ahogy a Bot írja, telefonon is. A szerkesztett üzenet azonnal látszik, és a Bot lépéseinek szövege kimásolható.",
      },
      pauseAll: {
        title: "Minden Bot szüneteltetése",
        body: "Egyetlen kapcsoló megállít minden Botot: a rutinok és az új munkák várnak, amíg valaki újra el nem indítja őket, ami pedig már fut, befejeződik.",
      },
      forYou: {
        title: "A „Neked” oldal listában",
        body: "Ami rád vár, egyetlen listában van, a legújabb elöl. Minden elem a lista mellett nyílik meg, ott válaszolhatsz rá, és vissza is vonhatod.",
      },
      views: {
        title: "Nézetek a Botok adataihoz",
        body: "A Botok egy mentett nézetet újra felhasználva mutathatják meg az eredményeket a válaszaikban. A munkaterület nézeteit a „Nézetek” oldalon láthatod és távolíthatod el.",
      },
      calls: {
        title: "Hívás közben élőben hallanak a Botok",
        body: "A Bot már beszéd közben hallja, amit mondasz, a te nyelveden válaszol, és nem várja meg a teljes hangot: beszélni kezd, amint az eleje elkészült.",
      },
      planBudget: {
        title: "Mennyi maradt a csomagból",
        body: "Ha egy Bot egy előfizetés csomagját használja, a „Költségkeret” oldalon látod, mennyi maradt a csomagból.",
      },
      restoreBackup: {
        title: "Visszaállítás mentésből az alkalmazásban",
        body: "A munkaterület a „Biztonsági mentések” oldalon visszaállítható egy mentésből, akár te csinálod, akár egy Bot.",
      },
      usageHistory: {
        title: "Használati előzmények",
        body: "Mennyibe kerültek a Botok, és mennyi tokent használtak szolgáltatásonként, modellenként és Botonként, 7, 30 vagy 90 nap alatt.",
      },
      pageLinks: {
        title: "Linkek a megfelelő oldalra",
        body: "Ha egy Bot egy beállításhoz irányít, a linkje az alkalmazásban nyitja meg az oldalt. Ha a link magában áll, kártyaként látszik.",
      },
      reviews: {
        title: "Nézd át egyenként egy Bot javaslatait",
        body: "Hagyd jóvá, módosítsd egy megjegyzéssel vagy hagyd ki a lehetőségeket, amelyeket egy Bot átnézésre küld, majd küldd el mindet egyszerre.",
      },
      tasksLine: {
        title: "Egy Bot nyitott feladatai a csevegése felett",
        body: "Az üzenetmező feletti sor mutatja, mi van még hátra a Botnak, és minden feladat onnan megnyitható.",
      },
      learning: {
        title: "Válaszd ki, hogyan tanuljon egy Bot",
        body: "Egy Bot memóriaoldalán be- vagy kikapcsolhatod az önálló tanulást, vagy kérheted, hogy előbb kérdezzen meg, mielőtt megjegyez valamit.",
      },
      filePanel: {
        title: "A fájlok a csevegés mellett nyílnak meg",
        body: "Amikor egy Bot átad egy fájlt, az az oldalsó panelen nyílik meg, így olvasás közben sem hagyod el a beszélgetést.",
      },
    },
  },
  about: {
    title: "Névjegy",
    versionRow: "Verzió",
    hermes: "Hermes",
    connection: "Kapcsolat",
    connected: "Csatlakoztatva",
    notConnected: "Nincs csatlakoztatva",
    chats: "Hol vannak a csevegéseid",
    chatsLine: "Ennek a szervernek a Hermesében.",
    license: "Licenc",
    licenseLine:
      "PolyForm Noncommercial 1.0.0. Az üzleti használathoz kereskedelmi licenc kell a Novogenttől.",
    diagnostics: "Diagnosztikai fájl letöltése",
    diagnosticsPreparing: "Előkészítés…",
    diagnosticsFooter:
      "Verziók és beállítások a támogatáshoz. A kulcsoknál csak az látszik, hogy meg vannak-e adva, üzenet, memória vagy fájl pedig nincs benne. A fájl nem megy el sehova.",
    diagnosticsFailed: "Nem sikerült előkészíteni a diagnosztikai fájlt. Próbáld újra.",
  },
};
