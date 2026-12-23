import type { Translated } from "../../translation";

export const installer: Translated = {
  common: {
    yes: "da",
    no: "ne",
    cancelled:
      "Ustavljeno. Že dokončani koraki ostanejo, kot so. Za nadaljevanje znova zaženite ukaz.",
    needsAnswer:
      "Ni odgovora na vprašanje »{{question}}«. Zaženite ukaz v terminalu ali podajte odgovor kot možnost (novogent help).",
  },
  companion: {
    title: "Povezava Hermesa z obstoječim delovnim prostorom",
    origin:
      "Vnesite naslov HTTPS delovnega prostora. Na samem strežniku lahko uporabite http://127.0.0.1 z vrati strežnika.",
    name: "Poimenujte namestitev Hermesa na tem računalniku. Za vnovično povezavo uporabite isto ime.",
    invalidName:
      "Uporabite od 1 do 32 malih črk od a do z, števk ali vezajev. Začnite s črko ali števko.",
    invalidOrigin: "Vnesite samo naslov delovnega prostora. Povezava na daljavo zahteva HTTPS.",
    secret:
      "Vnesite enkratno kodo za seznanitev, ki jo v delovnem prostoru najdete pod Nastavitve > Strežnik.",
    code: "Vnesite celotno kodo za seznanitev.",
    restore:
      "Želite izgubljeno namestitev Hermesa na tem računalniku obnoviti iz varnostne kopije delovnega prostora?",
    renewCode:
      "Pod Nastavitve > Strežnik ustvarite novo kodo za izgubljeno namestitev in jo vnesite tukaj. Koda določa, za kateri delovni prostor gre.",
    backupFile: "Vnesite celotno pot do lastnikove varnostne kopije .age na tem računalniku.",
    invalidFile: "Vnesite celotno pot do obstoječe datoteke .age.",
    installation:
      "Pod Nastavitve > Strežnik kopirajte ID izgubljene namestitve in ga vnesite tukaj.",
    invalidInstallation: "Vnesite celoten ID namestitve, skupaj z vezaji.",
    restoring: "Obnavljanje izbrane namestitve Hermesa",
    restoreFailed:
      "Te namestitve ni bilo mogoče obnoviti. Preverite varnostno kopijo, delovni prostor in ID namestitve. Če želite obnoviti drugo namestitev, izberite novo ime.",
    incomplete:
      "V tej mapi so že podatki. Če želite obnoviti varnostno kopijo, začnite znova z imenom, ki še ni v uporabi.",
    retry:
      "Ta namestitev čaka na seznanitev. Odprite namestitveni program, uporabite isto ime in naslov delovnega prostora ter pod Nastavitve > Strežnik ustvarite novo kodo za to namestitev.",
    foreign: "To ime pripada drugemu delovnemu prostoru. Izberite novo ime.",
    busy: "Seznanjanje ali vzdrževanje te namestitve Hermesa že poteka. Počakajte, da se konča.",
    protected:
      "V tej mapi so ločene namestitve Hermesa. Odstranite Novogent, ne da bi izbrisali njegove podatke.",
    options:
      "To povezavo lahko vzdržujete brez posodobitve Hermesa in brez brisanja podatkov. Izpustite --hermes in --purge.",
    missing: "Pod tem imenom ni seznanjene namestitve. Preverite ime ali znova seznanite Hermes.",
    incompatible:
      "Ta namestitev potrebuje Hermes {{min}} ali novejši in njegovega odjemalca za prehod. Preverite različico, nameščeno na tem računalniku.",
    working:
      "Ni bilo mogoče potrditi, da Boti mirujejo. Preverite Hermes in počakajte, da se delo v teku konča.",
    older:
      "Ta paket je starejši od nameščene različice. Uporabite rollback z istim imenom namestitve.",
    affected: "Ta sprememba v namestitvi {{name}} vpliva na te Bote: {{bots}}.",
    maintained:
      "Namestitev {{name}} je znova povezana z delovnim prostorom, različica Novogenta: {{version}}.",
    removed:
      "Storitev za povezavo in nameščene različice so odstranjene. Mapa Hermesa, seznanitev in delovni prostor so ostali nedotaknjeni.",
    maintenanceFailed:
      "Vzdrževanje ni uspelo. Preden poskusite znova, preverite datoteke te namestitve in povezavo z delovnim prostorom.",
    recovered:
      "Prejšnja različica je obnovljena. Če želite spremembo izvesti, znova zaženite ukaz.",
    recoveryFailed:
      "Povrnitve ni bilo mogoče dokončati. Preverite Hermes in povezavo z delovnim prostorom, nato zaženite repair z istim imenom.",
    unavailable: "Na tem računalniku ni mogoče zagnati storitve v ozadju.",
    pairing: "Preverjanje delovnega prostora in namestitve Hermesa",
    failed:
      "Povezave ni bilo mogoče preveriti. Preverite naslov in lastnika delovnega prostora prosite za novo kodo.",
    done: "Hermes je seznanjen. Stanje preverjanja dostopa si oglejte pod Nastavitve > Strežnik.",
  },
  help: {
    companion: "Poveže ločeno namestitev Hermesa z obstoječim delovnim prostorom",
    usage: "Uporaba: novogent <command> [možnosti]",
    onboard: "Namesti Novogent na ta računalnik ali znova zažene namestitev",
    doctor: "Preveri ta računalnik, Hermes in namestitev, ne da bi kaj spremenil",
    repair: "Znova poišče Hermes in odpravi, kar Novogentu preprečuje dostop do njega",
    status: "Pokaže namestitev in pove, ali se odziva",
    control: "Zažene, ustavi ali znova zažene strežnik (in njegov tunel)",
    logs: "Pokaže izpis strežnika; -f ga spremlja sproti, --tunnel pokaže izpis tunela",
    update:
      "Namesti to različico in znova zažene strežnik; najprej posodobi Hermes, če ta različica to zahteva ali če dodate --hermes",
    updateCheck:
      "Preizkusi posodobitev na kopiji podatkov in pove, kaj bi naredila; delujoča različica ostane, kot je",
    rollback: "Vrne različico, ki je bila nameščena pred to",
    connect: "Spremeni, kako ljudje dostopajo do Novogenta",
    quick: "Odpre začasen javni naslov brez računa Cloudflare, do Ctrl+C",
    serve: "Zažene strežnik v tem terminalu (ta ukaz izvaja storitev)",
    uninstall: "Odstrani storitve in nameščene različice; --purge izbriše tudi podatke",
    backup: "Takoj ustvari varnostno kopijo celotne namestitve, enako kot po urniku",
    restore: "Podatke te namestitve nadomesti z varnostno kopijo; vpraša za njen obnovitveni ključ",
    options: "Možnosti:",
    home: "Mapa namestitve (privzeto ~/.novogent)",
    lang: "Jezik teh sporočil",
    yes: "Brez vprašanj, povsod s privzetim odgovorom",
    access: "Kako ljudje dostopajo do Novogenta, brez vprašanja",
    memory: "Ali naj se v Dockerju pripravi Honcho za spomin, brez vprašanja",
  },
  system: {
    title: "Ta računalnik",
    checking: "Preverjanje tega računalnika",
    checked: "Računalnik je preverjen",
    lowMemory:
      "Ta računalnik ima manj kot 2 GB pomnilnika. Boti bodo morda delali počasi ali se ustavljali.",
    lowDisk: "Na disku je manj kot 5 GB prostega prostora.",
    inContainer:
      "Videti je, da je to vsebnik. V vsebniku je preprosteje uporabiti sliko Novogenta (deploy/docker).",
  },
  node: {
    looking: "Iskanje okolja Node, ki poganja strežnik Novogenta",
    hermes: "Node {{version}} iz Hermesa",
    system: "Node {{version}} na tem računalniku ({{path}})",
    installing: "Hermes namešča svoj Node",
    installFailed: "Hermes ni mogel namestiti svojega okolja Node (izhodna koda {{code}}).",
    missing:
      "Niti Hermes niti ta računalnik nima okolja Node {{min}} ali novejšega, Hermes pa ga ni mogel namestiti.",
  },
  report: {
    os: "{{name}} ({{arch}})",
    memory: "Pomnilnik: prosto {{free}} GB od {{total}} GB",
    disk: "Disk: prosto {{free}} GB",
    service: "Storitve v ozadju: {{manager}}",
    serviceNone:
      "Ni upravitelja storitev v ozadju; Novogent deluje le, dokler je odprt v terminalu",
    linger:
      "Storitve računa {{user}} se ob odjavi ustavijo. Da bo Novogent deloval naprej, enkrat zaženite: sudo loginctl enable-linger {{user}}",
    container: "Deluje v vsebniku",
    root: "Deluje kot root. Za Bote je varnejši navaden uporabniški račun.",
    tools: "Najdeno: {{tools}}",
    hermesNone: "Na tem računalniku ni Hermesa",
    hermesBroken: "ne deluje: {{error}}",
    hermesMethod: "način namestitve: {{method}}, mapa: {{dir}}",
    hermesOld: "starejši od {{min}}, najstarejše različice Hermesa, s katero deluje Novogent",
    hermesNoClient: "ta Hermes nima odjemalca prehoda za Node; posodobite ga",
    hermesDesktop: "Hermesova namizna aplikacija je nameščena: {{path}}",
    hermesContainer: "Deluje vsebnik s Hermesom: {{name}}",
    homeMissing: "Mapa {{path}} še ne obstaja",
    home: "{{path}}",
    homeProfiles_one: "{{count}} agent: {{names}}",
    homeProfiles_two: "{{count}} agenta: {{names}}",
    homeProfiles_few: "{{count}} agenti: {{names}}",
    homeProfiles_other: "{{count}} agentov: {{names}}",
    homeModel: "Model: {{model}} ({{provider}})",
    homeNoModel: "Model še ni izbran",
    homeGatewayUp: "Prehod deluje (v{{version}})",
    homeGatewayDown: "Prehod ne deluje",
    homePluginOn: "Novogentov vtičnik je vklopljen ({{target}})",
    homePluginOff: "Novogentov vtičnik je povezan, a izklopljen ({{target}})",
    homeBotMode: "V njej so že Novogentovi Boti",
  },
  hermes: {
    title: "Hermes",
    looking: "Iskanje Hermesa",
    shared:
      "Ustavljeno, ker bi sprememba Hermesa lahko prekinila delo v teh namestitvah: {{names}}. Preden ga posodobite ali popravite, preverite, katere namestitve si delijo Hermes.",
    unknown: "neznana lokalna namestitev",
    found_one: "Najdena je {{count}} namestitev Hermesa",
    found_two: "Najdeni sta {{count}} namestitvi Hermesa",
    found_few: "Najdene so {{count}} namestitve Hermesa",
    found_other: "Najdenih je {{count}} namestitev Hermesa",
    oldQuestion: "Hermes {{version}} je starejši od {{min}}. Kako želite nadaljevati?",
    update: "Posodobi ta Hermes",
    install: "Namesti nov Hermes z uradnim namestitvenim programom",
    stop: "Ustavi tukaj",
    stopHint: "Namestite Hermes sami in nato to zaženite znova",
    missingQuestion:
      "Na tem računalniku ni Hermesa, ki bi ga Novogent lahko uporabljal. Ga želite namestiti zdaj?",
    namedBroken:
      "Hermes, izbran za Novogent, ne deluje ({{bin}}: {{problem}}). Nič ni spremenjeno. Popravite ga ali izberite drugega in nato to zaženite znova.",
    namedNoClient:
      "Hermes, izbran za Novogent ({{bin}}), nima odjemalca prehoda za Novogent. Nič ni spremenjeno. Posodobite ga ali izberite drugega in nato to zaženite znova.",
    stopped: "Ustavljeno. Namestite Hermes ({{url}}) in nato znova zaženite novogent onboard.",
    stopped_app:
      "Ustavljeno. Namestite Hermes ({{url}}) in nato znova namestite Novogent na ta računalnik.",
    updating: "Posodabljanje Hermesa z njegovim programom za posodobitve",
    updateFailed: "Posodobitev Hermesa se je končala s kodo {{code}}.",
    installing: "Izvajanje Hermesovega namestitvenega programa ({{url}})",
    installFailed: "Hermesov namestitveni program se je končal s kodo {{code}}.",
    installed: "Hermes je nameščen",
    notSettled:
      "Tudi po namestitvi in posodobitvi ni Hermesa, ki bi ga Novogent lahko uporabljal. Zaženite novogent doctor.",
    notSettled_app:
      "Tudi po namestitvi in posodobitvi ni Hermesa, ki bi ga Novogent lahko uporabljal. V meniju izberite Novogent na tem računalniku > Preveri ta računalnik.",
    preparing: "Priprava Hermesa za delovni prostor",
    prepared: "Hermes je pripravljen",
  },
  home: {
    title: "Mape Hermesa",
    question: "Kje naj živijo Boti delovnega prostora?",
    separate: "V svoji mapi Hermesa (priporočeno)",
    separateHint: "{{path}}; vaš Hermes ostane, kot je",
    existing: "V vašem Hermesu",
    existingHint_one: "{{path}}; iz {{count}} agenta v njej nastane Bot",
    existingHint_two: "{{path}}; iz {{count}} agentov v njej nastaneta Bota",
    existingHint_few: "{{path}}; iz {{count}} agentov v njej nastanejo Boti",
    existingHint_other: "{{path}}; iz {{count}} agentov v njej nastanejo Boti",
    existingNew: "{{path}}, ustvari se zdaj",
    sharedGateway: "Prehod vašega Hermesa deluje; uporablja ga tudi Novogent.",
  },
  workspace: {
    question: "Mapa za datoteke in projekte Botov",
    absolute: "Vnesite celotno pot: začne se z / ali v sistemu Windows s črko pogona.",
    inRepository:
      "Mapa {{repository}} je repozitorij git. Boti, ki bi delali v njej, bi jo imeli za svoj projekt.",
  },
  port: {
    invalid: "{{port}} ni številka vrat (od 1 do 65535).",
    moved: "Vrata {{from}} so zasedena; Novogent uporablja vrata {{to}}.",
    busy: "Vrata {{port}} uporablja drug program.",
  },
  access: {
    question: "Kako bodo ljudje dostopali do Novogenta?",
    addressUsed: "Ta naslov uporablja drug delovni prostor. Izberite drugo ime gostitelja.",
    invalidHostname: "Vnesite ime gostitelja, na primer novogent.example.com, brez https://.",
    local: {
      label: "Samo ta računalnik",
      hint: "http://localhost; dostop od drugod lahko kadar koli dodate pod Nastavitve > Oddaljeni dostop ali z ukazom novogent connect",
      hint_app:
        "http://localhost; dostop od drugod lahko kadar koli dodate v meniju Novogent na tem računalniku",
    },
    lan: {
      label: "Lokalno omrežje",
      hint: "Telefoni v istem omrežju odprejo {{address}}",
      none: "Ta računalnik nima naslova v lokalnem omrežju.",
      passkeys:
        "Brskalniki dovolijo ključe za dostop in obvestila samo prek HTTPS ali na naslovu localhost. Na naslovu v lokalnem omrežju se prijavite z geslom.",
    },
    cloudflare: {
      label: "Cloudflare Tunnel (priporočeno za dostop od drugod)",
      hint: "Stalen naslov https na vaši domeni brez odprtih vrat; potrebujete račun Cloudflare, v katerem je ta domena",
      hostname: "Naslov na vaši domeni",
      downloading: "Prenašanje programa cloudflared",
      downloaded: "Program cloudflared je prenesen",
      needsLogin:
        "Za prijavo v Cloudflare je potreben brskalnik. V terminalu zaženite novogent connect ali izberite način z žetonom (cloudflare-token).",
      loginNote:
        "V brskalniku se odpre stran Cloudflare: prijavite se, izberite domeno in potrdite. Če se brskalnik ne odpre, odprite povezavo, ki jo izpiše cloudflared.",
      loginFailed: "Prijava v Cloudflare ni bila dokončana.",
      downloadFailed: "Programa cloudflared ni bilo mogoče prenesti.",
      creating: "Nastavljanje tunela",
      tunnelFailed: "Tunela ni bilo mogoče nastaviti.",
      routing: "Usmerjanje naslova na tunel",
      recordExists: "Naslov {{host}} že kaže drugam. Želite, da odslej kaže na ta tunel?",
      routeFailed: "Zapisa DNS ni bilo mogoče ustvariti.",
    },
    cloudflareToken: {
      label: "Cloudflare Tunnel z žetonom",
      hint: "Ustvarite tunel na nadzorni plošči Cloudflare in prilepite njegov žeton; brskalnik tukaj ni potreben",
      steps:
        "1. Na nadzorni plošči Cloudflare: Zero Trust > Networks > Tunnels > Create a tunnel (Cloudflared).\n2. Dodajte public hostname in mu za service nastavite {{service}}\n3. Kopirajte žeton iz tam prikazanega ukaza za namestitev (dolgo besedilo za --token).",
      token: "Žeton tunela",
      invalid: "To ni videti kot žeton tunela.",
    },
    tailscale: {
      label: "Tailscale (zasebno omrežje)",
      ready: "Vaše naprave v omrežju tailnet odprejo https://{{name}}",
      stopped: "Tailscale je nameščen, a ni povezan. Najprej zaženite tailscale up.",
      missing: "Tailscale ni nameščen (tailscale.com/download).",
      serving: "Vklapljanje naslova v omrežju tailnet",
      serveFailed:
        "Ukaz tailscale serve ni uspel. Morda je treba v skrbniški konzoli Tailscale za tailnet vklopiti HTTPS, za delovanje brez sudo pa Tailscale enkrat potrebuje: sudo tailscale set --operator=$USER",
    },
    proxy: {
      address:
        "Naslov IP računalnika s proxyjem (Novogent samo od njega sprejme podatek, kdo je obiskovalec)",
      invalidAddress: "Vnesite naslov IP, na primer 192.168.1.10.",
      label: "Lastna domena in reverse proxy",
      hint: "Caddy, nginx, Traefik ali drug proxy pred tem računalnikom",
      url: "Naslov, ki ga odprejo ljudje",
      invalid: "Vnesite celoten naslov, na primer https://novogent.example.com.",
      remote:
        "Ali proxy deluje na drugem računalniku? Potem je Novogent dosegljiv iz omrežja, ne samo s tega računalnika.",
      snippet: "Nastavitve proxyja (shranjene tudi v mapi {{folder}})",
    },
  },
  app: {
    installing: "Nameščanje Novogenta",
    installed: "Novogent {{folder}} je nameščen",
  },
  plugin: {
    enabling: "Vklapljanje Novogentovega vtičnika za Hermes",
    enabled: "Vtičnik je vklopljen",
    keptFolder: "Mapa vtičnika ostane, kot je",
    keptFolderNote:
      "Hermes že ima svojo mapo plugins/novogent, zato je ostala, kot je. Če želite uporabljati vtičnik te različice, jo odstranite in to zaženite znova.",
    reloading: "Nalaganje novega vtičnika v Hermes",
    reloaded_one: "Hermes uporablja novi vtičnik za {{count}} Bota",
    reloaded_two: "Hermes uporablja novi vtičnik za {{count}} Bota",
    reloaded_few: "Hermes uporablja novi vtičnik za {{count}} Bote",
    reloaded_other: "Hermes uporablja novi vtičnik za {{count}} Botov",
    noGateway: "Hermesov prehod ne deluje; novi vtičnik naloži ob zagonu",
    notReloaded: "Hermes je obdržal prejšnji vtičnik",
    reloadFailed:
      "Hermes do vnovičnega zagona prehoda (hermes gateway restart) uporablja prejšnji vtičnik za te Bote: {{bots}}.",
    reloadFailed_app:
      "Hermes do vnovičnega zagona prehoda, na primer ob vnovičnem zagonu tega računalnika, uporablja prejšnji vtičnik za te Bote: {{bots}}.",
  },
  gateway: {
    installing: "Nastavljanje Hermesovega prehoda kot storitve",
    installed: "Storitev Hermesovega prehoda je pripravljena",
    failed:
      "Storitve Hermesovega prehoda ni bilo mogoče nastaviti; strežnik Novogenta prehod zažene, ko ga potrebuje",
    stopping: "Ustavljanje Hermesovega prehoda za Novogentove Bote",
    stopped: "Hermesov prehod je ustavljen",
    notStopped: "Hermesov prehod se ni ustavil; njegovi Boti delajo, dokler se ne konča",
    checking: "Preverjanje povezave Novogenta s Hermesom",
    reachable: "Novogent je povezan s Hermesom",
    unreachable: "Novogent se ne more povezati s Hermesom",
    reasonTitle: "Hermes sporoča",
    repairLater:
      "Boti ne morejo odgovarjati, dokler Novogent nima povezave s Hermesom. Ko odpravite zgornji vzrok, novogent repair preveri in popravi povezavo.",
    repairLater_app:
      "Boti ne morejo odgovarjati, dokler Novogent nima povezave s Hermesom. Ko odpravite zgornji vzrok, v meniju izberite Novogent na tem računalniku > Popravi povezavo s Hermesom.",
  },
  service: {
    installing: "Nastavljanje storitve v ozadju",
    installed: "Storitev je pripravljena ({{manager}})",
    starting: "Zaganjanje Novogenta",
    started: "Novogent je zagnan",
    unavailable: "Ta računalnik nima upravitelja storitev v ozadju; Novogent zaženite sami.",
    linger:
      "Storitve računa {{user}} se ob odjavi ustavijo. Da bo Novogent deloval naprej, enkrat zaženite: sudo loginctl enable-linger {{user}}",
    lingerOn: "Novogent deluje tudi po odjavi",
    runYourself: "Novogent zaženete z ukazom",
  },
  health: {
    waiting: "Čakanje na odziv strežnika",
    up: "Strežnik se odziva (v{{version}})",
    timeout: "Strežnik se ni odzval v 90 sekundah",
    failed: "Novogent se ni zagnal.",
    logsTitle: "Vzrok pokaže ukaz",
  },
  done: {
    title: "Novogent je pripravljen",
    open: "Odprite {{url}}",
    addresses: "Dosegljiv je tudi na naslovih:",
    ownerLink:
      "Račun lastnika delovnega prostora ustvarite na tej povezavi; koda za nastavitev je že v njej:",
    ownerCode: "Koda za nastavitev, če naslov vtipkate sami: {{code}}",
    model:
      "Aplikacija nato zahteva račun pri storitvi z modeli, prvi Bot pa vas že čaka v klepetu.",
    connectLater: "Za dostop s telefona ali od drugod: novogent connect",
    outro: "Končano.",
  },
  onboard: {
    title: "Novogent {{version}}",
    again:
      "Novogent {{version}} je že nameščen v mapi {{home}}. Ta zagon ohrani podatke delovnega prostora in spremeni samo to, kar izberete.",
    applying: "Nameščanje",
    stopped: "Namestitev je ustavljena.",
  },
  doctor: {
    title: "Preverjanje Novogenta",
    noInstall: "Novogent v mapi {{home}} še ni nameščen (novogent onboard).",
    noInstall_app: "Novogent v mapi {{home}} še ni nameščen.",
    done: "Preverjanje je končano; nič ni spremenjeno.",
  },
  status: {
    title: "Namestitev",
    version: "Različica {{version}} ({{root}})",
    address: "Naslov: {{url}}",
    access: "Način dostopa: {{kind}}",
    workspace: "Delovna mapa: {{path}}",
    hermes: "Hermes: {{bin}}, mapa {{home}}",
    server: "Storitev strežnika: {{state}}",
    tunnel: "Storitev tunela: {{state}}",
    noService: "Brez storitve v ozadju; zažene se ročno",
    up: "Se odziva (v{{version}})",
    down: "Se ne odziva",
    ownerLink: "Registracija lastnika (do prvega računa): {{link}}",
    memory: "Spomin (Honcho): {{url}}, {{state}}",
    memoryUp: "deluje",
    memoryDown: "ustavljen",
    memoryUnknown: "Docker se ne odziva",
    kinds: {
      local: "samo ta računalnik",
      lan: "lokalno omrežje",
      cloudflare: "Cloudflare Tunnel",
      "cloudflare-token": "Cloudflare Tunnel z žetonom",
      tailscale: "Tailscale",
      proxy: "lastna domena in reverse proxy",
    },
  },
  manage: {
    notInstalled: "Novogent v mapi {{home}} ni nameščen (novogent onboard).",
    notInstalled_app: "Novogent v mapi {{home}} ni nameščen.",
    noService: "Ta namestitev nima storitve v ozadju; zaženite jo z novogent serve.",
    noService_app:
      "Ta namestitev deluje brez storitve v ozadju, zato je aplikacija ne more zagnati ali ustaviti.",
    started: "Zagnano",
    stopped: "Ustavljeno",
    restarted: "Znova zagnano",
    restartYourself: "Za uporabo nove različice znova zaženite novogent serve.",
    restartYourself_app: "Za uporabo nove različice znova zaženite Novogent tam, kjer deluje.",
  },
  memory: {
    ask: "Želite nastaviti spomin na tem računalniku? Novogent zdaj v Docker prenese Honcho, storitev za spomin, in jo zažene, ko v aplikaciji izberete modele za spomin.",
    preparing: "Prenašanje Honcha za spomin (prvič traja nekaj minut)",
    prepared: "Honcho za spomin je prenesen",
    turnOn:
      "Za vklop spomina v aplikaciji odprite Nastavitve > Spomin, izberite modele in nato tapnite »Nastavi spomin«.",
    elsewhere:
      "Spomin deluje s Honchem. V sistemih Linux in macOS ga Novogent nastavi sam; tukaj v aplikaciji pod Nastavitve > Spomin povežite Honcho, ki ga poganjate sami.",
    docker: {
      missing:
        "Spomin deluje s Honchem v Dockerju, ki ga ta računalnik nima. Namestite Docker s Compose, nato spomin nastavite v aplikaciji pod Nastavitve > Spomin.",
      stopped:
        "Spomin deluje s Honchem v Dockerju, ki je ustavljen. Zaženite Docker, nato spomin nastavite v aplikaciji pod Nastavitve > Spomin.",
      denied:
        "Spomin deluje s Honchem v Dockerju, ki temu uporabniškemu računu ne dovoli dostopa. Dodajte račun v skupino docker, nato spomin nastavite v aplikaciji pod Nastavitve > Spomin.",
    },
    problems: {
      unsupported: "Novogent sam nastavi Honcho za spomin samo v sistemih Linux in macOS.",
      noDocker: "Docker s Compose ni nameščen.",
      dockerStopped: "Docker ne deluje.",
      dockerDenied: "Docker temu uporabniškemu računu ne dovoli dostopa.",
      portsBusy: "Vrata, ki jih potrebuje Honcho za spomin, uporablja drug program.",
      download:
        "Honcha za spomin ni bilo mogoče prenesti; v aplikaciji lahko poskusite znova pod Nastavitve > Spomin.",
      start: "Honcho za spomin se ni zagnal.",
      timeout: "Honcho za spomin se ni pravočasno odzval.",
      database: "Podatkovne zbirke spomina ni bilo mogoče prebrati ali zapisati.",
    },
    failed:
      "Honcha za spomin ni bilo mogoče pripraviti; v aplikaciji lahko poskusite znova pod Nastavitve > Spomin.",
    updating: "Posodabljanje Honcha za spomin",
    updated: "Honcho za spomin je posodobljen",
    updateFailed: "Honcho za spomin ni posodobljen",
    updateFailedNote:
      "Honcho za spomin še naprej deluje v prejšnji različici. Preverite, ali Docker deluje, in znova zaženite posodobitev.",
  },
  update: {
    title: "Posodabljanje Novogenta",
    done: "Posodobljeno.",
    same: "Novogent {{version}} že uporablja to izdajo.",
    older:
      "Ta paket vsebuje različico {{version}}, ki je starejša od nameščene {{installed}}. Na prejšnjo različico se vrnete z novogent rollback.",
    older_app:
      "Ta aplikacija vsebuje različico {{version}}, ki je starejša od nameščene {{installed}}. Za vrnitev na prejšnjo različico v meniju izberite Novogent na tem računalniku > Vrni prejšnjo različico.",
    busy: "Varnostno kopiranje ali obnovitev še poteka. Posodobite, ko se konča.",
    checkTitle: "Preizkušanje posodobitve na Novogent {{version}}",
    checkInstalled: "Paketi nove različice se namestijo brez napak",
    checkBefore: "Pred posodobitvijo",
    checkOneWay:
      "Ta posodobitev da Botom nove identitete in po uspešnem koncu je novogent rollback ne more razveljaviti. Najprej naredite kopijo diska tega računalnika.",
    checkHermes:
      "S to posodobitvijo dobi najnovejšo različico tudi Hermes, tega pa ni mogoče razveljaviti.",
    checkUntried:
      "Preizkus ne more preveriti zagona nove različice. Če se ne zažene, posodobitev vrne sedanjo.",
    checkDone:
      "Posodobitev na kopiji vaših podatkov uspe. Nič ni spremenjeno: Novogent {{version}} je ves čas deloval. Za namestitev zaženite novogent update.",
    checkFailed:
      "Posodobitev bi se tukaj ustavila. Nič ni spremenjeno: Novogent {{version}} je ves čas deloval.",
    diskFilled:
      "Med shranjevanjem podatkovne zbirke spomina je zmanjkalo prostora na disku. Sprostite nekaj prostora in znova zaženite posodobitev.",
    noRoom: "Posodobitev na tem disku potrebuje {{needed}} prostora, na voljo pa je {{free}}.",
    hermesNeeded:
      "Ta različica potrebuje Hermes {{min}} ali novejši, nameščen pa je {{version}}. Hermes se posodobi, ko je nova različica preizkušena na kopiji vaših podatkov.",
    hermesOld:
      "Hermes je še vedno v različici {{version}}, ta različica Novogenta pa potrebuje {{min}} ali novejšo. Novogent ni spremenjen. Posodobite Hermes in nato znova Novogent.",
    hermesUntested:
      "Ta različica Novogenta še ni preizkušena s Hermesom {{version}}; najnovejša preizkušena je {{tested}}. Ali to vpliva na kateri del Novogenta, piše pod Nastavitve > Strežnik.",
    stopping: "Ustavljanje strežnika",
    stopped: "Strežnik je ustavljen",
    saving: "Shranjevanje podatkovne zbirke, kakršna je",
    saved: "Podatkovna zbirka je shranjena v {{file}}",
    savingMemory: "Shranjevanje podatkovne zbirke spomina",
    memorySaved: "Podatkovna zbirka spomina je shranjena v {{file}}",
    memoryNotSaved:
      "Podatkovne zbirke spomina ni bilo mogoče shraniti, zato spomin tokrat ostane v sedanji različici.",
    memoryKept:
      "Spomin ostane v sedanji različici, ker njegove podatkovne zbirke prej ni bilo mogoče shraniti.",
    trying: "Preizkušanje sprememb podatkovne zbirke na kopiji",
    tried_one: "{{count}} sprememba podatkovne zbirke se uveljavi brez napak",
    tried_two: "{{count}} spremembi podatkovne zbirke se uveljavita brez napak",
    tried_few: "{{count}} spremembe podatkovne zbirke se uveljavijo brez napak",
    tried_other: "{{count}} sprememb podatkovne zbirke se uveljavi brez napak",
    noChanges: "Ta različica v podatkovni zbirki ne spremeni ničesar",
    transferring: "Preverjanje identitet Botov in zapisov delovnega prostora",
    transferred: "Zapisi delovnega prostora in povezave z Boti so preverjeni",
    incompatible:
      "Ta izdaja ne more odpreti vseh delovnih prostorov. Izberite izdajo, ki jih podpira.",
    protected:
      "V tej namestitvi so še drugi delovni prostori. Odstranite jo brez brisanja njihovih podatkov.",
    savedTransfer:
      "Prejšnja podatkovna zbirka za to izdajo že obstaja. Njene datoteke za povrnitev so ohranjene.",
    uncertain:
      "Nekaterih zapisov ni bilo mogoče preveriti. Uporabite prvotno namestitev Hermesa, zgodovino Botov in delovno mapo.",
    unverified: {
      home: "{{subject}} ni več tisto, s čimer je bila ta namestitev nastavljena. Vrnite prvotno mapo Hermesa, povezavo do vtičnika in delovno mapo ter znova zaženite posodobitev.",
      renamed:
        "Bot {{subject}} je prej imel drugo ime, zato njegovih starejših zapisov ni mogoče ločiti od zapisov drugega Bota.",
      older:
        "{{subject}} je starejše od Bota s tem imenom, zato morda pripada prejšnjemu Botu. Tudi kopirana ali obnovljena mapa Hermesa je videti novejša od svojih zapisov.",
      history:
        "Dejanja, zapisana za Bota {{subject}}, so v zgodovini drugega Bota, zato morda pripadajo njemu.",
      folder:
        "{{subject}} je povezava. Na njeno mesto postavite pravo mapo in znova zaženite posodobitev.",
      database: "Te podatkovne zbirke ni zapisala nobena izdana različica ({{subject}}).",
      record: "Tega zapisa ni bilo mogoče prebrati: {{subject}}.",
      changed: "Med posodobitvijo se je spremenilo: {{subject}}. Znova zaženite posodobitev.",
    },
    deletedBots:
      "Zapisi in datoteke izbrisanih Botov so ohranjeni pod njihovo identiteto: {{names}}.",
    severalPeople:
      "Vsaka oseba ima zdaj svoje klepete. Dosedanji klepeti ostanejo prvemu lastniku, vsi drugi računi pa lahko pišejo vsem Botom in jim dajejo delo. To spremenite pod Nastavitve > Ljudje.",
    unclaimed_one:
      "Ni znano, kdo je nastavil {{count}} rutino ali kartico, zato za zdaj samo bere. Odprite jo in shranite, da bo delala v vašem imenu.",
    unclaimed_two:
      "Ni znano, kdo je nastavil {{count}} rutini ali kartici, zato za zdaj samo bereta. Odprite vsako in jo shranite, da bosta delali v vašem imenu.",
    unclaimed_few:
      "Ni znano, kdo je nastavil {{count}} rutine in kartice, zato za zdaj samo berejo. Odprite vsako in jo shranite, da bodo delale v vašem imenu.",
    unclaimed_other:
      "Ni znano, kdo je nastavil {{count}} rutin in kartic, zato za zdaj samo berejo. Odprite vsako in jo shranite, da bodo delale v vašem imenu.",
    trialFailed: "Spremembe podatkovne zbirke na kopiji niso uspele",
    stoppedBy: "Kaj je ustavilo posodobitev",
    unchanged: "Nič ni spremenjeno: Novogent {{version}} znova deluje s podatki, kakršni so bili.",
    stillDown:
      "Nič ni spremenjeno, vendar se Novogent {{version}} po vnovičnem zagonu ni odzval. Vzrok pokaže novogent logs.",
    stillDown_app:
      "Nič ni spremenjeno, vendar se Novogent {{version}} po vnovičnem zagonu ni odzval. Za vzrok v meniju izberite Novogent na tem računalniku > Izpis strežnika.",
    waiting: "Čakanje na odziv: Novogent {{version}}",
    noAnswer: "Novogent {{version}} se ni odzval",
    didNotStart: "Novogent {{version}} se ni zagnal.",
    serverOutput: "Zadnji izpis strežnika:",
    reverting: "Vračanje na {{version}} s podatkovno zbirko, kakršna je bila pred posodobitvijo",
    reverted:
      "Novogent {{version}} znova deluje s podatki, kakršni so bili pred posodobitvijo. Posodobitev ni bila izvedena.",
    revertFailed:
      "Tudi Novogent {{version}} se ni zagnal. Podatkovna zbirka, kakršna je bila pred posodobitvijo, je v {{file}}. Vzrok pokaže novogent logs.",
    revertFailed_app:
      "Tudi Novogent {{version}} se ni zagnal. Podatkovna zbirka, kakršna je bila pred posodobitvijo, je v {{file}}. Za vzrok v meniju izberite Novogent na tem računalniku > Izpis strežnika.",
    cannotRevert:
      "Ni prejšnje različice, na katero bi se lahko vrnili. Vzrok pokaže novogent logs.",
    cannotRevert_app:
      "Ni prejšnje različice, na katero bi se lahko vrnili. Za vzrok v meniju izberite Novogent na tem računalniku > Izpis strežnika.",
  },
  connect: {
    title: "Kako ljudje dostopajo do Novogenta",
    address: "Nov naslov",
    done: "Novogent je dosegljiv na naslovu {{url}}.",
  },
  quick: {
    starting: "Odpiranje začasnega naslova",
    ready: "Začasni naslov (do Ctrl+C)",
    temporary:
      "Kdor ima ta naslov, lahko odpre stran za prijavo. Ob vsakem zagonu je drugačen; za stalnega uporabite novogent connect.",
    closed: "Začasni naslov je zaprt.",
  },
  backup: {
    title: "Ustvarjanje varnostne kopije Novogenta",
    off: "Varnostne kopije še nimajo obnovitvenega ključa. Vklopite jih v aplikaciji pod Nastavitve > Varnostne kopije; ključ se pokaže samo enkrat.",
    steps: {
      hermes: "Kopiranje Hermesa: vsi Boti, njihovi pogovori, spomin, veščine, rutine in prijave",
      database: "Kopiranje Novogentove podatkovne zbirke in skrivnih ključev",
      memory: "Kopiranje podatkovne zbirke spomina",
      archive: "Šifriranje kopije z obnovitvenim ključem, skupaj z delovno mapo",
      folder: "Kopiranje v mapo za varnostne kopije",
      s3: "Nalaganje v shrambo",
    },
    problems: {
      off: "Varnostne kopije še nimajo obnovitvenega ključa.",
      notInstalled: "Novogent tukaj ni nameščen.",
      busy: "Že poteka drugo varnostno kopiranje ali obnovitev.",
      hermes: "Hermes ni mogel ustvariti svoje varnostne kopije.",
      database: "Novogentove podatkovne zbirke ni bilo mogoče prebrati.",
      archive: "Datoteke z varnostno kopijo ni bilo mogoče zapisati. Preverite prostor na disku.",
    },
    done: "Varnostna kopija je ustvarjena: {{file}} ({{size}})",
    missingMachines:
      "V tej varnostni kopiji manjkajo podatki vsaj ene namestitve Hermesa. Preverite povezave pod Nastavitve > Strežnik in znova ustvarite kopijo.",
    missingMemory: "Podatkovne zbirke spomina ni v tej varnostni kopiji, ker Honcho ni deloval.",
    missingHermesFiles:
      "Hermes je v svojem delu izpustil nekaj datotek; vse drugo je v varnostni kopiji.",
    folderFailed: "Kopiranje v mapo za varnostne kopije ni uspelo.",
    s3Failed: "Nalaganje v shrambo ni uspelo.",
  },
  restore: {
    title: "Obnavljanje varnostne kopije",
    noFile: "Te datoteke ni: {{file}}.",
    askKey: "Obnovitveni ključ varnostne kopije",
    notAKey: "Obnovitveni ključ se začne z AGE-SECRET-KEY-PQ-1.",
    fetching: "Prenašanje varnostne kopije iz shrambe",
    opening: "Odpiranje varnostne kopije",
    opened: "Varnostna kopija je odprta, ustvarjena: {{date}}",
    wrongKey: "Ta obnovitveni ključ ne odpre varnostne kopije.",
    notABackup: "Ta datoteka ni varnostna kopija Novogenta ali pa je poškodovana.",
    summaryTitle: "V varnostni kopiji",
    summary: "Ustvarjena: {{date}}. Novogent {{novogent}}, Hermes {{hermes}}.",
    summaryMemory: "Vsebuje podatkovno zbirko spomina.",
    summaryNoMemory: "Ne vsebuje podatkovne zbirke spomina.",
    undoPoint: "Ustvarjanje varnostne kopije te namestitve, da bo obnovitev mogoče razveljaviti",
    undoPointMade: "Varnostna kopija te namestitve: {{file}}",
    stopping: "Ustavljanje Novogenta in njegovih Botov",
    steps: {
      hermes: "Obnavljanje Hermesa: vsi Boti, njihovi pogovori, spomin in prijave",
      database: "Obnavljanje Novogentove podatkovne zbirke in skrivnega ključa",
      workspace: "Obnavljanje delovne mape",
      memory: "Obnavljanje podatkovne zbirke spomina in zagon Honcha",
    },
    hermesNote: "Hermes je izpustil nekaj datotek:",
    hermesRefused:
      "Hermes je varnostno kopijo zavrnil in ni obnovil ničesar. Ta namestitev je nespremenjena.",
    unchanged: "Novogent znova deluje, kot je prej.",
    startYourself: "Znova zaženite Novogent: ta namestitev nima storitve, ki bi ga zagnala.",
    workspaceAside: "Prejšnja delovna mapa je zdaj {{folder}}.",
    memoryFailed:
      "Honcha za spomin ni bilo mogoče obnoviti: {{problem}} Dokler znova ne deluje, Boti nimajo dostopa do spomina.",
    done: "Obnovljeno. Če želite to razveljaviti, z istim obnovitvenim ključem obnovite {{file}}.",
    failed: "Obnovitev se je ustavila pred koncem.",
    undo: "Del varnostne kopije je že obnovljen. Za vrnitev v prejšnje stanje z istim obnovitvenim ključem obnovite {{file}}.",
  },
  rollback: {
    incompatible:
      "Ta različica ne zna brati ID-jev Botov delovnega prostora. Prejšnjo različico obnovite skupaj z njeno podatkovno zbirko in delovnimi mapami.",
    none: "Ni prejšnje različice, na katero bi se lahko vrnili.",
    done: "Znova v uporabi: {{folder}}.",
  },
  repair: {
    title: "Popravljanje Novogentove povezave s Hermesom",
    noVersion:
      "V tej namestitvi ni različice, ki bi jo bilo mogoče popraviti; znova jo namestite z novogent onboard.",
    noVersion_app:
      "V tej namestitvi ni različice, ki bi jo bilo mogoče popraviti. V meniju izberite Novogent na tem računalniku > Znova zaženi namestitev.",
    moved: "Novogent zdaj zaganja Hermes iz {{to}} (prej {{from}})",
    gateway: "Posodabljanje storitve Hermesovega prehoda",
    gatewayStarted: "Storitev Hermesovega prehoda je posodobljena in deluje",
    gatewayFailed: "Storitev Hermesovega prehoda se ni zagnala",
    noGatewayService: "V tej mapi Hermesa ni storitve prehoda; prehod zažene strežnik Novogenta",
    done: "Popravljeno: Novogent je povezan s Hermesom.",
    notDone:
      "Novogent se še vedno ne more povezati s Hermesom; vzrok je v zgornjem sporočilu Hermesa.",
    stopped: "Popravilo je ustavljeno.",
  },
  uninstall: {
    purgeQuestion:
      "Želite izbrisati mapo {{home}} s podatkovno zbirko delovnega prostora, njenim skrivnim ključem in Novogentovo mapo Hermesa? Tega ni mogoče razveljaviti.",
    keptData:
      "Odstranjeno. Podatki delovnega prostora ostanejo v mapi {{home}}; novogent onboard jih znova najde.",
    keptData_app:
      "Odstranjeno. Podatki delovnega prostora ostanejo v mapi {{home}}; ko Novogent znova namestite na ta računalnik, jih najde.",
    purged: "Odstranjeno, skupaj z vsemi podatki.",
  },
};
