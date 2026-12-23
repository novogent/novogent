import type { Translated } from "../../translation";

export const installer: Translated = {
  common: {
    yes: "ja",
    no: "nej",
    cancelled:
      "Stoppet. De trin, der er færdige, bliver, som de er. Kør kommandoen igen for at fortsætte.",
    needsAnswer:
      'Der er intet svar på "{{question}}". Kør kommandoen i en terminal, eller giv svaret som en indstilling (novogent help).',
  },
  companion: {
    title: "Forbind Hermes til et eksisterende arbejdsområde",
    origin:
      "Skriv arbejdsområdets HTTPS-adresse. På selve serveren kan du bruge http://127.0.0.1 med serverens port.",
    name: "Giv Hermes-installationen på denne computer et navn. Brug samme navn for at forbinde den igen.",
    invalidName:
      "Brug 1-32 små bogstaver fra a til z, tal eller bindestreger. Begynd med et bogstav eller et tal.",
    invalidOrigin: "Skriv kun arbejdsområdets adresse. Udefra kræver forbindelsen HTTPS.",
    secret: "Skriv engangskoden til parring fra Indstillinger > Server i dit arbejdsområde.",
    code: "Skriv hele parringskoden.",
    restore:
      "Vil du gendanne en mistet Hermes-installation på denne computer fra en backup af arbejdsområdet?",
    renewCode:
      "Forny koden til den mistede installation i Indstillinger > Server, og skriv den her. Koden viser, hvilket arbejdsområde det er.",
    backupFile: "Skriv den fulde sti til ejerens .age-backup på denne computer.",
    invalidFile: "Skriv den fulde sti til en .age-fil, der findes.",
    installation:
      "Kopiér ID’et på den mistede installation fra Indstillinger > Server, og sæt det ind her.",
    invalidInstallation: "Skriv hele installationens ID med bindestreger.",
    restoring: "Gendanner den valgte Hermes-installation",
    restoreFailed:
      "Installationen kunne ikke gendannes. Tjek backuppen, arbejdsområdet og installationens ID. Brug et nyt navn, hvis du vil gendanne en anden.",
    incomplete:
      "Der er allerede data i mappen. Start igen med et ubrugt navn for at gendanne backuppen.",
    retry:
      "Installationen venter på at blive parret. Åbn installationsprogrammet, brug samme navn og adresse på arbejdsområdet, og forny koden til installationen i Indstillinger > Server.",
    foreign: "Navnet hører til et andet arbejdsområde. Vælg et nyt.",
    busy: "Hermes-installationen er allerede ved at blive parret eller vedligeholdt. Vent, til det er færdigt.",
    protected:
      "Mappen indeholder separate Hermes-installationer. Fjern Novogent uden at slette dens data.",
    options:
      "Du kan vedligeholde forbindelsen uden at opdatere Hermes eller slette dens data. Udelad --hermes og --purge.",
    missing: "Der er ingen parret installation med det navn. Tjek navnet, eller par Hermes igen.",
    incompatible:
      "Installationen kræver Hermes {{min}} eller nyere og dens gateway-klient. Tjek, hvilken version der er installeret på denne computer.",
    working:
      "Det kunne ikke bekræftes, at Botterne er ledige. Tjek Hermes, og vent, til igangværende arbejde er færdigt.",
    older:
      "Pakken er ældre end den installerede version. Brug rollback med samme installationsnavn.",
    affected: "Ændringen berører {{bots}} på {{name}}.",
    maintained: "{{name}} er igen forbundet til arbejdsområdet med Novogent {{version}}.",
    removed:
      "Forbindelsens baggrundstjeneste og de installerede versioner er fjernet. Hermes-mappen, parringen og arbejdsområdet er urørt.",
    maintenanceFailed:
      "Vedligeholdelsen mislykkedes. Tjek installationens filer og forbindelsen til arbejdsområdet, før du prøver igen.",
    recovered: "Den forrige version er gendannet. Kør kommandoen igen for at prøve ændringen igen.",
    recoveryFailed:
      "Gendannelsen blev ikke færdig. Tjek Hermes og forbindelsen til arbejdsområdet, og kør repair med samme navn.",
    unavailable: "Denne computer kan ikke køre en baggrundstjeneste.",
    pairing: "Tjekker arbejdsområdet og Hermes-installationen",
    failed:
      "Forbindelsen kunne ikke bekræftes. Tjek adressen, og få en ny kode af arbejdsområdets ejer.",
    done: "Hermes er parret. Se i Indstillinger > Server, hvordan det går med tjekket af adgangen.",
  },
  help: {
    companion: "Forbind en separat Hermes-installation til et eksisterende arbejdsområde",
    usage: "Brug: novogent <command> [indstillinger]",
    onboard: "Installer Novogent på denne computer, eller kør installationen igen",
    doctor: "Tjek computeren, dens Hermes og installationen uden at ændre noget",
    repair: "Find Hermes igen, og ret det, der spærrer for forbindelsen fra Novogent",
    status: "Vis installationen, og om den svarer",
    control: "Start, stop eller genstart serveren (og dens tunnel)",
    logs: "Vis serverens output; -f følger med løbende, --tunnel viser tunnelens",
    update:
      "Installer denne version, og genstart; opdaterer Hermes først, når versionen kræver det, eller med --hermes",
    updateCheck:
      "Prøv opdateringen på en kopi af dine data, og se, hvad den ville gøre; den version, der kører, bliver, som den er",
    rollback: "Gå tilbage til den version, der var installeret før denne",
    connect: "Ændr, hvor Novogent kan åbnes fra",
    quick: "Åbn en midlertidig offentlig adresse uden en Cloudflare-konto, indtil Ctrl+C",
    serve: "Kør serveren i denne terminal (det er den, baggrundstjenesten kører)",
    uninstall:
      "Fjern baggrundstjenesterne og de installerede versioner; --purge sletter også dine data",
    backup: "Tag backup af hele installationen nu, ligesom en planlagt backup",
    restore: "Erstat installationens data med en backup; du bliver bedt om gendannelsesnøglen",
    options: "Indstillinger:",
    home: "Installationens mappe (~/.novogent som standard)",
    lang: "Sproget i disse beskeder",
    yes: "Spørg ikke om noget, og brug standardsvaret på hvert spørgsmål",
    access: "Hvor Novogent kan åbnes fra, uden at spørge",
    memory: "Gør hukommelsens Honcho klar i Docker eller ej, uden at spørge",
  },
  system: {
    title: "Denne computer",
    checking: "Tjekker computeren",
    checked: "Computer tjekket",
    lowMemory: "Computeren har mindre end 2 GB RAM. Dine Bots kan køre langsomt eller gå i stå.",
    lowDisk: "Der er mindre end 5 GB ledig plads på disken.",
    inContainer:
      "Det her ligner en container. I en container er det nemmere at bruge Novogents image (deploy/docker).",
  },
  node: {
    looking: "Finder den Node, der skal køre Novogents server",
    hermes: "Node {{version}} fra Hermes",
    system: "Node {{version}} på denne computer ({{path}})",
    installing: "Beder Hermes installere sin egen Node",
    installFailed: "Hermes kunne ikke installere sin Node (afslutningskode {{code}}).",
    missing:
      "Hverken Hermes eller computeren har Node {{min}} eller nyere, og Hermes kunne ikke installere den.",
  },
  report: {
    os: "{{name}} ({{arch}})",
    memory: "RAM: {{free}} GB ledig af {{total}} GB",
    disk: "Disk: {{free}} GB ledig",
    service: "Baggrundstjenester: {{manager}}",
    serviceNone:
      "Computeren kan ikke styre baggrundstjenester, så Novogent kører kun, mens en terminal holder den åben",
    linger:
      "Baggrundstjenester for {{user}} stopper, når der logges ud. Kør dette én gang for at holde Novogent kørende: sudo loginctl enable-linger {{user}}",
    container: "Kører i en container",
    root: "Kører som root. En almindelig brugerkonto er mere sikker for dine Bots.",
    tools: "Fundet: {{tools}}",
    hermesNone: "Ingen Hermes på denne computer",
    hermesBroken: "kører ikke: {{error}}",
    hermesMethod: "installeret med {{method}} i {{dir}}",
    hermesOld: "ældre end {{min}}, den ældste Hermes, som Novogent virker med",
    hermesNoClient: "denne Hermes har ingen gateway-klient til Node; opdater den",
    hermesDesktop: "Hermes’ desktopapp er installeret: {{path}}",
    hermesContainer: "Der kører en Hermes-container: {{name}}",
    homeMissing: "{{path}} findes ikke endnu",
    home: "{{path}}",
    homeProfiles_one: "{{count}} agent: {{names}}",
    homeProfiles_other: "{{count}} agenter: {{names}}",
    homeModel: "Model: {{model}} ({{provider}})",
    homeNoModel: "Ingen model valgt endnu",
    homeGatewayUp: "Gatewayen kører (v{{version}})",
    homeGatewayDown: "Gatewayen kører ikke",
    homePluginOn: "Novogents plugin er slået til ({{target}})",
    homePluginOff: "Novogents plugin er tilknyttet, men slået fra ({{target}})",
    homeBotMode: "Har allerede Bots fra Novogent",
  },
  hermes: {
    title: "Hermes",
    looking: "Leder efter Hermes",
    shared:
      "Stoppet, fordi en ændring af Hermes kan afbryde arbejdet på {{names}}. Tjek, hvilke installationer der deler Hermes, før du opdaterer eller reparerer.",
    unknown: "en ukendt lokal installation",
    found_one: "Fandt {{count}} Hermes-installation",
    found_other: "Fandt {{count}} Hermes-installationer",
    oldQuestion: "Hermes {{version}} er ældre end {{min}}. Hvad skal der ske?",
    update: "Opdater denne Hermes",
    install: "Installer en ny Hermes med det officielle installationsprogram",
    stop: "Stop her",
    stopHint: "Installer selv Hermes, og kør dette igen",
    missingQuestion:
      "Der er ingen Hermes på computeren, som Novogent kan bruge. Skal den installeres nu?",
    namedBroken:
      "Den Hermes, der er valgt til Novogent, kører ikke ({{bin}}: {{problem}}). Intet er ændret. Reparer den, eller vælg en anden, og kør dette igen.",
    namedNoClient:
      "Den Hermes, der er valgt til Novogent ({{bin}}), har ingen gateway-klient til Novogent. Intet er ændret. Opdater den, eller vælg en anden, og kør dette igen.",
    stopped: "Stoppet. Installer Hermes ({{url}}), og kør novogent onboard igen.",
    stopped_app:
      "Stoppet. Installer Hermes ({{url}}), og installer Novogent på denne computer igen.",
    updating: "Opdaterer Hermes med dens egen opdatering",
    updateFailed: "Opdateringen af Hermes sluttede med kode {{code}}.",
    installing: "Kører Hermes’ installationsprogram ({{url}})",
    installFailed: "Hermes’ installationsprogram sluttede med kode {{code}}.",
    installed: "Hermes installeret",
    notSettled:
      "Der er stadig ingen Hermes, som Novogent kan bruge, efter installation og opdatering. Se novogent doctor.",
    notSettled_app:
      "Der er stadig ingen Hermes, som Novogent kan bruge, efter installation og opdatering. Vælg Novogent på denne computer > Tjek denne computer i menuen.",
    preparing: "Gør arbejdsområdets Hermes klar",
    prepared: "Hermes er klar",
  },
  home: {
    title: "Hermes-mapper",
    question: "Hvor skal arbejdsområdets Bots bo?",
    separate: "I deres egen Hermes-mappe (anbefales)",
    separateHint: "{{path}}; din egen Hermes bliver, som den er",
    existing: "I din Hermes",
    existingHint_one: "{{path}}; dens {{count}} agent bliver til en Bot",
    existingHint_other: "{{path}}; dens {{count}} agenter bliver til Bots",
    existingNew: "{{path}}, oprettes nu",
    sharedGateway: "Gatewayen i din Hermes kører; Novogent bruger den også.",
  },
  workspace: {
    question: "Mappe til Botternes filer og projekter",
    absolute: "Skriv en fuld sti, der begynder med / eller med et drevbogstav på Windows.",
    inRepository:
      "{{repository}} er et git-repository. Bots, der arbejder i det, ville tro, at det var deres projekt.",
  },
  port: {
    invalid: "{{port}} er ikke et portnummer (1 til 65535).",
    moved: "Port {{from}} er optaget; Novogent bruger {{to}}.",
    busy: "Et andet program bruger port {{port}}.",
  },
  access: {
    question: "Hvor skal Novogent kunne åbnes fra?",
    addressUsed: "Et andet arbejdsområde bruger adressen. Vælg et andet værtsnavn.",
    invalidHostname: "Skriv et værtsnavn som novogent.example.com, uden https://.",
    local: {
      label: "Kun denne computer",
      hint: "http://localhost; du kan altid give adgang udefra i Indstillinger > Fjernadgang eller med novogent connect",
      hint_app:
        "http://localhost; du kan altid give adgang udefra under Novogent på denne computer i menuen",
    },
    lan: {
      label: "Lokalt netværk",
      hint: "Telefoner på samme netværk åbner {{address}}",
      none: "Computeren har ingen adresse på det lokale netværk.",
      passkeys:
        "Browsere tillader kun adgangsnøgler og notifikationer over HTTPS eller på localhost. Log ind med en adgangskode på en lokal netværksadresse.",
    },
    cloudflare: {
      label: "Cloudflare Tunnel (anbefales til adgang udefra)",
      hint: "En fast https-adresse på dit domæne uden åbne porte; domænet skal ligge på en Cloudflare-konto",
      hostname: "Adresse på dit domæne",
      downloading: "Downloader cloudflared",
      downloaded: "cloudflared downloadet",
      needsLogin:
        "Du skal bruge en browser for at logge ind på Cloudflare. Kør novogent connect i en terminal, eller vælg metoden med token (cloudflare-token).",
      loginNote:
        "Der åbner en Cloudflare-side i browseren: Log ind, vælg domænet, og godkend. Åbner der ingen browser, så brug det link, cloudflared skriver.",
      loginFailed: "Login på Cloudflare blev ikke færdigt.",
      downloadFailed: "cloudflared kunne ikke downloades.",
      creating: "Sætter tunnelen op",
      tunnelFailed: "Tunnelen kunne ikke sættes op.",
      routing: "Lader adressen pege på tunnelen",
      recordExists:
        "{{host}} peger allerede et andet sted hen. Skal den pege på denne tunnel i stedet?",
      routeFailed: "DNS-posten kunne ikke oprettes.",
    },
    cloudflareToken: {
      label: "Cloudflare Tunnel med token",
      hint: "Opret tunnelen i Cloudflares dashboard, og sæt dens token ind; kræver ingen browser her",
      steps:
        "1. I Cloudflares dashboard: Zero Trust > Networks > Tunnels > Create a tunnel (Cloudflared).\n2. Tilføj et public hostname, og sæt dets service til {{service}}\n3. Kopiér tokenet fra den installationskommando, der vises (den lange tekst efter --token).",
      token: "Token til tunnelen",
      invalid: "Det ligner ikke et token til en tunnel.",
    },
    tailscale: {
      label: "Tailscale (privat netværk)",
      ready: "Dine enheder på tailnettet åbner https://{{name}}",
      stopped: "Tailscale er installeret, men ikke forbundet. Kør først tailscale up.",
      missing: "Tailscale er ikke installeret (tailscale.com/download).",
      serving: "Slår adressen på tailnettet til",
      serveFailed:
        "tailscale serve mislykkedes. HTTPS skal måske slås til for tailnettet i Tailscales admin console, og hvis Tailscale skal virke uden sudo, skal du køre dette én gang: sudo tailscale set --operator=$USER",
    },
    proxy: {
      address:
        "IP-adressen på computeren med proxyen (Novogent stoler kun på dens oplysninger om, hvem der besøger)",
      invalidAddress: "Skriv en IP-adresse, for eksempel 192.168.1.10.",
      label: "Mit eget domæne og reverse proxy",
      hint: "Caddy, nginx, Traefik eller en anden proxy foran denne computer",
      url: "Den adresse, folk åbner",
      invalid: "Skriv en fuld adresse, for eksempel https://novogent.example.com.",
      remote:
        "Kører proxyen på en anden computer? Så lytter Novogent på netværket og ikke kun på denne computer.",
      snippet: "Indstillinger til proxyen (også gemt i {{folder}})",
    },
  },
  app: {
    installing: "Installerer Novogent",
    installed: "Novogent {{folder}} installeret",
  },
  plugin: {
    enabling: "Slår Novogents Hermes-plugin til",
    enabled: "Plugin slået til",
    keptFolder: "Pluginmappen blev ikke ændret",
    keptFolderNote:
      "Hermes har allerede sin egen mappe plugins/novogent, så den blev ikke ændret. Fjern den, og kør dette igen for at bruge pluginet fra denne version.",
    reloading: "Indlæser det nye plugin i Hermes",
    reloaded_one: "Hermes kører det nye plugin for {{count}} Bot",
    reloaded_other: "Hermes kører det nye plugin for {{count}} Bots",
    noGateway: "Hermes’ gateway kører ikke; den indlæser det nye plugin, når den starter",
    notReloaded: "Hermes beholdt det forrige plugin",
    reloadFailed:
      "Hermes beholder det forrige plugin for {{bots}}, indtil dens gateway genstarter (hermes gateway restart).",
    reloadFailed_app:
      "Hermes beholder det forrige plugin for {{bots}}, indtil dens gateway genstarter, for eksempel når computeren genstarter.",
  },
  gateway: {
    installing: "Sætter Hermes’ gateway op som baggrundstjeneste",
    installed: "Hermes’ gateway er klar som baggrundstjeneste",
    failed:
      "Hermes’ gateway kunne ikke sættes op som baggrundstjeneste; Novogents server starter den, når der er brug for den",
    stopping: "Stopper Hermes’ gateway for Novogents Bots",
    stopped: "Hermes’ gateway stoppet",
    notStopped: "Hermes’ gateway stoppede ikke; dens Bots arbejder videre, til den lukker",
    checking: "Tjekker, at Novogent har forbindelse til Hermes",
    reachable: "Novogent har forbindelse til Hermes",
    unreachable: "Novogent har ingen forbindelse til Hermes",
    reasonTitle: "Svar fra Hermes",
    repairLater:
      "Dine Bots kan ikke svare, før Novogent har forbindelse til Hermes. Når årsagen ovenfor er løst, tjekker og reparerer novogent repair forbindelsen.",
    repairLater_app:
      "Dine Bots kan ikke svare, før Novogent har forbindelse til Hermes. Når årsagen ovenfor er løst, kan du tjekke og reparere forbindelsen med Novogent på denne computer > Reparer forbindelsen til Hermes i menuen.",
  },
  service: {
    installing: "Sætter baggrundstjenesten op",
    installed: "Baggrundstjenesten er klar ({{manager}})",
    starting: "Starter Novogent",
    started: "Novogent startet",
    unavailable: "Computeren kan ikke styre baggrundstjenester, så du skal selv starte Novogent.",
    linger:
      "Baggrundstjenester for {{user}} stopper, når der logges ud. Kør dette én gang for at holde Novogent kørende: sudo loginctl enable-linger {{user}}",
    lingerOn: "Novogent kører videre, når du logger ud",
    runYourself: "Start Novogent med",
  },
  health: {
    waiting: "Venter på svar fra serveren",
    up: "Serveren svarer (v{{version}})",
    timeout: "Serveren svarede ikke inden for 90 sekunder",
    failed: "Novogent startede ikke.",
    logsTitle: "Se hvorfor med",
  },
  done: {
    title: "Novogent er klar",
    open: "Åbn {{url}}",
    addresses: "Den svarer også på:",
    ownerLink: "Opret arbejdsområdets ejerkonto med dette link; det indeholder opsætningskoden:",
    ownerCode: "Opsætningskode, hvis du selv skriver adressen: {{code}}",
    model: "Så beder appen om en konto til en model, og den første Bot venter i sin chat.",
    connectLater: "Åbn den fra en telefon eller et andet sted: novogent connect",
    outro: "Færdig.",
  },
  onboard: {
    title: "Novogent {{version}}",
    again:
      "Novogent {{version}} er allerede installeret i {{home}}. Denne kørsel bevarer arbejdsområdets data og ændrer kun det, du vælger.",
    applying: "Installerer",
    stopped: "Installationen er stoppet.",
  },
  doctor: {
    title: "Tjek af Novogent",
    noInstall: "Novogent er ikke installeret i {{home}} endnu (novogent onboard).",
    noInstall_app: "Novogent er ikke installeret i {{home}} endnu.",
    done: "Tjekket er færdigt, og intet er ændret.",
  },
  status: {
    title: "Installation",
    version: "Version {{version}} ({{root}})",
    address: "Adresse: {{url}}",
    access: "Åbnes via: {{kind}}",
    workspace: "Arbejdsmappe: {{path}}",
    hermes: "Hermes: {{bin}}, mappe {{home}}",
    server: "Serverens baggrundstjeneste: {{state}}",
    tunnel: "Tunnelens baggrundstjeneste: {{state}}",
    noService: "Ingen baggrundstjeneste; startes manuelt",
    up: "Svarer (v{{version}})",
    down: "Svarer ikke",
    ownerLink: "Oprettelse af ejerkonto (indtil den første konto): {{link}}",
    memory: "Hukommelse (Honcho): {{url}}, {{state}}",
    memoryUp: "kører",
    memoryDown: "stoppet",
    memoryUnknown: "Docker svarer ikke",
    kinds: {
      local: "kun denne computer",
      lan: "lokalt netværk",
      cloudflare: "Cloudflare Tunnel",
      "cloudflare-token": "Cloudflare Tunnel med token",
      tailscale: "Tailscale",
      proxy: "eget domæne og reverse proxy",
    },
  },
  manage: {
    notInstalled: "Novogent er ikke installeret i {{home}} (novogent onboard).",
    notInstalled_app: "Novogent er ikke installeret i {{home}}.",
    noService: "Installationen har ingen baggrundstjeneste; kør den med novogent serve.",
    noService_app:
      "Installationen kører uden baggrundstjeneste, så appen kan ikke starte eller stoppe den.",
    started: "Startet",
    stopped: "Stoppet",
    restarted: "Genstartet",
    restartYourself: "Genstart den novogent serve, der kører, for at bruge den nye version.",
    restartYourself_app: "Genstart Novogent dér, hvor den kører, for at bruge den nye version.",
  },
  memory: {
    ask: "Vil du sætte hukommelsen op på denne computer? Novogent downloader hukommelsestjenesten Honcho i Docker nu og starter den, når du har valgt modeller til hukommelsen i appen.",
    preparing: "Downloader hukommelsens Honcho (første gang tager det et par minutter)",
    prepared: "Hukommelsens Honcho er downloadet",
    turnOn:
      "Slå hukommelse til i appen: Vælg hukommelsens modeller i Indstillinger > Hukommelse, og tryk på Sæt hukommelsen op.",
    elsewhere:
      "Hukommelse kører på Honcho. Novogent sætter den selv op på Linux og macOS. Her skal du forbinde en Honcho, du selv kører, i appen under Indstillinger > Hukommelse.",
    docker: {
      missing:
        "Hukommelse kører på Honcho i Docker, som computeren ikke har. Installer Docker med Compose, og sæt hukommelsen op i appen under Indstillinger > Hukommelse.",
      stopped:
        "Hukommelse kører på Honcho i Docker, som ikke er startet. Start Docker, og sæt hukommelsen op i appen under Indstillinger > Hukommelse.",
      denied:
        "Hukommelse kører på Honcho i Docker, som afviser denne brugerkonto. Føj kontoen til gruppen docker, og sæt hukommelsen op i appen under Indstillinger > Hukommelse.",
    },
    problems: {
      unsupported: "Novogent sætter kun selv hukommelsens Honcho op på Linux og macOS.",
      noDocker: "Docker med Compose mangler.",
      dockerStopped: "Docker kører ikke.",
      dockerDenied: "Docker afviser denne brugerkonto.",
      portsBusy: "Et andet program optager de porte, hukommelsens Honcho skal bruge.",
      download:
        "Hukommelsens Honcho kunne ikke downloades. Prøv igen i appen under Indstillinger > Hukommelse.",
      start: "Hukommelsens Honcho startede ikke.",
      timeout: "Hukommelsens Honcho svarede ikke i tide.",
      database: "Hukommelsens database kunne ikke læses eller skrives.",
    },
    failed:
      "Hukommelsens Honcho kunne ikke gøres klar. Prøv igen i appen under Indstillinger > Hukommelse.",
    updating: "Opdaterer hukommelsens Honcho",
    updated: "Hukommelsens Honcho er opdateret",
    updateFailed: "Hukommelsens Honcho blev ikke opdateret",
    updateFailedNote:
      "Hukommelsens Honcho kører videre på den tidligere version. Tjek, at Docker kører, og opdater igen.",
  },
  update: {
    title: "Opdaterer Novogent",
    done: "Opdateret.",
    same: "Novogent {{version}} kører allerede dette build.",
    older:
      "Pakken indeholder {{version}}, som er ældre end den installerede {{installed}}. Gå tilbage til en tidligere version med novogent rollback.",
    older_app:
      "Appen indeholder {{version}}, som er ældre end den installerede {{installed}}. Gå tilbage til en tidligere version med Novogent på denne computer > Gå tilbage til den forrige version i menuen.",
    busy: "En backup eller en gendannelse er i gang. Opdater, når den er færdig.",
    checkTitle: "Prøver opdateringen til Novogent {{version}}",
    checkInstalled: "Den nye versions pakker kan installeres",
    checkBefore: "Før du opdaterer",
    checkOneWay:
      "Opdateringen giver dine Bots nye identiteter, og novogent rollback kan ikke fortryde det, når den er lykkedes. Tag først en kopi af computerens disk.",
    checkHermes:
      "Opdateringen opdaterer også Hermes til den nyeste version, og det kan ikke fortrydes.",
    checkUntried:
      "Prøven kan ikke teste, om den nye version starter. Gør den ikke det, går opdateringen selv tilbage til denne version.",
    checkDone:
      "Opdateringen lykkedes på en kopi af dine data. Intet er ændret, og Novogent {{version}} kørte hele tiden. Kør novogent update for at installere den.",
    checkFailed:
      "Opdateringen ville stoppe her. Intet er ændret, og Novogent {{version}} kørte hele tiden.",
    diskFilled:
      "Disken blev fyldt, mens hukommelsens database blev gemt. Frigør plads, og opdater igen.",
    noRoom: "Opdateringen kræver {{needed}} ledig plads på disken, og der er {{free}}.",
    hermesNeeded:
      "Denne version kræver Hermes {{min}} eller nyere, og {{version}} er installeret. Hermes bliver opdateret, når den nye version er prøvet på en kopi af dine data.",
    hermesOld:
      "Hermes er stadig på {{version}}, og denne version af Novogent kræver {{min}} eller nyere. Novogent er ikke ændret. Opdater Hermes, og opdater så Novogent igen.",
    hermesUntested:
      "Denne version af Novogent er ikke testet med Hermes {{version}} endnu; den nyeste testede er {{tested}}. Indstillinger > Server viser, om dele af Novogent er berørt.",
    stopping: "Stopper serveren",
    stopped: "Server stoppet",
    saving: "Gemmer databasen, som den er",
    saved: "Database gemt i {{file}}",
    savingMemory: "Gemmer hukommelsens database",
    memorySaved: "Hukommelsens database gemt i {{file}}",
    memoryNotSaved:
      "Hukommelsens database kunne ikke gemmes, så hukommelsen beholder sin nuværende version denne gang.",
    memoryKept:
      "Hukommelsen beholder sin nuværende version, fordi dens database ikke kunne gemmes først.",
    trying: "Prøver den nye versions databaseændringer på en kopi",
    tried_one: "{{count}} databaseændring gik igennem uden fejl",
    tried_other: "{{count}} databaseændringer gik igennem uden fejl",
    noChanges: "Denne version ændrer intet i databasen",
    transferring: "Bekræfter Botternes identiteter og arbejdsområdets data",
    transferred: "Arbejdsområdets data og tilknytningen til Botterne er bekræftet",
    incompatible:
      "Dette build kan ikke åbne alle arbejdsområderne. Vælg et build, der understøtter dem.",
    protected: "Installationen rummer flere arbejdsområder. Afinstaller uden at slette deres data.",
    savedTransfer:
      "Der findes allerede en tidligere database til dette build. Filerne til gendannelse er bevaret.",
    uncertain:
      "Nogle data kunne ikke bekræftes. Brug den oprindelige Hermes-installation, Botternes historik og arbejdsmappen.",
    unverified: {
      home: "{{subject}} er ikke det, installationen blev sat op med. Læg den oprindelige Hermes-mappe, pluginlinket og arbejdsmappen tilbage, og opdater igen.",
      renamed:
        "Botten {{subject}} hed noget andet før, så dens ældre data kan ikke skelnes fra en anden Bots.",
      older:
        "{{subject}} er ældre end Botten med det navn og kan derfor høre til en tidligere Bot. En kopieret eller gendannet Hermes-mappe ser også nyere ud end sine data.",
      history:
        "De handlinger, der er registreret for Botten {{subject}}, ligger i en anden Bots historik og kan derfor høre til den.",
      folder: "{{subject}} er et link. Læg selve mappen dér, og opdater igen.",
      database: "Databasen er ikke skrevet af en udgivet version ({{subject}}).",
      record: "Denne post kunne ikke læses: {{subject}}.",
      changed: "{{subject}} blev ændret, mens opdateringen kørte. Opdater igen.",
    },
    deletedBots:
      "Data og filer fra slettede Bots er bevaret under deres egen identitet: {{names}}.",
    severalPeople:
      "Alle har nu deres egne chats. Den første ejer beholder de hidtidige chats, og alle andre konti kan skrive med alle Bots og give dem opgaver. Du kan ændre det i Indstillinger > Personer.",
    unclaimed_one:
      "Det fremgår ikke, hvem der har oprettet {{count}} rutine eller kort, så indtil videre kan Botten kun læse. Åbn og gem, så arbejder den på dine vegne.",
    unclaimed_other:
      "Det fremgår ikke, hvem der har oprettet {{count}} rutiner og kort, så indtil videre kan Botterne kun læse. Åbn og gem hver af dem, så arbejder de på dine vegne.",
    trialFailed: "Den nye versions databaseændringer mislykkedes på kopien",
    stoppedBy: "Det stoppede opdateringen",
    unchanged: "Intet er ændret: Novogent {{version}} kører igen med de samme data som før.",
    stillDown:
      "Intet er ændret, men Novogent {{version}} svarede ikke, da den startede igen. Se hvorfor med novogent logs.",
    stillDown_app:
      "Intet er ændret, men Novogent {{version}} svarede ikke, da den startede igen. Se hvorfor under Novogent på denne computer > Output fra serveren i menuen.",
    waiting: "Venter på svar fra Novogent {{version}}",
    noAnswer: "Novogent {{version}} svarede ikke",
    didNotStart: "Novogent {{version}} startede ikke.",
    serverOutput: "Det seneste output fra serveren:",
    reverting: "Går tilbage til {{version}} med databasen, som den var før opdateringen",
    reverted:
      "Novogent {{version}} kører igen med de samme data som før opdateringen. Opdateringen blev ikke gennemført.",
    revertFailed:
      "Novogent {{version}} startede heller ikke. Databasen fra før opdateringen ligger i {{file}}. Se hvorfor med novogent logs.",
    revertFailed_app:
      "Novogent {{version}} startede heller ikke. Databasen fra før opdateringen ligger i {{file}}. Se hvorfor under Novogent på denne computer > Output fra serveren i menuen.",
    cannotRevert: "Der er ingen tidligere version at gå tilbage til. Se hvorfor med novogent logs.",
    cannotRevert_app:
      "Der er ingen tidligere version at gå tilbage til. Se hvorfor under Novogent på denne computer > Output fra serveren i menuen.",
  },
  connect: {
    title: "Hvor Novogent kan åbnes fra",
    address: "Den nye adresse",
    done: "Novogent kan nu åbnes på {{url}}.",
  },
  quick: {
    starting: "Åbner en midlertidig adresse",
    ready: "Midlertidig adresse (indtil Ctrl+C)",
    temporary:
      "Alle med adressen kan åbne loginsiden. Den skifter ved hver kørsel; brug novogent connect for at få en fast.",
    closed: "Den midlertidige adresse er lukket.",
  },
  backup: {
    title: "Tager backup af Novogent",
    off: "Backup har ingen gendannelsesnøgle endnu. Slå backup til i appen under Indstillinger > Backup. Nøglen vises kun én gang.",
    steps: {
      hermes:
        "Tager backup af Hermes: alle Bots med samtaler, hukommelse, færdigheder, rutiner og logins",
      database: "Tager backup af Novogents database og fortrolige oplysninger",
      memory: "Tager backup af hukommelsens database",
      archive: "Krypterer backuppen med gendannelsesnøglen, også arbejdsmappen",
      folder: "Kopierer den til backupmappen",
      s3: "Uploader den til lageret",
    },
    problems: {
      off: "Backup har ingen gendannelsesnøgle endnu.",
      notInstalled: "Novogent er ikke installeret her.",
      busy: "En anden backup eller gendannelse er i gang.",
      hermes: "Hermes kunne ikke tage backup af sig selv.",
      database: "Novogents database kunne ikke læses.",
      archive: "Backupfilen kunne ikke skrives. Tjek, om der er plads på disken.",
    },
    done: "Backup taget: {{file}} ({{size}})",
    missingMachines:
      "Backuppen mangler data fra en eller flere Hermes-installationer. Tjek deres forbindelser i Indstillinger > Server, og tag backup igen.",
    missingMemory: "Hukommelsens database er ikke med i backuppen: Dens Honcho kørte ikke.",
    missingHermesFiles: "Hermes udelod nogle filer fra sin del; resten er med i backuppen.",
    folderFailed: "Backuppen kunne ikke kopieres til backupmappen.",
    s3Failed: "Backuppen kunne ikke uploades til lageret.",
  },
  restore: {
    title: "Gendanner en backup",
    noFile: "Der er ingen fil på {{file}}.",
    askKey: "Backuppens gendannelsesnøgle",
    notAKey: "En gendannelsesnøgle begynder med AGE-SECRET-KEY-PQ-1.",
    fetching: "Downloader backuppen fra lageret",
    opening: "Åbner backuppen",
    opened: "Åbnede backuppen fra {{date}}",
    wrongKey: "Gendannelsesnøglen passer ikke til backuppen.",
    notABackup: "Filen er ikke en backup fra Novogent, eller den er beskadiget.",
    summaryTitle: "I backuppen",
    summary: "Lavet {{date}} af Novogent {{novogent}} med Hermes {{hermes}}.",
    summaryMemory: "Hukommelsens database er med.",
    summaryNoMemory: "Hukommelsens database er ikke med.",
    undoPoint: "Tager først backup af denne installation, så gendannelsen kan fortrydes",
    undoPointMade: "Installationen er gemt som backup i {{file}}",
    stopping: "Stopper Novogent og dens Bots",
    steps: {
      hermes: "Lægger Hermes tilbage: alle Bots med samtaler, hukommelse og logins",
      database: "Lægger Novogents database og hemmelighed tilbage",
      workspace: "Lægger arbejdsmappen tilbage",
      memory: "Lægger hukommelsens database tilbage og starter dens Honcho",
    },
    hermesNote: "Hermes udelod nogle filer:",
    hermesRefused: "Hermes afviste backuppen og gendannede intet. Installationen er uændret.",
    unchanged: "Novogent kører igen som før.",
    startYourself: "Start Novogent igen: Installationen har ingen baggrundstjeneste, der gør det.",
    workspaceAside: "Den arbejdsmappe, der var her, er nu {{folder}}.",
    memoryFailed:
      "Hukommelsens Honcho kunne ikke gendannes: {{problem}} Dine Bots kan ikke bruge hukommelsen, før den kører igen.",
    done: "Gendannet. Vil du fortryde, så gendan {{file}} med samme gendannelsesnøgle.",
    failed: "Gendannelsen stoppede, før den var færdig.",
    undo: "En del af backuppen er på plads. Vil du tilbage, så gendan {{file}} med samme gendannelsesnøgle.",
  },
  rollback: {
    incompatible:
      "Denne version kan ikke læse ID’erne på arbejdsområdets Bots. Gendan den tidligere version med dens egen database og dens egne arbejdsmapper.",
    none: "Der er ingen tidligere version at gå tilbage til.",
    done: "Tilbage på {{folder}}.",
  },
  repair: {
    title: "Reparerer Novogents forbindelse til Hermes",
    noVersion:
      "Installationen har ingen version, der kan repareres; kør novogent onboard for at installere den igen.",
    noVersion_app:
      "Installationen har ingen version, der kan repareres. Installer den igen med Novogent på denne computer > Kør installationen igen i menuen.",
    moved: "Novogent kører nu Hermes fra {{to}} (før {{from}})",
    gateway: "Opdaterer Hermes’ baggrundstjeneste til gatewayen",
    gatewayStarted: "Hermes’ baggrundstjeneste til gatewayen er opdateret og kører",
    gatewayFailed: "Hermes’ baggrundstjeneste til gatewayen startede ikke",
    noGatewayService:
      "Der er ingen baggrundstjeneste til gatewayen i denne Hermes-mappe; Novogents server starter gatewayen",
    done: "Repareret: Novogent har forbindelse til Hermes.",
    notDone:
      "Novogent har stadig ingen forbindelse til Hermes. Årsagen står i svaret fra Hermes ovenfor.",
    stopped: "Reparationen er stoppet.",
  },
  uninstall: {
    purgeQuestion:
      "Vil du slette {{home}} med arbejdsområdets database, dets hemmelighed og Novogents Hermes-mappe? Det kan ikke fortrydes.",
    keptData: "Fjernet. Arbejdsområdets data bliver i {{home}}; novogent onboard finder dem igen.",
    keptData_app:
      "Fjernet. Arbejdsområdets data bliver i {{home}}. Installer Novogent på denne computer igen for at finde dem.",
    purged: "Fjernet sammen med alle data.",
  },
};
