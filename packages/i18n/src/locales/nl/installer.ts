import type { Translated } from "../../translation";

export const installer: Translated = {
  common: {
    yes: "ja",
    no: "nee",
    cancelled:
      "Gestopt. De stappen die al klaar zijn, blijven zoals ze zijn. Voer het commando opnieuw uit om verder te gaan.",
    needsAnswer:
      'Geen antwoord op "{{question}}". Voer het commando uit in een terminal of geef het antwoord mee als optie (novogent help).',
  },
  companion: {
    title: "Hermes koppelen aan een bestaande werkruimte",
    origin:
      "Vul het HTTPS-adres van de werkruimte in. Op de server zelf kun je http://127.0.0.1 met de serverpoort gebruiken.",
    name: "Geef de Hermes-installatie op deze computer een naam. Gebruik dezelfde naam als je die later opnieuw koppelt.",
    invalidName:
      "Gebruik 1 tot en met 32 tekens: kleine letters a tot en met z, cijfers of koppeltekens. Begin met een letter of cijfer.",
    invalidOrigin:
      "Vul alleen het adres van de werkruimte in. Een verbinding op afstand vereist HTTPS.",
    secret:
      "Vul de eenmalige koppelcode in. Je vindt die in je werkruimte bij Instellingen > Server.",
    code: "Vul de volledige koppelcode in.",
    restore:
      "Een verloren Hermes-installatie op deze computer terugzetten uit een back-up van de werkruimte?",
    renewCode:
      "Vernieuw bij Instellingen > Server de code van de verloren installatie en vul die hier in. Aan de code is te zien om welke werkruimte het gaat.",
    backupFile: "Vul het volledige pad in naar de .age-back-up van de eigenaar op deze computer.",
    invalidFile: "Vul het volledige pad in naar een bestaand .age-bestand.",
    installation:
      "Kopieer het ID van de verloren installatie bij Instellingen > Server en vul het hier in.",
    invalidInstallation: "Vul het volledige installatie-ID in, met de koppeltekens.",
    restoring: "De gekozen Hermes-installatie terugzetten",
    restoreFailed:
      "Deze installatie terugzetten is niet gelukt. Controleer de back-up, de werkruimte en het installatie-ID. Kies een nieuwe naam als je een andere installatie wilt terugzetten.",
    incomplete:
      "In deze map staan al gegevens. Begin opnieuw met een ongebruikte naam om de back-up terug te zetten.",
    retry:
      "Deze installatie wacht nog op koppeling. Open het installatieprogramma, gebruik dezelfde naam en hetzelfde adres van de werkruimte en vernieuw de code van deze installatie bij Instellingen > Server.",
    foreign: "Deze naam hoort bij een andere werkruimte. Kies een nieuwe naam.",
    busy: "Deze Hermes-installatie wordt al gekoppeld of onderhouden. Wacht tot dat klaar is.",
    protected:
      "In deze map staan aparte Hermes-installaties. Verwijder Novogent zonder de gegevens te verwijderen.",
    options:
      "Voor onderhoud aan deze koppeling hoef je Hermes niet bij te werken en geen gegevens te verwijderen. Laat --hermes en --purge weg.",
    missing:
      "Er is geen gekoppelde installatie met die naam. Controleer de naam of koppel Hermes opnieuw.",
    incompatible:
      "Deze installatie heeft Hermes {{min}} of nieuwer nodig, met de bijbehorende gatewayclient. Controleer welke versie op deze computer is geïnstalleerd.",
    working:
      "Het is niet duidelijk of er nog Bots bezig zijn. Controleer Hermes en wacht tot het lopende werk klaar is.",
    older:
      "Dit pakket is ouder dan de geïnstalleerde versie. Gebruik rollback met dezelfde installatienaam.",
    affected: "Deze wijziging heeft op {{name}} gevolgen voor {{bots}}.",
    maintained: "{{name}} is weer met de werkruimte verbonden, op Novogent {{version}}.",
    removed:
      "De achtergrondservice en de geïnstalleerde versies zijn verwijderd. De Hermes-map, de koppeling en de werkruimte zijn er nog.",
    maintenanceFailed:
      "Het onderhoud is mislukt. Controleer de bestanden van deze installatie en de verbinding met de werkruimte voordat je het opnieuw probeert.",
    recovered:
      "De vorige versie is teruggezet. Voer het commando opnieuw uit om de wijziging nog eens te proberen.",
    recoveryFailed:
      "Het herstel is niet afgerond. Controleer Hermes en de verbinding met de werkruimte en voer repair uit met dezelfde naam.",
    unavailable: "Deze computer kan geen achtergrondservice draaien.",
    pairing: "De werkruimte en de Hermes-installatie controleren",
    failed:
      "De koppeling controleren is niet gelukt. Controleer het adres en vraag de eigenaar van de werkruimte om een nieuwe code.",
    done: "Hermes is gekoppeld. Bij Instellingen > Server zie je hoe het met de toegangscontroles staat.",
  },
  help: {
    companion: "Koppelt een aparte Hermes-installatie aan een bestaande werkruimte",
    usage: "Gebruik: novogent <command> [opties]",
    onboard: "Installeert Novogent op deze computer of voert de installatie opnieuw uit",
    doctor: "Controleert deze computer, Hermes en de installatie zonder iets te wijzigen",
    repair: "Zoekt Hermes opnieuw en verhelpt wat de verbinding met Novogent tegenhoudt",
    status: "Toont de installatie en of die reageert",
    control: "Start of stopt de server (en de tunnel) of start die opnieuw",
    logs: "Toont de uitvoer van de server; -f blijft meelezen, --tunnel toont die van de tunnel",
    update:
      "Installeert deze versie en start opnieuw; werkt eerst Hermes bij als deze versie dat nodig heeft, of met --hermes",
    updateCheck:
      "Probeert de update uit op een kopie van de gegevens en meldt wat er zou gebeuren; de huidige versie blijft zoals die is",
    rollback: "Gaat terug naar de versie die hiervoor was geïnstalleerd",
    connect: "Wijzigt hoe mensen Novogent bereiken",
    quick: "Opent een tijdelijk openbaar adres zonder Cloudflare-account, tot Ctrl+C",
    serve: "Draait de server in deze terminal (de achtergrondservice gebruikt dit)",
    uninstall:
      "Verwijdert de achtergrondservices en de geïnstalleerde versies; --purge verwijdert ook de gegevens",
    backup: "Maakt nu een back-up van de hele installatie, net als een geplande back-up",
    restore:
      "Vervangt de gegevens van deze installatie door een back-up en vraagt om de herstelsleutel",
    options: "Opties:",
    home: "De map van de installatie (standaard ~/.novogent)",
    lang: "De taal van deze meldingen",
    yes: "Niets vragen en bij elke vraag de standaardkeuze nemen",
    access: "Hoe mensen Novogent bereiken, zonder ernaar te vragen",
    memory: "Honcho voor het geheugen wel of niet klaarzetten in Docker, zonder ernaar te vragen",
  },
  system: {
    title: "Deze computer",
    checking: "Deze computer controleren",
    checked: "Computer gecontroleerd",
    lowMemory:
      "Deze computer heeft minder dan 2 GB werkgeheugen. Bots kunnen traag worden of stoppen.",
    lowDisk: "Er is minder dan 5 GB schijfruimte vrij.",
    inContainer:
      "Dit lijkt een container te zijn. In een container is de image van Novogent (deploy/docker) eenvoudiger.",
  },
  node: {
    looking: "Node zoeken om de server van Novogent te draaien",
    hermes: "Node {{version}} van Hermes",
    system: "Node {{version}} op deze computer ({{path}})",
    installing: "Hermes vragen om de eigen Node te installeren",
    installFailed: "Hermes kon de eigen Node niet installeren (exitcode {{code}}).",
    missing:
      "Hermes en deze computer hebben geen Node {{min}} of nieuwer, en Hermes kon die niet installeren.",
  },
  report: {
    os: "{{name}} ({{arch}})",
    memory: "Werkgeheugen: {{free}} GB vrij van {{total}} GB",
    disk: "Schijf: {{free}} GB vrij",
    service: "Achtergrondservices: {{manager}}",
    serviceNone:
      "Geen beheerder voor achtergrondservices; Novogent draait alleen zolang er een terminal openstaat",
    linger:
      "Achtergrondservices van {{user}} stoppen bij het uitloggen. Voer dit één keer uit om Novogent te laten doordraaien: sudo loginctl enable-linger {{user}}",
    container: "Draait in een container",
    root: "Draait als root. Een gewoon account is veiliger voor Bots.",
    tools: "Gevonden: {{tools}}",
    hermesNone: "Geen Hermes op deze computer",
    hermesBroken: "werkt niet: {{error}}",
    hermesMethod: "geïnstalleerd met {{method}} in {{dir}}",
    hermesOld: "ouder dan {{min}}, de oudste Hermes waarmee Novogent werkt",
    hermesNoClient: "deze Hermes heeft geen gatewayclient voor Node; werk Hermes bij",
    hermesDesktop: "De desktopapp van Hermes is geïnstalleerd: {{path}}",
    hermesContainer: "Er draait een Hermes-container: {{name}}",
    homeMissing: "{{path}} bestaat nog niet",
    home: "{{path}}",
    homeProfiles_one: "{{count}} agent: {{names}}",
    homeProfiles_other: "{{count}} agents: {{names}}",
    homeModel: "Model: {{model}} ({{provider}})",
    homeNoModel: "Nog geen model gekozen",
    homeGatewayUp: "Gateway draait (v{{version}})",
    homeGatewayDown: "Gateway draait niet",
    homePluginOn: "De plugin van Novogent staat aan ({{target}})",
    homePluginOff: "De plugin van Novogent is gekoppeld, maar staat uit ({{target}})",
    homeBotMode: "Hier staan al Bots van Novogent",
  },
  hermes: {
    title: "Hermes",
    looking: "Hermes zoeken",
    shared:
      "Gestopt, omdat een wijziging aan Hermes het werk op {{names}} kan onderbreken. Ga eerst na welke installaties dezelfde Hermes gebruiken voordat je die bijwerkt of herstelt.",
    unknown: "een onbekende installatie op deze computer",
    found_one: "{{count}} Hermes-installatie gevonden",
    found_other: "{{count}} Hermes-installaties gevonden",
    oldQuestion: "Hermes {{version}} is ouder dan {{min}}. Wat wil je doen?",
    update: "Deze Hermes bijwerken",
    install: "Een nieuwe Hermes installeren met het officiële installatieprogramma",
    stop: "Hier stoppen",
    stopHint: "Installeer Hermes zelf en voer dit opnieuw uit",
    missingQuestion:
      "Op deze computer staat geen Hermes die Novogent kan gebruiken. Nu installeren?",
    namedBroken:
      "De Hermes die voor Novogent is gekozen, werkt niet ({{bin}}: {{problem}}). Er is niets gewijzigd. Herstel die Hermes of kies een andere en voer dit opnieuw uit.",
    namedNoClient:
      "De Hermes die voor Novogent is gekozen ({{bin}}), heeft geen gatewayclient voor Novogent. Er is niets gewijzigd. Werk die Hermes bij of kies een andere en voer dit opnieuw uit.",
    stopped: "Gestopt. Installeer Hermes ({{url}}) en voer novogent onboard opnieuw uit.",
    stopped_app:
      "Gestopt. Installeer Hermes ({{url}}) en installeer Novogent opnieuw op deze computer.",
    updating: "Hermes bijwerken met het eigen updateprogramma",
    updateFailed: "De update van Hermes is geëindigd met code {{code}}.",
    installing: "Het installatieprogramma van Hermes uitvoeren ({{url}})",
    installFailed: "Het installatieprogramma van Hermes is geëindigd met code {{code}}.",
    installed: "Hermes geïnstalleerd",
    notSettled:
      "Ook na installeren en bijwerken is er geen Hermes die Novogent kan gebruiken. Kijk met novogent doctor wat er aan de hand is.",
    notSettled_app:
      "Ook na installeren en bijwerken is er geen Hermes die Novogent kan gebruiken. Kies in het menu Novogent op deze computer > Deze computer controleren.",
    preparing: "Hermes voor de werkruimte klaarzetten",
    prepared: "Hermes staat klaar",
  },
  home: {
    title: "Hermes-mappen",
    question: "Waar moeten de Bots van de werkruimte staan?",
    separate: "In een eigen Hermes-map (aanbevolen)",
    separateHint: "{{path}}; je eigen Hermes blijft zoals die is",
    existing: "In je eigen Hermes",
    existingHint_one: "{{path}}; de {{count}} agent daarin wordt een Bot",
    existingHint_other: "{{path}}; de {{count}} agents daarin worden Bots",
    existingNew: "{{path}}, wordt nu gemaakt",
    sharedGateway: "De gateway van je Hermes draait al; Novogent gebruikt die ook.",
  },
  workspace: {
    question: "Map voor de bestanden en projecten van de Bots",
    absolute: "Geef een volledig pad op, dat begint met / of op Windows met een stationsletter.",
    inRepository:
      "{{repository}} is een git-repository. Bots die daarin werken, zouden die als hun eigen project zien.",
  },
  port: {
    invalid: "{{port}} is geen poortnummer (1 tot en met 65535).",
    moved: "Poort {{from}} is bezet; Novogent gebruikt {{to}}.",
    busy: "Een ander programma gebruikt poort {{port}}.",
  },
  access: {
    question: "Hoe gaan mensen Novogent bereiken?",
    addressUsed: "Een andere werkruimte gebruikt dit adres al. Kies een andere hostnaam.",
    invalidHostname: "Geef een hostnaam op zoals novogent.example.com, zonder https://.",
    local: {
      label: "Alleen deze computer",
      hint: "http://localhost; toegang van elders voeg je later toe bij Instellingen > Toegang op afstand of met novogent connect",
      hint_app:
        "http://localhost; toegang van elders voeg je later toe in het menu bij Novogent op deze computer",
    },
    lan: {
      label: "Lokaal netwerk",
      hint: "Telefoons op hetzelfde netwerk openen {{address}}",
      none: "Deze computer heeft geen adres op een lokaal netwerk.",
      passkeys:
        "Browsers staan toegangssleutels en meldingen alleen toe via HTTPS of op localhost. Log op een lokaal netwerkadres in met een wachtwoord.",
    },
    cloudflare: {
      label: "Cloudflare Tunnel (aanbevolen voor toegang van elders)",
      hint: "Een vast https-adres op je eigen domein, zonder open poort; je hebt een Cloudflare-account met dat domein nodig",
      hostname: "Adres op je domein",
      downloading: "cloudflared downloaden",
      downloaded: "cloudflared gedownload",
      needsLogin:
        "Inloggen bij Cloudflare gaat via een browser. Voer novogent connect uit in een terminal of kies de optie met een token (cloudflare-token).",
      loginNote:
        "In de browser opent een pagina van Cloudflare: log in, kies het domein en geef toestemming. Opent er geen browser, open dan de link die cloudflared toont.",
      loginFailed: "Het inloggen bij Cloudflare is niet afgerond.",
      downloadFailed: "cloudflared downloaden is niet gelukt.",
      creating: "De tunnel instellen",
      tunnelFailed: "De tunnel instellen is niet gelukt.",
      routing: "Het adres naar de tunnel laten verwijzen",
      recordExists:
        "{{host}} verwijst al ergens naar. In plaats daarvan naar deze tunnel laten wijzen?",
      routeFailed: "Het DNS-record maken is niet gelukt.",
    },
    cloudflareToken: {
      label: "Cloudflare Tunnel met een token",
      hint: "Maak de tunnel in het dashboard van Cloudflare en plak de token; hier is geen browser voor nodig",
      steps:
        "1. In het dashboard van Cloudflare: Zero Trust > Networks > Tunnels > Create a tunnel (Cloudflared).\n2. Voeg een public hostname toe en vul als service {{service}} in\n3. Kopieer de token uit het installatiecommando dat je daar ziet (de lange tekst na --token).",
      token: "Tunneltoken",
      invalid: "Dat lijkt geen tunneltoken.",
    },
    tailscale: {
      label: "Tailscale (privénetwerk)",
      ready: "Je apparaten op het tailnet openen https://{{name}}",
      stopped: "Tailscale is geïnstalleerd, maar niet verbonden. Voer eerst tailscale up uit.",
      missing: "Tailscale is niet geïnstalleerd (tailscale.com/download).",
      serving: "Het tailnet-adres aanzetten",
      serveFailed:
        "tailscale serve is mislukt. Misschien moet je HTTPS nog aanzetten voor het tailnet in de admin console van Tailscale. Zonder sudo moet je ook één keer dit uitvoeren: sudo tailscale set --operator=$USER",
    },
    proxy: {
      address:
        "Het IP-adres van de proxy (alleen die proxy mag Novogent vertellen wie de bezoeker is)",
      invalidAddress: "Geef een IP-adres op, zoals 192.168.1.10.",
      label: "Mijn eigen domein en reverse proxy",
      hint: "Caddy, nginx, Traefik of een andere proxy vóór deze computer",
      url: "Het adres dat mensen openen",
      invalid: "Geef een volledig adres op, zoals https://novogent.example.com.",
      remote:
        "Draait de proxy op een andere computer? Dan luistert Novogent op het netwerk en niet alleen op deze computer.",
      snippet: "Proxy-instellingen (ook opgeslagen in {{folder}})",
    },
  },
  app: {
    installing: "Novogent installeren",
    installed: "Novogent {{folder}} geïnstalleerd",
  },
  plugin: {
    enabling: "De Hermes-plugin van Novogent aanzetten",
    enabled: "Plugin staat aan",
    keptFolder: "Pluginmap niet gewijzigd",
    keptFolderNote:
      "Hermes heeft al een eigen map plugins/novogent, dus die is niet gewijzigd. Verwijder die map en voer dit opnieuw uit om de plugin van deze versie te gebruiken.",
    reloading: "De nieuwe plugin in Hermes laden",
    reloaded_one: "Hermes gebruikt de nieuwe plugin voor {{count}} Bot",
    reloaded_other: "Hermes gebruikt de nieuwe plugin voor {{count}} Bots",
    noGateway: "De gateway van Hermes draait niet; die laadt de nieuwe plugin bij het starten",
    notReloaded: "Hermes gebruikt nog de vorige plugin",
    reloadFailed:
      "Hermes gebruikt voor {{bots}} de vorige plugin tot de gateway opnieuw is gestart (hermes gateway restart).",
    reloadFailed_app:
      "Hermes gebruikt voor {{bots}} de vorige plugin tot de gateway opnieuw is gestart, bijvoorbeeld als je deze computer opnieuw start.",
  },
  gateway: {
    installing: "De gateway van Hermes instellen als achtergrondservice",
    installed: "Achtergrondservice voor de gateway van Hermes staat klaar",
    failed:
      "De gateway van Hermes instellen als achtergrondservice is niet gelukt; de server van Novogent start de gateway zodra dat nodig is",
    stopping: "De gateway van Hermes stoppen voor de Bots van Novogent",
    stopped: "Gateway van Hermes gestopt",
    notStopped: "De gateway van Hermes is niet gestopt; de Bots daarop werken door tot die stopt",
    checking: "Controleren of Novogent Hermes bereikt",
    reachable: "Novogent bereikt Hermes",
    unreachable: "Novogent kan Hermes niet bereiken",
    reasonTitle: "Melding van Hermes",
    repairLater:
      "De Bots kunnen pas antwoorden als Novogent Hermes bereikt. Is de oorzaak hierboven opgelost, dan controleert en herstelt novogent repair de verbinding.",
    repairLater_app:
      "De Bots kunnen pas antwoorden als Novogent Hermes bereikt. Is de oorzaak hierboven opgelost, kies dan in het menu Novogent op deze computer > Verbinding met Hermes herstellen.",
  },
  service: {
    installing: "De achtergrondservice instellen",
    installed: "Achtergrondservice staat klaar ({{manager}})",
    starting: "Novogent starten",
    started: "Novogent gestart",
    unavailable:
      "Deze computer heeft geen beheerder voor achtergrondservices; start Novogent zelf.",
    linger:
      "Achtergrondservices van {{user}} stoppen bij het uitloggen. Voer dit één keer uit om Novogent te laten doordraaien: sudo loginctl enable-linger {{user}}",
    lingerOn: "Novogent blijft draaien nadat je bent uitgelogd",
    runYourself: "Start Novogent met",
  },
  health: {
    waiting: "Wachten tot de server antwoordt",
    up: "De server antwoordt (v{{version}})",
    timeout: "De server heeft niet binnen 90 seconden geantwoord",
    failed: "Novogent is niet gestart.",
    logsTitle: "Bekijk de oorzaak met",
  },
  done: {
    title: "Novogent staat klaar",
    open: "Open {{url}}",
    addresses: "Ook bereikbaar op:",
    ownerLink:
      "Maak met deze link het account van de eigenaar aan; de installatiecode zit er al in:",
    ownerCode: "Installatiecode, als je het adres zelf typt: {{code}}",
    model:
      "Daarna vraagt de app om een account voor een model en wacht de eerste Bot in de chat op je.",
    connectLater: "Novogent bereiken vanaf een telefoon of van elders: novogent connect",
    outro: "Klaar.",
  },
  onboard: {
    title: "Novogent {{version}}",
    again:
      "Novogent {{version}} is al geïnstalleerd in {{home}}. De gegevens van de werkruimte blijven bewaard en alleen wat jij kiest, wordt gewijzigd.",
    applying: "Installeren",
    stopped: "De installatie is gestopt.",
  },
  doctor: {
    title: "Controle van Novogent",
    noInstall: "Novogent is nog niet geïnstalleerd in {{home}} (novogent onboard).",
    noInstall_app: "Novogent is nog niet geïnstalleerd in {{home}}.",
    done: "De controle is klaar; er is niets gewijzigd.",
  },
  status: {
    title: "Installatie",
    version: "Versie {{version}} ({{root}})",
    address: "Adres: {{url}}",
    access: "Bereikbaar via: {{kind}}",
    workspace: "Werkmap: {{path}}",
    hermes: "Hermes: {{bin}}, map {{home}}",
    server: "Achtergrondservice van de server: {{state}}",
    tunnel: "Achtergrondservice van de tunnel: {{state}}",
    noService: "Geen achtergrondservice; met de hand gestart",
    up: "Antwoordt (v{{version}})",
    down: "Antwoordt niet",
    ownerLink: "Account van de eigenaar aanmaken (tot het eerste account er is): {{link}}",
    memory: "Geheugen (Honcho): {{url}}, {{state}}",
    memoryUp: "draait",
    memoryDown: "gestopt",
    memoryUnknown: "Docker antwoordt niet",
    kinds: {
      local: "alleen deze computer",
      lan: "lokaal netwerk",
      cloudflare: "Cloudflare Tunnel",
      "cloudflare-token": "Cloudflare Tunnel met een token",
      tailscale: "Tailscale",
      proxy: "eigen domein en reverse proxy",
    },
  },
  manage: {
    notInstalled: "Novogent is niet geïnstalleerd in {{home}} (novogent onboard).",
    notInstalled_app: "Novogent is niet geïnstalleerd in {{home}}.",
    noService: "Deze installatie heeft geen achtergrondservice; start Novogent met novogent serve.",
    noService_app:
      "Deze installatie draait zonder achtergrondservice, dus de app kan Novogent niet starten of stoppen.",
    started: "Gestart",
    stopped: "Gestopt",
    restarted: "Opnieuw gestart",
    restartYourself: "Start novogent serve opnieuw om de nieuwe versie te gebruiken.",
    restartYourself_app:
      "Start Novogent opnieuw op de plek waar het draait om de nieuwe versie te gebruiken.",
  },
  memory: {
    ask: "Geheugen instellen op deze computer? Novogent downloadt nu Honcho, de dienst voor het geheugen, in Docker en start die zodra je in de app de modellen voor het geheugen kiest.",
    preparing: "Honcho voor het geheugen downloaden (de eerste keer duurt dit een paar minuten)",
    prepared: "Honcho voor het geheugen is gedownload",
    turnOn:
      "Wil je het geheugen aanzetten, kies dan in de app bij Instellingen > Geheugen de modellen en daarna Geheugen instellen.",
    elsewhere:
      "Het geheugen werkt met Honcho. Op Linux en macOS stelt Novogent dat zelf in; hier koppel je in de app bij Instellingen > Geheugen een Honcho die je zelf draait.",
    docker: {
      missing:
        "Het geheugen werkt met Honcho in Docker, en dat staat niet op deze computer. Installeer Docker met Compose en stel het geheugen in de app in bij Instellingen > Geheugen.",
      stopped:
        "Het geheugen werkt met Honcho in Docker, en Docker draait niet. Start Docker en stel het geheugen in de app in bij Instellingen > Geheugen.",
      denied:
        "Het geheugen werkt met Honcho in Docker, en Docker weigert dit computeraccount. Voeg het account toe aan de groep docker en stel het geheugen in de app in bij Instellingen > Geheugen.",
    },
    problems: {
      unsupported: "Novogent stelt Honcho voor het geheugen alleen op Linux en macOS zelf in.",
      noDocker: "Docker met Compose ontbreekt.",
      dockerStopped: "Docker draait niet.",
      dockerDenied: "Docker weigert dit computeraccount.",
      portsBusy:
        "Een ander programma gebruikt de poorten die Honcho voor het geheugen nodig heeft.",
      download:
        "Honcho voor het geheugen downloaden is niet gelukt; probeer het opnieuw in de app bij Instellingen > Geheugen.",
      start: "Honcho voor het geheugen is niet gestart.",
      timeout: "Honcho voor het geheugen heeft niet op tijd geantwoord.",
      database: "De database van het geheugen lezen of schrijven is niet gelukt.",
    },
    failed:
      "Honcho voor het geheugen klaarzetten is niet gelukt; probeer het opnieuw in de app bij Instellingen > Geheugen.",
    updating: "Honcho voor het geheugen bijwerken",
    updated: "Honcho voor het geheugen is up-to-date",
    updateFailed: "Honcho voor het geheugen is niet bijgewerkt",
    updateFailedNote:
      "Honcho voor het geheugen blijft op de vorige versie draaien. Controleer of Docker draait en werk opnieuw bij.",
  },
  update: {
    title: "Novogent bijwerken",
    done: "Bijgewerkt.",
    same: "Deze build van Novogent {{version}} draait al.",
    older:
      "Dit pakket bevat {{version}}, ouder dan de geïnstalleerde {{installed}}. Met novogent rollback ga je terug naar een eerdere versie.",
    older_app:
      "Deze app bevat {{version}}, ouder dan de geïnstalleerde {{installed}}. Wil je terug naar een eerdere versie, kies dan in het menu Novogent op deze computer > Terug naar de vorige versie.",
    busy: "Er wordt een back-up gemaakt of teruggezet. Werk bij zodra dat klaar is.",
    checkTitle: "De update naar Novogent {{version}} controleren",
    checkInstalled: "De pakketten van de nieuwe versie zijn te installeren",
    checkBefore: "Voordat je bijwerkt",
    checkOneWay:
      "Deze update geeft Bots een nieuwe identiteit. Is de update eenmaal gelukt, dan kan novogent rollback die niet meer ongedaan maken. Maak eerst een kopie van de schijf van deze computer.",
    checkHermes:
      "De update werkt ook Hermes bij naar de nieuwste versie. Dat kan niet worden teruggedraaid.",
    checkUntried:
      "Of de nieuwe versie start, kan deze controle niet uitproberen. Start die niet, dan zet de update deze versie terug.",
    checkDone:
      "De update werkt zonder problemen op een kopie van je gegevens. Er is niets gewijzigd: Novogent {{version}} is blijven draaien. Voer novogent update uit om de update te installeren.",
    checkFailed:
      "De update zou hier stoppen. Er is niets gewijzigd: Novogent {{version}} is blijven draaien.",
    diskFilled:
      "De schijf raakte vol tijdens het bewaren van de database van het geheugen. Maak ruimte vrij en werk opnieuw bij.",
    noRoom: "De update heeft {{needed}} vrije ruimte op deze schijf nodig, en er is {{free}} vrij.",
    hermesNeeded:
      "Deze versie heeft Hermes {{min}} of nieuwer nodig, en {{version}} is geïnstalleerd. Hermes wordt bijgewerkt zodra de nieuwe versie is uitgeprobeerd op een kopie van je gegevens.",
    hermesOld:
      "Hermes staat nog op {{version}}, en deze versie van Novogent heeft {{min}} of nieuwer nodig. Novogent is niet gewijzigd. Werk eerst Hermes bij en daarna Novogent opnieuw.",
    hermesUntested:
      "Deze versie van Novogent is nog niet getest met Hermes {{version}}; de nieuwste geteste versie is {{tested}}. Bij Instellingen > Server zie je of dat gevolgen heeft voor een onderdeel van Novogent.",
    stopping: "De server stoppen",
    stopped: "Server gestopt",
    saving: "De huidige database bewaren",
    saved: "Database bewaard in {{file}}",
    savingMemory: "De database van het geheugen bewaren",
    memorySaved: "Database van het geheugen bewaard in {{file}}",
    memoryNotSaved:
      "De database van het geheugen bewaren is niet gelukt, dus het geheugen houdt deze keer de huidige versie.",
    memoryKept:
      "Het geheugen houdt de huidige versie, omdat het niet is gelukt om eerst de database te bewaren.",
    trying: "De databasewijzigingen van de nieuwe versie uitproberen op een kopie",
    tried_one: "{{count}} databasewijziging werkt zonder problemen",
    tried_other: "{{count}} databasewijzigingen werken zonder problemen",
    noChanges: "Deze versie wijzigt niets in de database",
    transferring: "De ID’s van de Bots en de gegevens van de werkruimte controleren",
    transferred: "Gegevens van de werkruimte en koppelingen van de Bots gecontroleerd",
    incompatible:
      "Deze versie kan niet alle werkruimtes openen. Kies een versie die ze ondersteunt.",
    protected:
      "Deze installatie bevat nog andere werkruimtes. Verwijder Novogent zonder hun gegevens te verwijderen.",
    savedTransfer:
      "Er is al een eerdere database voor deze versie. De herstelbestanden daarvan zijn bewaard.",
    uncertain:
      "Een deel van de gegevens is niet te controleren. Gebruik de oorspronkelijke Hermes-installatie, de geschiedenis van de Bots en de oorspronkelijke werkruimte.",
    unverified: {
      home: "{{subject}} is niet meer zoals bij het instellen van deze installatie. Zet de oorspronkelijke Hermes-map, de link naar de plugin en de werkmap terug en werk opnieuw bij.",
      renamed:
        "De Bot {{subject}} had eerder een andere naam. Daarom zijn de oudere gegevens niet te onderscheiden van die van een andere Bot.",
      older:
        "{{subject}} is ouder dan de Bot met die naam en hoort dus misschien bij een eerdere Bot. Ook een gekopieerde of teruggezette Hermes-map lijkt nieuwer dan de gegevens die erbij horen.",
      history:
        "De acties die voor de Bot {{subject}} zijn vastgelegd, staan in de geschiedenis van een andere Bot en horen dus misschien bij die Bot.",
      folder: "{{subject}} is een link. Zet de map zelf op die plek en werk opnieuw bij.",
      database: "De database is niet door een uitgebrachte versie geschreven ({{subject}}).",
      record: "Dit item lezen is niet gelukt: {{subject}}.",
      changed: "{{subject}} is gewijzigd terwijl de update bezig was. Werk opnieuw bij.",
    },
    deletedBots:
      "De gegevens en bestanden van verwijderde Bots zijn onder hun eigen identiteit bewaard: {{names}}.",
    severalPeople:
      "Iedereen heeft nu eigen chats. De chats tot nu toe blijven bij de eerste eigenaar, en elk ander account mag met elke Bot praten en die werk geven. Je kunt dit wijzigen bij Instellingen > Mensen.",
    unclaimed_one:
      "Van {{count}} routine of kaart is niet te zien wie die heeft ingesteld. Daarom kan die voorlopig alleen lezen. Na openen en opslaan werkt die namens jou.",
    unclaimed_other:
      "Van {{count}} routines en kaarten is niet te zien wie ze heeft ingesteld. Daarom kunnen ze voorlopig alleen lezen. Open ze een voor een en sla ze op om ze namens jou te laten werken.",
    trialFailed: "De databasewijzigingen van de nieuwe versie zijn op de kopie mislukt",
    stoppedBy: "Waarom de update is gestopt",
    unchanged: "Er is niets gewijzigd: Novogent {{version}} draait weer, met dezelfde gegevens.",
    stillDown:
      "Er is niets gewijzigd, maar Novogent {{version}} antwoordde niet na het opnieuw starten. Bekijk de oorzaak met novogent logs.",
    stillDown_app:
      "Er is niets gewijzigd, maar Novogent {{version}} antwoordde niet na het opnieuw starten. Bekijk de oorzaak in het menu bij Novogent op deze computer > Uitvoer van de server.",
    waiting: "Wachten tot Novogent {{version}} antwoordt",
    noAnswer: "Novogent {{version}} heeft niet geantwoord",
    didNotStart: "Novogent {{version}} is niet gestart.",
    serverOutput: "De laatste uitvoer van de server:",
    reverting: "Teruggaan naar {{version}}, met de database van vóór de update",
    reverted:
      "Novogent {{version}} draait weer, met de gegevens van vóór de update. De update is niet doorgevoerd.",
    revertFailed:
      "Ook Novogent {{version}} is niet gestart. De database van vóór de update staat in {{file}}. Bekijk de oorzaak met novogent logs.",
    revertFailed_app:
      "Ook Novogent {{version}} is niet gestart. De database van vóór de update staat in {{file}}. Bekijk de oorzaak in het menu bij Novogent op deze computer > Uitvoer van de server.",
    cannotRevert:
      "Er is geen eerdere versie om naar terug te gaan. Bekijk de oorzaak met novogent logs.",
    cannotRevert_app:
      "Er is geen eerdere versie om naar terug te gaan. Bekijk de oorzaak in het menu bij Novogent op deze computer > Uitvoer van de server.",
  },
  connect: {
    title: "Hoe mensen Novogent bereiken",
    address: "Het nieuwe adres",
    done: "Novogent is nu bereikbaar op {{url}}.",
  },
  quick: {
    starting: "Een tijdelijk adres openen",
    ready: "Tijdelijk adres (tot Ctrl+C)",
    temporary:
      "Iedereen met dit adres komt op de inlogpagina. Het verandert elke keer; gebruik novogent connect voor een vast adres.",
    closed: "Het tijdelijke adres is gesloten.",
  },
  backup: {
    title: "Back-up van Novogent maken",
    off: "Er is nog geen herstelsleutel voor de back-ups. Zet ze aan in de app bij Instellingen > Back-ups; daar zie je de sleutel één keer.",
    steps: {
      hermes:
        "Back-up van Hermes maken: alle Bots met hun gesprekken, geheugen, vaardigheden, routines en inloggegevens",
      database: "Back-up maken van de database en de geheime gegevens van Novogent",
      memory: "Back-up maken van de database van het geheugen",
      archive: "De back-up met de werkmap versleutelen met de herstelsleutel",
      folder: "Kopiëren naar de back-upmap",
      s3: "Uploaden naar de opslag",
    },
    problems: {
      off: "Er is nog geen herstelsleutel voor de back-ups.",
      notInstalled: "Novogent is hier niet geïnstalleerd.",
      busy: "Er wordt al een back-up gemaakt of teruggezet.",
      hermes: "Hermes kon geen eigen back-up maken.",
      database: "De database van Novogent lezen is niet gelukt.",
      archive: "Het back-upbestand schrijven is niet gelukt. Controleer de vrije schijfruimte.",
    },
    done: "Back-up gemaakt: {{file}} ({{size}})",
    missingMachines:
      "In deze back-up ontbreken gegevens van een of meer Hermes-installaties. Controleer hun verbinding bij Instellingen > Server en maak opnieuw een back-up.",
    missingMemory:
      "De database van het geheugen zit niet in deze back-up, omdat Honcho niet draaide.",
    missingHermesFiles: "Hermes heeft enkele bestanden weggelaten; de rest zit in de back-up.",
    folderFailed: "Kopiëren naar de back-upmap is niet gelukt.",
    s3Failed: "Uploaden naar de opslag is niet gelukt.",
  },
  restore: {
    title: "Een back-up terugzetten",
    noFile: "Er staat geen bestand op {{file}}.",
    askKey: "De herstelsleutel van de back-up",
    notAKey: "Een herstelsleutel begint met AGE-SECRET-KEY-PQ-1.",
    fetching: "De back-up uit de opslag downloaden",
    opening: "De back-up openen",
    opened: "Back-up geopend, gemaakt op {{date}}",
    wrongKey: "Met deze herstelsleutel gaat de back-up niet open.",
    notABackup: "Dit bestand is geen back-up van Novogent of het is beschadigd.",
    summaryTitle: "In de back-up",
    summary: "Gemaakt op {{date}} door Novogent {{novogent}} met Hermes {{hermes}}.",
    summaryMemory: "De database van het geheugen zit erin.",
    summaryNoMemory: "De database van het geheugen zit er niet in.",
    undoPoint:
      "Eerst een back-up van deze installatie maken, zodat je het terugzetten ongedaan kunt maken",
    undoPointMade: "De back-up van deze installatie staat in {{file}}",
    stopping: "Novogent en de Bots stoppen",
    steps: {
      hermes: "Hermes terugzetten: alle Bots met hun gesprekken, geheugen en inloggegevens",
      database: "De database en de geheime gegevens van Novogent terugzetten",
      workspace: "De werkmap terugzetten",
      memory: "De database van het geheugen terugzetten en Honcho starten",
    },
    hermesNote: "Hermes heeft enkele bestanden weggelaten:",
    hermesRefused:
      "Hermes heeft de back-up geweigerd en niets teruggezet. Deze installatie is niet gewijzigd.",
    unchanged: "Novogent draait weer zoals het was.",
    startYourself:
      "Start Novogent zelf opnieuw: deze installatie heeft geen achtergrondservice die dat doet.",
    workspaceAside: "De werkmap die hier stond, heet nu {{folder}}.",
    memoryFailed:
      "Honcho voor het geheugen terugzetten is niet gelukt: {{problem}} Tot Honcho weer draait, kunnen de Bots niet bij het geheugen.",
    done: "Teruggezet. Wil je dit ongedaan maken, zet dan {{file}} terug met dezelfde herstelsleutel.",
    failed: "Het terugzetten is gestopt voordat het klaar was.",
    undo: "Een deel van de back-up is teruggezet. Wil je terug naar hoe het was, zet dan {{file}} terug met dezelfde herstelsleutel.",
  },
  rollback: {
    incompatible:
      "Deze versie kan de ID’s van de Bots in de werkruimte niet lezen. Zet de eerdere versie terug met de eigen database en werkmappen.",
    none: "Er is geen eerdere versie om naar terug te gaan.",
    done: "Terug op {{folder}}.",
  },
  repair: {
    title: "De verbinding tussen Novogent en Hermes herstellen",
    noVersion:
      "Deze installatie heeft geen versie om te herstellen; voer novogent onboard uit om Novogent opnieuw te installeren.",
    noVersion_app:
      "Deze installatie heeft geen versie om te herstellen; kies in het menu Novogent op deze computer > Installatie opnieuw uitvoeren.",
    moved: "Novogent gebruikt Hermes nu vanaf {{to}} (eerst {{from}})",
    gateway: "De achtergrondservice voor de gateway van Hermes bijwerken",
    gatewayStarted: "De achtergrondservice voor de gateway van Hermes is bijgewerkt en draait",
    gatewayFailed: "De achtergrondservice voor de gateway van Hermes is niet gestart",
    noGatewayService:
      "Geen achtergrondservice voor de gateway in deze Hermes-map; de server van Novogent start de gateway",
    done: "Hersteld: Novogent bereikt Hermes.",
    notDone:
      "Novogent kan Hermes nog steeds niet bereiken; de oorzaak staat hierboven in de melding van Hermes.",
    stopped: "Het herstel is gestopt.",
  },
  uninstall: {
    purgeQuestion:
      "{{home}} verwijderen, met de database en de geheime gegevens van de werkruimte en de Hermes-map van Novogent? Je kunt dit niet ongedaan maken.",
    keptData:
      "Verwijderd. De gegevens van de werkruimte staan nog in {{home}}; novogent onboard vindt ze terug.",
    keptData_app:
      "Verwijderd. De gegevens van de werkruimte staan nog in {{home}}; als je Novogent opnieuw op deze computer installeert, worden ze gevonden.",
    purged: "Verwijderd, met alle gegevens.",
  },
};
