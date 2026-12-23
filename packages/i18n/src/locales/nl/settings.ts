import type { Translated } from "../../translation";

export const settings: Translated = {
  title: "Instellingen",
  loadError:
    "De server is nu niet bereikbaar. Controleer of de server draait en probeer het opnieuw.",
  hermesOffline:
    "Hermes is nu niet bereikbaar. Controleer of Hermes draait en probeer het opnieuw.",
  repair: {
    intro:
      "Bij het herstellen wordt Hermes opnieuw opgezocht, de gatewayservice bijgewerkt en de verbinding gecontroleerd. De gegevens van je werkruimte blijven zoals ze zijn.",
    start: "Verbinding herstellen",
    running: "Herstellen…",
    reason: "Melding van Hermes",
    done: "Hersteld. Novogent heeft weer verbinding met Hermes.",
    restarting: "Hersteld. Novogent start opnieuw om de verbinding te gebruiken…",
    notDone: "Hermes is nog steeds niet bereikbaar. In de laatste stappen hierboven zie je waarom.",
    failed: "Het herstellen is halverwege gestopt. Probeer het opnieuw.",
    notInstalled: "Deze server draait niet vanuit een installatie die Novogent kan herstellen.",
  },
  readOnly: "Alleen degene die Novogent heeft geïnstalleerd, kan dit wijzigen.",
  mainBot: {
    fallback: "Je hoofdbot",
  },
  sections: {
    label: "Onderdelen van de instellingen",
    setup: "Installatie",
    account: "Account",
    company: "Werkruimte",
    models: "Modellen",
    notifications: "Meldingen",
    security: "Beveiliging",
    remoteAccess: "Toegang op afstand",
    backups: "Back-ups",
    memory: "Geheugen",
    server: "Server",
    about: "Over Novogent",
  },
  frame: {
    person: "{{name}}, {{title}}",
    line: "{{company}} · {{person}}",
  },
  index: {
    titleEmail: "{{title}} · {{email}}",
    companyAndBots: "Werkruimte en Bots",
    access: "Toegang en beveiliging",
    services_one: "{{count}} dienst",
    services_other: "{{count}} diensten",
    quiet: "Stil {{start}}–{{end}}",
    devices_one: "{{count}} apparaat",
    devices_other: "{{count}} apparaten",
    version: "Versie {{version}}",
    serverHealthy: "Werkt goed",
    serverDegraded: "Vraagt aandacht",
    serverUnreachable: "Hermes is niet bereikbaar",
  },
  account: {
    title: "Account",
    intro: "Mensen in deze werkruimte zien je naam en foto.",
  },
  company: {
    title: "Werkruimte",
    intro: "Iedereen in deze werkruimte ziet dezelfde naam, dezelfde kleur en hetzelfde logo.",
    name: "Naam",
    nameHint: "Staat naast het pictogram van de werkruimte, in menu’s en op de pagina Werkruimte.",
    nameFailed: "De naam is niet opgeslagen. Probeer het opnieuw.",
    saveName: "Naam opslaan",
    timeZone: "Tijdzone",
    timeZoneNote:
      "Nieuwe routines en weekrapporten volgen deze klok. Routines die je al hebt, houden hun eigen tijdzone.",
    timeZoneFailed: "De tijdzone is niet opgeslagen. Probeer het opnieuw.",
    contents: "In deze werkruimte",
    teams: "Teams",
    budget: "Budget",
    monthlyLimit: "Maandlimiet",
    noLimit: "Geen",
    spent: "Deze maand uitgegeven",
    spentShare: "{{spent}} · {{share}}%",
  },
  rows: {
    models: "Modellen",
    modelsNone: "Nog geen",
    bots: "Bots",
    people: "Mensen",
    transfer: "Verhuizen en overdragen",
    server: "Server",
    remoteAccess: "Toegang op afstand",
    backups: "Back-ups",
    backupsOn: "Aan",
    backupsOff: "Uit",
    security: "Inloggen en beveiliging",
    changes: "Logboek",
    about: "Over Novogent",
  },
  chat: {
    title: "Chat",
    steps: "Stappen tonen terwijl een Bot werkt",
    stepsNote:
      "Staat dit uit, dan zie je alleen de laatste stap. Tik erop om alle stappen te zien.",
    lookout: "Kanttekeningen terwijl een Bot werkt",
    lookoutNote:
      "Is een Bot langer voor je bezig geweest, dan wordt de chat kort nagelopen. Je krijgt hooguit één ding te zien dat je niet had willen missen. Dit gebeurt met het model van de Bot zelf.",
  },
  appearance: {
    title: "Uiterlijk",
    theme: "Thema",
    system: "Systeem",
    light: "Licht",
    dark: "Donker",
    sample: "A",
    textSize: "Tekstgrootte",
    small: "Kleine tekst",
    default: "Standaardgrootte",
    large: "Grote tekst",
    larger: "Grotere tekst",
    largest: "Grootste tekst",
    note: "Wordt bij je account bewaard, zodat het er op elk apparaat waarop je inlogt hetzelfde uitziet.",
    companyColour: "Kleur van de werkruimte",
    companyColourNote:
      "Het pictogram boven in het menu heeft voor iedereen deze kleur. Kies een kleur waaraan je je werkruimtes uit elkaar houdt.",
    companyColourFailed: "De kleur is niet gewijzigd. Probeer het opnieuw.",
    companyLogo: "Logo van de werkruimte",
    companyLogoNote:
      "Iedereen ziet dit logo links op een breed scherm, in het browsertabblad en in de lijst met werkruimtes van de desktopapp.",
    companyLogoFailed: "Het logo is niet gewijzigd. Probeer het opnieuw.",
  },
  picture: {
    choose: "Afbeelding kiezen",
    change: "Wijzigen",
    remove: "Verwijderen",
    unreadable:
      "Novogent kan dit bestand niet als afbeelding lezen. Kies een PNG, JPEG, WebP of SVG.",
  },
  profile: {
    title: "Profiel",
    picture: "Je foto",
    pictureNote: "Iedereen in deze werkruimte ziet je foto naast je naam.",
    pictureFailed: "De foto is niet gewijzigd. Probeer het opnieuw.",
    name: "Naam",
    nameHint: "De naam die mensen in deze werkruimte zien.",
    nameEmpty: "Vul een naam in.",
    nameFailed: "De naam is niet gewijzigd. Probeer het opnieuw.",
    save: "Opslaan",
    email: "E-mailadres",
  },
  language: {
    title: "Taal",
    beta: "{{name}} (bèta)",
  },
  timeZone: {
    title: "Tijdzone",
    note: "Alle tijden die je ziet en instelt, volgen deze klok.",
    device: "Automatisch ({{zone}})",
    server: "De klok van de server",
    company: "De klok van de werkruimte",
  },
  signOut: "Uitloggen",
  signingOut: "Uitloggen…",
  signOutFailed: "Uitloggen is niet gelukt. Controleer je verbinding en probeer het opnieuw.",
  backups: {
    title: "Back-ups",
    intro:
      "Novogent maakt volgens je eigen schema een back-up van de gegevens, de accounts, de werkmap en het geheugen van de werkruimte. Ook de Bots, gesprekken en routines op elke gekoppelde computer gaan mee.",
    unavailable:
      "Deze server draait zonder installatiemap en maakt dus geen back-ups. Maak een back-up van de gegevensmap op de plek waar de server draait.",
    unavailableRestore:
      "Wil je terug naar een eerdere situatie, stop dan de container, zet het gegevensvolume terug uit de back-up van het platform waarop de container draait (Docker, Coolify) en start de container weer.",
    off: {
      title: "Volgens schema een back-up van de werkruimte maken",
      body: "Elke back-up is versleuteld met een herstelsleutel die alleen jij hebt. Zonder die sleutel kan niemand een back-up openen, ook Novogent niet.",
      start: "Back-ups aanzetten",
    },
    key: {
      title: "Je herstelsleutel",
      body: "Bewaar de sleutel in een wachtwoordmanager, of print de sleutel en berg die veilig op. Je opent er elke back-up mee die vanaf nu wordt gemaakt. Novogent bewaart de sleutel niet en kan die niet nog een keer tonen.",
      replacing:
        "Eerdere back-ups gaan alleen open met de oude sleutel. Bewaar die sleutel totdat die back-ups er niet meer zijn.",
      copy: "Kopiëren",
      copied: "Gekopieerd",
      save: "Opslaan als bestand",
      fileName: "novogent-herstelsleutel.txt",
      fileText:
        "# Herstelsleutel van Novogent\n# Hiermee open je de back-ups die met deze sleutel zijn gemaakt: novogent restore --key-file <dit bestand>, of age -d -i <dit bestand>.\n{{key}}\n",
      saved: "Ik heb de herstelsleutel opgeslagen",
      turnOn: "Back-ups aanzetten",
      useNew: "Nieuwe sleutel gebruiken",
      failed: "Een sleutel maken is niet gelukt. Probeer het opnieuw.",
    },
    status: {
      title: "Status",
      last: "Laatste back-up",
      never: "Nog geen",
      next: "Volgende back-up",
      soon: "Over een paar minuten",
      running: "Back-up maken",
      now: "Nu back-up maken",
      failed: "De laatste back-up is mislukt",
    },
    steps: {
      hermes: "Back-up van de Bots maken",
      database: "Back-up van de gegevens van Novogent maken",
      memory: "Back-up van het geheugen maken",
      archive: "Back-up versleutelen",
      folder: "Naar de map kopiëren",
      s3: "Naar de opslag uploaden",
    },
    problems: {
      off: "Er is nog geen herstelsleutel voor de back-ups.",
      notInstalled: "Deze server maakt geen back-ups.",
      busy: "Er wordt al een back-up gemaakt of teruggezet. Probeer het opnieuw zodra dat klaar is.",
      hermes:
        "Hermes kon geen back-up van zichzelf maken. Controleer of Hermes draait en probeer het opnieuw.",
      database: "De gegevens van Novogent konden niet worden gelezen.",
      archive:
        "De back-up kon niet worden opgeslagen. Controleer hoeveel schijfruimte er vrij is op de server.",
    },
    missingMachines:
      "In de laatste back-up ontbreken gegevens van een of meer gekoppelde computers. Verbind ze opnieuw en maak een nieuwe back-up voordat je de werkruimte terugzet.",
    missingMemory:
      "De database van het geheugen zit niet in de laatste back-up, omdat de achtergrondservice van het geheugen niet draaide. Kijk bij Instellingen > Geheugen.",
    missingHermesFiles:
      "Hermes heeft een paar bestanden niet in de laatste back-up opgenomen. De rest zit er wel in.",
    folderFailed: "De laatste back-up kon niet naar de map worden gekopieerd.",
    s3Failed: "De laatste back-up kon niet naar de opslag worden geüpload.",
    kept: {
      title: "Op de server",
      footer_one: "In {{location}} op de server. Op elke plek bewaart Novogent alleen de nieuwste.",
      footer_other:
        "In {{location}} op de server. Op elke plek bewaart Novogent de {{count}} nieuwste.",
      incomplete: "Onvolledige back-up",
      memory: "met geheugen",
      beforeRestore: "vóór het terugzetten gemaakt",
      download: "Back-up van {{date}} downloaden",
      none: "Zodra de eerste back-up klaar is, zie je die hier.",
    },
    schedule: {
      title: "Wanneer",
      shortcuts: "Snelle keuzes",
      nightly: "Elke nacht om 04:00",
      sixHours: "Elke 6 uur",
      hourly: "Elk uur",
      weekly: "Op zondag om 04:00",
      label: "Cron-expressie",
      hint: "Minuut, uur, dag van de maand, maand en dag van de week, volgens de klok van de server ({{zone}}).",
      next: "Volgende: {{runs}}.",
      invalid:
        "Dit is geen geldig schema. Vul vijf velden in, bijvoorbeeld 0 4 * * * voor elke nacht om 04:00.",
      save: "Opslaan",
      footer:
        "Stond de server uit tijdens een geplande back-up, dan wordt die gemaakt zodra de server weer aan is. Met “Nu back-up maken” maak je er op elk moment zelf een.",
    },
    keep: {
      title: "Bewaren",
      label: "Aantal back-ups per plek",
      roomLabel: "Maximale ruimte per plek, in GB",
      roomHint:
        "Laat dit leeg voor geen limiet. De oudste verdwijnen eerst. De nieuwste blijft, ook als die groter is.",
      roomInvalid: "Vul een heel aantal GB in of laat dit leeg.",
      hint: "Bij elke nieuwe back-up verdwijnt de oudste.",
      invalid: "Vul een heel getal in van 1 tot en met {{max}}.",
      save: "Opslaan",
    },
    folder: {
      title: "Naar een map kopiëren",
      footer:
        "Een map op de computer van de server, bijvoorbeeld op een andere schijf of een map die een synchronisatie-app uploadt. Elke back-up wordt ook daarheen gekopieerd.",
      label: "Map",
      hint: "Het volledige pad van een bestaande map, bijvoorbeeld /mnt/backup/novogent",
      none: "Geen",
      save: "Opslaan",
      remove: "Stoppen met kopiëren",
      unwritable:
        "Novogent kan niets in deze map opslaan. Controleer of de map bestaat en of de server er schrijfrechten voor heeft.",
    },
    s3: {
      title: "Naar S3-opslag kopiëren",
      footer:
        "Amazon S3, Cloudflare R2, Backblaze B2 of andere opslag met de S3-API. Elke back-up wordt ook daarheen geüpload, versleuteld.",
      endpoint: "Endpoint",
      endpointHint:
        "Bijvoorbeeld https://<account>.r2.cloudflarestorage.com of https://s3.eu-central-1.amazonaws.com",
      region: "Regio",
      regionHint: "auto voor Cloudflare R2",
      bucket: "Bucket",
      prefix: "Map in de bucket",
      prefixHint: "Optioneel, eindigt op /, bijvoorbeeld novogent/",
      accessKeyId: "Access key ID",
      secretAccessKey: "Secret access key",
      secretKept: "Laat leeg om de opgeslagen key te behouden",
      save: "Controleren en opslaan",
      remove: "Stoppen met uploaden",
      refused:
        "De opslag heeft de access key geweigerd ({{code}}). Controleer de bucket en de rechten van de key.",
      unreachable: "De opslag is niet bereikbaar. Controleer het endpoint.",
      needsSecret: "Vul de secret access key in.",
    },
    recovery: {
      title: "Herstelsleutel",
      newKey: "Nieuwe herstelsleutel maken",
      newKeyHint: "Voor als iemand anders je sleutel misschien heeft gezien",
    },
    turnOff: "Back-ups uitzetten",
    restore: {
      title: "Terugzetten",
      footer:
        "Novogent maakt eerst een back-up van deze server, zodat je het terugzetten ongedaan kunt maken. Bij het terugzetten worden de gegevens van de werkruimte vervangen en wordt iedereen uitgelogd. Is een Bot na de back-up bij iemand weggehaald, dan blijft dat zo. Op een nieuwe computer houden eerst alleen de eigenaren hun Bots. Met Ongedaan maken bij “Recente wijzigingen in het organogram” op de pagina Organogram krijgt iedereen in één keer de eigen Bots terug.",
      pairing:
        "Open op elke gekoppelde computer de desktopapp van Novogent. Gebruik daar het archief van die computer uit de teruggezette back-up en een nieuwe koppelcode uit de werkruimte.",
      start: "Back-up terugzetten",
      startHint: "Van de server, uit de map, uit de opslag of uit een bestand op dit apparaat",
      noService: {
        title: "Deze server kan zichzelf niet opnieuw starten",
        body: "Novogent stopt om een back-up terug te zetten, en hier is geen achtergrondservice die Novogent daarna weer start. Voer op de computer van de server novogent restore uit met het back-upbestand.",
      },
      last: "Laatst teruggezet",
      stages: {
        fetching: "Back-up uit de opslag downloaden",
        opening: "Back-up openen",
        undoPoint: "Back-up maken van wat er nu staat, zodat je terug kunt",
        stopping: "Novogent en de Bots stoppen",
        hermes: "Bots terugzetten",
        database: "Gegevens van Novogent terugzetten",
        workspace: "Werkmap terugzetten",
        memory: "Geheugen terugzetten",
        starting: "Novogent weer starten",
      },
      restarting:
        "Novogent staat stil terwijl de back-up wordt teruggezet. Daarna gaat deze pagina vanzelf verder.",
      done: "De back-up van {{date}} is op deze server teruggezet.",
      undo: "Wil je dit ongedaan maken, zet dan met dezelfde herstelsleutel de back-up terug die er net voor is gemaakt ({{backup}}).",
      changedUndo:
        "Een deel van de back-up is teruggezet. Wil je terug naar hoe het was, zet dan met dezelfde herstelsleutel de back-up terug die er net voor is gemaakt ({{backup}}).",
      hermesNote: "Hermes heeft een paar bestanden weggelaten.",
      hermesSays: "Melding van Hermes",
      workspaceAside: "De werkmap die hier stond, vind je nu op de server als {{folder}}.",
      memoryFailed:
        "Het geheugen terugzetten is niet gelukt. Bij Instellingen > Geheugen zie je wat er nodig is.",
      signIn:
        "Novogent is terug, met de accounts uit de back-up. Log in met een account zoals het toen was om te zien hoe het terugzetten is verlopen.",
      signInAction: "Inloggen",
      notBack:
        "Novogent is nog niet terug. Laad deze pagina over een paar minuten opnieuw. Komt Novogent niet terug, start het dan op de computer van de server.",
      problems: {
        notInstalled: "Deze server heeft geen installatie waarop je een back-up kunt terugzetten.",
        noService:
          "Er is geen achtergrondservice die deze server na het terugzetten weer start. Voer novogent restore uit op de computer van de server.",
        busy: "Er wordt al een back-up gemaakt of teruggezet. Probeer het opnieuw zodra dat klaar is.",
        updating: "Hermes wordt bijgewerkt. Zet de back-up terug zodra de update klaar is.",
        noFile: "De back-up staat niet meer op dezelfde plek. Kies het bestand opnieuw.",
        fetch:
          "De back-up downloaden uit de opslag is niet gelukt. Controleer “Naar S3-opslag kopiëren” en probeer het opnieuw.",
        wrongKey: "Deze herstelsleutel past niet op de back-up.",
        notABackup:
          "Novogent kon deze back-up niet controleren. Kies een andere, volledige back-up.",
        undoPoint:
          "Er kon vooraf geen back-up worden gemaakt van wat er nu staat. Daarom is er niets teruggezet.",
        hermesRefused:
          "Hermes heeft de back-up geweigerd en niets teruggezet. Aan deze Novogent is niets veranderd.",
        failed: "Het terugzetten is halverwege gestopt.",
        lost: "Het terugzetten is gestopt, maar het is niet bekend hoe het is afgelopen.",
      },
      sheet: {
        title: "Back-up terugzetten",
        description:
          "De back-up die je kiest, vervangt de gegevens van de werkruimte op deze server.",
        backup: "Back-up",
        choose: "Back-up kiezen",
        loadFailed: "De back-ups laden lukt nu niet.",
        none: "Hier staan nog geen back-ups. Upload er een vanaf dit apparaat.",
        incomplete:
          "Om de werkruimte terug te zetten heb je een volledige back-up nodig. Kies een andere back-up of upload een bestand.",
        unverified: "Niet gecontroleerd",
        checkOnOpen:
          "Dit bestand is nog niet gecontroleerd. Novogent controleert het met je herstelsleutel voordat er gegevens worden vervangen.",
        places: {
          here: "Op de server",
          folder: "In de map",
          s3: "In de opslag",
        },
        unread: {
          folder:
            "De map met de kopieën kon niet worden gelezen. De back-ups daarin staan dus niet in de lijst.",
          s3: "De opslag is niet bereikbaar. De back-ups daarin staan dus niet in de lijst.",
        },
        upload: "Back-upbestand uploaden",
        uploading: "{{name}} uploaden: {{percent}}",
        uploaded: "Van dit apparaat: {{name}}",
        uploadFailed: "De upload is gestopt. Probeer het opnieuw.",
        uploadNoRoom:
          "Op de schijf van de server is geen ruimte voor deze back-up. Maak ruimte vrij en probeer het opnieuw.",
        cancelUpload: "Upload annuleren",
        key: "Herstelsleutel",
        keyHint:
          "De sleutel die je hebt opgeslagen toen je back-ups aanzette. Die begint met AGE-SECRET-KEY-PQ-1.",
        warning:
          "Novogent maakt een back-up van de huidige gegevens, vervangt ze en logt iedereen uit. Log na het opnieuw starten in met een account uit de back-up.",
        run: "Terugzetten",
      },
    },
    moving: {
      title: "Verhuizen naar een andere computer",
      steps:
        "Maak een volledige back-up en zet de oude server uit, zodat de Bots maar op één plek draaien. Installeer Novogent op de nieuwe computer. Open daar Instellingen > Back-ups en upload het bestand, of kies de map of de opslag waar het staat. Zet de back-up terug met je herstelsleutel.",
    },
  },
  remoteAccess: {
    title: "Toegang op afstand",
    intro:
      "Hoe telefoons en andere computers deze Novogent bereiken: thuis, op kantoor of waar dan ook.",
    now: "Nu",
    alsoAt: "Ook bereikbaar via {{addresses}}.",
    choose: "Wijzigen in",
    kinds: {
      local: "Alleen deze computer",
      lan: "Lokaal netwerk",
      cloudflare: "Cloudflare Tunnel",
      cloudflareToken: "Cloudflare Tunnel met een token",
      tailscale: "Tailscale",
      proxy: "Eigen domein en reverse proxy",
    },
    hints: {
      local: "Gaat alleen op deze computer open, via {{address}}.",
      lan: "Apparaten in hetzelfde netwerk openen {{address}}. Toegangssleutels en meldingen werken alleen met HTTPS, dus log daar in met je wachtwoord.",
      lanNone: "Deze computer heeft geen adres in een lokaal netwerk.",
      cloudflare:
        "Aanbevolen als je er overal bij wilt: een vast https-adres op je eigen domein, zonder open poort. Je hebt een Cloudflare-account nodig waar het domein in staat.",
      cloudflareToken:
        "Voor een tunnel die je in het dashboard van Cloudflare maakt: plak hier het token.",
      tailscaleReady:
        "Je apparaten in het tailnet openen https://{{name}} zolang Tailscale aanstaat.",
      tailscaleStopped: "Tailscale is op deze computer geïnstalleerd, maar heeft geen verbinding.",
      tailscaleMissing: "Tailscale is niet op deze computer geïnstalleerd.",
      proxy: "Caddy, nginx of een andere reverse proxy die je vóór deze computer hebt gezet.",
    },
    hostname: "Adres op je domein",
    hostnameHint:
      "Bijvoorbeeld novogent.example.com, zonder https://. Het domein moet in je Cloudflare-account staan.",
    signedIn: "Deze computer is ingelogd bij Cloudflare.",
    signInFirst:
      "Je moet eerst inloggen bij Cloudflare: hier verschijnt een link, en daar kies je het domein en geef je toestemming.",
    tokenSteps:
      "Open in het dashboard van Cloudflare Zero Trust > Networks > Tunnels en maak een tunnel (Cloudflared). Voeg een public hostname toe met http://127.0.0.1:{{port}} als service. Kopieer daarna het token uit het installatiecommando dat je daar ziet: de lange tekst na --token.",
    tokenStepsSocket:
      "Open in het dashboard van Cloudflare Zero Trust > Networks > Tunnels en maak een tunnel (Cloudflared). Voeg een public hostname toe met unix:{{socket}} als service. Kopieer daarna het token uit het installatiecommando dat je daar ziet: de lange tekst na --token.",
    token: "Tunneltoken",
    tokenHint: "Blijft op deze computer en is alleen leesbaar voor Novogent.",
    proxyUrl: "Het adres dat mensen openen",
    proxyUrlHint: "Bijvoorbeeld https://novogent.example.com.",
    remoteProxy: "De proxy draait op een andere computer",
    remoteProxyHint: "Novogent luistert dan in het netwerk, niet alleen op deze computer.",
    proxyAddress: "IP-adres van de proxycomputer",
    proxyAddressHint:
      "Bijvoorbeeld 192.168.1.10. Novogent beperkt het aantal inlogpogingen per bezoeker en vertrouwt alleen dit adres als het doorgeeft wie de bezoeker is.",
    leaving:
      "Het adres van deze pagina, {{address}}, werkt na de wijziging niet meer. Open daarna {{next}}. Op deze computer werkt http://localhost:{{port}} altijd.",
    passkeys:
      "Een toegangssleutel werkt alleen op het adres waar je die hebt gemaakt. Log op het nieuwe adres één keer in met je wachtwoord en voeg daar een toegangssleutel toe.",
    apply: "Toepassen",
    applying: "Toepassen…",
    stop: "Stoppen",
    stopped: "Gestopt. Er is niets gewijzigd.",
    steps: {
      download: "cloudflared downloaden",
      signIn: "Wachten tot je bij Cloudflare bent ingelogd",
      tunnel: "Tunnel instellen",
      route: "Adres naar de tunnel laten verwijzen",
      serve: "Tailnet-adres aanzetten",
    },
    starting: "Starten",
    signInTitle: "Inloggen bij Cloudflare",
    signInBody:
      "Open de inlogpagina, kies het domein en geef toestemming. Daarna gaat deze pagina vanzelf verder. De link werkt op elk apparaat.",
    signInOpen: "Inlogpagina van Cloudflare openen",
    restarting: "Opgeslagen. Novogent start opnieuw met het nieuwe adres…",
    back: "De toegang op afstand is gewijzigd. Novogent is bereikbaar via {{address}}.",
    elsewhere: "Opgeslagen. Dit adres werkt vanaf nu niet meer: open Novogent op het nieuwe adres.",
    openNew: "{{address}} openen",
    later: "Opgeslagen. Dit gaat in als Novogent de volgende keer start.",
    timeout: "Novogent is nog niet terug. Wacht even en laad deze pagina opnieuw.",
    proxySettings: "Zet deze instellingen in je proxy. Ze zijn ook opgeslagen in {{folder}}.",
    done: "Klaar",
    tryAgain: "Opnieuw proberen",
    replaceRecord: "Hierheen laten verwijzen",
    notInstalled:
      "Deze Novogent draait zonder het installatieprogramma, bijvoorbeeld in een container. Het adres stel je in op de plek waar Novogent draait.",
    answersAt: "Bereikbaar via {{addresses}}.",
    problems: {
      busy: "Er loopt al een andere wijziging. Probeer het opnieuw zodra die klaar is.",
      notInstalled:
        "Deze Novogent draait zonder het installatieprogramma. Het adres stel je in op de plek waar Novogent draait.",
      hostname: "Vul een adres in zoals novogent.example.com, zonder https://.",
      token: "Dit lijkt geen tunneltoken.",
      proxyUrl: "Vul een volledig adres in, bijvoorbeeld https://novogent.example.com.",
      proxyAddress: "Vul een IP-adres in, bijvoorbeeld 192.168.1.10.",
      noLanAddress: "Deze computer heeft geen adres in een lokaal netwerk.",
      download:
        "cloudflared downloaden is niet gelukt. Controleer de internetverbinding van deze computer en probeer het opnieuw.",
      signIn:
        "Het inloggen bij Cloudflare is niet afgerond. Probeer het opnieuw en geef toestemming op de pagina die opengaat.",
      tunnel: "Cloudflare heeft de tunnel niet ingesteld. Probeer het zo opnieuw.",
      recordExists:
        "{{host}} verwijst al naar iets anders. Wil je het naar deze tunnel laten verwijzen?",
      route:
        "Cloudflare heeft het adres niet gemaakt. Controleer of het domein in het Cloudflare-account staat waarmee je bent ingelogd.",
      tailscaleMissing:
        "Tailscale is niet op deze computer geïnstalleerd. Installeer het via tailscale.com, maak verbinding en probeer het opnieuw.",
      tailscaleStopped:
        "Tailscale is geïnstalleerd, maar heeft geen verbinding. Maak verbinding en probeer het opnieuw.",
      addressUsed: "Een andere werkruimte gebruikt dit adres al. Kies een andere hostnaam.",
      tailscaleServe:
        "Tailscale heeft het adres niet geopend. Misschien moet je HTTPS voor het tailnet nog aanzetten in de beheerconsole van Tailscale.",
      failed: "De toegang op afstand wijzigen is niet gelukt. Probeer het opnieuw.",
    },
  },
  keepAwake: {
    title: "Deze computer wakker houden",
    off: "Uit",
    offHint:
      "De computer gaat volgens de eigen instellingen in slaapstand, ook als er Bots aan het werk zijn.",
    working: "Terwijl Bots werken",
    workingHint: "De computer blijft wakker zolang er een Bot op aan het werk is.",
    always: "Altijd",
    alwaysHint: "De computer blijft wakker zolang Novogent draait.",
    holding: "Wordt nu wakker gehouden.",
    resting: "Wordt nu niet wakker gehouden.",
    lid: "Klap je een laptop dicht, dan gaat die toch in slaapstand.",
    notHere:
      "Novogent draait hier in een container en kan de computer dus niet wakker houden. Stel de slaapstand in op de computer waarop de container draait.",
    failed: "Wijzigen is niet gelukt. Probeer het opnieuw.",
  },
  health: {
    title: "Systeemstatus",
    logs: "Logs",
    logsLine: "Wat Hermes en deze server tijdens het werk hebben vastgelegd",
    hermesLogs: "Wat Hermes op deze computer heeft vastgelegd",
    issues: "Problemen in de instellingen",
    issuesNone: "Hermes vindt op deze computer geen problemen in de instellingen van de Bots.",
    issuesCount_one: "{{count}} probleem",
    issuesCount_other: "{{count}} problemen",
    issuesFailed: "De problemen in de instellingen laden is niet gelukt.",
    codex:
      "Met OpenAI-modellen antwoordt voor deze Bot niet Hermes maar Codex. Novogent ondersteunt dat niet: de Bot kan dan het eigen geheugen en de tools van Novogent niet gebruiken.",
    codexLeave: "Hermes gebruiken",
    codexLeaveFor: "Hermes gebruiken voor {{name}}",
    codexLeft: "Vanaf het volgende antwoord gebruikt {{name}} Hermes",
    codexFailed: "Wijzigen is niet gelukt. Probeer het opnieuw.",
    error: "Fout",
    warning: "Waarschuwing",
    audit: "Beveiligingscontrole",
    auditRun: "Nu controleren",
    auditRunning: "De pakketten controleren waarop Hermes draait…",
    auditNever: "Nog niet gecontroleerd",
    auditClean_one: "Geen bekende kwetsbaarheden in {{count}} pakket",
    auditClean_other: "Geen bekende kwetsbaarheden in {{count}} pakketten",
    auditFound_one: "{{count}} bekende kwetsbaarheid, {{components}} pakketten gecontroleerd",
    auditFound_other: "{{count}} bekende kwetsbaarheden, {{components}} pakketten gecontroleerd",
    auditAt: "Gecontroleerd: {{day}}, {{time}}",
    auditFailed: "De controle is niet afgerond. Melding van Hermes:",
    auditStartFailed: "De controle starten is niet gelukt. Probeer het opnieuw.",
    auditPrivacy:
      "Hermes controleert op deze computer de pakketten van Hermes zelf, van de plugins en van de koppelingen van de standaardbot. Alleen de namen en versies van de pakketten gaan naar OSV.dev, een openbare database met kwetsbaarheden.",
    fixedIn: "Opgelost in {{versions}}",
    noFix: "Nog geen versie waarin dit is opgelost",
    severity: {
      critical: "Kritiek",
      high: "Hoog",
      moderate: "Gemiddeld",
      low: "Laag",
      unknown: "Niet beoordeeld",
    },
  },
  logs: {
    title: "Logs",
    intro:
      "De nieuwste regels, met de allernieuwste onderaan. Er kan in staan wat een Bot heeft gelezen of geschreven, dus alleen jij ziet ze.",
    source: "Log",
    bot: "Bot",
    level: "Niveau",
    search: "Zoeken",
    searchHint: "Toont alleen regels waar deze woorden in staan.",
    refresh: "Vernieuwen",
    sources: {
      errors: "Fouten",
      agent: "Werk van Bots",
      gateway: "Gateway",
      mcp: "Koppelingen",
      update: "Updates van Hermes",
      server: "Novogent-server",
    },
    levels: {
      all: "Alles",
      info: "Info",
      warning: "Waarschuwingen",
      error: "Fouten",
    },
    lines: "Logregels",
    empty: "Geen regels gevonden.",
    noServerLog:
      "Deze server is hier niet als achtergrondservice geïnstalleerd. Het log staat op de plek waar Novogent is gestart.",
    failed: "Het log laden is niet gelukt.",
  },
  server: {
    title: "Server",
    intro: "Hoe Hermes op deze computer draait.",
    status: "Status",
    healthy: "Werkt goed",
    degraded: "Vraagt aandacht",
    hermes: "Hermes",
    plugin: "Novogent-plugin",
    pluginOff: "Staat niet aan",
    pluginStopped:
      "Zolang de plugin uitstaat, blijven de onderdelen van de werkruimte verborgen. Vraag {{name}} in de chat om de plugin novogent in Hermes aan te zetten.",
    background: "Berichtenapps en routines",
    running: "Draait",
    stopped: "Gestopt",
    backgroundStopped:
      "Routines en berichtenapps wachten tot dit weer draait. Vraag {{name}} in de chat om het te starten.",
    storage: "Opslag",
    storageOk: "In orde",
    storageDegraded: "Vraagt aandacht",
    unknown: "Onbekend",
    apps: "Berichtenapps",
    appsCount: "{{connected}} van {{configured}} gekoppeld",
    memory: "Werkgeheugen",
    disk: "Schijf",
    free: "{{free}} van {{total}} vrij",
    memoryElevated: "Er is weinig werkgeheugen vrij. Bots kunnen trager worden.",
    memoryCritical: "Het werkgeheugen is bijna vol. Hermes kan stoppen totdat er weer ruimte is.",
    diskElevated: "Er is weinig schijfruimte vrij.",
    diskCritical:
      "De schijf is bijna vol. Nieuw werk wordt misschien niet opgeslagen totdat er weer ruimte is.",
    data: "Waar Hermes gegevens bewaart",
    dataLine:
      "Hier bewaart Hermes de chats, het geheugen, de routines en het takenbord van deze computer.",
    update: "Updates van Hermes",
    checking: "Controleren…",
    upToDate: "Up-to-date",
    updateAvailable: "Er is een nieuwere versie van Hermes",
    behind_one: "Loopt {{count}} wijziging achter",
    behind_other: "Loopt {{count}} wijzigingen achter",
    updateUnknown: "Controleren op updates lukt nu niet.",
  },
  workspaces: {
    title: "Andere werkruimtes op deze server",
    refresh: "Werkruimtes vernieuwen",
    loadFailed: "De werkruimtes laden is niet gelukt. Vernieuw de lijst.",
    empty: "Dit is de enige werkruimte op deze server.",
    name: "Naam van de nieuwe werkruimte",
    hint: "Elke werkruimte heeft eigen accounts, Bots en bestanden.",
    invalid: "Vul een naam in van 1 tot en met 80 tekens.",
    create: "Werkruimte maken",
    making:
      "Dit kan ongeveer een minuut duren, daarna opent hij vanzelf. Als je deze pagina verlaat, gaat het instellen door en kun je de werkruimte openen via Instellingen.",
    steps: {
      hermes: "Een eigen plek in Hermes",
      plugin: "De verbinding tussen Hermes en Novogent",
      start: "De database en de eerste start",
    },
    createFailed:
      "Het is niet zeker of de nieuwe werkruimte er is. Kijk eerst in de lijst voordat je het opnieuw probeert.",
    open: "Openen",
    openNamed: "{{name}} openen",
    openFailed: "Deze werkruimte openen is niet gelukt. Probeer het opnieuw.",
    unavailable: "Niet beschikbaar. Vernieuw de lijst om het opnieuw te controleren.",
  },
  machines: {
    title: "Hermes-computers",
    primary: "Deze server",
    unnamed: "Computer {{id}}",
    add: "Nog een computer koppelen",
    empty: "Nog geen computers gekoppeld.",
    refresh: "Computers vernieuwen",
    loadFailed: "De computers van deze werkruimte laden is niet gelukt.",
    state: {
      online: "Online",
      pending: "Controles lopen nog",
      offline: "Offline",
      paused: "Gepauzeerd",
      unpaired: "Moet worden gekoppeld",
    },
    pending:
      "Het werk ligt stil totdat Novogent de regels van de werkruimte, de budgetten, de plugins en de toegang tot bestanden heeft gecontroleerd.",
    paused: "Maak opnieuw verbinding om deze computer weer toegang tot de werkruimte te geven.",
    unpaired: "Maak een nieuwe koppelcode om deze computer weer te verbinden.",
    address: "Adres van de computer",
    version: "Hermes-versie",
    identity: "Installatie-ID van Hermes",
    seen: "Laatst verbonden",
    never: "Nooit",
    capabilities: "Gemelde onderdelen",
    pluginFailed: "De Novogent-plugin controleren is niet gelukt.",
    noModules: "Geen modules",
    roster: "Lijst met Bots",
    busyInput: "Berichten terwijl een Bot werkt",
    none: "Niets gemeld",
    name: "Naam van de computer",
    invalid:
      "Gebruik 1 tot en met 64 tekens: letters, cijfers, spaties, punten, liggende streepjes, koppeltekens en haakjes.",
    create: "Koppelcode ophalen",
    pairHelp:
      "Open op de andere computer het installatieprogramma van de hulpapp. Vul daar het HTTPS-adres van je werkruimte en deze eenmalige code in.",
    expires: "Deze code verloopt om {{time}} en verdwijnt als je dit venster sluit.",
    expired: "De code is verlopen. Sluit dit venster en haal een nieuwe code op.",
    pairFailed:
      "Een code ophalen is niet gelukt. Kijk eerst in de lijst met computers voordat je het opnieuw probeert.",
    rename: "Naam wijzigen",
    save: "Naam opslaan",
    test: "Verbinding testen",
    testing: "Verbinding testen…",
    testOk: "De computer heeft gereageerd.",
    testFailed: "Geen reactie. Controleer of de hulpapp draait en probeer het opnieuw.",
    disconnect: "Verbinding pauzeren",
    reconnect: "Opnieuw verbinden",
    rotate: "Koppelsleutel vervangen",
    recoveryId: "Computer-ID om terug te zetten uit een back-up",
    rotateWarning:
      "Zodra je een code maakt, werkt de huidige sleutel niet meer. Je moet deze computer dan opnieuw koppelen voordat die weer verbinding kan maken.",
    revoke: "Toegang intrekken",
    revokeWarning:
      "De computer verliest voorgoed de toegang tot deze werkruimte. Je kunt dit niet ongedaan maken. De gegevens op de andere computer blijven daar staan.",
    saving: "Wijzigingen opslaan…",
    failed:
      "Het is niet zeker of de wijziging is gelukt. Vernieuw eerst de lijst met computers voordat je het opnieuw probeert.",
  },
  maintenanceRisk:
    "Door het onderhoud kan ook het werk op deze computers stilvallen: {{names}}. Verbind computers die offline zijn opnieuw. Delen meerdere computers dezelfde Hermes, stem de update of het herstel daar dan op elkaar af.",
  unknownMachine: "onbekende computer",
  updates: {
    title: "Updates van Novogent",
    notSetUp:
      "In deze versie zijn automatische updates niet ingesteld. Novogent zoekt niet vanzelf naar nieuwe versies.",
    neverChecked: "Nog niet gecontroleerd",
    checked: "Up-to-date. Laatst gecontroleerd: {{time}}.",
    checkedWaiting: "Laatst gecontroleerd: {{time}}",
    check: "Nu controleren",
    checking: "Controleren…",
    checkFailed: "Controleren is niet gelukt. Probeer het opnieuw.",
    loadFailed: "De updates van Novogent laden is niet gelukt.",
    problem: {
      unreachable:
        "Bij de laatste controle kwam er geen antwoord. Novogent probeert het binnen ongeveer een uur opnieuw.",
      refused:
        "Bij de laatste controle is iets gevonden wat niet door de makers van Novogent is ondertekend. Het is niet gebruikt en deze versie blijft draaien.",
      tooNew:
        "Er is een nieuwe versie waar deze versie niet mee overweg kan. Voer novogent update uit op de server of installeer de nieuwste desktopapp.",
      older:
        "Bij de laatste controle is een oudere versie gevonden dan eerder al was gezien. Die is niet gebruikt.",
    },
    quiet: {
      unreached:
        "Novogent kan het updateadres al twee weken niet bereiken en mist dus misschien beveiligingsupdates. Controleer de internetverbinding van de server.",
      old: "Novogent heeft al maanden niets nieuws gezien. Is er toch een nieuwere versie, dan is die misschien niet bereikbaar voor deze server.",
    },
    waitingTitle: "Novogent {{version}}",
    urgency: {
      urgent: "Dringende beveiligingsupdate",
      security: "Beveiligingsupdate",
      ordinary: "Nieuwe versie",
    },
    when: "Wordt vanzelf geïnstalleerd na {{from}}, zodra je Bots klaar zijn met hun werk, en uiterlijk op {{latest}}.",
    postponed:
      "Uitgesteld tot {{from}}. Daarna wordt de update vanzelf geïnstalleerd, uiterlijk op {{latest}}.",
    hold: {
      ordinary: "Je kiest zelf wanneer je deze versie installeert.",
      hermes:
        "Hiervoor is Hermes {{hermes}} of nieuwer nodig. Werk hieronder eerst Hermes bij. Een update van Hermes kun je niet ongedaan maken, daarom doet Novogent dat niet vanzelf.",
      shared:
        "Een andere Novogent op deze computer gebruikt dezelfde Hermes. Daarom wordt deze versie niet vanzelf geïnstalleerd. Kies een goed moment en installeer die hier.",
      off: "Automatisch installeren staat uit. De update wacht op jou.",
      takenBack:
        "Iemand is teruggegaan naar de vorige versie. Daarom wordt deze niet vanzelf geïnstalleerd.",
      failed:
        "Installeren is een paar keer niet gelukt. Novogent probeert het niet vanzelf opnieuw.",
    },
    way: {
      container:
        "Deze Novogent draait vanuit een Docker-image. Werk de image bij op de plek waar je die host om nieuwe versies te krijgen.",
      noService:
        "Deze server heeft geen achtergrondservice en kan zichzelf dus niet opnieuw starten. Voer novogent update uit op de server om nieuwe versies te krijgen.",
      development: "Dit is een ontwikkelversie. Nieuwe versies komen mee met de code.",
      workspace:
        "De eerste werkruimte op deze server regelt de updates voor alle werkruimtes. Open de instellingen van die werkruimte om de updates te bekijken.",
    },
    notes: "Wat er verandert",
    install: "Nu installeren",
    postpone: "Een dag uitstellen",
    installHint:
      "Tijdens het installeren is Novogent een paar minuten niet bereikbaar. Je Bots werken gewoon door.",
    failedAction: "Dat is niet gelukt. Op de pagina zie je nu hoe het ervoor staat.",
    running: {
      starting: "Novogent {{version}} installeren. Voorbereiden…",
      downloading: "Novogent {{version}} installeren. Downloaden…",
      checking: "Novogent {{version}} installeren. Download controleren…",
      installing:
        "Novogent {{version}} installeren. Novogent is zo een paar minuten niet bereikbaar…",
    },
    lastDone: "Novogent {{version}} is geïnstalleerd op {{time}}.",
    lastFailed: "Op {{time}} is het niet gelukt om Novogent {{version}} te installeren. {{why}}",
    why: {
      busy: "Er liep al een back-up of een andere wijziging. Novogent probeert het opnieuw.",
      download: "De download is niet afgerond.",
      refused: "De download was niet de ondertekende versie en is daarom niet gebruikt.",
      hermes: "De versie van Hermes is te oud.",
      update: "De vorige versie draait nog.",
      interrupted: "De installatie is onderbroken. De vorige versie draait nog.",
    },
    automatic: "Beveiligingsupdates automatisch installeren",
    automaticHint:
      "Je krijgt voor en na elke update een bericht. Andere updates wachten tot je ze zelf installeert.",
    automaticFailed: "Wijzigen is niet gelukt. Probeer het opnieuw.",
    tell: {
      willTitle: "Novogent {{version}} lost een beveiligingsprobleem op",
      willBody:
        "De update wordt vanzelf geïnstalleerd na {{from}}, zodra je Bots klaar zijn met hun werk, en uiterlijk op {{latest}}. Uitstellen kan bij Instellingen > Server.\n\n{{notes}}",
      newTitle: "Novogent {{version}} is uit",
      newBody:
        "Installeer de nieuwe versie bij Instellingen > Server wanneer het je uitkomt.\n\n{{notes}}",
      needsTitle: "Novogent {{version}} lost een beveiligingsprobleem op en wacht op jou",
      needs: {
        hermes:
          "Hiervoor is Hermes {{hermes}} of nieuwer nodig. Een update van Hermes kun je niet ongedaan maken. Werk daarom eerst zelf Hermes bij en installeer daarna Novogent, allebei bij Instellingen > Server.",
        shared:
          "Een andere Novogent op deze computer gebruikt dezelfde Hermes. Daarom wordt deze versie niet vanzelf geïnstalleerd. Kies een goed moment en installeer die bij Instellingen > Server.",
        off: "Automatisch installeren staat uit. Installeer de update bij Instellingen > Server.",
        container:
          "Deze Novogent draait vanuit een Docker-image. Werk de image bij op de plek waar je die host.",
        noService: "Voer novogent update uit op de server om de update te installeren.",
      },
      doneTitle: "Novogent {{version}} is geïnstalleerd",
      doneBody: "Deze versie vervangt {{from}}. Alles draait weer.",
      failedTitle: "Novogent {{version}} installeren is niet gelukt",
      failedBody:
        "Versie {{from}} draait nog en Novogent probeert het niet vanzelf opnieuw. Bij Instellingen > Server zie je wat er is gebeurd.",
      failedAgain:
        "Versie {{from}} draait nog. Novogent probeert het vanzelf opnieuw. Bij Instellingen > Server zie je wat er is gebeurd.",
      quietTitle: "Novogent mist misschien updates",
      quietBody:
        "Deze server heeft al lang geen nieuw bericht over updates gezien. Bij Instellingen > Server zie je waarom.",
    },
  },
  hermesUpdate: {
    start: "Bijwerken",
    startUntested: "Toch bijwerken",
    untested: "Hermes {{version}} is uit, maar nog niet getest met deze Novogent",
    untestedAny:
      "Er is een nieuwere versie van Hermes, maar die is nog niet getest met deze Novogent",
    untestedHint:
      "De geteste versie komt mee met een update van Novogent. Werk je Hermes nu bij, dan werken delen van Novogent misschien niet meer, en Novogent kan de oude Hermes niet terugzetten.",
    ahead: "Hermes {{version}} is nieuwer dan de versies waarmee deze Novogent is getest",
    aheadFine:
      "Alles wat Novogent van Hermes gebruikt, is er nog. Of Hermes zich anders gedraagt, zie je hier niet.",
    aheadUnknown: "Novogent kon niet controleren of alles wat het van Hermes gebruikt er nog is.",
    aheadAffected:
      "Deze onderdelen werken misschien niet totdat Novogent is bijgewerkt: {{parts}}. Hermes biedt iets wat ze gebruiken niet meer aan.",
    part: {
      connection: "de verbinding met Hermes",
      plugin: "de plugin van Novogent in Hermes",
      chat: "chat",
      bots: "Bots",
      groups: "groepen",
      models: "modellen en accounts",
      connections: "koppelingen",
      passwords: "wachtwoorden en sleutels",
      abilities: "mogelijkheden",
      tasks: "taken",
      routines: "routines",
      memory: "geheugen",
      files: "bestanden",
      messaging: "berichtenapps",
      computer: "de computer van de Bots",
      voice: "spraak",
      apps: "apps",
      settings: "serverinstellingen",
    },
    starting: "Update starten…",
    waiting: "Wachten op het werk van {{names}}. Tot dat klaar is, verandert Hermes niets.",
    waitingAnyone: "Wachten op werk dat nog loopt. Tot dat klaar is, verandert Hermes niets.",
    waitLeft_one:
      "Duurt het werk langer dan {{count}} minuut, dan stopt de update zonder iets te veranderen.",
    waitLeft_other:
      "Duurt het werk langer dan {{count}} minuten, dan stopt de update zonder iets te veranderen.",
    stopWork: "Werk stoppen en nu bijwerken",
    cancel: "Update annuleren",
    cancelling: "Update annuleren…",
    updating: "Hermes bijwerken…",
    fitting: "Hermes is bijgewerkt. Novogent maakt zich klaar om de nieuwe versie te gebruiken…",
    steps: "Stappen van Hermes",
    passed: "Die keuze is er niet meer.",
    restarting: "De nieuwe Hermes is geïnstalleerd. Novogent start opnieuw om die te gebruiken…",
    restartingVersion:
      "Hermes {{version}} is geïnstalleerd. Novogent start opnieuw om die versie te gebruiken…",
    done: "De nieuwe Hermes is klaar voor gebruik en je Bots zijn weer bereikbaar.",
    doneVersion: "Hermes {{version}} is klaar voor gebruik en je Bots zijn weer bereikbaar.",
    note: "Hermes heeft nog één ding voor je:",
    notReached:
      "Hermes is bijgewerkt, maar nog niet bereikbaar. Herstel de verbinding om Hermes weer te gebruiken.",
    failed: "De update is niet afgerond. Herstel de verbinding als een Bot niet antwoordt.",
    refused: "Hermes heeft de update niet gestart.",
    lost: "Novogent kan de update niet meer volgen. Kijk over een paar minuten nog eens en herstel de verbinding als een Bot niet antwoordt.",
    cancelled: "De update is geannuleerd. Er is niets veranderd.",
    notInstalled:
      "Deze server draait niet vanuit een installatie die Novogent kan bijwerken. Werk Hermes bij op de plek waar Hermes is geïnstalleerd.",
    elsewhere:
      "Deze Hermes werk je niet hier bij, maar samen met de omgeving waarin die draait, zoals de containerimage.",
    hermesSays: "Melding van Hermes",
  },
  whatsNew: {
    title: "Wat is er nieuw",
    heading: "Nieuw in Novogent {{version}}",
    intro: "Novogent is bijgewerkt. Dit is er nieuw.",
    row: "Wat is er nieuw",
    rowHint: "Wat er in deze versie van Novogent is bijgekomen",
    done: "Begrepen",
    open: "Openen",
    notes: {
      makingBot: {
        title: "Zie hoe een nieuwe Bot wordt klaargezet",
        body: "Terwijl Hermes een nieuwe Bot instelt, zie je op de pagina van de Bot elke stap die klaar is. Je kunt gerust weggaan: de Bot komt er toch.",
      },
      languageLook: {
        title: "Vanaf het begin je eigen taal en thema",
        body: "Wie nieuw is, kiest eerst de taal en het thema voor het eigen apparaat. De taal van het apparaat staat al klaar, en anders Engels.",
      },
      securityUpdates: {
        title: "Beveiligingsupdates gaan vanzelf",
        body: "Novogent installeert de eigen beveiligingsupdates nu zelf en laat dat de eigenaar weten. Waar dat niet kan, zoals in Docker, ziet de eigenaar een melding met wat er moet gebeuren. De eigenaar kan dit uitzetten bij Instellingen > Server.",
      },
      botsCall: {
        title: "Bots kunnen je bellen",
        body: "Een Bot kan je in Novogent bellen als je daarom hebt gevraagd of als er iets belangrijks is. Je kiest zelf welke Bots mogen bellen en wanneer.",
      },
      setupInChat: {
        title: "Instellen door te chatten met een Bot",
        body: "In de chat helpt de hoofdbot de eigenaar stap voor stap met het instellen van Novogent. Na een akkoord doet de Bot het meeste zelf.",
      },
      designedCards: {
        title: "Mooiere kaarten van je Bots",
        body: "Wat een Bot in een antwoord tekent, staat nu op een kaart met ruimte langs de randen en met eigen lettertypen en pictogrammen. Bots beginnen met vijftien kant-en-klare ontwerpen en krijgen het te horen als tekst slecht leesbaar was of buiten de kaart viel.",
      },
      cardsEverywhere: {
        title: "Getekende kaarten laden zonder hulp van buiten",
        body: "Een kaart die een Bot tekent, wacht niet meer op lettertypen of stijlen van een andere site. Je ziet de kaart ook als je Novogent opent op een adres zonder https.",
      },
      repliesStay: {
        title: "Antwoorden blijven staan",
        body: "Begint de Bot meteen aan een volgend antwoord, dan blijft het vorige gewoon staan. Ook een pagina die je daaruit op volledig scherm hebt geopend, sluit niet meer.",
      },
      onAMac: {
        title: "Getest op een Mac",
        body: "Novogent heeft nu op een Mac met Apple silicon gedraaid: de desktopapp, de server op de achtergrond, de updates en Cloudflare Tunnel.",
      },
      pullToRefresh: {
        title: "Omlaag trekken om te vernieuwen",
        body: "Heb je de app op het beginscherm van je telefoon gezet, trek een pagina dan vanaf de bovenkant omlaag om de nieuwste versie te laden.",
      },
      pagesAfterUpdate: {
        title: "Pagina’s werken door na een update",
        body: "Een pagina die nog openstond van vóór een update, laadt de nieuwe versie vanzelf, in plaats van een fout te geven.",
      },
      memoryCap: {
        title: "Geheugen werkt met meer modellen",
        body: "Het geheugen vraagt elk model nu om een antwoord op de manier die bij dat model past. Zo kunnen ook modellen als DeepSeek uit gesprekken halen wat er te leren valt.",
      },
      notePlaces: {
        title: "Meldingen openen de juiste plek",
        body: "Een antwoord van een Bot opent de chat precies bij dat antwoord, ook in de app op het beginscherm van je telefoon. Een verzoek om een computer over te nemen opent dat verzoek.",
      },
      memoryFormat: {
        title: "Geheugen leert met meer modellen",
        body: "Weigert een model de vorm waarin het geheugen een antwoord vraagt, dan antwoordt het nu zonder die vorm. Zo blijft bewaard wat er uit gesprekken te leren valt.",
      },
      liveChat: {
        title: "Antwoorden die je kunt volgen",
        body: "Je ziet een antwoord terwijl de Bot het schrijft, ook op je telefoon. Een bewerkt bericht zie je meteen, en de tekst in de stappen van een Bot kun je kopiëren.",
      },
      pauseAll: {
        title: "Alles pauzeren",
        body: "Eén schakelaar zet alle Bots stil: routines en nieuwe beurten wachten tot iemand ze hervat, en werk dat al loopt wordt afgemaakt.",
      },
      forYou: {
        title: "Voor jou als lijst",
        body: "Wat op je wacht, staat in één lijst, met het nieuwste bovenaan. Elk item gaat ernaast open. Daar antwoord je, en je kunt het ook weer ongedaan maken.",
      },
      views: {
        title: "Weergaven voor de gegevens van een Bot",
        body: "Bots kunnen een opgeslagen weergave opnieuw gebruiken om resultaten in antwoorden te tonen. Open Weergaven om de weergaven in je werkruimte te bekijken of te verwijderen.",
      },
      calls: {
        title: "Oproepen die meteen meeluisteren",
        body: "In een oproep word je gehoord terwijl je praat. Je krijgt antwoord in je eigen taal, en dat begint al terwijl de rest van het geluid nog wordt gemaakt.",
      },
      planBudget: {
        title: "Wat er over is van een abonnement",
        body: "Werkt een Bot op een abonnement, dan zie je op de pagina Budget hoeveel daarvan over is.",
      },
      restoreBackup: {
        title: "Een back-up terugzetten in de app",
        body: "Jij of een Bot kan de werkruimte op de pagina Back-ups terugzetten uit een back-up.",
      },
      usageHistory: {
        title: "Gebruiksoverzicht",
        body: "Wat de Bots hebben gekost en hoeveel tokens ze hebben gebruikt, per dienst, model en Bot, over 7, 30 of 90 dagen.",
      },
      pageLinks: {
        title: "Links naar de juiste pagina",
        body: "Wijst een Bot je op een instelling, dan opent de link die pagina in de app. Staat de link alleen, dan zie je een kaart.",
      },
      reviews: {
        title: "Opties van een Bot één voor één beoordelen",
        body: "Vraagt een Bot je om opties te beoordelen, dan kun je elke optie goedkeuren, met een opmerking laten aanpassen of overslaan. Daarna verstuur je alles tegelijk.",
      },
      tasksLine: {
        title: "Open taken van een Bot boven de chat",
        body: "Een regel boven het berichtveld laat zien wat de Bot nog moet doen. Vandaaruit open je elke taak.",
      },
      learning: {
        title: "Kies hoe een Bot leert",
        body: "Op de geheugenpagina van een Bot zet je zelfstandig leren aan of uit, of laat je de Bot eerst vragen voordat die iets bewaart.",
      },
      filePanel: {
        title: "Bestanden openen naast de chat",
        body: "Een bestand dat een Bot oplevert, opent in het zijpaneel. Zo lees je het zonder het gesprek te verlaten.",
      },
    },
  },
  about: {
    title: "Over Novogent",
    versionRow: "Versie",
    hermes: "Hermes",
    connection: "Verbinding",
    connected: "Verbonden",
    notConnected: "Niet verbonden",
    chats: "Waar je chats staan",
    chatsLine: "In Hermes op deze server.",
    license: "Licentie",
    licenseLine:
      "PolyForm Noncommercial 1.0.0. Voor commercieel gebruik heb je een commerciële licentie van Novogent nodig.",
    diagnostics: "Diagnosebestand downloaden",
    diagnosticsPreparing: "Voorbereiden…",
    diagnosticsFooter:
      "Versies en instellingen voor ondersteuning. Van sleutels zie je alleen of ze zijn ingesteld, en er staan geen berichten, notities of bestanden in. Er wordt niets verstuurd.",
    diagnosticsFailed: "Het diagnosebestand maken is niet gelukt. Probeer het opnieuw.",
  },
};
