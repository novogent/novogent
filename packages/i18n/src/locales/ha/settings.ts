import type { Translated } from "../../translation";

export const settings: Translated = {
  title: "Saituna",
  loadError:
    "Yanzu ba za a iya haɗuwa da server ba. Ku tabbatar yana aiki, sannan ku sake gwadawa.",
  hermesOffline:
    "Yanzu ba za a iya haɗuwa da Hermes ba. Ku tabbatar yana aiki, sannan ku sake gwadawa.",
  repair: {
    intro:
      "Gyaran zai sake nemo Hermes, ya sabunta sabis ɗin gateway ɗinsa ya kuma duba haɗin. Bayanan wurin aikinku ba za su canza ba.",
    start: "Gyara matsalar haɗi",
    running: "Ana gyarawa…",
    reason: "Saƙon Hermes",
    done: "An gyara. Novogent ya sake haɗuwa da Hermes.",
    restarting: "An gyara. Ana sake kunna Novogent don ya fara amfani da shi…",
    notDone:
      "Har yanzu Novogent ya kasa haɗuwa da Hermes. Matakan ƙarshe da ke sama sun nuna dalili.",
    failed: "Gyaran ya tsaya kafin ya ƙare. Ku sake gwadawa.",
    notInstalled: "Ba a girka wannan server ta hanyar da Novogent zai iya gyara shi ba.",
  },
  readOnly: "Wanda ya kafa Novogent ne kaɗai zai iya canza wannan.",
  mainBot: {
    fallback: "Babban Bot ɗinku",
  },
  sections: {
    label: "Sassan saituna",
    setup: "Kafawa",
    account: "Asusu",
    company: "Wurin aiki",
    models: "Models",
    notifications: "Sanarwa",
    security: "Tsaro",
    remoteAccess: "Shiga daga nesa",
    backups: "Kwafin ajiya",
    memory: "Ƙwaƙwalwa",
    server: "Server",
    about: "Game da Novogent",
  },
  frame: {
    person: "{{name}}, {{title}}",
    line: "{{company}} · {{person}}",
  },
  index: {
    titleEmail: "{{title}} · {{email}}",
    companyAndBots: "Wurin aiki da Bots",
    access: "Shiga da tsaro",
    services_one: "Sabis {{count}}",
    services_other: "Sabis {{count}}",
    quiet: "Shiru {{start}} zuwa {{end}}",
    devices_one: "Na’ura {{count}}",
    devices_other: "Na’urori {{count}}",
    version: "Siga {{version}}",
    serverHealthy: "Komai lafiya",
    serverDegraded: "Ana buƙatar dubawa",
    serverUnreachable: "An kasa haɗuwa da Hermes",
  },
  account: {
    title: "Asusu",
    intro: "Mutanen wannan wurin aiki suna ganin sunanku da hotonku.",
  },
  company: {
    title: "Wurin aiki",
    intro: "Kowa a wannan wurin aiki na ganin suna, launi da tambari iri ɗaya.",
    name: "Suna",
    nameHint: "Yana bayyana kusa da alamar wurin aiki, a menu da kuma shafin Wurin aiki.",
    nameFailed: "Ba a ajiye sunan ba. Ku sake gwadawa.",
    saveName: "Ajiye suna",
    timeZone: "Yankin lokaci",
    timeZoneNote:
      "Sababbin ayyukan kullum da rahotannin mako za su bi wannan agogon. Ayyukan kullum da kuke da su za su ci gaba da bin nasu.",
    timeZoneFailed: "Ba a ajiye yankin lokaci ba. Ku sake gwadawa.",
    contents: "A wannan wurin aiki",
    teams: "Tawagogi",
    budget: "Kasafin kuɗi",
    monthlyLimit: "Iyakar wata",
    noLimit: "Babu",
    spent: "An kashe a wannan watan",
    spentShare: "{{spent}} · {{share}}%",
  },
  rows: {
    models: "Models",
    modelsNone: "Babu tukuna",
    bots: "Bots",
    people: "Mutane",
    transfer: "Ƙaura da miƙawa",
    server: "Server",
    remoteAccess: "Shiga daga nesa",
    backups: "Kwafin ajiya",
    backupsOn: "A kunne",
    backupsOff: "A kashe",
    security: "Shiga da tsaro",
    changes: "Tarihin canje-canje",
    about: "Game da Novogent",
  },
  chat: {
    title: "Hira",
    steps: "Nuna matakai yayin da Bot ke aiki",
    stepsNote: "Idan a kashe yake, mataki na ƙarshe kawai zai bayyana. Ku taɓa shi don ganin duka.",
    lookout: "Bayanan gefe yayin da Bot ke aiki",
    lookoutNote:
      "Bayan Bot ya gama muku dogon aiki, za a ɗan duba hirar a nuna muku abu ɗaya da bai kamata ku rasa ba, idan akwai. Ana yin hakan da model ɗin Bot ɗin.",
  },
  appearance: {
    title: "Kamanni",
    theme: "Jigo",
    system: "Na na’ura",
    light: "Mai haske",
    dark: "Mai duhu",
    sample: "A",
    textSize: "Girman rubutu",
    small: "Ƙaramin rubutu",
    default: "Girman rubutu na asali",
    large: "Babban rubutu",
    larger: "Rubutu mai girma sosai",
    largest: "Rubutu mafi girma",
    note: "Ana ajiye kamannin a asusunku, don haka zai zama iri ɗaya a kowace na’urar da kuka shiga.",
    companyColour: "Launin wurin aiki",
    companyColourNote:
      "Alamar da ke saman menu tana ɗaukar wannan launin ga kowa. Ku zaɓi launin da zai taimaka muku bambanta wuraren aikinku.",
    companyColourFailed: "Launin bai canza ba. Ku sake gwadawa.",
    companyLogo: "Tambarin wurin aiki",
    companyLogoNote:
      "Kowa na ganin wannan tambarin a hagun sikirin mai faɗi, a tab ɗin burauza da kuma jerin wuraren aiki na manhajar kwamfuta.",
    companyLogoFailed: "Tambarin bai canza ba. Ku sake gwadawa.",
  },
  picture: {
    choose: "Zaɓi hoto",
    change: "Canza",
    remove: "Cire",
    unreadable:
      "Novogent ya kasa karanta wannan fayil ɗin a matsayin hoto. Ku zaɓi PNG, JPEG, WebP ko SVG.",
  },
  profile: {
    title: "Bayananku",
    picture: "Hotonku",
    pictureNote: "Kowa a wannan wurin aiki na ganinsa kusa da sunanku.",
    pictureFailed: "Hoton bai canza ba. Ku sake gwadawa.",
    name: "Suna",
    nameHint: "Sunan da mutane ke gani a wannan wurin aiki.",
    nameEmpty: "Ku rubuta suna.",
    nameFailed: "Sunan bai canza ba. Ku sake gwadawa.",
    save: "Ajiye",
    email: "Imel",
  },
  language: {
    title: "Harshe",
    beta: "{{name}} (beta)",
  },
  timeZone: {
    title: "Yankin lokaci",
    note: "Da wannan agogon ake nuna lokaci da saita shi.",
    device: "Na atomatik ({{zone}})",
    server: "Agogon server",
    company: "Agogon wurin aiki",
  },
  signOut: "Fita",
  signingOut: "Ana fita…",
  signOutFailed: "An kasa fita. Ku duba intanet, sannan ku sake gwadawa.",
  backups: {
    title: "Kwafin ajiya",
    intro:
      "Novogent na yin kwafin ajiya na bayanan wurin aiki, asusai, foldar aiki da ƙwaƙwalwa bisa jadawalinku. Yana kuma haɗawa da Bots, tattaunawa da ayyukan kullum na kowace kwamfuta da aka haɗa.",
    unavailable:
      "Wannan server na aiki ba tare da foldar girkawa ba, don haka ba ya yin kwafin ajiya. Ku yi kwafin ajiya na foldar bayanai a inda yake aiki.",
    unavailableRestore:
      "Don komawa yanayin baya, ku tsayar da container, ku dawo da volume na bayanansa daga kwafin ajiyar da dandalin da ke gudanar da shi (Docker, Coolify) ke riƙewa, sannan ku sake kunna shi.",
    off: {
      title: "Yi kwafin ajiya na wurin aiki bisa jadawali",
      body: "Ana ɓoye kowane kwafi da sirri ta mabuɗin dawo da bayanai da ku kaɗai kuke riƙe da shi. Idan babu mabuɗin, ba wanda zai iya buɗe kwafin, har da Novogent.",
      start: "Kunna kwafin ajiya",
    },
    key: {
      title: "Mabuɗinku na dawo da bayanai",
      body: "Ku ajiye shi a manhajar kalmomin sirri, ko ku buga shi a takarda ku ajiye a wuri mai tsaro. Yana buɗe duk kwafin ajiyar da za a yi daga yanzu. Novogent ba ya ajiye shi, kuma ba zai iya sake nuna shi ba.",
      replacing:
        "Tsohon mabuɗi ne kaɗai zai ci gaba da buɗe kwafin da aka yi a baya. Ku riƙe shi har sai an goge su duka.",
      copy: "Kwafa",
      copied: "An kwafa",
      save: "Ajiye a fayil",
      fileName: "novogent-mabudin-dawo-da-bayanai.txt",
      fileText:
        "# Mabuɗin dawo da bayanai na Novogent\n# Yana buɗe kwafin ajiyar da aka yi da shi: novogent restore --key-file <wannan fayil>, ko age -d -i <wannan fayil>.\n{{key}}\n",
      saved: "Na ajiye mabuɗin dawo da bayanai",
      turnOn: "Kunna kwafin ajiya",
      useNew: "Yi amfani da sabon mabuɗi",
      failed: "An kasa ƙirƙirar mabuɗi. Ku sake gwadawa.",
    },
    status: {
      title: "Yanayi",
      last: "Kwafi na ƙarshe",
      never: "Babu tukuna",
      next: "Kwafi na gaba",
      soon: "Nan da ’yan mintuna",
      running: "Ana yin kwafin ajiya",
      now: "Yi kwafin ajiya yanzu",
      failed: "An kasa yin kwafi na ƙarshe",
    },
    steps: {
      hermes: "Ana yin kwafin Bots",
      database: "Ana yin kwafin bayanan Novogent",
      memory: "Ana yin kwafin ƙwaƙwalwa",
      archive: "Ana ɓoye kwafin da sirri",
      folder: "Ana kwafa zuwa folda",
      s3: "Ana ɗorawa zuwa ma’ajiya",
    },
    problems: {
      off: "Babu mabuɗin dawo da bayanai na kwafin ajiya tukuna.",
      notInstalled: "Wannan server ba ya yin kwafin ajiya.",
      busy: "Ana cikin yin wani kwafin ajiya ko dawo da bayanai. Ku sake gwadawa idan an gama.",
      hermes: "Hermes ya kasa yin kwafin ajiyarsa. Ku tabbatar yana aiki, sannan ku sake gwadawa.",
      database: "An kasa karanta bayanan Novogent.",
      archive: "An kasa rubuta kwafin. Ku duba sararin faifai da ya rage a server.",
    },
    missingMachines:
      "Kwafi na ƙarshe bai ƙunshi bayanan kwamfuta ɗaya ko fiye da aka haɗa ba. Ku sake haɗa su, ku yi sabon kwafi kafin ku dawo da wurin aiki.",
    missingMemory:
      "Rumbun bayanan ƙwaƙwalwa ba ya cikin kwafi na ƙarshe, saboda sabis ɗin ƙwaƙwalwa ba ya aiki a lokacin. Ku duba shi a Saituna > Ƙwaƙwalwa.",
    missingHermesFiles:
      "Hermes ya bar ’yan fayiloli a wajen kwafi na ƙarshe. Sauran duk suna ciki.",
    folderFailed: "Kwafi na ƙarshe bai shiga foldar ba.",
    s3Failed: "Kwafi na ƙarshe bai shiga ma’ajiyar ba.",
    kept: {
      title: "A server",
      footer_one: "Suna cikin {{location}} a server. Kowane wuri na riƙe sabo guda {{count}}.",
      footer_other: "Suna cikin {{location}} a server. Kowane wuri na riƙe sababbi guda {{count}}.",
      incomplete: "Kwafi da bai cika ba",
      memory: "tare da ƙwaƙwalwa",
      beforeRestore: "an yi shi kafin dawo da bayanai",
      download: "Sauke kwafin ajiya na {{date}}",
      none: "Kwafi na farko zai bayyana a nan idan an gama shi.",
    },
    schedule: {
      title: "Lokaci",
      shortcuts: "Zaɓuɓɓuka na shirye",
      nightly: "Kowane dare da ƙarfe 04:00",
      sixHours: "Duk bayan awa 6",
      hourly: "Kowace awa",
      weekly: "Kowace Lahadi da ƙarfe 04:00",
      label: "Jadawalin cron",
      hint: "Minti, awa, ranar wata, wata da ranar mako, bisa agogon server ({{zone}}).",
      next: "Na gaba: {{runs}}.",
      invalid:
        "Wannan jadawalin ba zai yi aiki ba. Ku rubuta ɓangarori biyar, misali 0 4 * * * don kowane dare da ƙarfe 04:00.",
      save: "Ajiye",
      footer:
        "Idan lokacin kwafi ya wuce yayin da server ke kashe, za a yi shi da zarar ya dawo. Da “Yi kwafin ajiya yanzu” kuna iya yin kwafi a kowane lokaci.",
    },
    keep: {
      title: "Abin da za a riƙe",
      label: "Yawan kwafin da kowane wuri ke riƙewa",
      roomLabel: "Iyakar sararin da za su ci a kowane wuri (GB)",
      roomHint:
        "Ku bar shi babu komai idan ba ku son iyaka. Ana fara goge mafi tsufa, amma kwafi na ƙarshe zai zauna ko da girmansa ya wuce iyakar.",
      roomInvalid: "Ku rubuta cikakkiyar lamba ta GB, ko ku bar shi babu komai.",
      hint: "Ana goge mafi tsufa idan an yi sabo.",
      invalid: "Ku rubuta cikakkiyar lamba daga 1 zuwa {{max}}.",
      save: "Ajiye",
    },
    folder: {
      title: "Kwafa zuwa folda",
      footer:
        "Folda ce a kwamfutar server, misali a wani faifai dabam ko wadda wata manhaja ke ɗorawa zuwa intanet. Ana kwafa kowane kwafin ajiya zuwa can ma.",
      label: "Folda",
      hint: "Cikakkiyar hanyar foldar da ke akwai, misali /mnt/backup/novogent",
      none: "Babu",
      save: "Ajiye",
      remove: "Daina kwafawa",
      unwritable:
        "Novogent ba ya iya rubutu a wannan foldar. Ku tabbatar tana nan, kuma server na da izinin rubutu a cikinta.",
    },
    s3: {
      title: "Kwafa zuwa ma’ajiyar S3",
      footer:
        "Amazon S3, Cloudflare R2, Backblaze B2 ko kowace ma’ajiya mai API na S3. Ana ɗora kowane kwafi zuwa can ma, a ɓoye da sirri.",
      endpoint: "Endpoint",
      endpointHint:
        "Misali https://<account>.r2.cloudflarestorage.com ko https://s3.eu-central-1.amazonaws.com",
      region: "Yanki",
      regionHint: "auto idan Cloudflare R2 ne",
      bucket: "Bucket",
      prefix: "Folda a cikin bucket",
      prefixHint: "Ba dole ba, tana ƙarewa da /, misali novogent/",
      accessKeyId: "Access key ID",
      secretAccessKey: "Secret access key",
      secretKept: "Ku bar shi babu komai don riƙe wanda aka ajiye",
      save: "Duba a ajiye",
      remove: "Daina ɗorawa",
      refused: "Ma’ajiyar ta ƙi mabuɗan ({{code}}). Ku duba bucket ɗin da izinin mabuɗin.",
      unreachable: "An kasa haɗuwa da ma’ajiyar. Ku duba endpoint ɗin.",
      needsSecret: "Ku shigar da secret access key.",
    },
    recovery: {
      title: "Mabuɗin dawo da bayanai",
      newKey: "Ƙirƙiri sabon mabuɗin dawo da bayanai",
      newKeyHint: "Idan akwai yiwuwar wani ya ga na yanzu",
    },
    turnOff: "Kashe kwafin ajiya",
    restore: {
      title: "Dawo da bayanai",
      footer:
        "Da farko Novogent zai yi kwafin ajiya na wannan server, don ku iya warware aikin. Dawo da kwafi na maye gurbin bayanan wurin aiki kuma yana fitar da kowa. Bot da aka karɓe daga hannun wani bayan kwafin ba zai koma hannunsa ba. A sabuwar kwamfuta, da farko masu mallaka ne kaɗai za su riƙe Bots ɗinsu. Idan kuka danna “Warware” a ƙarƙashin “Canje-canjen tsarin na baya-bayan nan” a shafin Tsarin tawaga, kowa zai sake samun nasa a lokaci ɗaya.",
      pairing:
        "A kowace kwamfuta da aka haɗa, ku buɗe manhajar Novogent ta kwamfuta. Ku yi amfani da fayil ɗin wannan kwamfutar daga kwafin da aka dawo da shi, tare da sabuwar lambar haɗawa daga wurin aikin.",
      start: "Dawo da kwafin ajiya",
      startHint: "Daga server, folda, ma’ajiya ko fayil a wannan na’urar",
      noService: {
        title: "Wannan server ba ya iya sake kunna kansa",
        body: "Novogent na tsayawa kafin a dawo da kwafi, amma a nan babu sabis da zai sake kunna shi. Ku gudanar da novogent restore tare da fayil ɗin kwafin a kwamfutar server.",
      },
      last: "An dawo da bayanai",
      stages: {
        fetching: "Ana sauke kwafin daga ma’ajiya",
        opening: "Ana buɗe kwafin",
        undoPoint: "Ana yin kwafin abin da ke nan yanzu, don a iya warware aikin",
        stopping: "Ana tsayar da Novogent da Bots ɗinsa",
        hermes: "Ana dawo da Bots",
        database: "Ana dawo da bayanan Novogent",
        workspace: "Ana dawo da foldar aiki",
        memory: "Ana dawo da ƙwaƙwalwa",
        starting: "Ana sake kunna Novogent",
      },
      restarting:
        "An tsayar da Novogent yayin da ake dawo da kwafin. Wannan shafin zai ci gaba da kansa idan ya dawo.",
      done: "An dawo da wannan server daga kwafin ajiya na {{date}}.",
      undo: "Don warwarewa, ku dawo da kwafin da aka yi kafin wannan ({{backup}}) da mabuɗin dawo da bayanai da kuka yi amfani da shi.",
      changedUndo:
        "An dawo da wani ɓangare na kwafin. Don komawa yadda ake a da, ku dawo da kwafin da aka yi kafin wannan ({{backup}}) da mabuɗin dawo da bayanai da kuka yi amfani da shi.",
      hermesNote: "Hermes ya bar wasu fayiloli a waje.",
      hermesSays: "Saƙon Hermes",
      workspaceAside: "Foldar aiki da take nan a da tana {{folder}} a server yanzu.",
      memoryFailed: "An kasa dawo da ƙwaƙwalwa. Saituna > Ƙwaƙwalwa na nuna abin da ake buƙata.",
      signIn:
        "Novogent ya dawo, tare da asusan da ke cikin kwafin. Ku shiga da ɗayansu, da bayanan shigarsa na lokacin, don ganin yadda aikin ya ƙare.",
      signInAction: "Shiga",
      notBack:
        "Novogent bai dawo ba tukuna. Ku sake loda wannan shafin nan da ’yan mintuna. Idan bai dawo ba, ku kunna Novogent a kwamfutar server.",
      problems: {
        notInstalled: "Babu Novogent da aka girka a wannan server da za a dawo da shi.",
        noService:
          "Babu sabis da zai sake kunna wannan server bayan dawo da bayanai. Ku gudanar da novogent restore a kwamfutar server.",
        busy: "Ana cikin yin kwafin ajiya ko dawo da wani kwafi. Ku sake gwadawa idan an gama.",
        updating: "Ana sabunta Hermes. Ku dawo da kwafin idan an gama sabuntawar.",
        noFile: "Kwafin ba ya inda yake a da. Ku sake zaɓar shi.",
        fetch:
          "An kasa sauke kwafin daga ma’ajiya. Ku duba “Kwafa zuwa ma’ajiyar S3”, sannan ku sake gwadawa.",
        wrongKey: "Wannan mabuɗin dawo da bayanai bai buɗe kwafin ba.",
        notABackup: "Novogent ya kasa tantance wannan kwafin. Ku zaɓi wani cikakken kwafi.",
        undoPoint: "An kasa yin kwafin abin da ke nan yanzu, don haka ba a dawo da komai ba.",
        hermesRefused:
          "Hermes ya ƙi kwafin kuma bai dawo da komai ba. Wannan Novogent bai canza ba.",
        failed: "Aikin dawo da bayanai ya tsaya kafin ya ƙare.",
        lost: "Aikin dawo da bayanai ya ƙare ba tare da bayanin yadda ya kasance ba.",
      },
      sheet: {
        title: "Dawo da kwafin ajiya",
        description: "Kwafin da kuka zaɓa zai maye gurbin bayanan wurin aiki a wannan server.",
        backup: "Kwafin ajiya",
        choose: "Zaɓi kwafin ajiya",
        loadFailed: "Yanzu ba za a iya nuna jerin kwafin ajiya ba.",
        none: "Babu kwafin ajiya a nan tukuna. Ku ɗora ɗaya daga wannan na’urar.",
        incomplete:
          "Ana buƙatar cikakken kwafi don dawo da wurin aiki. Ku zaɓi wani kwafi ko ku ɗora fayil.",
        unverified: "Ba a tantance ba",
        checkOnOpen:
          "Ba a tantance wannan fayil ɗin ba tukuna. Novogent zai duba shi da mabuɗinku na dawo da bayanai kafin ya canza komai.",
        places: {
          here: "A server",
          folder: "A folda",
          s3: "A ma’ajiya",
        },
        unread: {
          folder: "An kasa karanta foldar kwafin ajiya, don haka ba a jera na cikinta ba.",
          s3: "An kasa haɗuwa da ma’ajiyar, don haka ba a jera kwafin da ke cikinta ba.",
        },
        upload: "Ɗora fayil na kwafin ajiya",
        uploading: "Ana ɗora {{name}}: {{percent}}",
        uploaded: "Daga wannan na’urar: {{name}}",
        uploadFailed: "Ɗorawar ta tsaya. Ku sake gwadawa.",
        uploadNoRoom:
          "Faifan server ba shi da wurin wannan kwafin. Ku rage wasu abubuwa don samun sarari, sannan ku sake gwadawa.",
        cancelUpload: "Soke ɗorawa",
        key: "Mabuɗin dawo da bayanai",
        keyHint:
          "Mabuɗin da kuka ajiye lokacin da aka kunna kwafin ajiya. Yana farawa da AGE-SECRET-KEY-PQ-1.",
        warning:
          "Novogent zai yi kwafin bayanan yanzu, ya maye gurbinsu, ya kuma fitar da kowa. Idan aka sake kunna shi, ku shiga da asusun da ke cikin kwafin.",
        run: "Dawo da shi",
      },
    },
    moving: {
      title: "Ƙaura zuwa wata kwamfuta",
      steps:
        "Ku yi cikakken kwafin ajiya ku kashe tsohon server, don kada Bots su yi aiki a wurare biyu. Ku girka Novogent a sabuwar kwamfutar. A Saituna, ku buɗe Kwafin ajiya ku ɗora fayil ɗin, ko ku zaɓi foldarsa ko ma’ajiyarsa. Sannan ku dawo da shi da mabuɗinku na dawo da bayanai.",
    },
  },
  remoteAccess: {
    title: "Shiga daga nesa",
    intro: "Yadda wayoyi da sauran kwamfutoci ke shiga wannan Novogent, daga gida, ofis ko ko’ina.",
    now: "Yanzu",
    alsoAt: "Yana kuma buɗewa a {{addresses}}.",
    choose: "Canza zuwa",
    kinds: {
      local: "Wannan kwamfutar kaɗai",
      lan: "Hanyar sadarwa ta gida",
      cloudflare: "Cloudflare Tunnel",
      cloudflareToken: "Cloudflare Tunnel da token",
      tailscale: "Tailscale",
      proxy: "Domain ɗinku da reverse proxy",
    },
    hints: {
      local: "Yana buɗewa a wannan kwamfutar kaɗai, a {{address}}.",
      lan: "Na’urorin da ke kan hanyar sadarwa ɗaya suna buɗe {{address}}. Mabuɗan shiga da sanarwa na buƙatar HTTPS, don haka ku shiga da kalmar sirri a can.",
      lanNone: "Wannan kwamfutar ba ta da adireshi a hanyar sadarwa ta gida.",
      cloudflare:
        "Zaɓi mafi dacewa don shiga daga ko’ina: adireshin https na dindindin a domain ɗinku, ba tare da buɗe port ba. Ana buƙatar asusun Cloudflare da domain ɗin ke ciki.",
      cloudflareToken:
        "Idan kun ƙirƙiri tunnel da kanku a shafin gudanarwa na Cloudflare, ku manna token ɗinsa a nan.",
      tailscaleReady:
        "Na’urorinku da ke kan tailnet suna buɗe https://{{name}} idan Tailscale na kunne.",
      tailscaleStopped: "An girka Tailscale a wannan kwamfutar, amma ba a haɗa shi ba.",
      tailscaleMissing: "Ba a girka Tailscale a wannan kwamfutar ba.",
      proxy: "Caddy, nginx ko wani reverse proxy da kuke gudanarwa a gaban wannan kwamfutar.",
    },
    hostname: "Adireshi a domain ɗinku",
    hostnameHint:
      "Misali novogent.example.com, ba tare da https:// ba. Dole domain ɗin ya kasance a asusunku na Cloudflare.",
    signedIn: "Wannan kwamfutar ta riga ta shiga Cloudflare.",
    signInFirst:
      "Cloudflare zai nemi ku shiga da farko: link zai bayyana a nan, sai ku zaɓi domain ku amince.",
    tokenSteps:
      "A shafin gudanarwa na Cloudflare, ku buɗe Zero Trust > Networks > Tunnels ku ƙirƙiri tunnel (Cloudflared). Ku ƙara public hostname wanda service ɗinsa shi ne http://127.0.0.1:{{port}}, sannan ku kwafa token daga umarnin girkawa da aka nuna a can: dogon rubutun da ke bayan --token.",
    tokenStepsSocket:
      "A shafin gudanarwa na Cloudflare, ku buɗe Zero Trust > Networks > Tunnels ku ƙirƙiri tunnel (Cloudflared). Ku ƙara public hostname wanda service ɗinsa shi ne unix:{{socket}}, sannan ku kwafa token daga umarnin girkawa da aka nuna a can: dogon rubutun da ke bayan --token.",
    token: "Token na tunnel",
    tokenHint: "Yana zama a wannan kwamfutar, kuma Novogent kaɗai ke iya karanta shi.",
    proxyUrl: "Adireshin da mutane za su buɗe",
    proxyUrlHint: "Misali https://novogent.example.com.",
    remoteProxy: "Proxy ɗin na aiki a wata kwamfuta",
    remoteProxyHint:
      "Idan haka ne, Novogent zai karɓi haɗi daga hanyar sadarwa, ba daga wannan kwamfutar kaɗai ba.",
    proxyAddress: "Adireshin IP na kwamfutar proxy",
    proxyAddressHint:
      "Misali 192.168.1.10. Novogent na iyakance yawan gwajin shiga na kowane mai ziyara, kuma daga wannan adireshin kaɗai yake sanin wanda ke ziyara.",
    leaving:
      "Adireshin wannan shafin, {{address}}, zai daina aiki bayan canjin. Ku buɗe {{next}} daga baya. Wannan kwamfutar na iya buɗe http://localhost:{{port}} a kowane lokaci.",
    passkeys:
      "Mabuɗin shiga na aiki ne kawai a adireshin da aka ƙirƙire shi. A sabon adireshin, ku shiga da kalmar sirri sau ɗaya, sannan ku ƙara mabuɗin shiga a can.",
    apply: "Yi canjin",
    applying: "Ana yin canjin…",
    stop: "Tsayar",
    stopped: "An tsayar. Babu abin da ya canza.",
    steps: {
      download: "Ana sauke cloudflared",
      signIn: "Ana jiran shiga Cloudflare",
      tunnel: "Ana kafa tunnel",
      route: "Ana haɗa adireshin da tunnel ɗin",
      serve: "Ana kunna adireshin tailnet",
    },
    starting: "Ana farawa",
    signInTitle: "Shiga Cloudflare",
    signInBody:
      "Ku buɗe shafin shiga, ku zaɓi domain ku amince. Wannan shafin zai ci gaba da kansa idan kun amince. Link ɗin na aiki a kowace na’ura.",
    signInOpen: "Buɗe shafin shiga Cloudflare",
    restarting: "An ajiye. Ana sake kunna Novogent da sabon adireshi…",
    back: "An canza shiga daga nesa. Novogent na buɗewa a {{address}}.",
    elsewhere:
      "An ajiye. Wannan adireshin ya daina aiki yanzu. Ku buɗe Novogent a sabon adireshinsa.",
    openNew: "Buɗe {{address}}",
    later: "An ajiye. Zai fara aiki idan aka sake kunna Novogent.",
    timeout: "Novogent bai dawo ba tukuna. Ku ɗan jira, sannan ku sake loda wannan shafin.",
    proxySettings: "Ku sa waɗannan saitunan a proxy ɗinku. An kuma ajiye su a {{folder}}.",
    done: "Gama",
    tryAgain: "Sake gwadawa",
    replaceRecord: "Mayar da shi nan",
    notInstalled:
      "Wannan Novogent na aiki ba tare da an girka shi da mai girkawa ba, misali a container, don haka a inda yake aiki ake saita adireshinsa.",
    answersAt: "Yana buɗewa a {{addresses}}.",
    problems: {
      busy: "Ana cikin yin wani canji. Ku sake gwadawa idan an gama.",
      notInstalled:
        "Wannan Novogent na aiki ba tare da an girka shi da mai girkawa ba, don haka a inda yake aiki ake saita adireshinsa.",
      hostname: "Ku ba da adireshi kamar novogent.example.com, ba tare da https:// ba.",
      token: "Wannan bai yi kama da token na tunnel ba.",
      proxyUrl: "Ku ba da cikakken adireshi, kamar https://novogent.example.com.",
      proxyAddress: "Ku ba da adireshin IP, kamar 192.168.1.10.",
      noLanAddress: "Wannan kwamfutar ba ta da adireshi a hanyar sadarwa ta gida.",
      download:
        "An kasa sauke cloudflared. Ku duba intanet ɗin wannan kwamfutar, sannan ku sake gwadawa.",
      signIn: "Ba a kammala shiga Cloudflare ba. Ku sake gwadawa, ku amince a shafin da zai buɗe.",
      tunnel: "Cloudflare bai kafa tunnel ɗin ba. Ku sake gwadawa nan da ɗan lokaci.",
      recordExists: "{{host}} na nuna wani wuri dabam. A mayar da shi zuwa wannan tunnel ɗin?",
      route:
        "Cloudflare bai ƙirƙiri adireshin ba. Ku tabbatar domain ɗin na cikin asusun Cloudflare da kuka shiga.",
      tailscaleMissing:
        "Ba a girka Tailscale a wannan kwamfutar ba. Ku girka shi daga tailscale.com ku haɗa shi, sannan ku sake gwadawa.",
      tailscaleStopped:
        "An girka Tailscale, amma ba a haɗa shi ba. Ku haɗa shi, sannan ku sake gwadawa.",
      addressUsed: "Wani wurin aiki na amfani da wannan adireshin. Ku zaɓi wani adireshi dabam.",
      tailscaleServe:
        "Tailscale bai buɗe adireshin ba. Wataƙila sai an kunna HTTPS na tailnet a shafin gudanarwa na Tailscale.",
      failed: "An kasa canza shiga daga nesa. Ku sake gwadawa.",
    },
  },
  keepAwake: {
    title: "Hana wannan kwamfutar barci",
    off: "A kashe",
    offHint: "Kwamfutar za ta yi barci a lokacinta, ko da Bots na aiki.",
    working: "Yayin da Bots ke aiki",
    workingHint: "Kwamfutar ba za ta yi barci ba muddin wani Bot na aiki a kanta.",
    always: "Koyaushe",
    alwaysHint: "Kwamfutar ba za ta yi barci ba muddin Novogent na aiki.",
    holding: "An hana ta barci yanzu.",
    resting: "Ba a hana ta barci yanzu ba.",
    lid: "Idan aka rufe murfin laptop, za ta yi barci duk da haka.",
    notHere:
      "Novogent na aiki a container a nan, don haka ba zai iya hana kwamfutar barci ba. Ku saita barci a kwamfutar da ke gudanar da container ɗin.",
    failed: "An kasa canza shi. Ku sake gwadawa.",
  },
  health: {
    title: "Lafiyar server",
    logs: "Logs",
    logsLine: "Abin da Hermes da wannan server suka rubuta yayin da suke aiki",
    hermesLogs: "Abin da Hermes ya rubuta a wannan kwamfutar",
    issues: "Matsalolin saituna",
    issuesNone: "Hermes bai ga matsala a saitunan kowane Bot na wannan kwamfutar ba.",
    issuesCount_one: "Matsala {{count}}",
    issuesCount_other: "Matsaloli {{count}}",
    issuesFailed: "An kasa karanta matsalolin saituna.",
    codex:
      "Idan Bot ɗin na amfani da model na OpenAI, Codex ne ke amsawa a madadinsa, ba Hermes ba. Novogent ba ya goyon bayan hakan: a can Bot ɗin ba zai iya amfani da ƙwaƙwalwarsa ko kayan aikin Novogent ba.",
    codexLeave: "Yi amfani da Hermes",
    codexLeaveFor: "Yi amfani da Hermes don {{name}}",
    codexLeft: "Daga amsa ta gaba, {{name}} na amfani da Hermes",
    codexFailed: "An kasa canza shi. Ku sake gwadawa.",
    error: "Kuskure",
    warning: "Gargaɗi",
    audit: "Binciken tsaro",
    auditRun: "Duba yanzu",
    auditRunning: "Ana duba packages da Hermes ke amfani da su…",
    auditNever: "Ba a duba ba tukuna",
    auditClean_one: "Babu sananniyar matsalar tsaro a package {{count}}",
    auditClean_other: "Babu sananniyar matsalar tsaro a packages {{count}}",
    auditFound_one: "Sananniyar matsalar tsaro {{count}}, an duba packages {{components}}",
    auditFound_other: "Sanannun matsalolin tsaro {{count}}, an duba packages {{components}}",
    auditAt: "An duba {{day}}, {{time}}",
    auditFailed: "Ba a kammala binciken ba. Saƙon Hermes:",
    auditStartFailed: "An kasa fara binciken. Ku sake gwadawa.",
    auditPrivacy:
      "Hermes na duba packages da shi kansa, plugins ɗinsa da haɗe-haɗen Bot na asali ke amfani da su a wannan kwamfutar. Sunaye da sigogin packages kawai yake aikawa zuwa OSV.dev, rumbun bayanan matsalolin tsaro da ke buɗe ga kowa.",
    fixedIn: "An gyara a siga {{versions}}",
    noFix: "Babu sigar da aka gyara tukuna",
    severity: {
      critical: "Mai tsanani",
      high: "Babba",
      moderate: "Matsakaici",
      low: "Ƙarami",
      unknown: "Ba a auna ba",
    },
  },
  logs: {
    title: "Logs",
    intro:
      "Layukan baya-bayan nan, na ƙarshe a ƙasa. Suna iya ƙunsar abin da Bot ya karanta ko ya rubuta, don haka ku kaɗai kuke ganinsu.",
    source: "Log",
    bot: "Bot",
    level: "Mataki",
    search: "Bincika",
    searchHint: "Zai nuna layukan da ke ɗauke da waɗannan kalmomin kawai.",
    refresh: "Sabunta",
    sources: {
      errors: "Kurakurai",
      agent: "Aikin Bots",
      gateway: "Gateway",
      mcp: "Haɗe-haɗe",
      update: "Sabuntawar Hermes",
      server: "Server na Novogent",
    },
    levels: {
      all: "Duka",
      info: "Bayani",
      warning: "Gargaɗi",
      error: "Kurakurai",
    },
    lines: "Layukan log",
    empty: "Babu layin da ya dace.",
    noServerLog:
      "Ba a girka wannan server a matsayin sabis a nan ba, don haka log ɗinsa na inda aka fara Novogent.",
    failed: "An kasa karanta log ɗin.",
  },
  server: {
    title: "Server",
    intro: "Yadda Hermes ke aiki a wannan kwamfutar.",
    status: "Yanayi",
    healthy: "Komai lafiya",
    degraded: "Ana buƙatar dubawa",
    hermes: "Hermes",
    plugin: "Plugin na Novogent",
    pluginOff: "Ba a kunna ba",
    pluginStopped:
      "Abubuwan wurin aiki ba za su bayyana ba sai an kunna plugin ɗin. A hira, ku nemi {{name}} don a kunna plugin na novogent a Hermes.",
    background: "Saƙonni da ayyukan kullum",
    running: "Na aiki",
    stopped: "Ya tsaya",
    backgroundStopped:
      "Ayyukan kullum da manhajojin saƙo na jira sai ya sake aiki. Ku nemi {{name}} a hira don a kunna shi.",
    storage: "Ma’ajiya",
    storageOk: "Lafiya",
    storageDegraded: "Ana buƙatar dubawa",
    unknown: "Ba a sani ba",
    apps: "Manhajojin saƙo",
    appsCount: "An haɗa {{connected}} cikin {{configured}}",
    memory: "RAM",
    disk: "Faifai",
    free: "Saura {{free}} cikin {{total}}",
    memoryElevated: "RAM na ƙarewa. Bots na iya yin jinkiri.",
    memoryCritical: "RAM ya kusa cika. Hermes na iya tsayawa sai an sami sarari.",
    diskElevated: "Sararin faifai na ƙarewa.",
    diskCritical:
      "Faifan ya kusa cika. Ƙila ba za a iya ajiye sababbin ayyuka ba sai an sami sarari.",
    data: "Inda Hermes ke ajiye bayanai",
    dataLine:
      "A nan Hermes ke ajiye hirarraki, ƙwaƙwalwa, ayyukan kullum da allon ayyuka na wannan kwamfutar.",
    update: "Sabuntawar Hermes",
    checking: "Ana dubawa…",
    upToDate: "Yana kan sabuwar siga",
    updateAvailable: "Akwai sabuwar sigar Hermes",
    behind_one: "Akwai sabon canji {{count}}",
    behind_other: "Akwai sababbin canje-canje {{count}}",
    updateUnknown: "Yanzu ba za a iya duba ko akwai sabuntawa ba.",
  },
  workspaces: {
    title: "Sauran wuraren aiki a wannan server",
    refresh: "Sabunta jerin wuraren aiki",
    loadFailed: "An kasa loda jerin wuraren aiki. Ku gwada sabunta shi.",
    empty: "Wannan ne kaɗai wurin aiki a wannan server.",
    name: "Sunan sabon wurin aiki",
    hint: "Kowane wurin aiki na da nasa asusai, Bots da fayiloli.",
    invalid: "Ku rubuta suna mai haruffa 1 zuwa 80.",
    create: "Ƙirƙiri wurin aiki",
    making:
      "Wannan zai iya ɗaukar kusan minti ɗaya, sannan ya buɗe da kansa. Idan ka bar wannan shafin, shiryawa za ta ci gaba, kuma za ka iya buɗe wurin aikin daga Saituna.",
    steps: {
      hermes: "Wurinsa a cikin Hermes",
      plugin: "Haɗin da ke tsakanin Hermes da Novogent",
      start: "Rumbun bayanansa da farawa ta farko",
    },
    createFailed:
      "Ba a tabbatar an ƙirƙiri sabon wurin aikin ba. Ku duba jerin kafin ku sake gwadawa.",
    open: "Buɗe",
    openNamed: "Buɗe {{name}}",
    openFailed: "An kasa buɗe wannan wurin aiki. Ku sake gwadawa.",
    unavailable: "Ba ya samuwa yanzu. Ku sabunta jerin don sake dubawa.",
  },
  machines: {
    title: "Kwamfutocin Hermes",
    primary: "Wannan server",
    unnamed: "Kwamfuta {{id}}",
    add: "Haɗa wata kwamfuta",
    empty: "Ba a haɗa wata kwamfuta ba tukuna.",
    refresh: "Sabunta jerin kwamfutoci",
    loadFailed: "An kasa loda kwamfutocin da aka haɗa da wannan wurin aiki.",
    state: {
      online: "Online",
      pending: "Ana jiran bincike",
      offline: "Babu haɗi",
      paused: "An dakatar",
      unpaired: "Sai an haɗa",
    },
    pending:
      "Ba za a fara aiki ba sai Novogent ya duba ƙa’idojin wurin aiki, kasafin kuɗi, plugins da damar shiga fayiloli.",
    paused: "Ku sake haɗawa don wannan kwamfutar ta sake samun damar shiga wurin aikin.",
    unpaired: "Ku ƙirƙiri sabuwar lambar haɗawa don sake haɗa wannan kwamfutar.",
    address: "Adireshin kwamfuta",
    version: "Sigar Hermes",
    identity: "ID na Hermes da aka girka",
    seen: "Haɗi na ƙarshe",
    never: "Ba a taɓa ba",
    capabilities: "Abubuwan da ta ce tana da su",
    pluginFailed: "An kasa duba plugin na Novogent.",
    noModules: "Babu modules",
    roster: "Jerin Bots",
    busyInput: "Aika saƙo yayin da Bot ke aiki",
    none: "Ba ta bayyana komai ba",
    name: "Sunan kwamfuta",
    invalid:
      "Ku yi amfani da haruffa 1 zuwa 64. An yarda da haruffa, lambobi, sarari, ɗigo, alamar _, alamar - da baka biyu ().",
    create: "Karɓi lambar haɗawa",
    pairHelp:
      "Ku buɗe mai girka manhajar haɗi ta Novogent a ɗayar kwamfutar. Ku shigar da adireshin HTTPS na wurin aikinku da wannan lambar. Sau ɗaya kawai take aiki.",
    expires:
      "Lokacin wannan lambar zai ƙare da ƙarfe {{time}}, kuma za ta ɓace idan kuka rufe wannan tagar.",
    expired: "Lokacin lambar ya ƙare. Ku rufe wannan tagar ku nemi sabuwa.",
    pairFailed: "An kasa karɓar lamba. Ku duba jerin kwamfutoci kafin ku sake gwadawa.",
    rename: "Canza suna",
    save: "Ajiye suna",
    test: "Gwada haɗi",
    testing: "Ana gwada haɗi…",
    testOk: "Kwamfutar ta amsa.",
    testFailed: "Babu amsa. Ku tabbatar manhajar haɗi na aiki, sannan ku sake gwadawa.",
    disconnect: "Dakatar da haɗi",
    reconnect: "Sake haɗawa",
    rotate: "Canza mabuɗin haɗawa",
    recoveryId: "ID na kwamfuta don dawo da ita daga kwafin ajiya",
    rotateWarning:
      "Da zarar kun ƙirƙiri lamba, mabuɗin yanzu zai daina aiki nan take. Sai an sake haɗa wannan kwamfutar da sabuwar lamba kafin ta dawo.",
    revoke: "Soke damar shiga",
    revokeWarning:
      "Wannan zai cire damar kwamfutar ta shiga wannan wurin aiki har abada. Ba za a iya warware shi ba. Bayanan da ke ɗayar kwamfutar za su zauna a can.",
    saving: "Ana ajiye canje-canje…",
    failed: "Ba a tabbatar da canjin ba. Ku sabunta jerin kwamfutoci kafin ku sake gwadawa.",
  },
  maintenanceRisk:
    "Wannan aikin na iya katse {{names}} su ma. Ku sake haɗa duk kwamfutar da ba ta da haɗi, kuma ku tsara sabuntawa ko gyaran tare a kwamfutocin da ke amfani da Hermes ɗaya.",
  unknownMachine: "kwamfutar da ba a gane ba",
  updates: {
    title: "Sabuntawar Novogent",
    notSetUp:
      "Ba a kafa sabuntawa ta atomatik a wannan sigar ba. Ba ta neman sababbin sigogi da kanta.",
    neverChecked: "Ba a duba ba tukuna",
    checked: "Yana kan sabuwar siga. Dubawar ƙarshe: {{time}}.",
    checkedWaiting: "Dubawar ƙarshe: {{time}}",
    check: "Duba yanzu",
    checking: "Ana dubawa…",
    checkFailed: "An kasa dubawa. Ku sake gwadawa.",
    loadFailed: "An kasa loda bayanan sabunta Novogent.",
    problem: {
      unreachable:
        "Ba a sami amsa a dubawar ƙarshe ba. Novogent zai sake gwadawa cikin kusan awa ɗaya.",
      refused:
        "Dubawar ƙarshe ta gano wani abu da masu yin Novogent ba su sa wa hannu ba. Ba a yi amfani da shi ba, kuma wannan sigar na ci gaba da aiki.",
      tooNew:
        "Akwai sabuwar sigar da wannan ba ta iya karantawa. Ku gudanar da novogent update a server, ko ku girka sabuwar manhajar kwamfuta.",
      older:
        "Dubawar ƙarshe ta gano sigar da ta fi wadda aka riga aka gani tsufa. Ba a yi amfani da ita ba.",
    },
    quiet: {
      unreached:
        "Mako biyu ke nan Novogent na kasa haɗuwa da adireshin sabuntawarsa, don haka ƙila ba ya samun sabuntawar tsaro. Ku duba intanet ɗin server.",
      old: "Watanni ke nan Novogent bai ga wani sabon abu ba. Idan kun san akwai sabuwar siga, ƙila wannan server ba ya iya kaiwa gare ta.",
    },
    waitingTitle: "Novogent {{version}}",
    urgency: {
      urgent: "Sabuntawar tsaro ta gaggawa",
      security: "Sabuntawar tsaro",
      ordinary: "Sabuwar siga",
    },
    when: "Novogent zai girka ta da kansa bayan {{from}}, da zarar Bots ɗinku sun gama abin da suke yi. Ba zai wuce {{latest}} ba.",
    postponed:
      "An jinkirta ta zuwa {{from}}. Bayan nan Novogent zai girka ta da kansa, kuma ba zai wuce {{latest}} ba.",
    hold: {
      ordinary: "Za a girka ta ne lokacin da kuka zaɓa.",
      hermes:
        "Tana buƙatar Hermes {{hermes}} zuwa sama. Ku fara sabunta Hermes a ƙasa. Ba za a iya warware sabuntawar Hermes ba, don haka Novogent ba ya yin ta da kansa.",
      shared:
        "Wani Novogent a wannan kwamfutar na amfani da wannan Hermes ma, don haka ba za a girka ta kai tsaye ba. Ku zaɓi lokacin da ya dace, ku girka ta a nan.",
      off: "Girkawa ta atomatik a kashe take, don haka sabuwar sigar na jiranku.",
      takenBack: "An koma sigar da ke kafin wannan, don haka Novogent ba zai girka ta da kansa ba.",
      failed: "An kasa girka ta sau da dama, don haka Novogent ba zai sake gwadawa da kansa ba.",
    },
    way: {
      container:
        "Wannan Novogent na aiki ne daga Docker image. Don samun sababbin sigogi, ku sabunta image ɗin a inda kuke gudanar da shi.",
      noService:
        "Wannan server ba shi da sabis na bayan fage, don haka ba zai iya sake kunna kansa ba. Ku gudanar da novogent update a server don samun sababbin sigogi.",
      development:
        "Wannan kwafi ne na masu haɓakawa. Sababbin sigoginsa na zuwa tare da code ɗinsa.",
      workspace:
        "Wurin aiki na farko a wannan server ne ke kula da sabuntawa a madadin sauran. Ku buɗe saitunansa don ganin su.",
    },
    notes: "Abin da zai canza",
    install: "Girka yanzu",
    postpone: "Jinkirta kwana ɗaya",
    installHint:
      "Novogent zai ɗan tsaya na minti ɗaya ko biyu yayin girkawa. Bots ɗinku za su ci gaba da aiki.",
    failedAction: "Hakan bai yiwu ba. Yanzu shafin na nuna halin da ake ciki.",
    running: {
      starting: "Ana girka Novogent {{version}}. Ana shiryawa…",
      downloading: "Ana girka Novogent {{version}}. Ana saukewa…",
      checking: "Ana girka Novogent {{version}}. Ana tantance abin da aka sauke…",
      installing: "Ana girka Novogent {{version}}. Novogent zai ɗan tsaya na minti ɗaya ko biyu…",
    },
    lastDone: "An girka Novogent {{version}} a ranar {{time}}.",
    lastFailed: "An kasa girka Novogent {{version}} a ranar {{time}}. {{why}}",
    why: {
      busy: "A lokacin ana yin kwafin ajiya ko wani canji. Novogent zai sake gwadawa.",
      download: "Ba a gama saukewa ba.",
      refused:
        "Abin da aka sauke ba sigar da aka sa wa hannu ba ce, don haka ba a yi amfani da shi ba.",
      hermes: "Sigar Hermes ta fi wadda ake buƙata tsufa.",
      update: "Sigar da ta gabata na ci gaba da aiki.",
      interrupted: "An katse girkawar, kuma sigar da ta gabata na ci gaba da aiki.",
    },
    automatic: "Girka sabuntawar tsaro ta atomatik",
    automaticHint:
      "Za ku sami saƙo kafin kowace sabuntawa da bayanta. Sauran sigogi za su jira sai kun girka su.",
    automaticFailed: "An kasa canza wannan. Ku sake gwadawa.",
    tell: {
      willTitle: "Novogent {{version}} na gyara wata matsalar tsaro",
      willBody:
        "Novogent zai girka wannan sigar da kansa bayan {{from}}, da zarar Bots ɗinku sun gama abin da suke yi. Ba zai wuce {{latest}} ba. Kuna iya jinkirta ta a Saituna > Server.\n\n{{notes}}",
      newTitle: "Novogent {{version}} ya fito",
      newBody: "Ku girka shi a Saituna > Server lokacin da ya dace da ku.\n\n{{notes}}",
      needsTitle: "Novogent {{version}} na gyara wata matsalar tsaro, kuma yana jiranku",
      needs: {
        hermes:
          "Yana buƙatar Hermes {{hermes}} zuwa sama. Ba za a iya warware sabuntawar Hermes ba, don haka ku fara sabunta Hermes a Saituna > Server, sannan ku girka Novogent a can.",
        shared:
          "Wani Novogent a wannan kwamfutar na amfani da wannan Hermes ma, don haka ba za a girka shi kai tsaye ba. Ku zaɓi lokacin da ya dace, ku girka shi a Saituna > Server.",
        off: "Girkawa ta atomatik a kashe take. Ku girka shi a Saituna > Server.",
        container:
          "Wannan Novogent na aiki ne daga Docker image. Ku sabunta image ɗin a inda kuke gudanar da shi.",
        noService: "Ku gudanar da novogent update a server don girka shi.",
      },
      doneTitle: "An girka Novogent {{version}}",
      doneBody: "Ya maye gurbin siga {{from}}. Komai ya koma aiki.",
      failedTitle: "An kasa girka Novogent {{version}}",
      failedBody:
        "Siga {{from}} na ci gaba da aiki, kuma Novogent ba zai sake gwadawa da kansa ba. Ku duba Saituna > Server don ganin abin da ya faru.",
      failedAgain:
        "Siga {{from}} na ci gaba da aiki. Novogent zai sake gwadawa da kansa. Ku duba Saituna > Server don ganin abin da ya faru.",
      quietTitle: "Ƙila Novogent ba ya samun sabuntawa",
      quietBody:
        "An daɗe wannan server bai ga sabuwar sanarwar sabuntawa ba. Ku duba Saituna > Server don ganin dalili.",
    },
  },
  hermesUpdate: {
    start: "Sabunta",
    startUntested: "Sabunta duk da haka",
    untested: "Hermes {{version}} ya fito, amma ba a gwada shi da wannan Novogent ba tukuna",
    untestedAny: "Sabon Hermes ya fito, amma ba a gwada shi da wannan Novogent ba tukuna",
    untestedHint:
      "Sabuntawar Novogent za ta zo da sigar da aka gwada. Idan kun sabunta Hermes yanzu, wasu sassan Novogent na iya daina aiki, kuma Novogent ba zai iya mayar da Hermes sigar baya ba.",
    ahead: "Hermes {{version}} ya fito bayan sigogin da aka gwada da wannan Novogent",
    aheadFine:
      "Duk abin da Novogent ke kira a Hermes yana nan. Idan yadda Hermes ke aiki ya canza, ba zai bayyana a nan ba.",
    aheadUnknown: "Novogent ya kasa duba ko duk abin da yake kira a Hermes yana nan.",
    aheadAffected:
      "Waɗannan sassan na iya ƙin aiki sai an sabunta Novogent: {{parts}}. Hermes ya daina bayar da wani abu da suke kira.",
    part: {
      connection: "haɗi da Hermes",
      plugin: "plugin na Novogent a Hermes",
      chat: "hira",
      bots: "Bots",
      groups: "rukunoni",
      models: "models da asusai",
      connections: "haɗe-haɗe",
      passwords: "kalmomin sirri da mabuɗai",
      abilities: "iyawa",
      tasks: "ayyuka",
      routines: "ayyukan kullum",
      memory: "ƙwaƙwalwa",
      files: "fayiloli",
      messaging: "manhajojin saƙo",
      computer: "kwamfutar Bots",
      voice: "murya",
      apps: "manhajoji",
      settings: "saitunan server",
    },
    starting: "Ana fara sabuntawa…",
    waiting: "Ana jiran aikin {{names}} ya ƙare. Hermes ba zai canza komai ba kafin nan.",
    waitingAnyone: "Ana jiran aikin da ake yi ya ƙare. Hermes ba zai canza komai ba kafin nan.",
    waitLeft_one:
      "Idan aikin ya wuce minti {{count}}, sabuntawar za ta tsaya ba tare da ta canza komai ba.",
    waitLeft_other:
      "Idan aikin ya wuce minti {{count}}, sabuntawar za ta tsaya ba tare da ta canza komai ba.",
    stopWork: "Tsayar da aikinsu a sabunta yanzu",
    cancel: "Soke sabuntawa",
    cancelling: "Ana soke sabuntawa…",
    updating: "Ana sabunta Hermes…",
    fitting: "An sabunta Hermes. Novogent na shirin fara amfani da shi…",
    steps: "Matakan Hermes",
    passed: "Wannan zaɓin ba ya nan yanzu.",
    restarting: "An girka sabon Hermes. Ana sake kunna Novogent don ya fara amfani da shi…",
    restartingVersion:
      "An girka Hermes {{version}}. Ana sake kunna Novogent don ya fara amfani da shi…",
    done: "Sabon Hermes na shirye, kuma Bots ɗinku sun dawo.",
    doneVersion: "Hermes {{version}} na shirye, kuma Bots ɗinku sun dawo.",
    note: "Hermes ya bar muku abu ɗaya da za ku yi:",
    notReached:
      "An sabunta Hermes, amma Novogent bai iya haɗuwa da shi ba tukuna. Gyara matsalar haɗi zai dawo da shi.",
    failed: "Ba a kammala sabuntawar ba. Idan wani Bot bai amsa ba, ku gyara matsalar haɗi.",
    refused: "Hermes bai fara sabuntawar ba.",
    lost: "Novogent ya rasa inda sabuntawar ta kai. Ku sake dubawa nan da ɗan lokaci, kuma idan wani Bot bai amsa ba, ku gyara matsalar haɗi.",
    cancelled: "An soke sabuntawar. Babu abin da ya canza.",
    notInstalled:
      "Ba a girka wannan server ta hanyar da Novogent zai iya sabunta shi ba, don haka ana sabunta Hermes a inda aka girka shi.",
    elsewhere:
      "Ana sabunta wannan Hermes tare da abin da ke gudanar da shi, misali container image, ba daga nan ba.",
    hermesSays: "Saƙon Hermes",
  },
  whatsNew: {
    title: "Sababbin abubuwa",
    heading: "Sababbin abubuwa a Novogent {{version}}",
    intro: "An sabunta Novogent. Ga abin da ya zo da shi.",
    row: "Sababbin abubuwa",
    rowHint: "Abin da wannan sigar Novogent ta zo da shi",
    done: "Na gane",
    open: "Buɗe",
    notes: {
      makingBot: {
        title: "Ku kalli yadda ake shirya sabon Bot",
        body: "Yayin da Hermes ke kafa sabon Bot, shafinsa na nuna kowane mataki da zarar an gama shi. Kuna iya barin shafin, za a ci gaba da kafa Bot ɗin.",
      },
      languageLook: {
        title: "Harshenku da kamanninku tun daga farko",
        body: "Sabon mutum zai fara da zaɓar harshe da kamanni na na’urarsa. Ana farawa da harshen na’urar, idan babu shi kuma da Turanci.",
      },
      securityUpdates: {
        title: "Ana girka sabuntawar tsaro ta atomatik",
        body: "Yanzu Novogent na girka sabuntawar tsaronsa da kansa, kuma yana sanar da mai mallaka. Inda ba zai iya yin haka ba, misali a Docker, mai mallaka zai ga sanarwa mai bayanin abin da za a yi. Mai mallaka na iya kashe wannan a Saituna > Server.",
      },
      botsCall: {
        title: "Bots na iya kiranku",
        body: "Bot na iya kiranku a Novogent idan kun nema ko idan akwai abu mai muhimmanci. Ku ne za ku zaɓi Bots da za su iya kira, da lokacin da za su iya kira.",
      },
      setupInChat: {
        title: "Ku kafa Novogent kuna hira da Bot",
        body: "Babban Bot na yi wa mai mallaka jagora a hira wajen kafa Novogent. Da zarar an amince, yana yin yawancin aikin da kansa.",
      },
      designedCards: {
        title: "Katuna masu kyau daga Bots ɗinku",
        body: "Abin da Bot ya zana a amsa yanzu yana zama a kan kati mai sarari a gefensa, da nasa salon rubutu da alamomi. Bots na farawa daga zane goma sha biyar na shirye, kuma ana sanar da su idan rubutu ya yi wuyar karantawa ko ya fita daga katin.",
      },
      cardsEverywhere: {
        title: "Katunan Bots ba sa jiran komai daga waje",
        body: "Katin da Bot ya zana ba ya jiran salon rubutu ko tsari daga wani shafin intanet yanzu. Yana kuma bayyana idan kun buɗe Novogent a adireshin da ba na https ba.",
      },
      repliesStay: {
        title: "Amsoshi suna zama inda suke",
        body: "Amsa, ko shafin da kuka buɗe daga cikinta a cikakken sikirin, ba ta ƙara rufewa ko ɓacewa na ɗan lokaci idan amsar Bot ta gaba ta fara nan take.",
      },
      onAMac: {
        title: "An gwada a Mac",
        body: "An gwada Novogent a Mac mai Apple silicon: manhajar kwamfuta, server da ke aiki a bayan fage, sabuntawarsa da Cloudflare Tunnel.",
      },
      pullToRefresh: {
        title: "Ja ƙasa don sabuntawa a waya",
        body: "A manhajar da aka ƙara a sikirin farko na waya, ku ja shafi daga sama zuwa ƙasa don sake loda shi da sabuwar siga.",
      },
      pagesAfterUpdate: {
        title: "Shafuka na buɗewa bayan sabuntawa",
        body: "Shafin da aka bari a buɗe tun kafin sabuntawa yana loda sabuwar sigar da kansa, maimakon ya tsaya da kuskure.",
      },
      memoryCap: {
        title: "Ƙwaƙwalwa na aiki da ƙarin models",
        body: "Yanzu ƙwaƙwalwa na neman amsa daga kowane model ta yadda ya saba, don haka models kamar DeepSeek na iya ciro abin da aka koya daga tattaunawa.",
      },
      notePlaces: {
        title: "Kowace sanarwa na buɗe wurinta",
        body: "Sanarwar amsar Bot na buɗe hirarsa a daidai wannan amsar, har ma a manhajar da aka ƙara a sikirin farko na waya. Buƙatar karɓar ragamar kwamfuta kuma na buɗe buƙatar kanta.",
      },
      memoryFormat: {
        title: "Ƙwaƙwalwa na koyo da ƙarin models",
        body: "Idan model na ƙwaƙwalwa bai karɓi tsarin amsar da ake nema ba, yanzu yana amsawa ba tare da shi ba, don haka ƙwaƙwalwa na riƙe abin da ta koya daga tattaunawa.",
      },
      liveChat: {
        title: "Amsoshin da kuke iya bi",
        body: "Amsa na bayyana yayin da Bot ke rubuta ta, a waya ma. Saƙon da aka gyara na bayyana nan take, kuma ana iya kwafa rubutun matakan Bot.",
      },
      pauseAll: {
        title: "Dakatar da duka",
        body: "Maɓalli ɗaya na dakatar da kowane Bot: ayyukan kullum da sababbin amsoshi za su jira sai wani ya ce a ci gaba, aikin da aka riga aka fara kuma zai ƙare.",
      },
      forYou: {
        title: "Domin ku a jeri ɗaya",
        body: "Duk abin da ke jiranku na cikin jeri ɗaya, sabo a sama. Kowanne na buɗewa a gefen jerin, ku amsa a can, kuma kuna iya warwarewa.",
      },
      views: {
        title: "Nune-nune don bayanan Bot",
        body: "Bots na iya sake amfani da nunin da aka ajiye don nuna sakamako a amsoshi. Ku buɗe Nune-nune don ganin na wurin aikinku ko cire su.",
      },
      calls: {
        title: "Kira da ke jin ku kai tsaye",
        body: "A kira, ana jin ku yayin da kuke magana, ana amsa muku da harshenku, kuma ana fara magana kafin a gama shirya sautin.",
      },
      planBudget: {
        title: "Abin da ya rage a tsarin biya",
        body: "A shafin Kasafin kuɗi, Bot da ke amfani da tsarin biya na nuna nawa ya rage a tsarin.",
      },
      restoreBackup: {
        title: "Dawo da kwafin ajiya a cikin manhajar",
        body: "Ku ko wani Bot na iya dawo da wurin aiki daga kwafi a shafin Kwafin ajiya.",
      },
      usageHistory: {
        title: "Tarihin amfani",
        body: "Kuɗin da Bots suka ci da tokens da suka yi amfani da su, bisa sabis, model da Bot, a kwana 7, 30 ko 90.",
      },
      pageLinks: {
        title: "Links zuwa shafin da ya dace",
        body: "Idan Bot ya nuna muku wani saiti, link ɗinsa na buɗe shafin a cikin manhajar. Idan shi kaɗai ne a layi, yana bayyana a matsayin kati.",
      },
      reviews: {
        title: "Ku yi bitar zaɓuɓɓukan Bot ɗaya bayan ɗaya",
        body: "Ku amince, ku nemi canji da bayani ko ku tsallake kowane zaɓi da Bot ya ce ku yi bita, sannan ku aika su tare.",
      },
      tasksLine: {
        title: "Ayyukan da Bot bai gama ba a saman hirarsa",
        body: "Layin da ke saman akwatin saƙo na jera abin da ya rage wa Bot, kuma ana buɗe kowane aiki daga can.",
      },
      learning: {
        title: "Ku zaɓi yadda Bot ke koyo",
        body: "A shafin ƙwaƙwalwar Bot, ku kunna ko ku kashe koyo da kansa, ko ku sa ya tambaya kafin ya riƙe wani abu.",
      },
      filePanel: {
        title: "Fayiloli na buɗewa a gefen hira",
        body: "Fayil ɗin da Bot ya miƙa na buɗewa a gefe, don haka kuna karanta shi ba tare da barin tattaunawar ba.",
      },
    },
  },
  about: {
    title: "Game da Novogent",
    versionRow: "Siga",
    hermes: "Hermes",
    connection: "Haɗi",
    connected: "An haɗa",
    notConnected: "Ba a haɗa ba",
    chats: "Inda hirarrakinku suke",
    chatsLine: "A Hermes na wannan server.",
    license: "Lasisi",
    licenseLine:
      "PolyForm Noncommercial 1.0.0. Amfani don kasuwanci na buƙatar lasisin kasuwanci daga Novogent.",
    diagnostics: "Sauke fayil na gano matsala",
    diagnosticsPreparing: "Ana shiryawa…",
    diagnosticsFooter:
      "Sigogi da saituna don masu ba da taimako. Ana nuna ko an saita mabuɗi ko a’a kawai, kuma babu saƙonni, ƙwaƙwalwa ko fayiloli a ciki. Ba a aika komai ko’ina.",
    diagnosticsFailed: "An kasa shirya fayil na gano matsala. Ku sake gwadawa.",
  },
};
