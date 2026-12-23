import type { Translated } from "../../translation";

export const settings: Translated = {
  title: "Indstillinger",
  loadError: "Der er ingen forbindelse til serveren lige nu. Tjek, at den kører, og prøv igen.",
  hermesOffline:
    "Der er ingen forbindelse til Hermes lige nu. Tjek, at Hermes kører, og prøv igen.",
  repair: {
    intro:
      "Reparationen finder Hermes igen, opdaterer gatewayens baggrundstjeneste og tjekker forbindelsen. Arbejdsområdets data bliver, som de er.",
    start: "Reparer forbindelsen",
    running: "Reparerer…",
    reason: "Svar fra Hermes",
    done: "Repareret. Novogent har forbindelse til Hermes igen.",
    restarting: "Repareret. Novogent genstarter for at tage forbindelsen i brug…",
    notDone:
      "Novogent har stadig ikke forbindelse til Hermes. Årsagen står i de sidste trin ovenfor.",
    failed: "Reparationen stoppede, før den var færdig. Prøv igen.",
    notInstalled: "Serveren kører ikke fra en installation, som Novogent kan reparere.",
  },
  readOnly: "Kun den, der har installeret Novogent, kan ændre det.",
  mainBot: {
    fallback: "Din hovedbot",
  },
  sections: {
    label: "Afsnit i indstillinger",
    setup: "Opsætning",
    account: "Konto",
    company: "Arbejdsområde",
    models: "Modeller",
    notifications: "Notifikationer",
    security: "Sikkerhed",
    remoteAccess: "Fjernadgang",
    backups: "Backup",
    memory: "Hukommelse",
    server: "Server",
    about: "Om",
  },
  frame: {
    person: "{{name}}, {{title}}",
    line: "{{company}} · {{person}}",
  },
  index: {
    titleEmail: "{{title}} · {{email}}",
    companyAndBots: "Arbejdsområde og Bots",
    access: "Adgang og sikkerhed",
    services_one: "{{count}} tjeneste",
    services_other: "{{count}} tjenester",
    quiet: "Stille {{start}}–{{end}}",
    devices_one: "{{count}} enhed",
    devices_other: "{{count}} enheder",
    version: "Version {{version}}",
    serverHealthy: "Kører fint",
    serverDegraded: "Skal tjekkes",
    serverUnreachable: "Ingen forbindelse til Hermes",
  },
  account: {
    title: "Konto",
    intro: "Alle i arbejdsområdet kan se dit navn og billede.",
  },
  company: {
    title: "Arbejdsområde",
    intro: "Alle i arbejdsområdet ser samme navn, farve og logo.",
    name: "Navn",
    nameHint: "Vises ved siden af arbejdsområdets ikon, i menuer og på siden Arbejdsområde.",
    nameFailed: "Navnet blev ikke gemt. Prøv igen.",
    saveName: "Gem navn",
    timeZone: "Tidszone",
    timeZoneNote:
      "Nye rutiner og ugestatus følger denne tidszone. De rutiner, du allerede har, beholder deres.",
    timeZoneFailed: "Tidszonen blev ikke gemt. Prøv igen.",
    contents: "I arbejdsområdet",
    teams: "Teams",
    budget: "Budget",
    monthlyLimit: "Månedsgrænse",
    noLimit: "Ingen",
    spent: "Brugt denne måned",
    spentShare: "{{spent}} · {{share}} %",
  },
  rows: {
    models: "Modeller",
    modelsNone: "Ingen endnu",
    bots: "Bots",
    people: "Personer",
    transfer: "Flyt og overdrag",
    server: "Server",
    remoteAccess: "Fjernadgang",
    backups: "Backup",
    backupsOn: "Til",
    backupsOff: "Fra",
    security: "Login og sikkerhed",
    changes: "Ændringslog",
    about: "Om",
  },
  chat: {
    title: "Chat",
    steps: "Vis trin, mens en Bot arbejder",
    stepsNote: "Når det er slået fra, vises kun det seneste trin. Tryk på det for at se dem alle.",
    lookout: "Sidebemærkninger, mens en Bot arbejder",
    lookoutNote:
      "Når en Bot har arbejdet længe for dig, kigger den kort chatten igennem og nævner måske én ting, du ville være ked af at overse. Det sker med Bottens egen model.",
  },
  appearance: {
    title: "Udseende",
    theme: "Tema",
    system: "System",
    light: "Lyst",
    dark: "Mørkt",
    sample: "A",
    textSize: "Tekststørrelse",
    small: "Lille tekst",
    default: "Standardstørrelse",
    large: "Stor tekst",
    larger: "Større tekst",
    largest: "Største tekst",
    note: "Gemmes på din konto, så det ser ens ud på alle enheder, du logger ind på.",
    companyColour: "Arbejdsområdets farve",
    companyColourNote:
      "Ikonet øverst i menuen har denne farve hos alle. Vælg en farve, der gør det nemt at kende dine arbejdsområder fra hinanden.",
    companyColourFailed: "Farven blev ikke ændret. Prøv igen.",
    companyLogo: "Arbejdsområdets logo",
    companyLogoNote:
      "Alle ser logoet til venstre på brede skærme, på browserfanen og i desktopappens liste over arbejdsområder.",
    companyLogoFailed: "Logoet blev ikke ændret. Prøv igen.",
  },
  picture: {
    choose: "Vælg billede",
    change: "Skift",
    remove: "Fjern",
    unreadable:
      "Novogent kan ikke læse filen som et billede. Vælg en PNG-, JPEG-, WebP- eller SVG-fil.",
  },
  profile: {
    title: "Profil",
    picture: "Dit billede",
    pictureNote: "Alle i arbejdsområdet ser det ved siden af dit navn.",
    pictureFailed: "Billedet blev ikke ændret. Prøv igen.",
    name: "Navn",
    nameHint: "Det navn, andre i arbejdsområdet ser.",
    nameEmpty: "Skriv et navn.",
    nameFailed: "Navnet blev ikke ændret. Prøv igen.",
    save: "Gem",
    email: "Mailadresse",
  },
  language: {
    title: "Sprog",
    beta: "{{name}} (beta)",
  },
  timeZone: {
    title: "Tidszone",
    note: "Alle klokkeslæt vises og indstilles i denne tidszone.",
    device: "Automatisk ({{zone}})",
    server: "Serverens tidszone",
    company: "Arbejdsområdets tidszone",
  },
  signOut: "Log ud",
  signingOut: "Logger ud…",
  signOutFailed: "Du blev ikke logget ud. Tjek din internetforbindelse, og prøv igen.",
  backups: {
    title: "Backup",
    intro:
      "Novogent følger din tidsplan og tager backup af arbejdsområdets data, konti, arbejdsmappe og hukommelse. Bots, samtaler og rutiner på alle forbundne computere kommer også med.",
    unavailable:
      "Serveren kører uden en installationsmappe, så den tager ikke backup. Tag selv backup af datamappen dér, hvor den kører.",
    unavailableRestore:
      "Vil du tilbage til en tidligere tilstand, så stop containeren, gendan dens datavolumen fra den backup, som platformen bag den (Docker, Coolify) opbevarer, og start den igen.",
    off: {
      title: "Tag backup af arbejdsområdet efter en tidsplan",
      body: "Hver backup krypteres med en gendannelsesnøgle, som kun du har. Uden nøglen kan ingen åbne en backup, heller ikke Novogent.",
      start: "Slå backup til",
    },
    key: {
      title: "Din gendannelsesnøgle",
      body: "Gem den i en adgangskodeadministrator, eller print den, og læg den et sikkert sted. Den åbner alle backupper, der tages fra nu af. Novogent gemmer den ikke og kan ikke vise den igen.",
      replacing:
        "Tidligere backupper kan stadig kun åbnes med den gamle nøgle. Behold den, til de er væk.",
      copy: "Kopiér",
      copied: "Kopieret",
      save: "Gem som fil",
      fileName: "novogent-gendannelsesnoegle.txt",
      fileText:
        "# Gendannelsesnøgle til Novogent\n# Den åbner de backupper, der er lavet med den: novogent restore --key-file <denne fil>, eller age -d -i <denne fil>.\n{{key}}\n",
      saved: "Jeg har gemt gendannelsesnøglen",
      turnOn: "Slå backup til",
      useNew: "Brug den nye nøgle",
      failed: "Nøglen kunne ikke oprettes. Prøv igen.",
    },
    status: {
      title: "Status",
      last: "Seneste backup",
      never: "Ingen endnu",
      next: "Næste backup",
      soon: "Om få minutter",
      running: "Tager backup",
      now: "Tag backup nu",
      failed: "Den seneste backup mislykkedes",
    },
    steps: {
      hermes: "Tager backup af Bots",
      database: "Tager backup af Novogents data",
      memory: "Tager backup af hukommelsen",
      archive: "Krypterer backuppen",
      folder: "Kopierer den til mappen",
      s3: "Uploader den til lageret",
    },
    problems: {
      off: "Der er ingen gendannelsesnøgle til backup endnu.",
      notInstalled: "Serveren tager ikke backup.",
      busy: "En anden backup eller gendannelse er i gang. Prøv igen, når den er færdig.",
      hermes: "Hermes kunne ikke tage backup af sig selv. Tjek, at Hermes kører, og prøv igen.",
      database: "Novogents data kunne ikke læses.",
      archive: "Backuppen kunne ikke skrives. Tjek, om der er plads på serverens disk.",
    },
    missingMachines:
      "Den seneste backup mangler data fra en eller flere parrede computere. Forbind dem igen, og tag en ny backup, før du gendanner arbejdsområdet.",
    missingMemory:
      "Hukommelsens database er ikke med i den seneste backup, fordi dens tjeneste ikke kørte. Se status under Indstillinger > Hukommelse.",
    missingHermesFiles: "Hermes udelod nogle få filer fra den seneste backup. Resten er med.",
    folderFailed: "Den seneste backup kunne ikke kopieres til mappen.",
    s3Failed: "Den seneste backup kunne ikke uploades til lageret.",
    kept: {
      title: "På serveren",
      footer_one: "Ligger i {{location}} på serveren. Hvert sted gemmer kun den nyeste.",
      footer_other: "Ligger i {{location}} på serveren. Hvert sted gemmer de {{count}} nyeste.",
      incomplete: "Ufuldstændig backup",
      memory: "med hukommelse",
      beforeRestore: "taget før en gendannelse",
      download: "Download backuppen fra {{date}}",
      none: "Den første backup dukker op her, når den er færdig.",
    },
    schedule: {
      title: "Hvornår",
      shortcuts: "Genveje",
      nightly: "Hver nat kl. 04.00",
      sixHours: "Hver 6. time",
      hourly: "Hver time",
      weekly: "Hver søndag kl. 04.00",
      label: "Cron-udtryk",
      hint: "Minut, time, dag i måneden, måned og ugedag efter serverens ur ({{zone}}).",
      next: "Næste: {{runs}}.",
      invalid:
        "Den tidsplan kan ikke køre. Skriv fem felter, for eksempel 0 4 * * * for hver nat kl. 04.00.",
      save: "Gem",
      footer:
        "Hvis serveren var slukket, da der skulle tages backup, sker det, så snart den er tilbage. Med “Tag backup nu” kan du tage en når som helst.",
    },
    keep: {
      title: "Behold",
      label: "Antal backupper hvert sted",
      roomLabel: "Maksimal plads hvert sted (GB)",
      roomHint:
        "Lad feltet stå tomt for ingen grænse. De ældste slettes først, og den nyeste bliver, også selv om den fylder mere.",
      roomInvalid: "Skriv et helt antal GB, eller lad feltet stå tomt.",
      hint: "Den ældste slettes, når der kommer en ny.",
      invalid: "Skriv et helt tal fra 1 til {{max}}.",
      save: "Gem",
    },
    folder: {
      title: "Kopiér til en mappe",
      footer:
        "En mappe på serverens computer, for eksempel på en anden disk eller i en app, der synkroniserer filer. Alle backupper kopieres også dertil.",
      label: "Mappe",
      hint: "Den fulde sti til en mappe, der findes, for eksempel /mnt/backup/novogent",
      none: "Ingen",
      save: "Gem",
      remove: "Stop kopiering",
      unwritable:
        "Novogent kan ikke skrive til mappen. Tjek, at den findes, og at serveren må skrive til den.",
    },
    s3: {
      title: "Kopiér til S3-lager",
      footer:
        "Amazon S3, Cloudflare R2, Backblaze B2 eller et andet lager med S3-API. Alle backupper uploades også dertil i krypteret form.",
      endpoint: "Endpoint",
      endpointHint:
        "For eksempel https://<account>.r2.cloudflarestorage.com eller https://s3.eu-central-1.amazonaws.com",
      region: "Region",
      regionHint: "auto for Cloudflare R2",
      bucket: "Bucket",
      prefix: "Mappe i bucketen",
      prefixHint: "Valgfrit. Slutter med /, for eksempel novogent/",
      accessKeyId: "Access key ID",
      secretAccessKey: "Secret access key",
      secretKept: "Lad feltet stå tomt for at beholde den gemte",
      save: "Tjek og gem",
      remove: "Stop upload",
      refused: "Lageret afviste nøglerne ({{code}}). Tjek bucketen og nøglens tilladelser.",
      unreachable: "Der er ingen forbindelse til lageret. Tjek endpointet.",
      needsSecret: "Skriv din Secret access key.",
    },
    recovery: {
      title: "Gendannelsesnøgle",
      newKey: "Opret ny gendannelsesnøgle",
      newKeyHint: "Hvis andre kan have set den nuværende",
    },
    turnOff: "Slå backup fra",
    restore: {
      title: "Gendannelse",
      footer:
        "Novogent tager først en backup af serveren, så du kan fortryde gendannelsen. Når du gendanner, erstattes arbejdsområdets data, og alle bliver logget ud. Har nogen mistet adgangen til en Bot siden backuppen, får vedkommende den ikke tilbage. På en ny computer er det i første omgang kun ejerne, der beholder deres Bots. Fortryd under “Seneste ændringer i teamoversigten” på siden Teamoversigt, så får alle deres tilbage på én gang.",
      pairing:
        "Åbn Novogents desktopapp på hver parret computer. Brug computerens eget arkiv fra den gendannede backup og en ny parringskode fra arbejdsområdet.",
      start: "Gendan backup",
      startHint: "Fra serveren, mappen, lageret eller en fil på denne enhed",
      noService: {
        title: "Serveren kan ikke genstarte sig selv",
        body: "Novogent stopper for at lægge en backup på plads, og her er der ingen tjeneste, der starter det igen. Kør novogent restore med backupfilen på serverens computer.",
      },
      last: "Seneste gendannelse",
      stages: {
        fetching: "Downloader backuppen fra lageret",
        opening: "Åbner backuppen",
        undoPoint: "Tager backup af de nuværende data, så du kan fortryde",
        stopping: "Stopper Novogent og alle Bots",
        hermes: "Gendanner dine Bots",
        database: "Gendanner Novogents data",
        workspace: "Gendanner arbejdsmappen",
        memory: "Gendanner hukommelsen",
        starting: "Starter Novogent igen",
      },
      restarting:
        "Novogent er stoppet, mens backuppen lægges på plads. Siden fortsætter af sig selv, når Novogent er tilbage.",
      done: "Serveren er gendannet fra backuppen fra {{date}}.",
      undo: "Vil du fortryde, så gendan den backup, der blev taget lige før ({{backup}}), med samme gendannelsesnøgle.",
      changedUndo:
        "En del af backuppen er lagt på plads. Vil du tilbage, så gendan den backup, der blev taget lige før ({{backup}}), med samme gendannelsesnøgle.",
      hermesNote: "Hermes udelod nogle filer.",
      hermesSays: "Svar fra Hermes",
      workspaceAside: "Den arbejdsmappe, der lå her før, findes nu som {{folder}} på serveren.",
      memoryFailed:
        "Hukommelsen kunne ikke gendannes. Se under Indstillinger > Hukommelse, hvad der mangler.",
      signIn:
        "Novogent er tilbage med kontiene fra backuppen. Log ind med en af dem, som den var dengang, og se, hvordan gendannelsen gik.",
      signInAction: "Log ind",
      notBack:
        "Novogent er ikke kommet tilbage endnu. Genindlæs siden om nogle minutter. Hvis det ikke hjælper, så start Novogent på serverens computer.",
      problems: {
        notInstalled: "Serveren har ingen installation, der kan gendannes.",
        noService:
          "Der er ingen tjeneste, der starter serveren igen efter en gendannelse. Kør novogent restore på serverens computer.",
        busy: "En backup eller en anden gendannelse er i gang. Prøv igen, når den er færdig.",
        updating: "Hermes er ved at blive opdateret. Gendan, når opdateringen er færdig.",
        noFile: "Backuppen ligger ikke længere samme sted. Vælg den igen.",
        fetch:
          "Backuppen kunne ikke downloades fra lageret. Tjek “Kopiér til S3-lager”, og prøv igen.",
        wrongKey: "Gendannelsesnøglen passer ikke til backuppen.",
        notABackup:
          "Novogent kunne ikke bekræfte, at backuppen er i orden. Vælg en anden komplet backup.",
        undoPoint: "Der kunne ikke tages backup af de nuværende data først, så intet er gendannet.",
        hermesRefused: "Hermes afviste backuppen og gendannede intet. Novogent er uændret.",
        failed: "Gendannelsen stoppede, før den var færdig.",
        lost: "Gendannelsen sluttede uden at melde, hvordan den gik.",
      },
      sheet: {
        title: "Gendan backup",
        description: "Den backup, du vælger, erstatter arbejdsområdets data på serveren.",
        backup: "Backup",
        choose: "Vælg backup",
        loadFailed: "Backupperne kan ikke hentes lige nu.",
        none: "Der er ingen backup her endnu. Upload en fra denne enhed.",
        incomplete:
          "Arbejdsområdet kan kun gendannes fra en komplet backup. Vælg en anden, eller upload en fil.",
        unverified: "Ikke bekræftet",
        checkOnOpen:
          "Filen er ikke bekræftet endnu. Novogent tjekker den med din gendannelsesnøgle, før data bliver erstattet.",
        places: {
          here: "På serveren",
          folder: "I mappen",
          s3: "På lageret",
        },
        unread: {
          folder: "Mappen med kopier kunne ikke læses, så backupperne i den er ikke på listen.",
          s3: "Der er ingen forbindelse til lageret, så backupperne på det er ikke på listen.",
        },
        upload: "Upload backupfil",
        uploading: "Uploader {{name}}: {{percent}}",
        uploaded: "Fra denne enhed: {{name}}",
        uploadFailed: "Uploaden stoppede. Prøv igen.",
        uploadNoRoom:
          "Der er ikke plads til backuppen på serverens disk. Frigør noget plads, og prøv igen.",
        cancelUpload: "Annuller upload",
        key: "Gendannelsesnøgle",
        keyHint:
          "Den nøgle, du gemte, da du slog backup til. Den begynder med AGE-SECRET-KEY-PQ-1.",
        warning:
          "Novogent tager backup af de nuværende data, erstatter dem og logger alle ud. Log ind med en konto fra backuppen, når Novogent er genstartet.",
        run: "Gendan",
      },
    },
    moving: {
      title: "Flyt til en anden computer",
      steps:
        "Tag en komplet backup, og sluk den gamle server, så dine Bots kun kører ét sted. Installer Novogent på den nye computer. Åbn Backup under Indstillinger, og upload filen, eller vælg mappen eller lageret, den ligger i. Gendan den med din gendannelsesnøgle.",
    },
  },
  remoteAccess: {
    title: "Fjernadgang",
    intro:
      "Sådan får telefoner og andre computere forbindelse til Novogent, både hjemme, på kontoret og alle andre steder.",
    now: "Nu",
    alsoAt: "Svarer også på {{addresses}}.",
    choose: "Skift til",
    kinds: {
      local: "Kun denne computer",
      lan: "Lokalt netværk",
      cloudflare: "Cloudflare Tunnel",
      cloudflareToken: "Cloudflare Tunnel med token",
      tailscale: "Tailscale",
      proxy: "Eget domæne og reverse proxy",
    },
    hints: {
      local: "Kan kun åbnes på denne computer på {{address}}.",
      lan: "Enheder på samme netværk åbner {{address}}. Adgangsnøgler og notifikationer kræver HTTPS, så log ind med din adgangskode dér.",
      lanNone: "Computeren har ingen adresse på det lokale netværk.",
      cloudflare:
        "Anbefales, hvis du vil have adgang overalt: en fast https-adresse på dit eget domæne uden åbne porte. Kræver en Cloudflare-konto, som domænet hører til.",
      cloudflareToken:
        "Til en tunnel, du selv opretter i Cloudflares dashboard. Indsæt dens token her.",
      tailscaleReady:
        "Dine enheder på tailnettet åbner https://{{name}}, når Tailscale er slået til.",
      tailscaleStopped: "Tailscale er installeret på computeren, men har ikke forbindelse.",
      tailscaleMissing: "Tailscale er ikke installeret på computeren.",
      proxy: "Caddy, nginx eller en anden reverse proxy, som du kører foran computeren.",
    },
    hostname: "Adresse på dit domæne",
    hostnameHint:
      "For eksempel novogent.example.com, uden https://. Domænet skal ligge på din Cloudflare-konto.",
    signedIn: "Computeren er logget ind på Cloudflare.",
    signInFirst:
      "Cloudflare beder dig logge ind først. Der kommer et link her, og så vælger du domænet og godkender.",
    tokenSteps:
      "Åbn Zero Trust, Networks, Tunnels i Cloudflares dashboard, og opret en tunnel (Cloudflared). Tilføj et public hostname med http://127.0.0.1:{{port}} som service, og kopiér tokenen fra installationskommandoen: den lange tekst efter --token.",
    tokenStepsSocket:
      "Åbn Zero Trust, Networks, Tunnels i Cloudflares dashboard, og opret en tunnel (Cloudflared). Tilføj et public hostname med unix:{{socket}} som service, og kopiér tokenen fra installationskommandoen: den lange tekst efter --token.",
    token: "Tunneltoken",
    tokenHint: "Den bliver på computeren, og kun Novogent kan læse den.",
    proxyUrl: "Den adresse, folk åbner",
    proxyUrlHint: "For eksempel https://novogent.example.com.",
    remoteProxy: "Proxyen kører på en anden computer",
    remoteProxyHint: "Så lytter Novogent på netværket og ikke kun på denne computer.",
    proxyAddress: "IP-adressen på proxyens computer",
    proxyAddressHint:
      "For eksempel 192.168.1.10. Novogent begrænser loginforsøg pr. besøgende og får kun fra denne adresse at vide, hvem den besøgende er.",
    leaving:
      "Sidens adresse, {{address}}, holder op med at virke efter ændringen. Åbn {{next}} bagefter. På denne computer virker http://localhost:{{port}} altid.",
    passkeys:
      "En adgangsnøgle virker kun på den adresse, den er oprettet på. Log ind med din adgangskode én gang på den nye adresse, og tilføj en adgangsnøgle dér.",
    apply: "Anvend",
    applying: "Anvender…",
    stop: "Stop",
    stopped: "Stoppet. Intet er ændret.",
    steps: {
      download: "Downloader cloudflared",
      signIn: "Venter på login hos Cloudflare",
      tunnel: "Sætter tunnelen op",
      route: "Lader adressen pege på tunnelen",
      serve: "Slår tailnet-adressen til",
    },
    starting: "Starter",
    signInTitle: "Log ind på Cloudflare",
    signInBody:
      "Åbn login, vælg domænet, og godkend. Siden fortsætter af sig selv, når du har godkendt. Linket virker på alle enheder.",
    signInOpen: "Åbn login hos Cloudflare",
    restarting: "Gemt. Novogent genstarter med den nye adresse…",
    back: "Fjernadgangen er ændret. Novogent svarer på {{address}}.",
    elsewhere: "Gemt. Denne adresse virker ikke længere. Åbn Novogent på den nye adresse.",
    openNew: "Åbn {{address}}",
    later: "Gemt. Det gælder, næste gang Novogent starter.",
    timeout: "Novogent er ikke kommet tilbage endnu. Vent et øjeblik, og genindlæs siden.",
    proxySettings: "Sæt disse indstillinger ind i din proxy. De er også gemt i {{folder}}.",
    done: "Færdig",
    tryAgain: "Prøv igen",
    replaceRecord: "Lad den pege hertil",
    notInstalled:
      "Novogent kører her uden installationsprogrammet, for eksempel i en container, så adressen indstilles dér, hvor det kører.",
    answersAt: "Svarer på {{addresses}}.",
    problems: {
      busy: "En anden ændring er i gang. Prøv igen, når den er færdig.",
      notInstalled:
        "Novogent kører her uden installationsprogrammet, så adressen indstilles dér, hvor det kører.",
      hostname: "Skriv en adresse som novogent.example.com, uden https://.",
      token: "Det ligner ikke en tunneltoken.",
      proxyUrl: "Skriv en fuld adresse, for eksempel https://novogent.example.com.",
      proxyAddress: "Skriv en IP-adresse, for eksempel 192.168.1.10.",
      noLanAddress: "Computeren har ingen adresse på det lokale netværk.",
      download:
        "cloudflared kunne ikke downloades. Tjek computerens internetforbindelse, og prøv igen.",
      signIn:
        "Login hos Cloudflare blev ikke gennemført. Prøv igen, og godkend på den side, der åbner.",
      tunnel: "Cloudflare satte ikke tunnelen op. Prøv igen om lidt.",
      recordExists:
        "{{host}} peger allerede et andet sted hen. Skal adressen pege på denne tunnel i stedet?",
      route:
        "Cloudflare oprettede ikke adressen. Tjek, at domænet ligger på den Cloudflare-konto, du loggede ind med.",
      tailscaleMissing:
        "Tailscale er ikke installeret på computeren. Installer det fra tailscale.com, forbind det, og prøv igen.",
      tailscaleStopped:
        "Tailscale er installeret, men har ikke forbindelse. Forbind det, og prøv igen.",
      addressUsed: "Et andet arbejdsområde bruger adressen. Vælg et andet værtsnavn.",
      tailscaleServe:
        "Tailscale åbnede ikke adressen. Måske skal HTTPS slås til for tailnettet i Tailscales administrationskonsol.",
      failed: "Fjernadgangen kunne ikke ændres. Prøv igen.",
    },
  },
  keepAwake: {
    title: "Hold computeren vågen",
    off: "Fra",
    offHint: "Computeren går i dvale, som den plejer, også mens dine Bots arbejder.",
    working: "Mens Bots arbejder",
    workingHint: "Computeren holder sig vågen, så længe en Bot på den arbejder.",
    always: "Altid",
    alwaysHint: "Computeren holder sig vågen, så længe Novogent kører.",
    holding: "Holdes vågen nu.",
    resting: "Holdes ikke vågen nu.",
    lid: "En bærbar går stadig i dvale, når du lukker den.",
    notHere:
      "Novogent kører i en container her og kan derfor ikke holde computeren vågen. Indstil dvale på den computer, der kører containeren.",
    failed: "Indstillingen kunne ikke ændres. Prøv igen.",
  },
  health: {
    title: "Systemstatus",
    logs: "Logfiler",
    logsLine: "Det, Hermes og serveren har noteret undervejs",
    hermesLogs: "Det, Hermes har noteret på denne computer",
    issues: "Problemer i indstillinger",
    issuesNone: "Hermes finder ingen fejl i indstillingerne for Bots på denne computer.",
    issuesCount_one: "{{count}} problem",
    issuesCount_other: "{{count}} problemer",
    issuesFailed: "Problemerne i indstillingerne kunne ikke hentes.",
    codex:
      "Med OpenAI-modeller er det Codex og ikke Hermes, der svarer for denne Bot. Det understøtter Novogent ikke: Botten kan hverken bruge sin hukommelse eller Novogents værktøjer dér.",
    codexLeave: "Brug Hermes",
    codexLeaveFor: "Brug Hermes til {{name}}",
    codexLeft: "Hermes tager over for {{name}} fra næste svar",
    codexFailed: "Det kunne ikke ændres. Prøv igen.",
    error: "Fejl",
    warning: "Advarsel",
    audit: "Sikkerhedstjek",
    auditRun: "Tjek nu",
    auditRunning: "Tjekker de pakker, Hermes kører på…",
    auditNever: "Ikke tjekket endnu",
    auditClean_one: "Ingen kendte sårbarheder i {{count}} pakke",
    auditClean_other: "Ingen kendte sårbarheder i {{count}} pakker",
    auditFound_one: "{{count}} kendt sårbarhed, {{components}} pakker tjekket",
    auditFound_other: "{{count}} kendte sårbarheder, {{components}} pakker tjekket",
    auditAt: "Tjekket: {{day}}, {{time}}",
    auditFailed: "Tjekket blev ikke færdigt. Svar fra Hermes:",
    auditStartFailed: "Tjekket kunne ikke startes. Prøv igen.",
    auditPrivacy:
      "Hermes tjekker de pakker, som Hermes, dine plugins og standardbottens forbindelser bruger på denne computer. Kun pakkenavne og versioner sendes til OSV.dev, en offentlig database over sårbarheder.",
    fixedIn: "Rettet i {{versions}}",
    noFix: "Ingen rettet version endnu",
    severity: {
      critical: "Kritisk",
      high: "Høj",
      moderate: "Middel",
      low: "Lav",
      unknown: "Ikke vurderet",
    },
  },
  logs: {
    title: "Logfiler",
    intro:
      "De nyeste linjer med den nyeste til sidst. De kan indeholde noget, en Bot har læst eller skrevet, så kun du kan se dem.",
    source: "Logfil",
    bot: "Bot",
    level: "Niveau",
    search: "Søg",
    searchHint: "Viser kun de linjer, der indeholder ordene.",
    refresh: "Opdater",
    sources: {
      errors: "Fejl",
      agent: "Bottens arbejde",
      gateway: "Gateway",
      mcp: "Forbindelser",
      update: "Hermes-opdateringer",
      server: "Novogent-server",
    },
    levels: {
      all: "Alle",
      info: "Info",
      warning: "Advarsler",
      error: "Fejl",
    },
    lines: "Linjer i logfilen",
    empty: "Ingen linjer fundet.",
    noServerLog:
      "Serveren er ikke installeret som baggrundstjeneste her, så logfilen findes dér, hvor Novogent blev startet.",
    failed: "Logfilen kunne ikke læses.",
  },
  server: {
    title: "Server",
    intro: "Sådan kører Hermes på denne computer.",
    status: "Status",
    healthy: "Kører fint",
    degraded: "Skal tjekkes",
    hermes: "Hermes",
    plugin: "Novogents plugin",
    pluginOff: "Ikke slået til",
    pluginStopped:
      "Arbejdsområdets funktioner er skjult, indtil pluginet er slået til. Bed {{name}} i chatten om at slå pluginet novogent til i Hermes.",
    background: "Beskedapps og rutiner",
    running: "Kører",
    stopped: "Stoppet",
    backgroundStopped:
      "Rutiner og beskedapps venter, til det kører igen. Bed {{name}} i chatten om at starte det.",
    storage: "Datalager",
    storageOk: "Alt i orden",
    storageDegraded: "Skal tjekkes",
    unknown: "Ukendt",
    apps: "Beskedapps",
    appsCount: "{{connected}} af {{configured}} forbundet",
    memory: "RAM",
    disk: "Disk",
    free: "{{free}} ledig af {{total}}",
    memoryElevated: "Der er ikke meget RAM tilbage. Dine Bots kan blive langsommere.",
    memoryCritical:
      "Der er næsten ikke mere ledig RAM. Hermes kan stoppe, indtil noget bliver frigjort.",
    diskElevated: "Der er ikke meget plads tilbage på disken.",
    diskCritical:
      "Disken er næsten fuld. Nyt arbejde bliver måske ikke gemt, før der er frigjort plads.",
    data: "Her gemmer Hermes sine data",
    dataLine: "Hermes gemmer computerens chats, hukommelse, rutiner og opgavetavle her.",
    update: "Hermes-opdateringer",
    checking: "Tjekker…",
    upToDate: "Alt er opdateret",
    updateAvailable: "Der er en nyere Hermes",
    behind_one: "{{count}} ændring bagud",
    behind_other: "{{count}} ændringer bagud",
    updateUnknown: "Det var ikke muligt at søge efter opdateringer lige nu.",
  },
  workspaces: {
    title: "Andre arbejdsområder på serveren",
    refresh: "Opdater listen",
    loadFailed: "Arbejdsområderne kunne ikke hentes. Prøv at opdatere listen.",
    empty: "Dette er det eneste arbejdsområde på serveren.",
    name: "Navn på nyt arbejdsområde",
    hint: "Hvert arbejdsområde har sine egne konti, Bots og filer.",
    invalid: "Skriv et navn på 1 til 80 tegn.",
    create: "Opret arbejdsområde",
    making:
      "Det kan tage cirka et minut, og så åbner det af sig selv. Hvis du forlader siden, fortsætter opsætningen, og du kan åbne arbejdsområdet fra Indstillinger.",
    steps: {
      hermes: "Sin egen plads i Hermes",
      plugin: "Forbindelsen mellem Hermes og Novogent",
      start: "Databasen og den første start",
    },
    createFailed: "Det er uvist, om arbejdsområdet blev oprettet. Tjek listen, før du prøver igen.",
    open: "Åbn",
    openNamed: "Åbn {{name}}",
    openFailed: "Arbejdsområdet kunne ikke åbnes. Prøv igen.",
    unavailable: "Ikke tilgængeligt. Opdater listen for at tjekke igen.",
  },
  machines: {
    title: "Computere med Hermes",
    primary: "Denne server",
    unnamed: "Computer {{id}}",
    add: "Par en computer mere",
    empty: "Ingen parrede computere endnu.",
    refresh: "Opdater listen",
    loadFailed: "Arbejdsområdets computere kunne ikke hentes.",
    state: {
      online: "Online",
      pending: "Venter på tjek",
      offline: "Offline",
      paused: "På pause",
      unpaired: "Skal parres",
    },
    pending:
      "Arbejdet venter, til Novogent har tjekket arbejdsområdets regler, budgetter, plugins og filadgang.",
    paused: "Forbind igen for at give computeren adgang til arbejdsområdet.",
    unpaired: "Opret en ny parringskode for at forbinde computeren igen.",
    address: "Computerens adresse",
    version: "Hermes-version",
    identity: "ID for Hermes-installationen",
    seen: "Sidst forbundet",
    never: "Aldrig",
    capabilities: "Oplyste funktioner",
    pluginFailed: "Novogents plugin kunne ikke tjekkes.",
    noModules: "Ingen moduler",
    roster: "Liste over Bots",
    busyInput: "Beskeder, mens en Bot arbejder",
    none: "Ingen oplyst",
    name: "Computerens navn",
    invalid:
      "Skriv 1 til 64 tegn. Du kan bruge bogstaver, tal, mellemrum, punktum, understreg, bindestreg og parenteser.",
    create: "Hent parringskode",
    pairHelp:
      "Åbn hjælpeappens installationsprogram på den anden computer. Skriv arbejdsområdets HTTPS-adresse og denne engangskode.",
    expires: "Koden udløber kl. {{time}} og forsvinder, når du lukker vinduet.",
    expired: "Koden er udløbet. Luk vinduet, og hent en ny.",
    pairFailed: "Koden kunne ikke hentes. Tjek listen over computere, før du prøver igen.",
    rename: "Omdøb",
    save: "Gem navn",
    test: "Test forbindelsen",
    testing: "Tester forbindelsen…",
    testOk: "Computeren svarede.",
    testFailed: "Intet svar. Tjek, at hjælpeappen kører, og prøv igen.",
    disconnect: "Sæt forbindelsen på pause",
    reconnect: "Forbind igen",
    rotate: "Udskift parringsnøglen",
    recoveryId: "Computerens ID til gendannelse fra backup",
    rotateWarning:
      "Når du opretter en kode, holder den nuværende nøgle straks op med at virke. Computeren skal parres igen, før den kan få forbindelse.",
    revoke: "Fjern adgang",
    revokeWarning:
      "Computeren mister sin adgang til arbejdsområdet for altid. Det kan ikke fortrydes. Data på den anden computer bliver liggende.",
    saving: "Gemmer ændringer…",
    failed:
      "Det er uvist, om ændringen blev gemt. Opdater listen over computere, før du prøver igen.",
  },
  maintenanceRisk:
    "Vedligeholdelsen kan også afbryde arbejdet på {{names}}. Forbind de computere, der er offline, igen, og koordiner opdateringen eller reparationen på de computere, der deler Hermes.",
  unknownMachine: "ukendt computer",
  updates: {
    title: "Novogent-opdateringer",
    notSetUp:
      "Automatiske opdateringer er ikke sat op i denne version. Den søger ikke selv efter nye versioner.",
    neverChecked: "Ikke tjekket endnu",
    checked: "Alt er opdateret. Sidst tjekket: {{time}}.",
    checkedWaiting: "Sidst tjekket: {{time}}",
    check: "Søg nu",
    checking: "Søger efter opdateringer…",
    checkFailed: "Der kunne ikke søges efter opdateringer. Prøv igen.",
    loadFailed: "Novogent-opdateringerne kunne ikke hentes.",
    problem: {
      unreachable:
        "Der kom intet svar ved det seneste tjek. Novogent prøver igen inden for cirka en time.",
      refused:
        "Ved det seneste tjek dukkede der noget op, som ikke var signeret af folkene bag Novogent. Det blev ikke brugt, og denne version kører videre.",
      tooNew:
        "Der er en ny version, som denne ikke kan læse. Kør novogent update på serveren, eller installer den nyeste desktopapp.",
      older:
        "Det seneste tjek fandt en version, der er ældre end den, Novogent allerede har set. Den blev ikke brugt.",
    },
    quiet: {
      unreached:
        "Novogent har ikke haft forbindelse til sin opdateringsadresse i to uger og mangler måske sikkerhedsopdateringer. Tjek serverens internetforbindelse.",
      old: "Novogent har ikke set noget nyt i flere måneder. Kender du til en nyere version, er det muligt, at serveren ikke kan få fat i den.",
    },
    waitingTitle: "Novogent {{version}}",
    urgency: {
      urgent: "Hastende sikkerhedsopdatering",
      security: "Sikkerhedsopdatering",
      ordinary: "Ny version",
    },
    when: "Installeres automatisk tidligst {{from}}, når dine Bots er færdige med det, de er i gang med, og senest {{latest}}.",
    postponed:
      "Udsat til {{from}}. Efter det tidspunkt installeres den automatisk, dog senest {{latest}}.",
    hold: {
      ordinary: "Den bliver installeret, når du vælger det.",
      hermes:
        "Den kræver Hermes {{hermes}} eller nyere. Opdater først Hermes længere nede på siden. En Hermes-opdatering kan ikke fortrydes, så Novogent gør det ikke af sig selv.",
      shared:
        "En anden Novogent på denne computer bruger den samme Hermes, så opdateringen installeres ikke automatisk. Find et godt tidspunkt, og installer den her.",
      off: "Automatisk installation er slået fra, så den venter på dig.",
      takenBack:
        "Nogen er gået tilbage til den forrige version, så denne installeres ikke automatisk.",
      failed:
        "Installationen er mislykkedes flere gange, så Novogent prøver ikke igen af sig selv.",
    },
    way: {
      container:
        "Denne Novogent kører fra et Docker-image. Opdater imaget dér, hvor du hoster det, for at få nye versioner.",
      noService:
        "Serveren har ingen baggrundstjeneste og kan derfor ikke genstarte sig selv. Kør novogent update på serveren for at få nye versioner.",
      development: "Dette er en udviklingskopi. Den får nye versioner sammen med sin kode.",
      workspace:
        "Det første arbejdsområde på serveren står for opdateringerne til dem alle. Åbn indstillingerne dér for at se dem.",
    },
    notes: "Nyt i denne version",
    install: "Installer nu",
    postpone: "Udsæt en dag",
    installHint:
      "Novogent er væk et minut eller to under installationen. Dine Bots arbejder videre imens.",
    failedAction: "Det lykkedes ikke. Siden viser nu, hvordan det står til.",
    running: {
      starting: "Installerer Novogent {{version}}. Gør klar…",
      downloading: "Installerer Novogent {{version}}. Downloader…",
      checking: "Installerer Novogent {{version}}. Tjekker den downloadede fil…",
      installing: "Installerer Novogent {{version}}. Novogent er væk et minut eller to…",
    },
    lastDone: "Novogent {{version}} blev installeret {{time}}.",
    lastFailed: "Installationen af Novogent {{version}} mislykkedes {{time}}. {{why}}",
    why: {
      busy: "En backup eller en anden ændring var i gang. Novogent prøver igen.",
      download: "Downloaden blev ikke færdig.",
      refused: "Den downloadede fil var ikke den signerede version, så den blev ikke brugt.",
      hermes: "Den kræver en nyere Hermes.",
      update: "Den forrige version kører stadig.",
      interrupted: "Den blev afbrudt, og den forrige version kører stadig.",
    },
    automatic: "Installer sikkerhedsopdateringer automatisk",
    automaticHint:
      "Du får en besked før og efter hver af dem. Andre opdateringer venter, til du installerer dem.",
    automaticFailed: "Indstillingen kunne ikke ændres. Prøv igen.",
    tell: {
      willTitle: "Novogent {{version}} løser et sikkerhedsproblem",
      willBody:
        "Den installeres automatisk tidligst {{from}}, når dine Bots er færdige med det, de er i gang med, og senest {{latest}}. Du kan udsætte den under Indstillinger > Server.\n\n{{notes}}",
      newTitle: "Novogent {{version}} er ude",
      newBody: "Installer den under Indstillinger > Server, når det passer dig.\n\n{{notes}}",
      needsTitle: "Novogent {{version}} løser et sikkerhedsproblem og har brug for dig",
      needs: {
        hermes:
          "Den kræver Hermes {{hermes}} eller nyere. En Hermes-opdatering kan ikke fortrydes. Opdater først Hermes under Indstillinger > Server, og installer så Novogent samme sted.",
        shared:
          "En anden Novogent på denne computer bruger den samme Hermes, så opdateringen installeres ikke automatisk. Find et godt tidspunkt, og installer den under Indstillinger > Server.",
        off: "Automatisk installation er slået fra. Installer den under Indstillinger > Server.",
        container:
          "Denne Novogent kører fra et Docker-image. Opdater imaget dér, hvor du hoster det.",
        noService: "Kør novogent update på serveren for at installere den.",
      },
      doneTitle: "Novogent {{version}} er installeret",
      doneBody: "Den har afløst version {{from}}. Alt kører igen.",
      failedTitle: "Novogent {{version}} kunne ikke installeres",
      failedBody:
        "Version {{from}} kører stadig, og Novogent prøver ikke igen af sig selv. Du kan se, hvad der skete, under Indstillinger > Server.",
      failedAgain:
        "Version {{from}} kører stadig. Novogent prøver igen af sig selv. Du kan se, hvad der skete, under Indstillinger > Server.",
      quietTitle: "Novogent mangler måske opdateringer",
      quietBody:
        "Det er længe siden, serveren sidst har modtaget nyt om opdateringer. Du kan se årsagen under Indstillinger > Server.",
    },
  },
  hermesUpdate: {
    start: "Opdater",
    startUntested: "Opdater alligevel",
    untested: "Hermes {{version}} er ude, men ikke testet med din version af Novogent endnu",
    untestedAny: "Der er en nyere Hermes, som ikke er testet med din version af Novogent endnu",
    untestedHint:
      "Den testede version kommer med en opdatering af Novogent. Hvis du opdaterer Hermes nu, kan dele af Novogent holde op med at virke, og Novogent kan ikke sætte Hermes tilbage til den gamle version.",
    ahead: "Hermes {{version}} er nyere end den, din version af Novogent er testet med",
    aheadFine:
      "Alt, hvad Novogent bruger i Hermes, er der stadig. Hvis Hermes opfører sig anderledes, kan det ikke ses her.",
    aheadUnknown: "Novogent kunne ikke tjekke, om alt, hvad det bruger i Hermes, stadig er der.",
    aheadAffected:
      "Disse dele virker måske ikke, før Novogent bliver opdateret: {{parts}}. De bruger noget, som Hermes ikke længere tilbyder.",
    part: {
      connection: "forbindelsen til Hermes",
      plugin: "Novogents plugin i Hermes",
      chat: "chat",
      bots: "Bots",
      groups: "grupper",
      models: "modeller og konti",
      connections: "forbindelser",
      passwords: "adgangskoder og nøgler",
      abilities: "evner",
      tasks: "opgaver",
      routines: "rutiner",
      memory: "hukommelse",
      files: "filer",
      messaging: "beskedapps",
      computer: "Botternes computer",
      voice: "tale",
      apps: "apps",
      settings: "serverindstillinger",
    },
    starting: "Starter opdateringen…",
    waiting: "Venter på, at {{names}} afslutter arbejdet. Hermes ændrer intet før da.",
    waitingAnyone:
      "Venter på, at det igangværende arbejde bliver færdigt. Hermes ændrer intet før da.",
    waitLeft_one:
      "Hvis arbejdet varer mere end {{count}} minut endnu, stopper opdateringen uden at ændre noget.",
    waitLeft_other:
      "Hvis arbejdet varer mere end {{count}} minutter endnu, stopper opdateringen uden at ændre noget.",
    stopWork: "Stop arbejdet, og opdater nu",
    cancel: "Annuller opdateringen",
    cancelling: "Annullerer opdateringen…",
    updating: "Opdaterer Hermes…",
    fitting: "Hermes er opdateret. Novogent gør sig klar til at bruge den nye version…",
    steps: "Hermes’ trin",
    passed: "Den mulighed findes ikke længere.",
    restarting: "Den nye Hermes er på plads. Novogent genstarter for at tage den i brug…",
    restartingVersion:
      "Hermes {{version}} er på plads. Novogent genstarter for at tage den i brug…",
    done: "Den nye Hermes er klar, og du kan få fat i dine Bots igen.",
    doneVersion: "Hermes {{version}} er klar, og du kan få fat i dine Bots igen.",
    note: "Hermes har overladt én ting til dig:",
    notReached:
      "Hermes er opdateret, men Novogent har ikke forbindelse til den nye version endnu. Reparer forbindelsen, så virker det igen.",
    failed: "Opdateringen blev ikke færdig. Reparer forbindelsen, hvis en Bot ikke svarer.",
    refused: "Hermes startede ikke opdateringen.",
    lost: "Novogent kan ikke længere følge opdateringen. Tjek igen om lidt, og reparer forbindelsen, hvis en Bot ikke svarer.",
    cancelled: "Opdateringen er annulleret. Intet er ændret.",
    notInstalled:
      "Serveren kører ikke fra en installation, som Novogent kan opdatere. Hermes opdateres dér, hvor installationen ligger.",
    elsewhere:
      "Denne Hermes opdateres sammen med det, der kører den, for eksempel dens containerimage, og ikke herfra.",
    hermesSays: "Svar fra Hermes",
  },
  whatsNew: {
    title: "Nyheder",
    heading: "Nyt i Novogent {{version}}",
    intro: "Novogent er opdateret. Her er nyhederne.",
    row: "Nyheder",
    rowHint: "Det nye i denne version af Novogent",
    done: "Forstået",
    open: "Åbn",
    notes: {
      makingBot: {
        title: "Se en ny Bot blive klar",
        body: "Mens Hermes sætter en ny Bot op, viser dens side hvert trin, efterhånden som det bliver færdigt. Du kan roligt gå fra siden, Botten bliver lavet alligevel.",
      },
      languageLook: {
        title: "Dit sprog og udseende fra starten",
        body: "Nye personer vælger først sprog og udseende på deres enhed. Enhedens eget sprog er valgt på forhånd, ellers engelsk.",
      },
      securityUpdates: {
        title: "Sikkerhedsopdateringer installeres automatisk",
        body: "Novogent installerer nu selv sine sikkerhedsopdateringer og giver ejeren besked. Hvor det ikke kan lade sig gøre, for eksempel i Docker, får ejeren vist, hvad der skal gøres. Ejeren kan slå automatisk installation fra under Indstillinger > Server.",
      },
      botsCall: {
        title: "Bots kan ringe til dig",
        body: "En Bot kan ringe til dig i Novogent, når du har bedt om det, eller når der er noget vigtigt. Du vælger, hvilke Bots der må ringe, og hvornår.",
      },
      setupInChat: {
        title: "Klar opsætningen i en chat med en Bot",
        body: "Hovedbotten fører ejeren gennem opsætningen i chatten og klarer selv det meste, når ejeren har sagt ja.",
      },
      designedCards: {
        title: "Flottere kort fra dine Bots",
        body: "Det, en Bot tegner i et svar, vises nu på et kort med luft i kanten og sine egne skrifttyper og ikoner. Bots tager udgangspunkt i femten færdige design og får besked, hvis teksten var svær at læse eller gik ud over kortet.",
      },
      cardsEverywhere: {
        title: "Tegnede kort venter ikke på andre websteder",
        body: "Et kort, en Bot tegner, venter ikke længere på skrifttyper eller stilarter fra andre websteder. Det vises også, når du åbner Novogent på en adresse uden https.",
      },
      repliesStay: {
        title: "Svar bliver, hvor de er",
        body: "Et svar, eller en side du har åbnet fra det i fuld skærm, lukker eller forsvinder ikke længere et øjeblik, når Bottens næste svar begynder lige efter.",
      },
      onAMac: {
        title: "Testet på en Mac",
        body: "Novogent er nu afprøvet på en Mac med Apple-chip: desktopappen, serveren i baggrunden, opdateringerne og Cloudflare Tunnel.",
      },
      pullToRefresh: {
        title: "Træk ned for at opdatere på telefonen",
        body: "Har du føjet appen til telefonens hjemmeskærm, kan du trække ned fra toppen af en side for at genindlæse den i nyeste version.",
      },
      pagesAfterUpdate: {
        title: "Sider åbner efter en opdatering",
        body: "En side, der stod åben før en opdatering, henter selv den nye version i stedet for at ende i en fejl.",
      },
      memoryCap: {
        title: "Hukommelsen virker med flere modeller",
        body: "Hukommelsen spørger nu hver model på den måde, modellen forventer, så modeller som DeepSeek også kan uddrage det vigtige af samtalerne.",
      },
      notePlaces: {
        title: "Notifikationer åbner det rigtige sted",
        body: "Et svar fra en Bot åbner chatten ved netop det svar, også i appen på telefonens hjemmeskærm. Og når en Bot beder dig overtage en computer, åbner notifikationen den anmodning.",
      },
      memoryFormat: {
        title: "Hukommelsen lærer med flere modeller",
        body: "En hukommelsesmodel, der afviser det svarformat, hukommelsen beder om, svarer nu uden det, så det lærte fra samtalerne bliver husket.",
      },
      liveChat: {
        title: "Svar, du kan følge med i",
        body: "Et svar vises, mens Botten skriver det, også på telefonen. En redigeret besked vises med det samme, og teksten i Bottens trin kan kopieres.",
      },
      pauseAll: {
        title: "Sæt alle på pause",
        body: "Én kontakt holder alle Bots tilbage: Rutiner og nye svar venter, til nogen genoptager dem, og arbejde, der allerede er i gang, bliver gjort færdigt.",
      },
      forYou: {
        title: "Til dig som liste",
        body: "Alt, der venter på dig, står på én liste med det nyeste øverst. Hver ting åbner ved siden af, og dér svarer du og kan fortryde.",
      },
      views: {
        title: "Visninger til en Bots data",
        body: "Bots kan genbruge en gemt visning, når de viser resultater i svar. Åbn Visninger for at se eller fjerne dem i arbejdsområdet.",
      },
      calls: {
        title: "Opkald, der hører dig live",
        body: "I et opkald hører Botten dig, mens du taler, svarer på dit sprog og begynder at tale, før hele lyden er lavet.",
      },
      planBudget: {
        title: "Det, der er tilbage af et abonnement",
        body: "Kører en Bot på et abonnement, viser siden Budget, hvor meget der er tilbage af det.",
      },
      restoreBackup: {
        title: "Gendan en backup i appen",
        body: "Du eller en Bot kan gendanne arbejdsområdet fra en backup på siden Backup.",
      },
      usageHistory: {
        title: "Forbrugshistorik",
        body: "Hvad dine Bots har kostet, og hvor mange tokens de har brugt, pr. tjeneste, model og Bot over 7, 30 eller 90 dage.",
      },
      pageLinks: {
        title: "Links til den rigtige side",
        body: "Når en Bot henviser til en indstilling, åbner linket siden i appen. Står linket alene, vises det som et kort.",
      },
      reviews: {
        title: "Gennemgå en Bots forslag ét for ét",
        body: "Godkend, ret med en kommentar eller spring over, når en Bot beder dig gennemgå flere muligheder, og send det hele samlet.",
      },
      tasksLine: {
        title: "Bottens åbne opgaver over chatten",
        body: "En linje over skrivefeltet viser, hvad Botten mangler at lave, og du kan åbne hver opgave derfra.",
      },
      learning: {
        title: "Vælg, hvordan en Bot lærer",
        body: "På siden for Bottens hukommelse kan du slå læring på egen hånd til eller fra, eller få den til at spørge, før den gemmer noget.",
      },
      filePanel: {
        title: "Filer åbner ved siden af chatten",
        body: "En fil, en Bot afleverer, åbner i sidepanelet, så du kan læse den uden at forlade samtalen.",
      },
    },
  },
  about: {
    title: "Om",
    versionRow: "Version",
    hermes: "Hermes",
    connection: "Forbindelse",
    connected: "Forbundet",
    notConnected: "Ikke forbundet",
    chats: "Her ligger dine chats",
    chatsLine: "I Hermes på denne server.",
    license: "Licens",
    licenseLine:
      "PolyForm Noncommercial 1.0.0. Kommerciel brug kræver en kommerciel licens fra Novogent.",
    diagnostics: "Download diagnosticeringsfil",
    diagnosticsPreparing: "Forbereder…",
    diagnosticsFooter:
      "Versioner og indstillinger til support. For nøgler vises kun, om de er angivet, og filen indeholder hverken beskeder, hukommelse eller filer. Intet bliver sendt nogen steder hen.",
    diagnosticsFailed: "Diagnosticeringsfilen kunne ikke laves. Prøv igen.",
  },
};
