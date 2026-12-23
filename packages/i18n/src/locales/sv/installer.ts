import type { Translated } from "../../translation";

export const installer: Translated = {
  common: {
    yes: "ja",
    no: "nej",
    cancelled:
      "Avbrutet. Stegen som redan är klara ligger kvar. Kör kommandot igen för att fortsätta.",
    needsAnswer:
      'Inget svar på "{{question}}". Kör kommandot i en terminal eller ange svaret med en flagga (novogent help).',
  },
  companion: {
    title: "Anslut Hermes till en befintlig arbetsyta",
    origin:
      "Ange arbetsytans HTTPS-adress. På själva servern går det också bra med http://127.0.0.1 och serverns port.",
    name: "Ge Hermes-installationen på den här datorn ett namn. Använd samma namn när du ansluter den igen.",
    invalidName:
      "Använd 1–32 tecken: små bokstäver från a till z, siffror eller bindestreck. Börja med en bokstav eller en siffra.",
    invalidOrigin: "Ange bara arbetsytans adress. Anslutning utifrån kräver HTTPS.",
    secret: "Ange engångskoden för parkoppling från Inställningar > Server i arbetsytan.",
    code: "Ange hela parkopplingskoden.",
    restore:
      "Vill du återställa en förlorad Hermes-installation från en säkerhetskopia av arbetsytan på den här datorn?",
    renewCode:
      "Förnya koden för den förlorade installationen under Inställningar > Server och ange den här. Koden visar vilken arbetsyta det gäller.",
    backupFile: "Ange hela sökvägen till ägarens säkerhetskopia (.age) på den här datorn.",
    invalidFile: "Ange hela sökvägen till en .age-fil som finns.",
    installation:
      "Kopiera den förlorade installationens ID från Inställningar > Server och ange det här.",
    invalidInstallation: "Ange hela installations-ID:t, med bindestrecken.",
    restoring: "Återställer den valda Hermes-installationen",
    restoreFailed:
      "Det gick inte att återställa installationen. Kontrollera säkerhetskopian, arbetsytan och installations-ID:t. Välj ett nytt namn om du vill återställa en annan installation.",
    incomplete:
      "Mappen innehåller redan data. Börja om med ett namn som inte används om du vill återställa säkerhetskopian.",
    retry:
      "Installationen väntar på att parkopplas. Öppna installationsprogrammet, använd samma namn och samma adress till arbetsytan och förnya installationens kod under Inställningar > Server.",
    foreign: "Namnet hör till en annan arbetsyta. Välj ett nytt namn.",
    busy: "Hermes-installationen håller redan på att parkopplas eller underhållas. Vänta tills det är klart.",
    protected:
      "Mappen innehåller separata Hermes-installationer. Ta bort Novogent utan att radera data.",
    options:
      "Anslutningen kan underhållas utan att Hermes uppdateras eller data raderas. Ta bort --hermes och --purge.",
    missing:
      "Det finns ingen parkopplad installation med det namnet. Kontrollera namnet eller parkoppla Hermes igen.",
    incompatible:
      "Installationen kräver Hermes {{min}} eller senare med tillhörande gateway-klient. Kontrollera vilken version som är installerad på den här datorn.",
    working:
      "Det gick inte att bekräfta att Botarna är lediga. Kontrollera Hermes och vänta tills pågående arbete är klart.",
    older:
      "Paketet är äldre än den installerade versionen. Använd rollback med samma installationsnamn.",
    affected: "Ändringen påverkar {{bots}} på {{name}}.",
    maintained: "{{name}} är ansluten till arbetsytan igen med Novogent {{version}}.",
    removed:
      "Anslutningens bakgrundstjänst och de installerade versionerna har tagits bort. Hermes-mappen, parkopplingen och arbetsytan finns kvar.",
    maintenanceFailed:
      "Underhållet misslyckades. Kontrollera installationens filer och anslutningen till arbetsytan innan du försöker igen.",
    recovered:
      "Den tidigare versionen har återställts. Kör kommandot igen för att göra ett nytt försök.",
    recoveryFailed:
      "Återställningen blev inte klar. Kontrollera Hermes och anslutningen till arbetsytan och kör sedan repair med samma namn.",
    unavailable: "Den här datorn kan inte köra bakgrundstjänster.",
    pairing: "Kontrollerar arbetsytan och Hermes-installationen",
    failed:
      "Det gick inte att verifiera anslutningen. Kontrollera adressen och be arbetsytans ägare om en ny kod.",
    done: "Hermes är parkopplat. Under Inställningar > Server ser du hur det går med åtkomstkontrollerna.",
  },
  help: {
    companion: "Anslut en separat Hermes-installation till en befintlig arbetsyta",
    usage: "Användning: novogent <command> [flaggor]",
    onboard: "Installera Novogent på den här datorn eller kör installationen igen",
    doctor: "Kontrollera datorn, Hermes och installationen utan att ändra något",
    repair: "Hitta Hermes igen och åtgärda det som hindrar Novogent från att nå det",
    status: "Visa installationen och om den svarar",
    control: "Starta, stoppa eller starta om servern (och tunneln)",
    logs: "Visa serverns logg; -f fortsätter följa den, --tunnel visar tunnelns",
    update:
      "Installera den här versionen och starta om; Hermes uppdateras före Novogent om versionen kräver det eller om du anger --hermes",
    updateCheck:
      "Prova uppdateringen på en kopia av dina data och se vad den skulle göra; versionen som körs påverkas inte",
    rollback: "Gå tillbaka till versionen som var installerad före den här",
    connect: "Ändra hur Novogent nås",
    quick: "Öppna en tillfällig publik adress utan Cloudflare-konto, fram till Ctrl+C",
    serve: "Kör servern i den här terminalen (det är det här bakgrundstjänsten kör)",
    uninstall:
      "Ta bort bakgrundstjänsterna och de installerade versionerna; --purge raderar också data",
    backup: "Säkerhetskopiera hela installationen nu, på samma sätt som enligt schemat",
    restore:
      "Ersätt installationens data med en säkerhetskopia; frågar efter återställningsnyckeln",
    options: "Flaggor:",
    home: "Installationens mapp (~/.novogent som standard)",
    lang: "Språket i de här meddelandena",
    yes: "Ställ inga frågor och använd standardvärdet för varje fråga",
    access: "Hur Novogent nås, utan att fråga",
    memory: "Förbered Honcho för minnet i Docker, eller låt bli, utan att fråga",
  },
  system: {
    title: "Den här datorn",
    checking: "Kontrollerar datorn",
    checked: "Datorn har kontrollerats",
    lowMemory: "Datorn har mindre än 2 GB arbetsminne. Botarna kan bli långsamma eller stanna.",
    lowDisk: "Mindre än 5 GB ledigt på disken.",
    inContainer:
      "Det här ser ut som en container. Då är det enklare att använda Novogents avbildning (deploy/docker).",
  },
  node: {
    looking: "Letar efter den Node som ska köra Novogents server",
    hermes: "Node {{version}} från Hermes",
    system: "Node {{version}} på den här datorn ({{path}})",
    installing: "Ber Hermes installera sin Node",
    installFailed: "Hermes kunde inte installera sin Node (felkod {{code}}).",
    missing:
      "Varken Hermes eller den här datorn har Node {{min}} eller senare, och Hermes kunde inte installera det.",
  },
  report: {
    os: "{{name}} ({{arch}})",
    memory: "Arbetsminne: {{free}} GB ledigt av {{total}} GB",
    disk: "Disk: {{free}} GB ledigt",
    service: "Bakgrundstjänster: {{manager}}",
    serviceNone:
      "Datorn har inget som hanterar bakgrundstjänster; Novogent är bara igång så länge en terminal är öppen",
    linger:
      "Bakgrundstjänster för {{user}} stoppas vid utloggning. Kör det här en gång så fortsätter Novogent vara igång: sudo loginctl enable-linger {{user}}",
    container: "Körs i en container",
    root: "Körs som root. Ett vanligt användarkonto är säkrare för Botarna.",
    tools: "Hittade: {{tools}}",
    hermesNone: "Hermes finns inte på den här datorn",
    hermesBroken: "går inte att köra: {{error}}",
    hermesMethod: "installerat med {{method}} i {{dir}}",
    hermesOld: "äldre än {{min}}, den äldsta version av Hermes som Novogent fungerar med",
    hermesNoClient: "saknar gateway-klient för Node; uppdatera Hermes",
    hermesDesktop: "Hermes datorapp är installerad: {{path}}",
    hermesContainer: "En Hermes-container är igång: {{name}}",
    homeMissing: "{{path}} finns inte än",
    home: "{{path}}",
    homeProfiles_one: "{{count}} agent: {{names}}",
    homeProfiles_other: "{{count}} agenter: {{names}}",
    homeModel: "Modell: {{model}} ({{provider}})",
    homeNoModel: "Ingen modell vald än",
    homeGatewayUp: "Gatewayen är igång (v{{version}})",
    homeGatewayDown: "Gatewayen är inte igång",
    homePluginOn: "Novogents tillägg är på ({{target}})",
    homePluginOff: "Novogents tillägg är länkat men avstängt ({{target}})",
    homeBotMode: "Här finns redan Novogents Botar",
  },
  hermes: {
    title: "Hermes",
    looking: "Letar efter Hermes",
    shared:
      "Avbrutet, eftersom en ändring av Hermes kan störa pågående arbete på {{names}}. Kontrollera vilka installationer som delar Hermes innan du uppdaterar eller reparerar.",
    unknown: "en okänd lokal installation",
    found_one: "Hittade {{count}} Hermes-installation",
    found_other: "Hittade {{count}} Hermes-installationer",
    oldQuestion: "Hermes {{version}} är äldre än {{min}}. Vad vill du göra?",
    update: "Uppdatera Hermes",
    install: "Installera ett nytt Hermes med det officiella installationsprogrammet",
    stop: "Avbryt här",
    stopHint: "Installera Hermes själv och kör det här igen",
    missingQuestion:
      "Den här datorn har inget Hermes som Novogent kan använda. Vill du installera det nu?",
    namedBroken:
      "Det Hermes som valts för Novogent går inte att köra ({{bin}}: {{problem}}). Inget har ändrats. Reparera det eller välj ett annat och kör det här igen.",
    namedNoClient:
      "Det Hermes som valts för Novogent ({{bin}}) saknar en gateway-klient för Novogent. Inget har ändrats. Uppdatera det eller välj ett annat och kör det här igen.",
    stopped: "Avbrutet. Installera Hermes ({{url}}) och kör novogent onboard igen.",
    stopped_app:
      "Avbrutet. Installera Hermes ({{url}}) och installera sedan Novogent på den här datorn igen.",
    updating: "Uppdaterar Hermes med det inbyggda uppdateringsprogrammet",
    updateFailed: "Uppdateringen av Hermes avslutades med kod {{code}}.",
    installing: "Kör installationsprogrammet för Hermes ({{url}})",
    installFailed: "Installationsprogrammet för Hermes avslutades med kod {{code}}.",
    installed: "Hermes har installerats",
    notSettled:
      "Det finns fortfarande inget Hermes som Novogent kan använda, trots installation och uppdatering. Kör novogent doctor för att se varför.",
    notSettled_app:
      "Det finns fortfarande inget Hermes som Novogent kan använda, trots installation och uppdatering. Välj Novogent på den här datorn > Kontrollera den här datorn i menyn.",
    preparing: "Förbereder arbetsytans Hermes",
    prepared: "Hermes är redo",
  },
  home: {
    title: "Hermes-mappar",
    question: "Var ska arbetsytans Botar bo?",
    separate: "I en egen Hermes-mapp (rekommenderas)",
    separateHint: "{{path}}; ditt eget Hermes påverkas inte",
    existing: "I ditt Hermes",
    existingHint_one: "{{path}}; agenten där blir en Bot",
    existingHint_other: "{{path}}; de {{count}} agenterna där blir Botar",
    existingNew: "{{path}}, skapas nu",
    sharedGateway: "Gatewayen i ditt Hermes är igång, så Novogent använder den också.",
  },
  workspace: {
    question: "Mapp för Botarnas filer och projekt",
    absolute:
      "Ange en fullständig sökväg: den börjar med / eller, i Windows, med en enhetsbokstav.",
    inRepository:
      "{{repository}} är ett git-repo. Botar som jobbar där skulle ta det för sitt eget projekt.",
  },
  port: {
    invalid: "{{port}} är inget portnummer (från 1 till 65535).",
    moved: "Port {{from}} är upptagen, så Novogent använder {{to}}.",
    busy: "Ett annat program använder port {{port}}.",
  },
  access: {
    question: "Hur ska Novogent kunna nås?",
    addressUsed: "En annan arbetsyta använder adressen. Välj ett annat värdnamn.",
    invalidHostname: "Skriv ett värdnamn som novogent.example.com, utan https://.",
    local: {
      label: "Bara den här datorn",
      hint: "http://localhost; du kan när som helst öppna för åtkomst utifrån under Inställningar > Fjärråtkomst eller med novogent connect",
      hint_app:
        "http://localhost; du kan när som helst öppna för åtkomst utifrån i menyn under Novogent på den här datorn",
    },
    lan: {
      label: "Lokalt nätverk",
      hint: "Öppna {{address}} på telefoner i samma nätverk",
      none: "Den här datorn har ingen adress på det lokala nätverket.",
      passkeys:
        "Webbläsare tillåter lösennycklar och notiser bara via HTTPS eller på localhost. På en lokal nätverksadress loggar du in med lösenord.",
    },
    cloudflare: {
      label: "Cloudflare Tunnel (rekommenderas för åtkomst utifrån)",
      hint: "En fast https-adress på din domän utan någon öppen port; kräver ett Cloudflare-konto där domänen ligger",
      hostname: "Adress på din domän",
      downloading: "Laddar ner cloudflared",
      downloaded: "cloudflared har laddats ner",
      needsLogin:
        "Det krävs en webbläsare för att logga in på Cloudflare. Kör novogent connect i en terminal eller välj alternativet med token (cloudflare-token).",
      loginNote:
        "En Cloudflare-sida öppnas i webbläsaren. Logga in, välj domänen och godkänn. Om ingen webbläsare öppnas kan du öppna länken som cloudflared skriver ut.",
      loginFailed: "Inloggningen på Cloudflare blev inte klar.",
      downloadFailed: "Det gick inte att ladda ner cloudflared.",
      creating: "Ställer in tunneln",
      tunnelFailed: "Det gick inte att skapa tunneln.",
      routing: "Pekar adressen mot tunneln",
      recordExists: "{{host}} pekar redan någonstans. Ska den peka mot den här tunneln i stället?",
      routeFailed: "Det gick inte att skapa DNS-posten.",
    },
    cloudflareToken: {
      label: "Cloudflare Tunnel med token",
      hint: "Skapa tunneln i Cloudflares kontrollpanel och klistra in tunnelns token; ingen webbläsare behövs här",
      steps:
        "1. Gå till Zero Trust > Networks > Tunnels > Create a tunnel (Cloudflared) i Cloudflares kontrollpanel.\n2. Lägg till ett public hostname och ange {{service}} som service\n3. Kopiera token från installationskommandot som visas där (den långa texten efter --token).",
      token: "Tunnelns token",
      invalid: "Det där ser inte ut som en tunneltoken.",
    },
    tailscale: {
      label: "Tailscale (privat nätverk)",
      ready: "Öppna https://{{name}} på dina enheter i tailnetet",
      stopped: "Tailscale är installerat men inte anslutet. Kör tailscale up först.",
      missing: "Tailscale är inte installerat (tailscale.com/download).",
      serving: "Slår på adressen i tailnetet",
      serveFailed:
        "tailscale serve misslyckades. HTTPS kan behöva slås på för tailnetet i Tailscales administratörskonsol. Utan sudo måste du dessutom köra det här en gång: sudo tailscale set --operator=$USER",
    },
    proxy: {
      address:
        "IP-adress till datorn med proxyn (Novogent litar bara på den datorns uppgifter om vem besökaren är)",
      invalidAddress: "Skriv en IP-adress, till exempel 192.168.1.10.",
      label: "Egen domän och omvänd proxy",
      hint: "Caddy, nginx, Traefik eller en annan proxy framför den här datorn",
      url: "Adressen där Novogent öppnas",
      invalid: "Skriv en fullständig adress, till exempel https://novogent.example.com.",
      remote:
        "Körs proxyn på en annan dator? I så fall lyssnar Novogent på nätverket, inte bara på den här datorn.",
      snippet: "Proxyinställningar (sparas också i {{folder}})",
    },
  },
  app: {
    installing: "Installerar Novogent",
    installed: "Novogent {{folder}} har installerats",
  },
  plugin: {
    enabling: "Slår på Novogents tillägg i Hermes",
    enabled: "Tillägget är på",
    keptFolder: "Tilläggets mapp har lämnats orörd",
    keptFolderNote:
      "Hermes har redan en egen mapp plugins/novogent, så den har lämnats orörd. Ta bort den och kör det här igen för att använda tillägget i den här versionen.",
    reloading: "Laddar det nya tillägget i Hermes",
    reloaded_one: "Hermes kör det nya tillägget för {{count}} Bot",
    reloaded_other: "Hermes kör det nya tillägget för {{count}} Botar",
    noGateway: "Hermes gateway är inte igång; det nya tillägget laddas när den startar",
    notReloaded: "Hermes behöll det tidigare tillägget",
    reloadFailed:
      "Hermes använder det tidigare tillägget för {{bots}} tills gatewayen startas om (hermes gateway restart).",
    reloadFailed_app:
      "Hermes använder det tidigare tillägget för {{bots}} tills gatewayen startas om, till exempel när datorn startas om.",
  },
  gateway: {
    installing: "Installerar Hermes gateway som bakgrundstjänst",
    installed: "Hermes gateway är redo som bakgrundstjänst",
    failed:
      "Det gick inte att installera Hermes gateway som bakgrundstjänst; Novogents server startar den när den behövs",
    stopping: "Stoppar Hermes gateway för Novogents Botar",
    stopped: "Hermes gateway har stoppats",
    notStopped: "Hermes gateway stannade inte; Botarna fortsätter jobba tills den avslutas",
    checking: "Kontrollerar att Novogent når Hermes",
    reachable: "Novogent når Hermes",
    unreachable: "Novogent når inte Hermes",
    reasonTitle: "Svar från Hermes",
    repairLater:
      "Botarna kan inte svara förrän Novogent når Hermes. När felet ovan är åtgärdat kontrollerar och reparerar du anslutningen med novogent repair.",
    repairLater_app:
      "Botarna kan inte svara förrän Novogent når Hermes. När felet ovan är åtgärdat väljer du Novogent på den här datorn > Reparera anslutningen till Hermes i menyn.",
  },
  service: {
    installing: "Installerar bakgrundstjänsten",
    installed: "Bakgrundstjänsten är redo ({{manager}})",
    starting: "Startar Novogent",
    started: "Novogent har startat",
    unavailable:
      "Den här datorn har inget som hanterar bakgrundstjänster, så du får starta Novogent själv.",
    linger:
      "Bakgrundstjänster för {{user}} stoppas vid utloggning. Kör det här en gång så fortsätter Novogent vara igång: sudo loginctl enable-linger {{user}}",
    lingerOn: "Novogent fortsätter vara igång när du har loggat ut",
    runYourself: "Starta Novogent med",
  },
  health: {
    waiting: "Väntar på att servern ska svara",
    up: "Servern svarar (v{{version}})",
    timeout: "Servern svarade inte inom 90 sekunder",
    failed: "Novogent startade inte.",
    logsTitle: "Ta reda på varför med",
  },
  done: {
    title: "Novogent är redo",
    open: "Öppna {{url}}",
    addresses: "Novogent svarar också på:",
    ownerLink: "Skapa arbetsytans ägarkonto via den här länken. Installationskoden följer med:",
    ownerCode: "Installationskod, om du skriver in adressen själv: {{code}}",
    model: "Därefter frågar appen efter ett modellkonto, och den första Boten väntar i sin chatt.",
    connectLater: "För att nå Novogent från telefonen eller någon annanstans: novogent connect",
    outro: "Klart.",
  },
  onboard: {
    title: "Novogent {{version}}",
    again:
      "Novogent {{version}} är redan installerat i {{home}}. Arbetsytans data behålls den här gången, och bara det du väljer ändras.",
    applying: "Installerar",
    stopped: "Installationen avbröts.",
  },
  doctor: {
    title: "Kontroll av Novogent",
    noInstall: "Novogent är inte installerat i {{home}} än (novogent onboard).",
    noInstall_app: "Novogent är inte installerat i {{home}} än.",
    done: "Kontrollen är klar. Inget har ändrats.",
  },
  status: {
    title: "Installation",
    version: "Version {{version}} ({{root}})",
    address: "Adress: {{url}}",
    access: "Nås via: {{kind}}",
    workspace: "Arbetsmapp: {{path}}",
    hermes: "Hermes: {{bin}}, mapp {{home}}",
    server: "Serverns bakgrundstjänst: {{state}}",
    tunnel: "Tunnelns bakgrundstjänst: {{state}}",
    noService: "Ingen bakgrundstjänst; startas för hand",
    up: "Svarar (v{{version}})",
    down: "Svarar inte",
    ownerLink: "Skapa ägarkontot (tills det första kontot finns): {{link}}",
    memory: "Minne (Honcho): {{url}}, {{state}}",
    memoryUp: "igång",
    memoryDown: "stoppat",
    memoryUnknown: "Docker svarar inte",
    kinds: {
      local: "bara den här datorn",
      lan: "lokalt nätverk",
      cloudflare: "Cloudflare Tunnel",
      "cloudflare-token": "Cloudflare Tunnel med token",
      tailscale: "Tailscale",
      proxy: "egen domän och omvänd proxy",
    },
  },
  manage: {
    notInstalled: "Novogent är inte installerat i {{home}} (novogent onboard).",
    notInstalled_app: "Novogent är inte installerat i {{home}}.",
    noService: "Installationen har ingen bakgrundstjänst. Kör den med novogent serve.",
    noService_app:
      "Installationen körs utan bakgrundstjänst, så appen kan varken starta eller stoppa den.",
    started: "Startat",
    stopped: "Stoppat",
    restarted: "Omstartat",
    restartYourself: "Starta om novogent serve för att använda den nya versionen.",
    restartYourself_app: "Starta om Novogent där det körs för att använda den nya versionen.",
  },
  memory: {
    ask: "Vill du ha minnet på den här datorn? Novogent laddar ner minnestjänsten Honcho i Docker nu och startar den när du har valt minnets modeller i appen.",
    preparing: "Laddar ner Honcho för minnet (första gången tar det några minuter)",
    prepared: "Honcho har laddats ner",
    turnOn:
      "För att slå på minnet väljer du minnets modeller i appen under Inställningar > Minne och sedan Ställ in minnet.",
    elsewhere:
      "Minnet använder Honcho. På Linux och macOS installerar Novogent det åt dig. Här ansluter du i stället ett Honcho som du kör själv, i appen under Inställningar > Minne.",
    docker: {
      missing:
        "Minnet använder Honcho i Docker, som saknas på den här datorn. Installera Docker med Compose och ställ sedan in minnet i appen under Inställningar > Minne.",
      stopped:
        "Minnet använder Honcho i Docker, som inte är igång. Starta Docker och ställ sedan in minnet i appen under Inställningar > Minne.",
      denied:
        "Minnet använder Honcho i Docker, som nekar det här användarkontot. Lägg till kontot i gruppen docker och ställ sedan in minnet i appen under Inställningar > Minne.",
    },
    problems: {
      unsupported: "Novogent kan bara installera Honcho åt dig på Linux och macOS.",
      noDocker: "Docker med Compose saknas.",
      dockerStopped: "Docker är inte igång.",
      dockerDenied: "Docker nekar det här användarkontot.",
      portsBusy: "Ett annat program använder portarna som Honcho behöver.",
      download:
        "Det gick inte att ladda ner Honcho. Försök igen i appen under Inställningar > Minne.",
      start: "Honcho startade inte.",
      timeout: "Honcho svarade inte i tid.",
      database: "Det gick inte att läsa eller skriva i minnets databas.",
    },
    failed:
      "Det gick inte att förbereda Honcho för minnet. Försök igen i appen under Inställningar > Minne.",
    updating: "Uppdaterar Honcho",
    updated: "Honcho har senaste versionen",
    updateFailed: "Honcho uppdaterades inte",
    updateFailedNote:
      "Honcho fortsätter köra den tidigare versionen. Kontrollera att Docker är igång och uppdatera igen.",
  },
  update: {
    title: "Uppdaterar Novogent",
    done: "Uppdaterat.",
    same: "Novogent {{version}} kör redan det här bygget.",
    older:
      "Paketet innehåller {{version}}, som är äldre än den installerade versionen {{installed}}. Kör novogent rollback för att gå tillbaka till en tidigare version.",
    older_app:
      "Appen innehåller {{version}}, som är äldre än den installerade versionen {{installed}}. Välj Novogent på den här datorn > Gå tillbaka till förra versionen i menyn om du vill ha en tidigare version.",
    busy: "En säkerhetskopiering eller återställning pågår. Uppdatera när den är klar.",
    checkTitle: "Provar uppdateringen till Novogent {{version}}",
    checkInstalled: "Den nya versionens paket går att installera",
    checkBefore: "Innan du uppdaterar",
    checkOneWay:
      "Uppdateringen ger Botarna nya identiteter, och när den väl har lyckats kan novogent rollback inte ångra den. Ta en kopia av datorns disk först.",
    checkHermes:
      "Uppdateringen ger också Hermes den senaste versionen, och det går inte att ångra.",
    checkUntried:
      "Provet kan inte visa om den nya versionen startar. Om den inte gör det lägger uppdateringen tillbaka den här versionen.",
    checkDone:
      "Uppdateringen fungerar på en kopia av dina data. Inget har ändrats, och Novogent {{version}} var igång hela tiden. Kör novogent update för att installera.",
    checkFailed:
      "Uppdateringen skulle stanna här. Inget har ändrats, och Novogent {{version}} var igång hela tiden.",
    diskFilled: "Disken blev full när minnets databas sparades. Frigör utrymme och uppdatera igen.",
    noRoom: "Uppdateringen behöver {{needed}} ledigt på disken, men där finns {{free}}.",
    hermesNeeded:
      "Den här versionen kräver Hermes {{min}} eller senare, och {{version}} är installerat. Hermes uppdateras när den nya versionen har provats på en kopia av dina data.",
    hermesOld:
      "Hermes är kvar på {{version}}, och den här versionen av Novogent kräver {{min}} eller senare. Novogent har inte ändrats. Uppdatera Hermes först och sedan Novogent igen.",
    hermesUntested:
      "Den här versionen av Novogent är inte testad med Hermes {{version}} än. Den senaste testade är {{tested}}. Under Inställningar > Server ser du om någon del av Novogent påverkas.",
    stopping: "Stoppar servern",
    stopped: "Servern har stoppats",
    saving: "Sparar databasen som den är",
    saved: "Databasen har sparats i {{file}}",
    savingMemory: "Sparar minnets databas",
    memorySaved: "Minnets databas har sparats i {{file}}",
    memoryNotSaved:
      "Det gick inte att spara minnets databas, så minnet behåller sin nuvarande version den här gången.",
    memoryKept:
      "Minnet behåller sin nuvarande version, eftersom databasen inte kunde sparas först.",
    trying: "Provar den nya versionens databasändringar på en kopia",
    tried_one: "{{count}} databasändring fungerar utan problem",
    tried_other: "{{count}} databasändringar fungerar utan problem",
    noChanges: "Den här versionen ändrar inget i databasen",
    transferring: "Kontrollerar Botarnas identiteter och arbetsytans data",
    transferred: "Arbetsytans data och kopplingarna till Botarna har kontrollerats",
    incompatible:
      "Det här bygget kan inte öppna alla arbetsytor. Välj ett bygge som har stöd för dem.",
    protected:
      "Installationen innehåller fler arbetsytor. Avinstallera utan att radera deras data.",
    savedTransfer:
      "Det finns redan en tidigare databas för det här bygget. Återställningsfilerna finns kvar.",
    uncertain:
      "Vissa poster gick inte att verifiera. Använd den ursprungliga Hermes-installationen med Botarnas historik och arbetsmappen.",
    unverified: {
      home: "{{subject}} är inte det som installationen gjordes med. Lägg tillbaka den ursprungliga Hermes-mappen, länken till tillägget och arbetsmappen och uppdatera igen.",
      renamed:
        "Boten {{subject}} hade ett annat namn tidigare, så de äldre posterna går inte att skilja från en annan Bots.",
      older:
        "{{subject}} är äldre än Boten med det namnet och kan därför höra till en tidigare Bot. En Hermes-mapp som har kopierats eller återställts ser också nyare ut än sina poster.",
      history:
        "Det som har registrerats för Boten {{subject}} finns i en annan Bots historik och kan därför höra till den.",
      folder: "{{subject}} är en länk. Lägg själva mappen där och uppdatera igen.",
      database: "Databasen kommer inte från någon släppt version ({{subject}}).",
      record: "Posten gick inte att läsa: {{subject}}.",
      changed: "{{subject}} ändrades medan uppdateringen pågick. Uppdatera igen.",
    },
    deletedBots:
      "Data och filer från raderade Botar har behållits under deras egen identitet: {{names}}.",
    severalPeople:
      "Nu har varje person sina egna chattar. Den första ägaren behåller chattarna som finns, och alla andra konton får chatta med alla Botar och ge dem uppgifter. Du ändrar det under Inställningar > Personer.",
    unclaimed_one:
      "Det framgår inte vem som skapade {{count}} rutin eller kort, så tills vidare kan det bara läsa. Öppna och spara det så jobbar det åt dig.",
    unclaimed_other:
      "Det framgår inte vem som skapade {{count}} rutiner och kort, så tills vidare kan de bara läsa. Öppna och spara vart och ett så jobbar de åt dig.",
    trialFailed: "Den nya versionens databasändringar misslyckades på kopian",
    stoppedBy: "Det här stoppade uppdateringen",
    unchanged: "Inget har ändrats. Novogent {{version}} är igång igen med samma data som förut.",
    stillDown:
      "Inget har ändrats, men Novogent {{version}} svarade inte efter omstarten. Kör novogent logs för att se varför.",
    stillDown_app:
      "Inget har ändrats, men Novogent {{version}} svarade inte efter omstarten. Se varför i menyn under Novogent på den här datorn > Serverlogg.",
    waiting: "Väntar på att Novogent {{version}} ska svara",
    noAnswer: "Novogent {{version}} svarade inte",
    didNotStart: "Novogent {{version}} startade inte.",
    serverOutput: "Det sista i serverloggen:",
    reverting: "Går tillbaka till {{version}}, med databasen som den var före uppdateringen",
    reverted:
      "Novogent {{version}} är igång igen med samma data som före uppdateringen. Uppdateringen genomfördes inte.",
    revertFailed:
      "Novogent {{version}} startade inte heller. Databasen från före uppdateringen finns i {{file}}. Kör novogent logs för att se varför.",
    revertFailed_app:
      "Novogent {{version}} startade inte heller. Databasen från före uppdateringen finns i {{file}}. Se varför i menyn under Novogent på den här datorn > Serverlogg.",
    cannotRevert:
      "Det finns ingen tidigare version att gå tillbaka till. Kör novogent logs för att se varför.",
    cannotRevert_app:
      "Det finns ingen tidigare version att gå tillbaka till. Se vad som gick fel i menyn under Novogent på den här datorn > Serverlogg.",
  },
  connect: {
    title: "Så nås Novogent",
    address: "Den nya adressen",
    done: "Nu nås Novogent på {{url}}.",
  },
  quick: {
    starting: "Öppnar en tillfällig adress",
    ready: "Tillfällig adress (fram till Ctrl+C)",
    temporary:
      "Alla som har adressen kommer till inloggningssidan. Den ändras varje gång du kör kommandot. Använd novogent connect för en fast adress.",
    closed: "Den tillfälliga adressen är stängd.",
  },
  backup: {
    title: "Säkerhetskopierar Novogent",
    off: "Säkerhetskopiorna har ingen återställningsnyckel än. Slå på dem i appen under Inställningar > Säkerhetskopior. Nyckeln visas bara en gång.",
    steps: {
      hermes:
        "Säkerhetskopierar Hermes: alla Botar med konversationer, minne, färdigheter, rutiner och inloggningar",
      database: "Säkerhetskopierar Novogents databas och hemliga nycklar",
      memory: "Säkerhetskopierar minnets databas",
      archive: "Krypterar säkerhetskopian med återställningsnyckeln, arbetsmappen inräknad",
      folder: "Kopierar den till mappen för säkerhetskopior",
      s3: "Laddar upp den till lagringen",
    },
    problems: {
      off: "Säkerhetskopiorna har ingen återställningsnyckel än.",
      notInstalled: "Novogent är inte installerat här.",
      busy: "En annan säkerhetskopiering eller återställning pågår.",
      hermes: "Hermes kunde inte säkerhetskopieras.",
      database: "Det gick inte att läsa Novogents databas.",
      archive:
        "Det gick inte att skriva säkerhetskopian. Kontrollera att det finns ledigt utrymme på disken.",
    },
    done: "Säkerhetskopian är klar: {{file}} ({{size}})",
    missingMachines:
      "Säkerhetskopian saknar data från en eller flera Hermes-installationer. Kontrollera anslutningarna under Inställningar > Server och säkerhetskopiera igen.",
    missingMemory: "Minnets databas är inte med i säkerhetskopian: Honcho var inte igång.",
    missingHermesFiles:
      "Hermes hoppade över några filer i sin del. Resten finns i säkerhetskopian.",
    folderFailed: "Det gick inte att kopiera till mappen för säkerhetskopior.",
    s3Failed: "Det gick inte att ladda upp till lagringen.",
  },
  restore: {
    title: "Återställer en säkerhetskopia",
    noFile: "Det finns ingen fil på {{file}}.",
    askKey: "Säkerhetskopians återställningsnyckel",
    notAKey: "En återställningsnyckel börjar med AGE-SECRET-KEY-PQ-1.",
    fetching: "Laddar ner säkerhetskopian från lagringen",
    opening: "Öppnar säkerhetskopian",
    opened: "Öppnade säkerhetskopian från {{date}}",
    wrongKey: "Återställningsnyckeln passar inte till säkerhetskopian.",
    notABackup: "Filen är ingen säkerhetskopia från Novogent, eller så är den skadad.",
    summaryTitle: "I säkerhetskopian",
    summary: "Skapad {{date}} av Novogent {{novogent}} med Hermes {{hermes}}.",
    summaryMemory: "Minnets databas är med.",
    summaryNoMemory: "Minnets databas är inte med.",
    undoPoint:
      "Säkerhetskopierar först den här installationen, så att återställningen går att ångra",
    undoPointMade: "Den här installationen har säkerhetskopierats i {{file}}",
    stopping: "Stoppar Novogent och Botarna",
    steps: {
      hermes: "Återställer Hermes: alla Botar med konversationer, minne och inloggningar",
      database: "Återställer Novogents databas och hemliga nyckel",
      workspace: "Återställer arbetsmappen",
      memory: "Återställer minnets databas och startar Honcho",
    },
    hermesNote: "Hermes hoppade över några filer:",
    hermesRefused:
      "Hermes godtog inte säkerhetskopian och återställde ingenting. Installationen är oförändrad.",
    unchanged: "Novogent är igång igen som förut.",
    startYourself: "Starta Novogent igen: installationen har ingen bakgrundstjänst som gör det.",
    workspaceAside: "Arbetsmappen som låg här heter nu {{folder}}.",
    memoryFailed:
      "Det gick inte att återställa Honcho: {{problem}} Botarna når inte minnet förrän Honcho är igång igen.",
    done: "Återställt. Om du vill ångra det återställer du {{file}} med samma återställningsnyckel.",
    failed: "Återställningen avbröts innan den var klar.",
    undo: "En del av säkerhetskopian är på plats. Om du vill gå tillbaka återställer du {{file}} med samma återställningsnyckel.",
  },
  rollback: {
    incompatible:
      "Den här versionen kan inte läsa Botarnas ID:n i arbetsytan. Återställ den tidigare versionen tillsammans med databasen och arbetsmapparna som hör till den.",
    none: "Det finns ingen tidigare version att gå tillbaka till.",
    done: "Tillbaka på {{folder}}.",
  },
  repair: {
    title: "Reparerar Novogents anslutning till Hermes",
    noVersion:
      "Det finns ingen installerad version att reparera. Kör novogent onboard för att installera igen.",
    noVersion_app:
      "Det finns ingen installerad version att reparera. Installera igen med Novogent på den här datorn > Kör installationen igen i menyn.",
    moved: "Novogent kör nu Hermes från {{to}} (tidigare {{from}})",
    gateway: "Uppdaterar bakgrundstjänsten för Hermes gateway",
    gatewayStarted: "Bakgrundstjänsten för Hermes gateway är uppdaterad och igång",
    gatewayFailed: "Bakgrundstjänsten för Hermes gateway startade inte",
    noGatewayService:
      "Hermes-mappen har ingen bakgrundstjänst för gatewayen, så Novogents server startar den",
    done: "Reparerat: Novogent når Hermes.",
    notDone: "Novogent når fortfarande inte Hermes. Orsaken framgår av svaret från Hermes ovan.",
    stopped: "Reparationen avbröts.",
  },
  uninstall: {
    purgeQuestion:
      "Vill du radera {{home}} med arbetsytans databas och hemliga nyckel samt Novogents Hermes-mapp? Det går inte att ångra.",
    keptData:
      "Borttaget. Arbetsytans data finns kvar i {{home}}, och novogent onboard hittar dem igen.",
    keptData_app:
      "Borttaget. Arbetsytans data finns kvar i {{home}} och hittas igen om du installerar Novogent på den här datorn på nytt.",
    purged: "Borttaget, med alla data.",
  },
};
