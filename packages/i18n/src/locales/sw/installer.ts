import type { Translated } from "../../translation";

export const installer: Translated = {
  common: {
    yes: "ndiyo",
    no: "hapana",
    cancelled:
      "Imesimamishwa. Hatua zilizokamilika zinabaki zilivyo. Endesha amri tena ili uendelee.",
    needsAnswer:
      "Hakuna jibu la “{{question}}”. Endesha amri kwenye terminal, au toa jibu kama chaguo la amri (novogent help).",
  },
  companion: {
    title: "Unganisha Hermes na eneo la kazi lililopo",
    origin:
      "Weka anwani ya HTTPS ya eneo la kazi. Ukiwa kwenye seva yenyewe, unaweza kutumia http://127.0.0.1 pamoja na port ya seva.",
    name: "Upe jina usakinishaji wa Hermes ulio kwenye kompyuta hii. Tumia jina hilohilo ukiunganisha upya.",
    invalidName:
      "Tumia herufi 1 hadi 32: herufi ndogo a hadi z, tarakimu au vistari. Anza na herufi au tarakimu.",
    invalidOrigin: "Weka anwani ya eneo la kazi peke yake. Muunganisho wa mbali unahitaji HTTPS.",
    secret:
      "Weka msimbo wa kuoanisha wa matumizi ya mara moja kutoka Mipangilio > Seva kwenye eneo lako la kazi.",
    code: "Weka msimbo wote wa kuoanisha.",
    restore:
      "Ungependa kurejesha kwenye kompyuta hii usakinishaji wa Hermes uliopotea, kutoka nakala rudufu ya eneo la kazi?",
    renewCode:
      "Kwenye Mipangilio > Seva, pata msimbo mpya wa usakinishaji uliopotea, kisha uuweke hapa. Msimbo huo ndio unaotambulisha eneo la kazi.",
    backupFile: "Weka njia kamili ya faili ya nakala rudufu ya mmiliki (.age) kwenye kompyuta hii.",
    invalidFile: "Weka njia kamili ya faili ya .age iliyopo.",
    installation:
      "Nakili ID ya usakinishaji uliopotea kutoka Mipangilio > Seva, kisha uiweke hapa.",
    invalidInstallation: "Weka ID yote ya usakinishaji, pamoja na vistari vyake.",
    restoring: "Inarejesha usakinishaji wa Hermes uliochagua",
    restoreFailed:
      "Imeshindwa kurejesha usakinishaji huu. Angalia nakala rudufu, eneo la kazi na ID ya usakinishaji. Ili kurejesha usakinishaji mwingine, tumia jina jipya.",
    incomplete:
      "Folda hii tayari ina data. Ili kurejesha nakala rudufu, anza tena kwa jina ambalo halijatumika.",
    retry:
      "Usakinishaji huu unasubiri kuoanishwa. Fungua kisakinishi, tumia jina lilelile na anwani ileile ya eneo la kazi, kisha upate msimbo mpya wa usakinishaji huu kwenye Mipangilio > Seva.",
    foreign: "Jina hili ni la eneo lingine la kazi. Chagua jina jipya.",
    busy: "Usakinishaji huu wa Hermes tayari unaoanishwa au uko kwenye matengenezo. Subiri shughuli hiyo ikamilike.",
    protected:
      "Folda hii ina usakinishaji mwingine wa Hermes. Ondoa Novogent bila kufuta data yake.",
    options:
      "Unaweza kufanya matengenezo ya muunganisho huu bila kusasisha Hermes wala kufuta data yake. Usitumie --hermes wala --purge.",
    missing:
      "Hakuna usakinishaji ulioanishwa wenye jina hilo. Angalia jina, au oanisha Hermes tena.",
    incompatible:
      "Usakinishaji huu unahitaji Hermes {{min}} au toleo jipya zaidi, pamoja na programu yake ya kuunganisha na gateway. Angalia toleo lililosakinishwa kwenye kompyuta hii.",
    working:
      "Imeshindwa kuthibitisha kwamba Bot wako huru. Angalia Hermes na usubiri kazi zinazoendelea ziishe.",
    older:
      "Toleo hili ni la zamani kuliko lililosakinishwa. Tumia rollback kwa jina lilelile la usakinishaji.",
    affected: "Mabadiliko haya yanawagusa Bot hawa kwenye {{name}}: {{bots}}.",
    maintained:
      "{{name}} imeunganishwa tena na eneo la kazi, na sasa inatumia Novogent {{version}}.",
    removed:
      "Huduma ya muunganisho na matoleo yaliyosakinishwa yameondolewa. Folda ya Hermes, uoanishaji na eneo la kazi viko salama.",
    maintenanceFailed:
      "Matengenezo yameshindwa. Angalia faili za usakinishaji huu na muunganisho wa eneo la kazi kabla ya kujaribu tena.",
    recovered: "Toleo la awali limerejeshwa. Endesha amri tena ili kujaribu mabadiliko upya.",
    recoveryFailed:
      "Imeshindwa kukamilisha urejeshaji. Angalia Hermes na muunganisho wa eneo la kazi, kisha uendeshe repair kwa jina lilelile.",
    unavailable: "Kompyuta hii haiwezi kuendesha huduma ya chinichini.",
    pairing: "Inaangalia eneo la kazi na usakinishaji wa Hermes",
    failed:
      "Imeshindwa kuthibitisha muunganisho. Angalia anwani, kisha upate msimbo mpya kutoka kwa mmiliki wa eneo la kazi.",
    done: "Hermes imeoanishwa. Angalia hali ya ukaguzi wa ufikiaji kwenye Mipangilio > Seva.",
  },
  help: {
    companion: "Unganisha usakinishaji mwingine wa Hermes na eneo la kazi lililopo",
    usage: "Matumizi: novogent <command> [machaguo]",
    onboard: "Sakinisha Novogent kwenye kompyuta hii, au endesha usakinishaji upya",
    doctor: "Kagua kompyuta hii, Hermes yake na usakinishaji bila kubadilisha chochote",
    repair: "Tafuta Hermes upya na urekebishe kinachozuia Novogent kuifikia",
    status: "Onyesha usakinishaji na kama unajibu",
    control: "Anzisha, simamisha au anzisha upya seva (na tunnel yake)",
    logs: "Onyesha rekodi za seva; -f huendelea kuzifuatilia, --tunnel huonyesha za tunnel",
    update:
      "Sakinisha toleo hili na uanzishe upya; husasisha Hermes kwanza toleo hili likiihitaji, au ukitumia --hermes",
    updateCheck:
      "Jaribu sasisho kwenye nakala ya data na uone lingefanya nini; toleo linalofanya kazi hubaki lilivyo",
    rollback: "Rudi kwenye toleo lililosakinishwa kabla ya hili",
    connect: "Badilisha njia ya watu kufikia Novogent",
    quick: "Fungua anwani ya umma ya muda bila akaunti ya Cloudflare, hadi ubonyeze Ctrl+C",
    serve: "Endesha seva kwenye terminal hii (huduma huendesha amri hii)",
    uninstall: "Ondoa huduma na matoleo yaliyosakinishwa; --purge hufuta data pia",
    backup: "Hifadhi nakala ya usakinishaji wote sasa, kama inavyofanyika kwa ratiba",
    restore:
      "Weka nakala rudufu mahali pa data ya usakinishaji huu; utaulizwa ufunguo wake wa kurejesha data",
    options: "Machaguo:",
    home: "Folda ya usakinishaji (chaguomsingi ni ~/.novogent)",
    lang: "Lugha ya ujumbe huu",
    yes: "Usiulize chochote, tumia jibu chaguomsingi la kila swali",
    access: "Njia ya watu kufikia Novogent, bila kuuliza",
    memory: "Andaa au usiandae Honcho ya kumbukumbu kwenye Docker, bila kuuliza",
  },
  system: {
    title: "Kompyuta hii",
    checking: "Inakagua kompyuta hii",
    checked: "Kompyuta imekaguliwa",
    lowMemory:
      "RAM ya kompyuta hii ni chini ya GB 2. Huenda Bot wakafanya kazi polepole au wakasimama.",
    lowDisk: "Nafasi iliyobaki kwenye diski ni chini ya GB 5.",
    inContainer:
      "Inaonekana hii ni container. Kwenye container, ni rahisi zaidi kutumia image ya Novogent (deploy/docker).",
  },
  node: {
    looking: "Inatafuta Node ya kuendesha seva ya Novogent",
    hermes: "Node {{version}} kutoka Hermes",
    system: "Node {{version}} kwenye kompyuta hii ({{path}})",
    installing: "Inaiomba Hermes isakinishe Node yake",
    installFailed: "Hermes imeshindwa kusakinisha Node yake (msimbo wa kutoka {{code}}).",
    missing:
      "Hermes na kompyuta hii hazina Node {{min}} au toleo jipya zaidi, na Hermes imeshindwa kuisakinisha.",
  },
  report: {
    os: "{{name}} ({{arch}})",
    memory: "RAM: GB {{free}} kati ya GB {{total}} hazitumiki",
    disk: "Diski: GB {{free}} zimebaki",
    service: "Huduma za chinichini: {{manager}}",
    serviceNone:
      "Hakuna kidhibiti cha huduma za chinichini. Novogent itafanya kazi terminal ikiwa wazi tu",
    linger:
      "Huduma za {{user}} husimama akiondoka kwenye akaunti. Ili Novogent iendelee kufanya kazi, endesha mara moja: sudo loginctl enable-linger {{user}}",
    container: "Inafanya kazi ndani ya container",
    root: "Inafanya kazi kama root. Akaunti ya kawaida ni salama zaidi kwa Bot.",
    tools: "Zilizopatikana: {{tools}}",
    hermesNone: "Hakuna Hermes kwenye kompyuta hii",
    hermesBroken: "haifanyi kazi: {{error}}",
    hermesMethod: "imesakinishwa kwa {{method}} kwenye {{dir}}",
    hermesOld: "ni ya zamani kuliko {{min}}, toleo la chini zaidi linalofanya kazi na Novogent",
    hermesNoClient: "Hermes hii haina programu ya Node ya kuunganisha na gateway; isasishe",
    hermesDesktop: "Programu ya Hermes ya kompyuta imesakinishwa: {{path}}",
    hermesContainer: "Kuna container ya Hermes inayofanya kazi: {{name}}",
    homeMissing: "{{path}} bado haipo",
    home: "{{path}}",
    homeProfiles_one: "Wakala {{count}}: {{names}}",
    homeProfiles_other: "Mawakala {{count}}: {{names}}",
    homeModel: "Modeli: {{model}} ({{provider}})",
    homeNoModel: "Bado hakuna modeli iliyochaguliwa",
    homeGatewayUp: "Gateway inafanya kazi (v{{version}})",
    homeGatewayDown: "Gateway haifanyi kazi",
    homePluginOn: "Plugin ya Novogent imewashwa ({{target}})",
    homePluginOff: "Plugin ya Novogent imeunganishwa lakini imezimwa ({{target}})",
    homeBotMode: "Tayari ina Bot wa Novogent",
  },
  hermes: {
    title: "Hermes",
    looking: "Inatafuta Hermes",
    shared:
      "Imesimamishwa kwa sababu kubadilisha Hermes kunaweza kukatiza kazi kwenye {{names}}. Angalia ni usakinishaji upi unaotumia Hermes hiyohiyo kabla ya kuisasisha au kuirekebisha.",
    unknown: "usakinishaji usiotambulika kwenye kompyuta hii",
    found_one: "Imepata Hermes {{count}}",
    found_other: "Imepata Hermes {{count}} zilizosakinishwa",
    oldQuestion: "Hermes {{version}} ni ya zamani kuliko {{min}}. Ungependa kufanya nini?",
    update: "Sasisha Hermes hii",
    install: "Sakinisha Hermes mpya kwa kisakinishi chake rasmi",
    stop: "Simama hapa",
    stopHint: "Sakinisha Hermes mwenyewe, kisha ujaribu tena",
    missingQuestion:
      "Kompyuta hii haina Hermes ambayo Novogent inaweza kutumia. Ungependa kuisakinisha sasa?",
    namedBroken:
      "Hermes iliyochaguliwa kwa ajili ya Novogent haifanyi kazi ({{bin}}: {{problem}}). Hakuna kilichobadilishwa. Rekebisha Hermes hiyo au chagua nyingine, kisha ujaribu tena.",
    namedNoClient:
      "Hermes iliyochaguliwa kwa ajili ya Novogent ({{bin}}) haina programu ya kuiunganisha Novogent na gateway. Hakuna kilichobadilishwa. Sasisha Hermes hiyo au chagua nyingine, kisha ujaribu tena.",
    stopped: "Imesimamishwa. Sakinisha Hermes ({{url}}), kisha uendeshe novogent onboard tena.",
    stopped_app:
      "Imesimamishwa. Sakinisha Hermes ({{url}}), kisha usakinishe Novogent kwenye kompyuta hii tena.",
    updating: "Inasasisha Hermes kwa kisasishaji chake",
    updateFailed: "Kusasisha Hermes kumeisha kwa msimbo {{code}}.",
    installing: "Inaendesha kisakinishi cha Hermes ({{url}})",
    installFailed: "Kisakinishi cha Hermes kimeisha kwa msimbo {{code}}.",
    installed: "Hermes imesakinishwa",
    notSettled:
      "Hata baada ya kusakinisha na kusasisha, bado hakuna Hermes ambayo Novogent inaweza kutumia. Endesha novogent doctor ili uone sababu.",
    notSettled_app:
      "Hata baada ya kusakinisha na kusasisha, bado hakuna Hermes ambayo Novogent inaweza kutumia. Kwenye menyu, fungua Novogent ya kompyuta hii > Kagua kompyuta hii.",
    preparing: "Inaandaa Hermes ya eneo la kazi",
    prepared: "Hermes iko tayari",
  },
  home: {
    title: "Folda za Hermes",
    question: "Bot wa eneo la kazi wakae wapi?",
    separate: "Kwenye folda yao wenyewe ya Hermes (inapendekezwa)",
    separateHint: "{{path}}; Hermes yako inabaki ilivyo",
    existing: "Kwenye Hermes yako",
    existingHint_one: "{{path}}; wakala wake {{count}} atakuwa Bot",
    existingHint_other: "{{path}}; mawakala wake {{count}} watakuwa Bot",
    existingNew: "{{path}}, inaundwa sasa",
    sharedGateway: "Gateway ya Hermes yako inafanya kazi. Novogent itaitumia pia.",
  },
  workspace: {
    question: "Folda ya faili na miradi ya Bot",
    absolute: "Weka njia kamili: inayoanza na /, au na herufi ya diski kwenye Windows.",
    inRepository:
      "{{repository}} ni repository ya git. Bot wakifanya kazi ndani yake, wataichukulia kuwa mradi wao.",
  },
  port: {
    invalid: "{{port}} si namba ya port (1 hadi 65535).",
    moved: "Port {{from}} inatumika tayari, kwa hiyo Novogent itatumia {{to}}.",
    busy: "Kuna programu nyingine inayotumia port {{port}}.",
  },
  access: {
    question: "Watu wataifikiaje Novogent?",
    addressUsed: "Eneo lingine la kazi linatumia anwani hii. Chagua hostname tofauti.",
    invalidHostname: "Weka hostname kama novogent.example.com, bila https://.",
    local: {
      label: "Kompyuta hii pekee",
      hint: "http://localhost; unaweza kuongeza njia ya kuifikia kutoka kwingine wakati wowote kwenye Mipangilio > Ufikiaji wa mbali, au kwa novogent connect",
      hint_app:
        "http://localhost; unaweza kuongeza njia ya kuifikia kutoka kwingine wakati wowote kwenye menyu, chini ya Novogent ya kompyuta hii",
    },
    lan: {
      label: "Mtandao wa ndani",
      hint: "Simu zilizo kwenye mtandao huu hufungua {{address}}",
      none: "Kompyuta hii haina anwani ya mtandao wa ndani.",
      passkeys:
        "Vivinjari huruhusu funguo za siri na arifa kwenye HTTPS au localhost tu. Kwenye anwani ya mtandao wa ndani, ingia kwa nenosiri.",
    },
    cloudflare: {
      label: "Cloudflare Tunnel (inapendekezwa kwa kuifikia kutoka kwingine)",
      hint: "Anwani ya kudumu ya https kwenye kikoa chako, bila kufungua port yoyote; unahitaji akaunti ya Cloudflare yenye kikoa hicho",
      hostname: "Anwani kwenye kikoa chako",
      downloading: "Inapakua cloudflared",
      downloaded: "cloudflared imepakuliwa",
      needsLogin:
        "Kuingia kwenye Cloudflare kunahitaji kivinjari. Endesha novogent connect kwenye terminal, au chagua njia ya tokeni (cloudflare-token).",
      loginNote:
        "Ukurasa wa Cloudflare utafunguka kwenye kivinjari: ingia, chagua kikoa, kisha uidhinishe. Kivinjari kisipofunguka, fungua kiungo ambacho cloudflared itaonyesha.",
      loginFailed: "Kuingia kwenye Cloudflare hakukukamilika.",
      downloadFailed: "Imeshindwa kupakua cloudflared.",
      creating: "Inaandaa tunnel",
      tunnelFailed: "Imeshindwa kuandaa tunnel.",
      routing: "Inaelekeza anwani kwenye tunnel",
      recordExists:
        "{{host}} tayari inaelekeza kwingine. Ungependa ielekeze kwenye tunnel hii badala yake?",
      routeFailed: "Imeshindwa kuunda rekodi ya DNS.",
    },
    cloudflareToken: {
      label: "Cloudflare Tunnel kwa tokeni",
      hint: "Unda tunnel kwenye dashibodi ya Cloudflare, kisha ubandike tokeni yake; hapa hakuhitajiki kivinjari",
      steps:
        "1. Kwenye dashibodi ya Cloudflare: Zero Trust > Networks > Tunnels > Create a tunnel (Cloudflared).\n2. Ongeza public hostname na uweke {{service}} kama service yake\n3. Nakili tokeni kutoka kwenye amri ya kusakinisha inayoonyeshwa hapo (maandishi marefu baada ya --token).",
      token: "Tokeni ya tunnel",
      invalid: "Hii haionekani kuwa tokeni ya tunnel.",
    },
    tailscale: {
      label: "Tailscale (mtandao wa faragha)",
      ready: "Vifaa vyako vilivyo kwenye tailnet hufungua https://{{name}}",
      stopped: "Tailscale imesakinishwa lakini haijaunganishwa. Endesha tailscale up kwanza.",
      missing: "Tailscale haijasakinishwa (tailscale.com/download).",
      serving: "Inawasha anwani ya tailnet",
      serveFailed:
        "tailscale serve imeshindwa. Huenda ukahitaji kuwasha HTTPS ya tailnet kwenye dashibodi ya msimamizi ya Tailscale, na bila sudo Tailscale inahitaji amri hii mara moja: sudo tailscale set --operator=$USER",
    },
    proxy: {
      address:
        "Anwani ya IP ya kompyuta ya proxy (Novogent huiamini hiyo pekee kuhusu anayetembelea ni nani)",
      invalidAddress: "Weka anwani ya IP, kama 192.168.1.10.",
      label: "Kikoa changu mwenyewe na reverse proxy",
      hint: "Caddy, nginx, Traefik au proxy nyingine iliyo mbele ya kompyuta hii",
      url: "Anwani ambayo watu hufungua",
      invalid: "Weka anwani kamili, kama https://novogent.example.com.",
      remote:
        "Proxy iko kwenye kompyuta nyingine? Ikiwa ndivyo, Novogent itapokea miunganisho kutoka kwenye mtandao, si kompyuta hii pekee.",
      snippet: "Mipangilio ya proxy (imehifadhiwa pia kwenye {{folder}})",
    },
  },
  app: {
    installing: "Inasakinisha Novogent",
    installed: "Novogent {{folder}} imesakinishwa",
  },
  plugin: {
    enabling: "Inawasha plugin ya Novogent kwenye Hermes",
    enabled: "Plugin imewashwa",
    keptFolder: "Folda ya plugin imeachwa ilivyo",
    keptFolderNote:
      "Hermes tayari ina folda yake ya plugins/novogent, kwa hiyo imeachwa ilivyo. Ili kutumia plugin ya toleo hili, iondoe, kisha ujaribu tena.",
    reloading: "Inapakia plugin mpya kwenye Hermes",
    reloaded_one: "Hermes inatumia plugin mpya kwa Bot {{count}}",
    reloaded_other: "Hermes inatumia plugin mpya kwa Bot {{count}}",
    noGateway: "Gateway ya Hermes haifanyi kazi; itapakia plugin mpya ikianza",
    notReloaded: "Hermes imebaki na plugin ya awali",
    reloadFailed:
      "Hermes itaendelea kutumia plugin ya awali kwa {{bots}} hadi gateway yake ianze upya (hermes gateway restart).",
    reloadFailed_app:
      "Hermes itaendelea kutumia plugin ya awali kwa {{bots}} hadi gateway yake ianze upya, kwa mfano kompyuta hii ikiwashwa upya.",
  },
  gateway: {
    installing: "Inaweka gateway ya Hermes kama huduma",
    installed: "Huduma ya gateway ya Hermes iko tayari",
    failed:
      "Imeshindwa kuweka huduma ya gateway ya Hermes; seva ya Novogent itaanzisha gateway ikiihitaji",
    stopping: "Inasimamisha gateway ya Hermes ya Bot wa Novogent",
    stopped: "Gateway ya Hermes imesimama",
    notStopped: "Gateway ya Hermes haikusimama; Bot wake wataendelea na kazi hadi izimike",
    checking: "Inaangalia kama Novogent inaifikia Hermes",
    reachable: "Novogent inaifikia Hermes",
    unreachable: "Novogent imeshindwa kufikia Hermes",
    reasonTitle: "Ujumbe kutoka Hermes",
    repairLater:
      "Bot hawawezi kujibu hadi Novogent iifikie Hermes. Ukishatatua tatizo lililoonyeshwa hapo juu, novogent repair itakagua muunganisho na kuurekebisha.",
    repairLater_app:
      "Bot hawawezi kujibu hadi Novogent iifikie Hermes. Ukishatatua tatizo lililoonyeshwa hapo juu, fungua Novogent ya kompyuta hii > Rekebisha muunganisho na Hermes kwenye menyu.",
  },
  service: {
    installing: "Inaweka huduma ya chinichini",
    installed: "Huduma iko tayari ({{manager}})",
    starting: "Inaanzisha Novogent",
    started: "Novogent imeanza",
    unavailable:
      "Kompyuta hii haina kidhibiti cha huduma za chinichini. Anzisha Novogent mwenyewe.",
    linger:
      "Huduma za {{user}} husimama akiondoka kwenye akaunti. Ili Novogent iendelee kufanya kazi, endesha mara moja: sudo loginctl enable-linger {{user}}",
    lingerOn: "Novogent itaendelea kufanya kazi hata ukiondoka kwenye akaunti",
    runYourself: "Anzisha Novogent kwa amri hii",
  },
  health: {
    waiting: "Inasubiri seva ijibu",
    up: "Seva inajibu (v{{version}})",
    timeout: "Seva haikujibu ndani ya sekunde 90",
    failed: "Novogent haikuanza.",
    logsTitle: "Angalia sababu kwa amri hii",
  },
  done: {
    title: "Novogent iko tayari",
    open: "Fungua {{url}}",
    addresses: "Inapatikana pia kwenye:",
    ownerLink:
      "Fungua akaunti ya mmiliki wa eneo la kazi kwenye kiungo hiki; kina msimbo wa maandalizi:",
    ownerCode: "Msimbo wa maandalizi, ukiandika anwani mwenyewe: {{code}}",
    model:
      "Kisha programu itakuomba akaunti ya modeli, na Bot wa kwanza atakusubiri kwenye gumzo lake.",
    connectLater: "Ili kuifikia kutoka kwenye simu au kwingine: novogent connect",
    outro: "Imekamilika.",
  },
  onboard: {
    title: "Novogent {{version}}",
    again:
      "Novogent {{version}} tayari imesakinishwa kwenye {{home}}. Data ya eneo la kazi itabaki, na kitakachobadilika ni unachochagua tu.",
    applying: "Inasakinisha",
    stopped: "Usakinishaji umesimamishwa.",
  },
  doctor: {
    title: "Ukaguzi wa Novogent",
    noInstall: "Novogent bado haijasakinishwa kwenye {{home}} (novogent onboard).",
    noInstall_app: "Novogent bado haijasakinishwa kwenye {{home}}.",
    done: "Ukaguzi umekamilika. Hakuna kilichobadilishwa.",
  },
  status: {
    title: "Usakinishaji",
    version: "Toleo {{version}} ({{root}})",
    address: "Anwani: {{url}}",
    access: "Njia ya kuifikia: {{kind}}",
    workspace: "Folda ya kazi: {{path}}",
    hermes: "Hermes: {{bin}}, folda {{home}}",
    server: "Huduma ya seva: {{state}}",
    tunnel: "Huduma ya tunnel: {{state}}",
    noService: "Hakuna huduma ya chinichini; huanzishwa na mtu",
    up: "Inajibu (v{{version}})",
    down: "Haijibu",
    ownerLink: "Kufungua akaunti ya mmiliki (hadi akaunti ya kwanza ifunguliwe): {{link}}",
    memory: "Kumbukumbu (Honcho): {{url}}, {{state}}",
    memoryUp: "inafanya kazi",
    memoryDown: "imesimama",
    memoryUnknown: "Docker haijibu",
    kinds: {
      local: "kompyuta hii pekee",
      lan: "mtandao wa ndani",
      cloudflare: "Cloudflare Tunnel",
      "cloudflare-token": "Cloudflare Tunnel kwa tokeni",
      tailscale: "Tailscale",
      proxy: "kikoa chako na reverse proxy",
    },
  },
  manage: {
    notInstalled: "Novogent haijasakinishwa kwenye {{home}} (novogent onboard).",
    notInstalled_app: "Novogent haijasakinishwa kwenye {{home}}.",
    noService: "Usakinishaji huu hauna huduma ya chinichini. Uendeshe kwa novogent serve.",
    noService_app:
      "Usakinishaji huu hauna huduma ya chinichini, kwa hiyo programu haiwezi kuuanzisha wala kuusimamisha.",
    started: "Imeanzishwa",
    stopped: "Imesimamishwa",
    restarted: "Imeanzishwa upya",
    restartYourself: "Anzisha upya novogent serve inayofanya kazi ili utumie toleo jipya.",
    restartYourself_app: "Anzisha upya Novogent mahali inapofanya kazi ili utumie toleo jipya.",
  },
  memory: {
    ask: "Ungependa kuandaa kumbukumbu kwenye kompyuta hii? Novogent itapakua Honcho, huduma ya kumbukumbu, kwenye Docker sasa, kisha itaianzisha ukichagua modeli za kumbukumbu kwenye programu.",
    preparing: "Inapakua Honcho ya kumbukumbu (mara ya kwanza huchukua dakika chache)",
    prepared: "Honcho ya kumbukumbu imepakuliwa",
    turnOn:
      "Ili kuwasha kumbukumbu, chagua modeli zake kwenye programu, Mipangilio > Kumbukumbu, kisha uchague “Andaa kumbukumbu”.",
    elsewhere:
      "Kumbukumbu hutumia Honcho. Novogent huiandaa yenyewe kwenye Linux na macOS; hapa, unganisha Honcho unayoiendesha mwenyewe kwenye programu, Mipangilio > Kumbukumbu.",
    docker: {
      missing:
        "Kumbukumbu hutumia Honcho kwenye Docker, ambayo haipo kwenye kompyuta hii. Sakinisha Docker pamoja na Compose, kisha uandae kumbukumbu kwenye programu, Mipangilio > Kumbukumbu.",
      stopped:
        "Kumbukumbu hutumia Honcho kwenye Docker, na Docker haifanyi kazi sasa. Anzisha Docker, kisha uandae kumbukumbu kwenye programu, Mipangilio > Kumbukumbu.",
      denied:
        "Kumbukumbu hutumia Honcho kwenye Docker, na Docker inaikataa akaunti hii ya kompyuta. Iongeze kwenye kikundi cha docker, kisha uandae kumbukumbu kwenye programu, Mipangilio > Kumbukumbu.",
    },
    problems: {
      unsupported: "Novogent huandaa Honcho ya kumbukumbu yenyewe kwenye Linux na macOS pekee.",
      noDocker: "Docker yenye Compose haipo.",
      dockerStopped: "Docker haifanyi kazi.",
      dockerDenied: "Docker inaikataa akaunti hii ya kompyuta.",
      portsBusy: "Programu nyingine inatumia port ambazo Honcho ya kumbukumbu inahitaji.",
      download:
        "Imeshindwa kupakua Honcho ya kumbukumbu. Jaribu tena kwenye programu, Mipangilio > Kumbukumbu.",
      start: "Honcho ya kumbukumbu haikuanza.",
      timeout: "Honcho ya kumbukumbu haikujibu kwa wakati.",
      database: "Imeshindwa kusoma au kuandika kwenye hifadhidata ya kumbukumbu.",
    },
    failed:
      "Imeshindwa kuandaa Honcho ya kumbukumbu. Jaribu tena kwenye programu, Mipangilio > Kumbukumbu.",
    updating: "Inasasisha Honcho ya kumbukumbu",
    updated: "Honcho ya kumbukumbu iko kwenye toleo jipya zaidi",
    updateFailed: "Honcho ya kumbukumbu haikusasishwa",
    updateFailedNote:
      "Honcho ya kumbukumbu inaendelea kufanya kazi kwa toleo lake la awali. Hakikisha Docker inafanya kazi, kisha usasishe tena.",
  },
  update: {
    title: "Inasasisha Novogent",
    done: "Imesasishwa.",
    same: "Novogent {{version}} tayari inatumia toleo hili.",
    older:
      "Hili ni toleo {{version}}, la zamani kuliko {{installed}} lililosakinishwa. Ili kurudi kwenye toleo la awali, tumia novogent rollback.",
    older_app:
      "Programu hii ina toleo {{version}}, la zamani kuliko {{installed}} lililosakinishwa. Ili kurudi nyuma, fungua Novogent ya kompyuta hii > Rudi kwenye toleo la awali kwenye menyu.",
    busy: "Nakala rudufu inahifadhiwa au kurejeshwa sasa. Sasisha shughuli hiyo ikimalizika.",
    checkTitle: "Inakagua sasisho la Novogent {{version}}",
    checkInstalled: "Faili za toleo jipya zinasakinishwa bila tatizo",
    checkBefore: "Kabla ya kusasisha",
    checkOneWay:
      "Sasisho hili huwapa Bot utambulisho mpya, na likishafanikiwa, novogent rollback haiwezi kulitendua. Nakili diski ya kompyuta hii kwanza.",
    checkHermes:
      "Sasisho hili pia huipeleka Hermes kwenye toleo lake jipya zaidi, na hatua hiyo haiwezi kutenduliwa.",
    checkUntried:
      "Ukaguzi hauwezi kujaribu kuanzisha toleo jipya. Lisipoanza, sasisho hurudisha toleo hili.",
    checkDone:
      "Sasisho limefanya kazi bila tatizo kwenye nakala ya data yako. Hakuna kilichobadilika: Novogent {{version}} imeendelea kufanya kazi. Endesha novogent update ili ulisakinishe.",
    checkFailed:
      "Sasisho lingesimama hapa. Hakuna kilichobadilika: Novogent {{version}} imeendelea kufanya kazi.",
    diskFilled:
      "Hifadhidata ya kumbukumbu ilipokuwa ikihifadhiwa, diski ilijaa. Ongeza nafasi kwenye diski, kisha usasishe tena.",
    noRoom: "Sasisho linahitaji nafasi ya {{needed}} kwenye diski hii, lakini imebaki {{free}}.",
    hermesNeeded:
      "Toleo hili linahitaji Hermes {{min}} au jipya zaidi, na iliyosakinishwa ni {{version}}. Hermes itasasishwa baada ya toleo jipya kujaribiwa kwenye nakala ya data yako.",
    hermesOld:
      "Hermes bado iko kwenye toleo {{version}}, na toleo hili la Novogent linahitaji {{min}} au jipya zaidi. Novogent haikubadilishwa. Sasisha Hermes, kisha usasishe Novogent tena.",
    hermesUntested:
      "Toleo hili la Novogent bado halijajaribiwa na Hermes {{version}}; jipya zaidi lililojaribiwa ni {{tested}}. Mipangilio > Seva huonyesha kama kuna sehemu ya Novogent iliyoathirika.",
    stopping: "Inasimamisha seva",
    stopped: "Seva imesimama",
    saving: "Inahifadhi hifadhidata ilivyo",
    saved: "Hifadhidata imehifadhiwa kwenye {{file}}",
    savingMemory: "Inahifadhi hifadhidata ya kumbukumbu",
    memorySaved: "Hifadhidata ya kumbukumbu imehifadhiwa kwenye {{file}}",
    memoryNotSaved:
      "Imeshindwa kuhifadhi hifadhidata ya kumbukumbu, kwa hiyo safari hii kumbukumbu inabaki kwenye toleo lake la sasa.",
    memoryKept:
      "Kumbukumbu inabaki kwenye toleo lake la sasa, kwa kuwa hifadhidata yake haikuweza kuhifadhiwa kwanza.",
    trying: "Inajaribu mabadiliko ya hifadhidata ya toleo jipya kwenye nakala",
    tried_one: "Badiliko {{count}} la hifadhidata limefanya kazi bila tatizo",
    tried_other: "Mabadiliko {{count}} ya hifadhidata yamefanya kazi bila tatizo",
    noChanges: "Toleo hili halibadilishi chochote kwenye hifadhidata",
    transferring: "Inathibitisha utambulisho wa Bot na rekodi za eneo la kazi",
    transferred: "Rekodi za eneo la kazi na miunganisho ya Bot zimethibitishwa",
    incompatible:
      "Toleo hili haliwezi kufungua maeneo yote ya kazi. Chagua toleo linaloweza kuyafungua.",
    protected: "Usakinishaji huu una maeneo mengine ya kazi. Uondoe bila kufuta data yake.",
    savedTransfer:
      "Tayari kuna hifadhidata ya awali ya toleo hili. Faili zake za urejeshaji zimehifadhiwa.",
    uncertain:
      "Baadhi ya rekodi hazikuweza kuthibitishwa. Tumia usakinishaji halisi wa Hermes, historia ya Bot na folda ya kazi ya awali.",
    unverified: {
      home: "{{subject}} si kama ilivyokuwa usakinishaji huu ulipoandaliwa. Rudisha folda halisi ya Hermes, kiungo cha plugin na folda ya kazi, kisha usasishe tena.",
      renamed:
        "Bot {{subject}} alikuwa na jina lingine zamani, kwa hiyo rekodi zake za awali haziwezi kutofautishwa na za Bot mwingine.",
      older:
        "{{subject}} ni ya zamani kuliko Bot mwenye jina hilo, kwa hiyo huenda ni ya Bot aliyemtangulia. Folda ya Hermes iliyonakiliwa au kurejeshwa pia huonekana mpya kuliko rekodi zake.",
      history:
        "Shughuli zilizorekodiwa za Bot {{subject}} ziko kwenye historia ya Bot mwingine, kwa hiyo huenda ni za huyo mwingine.",
      folder: "{{subject}} ni kiungo. Weka folda yenyewe mahali hapo, kisha usasishe tena.",
      database: "Hifadhidata hii haikuandikwa na toleo lililotolewa rasmi ({{subject}}).",
      record: "Rekodi hii imeshindwa kusomeka: {{subject}}.",
      changed: "{{subject}} imebadilika wakati wa kusasisha. Sasisha tena.",
    },
    deletedBots:
      "Rekodi na faili za Bot waliofutwa zimehifadhiwa kwa utambulisho wao wenyewe: {{names}}.",
    severalPeople:
      "Sasa kila mtu ana magumzo yake. Magumzo ya hadi sasa yamebaki kwa mmiliki wa kwanza, na kila akaunti nyingine inaweza kupiga gumzo na kila Bot na kumpa kazi. Badilisha hili kwenye Mipangilio > Watu.",
    unclaimed_one:
      "Haijulikani ni nani aliyeweka utaratibu au kadi {{count}}, kwa hiyo kwa sasa husoma tu. Ifungue na uihifadhi ili ifanye kazi kwa niaba yako.",
    unclaimed_other:
      "Haijulikani ni nani aliyeweka taratibu na kadi {{count}}, kwa hiyo kwa sasa husoma tu. Fungua kila moja na uihifadhi ili ifanye kazi kwa niaba yako.",
    trialFailed: "Mabadiliko ya hifadhidata ya toleo jipya yameshindwa kwenye nakala",
    stoppedBy: "Kilichosimamisha sasisho",
    unchanged:
      "Hakuna kilichobadilika: Novogent {{version}} inafanya kazi tena, na data yake iko ilivyokuwa.",
    stillDown:
      "Hakuna kilichobadilika, lakini Novogent {{version}} haikujibu ilipoanza tena. Angalia sababu kwa novogent logs.",
    stillDown_app:
      "Hakuna kilichobadilika, lakini Novogent {{version}} haikujibu ilipoanza tena. Ili kujua sababu, fungua Novogent ya kompyuta hii > Rekodi za seva kwenye menyu.",
    waiting: "Inasubiri Novogent {{version}} ijibu",
    noAnswer: "Novogent {{version}} haikujibu",
    didNotStart: "Novogent {{version}} haikuanza.",
    serverOutput: "Rekodi za mwisho za seva:",
    reverting: "Inarudi kwenye {{version}}, na hifadhidata kama ilivyokuwa kabla ya kusasisha",
    reverted:
      "Novogent {{version}} inafanya kazi tena, na data yake iko kama ilivyokuwa kabla ya kusasisha. Sasisho halikuwekwa.",
    revertFailed:
      "Novogent {{version}} pia haikuanza. Hifadhidata kama ilivyokuwa kabla ya kusasisha iko kwenye {{file}}. Angalia sababu kwa novogent logs.",
    revertFailed_app:
      "Novogent {{version}} pia haikuanza. Hifadhidata kama ilivyokuwa kabla ya kusasisha iko kwenye {{file}}. Ili kujua sababu, fungua Novogent ya kompyuta hii > Rekodi za seva kwenye menyu.",
    cannotRevert: "Hakuna toleo la awali la kurejesha. Angalia sababu kwa novogent logs.",
    cannotRevert_app:
      "Hakuna toleo la awali la kurejesha. Ili kujua sababu, fungua Novogent ya kompyuta hii > Rekodi za seva kwenye menyu.",
  },
  connect: {
    title: "Njia ya watu kufikia Novogent",
    address: "Anwani mpya",
    done: "Sasa Novogent inapatikana kwenye {{url}}.",
  },
  quick: {
    starting: "Inafungua anwani ya muda",
    ready: "Anwani ya muda (hadi Ctrl+C)",
    temporary:
      "Mtu yeyote mwenye anwani hii anaweza kufika kwenye ukurasa wa kuingia. Hubadilika kila mara; kwa anwani ya kudumu, tumia novogent connect.",
    closed: "Anwani ya muda imefungwa.",
  },
  backup: {
    title: "Inahifadhi nakala ya Novogent",
    off: "Nakala rudufu bado hazina ufunguo wa kurejesha data. Ziwashe kwenye programu, Mipangilio > Nakala rudufu; ufunguo utaonyeshwa mara moja tu.",
    steps: {
      hermes:
        "Inahifadhi nakala ya Hermes: kila Bot, mazungumzo, kumbukumbu, ujuzi, taratibu na maelezo yake ya kuingia",
      database: "Inahifadhi nakala ya hifadhidata na siri za Novogent",
      memory: "Inahifadhi nakala ya hifadhidata ya kumbukumbu",
      archive: "Inasimba nakala rudufu kwa ufunguo wa kurejesha data, pamoja na folda ya kazi",
      folder: "Inainakili kwenye folda ya nakala rudufu",
      s3: "Inaipakia kwenye hifadhi ya S3",
    },
    problems: {
      off: "Nakala rudufu bado hazina ufunguo wa kurejesha data.",
      notInstalled: "Novogent haijasakinishwa hapa.",
      busy: "Nakala rudufu nyingine inahifadhiwa au kurejeshwa sasa.",
      hermes: "Hermes imeshindwa kuhifadhi nakala yake.",
      database: "Imeshindwa kusoma hifadhidata ya Novogent.",
      archive: "Imeshindwa kuandika faili ya nakala rudufu. Angalia nafasi iliyobaki kwenye diski.",
    },
    done: "Nakala imehifadhiwa: {{file}} ({{size}})",
    missingMachines:
      "Nakala rudufu hii haina data ya usakinishaji mmoja au zaidi wa Hermes. Angalia miunganisho yake kwenye Mipangilio > Seva, kisha uhifadhi nakala tena.",
    missingMemory:
      "Hifadhidata ya kumbukumbu haimo kwenye nakala rudufu hii: Honcho yake haikuwa ikifanya kazi.",
    missingHermesFiles:
      "Hermes iliacha baadhi ya faili kwenye sehemu yake; nyingine zote zimo kwenye nakala rudufu.",
    folderFailed: "Imeshindwa kunakili kwenye folda ya nakala rudufu.",
    s3Failed: "Imeshindwa kupakia kwenye hifadhi ya S3.",
  },
  restore: {
    title: "Inarejesha nakala rudufu",
    noFile: "Hakuna faili kwenye {{file}}.",
    askKey: "Ufunguo wa kurejesha data wa nakala hii",
    notAKey: "Ufunguo wa kurejesha data huanza na AGE-SECRET-KEY-PQ-1.",
    fetching: "Inapakua nakala rudufu kutoka hifadhi ya S3",
    opening: "Inafungua nakala rudufu",
    opened: "Imefungua nakala rudufu ya {{date}}",
    wrongKey: "Ufunguo huu wa kurejesha data haufungui nakala rudufu hii.",
    notABackup: "Faili hii si nakala rudufu ya Novogent, au imeharibika.",
    summaryTitle: "Vilivyomo kwenye nakala rudufu",
    summary: "Ilihifadhiwa {{date}} na Novogent {{novogent}}, pamoja na Hermes {{hermes}}.",
    summaryMemory: "Hifadhidata ya kumbukumbu imo.",
    summaryNoMemory: "Hifadhidata ya kumbukumbu haimo.",
    undoPoint: "Inahifadhi nakala ya usakinishaji huu kwanza, ili urejeshaji uweze kutenduliwa",
    undoPointMade: "Nakala ya usakinishaji huu iko kwenye {{file}}",
    stopping: "Inasimamisha Novogent na Bot wake",
    steps: {
      hermes: "Inarejesha Hermes: kila Bot, mazungumzo, kumbukumbu na maelezo yake ya kuingia",
      database: "Inarejesha hifadhidata na siri ya Novogent",
      workspace: "Inarejesha folda ya kazi",
      memory: "Inarejesha hifadhidata ya kumbukumbu na kuanzisha Honcho yake",
    },
    hermesNote: "Hermes iliacha baadhi ya faili:",
    hermesRefused:
      "Hermes imekataa nakala rudufu na haikurejesha chochote. Usakinishaji huu haujabadilika.",
    unchanged: "Novogent inafanya kazi tena kama ilivyokuwa.",
    startYourself: "Anzisha Novogent tena: usakinishaji huu hauna huduma ya kuianzisha.",
    workspaceAside: "Folda ya kazi iliyokuwa hapa sasa ni {{folder}}.",
    memoryFailed:
      "Imeshindwa kurejesha Honcho ya kumbukumbu: {{problem}} Bot hawataweza kufikia kumbukumbu hadi ifanye kazi tena.",
    done: "Imerejeshwa. Ili kutendua, rejesha {{file}} kwa ufunguo uleule wa kurejesha data.",
    failed: "Urejeshaji umesimama kabla ya kukamilika.",
    undo: "Sehemu ya nakala rudufu imewekwa. Ili kurudi nyuma, rejesha {{file}} kwa ufunguo uleule wa kurejesha data.",
  },
  rollback: {
    incompatible:
      "Toleo hili haliwezi kusoma ID za Bot za eneo la kazi. Rejesha toleo la awali pamoja na hifadhidata na folda zake za kazi.",
    none: "Hakuna toleo la awali la kurejesha.",
    done: "Imerudi kwenye {{folder}}.",
  },
  repair: {
    title: "Inarekebisha muunganisho wa Novogent na Hermes",
    noVersion:
      "Usakinishaji huu hauna toleo la kurekebisha. Endesha novogent onboard ili usakinishe Novogent tena.",
    noVersion_app:
      "Usakinishaji huu hauna toleo la kurekebisha. Ili kusakinisha Novogent tena, fungua Novogent ya kompyuta hii > Endesha usakinishaji upya kwenye menyu.",
    moved: "Sasa Novogent inaendesha Hermes kutoka {{to}} (awali ilikuwa {{from}})",
    gateway: "Inasasisha huduma ya gateway ya Hermes",
    gatewayStarted: "Huduma ya gateway ya Hermes imesasishwa na inafanya kazi",
    gatewayFailed: "Huduma ya gateway ya Hermes haikuanza",
    noGatewayService: "Folda hii ya Hermes haina huduma ya gateway; seva ya Novogent huianzisha",
    done: "Imerekebishwa: Novogent inaifikia Hermes.",
    notDone:
      "Novogent bado imeshindwa kufikia Hermes. Sababu iko kwenye ujumbe wa Hermes hapo juu.",
    stopped: "Urekebishaji umesimama.",
  },
  uninstall: {
    purgeQuestion:
      "Ungependa kufuta {{home}} pamoja na hifadhidata ya eneo la kazi, siri yake na folda ya Hermes ya Novogent? Kitendo hiki hakiwezi kutenduliwa.",
    keptData:
      "Imeondolewa. Data ya eneo la kazi imebaki kwenye {{home}}; novogent onboard itaipata tena.",
    keptData_app:
      "Imeondolewa. Data ya eneo la kazi imebaki kwenye {{home}}; ukisakinisha Novogent tena kwenye kompyuta hii, itapatikana.",
    purged: "Imeondolewa, pamoja na data yote.",
  },
};
