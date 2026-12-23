import type { Translated } from "../../translation";

export const installer: Translated = {
  common: {
    yes: "jā",
    no: "nē",
    cancelled:
      "Apturēts. Jau pabeigtie soļi paliek spēkā. Lai turpinātu, palaidiet komandu vēlreiz.",
    needsAnswer:
      "Nav atbildes uz jautājumu „{{question}}”. Palaidiet komandu terminālī vai norādiet atbildi kā opciju (novogent help).",
  },
  companion: {
    title: "Savienot Hermes ar esošu darbvietu",
    origin:
      "Ievadiet darbvietas HTTPS adresi. Pašā serverī varat izmantot http://127.0.0.1 ar servera portu.",
    name: "Dodiet nosaukumu šī datora Hermes instalācijai. Lai to vēlāk savienotu vēlreiz, izmantojiet to pašu nosaukumu.",
    invalidName:
      "Izmantojiet no 1 līdz 32 zīmēm: mazos burtus no a līdz z, ciparus vai defises. Sāciet ar burtu vai ciparu.",
    invalidOrigin: "Ievadiet tikai darbvietas adresi. Attālam savienojumam vajadzīgs HTTPS.",
    secret:
      "Ievadiet vienreizējo savienošanas kodu. Tas atrodams darbvietā: Iestatījumi > Serveris.",
    code: "Ievadiet visu savienošanas kodu.",
    restore: "Vai atjaunot zaudētu Hermes instalāciju šajā datorā no darbvietas rezerves kopijas?",
    renewCode:
      "Atveriet Iestatījumi > Serveris, atjaunojiet zaudētās instalācijas kodu un ievadiet to šeit. Pēc koda tiek noteikta darbvieta.",
    backupFile: "Ievadiet pilnu ceļu uz īpašnieka .age rezerves kopiju šajā datorā.",
    invalidFile: "Ievadiet pilnu ceļu uz esošu .age failu.",
    installation:
      "Atveriet Iestatījumi > Serveris, nokopējiet zaudētās instalācijas ID un ievadiet to šeit.",
    invalidInstallation: "Ievadiet pilnu instalācijas ID kopā ar defisēm.",
    restoring: "Atjauno izvēlēto Hermes instalāciju",
    restoreFailed:
      "Neizdevās atjaunot šo instalāciju. Pārbaudiet rezerves kopiju, darbvietu un instalācijas ID. Lai atjaunotu citu instalāciju, izmantojiet jaunu nosaukumu.",
    incomplete:
      "Šajā mapē jau ir dati. Lai atjaunotu no rezerves kopijas, sāciet no jauna ar vēl neizmantotu nosaukumu.",
    retry:
      "Šī instalācija gaida savienošanu pārī. Atveriet instalētāju, izmantojiet to pašu nosaukumu un darbvietas adresi un atjaunojiet šīs instalācijas kodu: Iestatījumi > Serveris.",
    foreign: "Šis nosaukums pieder citai darbvietai. Izvēlieties citu.",
    busy: "Šo Hermes instalāciju jau savieno pārī vai apkopj. Pagaidiet, līdz tas būs pabeigts.",
    protected: "Šajā mapē ir atsevišķas Hermes instalācijas. Noņemiet Novogent, nedzēšot tā datus.",
    options:
      "Lai apkoptu šo savienojumu, nav jāatjaunina Hermes un nav jādzēš tā dati. Nenorādiet --hermes un --purge.",
    missing:
      "Ar šādu nosaukumu nav atrasta neviena pārī savienota instalācija. Pārbaudiet nosaukumu vai savienojiet Hermes pārī vēlreiz.",
    incompatible:
      "Šai instalācijai vajadzīgs Hermes {{min}} vai jaunāks un tā vārtejas klients. Pārbaudiet, kāda versija ir šajā datorā.",
    working:
      "Neizdevās pārliecināties, ka Boti ir brīvi. Pārbaudiet Hermes un pagaidiet, līdz iesāktie darbi būs pabeigti.",
    older:
      "Šī pakotne ir vecāka par instalēto versiju. Izmantojiet rollback ar to pašu instalācijas nosaukumu.",
    affected: "Izmaiņa instalācijā {{name}} skar šos Botus: {{bots}}.",
    maintained: "{{name}} atkal ir savienojumā ar darbvietu. Novogent versija: {{version}}.",
    removed:
      "Savienojuma pakalpojums un instalētās versijas noņemtas. Hermes mape, savienojums pārī un darbvieta ir neskarti.",
    maintenanceFailed:
      "Apkope neizdevās. Pirms mēģināt vēlreiz, pārbaudiet šīs instalācijas failus un savienojumu ar darbvietu.",
    recovered: "Iepriekšējā versija atjaunota. Lai mēģinātu vēlreiz, palaidiet komandu no jauna.",
    recoveryFailed:
      "Atkopšanu neizdevās pabeigt. Pārbaudiet Hermes un savienojumu ar darbvietu, tad palaidiet repair ar to pašu nosaukumu.",
    unavailable: "Šajā datorā nevar palaist fona pakalpojumu.",
    pairing: "Pārbauda darbvietu un Hermes instalāciju",
    failed:
      "Neizdevās pārbaudīt savienojumu. Pārbaudiet adresi un palūdziet darbvietas īpašniekam jaunu kodu.",
    done: "Hermes ir savienots pārī. Piekļuves pārbaužu statuss redzams šeit: Iestatījumi > Serveris.",
  },
  help: {
    companion: "Savienot atsevišķu Hermes instalāciju ar esošu darbvietu",
    usage: "Lietošana: novogent <command> [opcijas]",
    onboard: "Instalēt Novogent šajā datorā vai palaist instalēšanu vēlreiz",
    doctor: "Pārbaudīt šo datoru, tā Hermes un instalāciju, neko nemainot",
    repair: "Vēlreiz atrast Hermes un novērst to, kas Novogent neļauj ar to sazināties",
    status: "Rādīt instalāciju un to, vai tā atbild",
    control: "Palaist, apturēt vai restartēt serveri (un tā tuneli)",
    logs: "Rādīt servera izvadi; ar -f tai seko līdzi, ar --tunnel rāda tuneļa izvadi",
    update:
      "Instalēt šo versiju un restartēt; ja versijai to vajag vai norādīts --hermes, vispirms atjaunina Hermes",
    updateCheck:
      "Izmēģināt atjauninājumu ar datu kopiju un pateikt, kas notiktu; esošā versija paliek, kā ir",
    rollback: "Atgriezties pie iepriekš instalētās versijas",
    connect: "Mainīt, kā cilvēki piekļūst Novogent",
    quick:
      "Atvērt pagaidu publisko adresi bez Cloudflare konta; tā darbojas, līdz nospiežat Ctrl+C",
    serve: "Darbināt serveri šajā terminālī (šo komandu izmanto pakalpojums)",
    uninstall: "Noņemt pakalpojumus un instalētās versijas; ar --purge izdzēš arī datus",
    backup: "Tūlīt izveidot visas instalācijas rezerves kopiju, tāpat kā pēc grafika",
    restore: "Aizstāt šīs instalācijas datus ar rezerves kopiju; prasa tās atkopšanas atslēgu",
    options: "Opcijas:",
    home: "Instalācijas mape (pēc noklusējuma ~/.novogent)",
    lang: "Šo ziņu valoda",
    yes: "Neko nejautāt un visur izmantot noklusējuma atbildes",
    access: "Kā cilvēki piekļūst Novogent (bez jautāšanas)",
    memory: "Vai ar Docker sagatavot atmiņas pakalpojumu Honcho (bez jautāšanas)",
  },
  system: {
    title: "Šis dators",
    checking: "Pārbauda šo datoru",
    checked: "Dators pārbaudīts",
    lowMemory:
      "Šim datoram ir mazāk nekā 2 GB operatīvās atmiņas. Boti var strādāt lēni vai apstāties.",
    lowDisk: "Diskā brīvi mazāk nekā 5 GB.",
    inContainer:
      "Izskatās, ka šis ir konteiners. Konteinerā vienkāršāk izmantot Novogent attēlu (deploy/docker).",
  },
  node: {
    looking: "Meklē Node, kas darbinās Novogent serveri",
    hermes: "Node {{version}} no Hermes",
    system: "Node {{version}} šajā datorā ({{path}})",
    installing: "Liek Hermes instalēt savu Node",
    installFailed: "Hermes neizdevās instalēt savu Node (izejas kods {{code}}).",
    missing:
      "Node {{min}} vai jaunāka nav ne Hermes, ne šajā datorā, un Hermes to neizdevās instalēt.",
  },
  report: {
    os: "{{name}} ({{arch}})",
    memory: "Operatīvā atmiņa: brīvi {{free}} GB no {{total}} GB",
    disk: "Disks: brīvi {{free}} GB",
    service: "Fona pakalpojumi: {{manager}}",
    serviceNone:
      "Nav fona pakalpojumu pārvaldnieka; Novogent darbojas tikai tik ilgi, kamēr ir atvērts terminālis",
    linger:
      "Lietotāja {{user}} pakalpojumi apstājas līdz ar izrakstīšanos. Lai Novogent turpinātu darboties, vienreiz palaidiet: sudo loginctl enable-linger {{user}}",
    container: "Darbojas konteinerā",
    root: "Darbojas ar root tiesībām. Botiem drošāks ir parasts lietotāja konts.",
    tools: "Atrasts: {{tools}}",
    hermesNone: "Šajā datorā nav Hermes",
    hermesBroken: "nedarbojas: {{error}}",
    hermesMethod: "instalēts ar {{method}} mapē {{dir}}",
    hermesOld: "vecāks par {{min}}, vecāko versiju, ar kuru darbojas Novogent",
    hermesNoClient: "šim Hermes nav Node vārtejas klienta; atjauniniet Hermes",
    hermesDesktop: "Instalēta Hermes datora lietotne: {{path}}",
    hermesContainer: "Darbojas Hermes konteiners: {{name}}",
    homeMissing: "Mapes {{path}} vēl nav",
    home: "{{path}}",
    homeProfiles_zero: "{{count}} aģentu: {{names}}",
    homeProfiles_one: "{{count}} aģents: {{names}}",
    homeProfiles_other: "{{count}} aģenti: {{names}}",
    homeModel: "Modelis: {{model}} ({{provider}})",
    homeNoModel: "Modelis vēl nav izvēlēts",
    homeGatewayUp: "Vārteja darbojas (v{{version}})",
    homeGatewayDown: "Vārteja nedarbojas",
    homePluginOn: "Novogent spraudnis ieslēgts ({{target}})",
    homePluginOff: "Novogent spraudnis piesaistīts, bet izslēgts ({{target}})",
    homeBotMode: "Šeit jau ir Novogent Boti",
  },
  hermes: {
    title: "Hermes",
    looking: "Meklē Hermes",
    shared:
      "Apturēts, jo Hermes izmaiņas varētu pārtraukt darbu šajās instalācijās: {{names}}. Pirms atjaunināt vai labot Hermes, noskaidrojiet, kuras instalācijas to izmanto kopīgi.",
    unknown: "nezināma instalācija šajā datorā",
    found_zero: "Atrastas {{count}} Hermes instalācijas",
    found_one: "Atrasta {{count}} Hermes instalācija",
    found_other: "Atrastas {{count}} Hermes instalācijas",
    oldQuestion: "Hermes {{version}} ir vecāks par {{min}}. Ko darīt?",
    update: "Atjaunināt šo Hermes",
    install: "Instalēt jaunu Hermes ar tā oficiālo instalētāju",
    stop: "Apturēt šeit",
    stopHint: "Instalējiet Hermes un pēc tam mēģiniet vēlreiz",
    missingQuestion: "Šajā datorā nav Hermes, ko Novogent varētu izmantot. Vai instalēt to tagad?",
    namedBroken:
      "Hermes, kas izvēlēts darbam ar Novogent, nedarbojas ({{bin}}: {{problem}}). Nekas nav mainīts. Salabojiet šo Hermes vai izvēlieties citu un mēģiniet vēlreiz.",
    namedNoClient:
      "Hermes, kas izvēlēts darbam ar Novogent ({{bin}}), nav vajadzīgā vārtejas klienta. Nekas nav mainīts. Atjauniniet šo Hermes vai izvēlieties citu un mēģiniet vēlreiz.",
    stopped: "Apturēts. Instalējiet Hermes ({{url}}) un vēlreiz palaidiet novogent onboard.",
    stopped_app:
      "Apturēts. Instalējiet Hermes ({{url}}) un vēlreiz instalējiet Novogent šajā datorā.",
    updating: "Atjaunina Hermes ar tā atjauninātāju",
    updateFailed: "Hermes atjaunināšana beidzās ar kodu {{code}}.",
    installing: "Darbojas Hermes instalētājs ({{url}})",
    installFailed: "Hermes instalētājs beidza darbu ar kodu {{code}}.",
    installed: "Hermes instalēts",
    notSettled:
      "Arī pēc instalēšanas un atjaunināšanas nav Hermes, ko Novogent varētu izmantot. Palaidiet novogent doctor.",
    notSettled_app:
      "Arī pēc instalēšanas un atjaunināšanas nav Hermes, ko Novogent varētu izmantot. Izvēlnē „Novogent šajā datorā” izvēlieties „Pārbaudīt šo datoru”.",
    preparing: "Sagatavo darbvietas Hermes",
    prepared: "Hermes ir gatavs",
  },
  home: {
    title: "Hermes mapes",
    question: "Kur atradīsies darbvietas Boti?",
    separate: "Savā atsevišķā Hermes mapē (ieteicams)",
    separateHint: "{{path}}; jūsu pašreizējais Hermes paliek, kā ir",
    existing: "Jūsu pašreizējā Hermes mapē",
    existingHint_zero: "{{path}}; tajā ir {{count}} aģentu, kas kļūs par Botiem",
    existingHint_one: "{{path}}; tajā ir {{count}} aģents, kas kļūs par Botu",
    existingHint_other: "{{path}}; tajā ir {{count}} aģenti, kas kļūs par Botiem",
    existingNew: "{{path}}, tiks izveidota tagad",
    sharedGateway: "Jūsu Hermes vārteja jau darbojas; to izmantos arī Novogent.",
  },
  workspace: {
    question: "Mape Botu failiem un projektiem",
    absolute: "Norādiet pilnu ceļu: tas sākas ar / vai, sistēmā Windows, ar diska burtu.",
    inRepository:
      "{{repository}} ir git repozitorijs. Boti, kas tajā strādās, uzskatīs to par savu projektu.",
  },
  port: {
    invalid: "{{port}} nav porta numurs (no 1 līdz 65535).",
    moved: "Ports {{from}} ir aizņemts; Novogent izmanto {{to}}.",
    busy: "Portu {{port}} izmanto cita programma.",
  },
  access: {
    question: "Kā cilvēki piekļūs Novogent?",
    addressUsed: "Šo adresi izmanto cita darbvieta. Izvēlieties citu.",
    invalidHostname: "Norādiet adresi bez https://, piemēram, novogent.example.com.",
    local: {
      label: "Tikai šajā datorā",
      hint: "http://localhost; piekļuvi no citurienes jebkurā laikā var pievienot, atverot Iestatījumi > Attālā piekļuve vai palaižot novogent connect",
      hint_app:
        "http://localhost; piekļuvi no citurienes jebkurā laikā var pievienot izvēlnē „Novogent šajā datorā”",
    },
    lan: {
      label: "Lokālajā tīklā",
      hint: "Tālruņos, kas ir tajā pašā tīklā, atveriet {{address}}",
      none: "Šim datoram nav adreses lokālajā tīklā.",
      passkeys:
        "Pārlūki piekļuves atslēgas un paziņojumus atļauj tikai ar HTTPS vai adresē localhost. Lokālā tīkla adresē pierakstieties ar paroli.",
    },
    cloudflare: {
      label: "Cloudflare Tunnel (ieteicams piekļuvei no citurienes)",
      hint: "Pastāvīga https adrese jūsu domēnā bez atvērta porta; vajadzīgs Cloudflare konts, kuram pievienots domēns",
      hostname: "Adrese jūsu domēnā",
      downloading: "Lejupielādē cloudflared",
      downloaded: "cloudflared lejupielādēts",
      needsLogin:
        "Lai pierakstītos pakalpojumā Cloudflare, vajadzīgs pārlūks. Palaidiet novogent connect terminālī vai izvēlieties variantu ar tokenu (cloudflare-token).",
      loginNote:
        "Pārlūkā atvērsies Cloudflare lapa: pierakstieties, izvēlieties domēnu un apstipriniet. Ja pārlūks neatveras, atveriet saiti, ko parāda cloudflared.",
      loginFailed: "Pierakstīšanās pakalpojumā Cloudflare netika pabeigta.",
      downloadFailed: "Neizdevās lejupielādēt cloudflared.",
      creating: "Iestata tuneli",
      tunnelFailed: "Neizdevās iestatīt tuneli.",
      routing: "Novirza adresi uz tuneli",
      recordExists: "{{host}} jau ved uz citu vietu. Vai novirzīt to uz šo tuneli?",
      routeFailed: "Neizdevās izveidot DNS ierakstu.",
    },
    cloudflareToken: {
      label: "Cloudflare Tunnel ar tokenu",
      hint: "Izveidojiet tuneli Cloudflare informācijas panelī un ielīmējiet tā tokenu; pārlūks šeit nav vajadzīgs",
      steps:
        "1. Cloudflare informācijas panelī atveriet Zero Trust > Networks > Tunnels > Create a tunnel (Cloudflared).\n2. Pievienojiet public hostname un kā tā pakalpojumu norādiet {{service}}\n3. Nokopējiet tokenu no tur parādītās instalēšanas komandas (garais teksts aiz --token).",
      token: "Tuneļa tokens",
      invalid: "Tas neizskatās pēc tuneļa tokena.",
    },
    tailscale: {
      label: "Tailscale (privāts tīkls)",
      ready: "Savās tailnet ierīcēs atveriet https://{{name}}",
      stopped: "Tailscale ir instalēts, bet nav savienots. Vispirms palaidiet tailscale up.",
      missing: "Tailscale nav instalēts (tailscale.com/download).",
      serving: "Ieslēdz tailnet adresi",
      serveFailed:
        "tailscale serve neizdevās. Iespējams, Tailscale administrēšanas konsolē jūsu tailnet tīklam jāieslēdz HTTPS. Lai Tailscale darbotos bez sudo, vienreiz jāpalaiž: sudo tailscale set --operator=$USER",
    },
    proxy: {
      address:
        "Starpniekservera datora IP adrese (tikai tam Novogent uzticas, nosakot, kas ir apmeklētājs)",
      invalidAddress: "Norādiet IP adresi, piemēram, 192.168.1.10.",
      label: "Savs domēns un reverse proxy",
      hint: "Caddy, nginx, Traefik vai cits starpniekserveris šī datora priekšā",
      url: "Adrese, ko cilvēki atvērs",
      invalid: "Norādiet pilnu adresi, piemēram, https://novogent.example.com.",
      remote:
        "Vai starpniekserveris darbojas citā datorā? Tad Novogent būs pieejams tīklā, ne tikai šajā datorā.",
      snippet: "Starpniekservera iestatījumi (saglabāti arī mapē {{folder}})",
    },
  },
  app: {
    installing: "Instalē Novogent",
    installed: "Novogent {{folder}} instalēts",
  },
  plugin: {
    enabling: "Ieslēdz Novogent spraudni Hermes vidē",
    enabled: "Spraudnis ieslēgts",
    keptFolder: "Spraudņa mape atstāta, kā bija",
    keptFolderNote:
      "Hermes jau ir sava mape plugins/novogent, tāpēc tā atstāta, kā bija. Lai izmantotu šīs versijas spraudni, noņemiet mapi un mēģiniet vēlreiz.",
    reloading: "Ielādē jauno spraudni Hermes vidē",
    reloaded_zero: "Hermes jauno spraudni jau izmanto {{count}} Botiem",
    reloaded_one: "Hermes jauno spraudni jau izmanto {{count}} Botam",
    reloaded_other: "Hermes jauno spraudni jau izmanto {{count}} Botiem",
    noGateway: "Hermes vārteja nedarbojas; jauno spraudni tā ielādēs, kad sāks darboties",
    notReloaded: "Hermes paturēja iepriekšējo spraudni",
    reloadFailed:
      "Līdz vārtejas restartēšanai (hermes gateway restart) Hermes izmanto iepriekšējo spraudni šiem Botiem: {{bots}}.",
    reloadFailed_app:
      "Līdz vārtejas restartēšanai, piemēram, kopā ar šo datoru, Hermes izmanto iepriekšējo spraudni šiem Botiem: {{bots}}.",
  },
  gateway: {
    installing: "Iestata Hermes vārteju kā pakalpojumu",
    installed: "Hermes vārtejas pakalpojums ir gatavs",
    failed:
      "Neizdevās iestatīt Hermes vārtejas pakalpojumu; Novogent serveris palaidīs vārteju, kad tā būs vajadzīga",
    stopping: "Aptur Novogent Botu Hermes vārteju",
    stopped: "Hermes vārteja apturēta",
    notStopped: "Hermes vārteja neapstājās; tās Boti turpina strādāt, līdz tā beigs darbu",
    checking: "Pārbauda, vai Novogent var sazināties ar Hermes",
    reachable: "Novogent sazinās ar Hermes",
    unreachable: "Novogent nevar sazināties ar Hermes",
    reasonTitle: "Ko ziņo Hermes",
    repairLater:
      "Boti nevar atbildēt, kamēr Novogent nevar sazināties ar Hermes. Kad iepriekš minētais cēlonis būs novērsts, palaidiet novogent repair: tas pārbaudīs un salabos savienojumu.",
    repairLater_app:
      "Boti nevar atbildēt, kamēr Novogent nevar sazināties ar Hermes. Kad iepriekš minētais cēlonis būs novērsts, izvēlnē „Novogent šajā datorā” izvēlieties „Labot savienojumu ar Hermes”.",
  },
  service: {
    installing: "Iestata fona pakalpojumu",
    installed: "Pakalpojums ir gatavs ({{manager}})",
    starting: "Palaiž Novogent",
    started: "Novogent palaists",
    unavailable: "Šajā datorā nav fona pakalpojumu pārvaldnieka, tāpēc Novogent jāpalaiž jums.",
    linger:
      "Lietotāja {{user}} pakalpojumi apstājas līdz ar izrakstīšanos. Lai Novogent turpinātu darboties, vienreiz palaidiet: sudo loginctl enable-linger {{user}}",
    lingerOn: "Novogent turpinās darboties arī pēc izrakstīšanās",
    runYourself: "Palaidiet Novogent ar šo komandu",
  },
  health: {
    waiting: "Gaida servera atbildi",
    up: "Serveris atbild (v{{version}})",
    timeout: "Serveris 90 sekunžu laikā neatbildēja",
    failed: "Novogent nesāka darboties.",
    logsTitle: "Iemeslu parādīs šī komanda",
  },
  done: {
    title: "Novogent ir gatavs",
    open: "Atveriet {{url}}",
    addresses: "Tas atbild arī šeit:",
    ownerLink:
      "Izveidojiet darbvietas īpašnieka kontu, atverot šo saiti; tajā jau ir iestatīšanas kods:",
    ownerCode: "Iestatīšanas kods, ja adresi ievadāt ar roku: {{code}}",
    model: "Pēc tam lietotne prasīs modeļa kontu, un pirmais Bots gaidīs savā čatā.",
    connectLater: "Lai piekļūtu no tālruņa vai citurienes: novogent connect",
    outro: "Gatavs.",
  },
  onboard: {
    title: "Novogent {{version}}",
    again:
      "Novogent {{version}} jau ir instalēts mapē {{home}}. Darbvietas dati saglabāsies, un mainīsies tikai tas, ko izvēlēsieties.",
    applying: "Instalē",
    stopped: "Instalēšana apturēta.",
  },
  doctor: {
    title: "Novogent pārbaude",
    noInstall: "Mapē {{home}} Novogent vēl nav instalēts (novogent onboard).",
    noInstall_app: "Mapē {{home}} Novogent vēl nav instalēts.",
    done: "Pārbaude pabeigta; nekas nav mainīts.",
  },
  status: {
    title: "Instalācija",
    version: "Versija {{version}} ({{root}})",
    address: "Adrese: {{url}}",
    access: "Piekļuve: {{kind}}",
    workspace: "Darba mape: {{path}}",
    hermes: "Hermes: {{bin}}, mape {{home}}",
    server: "Servera pakalpojums: {{state}}",
    tunnel: "Tuneļa pakalpojums: {{state}}",
    noService: "Nav fona pakalpojuma; palaists ar roku",
    up: "Atbild (v{{version}})",
    down: "Neatbild",
    ownerLink: "Īpašnieka reģistrācija (līdz pirmajam kontam): {{link}}",
    memory: "Atmiņa (Honcho): {{url}}, {{state}}",
    memoryUp: "darbojas",
    memoryDown: "apturēts",
    memoryUnknown: "Docker neatbild",
    kinds: {
      local: "tikai šajā datorā",
      lan: "lokālajā tīklā",
      cloudflare: "Cloudflare Tunnel",
      "cloudflare-token": "Cloudflare Tunnel ar tokenu",
      tailscale: "Tailscale",
      proxy: "savs domēns un reverse proxy",
    },
  },
  manage: {
    notInstalled: "Mapē {{home}} Novogent nav instalēts (novogent onboard).",
    notInstalled_app: "Mapē {{home}} Novogent nav instalēts.",
    noService: "Šai instalācijai nav fona pakalpojuma; palaidiet to ar novogent serve.",
    noService_app:
      "Šī instalācija darbojas bez fona pakalpojuma, tāpēc lietotne to nevar palaist vai apturēt.",
    started: "Palaists",
    stopped: "Apturēts",
    restarted: "Restartēts",
    restartYourself:
      "Lai izmantotu jauno versiju, restartējiet novogent serve, kas pašlaik darbojas.",
    restartYourself_app:
      "Lai izmantotu jauno versiju, restartējiet Novogent tur, kur tas darbojas.",
  },
  memory: {
    ask: "Vai iestatīt atmiņu šajā datorā? Novogent tūlīt ar Docker lejupielādēs atmiņas pakalpojumu Honcho un palaidīs to, kad lietotnē izvēlēsieties atmiņas modeļus.",
    preparing: "Lejupielādē atmiņas pakalpojumu Honcho (pirmajā reizē tas ilgst dažas minūtes)",
    prepared: "Atmiņas pakalpojums Honcho lejupielādēts",
    turnOn:
      "Lai ieslēgtu atmiņu, lietotnē atveriet Iestatījumi > Atmiņa, izvēlieties atmiņas modeļus un tad „Iestatīt atmiņu”.",
    elsewhere:
      "Atmiņa darbojas ar Honcho. Sistēmās Linux un macOS Novogent to iestata automātiski; šeit pievienojiet savu Honcho lietotnē: Iestatījumi > Atmiņa.",
    docker: {
      missing:
        "Atmiņas pakalpojumam Honcho vajadzīgs Docker, bet šajā datorā tā nav. Instalējiet Docker ar Compose un tad iestatiet atmiņu lietotnē: Iestatījumi > Atmiņa.",
      stopped:
        "Atmiņas pakalpojumam Honcho vajadzīgs Docker, bet tas nedarbojas. Palaidiet Docker un tad iestatiet atmiņu lietotnē: Iestatījumi > Atmiņa.",
      denied:
        "Atmiņas pakalpojumam Honcho vajadzīgs Docker, bet Docker šim lietotājam liedz piekļuvi. Pievienojiet lietotāju grupai docker un tad iestatiet atmiņu lietotnē: Iestatījumi > Atmiņa.",
    },
    problems: {
      unsupported:
        "Novogent atmiņas pakalpojumu Honcho automātiski iestata tikai sistēmās Linux un macOS.",
      noDocker: "Nav instalēts Docker ar Compose.",
      dockerStopped: "Docker nedarbojas.",
      dockerDenied: "Docker šim lietotājam liedz piekļuvi.",
      portsBusy: "Atmiņas pakalpojumam Honcho vajadzīgos portus aizņem cita programma.",
      download:
        "Neizdevās lejupielādēt atmiņas pakalpojumu Honcho. Mēģiniet vēlreiz lietotnē: Iestatījumi > Atmiņa.",
      start: "Atmiņas pakalpojums Honcho nesāka darboties.",
      timeout: "Atmiņas pakalpojums Honcho laikā neatbildēja.",
      database: "Neizdevās nolasīt vai ierakstīt atmiņas datubāzi.",
    },
    failed:
      "Neizdevās sagatavot atmiņas pakalpojumu Honcho. Mēģiniet vēlreiz lietotnē: Iestatījumi > Atmiņa.",
    updating: "Atjaunina atmiņas pakalpojumu Honcho",
    updated: "Atmiņas pakalpojums Honcho ir atjaunināts",
    updateFailed: "Atmiņas pakalpojums Honcho nav atjaunināts",
    updateFailedNote:
      "Atmiņas pakalpojums Honcho turpina darboties ar iepriekšējo versiju. Pārbaudiet, vai Docker darbojas, un atjauniniet vēlreiz.",
  },
  update: {
    title: "Novogent atjaunināšana",
    done: "Atjaunināts.",
    same: "Novogent {{version}} jau darbojas ar šo būvējumu.",
    older:
      "Šajā pakotnē ir versija {{version}}, kas ir vecāka par instalēto {{installed}}. Lai atgrieztos pie agrākas versijas, palaidiet novogent rollback.",
    older_app:
      "Šajā lietotnē ir versija {{version}}, kas ir vecāka par instalēto {{installed}}. Lai atgrieztos pie agrākas versijas, izvēlnē „Novogent šajā datorā” izvēlieties „Atgriezties pie iepriekšējās versijas”.",
    busy: "Pašlaik tiek veidota rezerves kopija vai atjaunoti dati. Atjauniniet, kad tas būs pabeigts.",
    checkTitle: "Pārbauda atjaunināšanu uz Novogent {{version}}",
    checkInstalled: "Jaunās versijas pakotnes var instalēt",
    checkBefore: "Pirms atjaunināšanas",
    checkOneWay:
      "Šis atjauninājums piešķir Botiem jaunas identitātes, un pēc izdevušās atjaunināšanas novogent rollback to vairs nevar atsaukt. Vispirms izveidojiet šī datora diska kopiju.",
    checkHermes: "Atjauninājums instalē arī jaunāko Hermes versiju, un to nevar atsaukt.",
    checkUntried:
      "Pārbaudē nevar izmēģināt jaunās versijas palaišanu. Ja tā nesāks darboties, tiks atjaunota pašreizējā versija.",
    checkDone:
      "Ar jūsu datu kopiju atjaunināšana izdodas. Nekas nav mainīts: Novogent {{version}} visu laiku darbojās. Lai instalētu atjauninājumu, palaidiet novogent update.",
    checkFailed:
      "Atjaunināšana šeit apstātos. Nekas nav mainīts: Novogent {{version}} visu laiku darbojās.",
    diskFilled:
      "Diskā beidzās vieta, kamēr tika saglabāta atmiņas datubāze. Atbrīvojiet vietu un atjauniniet vēlreiz.",
    noRoom: "Atjaunināšanai šajā diskā vajag {{needed}} brīvas vietas, bet ir {{free}}.",
    hermesNeeded:
      "Šai versijai vajadzīgs Hermes {{min}} vai jaunāks, bet instalēts ir {{version}}. Hermes tiks atjaunināts, kad jaunā versija būs izmēģināta ar jūsu datu kopiju.",
    hermesOld:
      "Hermes versija joprojām ir {{version}}, bet šai Novogent versijai vajadzīga {{min}} vai jaunāka. Novogent nav mainīts. Atjauniniet Hermes un tad vēlreiz Novogent.",
    hermesUntested:
      "Šī Novogent versija vēl nav pārbaudīta ar Hermes {{version}}; jaunākā pārbaudītā ir {{tested}}. Vai tas skar kādu Novogent daļu, redzams šeit: Iestatījumi > Serveris.",
    stopping: "Aptur serveri",
    stopped: "Serveris apturēts",
    saving: "Saglabā datubāzi, kāda tā ir",
    saved: "Datubāze saglabāta failā {{file}}",
    savingMemory: "Saglabā atmiņas datubāzi",
    memorySaved: "Atmiņas datubāze saglabāta failā {{file}}",
    memoryNotSaved:
      "Neizdevās saglabāt atmiņas datubāzi, tāpēc atmiņai šoreiz paliek pašreizējā versija.",
    memoryKept: "Atmiņai paliek pašreizējā versija, jo pirms tam neizdevās saglabāt tās datubāzi.",
    trying: "Izmēģina jaunās versijas datubāzes izmaiņas ar kopiju",
    tried_zero: "{{count}} datubāzes izmaiņas izmēģinātas, kļūdu nav",
    tried_one: "{{count}} datubāzes izmaiņa izmēģināta, kļūdu nav",
    tried_other: "{{count}} datubāzes izmaiņas izmēģinātas, kļūdu nav",
    noChanges: "Šī versija datubāzē neko nemaina",
    transferring: "Pārbauda Botu identitātes un darbvietas ierakstus",
    transferred: "Darbvietas ieraksti un Botu piesaistes pārbaudītas",
    incompatible:
      "Šis būvējums nevar atvērt visas darbvietas. Izvēlieties būvējumu, kas tās atbalsta.",
    protected: "Šajā instalācijā ir vēl citas darbvietas. Atinstalējiet, nedzēšot to datus.",
    savedTransfer:
      "Šim būvējumam jau ir saglabāta iepriekšējā datubāze. Tās atkopšanas faili ir paturēti.",
    uncertain:
      "Dažus ierakstus neizdevās pārbaudīt. Izmantojiet sākotnējo Hermes instalāciju, Botu vēsturi un darba mapi.",
    unverified: {
      home: "{{subject}} atšķiras no tā, ar ko šī instalācija tika iestatīta. Atlieciet atpakaļ sākotnējo Hermes mapi, spraudņa saiti un darba mapi un atjauniniet vēlreiz.",
      renamed:
        "Botam {{subject}} agrāk bija cits vārds, tāpēc tā agrākos ierakstus nevar atšķirt no cita Bota ierakstiem.",
      older:
        "{{subject}} ir vecāks par Botu ar šādu vārdu, tāpēc var piederēt kādam agrākam Botam. Arī nokopēta vai atjaunota Hermes mape izskatās jaunāka par saviem ierakstiem.",
      history:
        "Darbības, kas ierakstītas Botam {{subject}}, ir cita Bota vēsturē, tāpēc var piederēt tam.",
      folder: "{{subject}} ir saite. Ielieciet tās vietā pašu mapi un atjauniniet vēlreiz.",
      database: "Šo datubāzi nav izveidojusi neviena izlaista versija ({{subject}}).",
      record: "Šo ierakstu neizdevās nolasīt: {{subject}}.",
      changed: "{{subject}} mainījās atjaunināšanas laikā. Atjauniniet vēlreiz.",
    },
    deletedBots: "Izdzēsto Botu ieraksti un faili paturēti ar to pašu identitāti: {{names}}.",
    severalPeople:
      "Tagad katram cilvēkam ir savi čati. Līdzšinējie čati paliek pirmajam īpašniekam, un visi pārējie, kam ir konts, drīkst sarunāties ar jebkuru Botu un uzticēt tam darbu. To var mainīt šeit: Iestatījumi > Cilvēki.",
    unclaimed_zero:
      "Nav zināms, kurš izveidoja {{count}} rutīnas un kartītes, tāpēc tās pagaidām tikai lasa datus. Lai tās darbotos jūsu vārdā, atveriet un saglabājiet katru no tām.",
    unclaimed_one:
      "Nav zināms, kurš izveidoja {{count}} rutīnu vai kartīti, tāpēc tā pagaidām tikai lasa datus. Lai tā darbotos jūsu vārdā, atveriet un saglabājiet to.",
    unclaimed_other:
      "Nav zināms, kurš izveidoja {{count}} rutīnas un kartītes, tāpēc tās pagaidām tikai lasa datus. Lai tās darbotos jūsu vārdā, atveriet un saglabājiet katru no tām.",
    trialFailed: "Jaunās versijas datubāzes izmaiņas ar kopiju neizdevās",
    stoppedBy: "Kas apturēja atjaunināšanu",
    unchanged: "Nekas nav mainīts: Novogent {{version}} atkal darbojas ar tiem pašiem datiem.",
    stillDown:
      "Nekas nav mainīts, bet pēc palaišanas Novogent {{version}} neatbildēja. Iemeslu parādīs novogent logs.",
    stillDown_app:
      "Nekas nav mainīts, bet pēc palaišanas Novogent {{version}} neatbildēja. Lai redzētu iemeslu, izvēlnē „Novogent šajā datorā” izvēlieties „Servera izvade”.",
    waiting: "Gaida Novogent {{version}} atbildi",
    noAnswer: "Novogent {{version}} neatbildēja",
    didNotStart: "Novogent {{version}} nesāka darboties.",
    serverOutput: "Servera pēdējā izvade:",
    reverting: "Atgriežas pie versijas {{version}} ar datubāzi, kāda tā bija pirms atjaunināšanas",
    reverted:
      "Novogent {{version}} atkal darbojas ar datiem, kādi tie bija pirms atjaunināšanas. Atjauninājums nav instalēts.",
    revertFailed:
      "Arī Novogent {{version}} nesāka darboties. Datubāze, kāda tā bija pirms atjaunināšanas, ir failā {{file}}. Iemeslu parādīs novogent logs.",
    revertFailed_app:
      "Arī Novogent {{version}} nesāka darboties. Datubāze, kāda tā bija pirms atjaunināšanas, ir failā {{file}}. Lai redzētu iemeslu, izvēlnē „Novogent šajā datorā” izvēlieties „Servera izvade”.",
    cannotRevert: "Nav agrākas versijas, pie kuras atgriezties. Iemeslu parādīs novogent logs.",
    cannotRevert_app:
      "Nav agrākas versijas, pie kuras atgriezties. Lai redzētu iemeslu, izvēlnē „Novogent šajā datorā” izvēlieties „Servera izvade”.",
  },
  connect: {
    title: "Kā cilvēki piekļūst Novogent",
    address: "Jaunā adrese",
    done: "Tagad Novogent ir pieejams adresē {{url}}.",
  },
  quick: {
    starting: "Atver pagaidu adresi",
    ready: "Pagaidu adrese (līdz Ctrl+C)",
    temporary:
      "Ikviens, kam ir šī adrese, var atvērt pierakstīšanās lapu. Adrese katru reizi ir cita; pastāvīgai adresei izmantojiet novogent connect.",
    closed: "Pagaidu adrese slēgta.",
  },
  backup: {
    title: "Novogent rezerves kopijas izveide",
    off: "Rezerves kopijām vēl nav atkopšanas atslēgas. Ieslēdziet tās lietotnē: Iestatījumi > Rezerves kopijas. Atslēga tiks parādīta vienu reizi.",
    steps: {
      hermes:
        "Veido Hermes rezerves kopiju: visi Boti, to sarunas, atmiņa, prasmes, rutīnas un pierakstīšanās dati",
      database: "Veido Novogent datubāzes un slepeno datu rezerves kopiju",
      memory: "Veido atmiņas datubāzes rezerves kopiju",
      archive: "Šifrē rezerves kopiju un darba mapi ar atkopšanas atslēgu",
      folder: "Kopē uz rezerves kopiju mapi",
      s3: "Augšupielādē krātuvē",
    },
    problems: {
      off: "Rezerves kopijām vēl nav atkopšanas atslēgas.",
      notInstalled: "Šeit Novogent nav instalēts.",
      busy: "Jau tiek veidota cita rezerves kopija vai atjaunoti dati.",
      hermes: "Hermes neizdevās izveidot savu rezerves kopiju.",
      database: "Neizdevās nolasīt Novogent datubāzi.",
      archive: "Neizdevās ierakstīt rezerves kopijas failu. Pārbaudiet, vai diskā pietiek vietas.",
    },
    done: "Rezerves kopija izveidota: {{file}} ({{size}})",
    missingMachines:
      "Šajā rezerves kopijā trūkst vienas vai vairāku Hermes instalāciju datu. Pārbaudiet to savienojumus (Iestatījumi > Serveris) un izveidojiet rezerves kopiju vēlreiz.",
    missingMemory: "Šajā rezerves kopijā nav atmiņas datubāzes, jo Honcho nedarbojās.",
    missingHermesFiles: "Dažus savus failus Hermes neiekļāva; pārējie ir rezerves kopijā.",
    folderFailed: "Neizdevās nokopēt uz rezerves kopiju mapi.",
    s3Failed: "Neizdevās augšupielādēt krātuvē.",
  },
  restore: {
    title: "Atjaunošana no rezerves kopijas",
    noFile: "Šeit faila nav: {{file}}.",
    askKey: "Rezerves kopijas atkopšanas atslēga",
    notAKey: "Atkopšanas atslēga sākas ar AGE-SECRET-KEY-PQ-1.",
    fetching: "Lejupielādē rezerves kopiju no krātuves",
    opening: "Atver rezerves kopiju",
    opened: "Rezerves kopija atvērta (izveidota: {{date}})",
    wrongKey: "Ar šo atkopšanas atslēgu rezerves kopiju nevar atvērt.",
    notABackup: "Šis fails nav Novogent rezerves kopija vai ir bojāts.",
    summaryTitle: "Rezerves kopijā",
    summary: "Izveidota: {{date}}, ar Novogent {{novogent}} un Hermes {{hermes}}.",
    summaryMemory: "Atmiņas datubāze tajā ir.",
    summaryNoMemory: "Atmiņas datubāzes tajā nav.",
    undoPoint: "Vispirms veido šīs instalācijas rezerves kopiju, lai atjaunošanu varētu atsaukt",
    undoPointMade: "Šīs instalācijas rezerves kopija ir failā {{file}}",
    stopping: "Aptur Novogent un tā Botus",
    steps: {
      hermes: "Atjauno Hermes: visus Botus, to sarunas, atmiņu un pierakstīšanās datus",
      database: "Atjauno Novogent datubāzi un slepeno atslēgu",
      workspace: "Atjauno darba mapi",
      memory: "Atjauno atmiņas datubāzi un palaiž Honcho",
    },
    hermesNote: "Dažus failus Hermes neiekļāva:",
    hermesRefused:
      "Hermes noraidīja rezerves kopiju un neko neatjaunoja. Šī instalācija nav mainīta.",
    unchanged: "Novogent atkal darbojas kā iepriekš.",
    startYourself:
      "Palaidiet Novogent no jauna: šai instalācijai nav pakalpojuma, kas to palaistu.",
    workspaceAside: "Darba mape, kas bija šeit, tagad ir {{folder}}.",
    memoryFailed:
      "Neizdevās atjaunot atmiņas pakalpojumu Honcho: {{problem}} Kamēr tas nedarbojas, Boti nevar piekļūt atmiņai.",
    done: "Atjaunots. Lai to atsauktu, atjaunojiet no faila {{file}} ar to pašu atkopšanas atslēgu.",
    failed: "Atjaunošana apstājās, pirms tika pabeigta.",
    undo: "Daļa rezerves kopijas jau ir atjaunota. Lai atgrieztos pie iepriekšējā stāvokļa, atjaunojiet no faila {{file}} ar to pašu atkopšanas atslēgu.",
  },
  rollback: {
    incompatible:
      "Šī versija nevar nolasīt darbvietas Botu ID. Atjaunojiet agrāko versiju kopā ar tās datubāzi un darba mapēm.",
    none: "Nav agrākas versijas, pie kuras atgriezties.",
    done: "Atkal darbojas {{folder}}.",
  },
  repair: {
    title: "Novogent savienojuma ar Hermes labošana",
    noVersion:
      "Šajā instalācijā nav versijas, ko labot; palaidiet novogent onboard, lai to instalētu vēlreiz.",
    noVersion_app:
      "Šajā instalācijā nav versijas, ko labot. Lai to instalētu vēlreiz, izvēlnē „Novogent šajā datorā” izvēlieties „Palaist instalēšanu vēlreiz”.",
    moved: "Tagad Novogent palaiž Hermes no {{to}} (iepriekš: {{from}})",
    gateway: "Atjaunina Hermes vārtejas pakalpojumu",
    gatewayStarted: "Hermes vārtejas pakalpojums ir atjaunināts un darbojas",
    gatewayFailed: "Hermes vārtejas pakalpojums nesāka darboties",
    noGatewayService: "Šajā Hermes mapē nav vārtejas pakalpojuma; vārteju palaiž Novogent serveris",
    done: "Salabots: Novogent sazinās ar Hermes.",
    notDone:
      "Novogent joprojām nevar sazināties ar Hermes; cēlonis redzams iepriekš, sadaļā „Ko ziņo Hermes”.",
    stopped: "Labošana apturēta.",
  },
  uninstall: {
    purgeQuestion:
      "Vai dzēst mapi {{home}} ar darbvietas datubāzi, tās slepeno atslēgu un Novogent Hermes mapi? Šo darbību nevar atsaukt.",
    keptData: "Noņemts. Darbvietas dati paliek mapē {{home}}; novogent onboard tos atkal atradīs.",
    keptData_app:
      "Noņemts. Darbvietas dati paliek mapē {{home}}; ja Novogent šajā datorā instalēsiet vēlreiz, tas tos atradīs.",
    purged: "Noņemts ar visiem datiem.",
  },
};
