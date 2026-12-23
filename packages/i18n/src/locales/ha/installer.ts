import type { Translated } from "../../translation";

export const installer: Translated = {
  common: {
    yes: "eh",
    no: "a’a",
    cancelled:
      "An tsayar. Matakan da aka gama suna nan yadda suke. Ku sake gudanar da umarnin don ci gaba.",
    needsAnswer:
      "Babu amsar “{{question}}”. Ku gudanar da umarnin a terminal, ko ku ba da amsar a matsayin zaɓi (novogent help).",
  },
  companion: {
    title: "Haɗa Hermes da wurin aikin da ake da shi",
    origin:
      "Ku shigar da adireshin HTTPS na wurin aikin. Idan kuna kan kwamfutar server ɗin kanta, kuna iya amfani da http://127.0.0.1 da port ɗin server.",
    name: "Ku sa wa Hermes na wannan kwamfutar suna. Ku yi amfani da wannan sunan idan za ku sake haɗa shi.",
    invalidName:
      "Ku yi amfani da ƙananan haruffa daga a zuwa z, lambobi ko ƙaramin layi (-), daga 1 zuwa 32. Ku fara da harafi ko lamba.",
    invalidOrigin: "Ku shigar da adireshin wurin aikin kaɗai. Haɗi daga nesa na buƙatar HTTPS.",
    secret: "Ku shigar da lambar haɗawa ta amfani ɗaya daga Saituna > Server a wurin aikinku.",
    code: "Ku shigar da cikakkiyar lambar haɗawa.",
    restore: "A dawo da Hermes da ya ɓace zuwa wannan kwamfutar daga kwafin ajiyar wurin aiki?",
    renewCode:
      "A Saituna > Server, ku sabunta lambar Hermes ɗin da ya ɓace, sannan ku shigar da ita a nan. Lambar ce ke nuna wurin aikin.",
    backupFile:
      "Ku shigar da cikakken adireshin fayil ɗin .age na kwafin ajiyar mai mallaka a wannan kwamfutar.",
    invalidFile: "Ku shigar da cikakken adireshin fayil ɗin .age da ke nan.",
    installation:
      "Ku kwafa ID na Hermes ɗin da ya ɓace daga Saituna > Server, ku shigar da shi a nan.",
    invalidInstallation: "Ku shigar da cikakken ID ɗin, har da ƙananan layukan (-).",
    restoring: "Ana dawo da Hermes ɗin da kuka zaɓa",
    restoreFailed:
      "An kasa dawo da wannan Hermes. Ku duba kwafin ajiyar, wurin aikin da ID ɗin. Idan za ku dawo da wani dabam, ku yi amfani da sabon suna.",
    incomplete:
      "Akwai bayanai a wannan foldar. Don dawo da kwafin ajiyar, ku sake farawa da sunan da ba a taɓa amfani da shi ba.",
    retry:
      "Wannan Hermes na jiran a haɗa shi. Ku buɗe shirin girkawa, ku yi amfani da suna da adireshin wurin aiki da kuka shigar a baya, sannan ku sabunta lambarsa a Saituna > Server.",
    foreign: "Wannan sunan na wani wurin aiki ne. Ku zaɓi sabon suna.",
    busy: "Ana cikin haɗa wannan Hermes ko gyaransa. Ku jira a gama.",
    protected:
      "Akwai wasu Hermes dabam a wannan foldar. Ku cire Novogent ba tare da goge bayanansa ba.",
    options:
      "Kuna iya kula da wannan haɗin ba tare da sabunta Hermes ko goge bayanansa ba. Ku cire --hermes da --purge.",
    missing:
      "Ba a sami Hermes da aka haɗa da wannan sunan ba. Ku duba sunan, ko ku sake haɗa Hermes.",
    incompatible:
      "Ana buƙatar Hermes {{min}} ko sama da haka, tare da gateway client ɗinsa. Ku duba sigar da ke wannan kwamfutar.",
    working:
      "An kasa tabbatar da cewa Bots ba sa aiki. Ku duba Hermes, ku jira a gama ayyukan da ake yi.",
    older:
      "Wannan sigar ta fi wadda aka girka tsufa. Ku yi amfani da rollback da sunan wannan Hermes.",
    affected: "Wannan canjin zai shafi {{bots}} a {{name}}.",
    maintained: "An sake haɗa {{name}} da wurin aikin a Novogent {{version}}.",
    removed:
      "An cire sabis ɗin haɗi da sigogin da aka girka. Foldar Hermes, haɗawar da wurin aikin suna nan lafiya.",
    maintenanceFailed:
      "Gyaran bai yi nasara ba. Ku duba fayilolin wannan Hermes da haɗinsa da wurin aikin kafin ku sake gwadawa.",
    recovered: "An dawo da sigar baya. Ku sake gudanar da umarnin don sake gwada canjin.",
    recoveryFailed:
      "An kasa kammala dawowar. Ku duba Hermes da haɗin wurin aikin, sannan ku gudanar da repair da sunan wannan Hermes.",
    unavailable: "Wannan kwamfutar ba za ta iya gudanar da sabis na bayan fage ba.",
    pairing: "Ana duba wurin aikin da Hermes",
    failed:
      "An kasa tantance haɗin. Ku duba adireshin, ku karɓi sabuwar lamba daga mai mallakar wurin aikin.",
    done: "An haɗa Hermes. Ku duba yadda gwajin damar shiga ke tafiya a Saituna > Server.",
  },
  help: {
    companion: "Haɗa wani Hermes dabam da wurin aikin da ake da shi",
    usage: "Yadda ake amfani: novogent <command> [zaɓuɓɓuka]",
    onboard: "Girka Novogent a wannan kwamfutar, ko sake girkawa",
    doctor: "Duba wannan kwamfutar, Hermes ɗinta da Novogent ba tare da canza komai ba",
    repair: "Sake nemo Hermes da gyara abin da ke hana Novogent haɗuwa da shi",
    status: "Nuna bayanan wannan Novogent da ko yana amsawa",
    control: "Fara, tsayar ko sake kunna server (da tunnel ɗinsa)",
    logs: "Nuna log ɗin server; -f na ci gaba da nunawa, --tunnel na nuna na tunnel",
    update:
      "Girka wannan sigar, a sake kunnawa; ana fara sabunta Hermes idan sigar na buƙatar haka, ko da --hermes",
    updateCheck:
      "Gwada sabuntawar a kan kwafin bayanai, a faɗi abin da za ta yi; sigar da ke aiki za ta zauna yadda take",
    rollback: "Koma sigar da aka girka kafin wannan",
    connect: "Canza yadda mutane ke shiga Novogent",
    quick:
      "Buɗe adireshin wucin gadi na intanet ba tare da asusun Cloudflare ba, har sai an danna Ctrl+C",
    serve: "Gudanar da server a wannan terminal ɗin (sabis ɗin ne ke yin haka)",
    uninstall: "Cire sabis ɗin da sigogin da aka girka; --purge na goge bayanan ma",
    backup: "Yi kwafin ajiyar Novogent gaba ɗaya yanzu, kamar na jadawali",
    restore:
      "Maye gurbin bayanan wannan Novogent da na kwafin ajiya; za a tambayi mabuɗin dawo da bayanai",
    options: "Zaɓuɓɓuka:",
    home: "Foldar Novogent (ta asali ita ce ~/.novogent)",
    lang: "Harshen waɗannan saƙonnin",
    yes: "Kar a yi tambaya, a ɗauki amsar asali ta kowace tambaya",
    access: "Yadda mutane ke shiga Novogent, ba tare da tambaya ba",
    memory: "Shirya Honcho na ƙwaƙwalwa a Docker, ko a bar shi, ba tare da tambaya ba",
  },
  system: {
    title: "Wannan kwamfutar",
    checking: "Ana duba wannan kwamfutar",
    checked: "An duba kwamfutar",
    lowMemory: "RAM ɗin wannan kwamfutar bai kai 2 GB ba. Bots na iya yin jinkiri ko su tsaya.",
    lowDisk: "Sararin faifan da ya rage bai kai 5 GB ba.",
    inContainer:
      "Da alama wannan container ne. A cikin container, image ɗin Novogent (deploy/docker) ya fi sauƙi.",
  },
  node: {
    looking: "Ana neman Node da zai gudanar da server ɗin Novogent",
    hermes: "Node {{version}} daga Hermes",
    system: "Node {{version}} a wannan kwamfutar ({{path}})",
    installing: "Ana sa Hermes ya girka Node ɗinsa",
    installFailed: "Hermes ya kasa girka Node ɗinsa (exit {{code}}).",
    missing:
      "Babu Node {{min}} ko sama da haka a Hermes ko a wannan kwamfutar, kuma Hermes ya kasa girka shi.",
  },
  report: {
    os: "{{name}} ({{arch}})",
    memory: "RAM: saura {{free}} GB cikin {{total}} GB",
    disk: "Faifai: saura {{free}} GB",
    service: "Sabis na bayan fage: {{manager}}",
    serviceNone:
      "Babu mai kula da sabis na bayan fage; Novogent zai yi aiki ne kawai idan terminal na buɗe",
    linger:
      "Sabis na {{user}} na tsayawa idan an fita daga asusun. Don Novogent ya ci gaba da aiki, ku gudanar da wannan sau ɗaya: sudo loginctl enable-linger {{user}}",
    container: "Ana aiki a cikin container",
    root: "Ana aiki a matsayin root. Asusun kwamfuta na yau da kullum ya fi aminci ga Bots.",
    tools: "An samu: {{tools}}",
    hermesNone: "Babu Hermes a wannan kwamfutar",
    hermesBroken: "ba ya aiki: {{error}}",
    hermesMethod: "an girka shi da {{method}} a {{dir}}",
    hermesOld: "ya fi {{min}} tsufa, Hermes mafi tsufa da Novogent ke aiki da shi",
    hermesNoClient: "wannan Hermes ba shi da gateway client na Node; ku sabunta shi",
    hermesDesktop: "An girka manhajar kwamfuta ta Hermes: {{path}}",
    hermesContainer: "Akwai container na Hermes da ke aiki: {{name}}",
    homeMissing: "{{path}} ba ya nan tukuna",
    home: "{{path}}",
    homeProfiles_one: "agent {{count}}: {{names}}",
    homeProfiles_other: "agents {{count}}: {{names}}",
    homeModel: "Model: {{model}} ({{provider}})",
    homeNoModel: "Ba a zaɓi model ba tukuna",
    homeGatewayUp: "Gateway na aiki (v{{version}})",
    homeGatewayDown: "Gateway ba ya aiki",
    homePluginOn: "Plugin ɗin Novogent na kunne ({{target}})",
    homePluginOff: "An haɗa plugin ɗin Novogent amma yana kashe ({{target}})",
    homeBotMode: "Akwai Bots na Novogent a ciki",
  },
  hermes: {
    title: "Hermes",
    looking: "Ana neman Hermes",
    shared:
      "An tsaya saboda canza Hermes na iya katse aiki a {{names}}. Ku duba waɗanda ke amfani da wannan Hermes kafin ku sabunta shi ko ku gyara matsalarsa.",
    unknown: "wani Hermes na wannan kwamfutar da ba a gane ba",
    found_one: "An sami Hermes guda ɗaya",
    found_other: "An sami Hermes guda {{count}}",
    oldQuestion: "Hermes {{version}} ya fi {{min}} tsufa. Me za a yi?",
    update: "Sabunta wannan Hermes",
    install: "Girka sabon Hermes da shirin girkawarsa na hukuma",
    stop: "Tsaya a nan",
    stopHint: "Ku girka Hermes da kanku, sannan ku sake gudanar da wannan",
    missingQuestion:
      "Babu Hermes da Novogent zai iya amfani da shi a wannan kwamfutar. A girka shi yanzu?",
    namedBroken:
      "Hermes ɗin da aka zaɓa wa Novogent ba ya aiki ({{bin}}: {{problem}}). Ba a canza komai ba. Ku gyara matsalar Hermes ɗin ko ku zaɓi wani, sannan ku sake gudanar da wannan.",
    namedNoClient:
      "Hermes ɗin da aka zaɓa wa Novogent ({{bin}}) ba shi da gateway client na Novogent. Ba a canza komai ba. Ku sabunta Hermes ɗin ko ku zaɓi wani, sannan ku sake gudanar da wannan.",
    stopped: "An tsaya. Ku girka Hermes ({{url}}), sannan ku sake gudanar da novogent onboard.",
    stopped_app:
      "An tsaya. Ku girka Hermes ({{url}}), sannan ku sake girka Novogent a wannan kwamfutar.",
    updating: "Hermes na sabunta kansa",
    updateFailed: "Sabunta Hermes ya ƙare da lambar {{code}}.",
    installing: "Ana gudanar da shirin girka Hermes ({{url}})",
    installFailed: "Shirin girka Hermes ya ƙare da lambar {{code}}.",
    installed: "An girka Hermes",
    notSettled:
      "An girka kuma an sabunta, amma har yanzu babu Hermes da Novogent zai iya amfani da shi. Ku duba novogent doctor.",
    notSettled_app:
      "An girka kuma an sabunta, amma har yanzu babu Hermes da Novogent zai iya amfani da shi. Ku duba “Duba wannan kwamfutar” a ƙarƙashin “Novogent na wannan kwamfutar” a menu.",
    preparing: "Ana shirya Hermes na wurin aikin",
    prepared: "Hermes ya shirya",
  },
  home: {
    title: "Foldojin Hermes",
    question: "A ina Bots na wurin aikin za su zauna?",
    separate: "A foldar Hermes tasu ta kansu (zaɓi mafi dacewa)",
    separateHint: "{{path}}; Hermes ɗinku zai zauna yadda yake",
    existing: "A cikin Hermes ɗinku",
    existingHint_one: "{{path}}; agent {{count}} da ke ciki zai zama Bot",
    existingHint_other: "{{path}}; agents {{count}} da ke ciki za su zama Bots",
    existingNew: "{{path}}, za a ƙirƙira ta yanzu",
    sharedGateway: "Gateway ɗin Hermes ɗinku na aiki; Novogent ma zai yi amfani da shi.",
  },
  workspace: {
    question: "Foldar fayilolin Bots da shirye-shiryensu",
    absolute: "Ku ba da cikakken adireshi: wanda ya fara da /, ko da harafin faifai a Windows.",
    inRepository:
      "{{repository}} git repository ne. Bots da ke aiki a cikinsa za su ɗauke shi a matsayin shirinsu.",
  },
  port: {
    invalid: "{{port}} ba lambar port ba ce (1 zuwa 65535).",
    moved: "Ana amfani da port {{from}}; Novogent zai yi amfani da {{to}}.",
    busy: "Wani shiri na amfani da port {{port}}.",
  },
  access: {
    question: "Ta yaya mutane za su shiga Novogent?",
    addressUsed: "Wani wurin aiki na amfani da wannan adireshin. Ku zaɓi wani adireshi dabam.",
    invalidHostname: "Ku ba da adireshi kamar novogent.example.com, ba tare da https:// ba.",
    local: {
      label: "Wannan kwamfutar kaɗai",
      hint: "http://localhost; kuna iya ƙara hanyar shiga daga wani wuri a kowane lokaci a Saituna > Shiga daga nesa, ko da novogent connect",
      hint_app:
        "http://localhost; kuna iya ƙara hanyar shiga daga wani wuri a kowane lokaci a ƙarƙashin “Novogent na wannan kwamfutar” a menu",
    },
    lan: {
      label: "Hanyar sadarwa ta gida",
      hint: "Wayoyin da ke kan hanyar sadarwa ɗaya za su buɗe {{address}}",
      none: "Wannan kwamfutar ba ta da adireshin hanyar sadarwa ta gida.",
      passkeys:
        "Burauza na karɓar mabuɗan shiga da sanarwa ne kawai a kan HTTPS ko localhost. A adireshin hanyar sadarwa ta gida, ku shiga da kalmar sirri.",
    },
    cloudflare: {
      label: "Cloudflare Tunnel (zaɓi mafi dacewa don shiga daga nesa)",
      hint: "Adireshin https na dindindin a domain ɗinku ba tare da buɗe port ba; ana buƙatar asusun Cloudflare da domain ɗin ke ciki",
      hostname: "Adireshi a domain ɗinku",
      downloading: "Ana sauke cloudflared",
      downloaded: "An sauke cloudflared",
      needsLogin:
        "Shiga Cloudflare na buƙatar burauza. Ku gudanar da novogent connect a terminal, ko ku zaɓi hanyar token (cloudflare-token).",
      loginNote:
        "Shafin Cloudflare zai buɗe a burauza: ku shiga, ku zaɓi domain, ku amince. Idan burauza ba ta buɗe ba, ku buɗe link ɗin da cloudflared ya nuna.",
      loginFailed: "Ba a kammala shiga Cloudflare ba.",
      downloadFailed: "An kasa sauke cloudflared.",
      creating: "Ana kafa tunnel",
      tunnelFailed: "An kasa kafa tunnel.",
      routing: "Ana haɗa adireshin da tunnel ɗin",
      recordExists:
        "An riga an haɗa {{host}} da wani wuri. A haɗa shi da wannan tunnel ɗin a maimakon haka?",
      routeFailed: "An kasa ƙirƙirar bayanin DNS.",
    },
    cloudflareToken: {
      label: "Cloudflare Tunnel da token",
      hint: "Ku ƙirƙiri tunnel a shafin gudanarwa na Cloudflare, ku manna token ɗinsa; ba a buƙatar burauza a nan",
      steps:
        "1. A shafin gudanarwa na Cloudflare: Zero Trust > Networks > Tunnels > Create a tunnel (Cloudflared).\n2. Ku ƙara public hostname, ku saita service ɗinsa zuwa {{service}}\n3. Ku kwafi token daga umarnin girkawa da aka nuna a can (dogon rubutun da ke bayan --token).",
      token: "Token na tunnel",
      invalid: "Wannan bai yi kama da token na tunnel ba.",
    },
    tailscale: {
      label: "Tailscale (hanyar sadarwa ta sirri)",
      ready: "Na’urorinku da ke kan tailnet za su buɗe https://{{name}}",
      stopped: "An girka Tailscale amma ba a haɗa shi ba. Ku fara gudanar da tailscale up.",
      missing: "Ba a girka Tailscale ba (tailscale.com/download).",
      serving: "Ana kunna adireshin tailnet",
      serveFailed:
        "tailscale serve bai yi nasara ba. Wataƙila sai an kunna HTTPS na tailnet a shafin gudanarwa na Tailscale. Idan babu sudo, Tailscale na buƙatar wannan sau ɗaya: sudo tailscale set --operator=$USER",
    },
    proxy: {
      address:
        "Adireshin IP na kwamfutar proxy (Novogent na karɓar bayanin masu ziyara daga gare ta kaɗai)",
      invalidAddress: "Ku ba da adireshin IP, kamar 192.168.1.10.",
      label: "Domain ɗina da reverse proxy",
      hint: "Caddy, nginx, Traefik ko wani proxy a gaban wannan kwamfutar",
      url: "Adireshin da mutane za su buɗe",
      invalid: "Ku ba da cikakken adireshi, kamar https://novogent.example.com.",
      remote:
        "Proxy ɗin na aiki a wata kwamfuta? Idan haka ne, Novogent zai karɓi haɗi daga hanyar sadarwa, ba daga wannan kwamfutar kaɗai ba.",
      snippet: "Saitunan proxy (an kuma ajiye su a {{folder}})",
    },
  },
  app: {
    installing: "Ana girka Novogent",
    installed: "An girka Novogent {{folder}}",
  },
  plugin: {
    enabling: "Ana kunna plugin ɗin Novogent a Hermes",
    enabled: "Plugin na kunne",
    keptFolder: "An bar foldar plugin yadda take",
    keptFolderNote:
      "Hermes na da foldar plugins/novogent tasa ta kansa, don haka an bar ta yadda take. Don amfani da plugin ɗin wannan sigar, ku cire foldar, sannan ku sake gudanar da wannan.",
    reloading: "Ana lodin sabon plugin a Hermes",
    reloaded_one: "Hermes na amfani da sabon plugin a Bot {{count}}",
    reloaded_other: "Hermes na amfani da sabon plugin a Bots {{count}}",
    noGateway: "Gateway ɗin Hermes ba ya aiki; zai loda sabon plugin idan ya fara",
    notReloaded: "Hermes ya ci gaba da tsohon plugin",
    reloadFailed:
      "Hermes zai ci gaba da tsohon plugin a {{bots}} har sai an sake kunna gateway ɗinsa (hermes gateway restart).",
    reloadFailed_app:
      "Hermes zai ci gaba da tsohon plugin a {{bots}} har sai an sake kunna gateway ɗinsa, misali idan an sake kunna wannan kwamfutar.",
  },
  gateway: {
    installing: "Ana kafa gateway ɗin Hermes a matsayin sabis",
    installed: "Sabis ɗin gateway na Hermes ya shirya",
    failed:
      "An kasa kafa sabis ɗin gateway na Hermes; server ɗin Novogent zai fara gateway idan yana buƙatarsa",
    stopping: "Ana tsayar da gateway ɗin Hermes na Bots na Novogent",
    stopped: "An tsayar da gateway ɗin Hermes",
    notStopped: "Gateway ɗin Hermes bai tsaya ba; Bots ɗinsa za su ci gaba da aiki har sai ya ƙare",
    checking: "Ana duba ko Novogent na haɗuwa da Hermes",
    reachable: "Novogent na haɗuwa da Hermes",
    unreachable: "Novogent ya kasa haɗuwa da Hermes",
    reasonTitle: "Saƙon Hermes",
    repairLater:
      "Bots ba za su iya amsawa ba sai Novogent ya haɗu da Hermes. Idan kun magance dalilin da ke sama, novogent repair zai duba haɗin ya gyara shi.",
    repairLater_app:
      "Bots ba za su iya amsawa ba sai Novogent ya haɗu da Hermes. Idan kun magance dalilin da ke sama, ku danna “Gyara matsalar haɗin Hermes” a ƙarƙashin “Novogent na wannan kwamfutar” a menu.",
  },
  service: {
    installing: "Ana kafa sabis na bayan fage",
    installed: "Sabis ya shirya ({{manager}})",
    starting: "Ana fara Novogent",
    started: "Novogent ya fara aiki",
    unavailable:
      "Wannan kwamfutar ba ta da mai kula da sabis na bayan fage; ku fara Novogent da kanku.",
    linger:
      "Sabis na {{user}} na tsayawa idan an fita daga asusun. Don Novogent ya ci gaba da aiki, ku gudanar da wannan sau ɗaya: sudo loginctl enable-linger {{user}}",
    lingerOn: "Novogent zai ci gaba da aiki bayan kun fita daga asusun",
    runYourself: "Ku fara Novogent da",
  },
  health: {
    waiting: "Ana jiran server ya amsa",
    up: "Server na amsawa (v{{version}})",
    timeout: "Server bai amsa ba cikin daƙiƙa 90",
    failed: "Novogent bai fara aiki ba.",
    logsTitle: "Ku duba dalili da",
  },
  done: {
    title: "Novogent ya shirya",
    open: "Ku buɗe {{url}}",
    addresses: "Yana amsawa a waɗannan ma:",
    ownerLink:
      "Ku ƙirƙiri asusun mai mallakar wurin aikin a wannan link ɗin; yana ɗauke da lambar kafawa:",
    ownerCode: "Lambar kafawa, idan kun rubuta adireshin da kanku: {{code}}",
    model: "Sannan manhajar za ta nemi asusun model, kuma Bot na farko na jiranku a hirarsa.",
    connectLater: "Don shiga daga waya ko daga wani wuri: novogent connect",
    outro: "An gama.",
  },
  onboard: {
    title: "Novogent {{version}}",
    again:
      "An riga an girka Novogent {{version}} a {{home}}. Bayanan wurin aikin za su zauna lafiya, abin da kuka zaɓa kaɗai zai canza.",
    applying: "Ana girkawa",
    stopped: "An tsayar da girkawar.",
  },
  doctor: {
    title: "Duba Novogent",
    noInstall: "Ba a girka Novogent a {{home}} ba tukuna (novogent onboard).",
    noInstall_app: "Ba a girka Novogent a {{home}} ba tukuna.",
    done: "An gama dubawa; ba a canza komai ba.",
  },
  status: {
    title: "Bayanan Novogent",
    version: "Siga {{version}} ({{root}})",
    address: "Adireshi: {{url}}",
    access: "Hanyar shiga: {{kind}}",
    workspace: "Foldar aiki: {{path}}",
    hermes: "Hermes: {{bin}}, foldarsa {{home}}",
    server: "Sabis ɗin server: {{state}}",
    tunnel: "Sabis ɗin tunnel: {{state}}",
    noService: "Babu sabis na bayan fage; da hannu ake farawa",
    up: "Yana amsawa (v{{version}})",
    down: "Ba ya amsawa",
    ownerLink: "Rajistar mai mallaka (kafin asusun farko): {{link}}",
    memory: "Ƙwaƙwalwa (Honcho): {{url}}, {{state}}",
    memoryUp: "na aiki",
    memoryDown: "an tsayar",
    memoryUnknown: "Docker ba ya amsawa",
    kinds: {
      local: "wannan kwamfutar kaɗai",
      lan: "hanyar sadarwa ta gida",
      cloudflare: "Cloudflare Tunnel",
      "cloudflare-token": "Cloudflare Tunnel da token",
      tailscale: "Tailscale",
      proxy: "domain na kanku da reverse proxy",
    },
  },
  manage: {
    notInstalled: "Ba a girka Novogent a {{home}} ba (novogent onboard).",
    notInstalled_app: "Ba a girka Novogent a {{home}} ba.",
    noService:
      "Wannan Novogent ba shi da sabis na bayan fage; ku gudanar da shi da novogent serve.",
    noService_app:
      "Wannan Novogent na aiki ba tare da sabis na bayan fage ba, don haka manhajar ba za ta iya fara shi ko ta tsayar da shi ba.",
    started: "An fara",
    stopped: "An tsayar",
    restarted: "An sake kunnawa",
    restartYourself: "Ku sake kunna novogent serve da ke aiki don amfani da sabuwar sigar.",
    restartYourself_app: "Ku sake kunna Novogent a inda yake aiki don amfani da sabuwar sigar.",
  },
  memory: {
    ask: "A kafa ƙwaƙwalwa a wannan kwamfutar? Novogent zai sauke Honcho, sabis ɗin ƙwaƙwalwa, a Docker yanzu, sannan ya fara shi idan kun zaɓi models na ƙwaƙwalwa a manhajar.",
    preparing: "Ana sauke Honcho na ƙwaƙwalwa (karon farko na ɗaukar ’yan mintuna)",
    prepared: "An sauke Honcho na ƙwaƙwalwa",
    turnOn:
      "Don kunna ƙwaƙwalwa, ku zaɓi models ɗinta a Saituna > Ƙwaƙwalwa a manhajar, sannan ku danna “Kafa ƙwaƙwalwa”.",
    elsewhere:
      "Ƙwaƙwalwa na aiki da Honcho. Novogent na kafa shi da kansa a Linux da macOS; a nan, ku je Saituna > Ƙwaƙwalwa a manhajar, ku haɗa Honcho da kuke gudanarwa.",
    docker: {
      missing:
        "Ƙwaƙwalwa na aiki da Honcho a Docker, kuma babu Docker a wannan kwamfutar. Ku girka Docker tare da Compose, sannan ku kafa ƙwaƙwalwa a Saituna > Ƙwaƙwalwa a manhajar.",
      stopped:
        "Ƙwaƙwalwa na aiki da Honcho a Docker, kuma Docker ba ya aiki. Ku fara Docker, sannan ku kafa ƙwaƙwalwa a Saituna > Ƙwaƙwalwa a manhajar.",
      denied:
        "Ƙwaƙwalwa na aiki da Honcho a Docker, kuma Docker ya ƙi wannan asusun kwamfutar. Ku ƙara asusun a rukunin docker, sannan ku kafa ƙwaƙwalwa a Saituna > Ƙwaƙwalwa a manhajar.",
    },
    problems: {
      unsupported: "Novogent na kafa Honcho na ƙwaƙwalwa da kansa a Linux da macOS kaɗai.",
      noDocker: "Babu Docker tare da Compose.",
      dockerStopped: "Docker ba ya aiki.",
      dockerDenied: "Docker ya ƙi wannan asusun kwamfutar.",
      portsBusy: "Wani shiri na amfani da ports na Honcho na ƙwaƙwalwa.",
      download:
        "An kasa sauke Honcho na ƙwaƙwalwa; ku sake gwadawa a Saituna > Ƙwaƙwalwa a manhajar.",
      start: "Honcho na ƙwaƙwalwa bai fara aiki ba.",
      timeout: "Honcho na ƙwaƙwalwa bai amsa a kan lokaci ba.",
      database: "An kasa karanta rumbun bayanan ƙwaƙwalwa ko rubuta wani abu a ciki.",
    },
    failed: "An kasa shirya Honcho na ƙwaƙwalwa; ku sake gwadawa a Saituna > Ƙwaƙwalwa a manhajar.",
    updating: "Ana sabunta Honcho na ƙwaƙwalwa",
    updated: "Honcho na ƙwaƙwalwa na kan sabuwar siga",
    updateFailed: "Ba a sabunta Honcho na ƙwaƙwalwa ba",
    updateFailedNote:
      "Honcho na ƙwaƙwalwa zai ci gaba da aiki da tsohuwar sigarsa. Ku tabbatar Docker na aiki, sannan ku sake sabuntawa.",
  },
  update: {
    title: "Ana sabunta Novogent",
    done: "An sabunta.",
    same: "Novogent {{version}} na aiki da wannan sigar tuni.",
    older:
      "Sigar da ke nan ita ce {{version}}, wadda ta fi {{installed}} da aka girka tsufa. Don komawa sigar baya, ku yi amfani da novogent rollback.",
    older_app:
      "Wannan manhajar na ɗauke da {{version}}, wadda ta fi {{installed}} da aka girka tsufa. Don komawa sigar baya, ku danna “Koma sigar baya” a ƙarƙashin “Novogent na wannan kwamfutar” a menu.",
    busy: "Ana cikin yin kwafin ajiya ko dawo da bayanai. Ku sabunta idan an gama.",
    checkTitle: "Ana gwada sabuntawa zuwa Novogent {{version}}",
    checkInstalled: "An girka fayilolin sabuwar sigar lafiya",
    checkBefore: "Kafin ku sabunta",
    checkOneWay:
      "Wannan sabuntawar za ta ba Bots sababbin ID, kuma idan ta yi nasara, novogent rollback ba zai iya warware ta ba. Ku fara yin kwafin faifan wannan kwamfutar.",
    checkHermes:
      "Sabuntawar za ta kuma kai Hermes sabuwar sigarsa, kuma ba za a iya janye hakan ba.",
    checkUntried:
      "Wannan gwajin ba zai iya nuna ko sabuwar sigar za ta fara aiki ba. Idan ba ta fara ba, za a dawo da wannan sigar.",
    checkDone:
      "Sabuntawar ta yi nasara a kan kwafin bayananku. Babu abin da ya canza: Novogent {{version}} ya ci gaba da aiki. Don girka ta, ku gudanar da novogent update.",
    checkFailed:
      "Da an yi sabuntawar, a nan za ta tsaya. Babu abin da ya canza: Novogent {{version}} ya ci gaba da aiki.",
    diskFilled:
      "Faifan ya cika yayin da ake ajiye rumbun bayanan ƙwaƙwalwa. Ku ɗan rage abin da ke faifan, sannan ku sake sabuntawa.",
    noRoom: "Sabuntawar na buƙatar {{needed}} na sararin faifai, amma saura {{free}}.",
    hermesNeeded:
      "Wannan sigar na buƙatar Hermes {{min}} ko sama da haka, amma {{version}} aka girka. Za a sabunta Hermes bayan an gwada sabuwar sigar a kan kwafin bayananku.",
    hermesOld:
      "Hermes na kan {{version}} har yanzu, kuma wannan sigar Novogent na buƙatar {{min}} ko sama da haka. Ba a canza Novogent ba. Ku sabunta Hermes, sannan ku sake sabunta Novogent.",
    hermesUntested:
      "Ba a gwada wannan sigar Novogent da Hermes {{version}} ba tukuna; sigar ƙarshe da aka gwada ita ce {{tested}}. Saituna > Server zai nuna idan wani ɓangare na Novogent ya sami matsala.",
    stopping: "Ana tsayar da server",
    stopped: "An tsayar da server",
    saving: "Ana ajiye rumbun bayanai yadda yake",
    saved: "An ajiye rumbun bayanai a {{file}}",
    savingMemory: "Ana ajiye rumbun bayanan ƙwaƙwalwa",
    memorySaved: "An ajiye rumbun bayanan ƙwaƙwalwa a {{file}}",
    memoryNotSaved:
      "An kasa ajiye rumbun bayanan ƙwaƙwalwa, don haka ƙwaƙwalwa za ta zauna a sigarta ta yanzu a wannan karon.",
    memoryKept:
      "Ƙwaƙwalwa za ta zauna a sigarta ta yanzu, saboda an kasa fara ajiye rumbun bayananta.",
    trying: "Ana gwada canje-canjen rumbun bayanai na sabuwar sigar a kan kwafi",
    tried_one: "Canjin rumbun bayanai {{count}} ya shiga lafiya",
    tried_other: "Canje-canjen rumbun bayanai {{count}} sun shiga lafiya",
    noChanges: "Wannan sigar ba ta canza komai a rumbun bayanai",
    transferring: "Ana tantance Bots da bayanan wurin aikin",
    transferred: "An tantance bayanan wurin aikin da haɗin Bots",
    incompatible:
      "Wannan sigar ba za ta iya buɗe duk wuraren aikin ba. Ku zaɓi sigar da za ta iya.",
    protected:
      "Akwai ƙarin wuraren aiki a wannan Novogent. Ku cire shi ba tare da goge bayanansu ba.",
    savedTransfer:
      "Akwai tsohon rumbun bayanai na wannan sigar. An bar fayilolin dawo da bayanansa yadda suke.",
    uncertain:
      "An kasa tantance wasu bayanai. Ku yi amfani da Hermes, tarihin Bots da wurin aiki na asali.",
    unverified: {
      home: "{{subject}} ba shi ne aka kafa wannan Novogent da shi ba. Ku mayar da foldar Hermes, link ɗin plugin da wurin aiki na asali, sannan ku sake sabuntawa.",
      renamed:
        "Bot {{subject}} na da wani suna a da, don haka ba za a iya bambanta tsofaffin bayanansa da na wani Bot ba.",
      older:
        "{{subject}} ya fi Bot mai wannan sunan daɗewa, don haka yana iya zama na wani Bot na da. Foldar Hermes da aka kwafa ko aka dawo da ita ma na iya bayyana kamar ta fi bayananta sabunta.",
      history:
        "Ayyukan da aka rubuta wa Bot {{subject}} na cikin tarihin wani Bot, don haka suna iya zama nasa.",
      folder: "{{subject}} link ne. Ku sa ainihin foldar a wurin, sannan ku sake sabuntawa.",
      database: "Rumbun bayanan ba na wata sigar da aka fitar ba ne ({{subject}}).",
      record: "An kasa karanta wannan bayanin: {{subject}}.",
      changed: "An sami canji a {{subject}} yayin da ake sabuntawa. Ku sake sabuntawa.",
    },
    deletedBots: "An ajiye bayanai da fayilolin Bots da aka goge a ƙarƙashin ID nasu: {{names}}.",
    severalPeople:
      "Yanzu kowa na da hirarrakinsa. Hirarrakin da aka yi zuwa yanzu na hannun mai mallaka na farko, kuma kowane asusu na iya yin hira da kowane Bot ya ba shi aiki. Kuna iya canza wannan a Saituna > Mutane.",
    unclaimed_one:
      "Ba a san wanda ya saita aikin kullum ko kati {{count}} ba, don haka karatu kawai yake yi a yanzu. Ku buɗe shi ku ajiye don ya yi aiki a madadinku.",
    unclaimed_other:
      "Ba a san wanda ya saita ayyukan kullum da katuna {{count}} ba, don haka karatu kawai suke yi a yanzu. Ku buɗe kowanne ku ajiye don ya yi aiki a madadinku.",
    trialFailed: "Canje-canjen rumbun bayanai na sabuwar sigar ba su yi nasara a kan kwafin ba",
    stoppedBy: "Abin da ya tsayar da sabuntawar",
    unchanged:
      "Babu abin da ya canza: Novogent {{version}} ya sake fara aiki da bayanansa yadda suke.",
    stillDown:
      "Babu abin da ya canza, amma Novogent {{version}} bai amsa ba da aka sake kunna shi. Ku duba dalili da novogent logs.",
    stillDown_app:
      "Babu abin da ya canza, amma Novogent {{version}} bai amsa ba da aka sake kunna shi. Ku duba dalili a “Log ɗin server” a ƙarƙashin “Novogent na wannan kwamfutar” a menu.",
    waiting: "Ana jiran Novogent {{version}} ya amsa",
    noAnswer: "Novogent {{version}} bai amsa ba",
    didNotStart: "Novogent {{version}} bai fara aiki ba.",
    serverOutput: "Saƙonnin ƙarshe na server:",
    reverting: "Ana komawa {{version}}, da rumbun bayanai yadda yake kafin sabuntawar",
    reverted:
      "Novogent {{version}} ya sake fara aiki, da bayanansa yadda suke kafin sabuntawar. Ba a yi sabuntawar ba.",
    revertFailed:
      "Novogent {{version}} ma bai fara aiki ba. Rumbun bayanai na kafin sabuntawar yana a {{file}}. Ku duba dalili da novogent logs.",
    revertFailed_app:
      "Novogent {{version}} ma bai fara aiki ba. Rumbun bayanai na kafin sabuntawar yana a {{file}}. Ku duba dalili a “Log ɗin server” a ƙarƙashin “Novogent na wannan kwamfutar” a menu.",
    cannotRevert: "Babu wata sigar baya da za a koma. Ku duba dalili da novogent logs.",
    cannotRevert_app:
      "Babu wata sigar baya da za a koma. Ku duba dalili a “Log ɗin server” a ƙarƙashin “Novogent na wannan kwamfutar” a menu.",
  },
  connect: {
    title: "Yadda mutane ke shiga Novogent",
    address: "Sabon adireshin",
    done: "Yanzu ana shiga Novogent a {{url}}.",
  },
  quick: {
    starting: "Ana buɗe adireshin wucin gadi",
    ready: "Adireshin wucin gadi (har sai an danna Ctrl+C)",
    temporary:
      "Duk mai wannan adireshin zai iya buɗe shafin shiga. Yana canzawa duk lokacin da aka sake gudanar da umarnin; idan kuna son na dindindin, ku yi amfani da novogent connect.",
    closed: "An rufe adireshin wucin gadi.",
  },
  backup: {
    title: "Ana yin kwafin ajiyar Novogent",
    off: "Kwafin ajiya ba shi da mabuɗin dawo da bayanai tukuna. Ku kunna shi a Saituna > Kwafin ajiya a manhajar; sau ɗaya kawai ake nuna mabuɗin.",
    steps: {
      hermes:
        "Ana yin kwafin ajiyar Hermes: kowane Bot, hirarrakinsa, ƙwaƙwalwarsa, ƙwarewarsa, ayyukan kullum da bayanan shiga",
      database: "Ana yin kwafin ajiyar rumbun bayanan Novogent da bayanan sirrinsa",
      memory: "Ana yin kwafin ajiyar rumbun bayanan ƙwaƙwalwa",
      archive: "Ana ɓoye kwafin ajiyar da sirri ta mabuɗin dawo da bayanai, har da foldar aiki",
      folder: "Ana kwafa shi zuwa foldar kwafin ajiya",
      s3: "Ana ɗora shi a ma’ajiya",
    },
    problems: {
      off: "Kwafin ajiya ba shi da mabuɗin dawo da bayanai tukuna.",
      notInstalled: "Ba a girka Novogent a nan ba.",
      busy: "Ana cikin yin wani kwafin ajiya ko dawo da bayanai.",
      hermes: "Hermes ya kasa yin kwafin ajiyar kansa.",
      database: "An kasa karanta rumbun bayanan Novogent.",
      archive: "An kasa rubuta fayil ɗin kwafin ajiyar. Ku duba sararin faifan da ya rage.",
    },
    done: "An yi kwafin ajiya: {{file}} ({{size}})",
    missingMachines:
      "Bayanan Hermes ɗaya ko fiye ba su shiga wannan kwafin ajiyar ba. Ku duba haɗinsu a Saituna > Server, sannan ku sake yin kwafin ajiya.",
    missingMemory:
      "Rumbun bayanan ƙwaƙwalwa bai shiga wannan kwafin ajiyar ba: Honcho ɗinta ba ya aiki a lokacin.",
    missingHermesFiles: "Hermes ya bar wasu fayiloli a ɓangarensa; sauran na cikin kwafin ajiyar.",
    folderFailed: "An kasa kwafawa zuwa foldar kwafin ajiya.",
    s3Failed: "An kasa ɗorawa a ma’ajiya.",
  },
  restore: {
    title: "Ana dawo da kwafin ajiya",
    noFile: "Babu fayil a {{file}}.",
    askKey: "Mabuɗin dawo da bayanai na kwafin ajiyar",
    notAKey: "Mabuɗin dawo da bayanai na farawa da AGE-SECRET-KEY-PQ-1.",
    fetching: "Ana sauke kwafin ajiyar daga ma’ajiya",
    opening: "Ana buɗe kwafin ajiyar",
    opened: "An buɗe kwafin ajiyar {{date}}",
    wrongKey: "Wannan mabuɗin bai buɗe kwafin ajiyar ba.",
    notABackup: "Wannan fayil ɗin ba kwafin ajiyar Novogent ba ne, ko kuma ya lalace.",
    summaryTitle: "Abin da ke cikin kwafin ajiyar",
    summary: "An yi shi a {{date}} da Novogent {{novogent}} da Hermes {{hermes}}.",
    summaryMemory: "Akwai rumbun bayanan ƙwaƙwalwa a ciki.",
    summaryNoMemory: "Babu rumbun bayanan ƙwaƙwalwa a ciki.",
    undoPoint: "Ana fara yin kwafin ajiyar wannan Novogent, don a iya warware aikin",
    undoPointMade: "An yi kwafin ajiyar wannan Novogent a {{file}}",
    stopping: "Ana tsayar da Novogent da Bots ɗinsa",
    steps: {
      hermes: "Ana dawo da Hermes: kowane Bot, hirarrakinsa, ƙwaƙwalwarsa da bayanan shiga",
      database: "Ana dawo da rumbun bayanan Novogent da bayanin sirrinsa",
      workspace: "Ana dawo da foldar aiki",
      memory: "Ana dawo da rumbun bayanan ƙwaƙwalwa da fara Honcho ɗinta",
    },
    hermesNote: "Hermes ya bar wasu fayiloli:",
    hermesRefused:
      "Hermes ya ƙi kwafin ajiyar, bai dawo da komai ba. Wannan Novogent bai canza ba.",
    unchanged: "Novogent ya sake fara aiki yadda yake.",
    startYourself: "Ku sake fara Novogent: babu sabis da zai fara shi.",
    workspaceAside: "Foldar aiki da ke nan a da yanzu ita ce {{folder}}.",
    memoryFailed:
      "An kasa dawo da Honcho na ƙwaƙwalwa: {{problem}} Bots ba za su iya amfani da ƙwaƙwalwa ba sai ya sake aiki.",
    done: "An dawo da bayanai. Don warwarewa, ku dawo da {{file}} da mabuɗin dawo da bayanai da kuka yi amfani da shi.",
    failed: "Aikin dawo da bayanai ya tsaya kafin ya ƙare.",
    undo: "An dawo da wani ɓangare na kwafin ajiyar. Don komawa yadda yake a da, ku dawo da {{file}} da mabuɗin dawo da bayanai da kuka yi amfani da shi.",
  },
  rollback: {
    incompatible:
      "Wannan sigar ba za ta iya karanta ID na Bots na wurin aikin ba. Ku dawo da sigar baya tare da rumbun bayananta da foldojin aikinta.",
    none: "Babu wata sigar baya da za a koma.",
    done: "An koma {{folder}}.",
  },
  repair: {
    title: "Ana gyara matsalar haɗin Novogent da Hermes",
    noVersion: "Babu sigar da za a gyara a nan; ku gudanar da novogent onboard don sake girkawa.",
    noVersion_app:
      "Babu sigar da za a gyara a nan; don sake girkawa, ku danna “Sake girkawa” a ƙarƙashin “Novogent na wannan kwamfutar” a menu.",
    moved: "Yanzu Novogent na amfani da Hermes daga {{to}} (a da daga {{from}} ne)",
    gateway: "Ana sabunta sabis ɗin gateway na Hermes",
    gatewayStarted: "An sabunta sabis ɗin gateway na Hermes kuma yana aiki",
    gatewayFailed: "Sabis ɗin gateway na Hermes bai fara aiki ba",
    noGatewayService:
      "Babu sabis ɗin gateway a wannan foldar Hermes; server ɗin Novogent ne ke fara gateway",
    done: "An gyara: Novogent na haɗuwa da Hermes.",
    notDone: "Har yanzu Novogent ya kasa haɗuwa da Hermes; saƙon Hermes da ke sama ya faɗi dalili.",
    stopped: "An tsayar da gyaran.",
  },
  uninstall: {
    purgeQuestion:
      "A goge {{home}} tare da rumbun bayanan wurin aikin, bayanin sirrinsa da foldar Hermes ta Novogent? Ba za a iya warware wannan ba.",
    keptData:
      "An cire. Bayanan wurin aikin suna nan a {{home}}; novogent onboard zai sake nemo su.",
    keptData_app:
      "An cire. Bayanan wurin aikin suna nan a {{home}}; idan kun sake girka Novogent a wannan kwamfutar, zai nemo su.",
    purged: "An cire shi da duk bayanansa.",
  },
};
