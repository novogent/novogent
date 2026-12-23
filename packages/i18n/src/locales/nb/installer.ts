import type { Translated } from "../../translation";

export const installer: Translated = {
  common: {
    yes: "ja",
    no: "nei",
    cancelled:
      "Stoppet. Trinnene som er ferdige, blir stående. Kjør kommandoen på nytt for å fortsette.",
    needsAnswer:
      'Mangler svar på "{{question}}". Kjør kommandoen i en terminal, eller oppgi svaret som et valg (novogent help).',
  },
  companion: {
    title: "Koble Hermes til et arbeidsområde som finnes fra før",
    origin:
      "Skriv inn HTTPS-adressen til arbeidsområdet. På selve serveren kan du bruke http://127.0.0.1 med porten til serveren.",
    name: "Gi Hermes-installasjonen på denne datamaskinen et navn. Bruk samme navn når du vil koble den til igjen.",
    invalidName:
      "Bruk 1–32 små bokstaver fra a til z, sifre eller bindestreker. Begynn med en bokstav eller et siffer.",
    invalidOrigin:
      "Skriv bare inn adressen til arbeidsområdet. En ekstern tilkobling krever HTTPS.",
    secret: "Skriv inn engangskoden for paring fra Innstillinger > Server i arbeidsområdet ditt.",
    code: "Skriv inn hele paringskoden.",
    restore:
      "Vil du gjenopprette en tapt Hermes-installasjon på denne datamaskinen fra en sikkerhetskopi av arbeidsområdet?",
    renewCode:
      "Forny koden for den tapte installasjonen i Innstillinger > Server, og skriv den inn her. Koden viser hvilket arbeidsområde det gjelder.",
    backupFile: "Skriv inn hele stien til eierens .age-sikkerhetskopi på denne datamaskinen.",
    invalidFile: "Skriv inn hele stien til en .age-fil som finnes.",
    installation:
      "Kopier ID-en til den tapte installasjonen fra Innstillinger > Server, og skriv den inn her.",
    invalidInstallation: "Skriv inn hele installasjons-ID-en, med bindestrekene.",
    restoring: "Gjenoppretter den valgte Hermes-installasjonen",
    restoreFailed:
      "Kunne ikke gjenopprette denne installasjonen. Sjekk sikkerhetskopien, arbeidsområdet og installasjons-ID-en. Bruk et nytt navn hvis du vil gjenopprette en annen installasjon.",
    incomplete:
      "Denne mappen inneholder allerede data. Start på nytt med et ledig navn for å gjenopprette sikkerhetskopien.",
    retry:
      "Denne installasjonen venter på å bli koblet sammen. Åpne installasjonsprogrammet, bruk samme navn og adresse til arbeidsområdet, og forny koden for installasjonen i Innstillinger > Server.",
    foreign: "Dette navnet tilhører et annet arbeidsområde. Velg et nytt navn.",
    busy: "Denne Hermes-installasjonen er allerede under sammenkobling eller vedlikehold. Vent til det er ferdig.",
    protected:
      "Denne mappen inneholder separate Hermes-installasjoner. Fjern Novogent uten å slette dataene.",
    options:
      "Du kan vedlikeholde denne tilkoblingen uten å oppdatere Hermes eller slette dataene. Utelat --hermes og --purge.",
    missing:
      "Fant ingen sammenkoblet installasjon med det navnet. Sjekk navnet, eller koble sammen Hermes på nytt.",
    incompatible:
      "Denne installasjonen trenger Hermes {{min}} eller nyere, med gatewayklienten. Sjekk hvilken versjon som er installert på denne datamaskinen.",
    working:
      "Kunne ikke bekrefte at Botene er ledige. Sjekk Hermes, og vent til alt pågående arbeid er ferdig.",
    older:
      "Denne pakken er eldre enn den installerte versjonen. Bruk rollback med samme installasjonsnavn.",
    affected: "Denne endringen berører {{bots}} på {{name}}.",
    maintained: "{{name}} er koblet til arbeidsområdet igjen med Novogent {{version}}.",
    removed:
      "Tilkoblingstjenesten og de installerte versjonene er fjernet. Hermes-mappen, sammenkoblingen og arbeidsområdet er urørt.",
    maintenanceFailed:
      "Vedlikeholdet mislyktes. Sjekk filene til installasjonen og tilkoblingen til arbeidsområdet før du prøver igjen.",
    recovered:
      "Den forrige versjonen er gjenopprettet. Kjør kommandoen på nytt for å prøve endringen igjen.",
    recoveryFailed:
      "Gjenopprettingen ble ikke ferdig. Sjekk Hermes og tilkoblingen til arbeidsområdet, og kjør repair med samme navn.",
    unavailable: "Denne datamaskinen kan ikke kjøre en bakgrunnstjeneste.",
    pairing: "Sjekker arbeidsområdet og Hermes-installasjonen",
    failed:
      "Kunne ikke bekrefte tilkoblingen. Sjekk adressen, og få en ny kode fra eieren av arbeidsområdet.",
    done: "Hermes er sammenkoblet. Se statusen for tilgangssjekkene i Innstillinger > Server.",
  },
  help: {
    companion: "Koble en separat Hermes-installasjon til et arbeidsområde som finnes fra før",
    usage: "Bruk: novogent <command> [options]",
    onboard: "Installer Novogent på denne datamaskinen, eller kjør installasjonen på nytt",
    doctor: "Sjekk denne datamaskinen, Hermes og installasjonen uten å endre noe",
    repair: "Finn Hermes igjen, og reparer det som hindrer Novogent i å få kontakt",
    status: "Vis installasjonen og om den svarer",
    control: "Start, stopp eller start serveren på nytt (med tunnelen)",
    logs: "Vis utdata fra serveren; -f fortsetter å følge med, --tunnel viser utdata fra tunnelen",
    update:
      "Installer denne versjonen og start på nytt; oppdaterer Hermes først når versjonen trenger det, eller med --hermes",
    updateCheck:
      "Prøv oppdateringen på en kopi av dataene og vis hva den ville gjort; versjonen som kjører, blir som den er",
    rollback: "Gå tilbake til versjonen som var installert før denne",
    connect: "Endre hvordan folk når Novogent",
    quick: "Åpne en midlertidig offentlig adresse uten Cloudflare-konto, frem til Ctrl+C",
    serve: "Kjør serveren i denne terminalen (det er dette bakgrunnstjenesten kjører)",
    uninstall:
      "Fjern bakgrunnstjenestene og de installerte versjonene; --purge sletter også dataene",
    backup: "Sikkerhetskopier hele installasjonen nå, slik en planlagt sikkerhetskopi gjør",
    restore:
      "Erstatt dataene i denne installasjonen med en sikkerhetskopi; du blir bedt om gjenopprettingsnøkkelen",
    options: "Valg:",
    home: "Mappen til installasjonen (~/.novogent som standard)",
    lang: "Språket i disse meldingene",
    yes: "Ikke spør om noe, bruk standardsvaret på hvert spørsmål",
    access: "Hvordan folk når Novogent, uten å spørre",
    memory: "Klargjør Honcho for minnet i Docker eller la være, uten å spørre",
  },
  system: {
    title: "Denne datamaskinen",
    checking: "Sjekker denne datamaskinen",
    checked: "Datamaskinen er sjekket",
    lowMemory:
      "Denne datamaskinen har mindre enn 2 GB arbeidsminne. Boter kan jobbe tregt eller stoppe.",
    lowDisk: "Det er mindre enn 5 GB ledig plass på disken.",
    inContainer:
      "Dette ser ut som en container. I en container er det enklere å bruke Novogent-imaget (deploy/docker).",
  },
  node: {
    looking: "Finner Node-versjonen som skal kjøre Novogents server",
    hermes: "Node {{version}} fra Hermes",
    system: "Node {{version}} på denne datamaskinen ({{path}})",
    installing: "Ber Hermes installere sin egen Node",
    installFailed: "Hermes kunne ikke installere Node (avslutningskode {{code}}).",
    missing:
      "Verken Hermes eller denne datamaskinen har Node {{min}} eller nyere, og Hermes kunne ikke installere det.",
  },
  report: {
    os: "{{name}} ({{arch}})",
    memory: "Arbeidsminne: {{free}} GB ledig av {{total}} GB",
    disk: "Disk: {{free}} GB ledig",
    service: "Bakgrunnstjenester: {{manager}}",
    serviceNone:
      "Systemet støtter ikke bakgrunnstjenester; Novogent kjører bare så lenge en terminal er åpen",
    linger:
      "Tjenestene til {{user}} stopper ved utlogging. Kjør dette én gang for å holde Novogent i gang: sudo loginctl enable-linger {{user}}",
    container: "Kjører i en container",
    root: "Kjører som root. En vanlig brukerkonto er tryggere for Boter.",
    tools: "Fant: {{tools}}",
    hermesNone: "Ingen Hermes på denne datamaskinen",
    hermesBroken: "kjører ikke: {{error}}",
    hermesMethod: "installert med {{method}} i {{dir}}",
    hermesOld: "eldre enn {{min}}, den eldste Hermes-versjonen Novogent fungerer med",
    hermesNoClient: "denne Hermes-versjonen har ingen gatewayklient for Node; oppdater den",
    hermesDesktop: "Skrivebordsappen til Hermes er installert: {{path}}",
    hermesContainer: "En Hermes-container kjører: {{name}}",
    homeMissing: "{{path}} finnes ikke ennå",
    home: "{{path}}",
    homeProfiles_one: "{{count}} agent: {{names}}",
    homeProfiles_other: "{{count}} agenter: {{names}}",
    homeModel: "Modell: {{model}} ({{provider}})",
    homeNoModel: "Ingen modell valgt ennå",
    homeGatewayUp: "Gatewayen kjører (v{{version}})",
    homeGatewayDown: "Gatewayen kjører ikke",
    homePluginOn: "Novogents plugin er på ({{target}})",
    homePluginOff: "Novogents plugin er på plass, men slått av ({{target}})",
    homeBotMode: "Inneholder allerede Novogents Boter",
  },
  hermes: {
    title: "Hermes",
    looking: "Ser etter Hermes",
    shared:
      "Stoppet fordi en endring av Hermes kan avbryte arbeid på {{names}}. Sjekk hvilke installasjoner som deler Hermes før du oppdaterer eller reparerer.",
    unknown: "en ukjent lokal installasjon",
    found_one: "Fant {{count}} Hermes-installasjon",
    found_other: "Fant {{count}} Hermes-installasjoner",
    oldQuestion: "Hermes {{version}} er eldre enn {{min}}. Hva vil du gjøre?",
    update: "Oppdater denne Hermes-installasjonen",
    install: "Installer en ny Hermes med det offisielle installasjonsprogrammet",
    stop: "Stopp her",
    stopHint: "Installer Hermes selv, og kjør dette på nytt",
    missingQuestion:
      "Denne datamaskinen har ingen Hermes som Novogent kan bruke. Vil du installere Hermes nå?",
    namedBroken:
      "Hermes-installasjonen som er valgt for Novogent, kjører ikke ({{bin}}: {{problem}}). Ingenting er endret. Reparer den eller velg en annen, og kjør dette på nytt.",
    namedNoClient:
      "Hermes-installasjonen som er valgt for Novogent ({{bin}}), har ingen gatewayklient for Novogent. Ingenting er endret. Oppdater den eller velg en annen, og kjør dette på nytt.",
    stopped: "Stoppet. Installer Hermes ({{url}}), og kjør novogent onboard på nytt.",
    stopped_app:
      "Stoppet. Installer Hermes ({{url}}), og installer Novogent på denne datamaskinen på nytt.",
    updating: "Oppdaterer Hermes med Hermes’ eget oppdateringsprogram",
    updateFailed: "Oppdateringen av Hermes ble avsluttet med kode {{code}}.",
    installing: "Kjører installasjonsprogrammet for Hermes ({{url}})",
    installFailed: "Installasjonsprogrammet for Hermes ble avsluttet med kode {{code}}.",
    installed: "Hermes er installert",
    notSettled:
      "Etter installasjon og oppdatering finnes det fortsatt ingen Hermes som Novogent kan bruke. Kjør novogent doctor for å finne årsaken.",
    notSettled_app:
      "Etter installasjon og oppdatering finnes det fortsatt ingen Hermes som Novogent kan bruke. Se Novogent på denne datamaskinen > Sjekk denne datamaskinen i menyen.",
    preparing: "Klargjør Hermes for arbeidsområdet",
    prepared: "Hermes er klar",
  },
  home: {
    title: "Hermes-mapper",
    question: "Hvor skal Botene i arbeidsområdet bo?",
    separate: "I sin egen Hermes-mappe (anbefalt)",
    separateHint: "{{path}}; din egen Hermes blir som den er",
    existing: "I din egen Hermes",
    existingHint_one: "{{path}}; den ene agenten der blir en Bot",
    existingHint_other: "{{path}}; de {{count}} agentene der blir Boter",
    existingNew: "{{path}}, opprettes nå",
    sharedGateway: "Gatewayen i din egen Hermes kjører, og Novogent bruker den også.",
  },
  workspace: {
    question: "Mappe for filene og prosjektene til Botene",
    absolute: "Oppgi en full sti: en som begynner med /, eller med en stasjonsbokstav på Windows.",
    inRepository:
      "{{repository}} er et git-repo. Boter som jobber der, ville behandlet det som sitt eget prosjekt.",
  },
  port: {
    invalid: "{{port}} er ikke et portnummer (1 til 65535).",
    moved: "Port {{from}} er opptatt; Novogent bruker {{to}}.",
    busy: "Et annet program bruker port {{port}}.",
  },
  access: {
    question: "Hvordan skal folk nå Novogent?",
    addressUsed: "Et annet arbeidsområde bruker denne adressen. Velg et annet vertsnavn.",
    invalidHostname: "Oppgi et vertsnavn som novogent.example.com, uten https://.",
    local: {
      label: "Bare denne datamaskinen",
      hint: "http://localhost; legg til tilgang utenfra når som helst i Innstillinger > Fjerntilgang, eller med novogent connect",
      hint_app:
        "http://localhost; legg til tilgang utenfra når som helst under Novogent på denne datamaskinen i menyen",
    },
    lan: {
      label: "Lokalt nettverk",
      hint: "Telefoner på samme nettverk åpner {{address}}",
      none: "Denne datamaskinen har ingen adresse på et lokalt nettverk.",
      passkeys:
        "Nettlesere tillater tilgangsnøkler og varsler bare over HTTPS eller på localhost. Logg inn med passord når du bruker en adresse på det lokale nettverket.",
    },
    cloudflare: {
      label: "Cloudflare Tunnel (anbefalt for tilgang utenfra)",
      hint: "En fast https-adresse på ditt eget domene uten åpne porter; krever en Cloudflare-konto med domenet",
      hostname: "Adresse på domenet ditt",
      downloading: "Laster ned cloudflared",
      downloaded: "cloudflared er lastet ned",
      needsLogin:
        "Du trenger en nettleser for å logge inn på Cloudflare. Kjør novogent connect i en terminal, eller bruk et token i stedet (cloudflare-token).",
      loginNote:
        "En Cloudflare-side åpnes i nettleseren: logg inn, velg domenet og godkjenn. Åpnes ingen nettleser, kan du åpne lenken som cloudflared skriver ut.",
      loginFailed: "Innloggingen på Cloudflare ble ikke fullført.",
      downloadFailed: "Kunne ikke laste ned cloudflared.",
      creating: "Setter opp tunnelen",
      tunnelFailed: "Kunne ikke sette opp tunnelen.",
      routing: "Peker adressen til tunnelen",
      recordExists:
        "{{host}} peker allerede et annet sted. Vil du peke adressen til denne tunnelen i stedet?",
      routeFailed: "Kunne ikke opprette DNS-oppføringen.",
    },
    cloudflareToken: {
      label: "Cloudflare Tunnel med token",
      hint: "Opprett tunnelen i kontrollpanelet til Cloudflare og lim inn tokenet; trenger ingen nettleser her",
      steps:
        "1. I kontrollpanelet til Cloudflare: Zero Trust > Networks > Tunnels > Create a tunnel (Cloudflared).\n2. Legg til et public hostname, og sett service til {{service}}\n3. Kopier tokenet fra installasjonskommandoen som vises der (den lange teksten etter --token).",
      token: "Tunneltoken",
      invalid: "Dette ser ikke ut som et tunneltoken.",
    },
    tailscale: {
      label: "Tailscale (privat nettverk)",
      ready: "Enhetene dine på tailnettet åpner https://{{name}}",
      stopped: "Tailscale er installert, men ikke koblet til. Kjør tailscale up først.",
      missing: "Tailscale er ikke installert (tailscale.com/download).",
      serving: "Slår på tailnet-adressen",
      serveFailed:
        "tailscale serve mislyktes. Du må kanskje slå på HTTPS for tailnettet i administrasjonskonsollen til Tailscale, og uten sudo krever Tailscale at du kjører dette én gang: sudo tailscale set --operator=$USER",
    },
    proxy: {
      address:
        "IP-adressen til datamaskinen proxyen kjører på (Novogent stoler bare på det denne adressen oppgir om hvem som kobler seg til)",
      invalidAddress: "Oppgi en IP-adresse, for eksempel 192.168.1.10.",
      label: "Eget domene og omvendt proxy",
      hint: "Caddy, nginx, Traefik eller en annen proxy foran denne datamaskinen",
      url: "Adressen folk åpner",
      invalid: "Oppgi en fullstendig adresse, for eksempel https://novogent.example.com.",
      remote:
        "Kjører proxyen på en annen datamaskin? Da lytter Novogent på nettverket, ikke bare på denne datamaskinen.",
      snippet: "Proxyinnstillinger (også lagret i {{folder}})",
    },
  },
  app: {
    installing: "Installerer Novogent",
    installed: "Novogent {{folder}} er installert",
  },
  plugin: {
    enabling: "Slår på Novogents plugin i Hermes",
    enabled: "Pluginen er på",
    keptFolder: "Pluginmappen er ikke endret",
    keptFolderNote:
      "Hermes har allerede en egen plugins/novogent-mappe, så den er ikke endret. Fjern den og kjør dette på nytt for å bruke pluginen i denne versjonen.",
    reloading: "Laster den nye pluginen inn i Hermes",
    reloaded_one: "Hermes kjører den nye pluginen for {{count}} Bot",
    reloaded_other: "Hermes kjører den nye pluginen for {{count}} Boter",
    noGateway: "Gatewayen til Hermes kjører ikke; den laster den nye pluginen når den starter",
    notReloaded: "Hermes beholdt den forrige pluginen",
    reloadFailed:
      "Hermes beholder den forrige pluginen for {{bots}} til gatewayen starter på nytt (hermes gateway restart).",
    reloadFailed_app:
      "Hermes beholder den forrige pluginen for {{bots}} til gatewayen starter på nytt, for eksempel når denne datamaskinen starter på nytt.",
  },
  gateway: {
    installing: "Setter opp gatewayen til Hermes som en bakgrunnstjeneste",
    installed: "Gatewaytjenesten til Hermes er klar",
    failed:
      "Kunne ikke sette opp gatewaytjenesten til Hermes; Novogents server starter gatewayen når den trengs",
    stopping: "Stopper Hermes-gatewayen for Novogents Boter",
    stopped: "Gatewayen til Hermes er stoppet",
    notStopped: "Gatewayen til Hermes stoppet ikke; Botene fortsetter å jobbe til den avsluttes",
    checking: "Sjekker at Novogent får kontakt med Hermes",
    reachable: "Novogent har kontakt med Hermes",
    unreachable: "Novogent får ikke kontakt med Hermes",
    reasonTitle: "Dette sier Hermes",
    repairLater:
      "Botene kan ikke svare før Novogent får kontakt med Hermes. Når problemet over er løst, kjører du novogent repair for å sjekke og reparere tilkoblingen.",
    repairLater_app:
      "Botene kan ikke svare før Novogent får kontakt med Hermes. Når problemet over er løst, velger du Novogent på denne datamaskinen > Reparer tilkoblingen til Hermes i menyen.",
  },
  service: {
    installing: "Setter opp bakgrunnstjenesten",
    installed: "Bakgrunnstjenesten er klar ({{manager}})",
    starting: "Starter Novogent",
    started: "Novogent er startet",
    unavailable: "Denne datamaskinen støtter ikke bakgrunnstjenester. Start Novogent selv.",
    linger:
      "Tjenestene til {{user}} stopper ved utlogging. Kjør dette én gang for å holde Novogent i gang: sudo loginctl enable-linger {{user}}",
    lingerOn: "Novogent fortsetter å kjøre etter at du har logget ut",
    runYourself: "Start Novogent med",
  },
  health: {
    waiting: "Venter på svar fra serveren",
    up: "Serveren svarer (v{{version}})",
    timeout: "Serveren svarte ikke innen 90 sekunder",
    failed: "Novogent startet ikke.",
    logsTitle: "Finn årsaken med",
  },
  done: {
    title: "Novogent er klar",
    open: "Åpne {{url}}",
    addresses: "Svarer også på:",
    ownerLink: "Opprett eierkontoen for arbeidsområdet med denne lenken. Oppsettkoden følger med:",
    ownerCode: "Oppsettkode hvis du skriver inn adressen selv: {{code}}",
    model: "Så ber appen om en modellkonto, og den første Boten venter i chatten sin.",
    connectLater: "For å nå Novogent fra telefonen eller andre steder: novogent connect",
    outro: "Ferdig.",
  },
  onboard: {
    title: "Novogent {{version}}",
    again:
      "Novogent {{version}} er allerede installert i {{home}}. Denne kjøringen beholder dataene i arbeidsområdet og endrer bare det du velger.",
    applying: "Installerer",
    stopped: "Installasjonen er stoppet.",
  },
  doctor: {
    title: "Novogent-sjekk",
    noInstall: "Novogent er ikke installert i {{home}} ennå (novogent onboard).",
    noInstall_app: "Novogent er ikke installert i {{home}} ennå.",
    done: "Sjekken er ferdig; ingenting er endret.",
  },
  status: {
    title: "Installasjon",
    version: "Versjon {{version}} ({{root}})",
    address: "Adresse: {{url}}",
    access: "Tilgang via: {{kind}}",
    workspace: "Arbeidsmappe: {{path}}",
    hermes: "Hermes: {{bin}}, mappe {{home}}",
    server: "Servertjeneste: {{state}}",
    tunnel: "Tunneltjeneste: {{state}}",
    noService: "Ingen bakgrunnstjeneste; startes manuelt",
    up: "Svarer (v{{version}})",
    down: "Svarer ikke",
    ownerLink: "Opprett eierkonto (frem til den første kontoen finnes): {{link}}",
    memory: "Minne (Honcho): {{url}}, {{state}}",
    memoryUp: "kjører",
    memoryDown: "stoppet",
    memoryUnknown: "Docker svarer ikke",
    kinds: {
      local: "bare denne datamaskinen",
      lan: "lokalt nettverk",
      cloudflare: "Cloudflare Tunnel",
      "cloudflare-token": "Cloudflare Tunnel med token",
      tailscale: "Tailscale",
      proxy: "eget domene og omvendt proxy",
    },
  },
  manage: {
    notInstalled: "Novogent er ikke installert i {{home}} (novogent onboard).",
    notInstalled_app: "Novogent er ikke installert i {{home}}.",
    noService: "Denne installasjonen har ingen bakgrunnstjeneste; kjør den med novogent serve.",
    noService_app:
      "Denne installasjonen kjører uten bakgrunnstjeneste, så appen kan ikke starte eller stoppe den.",
    started: "Startet",
    stopped: "Stoppet",
    restarted: "Startet på nytt",
    restartYourself: "Start novogent serve på nytt der det kjører, for å bruke den nye versjonen.",
    restartYourself_app: "Start Novogent på nytt der det kjører, for å bruke den nye versjonen.",
  },
  memory: {
    ask: "Vil du sette opp minnet på denne datamaskinen? Novogent laster ned Honcho, tjenesten bak minnet, i Docker nå, og starter den når du har valgt modeller for minnet i appen.",
    preparing: "Laster ned Honcho for minnet (tar noen minutter første gang)",
    prepared: "Honcho for minnet er lastet ned",
    turnOn:
      "For å slå på minnet velger du modeller for det i appen under Innstillinger > Minne og trykker på «Sett opp minnet».",
    elsewhere:
      "Minnet kjører på Honcho. På Linux og macOS setter Novogent det opp for deg, men her kobler du til en Honcho du kjører selv, i appen under Innstillinger > Minne.",
    docker: {
      missing:
        "Minnet kjører på Honcho i Docker, som ikke finnes på denne datamaskinen. Installer Docker med Compose, og sett opp minnet i appen under Innstillinger > Minne.",
      stopped:
        "Minnet kjører på Honcho i Docker, som ikke kjører nå. Start Docker, og sett opp minnet i appen under Innstillinger > Minne.",
      denied:
        "Minnet kjører på Honcho i Docker, som avviser denne brukerkontoen. Legg kontoen til i docker-gruppen, og sett opp minnet i appen under Innstillinger > Minne.",
    },
    problems: {
      unsupported: "Det er bare på Linux og macOS at Novogent selv setter opp Honcho for minnet.",
      noDocker: "Docker med Compose mangler.",
      dockerStopped: "Docker kjører ikke.",
      dockerDenied: "Docker avviser denne brukerkontoen.",
      portsBusy: "Et annet program bruker portene som Honcho trenger.",
      download:
        "Kunne ikke laste ned Honcho for minnet. Prøv igjen i appen under Innstillinger > Minne.",
      start: "Honcho for minnet startet ikke.",
      timeout: "Honcho for minnet svarte ikke i tide.",
      database: "Kunne ikke lese eller skrive til minnedatabasen.",
    },
    failed:
      "Kunne ikke klargjøre Honcho for minnet. Prøv igjen i appen under Innstillinger > Minne.",
    updating: "Oppdaterer Honcho for minnet",
    updated: "Honcho for minnet er oppdatert",
    updateFailed: "Honcho for minnet ble ikke oppdatert",
    updateFailedNote:
      "Honcho for minnet kjører fortsatt på den forrige versjonen. Sjekk at Docker kjører, og oppdater på nytt.",
  },
  update: {
    title: "Oppdaterer Novogent",
    done: "Oppdatert.",
    same: "Novogent {{version}} kjører allerede denne utgaven.",
    older:
      "Denne pakken inneholder {{version}}, som er eldre enn den installerte {{installed}}. Gå tilbake til en tidligere versjon med novogent rollback.",
    older_app:
      "Denne appen inneholder {{version}}, som er eldre enn den installerte {{installed}}. Vil du ha en tidligere versjon, velger du Novogent på denne datamaskinen > Gå tilbake til forrige versjon i menyen.",
    busy: "En sikkerhetskopiering eller gjenoppretting pågår. Oppdater når den er ferdig.",
    checkTitle: "Sjekker oppdateringen til Novogent {{version}}",
    checkInstalled: "Pakkene i den nye versjonen lar seg installere",
    checkBefore: "Før du oppdaterer",
    checkOneWay:
      "Denne oppdateringen gir Botene nye identiteter, og når den er fullført, kan ikke novogent rollback angre den. Ta en kopi av disken på denne datamaskinen først.",
    checkHermes:
      "Oppdateringen oppgraderer også Hermes til nyeste versjon, og det kan ikke angres.",
    checkUntried:
      "Sjekken kan ikke teste om den nye versjonen starter. Hvis den ikke gjør det, går oppdateringen tilbake til denne versjonen.",
    checkDone:
      "Oppdateringen fungerer på en kopi av dataene dine. Ingenting er endret: Novogent {{version}} kjørte hele tiden. Kjør novogent update for å installere.",
    checkFailed:
      "Oppdateringen ville stoppet her. Ingenting er endret: Novogent {{version}} kjørte hele tiden.",
    diskFilled:
      "Disken ble full mens minnedatabasen ble lagret. Frigjør plass, og oppdater på nytt.",
    noRoom: "Oppdateringen trenger {{needed}} ledig plass på denne disken, som har {{free}}.",
    hermesNeeded:
      "Denne versjonen trenger Hermes {{min}} eller nyere, og {{version}} er installert. Hermes oppdateres når den nye versjonen er prøvd på en kopi av dataene dine.",
    hermesOld:
      "Hermes er fortsatt på {{version}}, og denne versjonen av Novogent trenger {{min}} eller nyere. Novogent er ikke endret. Oppdater Hermes, og oppdater Novogent på nytt.",
    hermesUntested:
      "Denne versjonen av Novogent er ikke testet med Hermes {{version}} ennå; den nyeste som er testet, er {{tested}}. Innstillinger > Server viser om noen del av Novogent er berørt.",
    stopping: "Stopper serveren",
    stopped: "Serveren er stoppet",
    saving: "Lagrer databasen slik den er",
    saved: "Databasen er lagret i {{file}}",
    savingMemory: "Lagrer minnedatabasen",
    memorySaved: "Minnedatabasen er lagret i {{file}}",
    memoryNotSaved:
      "Kunne ikke lagre minnedatabasen, så minnet blir værende på den nåværende versjonen denne gangen.",
    memoryKept:
      "Minnet blir værende på den nåværende versjonen, fordi databasen ikke kunne lagres først.",
    trying: "Prøver databaseendringene i den nye versjonen på en kopi",
    tried_one: "{{count}} databaseendring gikk gjennom uten feil",
    tried_other: "{{count}} databaseendringer gikk gjennom uten feil",
    noChanges: "Denne versjonen endrer ingenting i databasen",
    transferring: "Bekrefter Botenes identitet og dataene i arbeidsområdet",
    transferred: "Dataene i arbeidsområdet og koblingene til Botene er bekreftet",
    incompatible:
      "Denne utgaven kan ikke åpne alle arbeidsområdene. Velg en utgave som støtter dem.",
    protected:
      "Denne installasjonen inneholder flere arbeidsområder. Avinstaller uten å slette dataene deres.",
    savedTransfer:
      "Det finnes allerede en tidligere database for denne utgaven. Gjenopprettingsfilene er bevart.",
    uncertain:
      "Noen oppføringer kunne ikke bekreftes. Bruk den opprinnelige Hermes-installasjonen, historikken til Botene og arbeidsmappen.",
    unverified: {
      home: "{{subject}} er ikke som da denne installasjonen ble satt opp. Sett tilbake den opprinnelige Hermes-mappen, pluginlenken og arbeidsmappen, og oppdater på nytt.",
      renamed:
        "Boten {{subject}} har hatt et annet navn før, så de eldre oppføringene kan ikke skilles fra oppføringene til en annen Bot.",
      older:
        "{{subject}} er eldre enn Boten med det navnet, og kan tilhøre en tidligere Bot. En kopiert eller gjenopprettet Hermes-mappe ser også nyere ut enn oppføringene sine.",
      history:
        "Handlingene som er registrert for Boten {{subject}}, ligger i historikken til en annen Bot, og kan tilhøre den.",
      folder: "{{subject}} er en lenke. Legg selve mappen der, og oppdater på nytt.",
      database: "Databasen er ikke skrevet av en utgitt versjon ({{subject}}).",
      record: "Kunne ikke lese denne oppføringen: {{subject}}.",
      changed: "{{subject}} ble endret mens oppdateringen kjørte. Oppdater på nytt.",
    },
    deletedBots:
      "Oppføringene og filene til slettede Boter er beholdt under sin egen identitet: {{names}}.",
    severalPeople:
      "Nå har hver person sine egne chatter. Den første eieren beholder chattene som finnes fra før, og alle andre kontoer kan chatte med alle Boter og gi dem oppgaver. Endre dette i Innstillinger > Personer.",
    unclaimed_one:
      "Det er ikke registrert hvem som satte opp {{count}} rutine eller kort, så foreløpig har det bare lesetilgang. Åpne det og lagre, så handler det på dine vegne.",
    unclaimed_other:
      "Det er ikke registrert hvem som satte opp {{count}} rutiner og kort, så foreløpig har de bare lesetilgang. Åpne og lagre hvert av dem, så handler de på dine vegne.",
    trialFailed: "Databaseendringene i den nye versjonen mislyktes på kopien",
    stoppedBy: "Dette stoppet oppdateringen",
    unchanged: "Ingenting er endret: Novogent {{version}} kjører igjen, med dataene slik de var.",
    stillDown:
      "Ingenting er endret, men Novogent {{version}} svarte ikke etter omstarten. Finn årsaken med novogent logs.",
    stillDown_app:
      "Ingenting er endret, men Novogent {{version}} svarte ikke etter omstarten. Finn årsaken under Novogent på denne datamaskinen > Utdata fra serveren i menyen.",
    waiting: "Venter på svar fra Novogent {{version}}",
    noAnswer: "Novogent {{version}} svarte ikke",
    didNotStart: "Novogent {{version}} startet ikke.",
    serverOutput: "Siste utdata fra serveren:",
    reverting: "Går tilbake til {{version}}, med databasen slik den var før oppdateringen",
    reverted:
      "Novogent {{version}} kjører igjen, med dataene slik de var før oppdateringen. Oppdateringen ble ikke installert.",
    revertFailed:
      "Novogent {{version}} startet heller ikke. Databasen slik den var før oppdateringen, ligger i {{file}}. Finn årsaken med novogent logs.",
    revertFailed_app:
      "Novogent {{version}} startet heller ikke. Databasen slik den var før oppdateringen, ligger i {{file}}. Finn årsaken under Novogent på denne datamaskinen > Utdata fra serveren i menyen.",
    cannotRevert:
      "Det finnes ingen tidligere versjon å gå tilbake til. Finn årsaken med novogent logs.",
    cannotRevert_app:
      "Det finnes ingen tidligere versjon å gå tilbake til. Finn årsaken under Novogent på denne datamaskinen > Utdata fra serveren i menyen.",
  },
  connect: {
    title: "Hvordan folk når Novogent",
    address: "Den nye adressen",
    done: "Folk når Novogent på {{url}}.",
  },
  quick: {
    starting: "Åpner en midlertidig adresse",
    ready: "Midlertidig adresse (frem til Ctrl+C)",
    temporary:
      "Alle som har denne adressen, kommer til innloggingssiden. Den endres for hver kjøring; bruk novogent connect hvis du vil ha en fast adresse.",
    closed: "Den midlertidige adressen er stengt.",
  },
  backup: {
    title: "Sikkerhetskopierer Novogent",
    off: "Sikkerhetskopieringen har ingen gjenopprettingsnøkkel ennå. Slå på sikkerhetskopiering i appen under Innstillinger > Sikkerhetskopiering; nøkkelen vises bare én gang.",
    steps: {
      hermes:
        "Sikkerhetskopierer Hermes: alle Botene med samtaler, minne, ferdigheter, rutiner og innlogginger",
      database: "Sikkerhetskopierer Novogents database og hemmelige nøkler",
      memory: "Sikkerhetskopierer minnedatabasen",
      archive: "Krypterer sikkerhetskopien, også arbeidsmappen, med gjenopprettingsnøkkelen",
      folder: "Kopierer den til mappen for sikkerhetskopier",
      s3: "Laster den opp til lagringen",
    },
    problems: {
      off: "Sikkerhetskopieringen har ingen gjenopprettingsnøkkel ennå.",
      notInstalled: "Novogent er ikke installert her.",
      busy: "En annen sikkerhetskopiering eller gjenoppretting pågår.",
      hermes: "Hermes kunne ikke sikkerhetskopiere seg selv.",
      database: "Kunne ikke lese Novogents database.",
      archive: "Kunne ikke skrive sikkerhetskopien. Sjekk om det er ledig plass på disken.",
    },
    done: "Sikkerhetskopiert: {{file}} ({{size}})",
    missingMachines:
      "Denne sikkerhetskopien mangler data fra én eller flere Hermes-installasjoner. Sjekk tilkoblingene deres i Innstillinger > Server, og sikkerhetskopier på nytt.",
    missingMemory: "Minnedatabasen er ikke med i denne sikkerhetskopien, fordi Honcho ikke kjørte.",
    missingHermesFiles: "Hermes utelot noen filer fra sin del; resten er med i sikkerhetskopien.",
    folderFailed: "Kunne ikke kopiere til mappen for sikkerhetskopier.",
    s3Failed: "Kunne ikke laste opp til lagringen.",
  },
  restore: {
    title: "Gjenoppretter en sikkerhetskopi",
    noFile: "Det finnes ingen fil på {{file}}.",
    askKey: "Gjenopprettingsnøkkelen til sikkerhetskopien",
    notAKey: "En gjenopprettingsnøkkel begynner med AGE-SECRET-KEY-PQ-1.",
    fetching: "Laster ned sikkerhetskopien fra lagringen",
    opening: "Åpner sikkerhetskopien",
    opened: "Åpnet sikkerhetskopien fra {{date}}",
    wrongKey: "Denne gjenopprettingsnøkkelen åpner ikke sikkerhetskopien.",
    notABackup: "Denne filen er ikke en sikkerhetskopi fra Novogent, eller så er den skadet.",
    summaryTitle: "I sikkerhetskopien",
    summary: "Laget {{date}} av Novogent {{novogent}}, med Hermes {{hermes}}.",
    summaryMemory: "Minnedatabasen er med.",
    summaryNoMemory: "Minnedatabasen er ikke med.",
    undoPoint: "Sikkerhetskopierer denne installasjonen først, så gjenopprettingen kan angres",
    undoPointMade: "Denne installasjonen er sikkerhetskopiert i {{file}}",
    stopping: "Stopper Novogent og Botene",
    steps: {
      hermes: "Gjenoppretter Hermes: alle Botene med samtaler, minne og innlogginger",
      database: "Gjenoppretter Novogents database og hemmelige nøkkel",
      workspace: "Gjenoppretter arbeidsmappen",
      memory: "Gjenoppretter minnedatabasen og starter Honcho",
    },
    hermesNote: "Hermes utelot noen filer:",
    hermesRefused:
      "Hermes avviste sikkerhetskopien og gjenopprettet ingenting. Denne installasjonen er uendret.",
    unchanged: "Novogent kjører igjen som før.",
    startYourself:
      "Start Novogent igjen selv: denne installasjonen har ingen bakgrunnstjeneste som gjør det.",
    workspaceAside: "Arbeidsmappen som lå her, er nå {{folder}}.",
    memoryFailed:
      "Kunne ikke gjenopprette Honcho for minnet: {{problem}} Botene får ikke tilgang til minnet før Honcho kjører igjen.",
    done: "Gjenopprettet. Vil du angre, gjenoppretter du {{file}} med samme gjenopprettingsnøkkel.",
    failed: "Gjenopprettingen stoppet før den var ferdig.",
    undo: "En del av sikkerhetskopien er på plass. Vil du gå tilbake, gjenoppretter du {{file}} med samme gjenopprettingsnøkkel.",
  },
  rollback: {
    incompatible:
      "Denne versjonen kan ikke lese Bot-ID-ene i arbeidsområdet. Gjenopprett den tidligere versjonen med sin egen database og sine egne arbeidsmapper.",
    none: "Det finnes ingen tidligere versjon å gå tilbake til.",
    done: "Tilbake på {{folder}}.",
  },
  repair: {
    title: "Reparerer Novogents tilkobling til Hermes",
    noVersion:
      "Denne installasjonen har ingen versjon å reparere; kjør novogent onboard for å installere på nytt.",
    noVersion_app:
      "Denne installasjonen har ingen versjon å reparere. Installer på nytt med Novogent på denne datamaskinen > Kjør installasjonen på nytt i menyen.",
    moved: "Novogent kjører nå Hermes fra {{to}} (tidligere {{from}})",
    gateway: "Oppdaterer gatewaytjenesten til Hermes",
    gatewayStarted: "Gatewaytjenesten til Hermes er oppdatert og kjører",
    gatewayFailed: "Gatewaytjenesten til Hermes startet ikke",
    noGatewayService:
      "Ingen gatewaytjeneste i denne Hermes-mappen; Novogents server starter gatewayen",
    done: "Reparert: Novogent har kontakt med Hermes.",
    notDone: "Novogent får fortsatt ikke kontakt med Hermes; svaret fra Hermes over viser årsaken.",
    stopped: "Reparasjonen er stoppet.",
  },
  uninstall: {
    purgeQuestion:
      "Vil du slette {{home}} med databasen for arbeidsområdet, den hemmelige nøkkelen og Novogents Hermes-mappe? Dette kan ikke angres.",
    keptData:
      "Fjernet. Dataene i arbeidsområdet ligger fortsatt i {{home}}; novogent onboard finner dem igjen.",
    keptData_app:
      "Fjernet. Dataene i arbeidsområdet ligger fortsatt i {{home}}, og du får dem tilbake hvis du installerer Novogent på denne datamaskinen igjen.",
    purged: "Fjernet, med alle data.",
  },
};
