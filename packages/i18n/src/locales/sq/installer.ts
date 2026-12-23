import type { Translated } from "../../translation";

export const installer: Translated = {
  common: {
    yes: "po",
    no: "jo",
    cancelled: "U ndal. Hapat e kryer mbeten siç janë. Për të vazhduar, ekzekuto komandën përsëri.",
    needsAnswer:
      "Mungon përgjigjja për “{{question}}”. Ekzekuto komandën në një terminal ose jepe përgjigjen si opsion (novogent help).",
  },
  companion: {
    title: "Lidh Hermes me një hapësirë pune ekzistuese",
    origin:
      "Shkruaj adresën HTTPS të hapësirës së punës. Në vetë serverin mund të përdorësh http://127.0.0.1 me portën e serverit.",
    name: "Vëri një emër instalimit të Hermes në këtë kompjuter. Për ta rilidhur, përdor të njëjtin emër.",
    invalidName:
      "Përdor nga 1 deri në 32 shkronja të vogla nga a në z, shifra ose viza. Fillo me shkronjë ose shifër.",
    invalidOrigin: "Shkruaj vetëm adresën e hapësirës së punës. Lidhja në distancë kërkon HTTPS.",
    secret:
      "Shkruaj kodin njëpërdorimësh të çiftimit nga Cilësimet > Serveri në hapësirën tënde të punës.",
    code: "Shkruaj të plotë kodin e çiftimit.",
    restore:
      "Të restaurohet në këtë kompjuter një instalim i humbur i Hermes nga kopja rezervë e hapësirës së punës?",
    renewCode:
      "Te Cilësimet > Serveri, rinovo kodin e instalimit të humbur dhe shkruaje këtu. Kodi tregon se cila është hapësira e punës.",
    backupFile: "Shkruaj shtegun e plotë të kopjes rezervë .age të pronarit në këtë kompjuter.",
    invalidFile: "Shkruaj shtegun e plotë të një skedari .age që ekziston.",
    installation: "Kopjo ID-në e instalimit të humbur te Cilësimet > Serveri dhe shkruaje këtu.",
    invalidInstallation: "Shkruaj ID-në e plotë të instalimit, bashkë me vizat.",
    restoring: "Po restaurohet instalimi i zgjedhur i Hermes",
    restoreFailed:
      "Instalimi nuk u restaurua. Kontrollo kopjen rezervë, hapësirën e punës dhe ID-në e instalimit. Për të restauruar një instalim tjetër, përdor një emër të ri.",
    incomplete:
      "Kjo dosje ka tashmë të dhëna. Për të restauruar kopjen rezervë, fillo përsëri me një emër të papërdorur.",
    retry:
      "Ky instalim pret të çiftohet. Hap instaluesin, përdor të njëjtin emër dhe të njëjtën adresë të hapësirës së punës, dhe rinovo kodin e këtij instalimi te Cilësimet > Serveri.",
    foreign: "Ky emër i përket një hapësire tjetër pune. Zgjidh një emër të ri.",
    busy: "Ky instalim i Hermes po çiftohet ose po mirëmbahet. Prit sa të mbarojë.",
    protected: "Kjo dosje ka instalime të veçanta të Hermes. Hiqe Novogent pa i fshirë të dhënat.",
    options:
      "Kjo lidhje mirëmbahet pa e përditësuar Hermes dhe pa ia fshirë të dhënat. Hiq --hermes dhe --purge.",
    missing:
      "Nuk u gjet asnjë instalim i çiftuar me këtë emër. Kontrollo emrin ose çiftoje Hermes përsëri.",
    incompatible:
      "Ky instalim kërkon Hermes {{min}} ose më të ri dhe klientin e tij të gateway-it. Kontrollo versionin e instaluar në këtë kompjuter.",
    working:
      "Nuk u konfirmua që Botët janë të lirë. Kontrollo Hermes dhe prit sa të mbarojnë punët në vazhdim.",
    older:
      "Kjo paketë është më e vjetër se versioni i instaluar. Përdor rollback me të njëjtin emër instalimi.",
    affected: "Botët që preken nga ky ndryshim te {{name}}: {{bots}}.",
    maintained: "{{name}} u rilidh me hapësirën e punës me Novogent {{version}}.",
    removed:
      "Shërbimi i lidhjes dhe versionet e instaluara u hoqën. Dosja e Hermes, çiftimi dhe hapësira e punës mbetën të paprekura.",
    maintenanceFailed:
      "Mirëmbajtja dështoi. Kontrollo skedarët e këtij instalimi dhe lidhjen me hapësirën e punës, pastaj provo përsëri.",
    recovered:
      "U rikthye versioni i mëparshëm. Për ta provuar përsëri ndryshimin, ekzekuto komandën edhe një herë.",
    recoveryFailed:
      "Rikuperimi nuk përfundoi. Kontrollo Hermes dhe lidhjen me hapësirën e punës, pastaj ekzekuto repair me të njëjtin emër.",
    unavailable: "Ky kompjuter nuk mund të mbajë një shërbim në sfond.",
    pairing: "Po kontrollohen hapësira e punës dhe instalimi i Hermes",
    failed:
      "Lidhja nuk u verifikua. Kontrollo adresën dhe merr një kod të ri nga pronari i hapësirës së punës.",
    done: "Hermes u çiftua. Statusin e kontrolleve të qasjes e gjen te Cilësimet > Serveri.",
  },
  help: {
    companion: "Lidh një instalim të veçantë të Hermes me një hapësirë pune ekzistuese",
    usage: "Përdorimi: novogent <command> [opsione]",
    onboard: "Instalon Novogent në këtë kompjuter ose e nis instalimin përsëri",
    doctor: "Kontrollon këtë kompjuter, Hermes dhe instalimin pa ndryshuar asgjë",
    repair: "E gjen përsëri Hermes dhe ndreq çfarë e pengon Novogent të lidhet me të",
    status: "Tregon instalimin dhe nëse përgjigjet",
    control: "Nis, ndal ose rinis serverin (dhe tunelin e tij)",
    logs: "Shfaq regjistrat e serverit; -f i ndjek vazhdimisht, --tunnel shfaq ata të tunelit",
    update:
      "Instalon këtë version dhe riniset; kur duhet për këtë version, ose me --hermes, përditëson më parë Hermes",
    updateCheck:
      "E provon përditësimin në një kopje të të dhënave dhe tregon çfarë do të bënte; versioni që po punon nuk preket",
    rollback: "Kthehet te versioni që ishte instaluar para këtij",
    connect: "Ndryshon mënyrën si hyjnë njerëzit në Novogent",
    quick: "Hap një adresë publike të përkohshme pa llogari në Cloudflare, deri në Ctrl+C",
    serve: "E mban serverin të ndezur në këtë terminal (këtë ekzekuton shërbimi)",
    uninstall: "Heq shërbimet dhe versionet e instaluara; --purge fshin edhe të dhënat",
    backup: "Bën tani kopje rezervë të gjithë instalimit, njësoj si kopja e planifikuar",
    restore:
      "Vë një kopje rezervë në vend të të dhënave të këtij instalimi; kërkon çelësin e rikuperimit",
    options: "Opsionet:",
    home: "Dosja e instalimit (e parazgjedhur: ~/.novogent)",
    lang: "Gjuha e këtyre mesazheve",
    yes: "Nuk pyet asgjë dhe merr përgjigjen e parazgjedhur të çdo pyetjeje",
    access: "Si hyjnë njerëzit në Novogent, pa pyetur",
    memory: "Përgatit ose jo Honcho për kujtesën në Docker, pa pyetur",
  },
  system: {
    title: "Ky kompjuter",
    checking: "Po kontrollohet ky kompjuter",
    checked: "Kompjuteri u kontrollua",
    lowMemory:
      "Ky kompjuter ka më pak se 2 GB memorie RAM. Botët mund të punojnë ngadalë ose të ndalen.",
    lowDisk: "Në disk ka më pak se 5 GB të lira.",
    inContainer:
      "Ky duket si kontejner. Në një kontejner, rruga më e thjeshtë është imazhi i Novogent (deploy/docker).",
  },
  node: {
    looking: "Po kërkohet Node për serverin e Novogent",
    hermes: "Node {{version}} nga Hermes",
    system: "Node {{version}} në këtë kompjuter ({{path}})",
    installing: "Hermes po instalon Node-in e vet",
    installFailed: "Hermes nuk e instaloi dot Node-in e vet (kodi i daljes {{code}}).",
    missing:
      "As Hermes, as ky kompjuter nuk kanë Node {{min}} ose më të ri, dhe Hermes nuk e instaloi dot.",
  },
  report: {
    os: "{{name}} ({{arch}})",
    memory: "Memoria RAM: {{free}} GB të lira nga {{total}} GB",
    disk: "Disku: {{free}} GB të lira",
    service: "Shërbimet në sfond: {{manager}}",
    serviceNone:
      "Nuk ka menaxher shërbimesh në sfond; Novogent punon vetëm sa kohë e mban hapur një terminal",
    linger:
      "Shërbimet e llogarisë {{user}} ndalen kur ajo del nga sistemi. Që Novogent të vazhdojë punën, ekzekuto një herë: sudo loginctl enable-linger {{user}}",
    container: "Po punon brenda një kontejneri",
    root: "Po punon si root. Për Botët është më e sigurt një llogari e zakonshme.",
    tools: "U gjetën: {{tools}}",
    hermesNone: "Në këtë kompjuter nuk ka Hermes",
    hermesBroken: "nuk punon: {{error}}",
    hermesMethod: "i instaluar me {{method}} në {{dir}}",
    hermesOld: "më i vjetër se {{min}}, versioni më i vjetër i Hermes me të cilin punon Novogent",
    hermesNoClient: "këtij Hermes i mungon klienti i gateway-it për Node; përditësoje",
    hermesDesktop: "Është i instaluar aplikacioni i Hermes për kompjuter: {{path}}",
    hermesContainer: "Po punon një kontejner i Hermes: {{name}}",
    homeMissing: "{{path}} nuk ekziston ende",
    home: "{{path}}",
    homeProfiles_one: "{{count}} agjent: {{names}}",
    homeProfiles_other: "{{count}} agjentë: {{names}}",
    homeModel: "Modeli: {{model}} ({{provider}})",
    homeNoModel: "Ende pa model të zgjedhur",
    homeGatewayUp: "Gateway-i po punon (v{{version}})",
    homeGatewayDown: "Gateway-i nuk po punon",
    homePluginOn: "Plugini i Novogent është aktiv ({{target}})",
    homePluginOff: "Plugini i Novogent është i lidhur, por joaktiv ({{target}})",
    homeBotMode: "Botët e Novogent janë tashmë këtu",
  },
  hermes: {
    title: "Hermes",
    looking: "Po kërkohet Hermes",
    shared:
      "U ndal, sepse ndryshimi i Hermes mund të ndërpresë punën te {{names}}. Para se ta përditësosh ose ta riparosh, kontrollo cilat instalime e përdorin bashkë.",
    unknown: "një instalim lokal i paidentifikuar",
    found_one: "U gjet {{count}} instalim i Hermes",
    found_other: "U gjetën {{count}} instalime të Hermes",
    oldQuestion: "Hermes {{version}} është më i vjetër se {{min}}. Çfarë të bëhet?",
    update: "Përditëso këtë Hermes",
    install: "Instalo një Hermes të ri me instaluesin zyrtar",
    stop: "Ndal këtu",
    stopHint: "Instaloje vetë Hermes, pastaj nise këtë përsëri",
    missingQuestion:
      "Ky kompjuter nuk ka një Hermes që Novogent mund ta përdorë. Të instalohet tani?",
    namedBroken:
      "Hermes i zgjedhur për Novogent nuk punon ({{bin}}: {{problem}}). Asgjë nuk ndryshoi. Riparoje atë Hermes ose zgjidh një tjetër, pastaj nise këtë përsëri.",
    namedNoClient:
      "Hermes i zgjedhur për Novogent ({{bin}}) nuk ka klient të gateway-it për Novogent. Asgjë nuk ndryshoi. Përditësoje atë Hermes ose zgjidh një tjetër, pastaj nise këtë përsëri.",
    stopped: "U ndal. Instalo Hermes ({{url}}), pastaj ekzekuto përsëri novogent onboard.",
    stopped_app:
      "U ndal. Instalo Hermes ({{url}}), pastaj instaloje përsëri Novogent në këtë kompjuter.",
    updating: "Hermes po përditësohet me përditësuesin e vet",
    updateFailed: "Përditësimi i Hermes mbaroi me kodin {{code}}.",
    installing: "Po ekzekutohet instaluesi i Hermes ({{url}})",
    installFailed: "Instaluesi i Hermes mbaroi me kodin {{code}}.",
    installed: "Hermes u instalua",
    notSettled:
      "Edhe pas instalimit dhe përditësimit nuk ka një Hermes që Novogent mund ta përdorë. Shiko novogent doctor.",
    notSettled_app:
      "Edhe pas instalimit dhe përditësimit nuk ka një Hermes që Novogent mund ta përdorë. Hap “Kontrollo këtë kompjuter” në menynë “Novogent në këtë kompjuter”.",
    preparing: "Po përgatitet Hermes i hapësirës së punës",
    prepared: "Hermes është gati",
  },
  home: {
    title: "Dosjet e Hermes",
    question: "Ku do të qëndrojnë Botët e hapësirës së punës?",
    separate: "Në një dosje të tyren të Hermes (rekomandohet)",
    separateHint: "{{path}}; Hermes yt mbetet siç është",
    existing: "Te Hermes yt",
    existingHint_one: "{{path}}; agjenti që është aty bëhet Bot",
    existingHint_other: "{{path}}; {{count}} agjentët që janë aty bëhen Botë",
    existingNew: "{{path}}, krijohet tani",
    sharedGateway: "Gateway-i i Hermes tënd po punon; e përdor edhe Novogent.",
  },
  workspace: {
    question: "Dosja për skedarët dhe projektet e Botëve",
    absolute: "Shkruaj një shteg të plotë: me / në fillim, ose në Windows me shkronjën e diskut.",
    inRepository:
      "{{repository}} është një depo git. Botët që punojnë aty brenda do ta merrnin si projektin e tyre.",
  },
  port: {
    invalid: "{{port}} nuk është numër porte (nga 1 në 65535).",
    moved: "Porta {{from}} është e zënë; Novogent përdor portën {{to}}.",
    busy: "Portën {{port}} po e përdor një program tjetër.",
  },
  access: {
    question: "Si do të hyjnë njerëzit në Novogent?",
    addressUsed: "Këtë adresë e përdor një hapësirë tjetër pune. Zgjidh një emër tjetër hosti.",
    invalidHostname: "Shkruaj një emër hosti, si novogent.example.com, pa https://.",
    local: {
      label: "Vetëm ky kompjuter",
      hint: "http://localhost; qasjen nga vende të tjera e shton kur të duash te Cilësimet > Qasja në distancë ose me novogent connect",
      hint_app:
        "http://localhost; qasjen nga vende të tjera e shton kur të duash në menynë “Novogent në këtë kompjuter”",
    },
    lan: {
      label: "Rrjeti lokal",
      hint: "Telefonat në të njëjtin rrjet hapin {{address}}",
      none: "Ky kompjuter nuk ka adresë në rrjetin lokal.",
      passkeys:
        "Shfletuesit i lejojnë çelësat e kalimit dhe njoftimet vetëm me HTTPS ose në localhost. Në një adresë të rrjetit lokal hyr me fjalëkalim.",
    },
    cloudflare: {
      label: "Cloudflare Tunnel (rekomandohet për qasje nga vende të tjera)",
      hint: "Një adresë https e përhershme në domenin tënd, pa asnjë portë të hapur; duhet një llogari në Cloudflare ku është shtuar domeni",
      hostname: "Adresa në domenin tënd",
      downloading: "Po shkarkohet cloudflared",
      downloaded: "cloudflared u shkarkua",
      needsLogin:
        "Për të hyrë në Cloudflare duhet një shfletues. Ekzekuto novogent connect në një terminal ose zgjidh mënyrën me token (cloudflare-token).",
      loginNote:
        "Në shfletues hapet një faqe e Cloudflare: hyr, zgjidh domenin dhe mirato. Nëse shfletuesi nuk hapet, hap linkun që shfaq cloudflared.",
      loginFailed: "Hyrja në Cloudflare nuk përfundoi.",
      downloadFailed: "cloudflared nuk u shkarkua.",
      creating: "Po konfigurohet tuneli",
      tunnelFailed: "Tuneli nuk u konfigurua.",
      routing: "Adresa po drejtohet te tuneli",
      recordExists: "{{host}} të çon tashmë diku tjetër. Të drejtohet te ky tunel?",
      routeFailed: "Regjistrimi DNS nuk u krijua.",
    },
    cloudflareToken: {
      label: "Cloudflare Tunnel me token",
      hint: "Krijoje tunelin në panelin e Cloudflare dhe ngjit tokenin e tij; këtu nuk duhet shfletues",
      steps:
        "1. Në panelin e Cloudflare: Zero Trust > Networks > Tunnels > Create a tunnel (Cloudflared).\n2. Shto një public hostname dhe si shërbim vendos {{service}}\n3. Kopjo tokenin nga komanda e instalimit që shfaqet aty (teksti i gjatë pas --token).",
      token: "Tokeni i tunelit",
      invalid: "Kjo nuk duket si token tuneli.",
    },
    tailscale: {
      label: "Tailscale (rrjet privat)",
      ready: "Pajisjet e tua në tailnet hapin https://{{name}}",
      stopped: "Tailscale është i instaluar, por jo i lidhur. Ekzekuto më parë tailscale up.",
      missing: "Tailscale nuk është i instaluar (tailscale.com/download).",
      serving: "Po aktivizohet adresa në tailnet",
      serveFailed:
        "tailscale serve dështoi. Ndoshta HTTPS duhet aktivizuar për tailnetin në panelin e administrimit të Tailscale. Për të punuar pa sudo, Tailscale kërkon një herë: sudo tailscale set --operator=$USER",
    },
    proxy: {
      address:
        "Adresa IP e kompjuterit me proxy (Novogent vetëm atij i beson për të ditur kush po hyn)",
      invalidAddress: "Shkruaj një adresë IP, si 192.168.1.10.",
      label: "Domeni im me reverse proxy",
      hint: "Caddy, nginx, Traefik ose një proxy tjetër para këtij kompjuteri",
      url: "Adresa që hapin njerëzit",
      invalid: "Shkruaj një adresë të plotë, si https://novogent.example.com.",
      remote:
        "Proxy-i punon në një kompjuter tjetër? Atëherë Novogent pranon lidhje nga rrjeti, jo vetëm nga ky kompjuter.",
      snippet: "Cilësimet e proxy-t (u ruajtën edhe në {{folder}})",
    },
  },
  app: {
    installing: "Po instalohet Novogent",
    installed: "Novogent {{folder}} u instalua",
  },
  plugin: {
    enabling: "Po aktivizohet plugini i Novogent për Hermes",
    enabled: "Plugini është aktiv",
    keptFolder: "Dosja e pluginit mbeti siç ishte",
    keptFolderNote:
      "Hermes ka tashmë një dosje të vetën plugins/novogent, prandaj nuk u prek. Për të përdorur pluginin e këtij versioni, hiqe atë dosje dhe nise këtë përsëri.",
    reloading: "Plugini i ri po ngarkohet në Hermes",
    reloaded_one: "Hermes e përdor pluginin e ri për {{count}} Bot",
    reloaded_other: "Hermes e përdor pluginin e ri për {{count}} Botë",
    noGateway: "Gateway-i i Hermes nuk po punon; plugini i ri ngarkohet kur të niset",
    notReloaded: "Hermes mbajti pluginin e mëparshëm",
    reloadFailed:
      "Hermes përdor ende pluginin e mëparshëm për {{bots}} derisa të riniset gateway-i (hermes gateway restart).",
    reloadFailed_app:
      "Hermes përdor ende pluginin e mëparshëm për {{bots}} derisa të riniset gateway-i, për shembull kur riniset ky kompjuter.",
  },
  gateway: {
    installing: "Gateway-i i Hermes po konfigurohet si shërbim",
    installed: "Shërbimi i gateway-it të Hermes është gati",
    failed:
      "Shërbimi i gateway-it të Hermes nuk u konfigurua; serveri i Novogent e nis vetë gateway-in kur i duhet",
    stopping: "Po ndalet gateway-i i Hermes për Botët e Novogent",
    stopped: "Gateway-i i Hermes u ndal",
    notStopped: "Gateway-i i Hermes nuk u ndal; Botët e tij vazhdojnë punën derisa të mbyllet",
    checking: "Po kontrollohet nëse Novogent lidhet me Hermes",
    reachable: "Novogent lidhet me Hermes",
    unreachable: "Novogent nuk lidhet dot me Hermes",
    reasonTitle: "Mesazhi nga Hermes",
    repairLater:
      "Botët nuk përgjigjen dot derisa Novogent të lidhet me Hermes. Pasi të zgjidhet shkaku më sipër, novogent repair e kontrollon dhe e ndreq lidhjen.",
    repairLater_app:
      "Botët nuk përgjigjen dot derisa Novogent të lidhet me Hermes. Pasi të zgjidhet shkaku më sipër, zgjidh “Riparo lidhjen me Hermes” në menynë “Novogent në këtë kompjuter” për ta kontrolluar dhe ndrequr.",
  },
  service: {
    installing: "Po konfigurohet shërbimi në sfond",
    installed: "Shërbimi është gati ({{manager}})",
    starting: "Po niset Novogent",
    started: "Novogent u nis",
    unavailable: "Ky kompjuter nuk ka menaxher shërbimesh në sfond; nise vetë Novogent.",
    linger:
      "Shërbimet e llogarisë {{user}} ndalen kur ajo del nga sistemi. Që Novogent të vazhdojë punën, ekzekuto një herë: sudo loginctl enable-linger {{user}}",
    lingerOn: "Novogent vazhdon punën edhe pasi të dalësh nga sistemi",
    runYourself: "Nise Novogent me",
  },
  health: {
    waiting: "Po pritet përgjigjja e serverit",
    up: "Serveri përgjigjet (v{{version}})",
    timeout: "Serveri nuk u përgjigj brenda 90 sekondave",
    failed: "Novogent nuk u nis.",
    logsTitle: "Shiko shkakun me",
  },
  done: {
    title: "Novogent është gati",
    open: "Hap {{url}}",
    addresses: "Përgjigjet edhe në:",
    ownerLink:
      "Krijo llogarinë e pronarit të hapësirës së punës te ky link; kodi i konfigurimit është brenda tij:",
    ownerCode: "Kodi i konfigurimit, nëse e shkruan vetë adresën: {{code}}",
    model:
      "Pastaj aplikacioni kërkon një llogari modeli, dhe Boti i parë të pret në bisedën e tij.",
    connectLater: "Për ta hapur nga telefoni ose nga një vend tjetër: novogent connect",
    outro: "U krye.",
  },
  onboard: {
    title: "Novogent {{version}}",
    again:
      "Novogent {{version}} është tashmë i instaluar në {{home}}. Këtë herë të dhënat e hapësirës së punës ruhen dhe ndryshon vetëm çfarë zgjedh ti.",
    applying: "Po instalohet",
    stopped: "Instalimi u ndal.",
  },
  doctor: {
    title: "Kontrolli i Novogent",
    noInstall: "Novogent nuk është instaluar ende në {{home}} (novogent onboard).",
    noInstall_app: "Novogent nuk është instaluar ende në {{home}}.",
    done: "Kontrolli mbaroi; asgjë nuk ndryshoi.",
  },
  status: {
    title: "Instalimi",
    version: "Versioni {{version}} ({{root}})",
    address: "Adresa: {{url}}",
    access: "Mënyra e qasjes: {{kind}}",
    workspace: "Dosja e punës: {{path}}",
    hermes: "Hermes: {{bin}}, dosja {{home}}",
    server: "Shërbimi i serverit: {{state}}",
    tunnel: "Shërbimi i tunelit: {{state}}",
    noService: "Pa shërbim në sfond; niset me dorë",
    up: "Përgjigjet (v{{version}})",
    down: "Nuk përgjigjet",
    ownerLink: "Krijimi i llogarisë së pronarit (deri te llogaria e parë): {{link}}",
    memory: "Kujtesa (Honcho): {{url}}, {{state}}",
    memoryUp: "po punon",
    memoryDown: "e ndalur",
    memoryUnknown: "Docker nuk përgjigjet",
    kinds: {
      local: "vetëm ky kompjuter",
      lan: "rrjeti lokal",
      cloudflare: "Cloudflare Tunnel",
      "cloudflare-token": "Cloudflare Tunnel me token",
      tailscale: "Tailscale",
      proxy: "domen vetjak me reverse proxy",
    },
  },
  manage: {
    notInstalled: "Novogent nuk është i instaluar në {{home}} (novogent onboard).",
    notInstalled_app: "Novogent nuk është i instaluar në {{home}}.",
    noService: "Ky instalim nuk ka shërbim në sfond; nise me novogent serve.",
    noService_app:
      "Ky instalim punon pa shërbim në sfond, prandaj aplikacioni nuk e nis dhe nuk e ndal dot.",
    started: "U nis",
    stopped: "U ndal",
    restarted: "U rinis",
    restartYourself: "Për të përdorur versionin e ri, rinis novogent serve që po punon.",
    restartYourself_app: "Për të përdorur versionin e ri, rinise Novogent aty ku punon.",
  },
  memory: {
    ask: "Të konfigurohet kujtesa në këtë kompjuter? Novogent shkarkon tani Honcho, shërbimin e kujtesës, në Docker dhe e nis kur të zgjedhësh modelet e kujtesës në aplikacion.",
    preparing: "Po shkarkohet Honcho për kujtesën (herën e parë do disa minuta)",
    prepared: "Honcho për kujtesën u shkarkua",
    turnOn:
      "Për të aktivizuar kujtesën, zgjidh modelet e saj në aplikacion te Cilësimet > Kujtesa, pastaj shtyp “Konfiguro kujtesën”.",
    elsewhere:
      "Kujtesa punon me Honcho. Novogent e konfiguron vetë në Linux dhe macOS; këtu, lidh një Honcho tëndin në aplikacion te Cilësimet > Kujtesa.",
    docker: {
      missing:
        "Kujtesa punon me Honcho në Docker, që mungon në këtë kompjuter. Instalo Docker me Compose, pastaj konfiguro kujtesën në aplikacion te Cilësimet > Kujtesa.",
      stopped:
        "Kujtesa punon me Honcho në Docker, që tani është i ndalur. Nis Docker, pastaj konfiguro kujtesën në aplikacion te Cilësimet > Kujtesa.",
      denied:
        "Kujtesa punon me Honcho në Docker, që nuk e lejon këtë llogari të sistemit. Shtoje llogarinë në grupin docker, pastaj konfiguro kujtesën në aplikacion te Cilësimet > Kujtesa.",
    },
    problems: {
      unsupported: "Novogent e konfiguron vetë Honcho për kujtesën vetëm në Linux dhe macOS.",
      noDocker: "Mungon Docker me Compose.",
      dockerStopped: "Docker nuk po punon.",
      dockerDenied: "Docker nuk e lejon këtë llogari të sistemit.",
      portsBusy: "Portat që i duhen Honcho për kujtesën i ka zënë një program tjetër.",
      download:
        "Honcho për kujtesën nuk u shkarkua; provoje përsëri në aplikacion te Cilësimet > Kujtesa.",
      start: "Honcho për kujtesën nuk u nis.",
      timeout: "Honcho për kujtesën nuk u përgjigj në kohë.",
      database: "Baza e të dhënave e kujtesës nuk u lexua ose nuk u shkrua dot.",
    },
    failed:
      "Honcho për kujtesën nuk u përgatit; provoje përsëri në aplikacion te Cilësimet > Kujtesa.",
    updating: "Po përditësohet Honcho për kujtesën",
    updated: "Honcho për kujtesën është i përditësuar",
    updateFailed: "Honcho për kujtesën nuk u përditësua",
    updateFailedNote:
      "Honcho për kujtesën vazhdon punën me versionin e mëparshëm. Kontrollo nëse Docker po punon, pastaj përditësoje përsëri.",
  },
  update: {
    title: "Po përditësohet Novogent",
    done: "U përditësua.",
    same: "Novogent {{version}} po punon tashmë pikërisht me këtë version.",
    older:
      "Kjo paketë ka versionin {{version}}, më të vjetër se {{installed}} që është i instaluar. Për t’u kthyer te një version i mëparshëm, përdor novogent rollback.",
    older_app:
      "Ky aplikacion ka versionin {{version}}, më të vjetër se {{installed}} që është i instaluar. Për t’u kthyer te një version i mëparshëm, zgjidh “Kthehu te versioni i mëparshëm” në menynë “Novogent në këtë kompjuter”.",
    busy: "Po bëhet një kopje rezervë ose një restaurim. Përditëso kur të mbarojë.",
    checkTitle: "Po provohet përditësimi në Novogent {{version}}",
    checkInstalled: "Paketat e versionit të ri instalohen",
    checkBefore: "Para se të përditësosh",
    checkOneWay:
      "Ky përditësim u jep Botëve identitete të reja, dhe pasi të ketë mbaruar, novogent rollback nuk e zhbën dot. Bëj më parë një kopje të diskut të këtij kompjuteri.",
    checkHermes:
      "Përditësimi e çon edhe Hermes në versionin më të ri, dhe kjo nuk kthehet mbrapsht.",
    checkUntried:
      "Kontrolli nuk e provon dot nisjen e versionit të ri. Nëse ai nuk niset, përditësimi rikthen versionin e tanishëm.",
    checkDone:
      "Përditësimi kaloi pa probleme në një kopje të të dhënave të tua. Asgjë nuk ndryshoi: Novogent {{version}} vazhdoi punën. Për ta instaluar, ekzekuto novogent update.",
    checkFailed:
      "Përditësimi do të ndalej këtu. Asgjë nuk ndryshoi: Novogent {{version}} vazhdoi punën.",
    diskFilled:
      "Disku u mbush ndërsa po ruhej baza e të dhënave e kujtesës. Liro pak hapësirë, pastaj përditëso përsëri.",
    noRoom: "Përditësimit i duhen {{needed}} të lira në këtë disk, por ka vetëm {{free}}.",
    hermesNeeded:
      "Ky version kërkon Hermes {{min}} ose më të ri, kurse i instaluar është {{version}}. Hermes përditësohet pasi versioni i ri të jetë provuar në një kopje të të dhënave të tua.",
    hermesOld:
      "Hermes është ende në versionin {{version}}, kurse ky version i Novogent kërkon {{min}} ose më të ri. Novogent nuk u ndryshua. Përditëso Hermes, pastaj përditëso përsëri Novogent.",
    hermesUntested:
      "Ky version i Novogent nuk është provuar ende me Hermes {{version}}; më i riu i provuar është {{tested}}. Te Cilësimet > Serveri sheh nëse preket ndonjë pjesë e Novogent.",
    stopping: "Po ndalet serveri",
    stopped: "Serveri u ndal",
    saving: "Baza e të dhënave po ruhet siç është",
    saved: "Baza e të dhënave u ruajt në {{file}}",
    savingMemory: "Po ruhet baza e të dhënave e kujtesës",
    memorySaved: "Baza e të dhënave e kujtesës u ruajt në {{file}}",
    memoryNotSaved:
      "Baza e të dhënave e kujtesës nuk u ruajt, prandaj këtë herë kujtesa mbetet në versionin e tanishëm.",
    memoryKept:
      "Kujtesa mbetet në versionin e tanishëm, sepse baza e saj e të dhënave nuk u ruajt dot më parë.",
    trying: "Ndryshimet e versionit të ri në bazën e të dhënave po provohen në një kopje",
    tried_one: "{{count}} ndryshim në bazën e të dhënave zbatohet pa probleme",
    tried_other: "{{count}} ndryshime në bazën e të dhënave zbatohen pa probleme",
    noChanges: "Ky version nuk ndryshon asgjë në bazën e të dhënave",
    transferring: "Po verifikohen identitetet e Botëve dhe të dhënat e hapësirës së punës",
    transferred: "Të dhënat e hapësirës së punës dhe lidhjet e Botëve u verifikuan",
    incompatible:
      "Ky version nuk i hap dot të gjitha hapësirat e punës. Zgjidh një version që i mbështet.",
    protected: "Ky instalim ka edhe hapësira të tjera pune. Çinstaloje pa ua fshirë të dhënat.",
    savedTransfer:
      "Ekziston tashmë një bazë e mëparshme të dhënash për këtë version. Skedarët e saj të rikuperimit u ruajtën.",
    uncertain:
      "Disa të dhëna nuk u verifikuan. Përdor instalimin fillestar të Hermes, historikun e Botëve dhe hapësirën e punës.",
    unverified: {
      home: "{{subject}} nuk është siç ishte kur u konfigurua ky instalim. Kthe në vend dosjen fillestare të Hermes, lidhjen e pluginit dhe dosjen e punës, pastaj përditëso përsëri.",
      renamed:
        "Boti {{subject}} kishte më parë një emër tjetër, prandaj të dhënat e tij të vjetra nuk dallohen dot nga ato të një Boti tjetër.",
      older:
        "{{subject}} është më i hershëm se Boti me atë emër, prandaj mund t’i përkasë një Boti të mëparshëm. Edhe një dosje e Hermes e kopjuar ose e restauruar duket më e re se të dhënat e saj.",
      history:
        "Veprimet e regjistruara për Botin {{subject}} janë në historikun e një Boti tjetër, prandaj mund t’i përkasin atij.",
      folder:
        "{{subject}} është lidhje simbolike. Vendos aty vetë dosjen, pastaj përditëso përsëri.",
      database: "Këtë bazë të dhënash nuk e ka shkruar një version i publikuar ({{subject}}).",
      record: "Kjo e dhënë nuk u lexua: {{subject}}.",
      changed: "{{subject}} ndryshoi gjatë përditësimit. Përditëso përsëri.",
    },
    deletedBots:
      "Të dhënat dhe skedarët e Botëve të fshirë u ruajtën me identitetin e tyre: {{names}}.",
    severalPeople:
      "Tani çdo person ka bisedat e veta. Bisedat e deritanishme i mbeten pronarit të parë, kurse çdo llogari tjetër mund të flasë me të gjithë Botët dhe t’u japë punë. Këtë e ndryshon te Cilësimet > Njerëzit.",
    unclaimed_one:
      "Nuk dihet kush e krijoi {{count}} rutinë ose kartë, prandaj tani për tani vetëm lexon. Hape dhe ruaje që të veprojë për ty.",
    unclaimed_other:
      "Nuk dihet kush i krijoi {{count}} rutina dhe karta, prandaj tani për tani vetëm lexojnë. Hapi dhe ruaji një nga një që të veprojnë për ty.",
    trialFailed: "Ndryshimet e versionit të ri në bazën e të dhënave dështuan në kopje",
    stoppedBy: "Çfarë e ndali përditësimin",
    unchanged: "Asgjë nuk ndryshoi: Novogent {{version}} po punon përsëri, me të dhënat siç ishin.",
    stillDown:
      "Asgjë nuk ndryshoi, por Novogent {{version}} nuk u përgjigj kur u nis përsëri. Shiko shkakun me novogent logs.",
    stillDown_app:
      "Asgjë nuk ndryshoi, por Novogent {{version}} nuk u përgjigj kur u nis përsëri. Shiko shkakun te “Regjistrat e serverit” në menynë “Novogent në këtë kompjuter”.",
    waiting: "Po pritet përgjigjja e Novogent {{version}}",
    noAnswer: "Novogent {{version}} nuk u përgjigj",
    didNotStart: "Novogent {{version}} nuk u nis.",
    serverOutput: "Rreshtat e fundit nga serveri:",
    reverting: "Po kthehet versioni {{version}}, me bazën e të dhënave siç ishte para përditësimit",
    reverted:
      "Novogent {{version}} po punon përsëri, me të dhënat siç ishin para përditësimit. Përditësimi nuk u zbatua.",
    revertFailed:
      "As Novogent {{version}} nuk u nis. Baza e të dhënave siç ishte para përditësimit është te {{file}}. Shiko shkakun me novogent logs.",
    revertFailed_app:
      "As Novogent {{version}} nuk u nis. Baza e të dhënave siç ishte para përditësimit është te {{file}}. Shiko shkakun te “Regjistrat e serverit” në menynë “Novogent në këtë kompjuter”.",
    cannotRevert: "Nuk ka version të mëparshëm ku të kthehesh. Shiko shkakun me novogent logs.",
    cannotRevert_app:
      "Nuk ka version të mëparshëm ku të kthehesh. Shiko shkakun te “Regjistrat e serverit” në menynë “Novogent në këtë kompjuter”.",
  },
  connect: {
    title: "Si hyjnë njerëzit në Novogent",
    address: "Adresa e re",
    done: "Njerëzit hyjnë në Novogent te {{url}}.",
  },
  quick: {
    starting: "Po hapet një adresë e përkohshme",
    ready: "Adresë e përkohshme (deri në Ctrl+C)",
    temporary:
      "Kushdo që e ka këtë adresë arrin te faqja e hyrjes. Adresa ndryshon sa herë e hap; për një të përhershme, përdor novogent connect.",
    closed: "Adresa e përkohshme u mbyll.",
  },
  backup: {
    title: "Po bëhet kopja rezervë e Novogent",
    off: "Kopjet rezervë nuk kanë ende çelës rikuperimi. Aktivizoji në aplikacion te Cilësimet > Kopjet rezervë; çelësi shfaqet vetëm një herë.",
    steps: {
      hermes:
        "Po kopjohet Hermes: çdo Bot me bisedat, kujtesën, aftësitë, rutinat dhe hyrjet e tij",
      database: "Po kopjohen baza e të dhënave dhe sekretet e Novogent",
      memory: "Po kopjohet baza e të dhënave e kujtesës",
      archive: "Kopja po enkriptohet me çelësin e rikuperimit, bashkë me dosjen e punës",
      folder: "Po vendoset në dosjen e kopjeve rezervë",
      s3: "Po ngarkohet në hapësirën e ruajtjes",
    },
    problems: {
      off: "Kopjet rezervë nuk kanë ende çelës rikuperimi.",
      notInstalled: "Novogent nuk është i instaluar këtu.",
      busy: "Po bëhet një kopje rezervë ose një restaurim tjetër.",
      hermes: "Hermes nuk e bëri dot kopjen e vet rezervë.",
      database: "Baza e të dhënave e Novogent nuk u lexua.",
      archive: "Skedari i kopjes rezervë nuk u shkrua. Kontrollo hapësirën e lirë në disk.",
    },
    done: "Kopja rezervë u bë: {{file}} ({{size}})",
    missingMachines:
      "Në këtë kopje rezervë mungojnë të dhëna nga një ose disa instalime të Hermes. Kontrollo lidhjet e tyre te Cilësimet > Serveri dhe bëj një kopje të re.",
    missingMemory:
      "Baza e të dhënave e kujtesës nuk është në këtë kopje rezervë: Honcho nuk po punonte.",
    missingHermesFiles:
      "Hermes la jashtë disa skedarë nga pjesa e vet; të tjerët janë në kopjen rezervë.",
    folderFailed: "Vendosja në dosjen e kopjeve rezervë dështoi.",
    s3Failed: "Ngarkimi në hapësirën e ruajtjes dështoi.",
  },
  restore: {
    title: "Po restaurohet një kopje rezervë",
    noFile: "Te {{file}} nuk ka asnjë skedar.",
    askKey: "Çelësi i rikuperimit i kopjes rezervë",
    notAKey: "Çelësi i rikuperimit fillon me AGE-SECRET-KEY-PQ-1.",
    fetching: "Kopja rezervë po shkarkohet nga hapësira e ruajtjes",
    opening: "Po hapet kopja rezervë",
    opened: "U hap kopja rezervë, data: {{date}}",
    wrongKey: "Ky çelës rikuperimi nuk e hap kopjen rezervë.",
    notABackup: "Ky skedar nuk është kopje rezervë e Novogent ose është i dëmtuar.",
    summaryTitle: "Në kopjen rezervë",
    summary: "Data: {{date}}. U bë nga Novogent {{novogent}}, me Hermes {{hermes}}.",
    summaryMemory: "Baza e të dhënave e kujtesës është brenda.",
    summaryNoMemory: "Baza e të dhënave e kujtesës nuk është brenda.",
    undoPoint:
      "Më parë po bëhet një kopje rezervë e këtij instalimi, që restaurimi të mund të zhbëhet",
    undoPointMade: "Kopja rezervë e këtij instalimi është te {{file}}",
    stopping: "Po ndalen Novogent dhe Botët e tij",
    steps: {
      hermes: "Po restaurohet Hermes: çdo Bot me bisedat, kujtesën dhe hyrjet e tij",
      database: "Po restaurohen baza e të dhënave dhe sekreti i Novogent",
      workspace: "Po restaurohet dosja e punës",
      memory: "Po restaurohet baza e të dhënave e kujtesës dhe po niset Honcho",
    },
    hermesNote: "Hermes la jashtë disa skedarë:",
    hermesRefused:
      "Hermes nuk e pranoi kopjen rezervë dhe nuk restauroi asgjë. Ky instalim nuk ka ndryshuar.",
    unchanged: "Novogent po punon përsëri si më parë.",
    startYourself: "Nise përsëri Novogent: ky instalim nuk ka shërbim që ta nisë.",
    workspaceAside: "Dosja e punës që ishte këtu tani është {{folder}}.",
    memoryFailed:
      "Honcho për kujtesën nuk u restaurua: {{problem}} Botët nuk e përdorin dot kujtesën derisa të punojë përsëri.",
    done: "U restaurua. Për ta zhbërë, restauro {{file}} me të njëjtin çelës rikuperimi.",
    failed: "Restaurimi u ndal para se të mbaronte.",
    undo: "Një pjesë e kopjes rezervë është vendosur. Për t’u kthyer si më parë, restauro {{file}} me të njëjtin çelës rikuperimi.",
  },
  rollback: {
    incompatible:
      "Ky version nuk i lexon dot ID-të e Botëve të hapësirës së punës. Restauro versionin e mëparshëm bashkë me bazën e vet të të dhënave dhe dosjet e punës.",
    none: "Nuk ka version të mëparshëm ku të kthehesh.",
    done: "U kthye versioni {{folder}}.",
  },
  repair: {
    title: "Po riparohet lidhja e Novogent me Hermes",
    noVersion:
      "Ky instalim nuk ka asnjë version për t’u riparuar; për ta instaluar përsëri, ekzekuto novogent onboard.",
    noVersion_app:
      "Ky instalim nuk ka asnjë version për t’u riparuar; për ta instaluar përsëri, zgjidh “Nise instalimin përsëri” në menynë “Novogent në këtë kompjuter”.",
    moved: "Novogent e nis tani Hermes nga {{to}} (më parë nga {{from}})",
    gateway: "Po përditësohet shërbimi i gateway-it të Hermes",
    gatewayStarted: "Shërbimi i gateway-it të Hermes është i përditësuar dhe po punon",
    gatewayFailed: "Shërbimi i gateway-it të Hermes nuk u nis",
    noGatewayService:
      "Kjo dosje e Hermes nuk ka shërbim gateway-i; gateway-in e nis serveri i Novogent",
    done: "U riparua: Novogent lidhet me Hermes.",
    notDone:
      "Novogent ende nuk lidhet dot me Hermes; shkakun e tregon mesazhi nga Hermes më sipër.",
    stopped: "Riparimi u ndal.",
  },
  uninstall: {
    purgeQuestion:
      "Të fshihet {{home}} bashkë me bazën e të dhënave të hapësirës së punës, sekretin e saj dhe dosjen e Hermes që përdor Novogent? Ky veprim nuk zhbëhet dot.",
    keptData:
      "U hoq. Të dhënat e hapësirës së punës mbeten në {{home}}; novogent onboard i gjen përsëri.",
    keptData_app:
      "U hoq. Të dhënat e hapësirës së punës mbeten në {{home}}; gjenden përsëri kur ta instalosh Novogent në këtë kompjuter.",
    purged: "U hoq, bashkë me të gjitha të dhënat.",
  },
};
