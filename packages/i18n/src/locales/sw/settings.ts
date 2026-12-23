import type { Translated } from "../../translation";

export const settings: Translated = {
  title: "Mipangilio",
  loadError: "Imeshindwa kufikia seva kwa sasa. Hakikisha inafanya kazi, kisha ujaribu tena.",
  hermesOffline: "Imeshindwa kufikia Hermes kwa sasa. Hakikisha inafanya kazi, kisha ujaribu tena.",
  repair: {
    intro:
      "Urekebishaji hutafuta Hermes upya, husasisha huduma ya gateway yake na huangalia muunganisho. Data ya eneo lako la kazi haibadiliki.",
    start: "Rekebisha muunganisho",
    running: "Inarekebisha…",
    reason: "Ujumbe kutoka Hermes",
    done: "Imerekebishwa. Novogent inaifikia Hermes tena.",
    restarting: "Imerekebishwa. Novogent inaanza upya ili kuitumia…",
    notDone: "Novogent bado haiwezi kufikia Hermes. Hatua za mwisho hapo juu zinaeleza sababu.",
    failed: "Urekebishaji ulisimama kabla ya kukamilika. Jaribu tena.",
    notInstalled: "Seva hii haitumii usakinishaji ambao Novogent inaweza kurekebisha.",
  },
  readOnly: "Ni mtu aliyesakinisha Novogent pekee anayeweza kubadilisha hili.",
  mainBot: {
    fallback: "Bot wako mkuu",
  },
  sections: {
    label: "Sehemu za mipangilio",
    setup: "Maandalizi",
    account: "Akaunti",
    company: "Eneo la kazi",
    models: "Modeli",
    notifications: "Arifa",
    security: "Usalama",
    remoteAccess: "Ufikiaji wa mbali",
    backups: "Nakala rudufu",
    memory: "Kumbukumbu",
    server: "Seva",
    about: "Kuhusu",
  },
  frame: {
    person: "{{name}}, {{title}}",
    line: "{{company}} · {{person}}",
  },
  index: {
    titleEmail: "{{title}} · {{email}}",
    companyAndBots: "Eneo la kazi na Bot",
    access: "Ufikiaji na usalama",
    services_one: "Huduma {{count}}",
    services_other: "Huduma {{count}}",
    quiet: "Utulivu {{start}}–{{end}}",
    devices_one: "Kifaa {{count}}",
    devices_other: "Vifaa {{count}}",
    version: "Toleo {{version}}",
    serverHealthy: "Inafanya kazi vizuri",
    serverDegraded: "Inahitaji kuangaliwa",
    serverUnreachable: "Imeshindwa kufikia Hermes",
  },
  account: {
    title: "Akaunti",
    intro: "Watu wa eneo hili la kazi huona jina na picha yako.",
  },
  company: {
    title: "Eneo la kazi",
    intro: "Kila mtu kwenye eneo hili la kazi huona jina, rangi na nembo ileile.",
    name: "Jina",
    nameHint:
      "Huonekana kando ya aikoni ya eneo la kazi, kwenye menyu na kwenye ukurasa wa Eneo la kazi.",
    nameFailed: "Jina halikuhifadhiwa. Jaribu tena.",
    saveName: "Hifadhi jina",
    timeZone: "Saa za eneo",
    timeZoneNote:
      "Taratibu mpya na ripoti za wiki hufuata saa hii. Taratibu ulizo nazo tayari zinabaki na saa zake.",
    timeZoneFailed: "Saa za eneo hazikuhifadhiwa. Jaribu tena.",
    contents: "Kwenye eneo hili la kazi",
    teams: "Timu",
    budget: "Bajeti",
    monthlyLimit: "Kikomo cha mwezi",
    noLimit: "Hakuna",
    spent: "Zilizotumika mwezi huu",
    spentShare: "{{spent}} · {{share}}%",
  },
  rows: {
    models: "Modeli",
    modelsNone: "Bado hakuna",
    bots: "Bot",
    people: "Watu",
    transfer: "Kuhamisha na kukabidhi",
    server: "Seva",
    remoteAccess: "Ufikiaji wa mbali",
    backups: "Nakala rudufu",
    backupsOn: "Imewashwa",
    backupsOff: "Imezimwa",
    security: "Kuingia na usalama",
    changes: "Historia ya mabadiliko",
    about: "Kuhusu",
  },
  chat: {
    title: "Gumzo",
    steps: "Onyesha hatua Bot akiwa kazini",
    stepsNote: "Ikizimwa, hatua ya karibuni pekee ndiyo huonekana. Iguse ili uone zote.",
    lookout: "Madokezo ya kando Bot akiwa kazini",
    lookoutNote:
      "Bot akikumalizia kazi ndefu, gumzo hupitiwa haraka na huenda ukaonyeshwa jambo moja ambalo ungejuta kulikosa. Hutumia modeli ya Bot mwenyewe.",
  },
  appearance: {
    title: "Mwonekano wa programu",
    theme: "Mandhari",
    system: "Ya mfumo",
    light: "Meupe",
    dark: "Meusi",
    sample: "A",
    textSize: "Ukubwa wa maandishi",
    small: "Maandishi madogo",
    default: "Maandishi ya ukubwa chaguomsingi",
    large: "Maandishi makubwa",
    larger: "Maandishi makubwa zaidi",
    largest: "Maandishi makubwa kabisa",
    note: "Huhifadhiwa kwenye akaunti yako, kwa hiyo kila kifaa unachoingia kinaonekana vilevile.",
    companyColour: "Rangi ya eneo la kazi",
    companyColourNote:
      "Aikoni iliyo juu ya menyu hutumia rangi hii kwa kila mtu. Chagua rangi itakayokusaidia kutofautisha maeneo yako ya kazi.",
    companyColourFailed: "Rangi haikubadilika. Jaribu tena.",
    companyLogo: "Nembo ya eneo la kazi",
    companyLogoNote:
      "Kila mtu huona nembo hii upande wa kushoto wa skrini pana, kwenye kichupo cha kivinjari na kwenye orodha ya maeneo ya kazi ya programu ya kompyuta.",
    companyLogoFailed: "Nembo haikubadilika. Jaribu tena.",
  },
  picture: {
    choose: "Chagua picha",
    change: "Badilisha",
    remove: "Ondoa",
    unreadable: "Novogent haiwezi kusoma faili hiyo kama picha. Chagua PNG, JPEG, WebP au SVG.",
  },
  profile: {
    title: "Wasifu",
    picture: "Picha yako",
    pictureNote: "Kila mtu kwenye eneo hili la kazi huiona kando ya jina lako.",
    pictureFailed: "Picha haikubadilika. Jaribu tena.",
    name: "Jina",
    nameHint: "Jina ambalo watu wa eneo hili la kazi huliona.",
    nameEmpty: "Andika jina.",
    nameFailed: "Jina halikubadilika. Jaribu tena.",
    save: "Hifadhi",
    email: "Barua pepe",
  },
  language: {
    title: "Lugha",
    beta: "{{name}} (beta)",
  },
  timeZone: {
    title: "Saa za eneo",
    note: "Saa zote huonyeshwa na huwekwa kwa kufuata saa hii.",
    device: "Otomatiki ({{zone}})",
    server: "Saa ya seva",
    company: "Saa ya eneo la kazi",
  },
  signOut: "Ondoka",
  signingOut: "Inaondoka…",
  signOutFailed: "Imeshindwa kuondoka. Angalia intaneti, kisha ujaribu tena.",
  backups: {
    title: "Nakala rudufu",
    intro:
      "Kwa ratiba yako, Novogent huhifadhi nakala ya rekodi, akaunti, folda ya kazi na kumbukumbu za eneo la kazi. Pia huhifadhi nakala ya Bot, mazungumzo na taratibu za kila kompyuta iliyounganishwa.",
    unavailable:
      "Seva hii inafanya kazi bila folda ya usakinishaji, kwa hiyo haitengenezi nakala rudufu. Hifadhi nakala ya folda ya data ya mahali inapofanyia kazi.",
    unavailableRestore:
      "Ili kurudi kwenye hali ya awali, simamisha container, rudisha data yake kutoka kwenye nakala rudufu inayohifadhiwa na mfumo unaoiendesha (Docker, Coolify), kisha uianzishe tena.",
    off: {
      title: "Hifadhi nakala ya eneo la kazi kwa ratiba",
      body: "Kila nakala rudufu husimbwa kwa ufunguo wa kurejesha data unaokaa nawe pekee. Bila ufunguo huo hakuna anayeweza kufungua nakala, hata Novogent.",
      start: "Washa nakala rudufu",
    },
    key: {
      title: "Ufunguo wako wa kurejesha data",
      body: "Uweke kwenye kidhibiti cha manenosiri, au uuchapishe na kuutunza mahali salama. Hufungua kila nakala rudufu itakayotengenezwa kuanzia sasa. Novogent haiuhifadhi na haiwezi kuuonyesha tena.",
      replacing:
        "Nakala rudufu za awali zitaendelea kufunguka kwa ufunguo wa zamani pekee. Tunza ufunguo huo hadi nakala hizo zifutwe.",
      copy: "Nakili",
      copied: "Umenakiliwa",
      save: "Hifadhi kama faili",
      fileName: "novogent-ufunguo-wa-kurejesha.txt",
      fileText:
        "# Ufunguo wa kurejesha data wa Novogent\n# Hufungua nakala rudufu zilizotengenezwa nao: novogent restore --key-file <faili hii>, au age -d -i <faili hii>.\n{{key}}\n",
      saved: "Nimehifadhi ufunguo wa kurejesha data",
      turnOn: "Washa nakala rudufu",
      useNew: "Tumia ufunguo mpya",
      failed: "Imeshindwa kutengeneza ufunguo. Jaribu tena.",
    },
    status: {
      title: "Hali",
      last: "Nakala ya mwisho",
      never: "Bado hakuna",
      next: "Nakala inayofuata",
      soon: "Baada ya dakika chache",
      running: "Inahifadhi nakala",
      now: "Hifadhi nakala sasa",
      failed: "Nakala rudufu ya mwisho ilishindwa",
    },
    steps: {
      hermes: "Inahifadhi nakala ya Bot",
      database: "Inahifadhi nakala ya rekodi za Novogent",
      memory: "Inahifadhi nakala ya kumbukumbu",
      archive: "Inasimba nakala rudufu",
      folder: "Inainakili kwenye folda",
      s3: "Inaipakia kwenye hifadhi ya S3",
    },
    problems: {
      off: "Nakala rudufu bado hazina ufunguo wa kurejesha data.",
      notInstalled: "Seva hii haitengenezi nakala rudufu.",
      busy: "Kuna nakala rudufu nyingine inayotengenezwa au kurejeshwa. Jaribu tena ikimalizika.",
      hermes:
        "Hermes imeshindwa kuhifadhi nakala yake. Hakikisha inafanya kazi, kisha ujaribu tena.",
      database: "Imeshindwa kusoma rekodi za Novogent.",
      archive: "Imeshindwa kuandika nakala rudufu. Angalia nafasi iliyobaki kwenye diski ya seva.",
    },
    missingMachines:
      "Nakala rudufu ya mwisho haina data ya kompyuta moja au zaidi zilizooanishwa. Ziunganishe upya na uhifadhi nakala tena kabla ya kurejesha eneo la kazi.",
    missingMemory:
      "Hifadhidata ya kumbukumbu haimo kwenye nakala rudufu ya mwisho kwa sababu huduma ya kumbukumbu ilikuwa imesimama. Angalia Mipangilio > Kumbukumbu.",
    missingHermesFiles:
      "Hermes iliacha faili chache nje ya nakala rudufu ya mwisho. Nyingine zote zimo.",
    folderFailed: "Nakala rudufu ya mwisho haikunakiliwa kwenye folda.",
    s3Failed: "Nakala rudufu ya mwisho haikupakiwa kwenye hifadhi ya S3.",
    kept: {
      title: "Kwenye seva",
      footer_one:
        "Ziko kwenye {{location}} katika seva. Kila mahali hubaki na nakala {{count}} ya karibuni zaidi.",
      footer_other:
        "Ziko kwenye {{location}} katika seva. Kila mahali hubaki na nakala {{count}} za karibuni zaidi.",
      incomplete: "Nakala isiyo kamili",
      memory: "pamoja na kumbukumbu",
      beforeRestore: "ilihifadhiwa kabla ya kurejesha",
      download: "Pakua nakala rudufu ya {{date}}",
      none: "Nakala rudufu ya kwanza itaonekana hapa ikikamilika.",
    },
    schedule: {
      title: "Wakati",
      shortcuts: "Machaguo ya haraka",
      nightly: "Kila usiku saa 04:00",
      sixHours: "Kila baada ya saa 6",
      hourly: "Kila saa",
      weekly: "Kila Jumapili saa 04:00",
      label: "Ratiba ya cron",
      hint: "Dakika, saa, siku ya mwezi, mwezi na siku ya wiki, kwa saa ya seva ({{zone}}).",
      next: "Zinazofuata: {{runs}}.",
      invalid:
        "Ratiba hiyo haiwezi kutumika. Andika sehemu tano, kwa mfano 0 4 * * * kwa kila usiku saa 04:00.",
      save: "Hifadhi",
      footer:
        "Seva ikikosa nakala rudufu kwa sababu ilikuwa imezimwa, nakala hiyo hutengenezwa mara seva inapowaka. “Hifadhi nakala sasa” hutengeneza moja wakati wowote.",
    },
    keep: {
      title: "Nakala za kuhifadhi",
      label: "Idadi ya nakala kila mahali",
      roomLabel: "Kikomo cha nafasi kila mahali, kwa GB",
      roomHint:
        "Acha wazi kama hutaki kikomo. Nakala za zamani zaidi hufutwa kwanza, na ya karibuni zaidi hubaki hata ikizidi kikomo.",
      roomInvalid: "Andika namba kamili ya GB, au acha wazi.",
      hint: "Nakala mpya ikitengenezwa, ya zamani zaidi hufutwa.",
      invalid: "Andika namba kamili kuanzia 1 hadi {{max}}.",
      save: "Hifadhi",
    },
    folder: {
      title: "Nakili kwenye folda",
      footer:
        "Folda iliyo kwenye kompyuta ya seva, kama vile diski nyingine au folda inayopakiwa na programu ya kusawazisha faili. Kila nakala rudufu hunakiliwa huko pia.",
      label: "Folda",
      hint: "Njia kamili ya folda iliyopo, kwa mfano /mnt/backup/novogent",
      none: "Hakuna",
      save: "Hifadhi",
      remove: "Acha kunakili",
      unwritable:
        "Novogent haiwezi kuandika kwenye folda hii. Hakikisha ipo na kwamba seva ina ruhusa ya kuandika humo.",
    },
    s3: {
      title: "Nakili kwenye hifadhi ya S3",
      footer:
        "Amazon S3, Cloudflare R2, Backblaze B2 au hifadhi yoyote yenye API ya S3. Kila nakala rudufu hupakiwa huko pia, ikiwa imesimbwa.",
      endpoint: "Endpoint",
      endpointHint:
        "Kwa mfano https://<account>.r2.cloudflarestorage.com au https://s3.eu-central-1.amazonaws.com",
      region: "Eneo",
      regionHint: "auto kwa Cloudflare R2",
      bucket: "Bucket",
      prefix: "Folda ndani ya bucket",
      prefixHint: "Si lazima. Huishia na /, kwa mfano novogent/",
      accessKeyId: "ID ya ufunguo wa ufikiaji",
      secretAccessKey: "Ufunguo wa siri wa ufikiaji",
      secretKept: "Acha wazi ili kubaki na uliohifadhiwa",
      save: "Hakikisha na uhifadhi",
      remove: "Acha kupakia",
      refused:
        "Hifadhi ya S3 imekataa funguo hizi ({{code}}). Angalia bucket na ruhusa za ufunguo.",
      unreachable: "Imeshindwa kufikia hifadhi ya S3. Angalia endpoint.",
      needsSecret: "Weka ufunguo wa siri wa ufikiaji.",
    },
    recovery: {
      title: "Ufunguo wa kurejesha data",
      newKey: "Tengeneza ufunguo mpya",
      newKeyHint: "Ikiwa huenda mtu mwingine ameuona ufunguo wa sasa",
    },
    turnOff: "Zima nakala rudufu",
    restore: {
      title: "Kurejesha",
      footer:
        "Novogent huhifadhi kwanza nakala ya seva hii ili uweze kutendua urejeshaji. Kurejesha hubadilisha data ya eneo la kazi na huondoa kila mtu kwenye akaunti yake. Bot aliyeondolewa kwa mtu baada ya nakala kutengenezwa harudi kwake. Kwenye kompyuta mpya, mwanzoni wamiliki pekee ndio hubaki na Bot wao. Ukitendua chini ya “Mabadiliko ya karibuni ya muundo” kwenye Muundo wa timu, kila mtu hurudishiwa wake kwa pamoja.",
      pairing:
        "Kwenye kila kompyuta iliyooanishwa, fungua programu ya kompyuta ya Novogent. Tumia faili ya kompyuta hiyo iliyo ndani ya nakala iliyorejeshwa, pamoja na msimbo mpya wa kuoanisha kutoka eneo la kazi.",
      start: "Rejesha nakala rudufu",
      startHint: "Kutoka kwenye seva, folda, hifadhi ya S3 au faili iliyo kwenye kifaa hiki",
      noService: {
        title: "Seva hii haiwezi kujianzisha upya",
        body: "Novogent husimama ili kurejesha nakala rudufu, na hapa hakuna huduma ya kuianzisha tena. Endesha novogent restore pamoja na faili ya nakala rudufu kwenye kompyuta ya seva.",
      },
      last: "Urejeshaji wa mwisho",
      stages: {
        fetching: "Inapakua nakala rudufu kutoka hifadhi ya S3",
        opening: "Inafungua nakala rudufu",
        undoPoint: "Inahifadhi nakala ya data ya sasa, ili urejeshaji uweze kutenduliwa",
        stopping: "Inasimamisha Novogent na Bot wake",
        hermes: "Inarejesha Bot",
        database: "Inarejesha rekodi za Novogent",
        workspace: "Inarejesha folda ya kazi",
        memory: "Inarejesha kumbukumbu",
        starting: "Inaanzisha Novogent tena",
      },
      restarting:
        "Novogent imesimama wakati nakala rudufu inarejeshwa. Ukurasa huu utaendelea wenyewe Novogent ikirudi.",
      done: "Seva hii imerejeshwa kutoka kwenye nakala rudufu ya {{date}}.",
      undo: "Ili kutendua, rejesha nakala rudufu iliyohifadhiwa kabla yake ({{backup}}) kwa ufunguo uleule wa kurejesha data.",
      changedUndo:
        "Sehemu ya nakala rudufu imesharejeshwa. Ili kurudi nyuma, rejesha nakala iliyohifadhiwa kabla yake ({{backup}}) kwa ufunguo uleule wa kurejesha data.",
      hermesNote: "Hermes iliacha baadhi ya faili nje.",
      hermesSays: "Ujumbe kutoka Hermes",
      workspaceAside: "Folda ya kazi iliyokuwa hapa sasa iko kwenye {{folder}} katika seva.",
      memoryFailed:
        "Imeshindwa kurejesha kumbukumbu. Angalia kinachohitajika kwenye Mipangilio > Kumbukumbu.",
      signIn:
        "Novogent imerudi na akaunti zilizo kwenye nakala rudufu. Ingia kwa akaunti mojawapo kama ilivyokuwa wakati huo ili uone urejeshaji uliishaje.",
      signInAction: "Ingia",
      notBack:
        "Novogent bado haijarudi. Pakia ukurasa huu upya baada ya dakika chache. Isiporudi, anzisha Novogent kwenye kompyuta ya seva.",
      problems: {
        notInstalled: "Seva hii haina usakinishaji wa kurejesha.",
        noService:
          "Hakuna huduma ya kuanzisha seva hii tena baada ya kurejesha. Endesha novogent restore kwenye kompyuta ya seva.",
        busy: "Kuna nakala rudufu inayotengenezwa au kurejeshwa. Jaribu tena ikimalizika.",
        updating: "Hermes inasasishwa. Rejesha baada ya sasisho kukamilika.",
        noFile: "Nakala rudufu haipo tena mahali ilipokuwa. Ichague tena.",
        fetch:
          "Imeshindwa kupakua nakala rudufu kutoka hifadhi ya S3. Angalia “Nakili kwenye hifadhi ya S3”, kisha ujaribu tena.",
        wrongKey: "Ufunguo huu wa kurejesha data haufungui nakala rudufu hii.",
        notABackup:
          "Novogent imeshindwa kuthibitisha nakala rudufu hii. Chagua nyingine iliyo kamili.",
        undoPoint:
          "Imeshindwa kuhifadhi kwanza nakala ya data ya sasa, kwa hiyo hakuna kilichorejeshwa.",
        hermesRefused:
          "Hermes imekataa nakala rudufu na haikurejesha chochote. Novogent hii haijabadilika.",
        failed: "Urejeshaji ulisimama kabla ya kukamilika.",
        lost: "Urejeshaji umeisha bila kuonyesha matokeo yake.",
      },
      sheet: {
        title: "Rejesha nakala rudufu",
        description:
          "Nakala utakayochagua itachukua nafasi ya data ya eneo la kazi iliyo kwenye seva hii.",
        backup: "Nakala rudufu",
        choose: "Chagua nakala rudufu",
        loadFailed: "Imeshindwa kuorodhesha nakala rudufu kwa sasa.",
        none: "Bado hakuna nakala rudufu hapa. Pakia moja kutoka kwenye kifaa hiki.",
        incomplete:
          "Unahitaji nakala rudufu kamili ili kurejesha eneo la kazi. Chagua nakala nyingine au pakia faili.",
        unverified: "Haijathibitishwa",
        checkOnOpen:
          "Faili hii haijathibitishwa. Novogent itaikagua kwa ufunguo wako wa kurejesha data kabla ya kubadilisha data yoyote.",
        places: {
          here: "Kwenye seva",
          folder: "Kwenye folda",
          s3: "Kwenye hifadhi ya S3",
        },
        unread: {
          folder:
            "Imeshindwa kusoma folda ya nakala rudufu, kwa hiyo nakala zake hazijaorodheshwa.",
          s3: "Imeshindwa kufikia hifadhi ya S3, kwa hiyo nakala zake hazijaorodheshwa.",
        },
        upload: "Pakia faili ya nakala rudufu",
        uploading: "Inapakia {{name}}: {{percent}}",
        uploaded: "Kutoka kwenye kifaa hiki: {{name}}",
        uploadFailed: "Upakiaji umesimama. Jaribu tena.",
        uploadNoRoom:
          "Diski ya seva haina nafasi ya nakala rudufu hii. Ongeza nafasi, kisha ujaribu tena.",
        cancelUpload: "Ghairi upakiaji",
        key: "Ufunguo wa kurejesha data",
        keyHint: "Ufunguo uliouhifadhi nakala rudufu zilipowashwa. Huanza na AGE-SECRET-KEY-PQ-1.",
        warning:
          "Novogent itahifadhi nakala ya data ya sasa, itaibadilisha, kisha itaondoa kila mtu kwenye akaunti yake. Ikishaanza upya, ingia kwa akaunti iliyo kwenye nakala rudufu.",
        run: "Rejesha",
      },
    },
    moving: {
      title: "Kuhamia kompyuta nyingine",
      steps:
        "Tengeneza nakala rudufu kamili, kisha uzime seva ya zamani ili Bot wafanye kazi mahali pamoja tu. Sakinisha Novogent kwenye kompyuta mpya. Fungua Mipangilio > Nakala rudufu, kisha upakie faili au uchague folda au hifadhi yake ya S3. Irejeshe kwa ufunguo wako wa kurejesha data.",
    },
  },
  remoteAccess: {
    title: "Ufikiaji wa mbali",
    intro:
      "Jinsi simu na kompyuta nyingine zinavyoifikia Novogent hii, ukiwa nyumbani, ofisini au popote.",
    now: "Sasa",
    alsoAt: "Hufunguka pia kwenye {{addresses}}.",
    choose: "Badilisha iwe",
    kinds: {
      local: "Kompyuta hii pekee",
      lan: "Mtandao wa ndani",
      cloudflare: "Cloudflare Tunnel",
      cloudflareToken: "Cloudflare Tunnel kwa tokeni",
      tailscale: "Tailscale",
      proxy: "Kikoa chako na reverse proxy",
    },
    hints: {
      local: "Hufunguka kwenye kompyuta hii pekee, kwa {{address}}.",
      lan: "Vifaa vilivyo kwenye mtandao huohuo hufungua {{address}}. Funguo za siri na arifa zinahitaji HTTPS, kwa hiyo huko ingia kwa nenosiri lako.",
      lanNone: "Kompyuta hii haina anwani ya mtandao wa ndani.",
      cloudflare:
        "Inapendekezwa ili uifikie ukiwa popote: anwani ya https isiyobadilika kwenye kikoa chako, bila kufungua port yoyote. Inahitaji akaunti ya Cloudflare yenye kikoa hicho.",
      cloudflareToken:
        "Kwa tunnel unayounda kwenye dashibodi ya Cloudflare: bandika tokeni yake hapa.",
      tailscaleReady:
        "Vifaa vyako vilivyo kwenye tailnet hufungua https://{{name}} Tailscale ikiwa imewashwa.",
      tailscaleStopped: "Tailscale imesakinishwa kwenye kompyuta hii lakini haijaunganishwa.",
      tailscaleMissing: "Tailscale haijasakinishwa kwenye kompyuta hii.",
      proxy: "Caddy, nginx au reverse proxy nyingine unayoiendesha mbele ya kompyuta hii.",
    },
    hostname: "Anwani kwenye kikoa chako",
    hostnameHint:
      "Kwa mfano novogent.example.com, bila https://. Kikoa lazima kiwe kwenye akaunti yako ya Cloudflare.",
    signedIn: "Kompyuta hii imeingia kwenye Cloudflare.",
    signInFirst:
      "Cloudflare itakutaka uingie kwanza: kiungo kitaonekana hapa, kisha utachagua kikoa na kuidhinisha.",
    tokenSteps:
      "Kwenye dashibodi ya Cloudflare, fungua Zero Trust, Networks, Tunnels, kisha uunde tunnel (Cloudflared). Ongeza public hostname ambayo service yake ni http://127.0.0.1:{{port}}, kisha unakili tokeni kutoka kwenye amri ya kusakinisha inayoonyeshwa hapo: ni maandishi marefu yaliyo baada ya --token.",
    tokenStepsSocket:
      "Kwenye dashibodi ya Cloudflare, fungua Zero Trust, Networks, Tunnels, kisha uunde tunnel (Cloudflared). Ongeza public hostname ambayo service yake ni unix:{{socket}}, kisha unakili tokeni kutoka kwenye amri ya kusakinisha inayoonyeshwa hapo: ni maandishi marefu yaliyo baada ya --token.",
    token: "Tokeni ya tunnel",
    tokenHint: "Hubaki kwenye kompyuta hii, na Novogent pekee ndiyo inaweza kuisoma.",
    proxyUrl: "Anwani ambayo watu hufungua",
    proxyUrlHint: "Kwa mfano https://novogent.example.com.",
    remoteProxy: "Proxy iko kwenye kompyuta nyingine",
    remoteProxyHint:
      "Hapo Novogent hupokea miunganisho kutoka kwenye mtandao, si kutoka kompyuta hii pekee.",
    proxyAddress: "Anwani ya IP ya kompyuta ya proxy",
    proxyAddressHint:
      "Kwa mfano 192.168.1.10. Novogent huwekea kila mgeni kikomo cha majaribio ya kuingia, na humtambua mgeni kupitia anwani hii pekee.",
    leaving:
      "Anwani ya ukurasa huu, {{address}}, itaacha kufanya kazi baada ya mabadiliko. Baadaye fungua {{next}}. Kompyuta hii hufungua http://localhost:{{port}} wakati wote.",
    passkeys:
      "Ufunguo wa siri hufanya kazi kwenye anwani ulipoundwa pekee. Kwenye anwani mpya, ingia mara moja kwa nenosiri lako, kisha uongeze ufunguo wa siri huko.",
    apply: "Tumia",
    applying: "Inaweka mabadiliko…",
    stop: "Simamisha",
    stopped: "Imesimamishwa. Hakuna kilichobadilika.",
    steps: {
      download: "Inapakua cloudflared",
      signIn: "Inakusubiri uingie kwenye Cloudflare",
      tunnel: "Inaandaa tunnel",
      route: "Inaelekeza anwani kwenye tunnel",
      serve: "Inawasha anwani ya tailnet",
    },
    starting: "Inaanza",
    signInTitle: "Ingia kwenye Cloudflare",
    signInBody:
      "Fungua ukurasa wa kuingia, chagua kikoa, kisha uidhinishe. Ukishaidhinisha, ukurasa huu utaendelea wenyewe. Kiungo hufanya kazi kwenye kifaa chochote.",
    signInOpen: "Fungua ukurasa wa Cloudflare",
    restarting: "Imehifadhiwa. Novogent inaanza upya kwa anwani mpya…",
    back: "Ufikiaji wa mbali umebadilishwa. Novogent sasa hufunguka kwenye {{address}}.",
    elsewhere:
      "Imehifadhiwa. Anwani hii imeacha kufanya kazi: fungua Novogent kwa anwani yake mpya.",
    openNew: "Fungua {{address}}",
    later: "Imehifadhiwa. Itaanza kutumika Novogent ikianza tena.",
    timeout: "Novogent bado haijarudi. Subiri kidogo, kisha upakie ukurasa huu upya.",
    proxySettings: "Weka mipangilio hii kwenye proxy yako. Imehifadhiwa pia kwenye {{folder}}.",
    done: "Nimemaliza",
    tryAgain: "Jaribu tena",
    replaceRecord: "Ielekeze hapa",
    notInstalled:
      "Novogent hii inafanya kazi bila kisakinishi, kwa mfano ndani ya container, kwa hiyo anwani yake huwekwa mahali inapoendeshwa.",
    answersAt: "Hufunguka kwenye {{addresses}}.",
    problems: {
      busy: "Kuna mabadiliko mengine yanayoendelea. Jaribu tena yakimalizika.",
      notInstalled:
        "Novogent hii inafanya kazi bila kisakinishi, kwa hiyo anwani yake huwekwa mahali inapoendeshwa.",
      hostname: "Andika anwani kama novogent.example.com, bila https://.",
      token: "Hiyo haionekani kuwa tokeni ya tunnel.",
      proxyUrl: "Andika anwani kamili, kama https://novogent.example.com.",
      proxyAddress: "Andika anwani ya IP, kama 192.168.1.10.",
      noLanAddress: "Kompyuta hii haina anwani ya mtandao wa ndani.",
      download:
        "Imeshindwa kupakua cloudflared. Angalia intaneti ya kompyuta hii, kisha ujaribu tena.",
      signIn:
        "Hukumaliza kuingia kwenye Cloudflare. Jaribu tena na uidhinishe kwenye ukurasa utakaofunguka.",
      tunnel: "Cloudflare haikuandaa tunnel. Jaribu tena baada ya muda mfupi.",
      recordExists:
        "{{host}} tayari inaelekezwa kwingine. Ungependa kuielekeza kwenye tunnel hii badala yake?",
      route:
        "Cloudflare haikuunda anwani. Hakikisha kikoa kiko kwenye akaunti ya Cloudflare uliyoingia.",
      tailscaleMissing:
        "Tailscale haijasakinishwa kwenye kompyuta hii. Isakinishe kutoka tailscale.com na uiunganishe, kisha ujaribu tena.",
      tailscaleStopped:
        "Tailscale imesakinishwa lakini haijaunganishwa. Iunganishe, kisha ujaribu tena.",
      addressUsed: "Eneo lingine la kazi linatumia anwani hii. Chagua hostname tofauti.",
      tailscaleServe:
        "Tailscale haikufungua anwani. Huenda ukahitaji kuwasha HTTPS ya tailnet kwenye admin console ya Tailscale.",
      failed: "Imeshindwa kubadilisha ufikiaji wa mbali. Jaribu tena.",
    },
  },
  keepAwake: {
    title: "Zuia kompyuta hii isilale",
    off: "Imezimwa",
    offHint: "Kompyuta hulala kwa ratiba yake, hata Bot wakiwa kazini.",
    working: "Bot wakiwa kazini",
    workingHint: "Kompyuta hailali ikiwa kuna Bot yeyote aliye kazini kwenye kompyuta hiyo.",
    always: "Wakati wote",
    alwaysHint: "Kompyuta hailali muda wote Novogent inapofanya kazi.",
    holding: "Kwa sasa imezuiwa isilale.",
    resting: "Kwa sasa haijazuiwa kulala.",
    lid: "Ukifunga kifuniko cha laptop, bado kompyuta italala.",
    notHere:
      "Hapa Novogent iko ndani ya container, kwa hiyo haiwezi kuzuia kompyuta isilale. Weka mpangilio wa kulala kwenye kompyuta inayoendesha container.",
    failed: "Imeshindwa kubadilisha. Jaribu tena.",
  },
  health: {
    title: "Hali ya mfumo",
    logs: "Rekodi za mfumo",
    logsLine: "Yale ambayo Hermes na seva hii ziliandika zikifanya kazi",
    hermesLogs: "Yale ambayo Hermes ilirekodi kwenye kompyuta hii",
    issues: "Matatizo ya mipangilio",
    issuesNone: "Kwenye kompyuta hii, Hermes haioni tatizo kwenye mipangilio ya Bot yeyote.",
    issuesCount_one: "Tatizo {{count}}",
    issuesCount_other: "Matatizo {{count}}",
    issuesFailed: "Imeshindwa kusoma matatizo ya mipangilio.",
    codex:
      "Kwa modeli za OpenAI, Codex ndiyo hujibu kwa niaba ya Bot huyu badala ya Hermes. Novogent haikubali hali hiyo: huko Bot hawezi kutumia kumbukumbu zake wala zana za Novogent.",
    codexLeave: "Tumia Hermes",
    codexLeaveFor: "Tumia Hermes kwa {{name}}",
    codexLeft: "Kuanzia jibu lijalo, {{name}} atatumia Hermes",
    codexFailed: "Imeshindwa kubadilisha. Jaribu tena.",
    error: "Hitilafu",
    warning: "Onyo",
    audit: "Ukaguzi wa usalama",
    auditRun: "Kagua sasa",
    auditRunning: "Inakagua vifurushi vya programu ambavyo Hermes hutumia…",
    auditNever: "Bado haijakaguliwa",
    auditClean_one:
      "Hakuna udhaifu wa usalama unaojulikana kwenye kifurushi {{count}} cha programu",
    auditClean_other:
      "Hakuna udhaifu wa usalama unaojulikana kwenye vifurushi {{count}} vya programu",
    auditFound_one: "Udhaifu {{count}} unaojulikana, vifurushi {{components}} vimekaguliwa",
    auditFound_other: "Udhaifu {{count}} unaojulikana, vifurushi {{components}} vimekaguliwa",
    auditAt: "Ilikaguliwa {{day}}, {{time}}",
    auditFailed: "Ukaguzi haukukamilika. Ujumbe kutoka Hermes:",
    auditStartFailed: "Imeshindwa kuanza ukaguzi. Jaribu tena.",
    auditPrivacy:
      "Kwenye kompyuta hii, Hermes hukagua vifurushi vya programu inavyotumia yenyewe, vya plugin zake na vya miunganisho ya Bot chaguomsingi. Hutuma majina na matoleo ya vifurushi pekee kwa OSV.dev, hifadhidata ya umma ya udhaifu wa usalama.",
    fixedIn: "Umerekebishwa kwenye {{versions}}",
    noFix: "Bado hakuna toleo lililorekebishwa",
    severity: {
      critical: "Hatari sana",
      high: "Kubwa",
      moderate: "Wastani",
      low: "Ndogo",
      unknown: "Haijapimwa",
    },
  },
  logs: {
    title: "Rekodi za mfumo",
    intro:
      "Mistari ya karibuni, mipya zaidi ikiwa mwishoni. Inaweza kuwa na kitu Bot alichosoma au kuandika, kwa hiyo ni wewe pekee unayeiona.",
    source: "Rekodi",
    bot: "Bot",
    level: "Kiwango",
    search: "Tafuta",
    searchHint: "Huonyesha mistari yenye maneno haya pekee.",
    refresh: "Pakia upya",
    sources: {
      errors: "Hitilafu",
      agent: "Kazi za Bot",
      gateway: "Gateway",
      mcp: "Miunganisho",
      update: "Masasisho ya Hermes",
      server: "Seva ya Novogent",
    },
    levels: {
      all: "Zote",
      info: "Taarifa",
      warning: "Maonyo",
      error: "Hitilafu",
    },
    lines: "Mistari ya rekodi",
    empty: "Hakuna mstari unaolingana.",
    noServerLog:
      "Seva hii haijasakinishwa kama huduma hapa, kwa hiyo rekodi zake ziko mahali Novogent ilipoanzishwa.",
    failed: "Imeshindwa kusoma rekodi.",
  },
  server: {
    title: "Seva",
    intro: "Jinsi Hermes inavyofanya kazi kwenye kompyuta hii.",
    status: "Hali",
    healthy: "Inafanya kazi vizuri",
    degraded: "Inahitaji kuangaliwa",
    hermes: "Hermes",
    plugin: "Plugin ya Novogent",
    pluginOff: "Haijawashwa",
    pluginStopped:
      "Vipengele vya eneo la kazi havitaonekana hadi plugin iwashwe. Kwenye gumzo, mwombe {{name}} awashe plugin ya novogent kwenye Hermes.",
    background: "Programu za ujumbe na taratibu",
    running: "Inafanya kazi",
    stopped: "Imesimama",
    backgroundStopped:
      "Taratibu na programu za ujumbe zitasubiri hadi ianze tena. Mwombe {{name}} kwenye gumzo aianzishe.",
    storage: "Hifadhi ya data",
    storageOk: "Iko sawa",
    storageDegraded: "Inahitaji kuangaliwa",
    unknown: "Haijulikani",
    apps: "Programu za ujumbe",
    appsCount: "{{connected}} kati ya {{configured}} zimeunganishwa",
    memory: "RAM",
    disk: "Diski",
    free: "Zimebaki {{free}} kati ya {{total}}",
    memoryElevated: "RAM inakaribia kujaa. Huenda Bot wakawa wa polepole.",
    memoryCritical: "RAM imekaribia kujaa kabisa. Huenda Hermes ikasimama hadi nafasi ipatikane.",
    diskElevated: "Nafasi kwenye diski inapungua.",
    diskCritical:
      "Diski imekaribia kujaa kabisa. Huenda kazi mpya zisihifadhiwe hadi nafasi ipatikane.",
    data: "Mahali Hermes huhifadhi data",
    dataLine:
      "Hapa ndipo Hermes huhifadhi magumzo, kumbukumbu, taratibu na ubao wa kazi wa kompyuta hii.",
    update: "Masasisho ya Hermes",
    checking: "Inaangalia…",
    upToDate: "Ni toleo la karibuni",
    updateAvailable: "Kuna toleo jipya la Hermes",
    behind_one: "Imebaki nyuma kwa badiliko {{count}}",
    behind_other: "Imebaki nyuma kwa mabadiliko {{count}}",
    updateUnknown: "Imeshindwa kuangalia masasisho kwa sasa.",
  },
  workspaces: {
    title: "Maeneo mengine ya kazi kwenye seva hii",
    refresh: "Pakia upya maeneo ya kazi",
    loadFailed: "Imeshindwa kupakia orodha ya maeneo ya kazi. Jaribu kuipakia upya.",
    empty: "Hili ndilo eneo pekee la kazi kwenye seva hii.",
    name: "Jina la eneo jipya la kazi",
    hint: "Kila eneo la kazi lina akaunti, Bot na faili zake.",
    invalid: "Andika jina lenye herufi 1 hadi 80.",
    create: "Unda eneo la kazi",
    making:
      "Hii inaweza kuchukua kama dakika moja, kisha litafunguka lenyewe. Ukiondoka kwenye ukurasa huu, maandalizi yanaendelea na unaweza kufungua eneo la kazi kutoka Mipangilio.",
    steps: {
      hermes: "Mahali pake ndani ya Hermes",
      plugin: "Muunganisho kati ya Hermes na Novogent",
      start: "Hifadhidata yake na uanzishaji wa kwanza",
    },
    createFailed:
      "Imeshindwa kuthibitisha kama eneo jipya la kazi limeundwa. Angalia orodha kabla ya kujaribu tena.",
    open: "Fungua",
    openNamed: "Fungua {{name}}",
    openFailed: "Imeshindwa kufungua eneo hili la kazi. Jaribu tena.",
    unavailable: "Halipatikani. Pakia orodha upya ili kuangalia tena.",
  },
  machines: {
    title: "Kompyuta za Hermes",
    primary: "Seva hii",
    unnamed: "Kompyuta {{id}}",
    add: "Oanisha kompyuta nyingine",
    empty: "Bado hakuna kompyuta iliyooanishwa.",
    refresh: "Pakia upya kompyuta",
    loadFailed: "Imeshindwa kupakia kompyuta zilizounganishwa na eneo hili la kazi.",
    state: {
      online: "Imeunganishwa",
      pending: "Inasubiri ukaguzi",
      offline: "Nje ya mtandao",
      paused: "Imesitishwa",
      unpaired: "Inahitaji kuoanishwa",
    },
    pending:
      "Kazi zimesitishwa hadi Novogent ikague kanuni, bajeti, plugin na ufikiaji wa faili wa eneo la kazi.",
    paused: "Unganisha upya ili kompyuta hii ifikie eneo la kazi tena.",
    unpaired: "Unda msimbo mpya wa kuoanisha ili kuunganisha kompyuta hii tena.",
    address: "Anwani ya kompyuta",
    version: "Toleo la Hermes",
    identity: "ID ya usakinishaji wa Hermes",
    seen: "Iliunganishwa mwisho",
    never: "Haijawahi",
    capabilities: "Vipengele vilivyoripotiwa",
    pluginFailed: "Imeshindwa kuangalia plugin ya Novogent.",
    noModules: "Hakuna moduli",
    roster: "Orodha ya Bot",
    busyInput: "Kumwandikia Bot akiwa kazini",
    none: "Hakuna kilichoripotiwa",
    name: "Jina la kompyuta",
    invalid:
      "Jina liwe na herufi au alama 1 hadi 64. Unaweza kutumia herufi, namba, nafasi, nukta, mistari ya chini, vistariungio na mabano.",
    create: "Pata msimbo wa kuoanisha",
    pairHelp:
      "Fungua kisakinishi cha programu shirikishi kwenye kompyuta nyingine. Weka anwani ya HTTPS ya eneo lako la kazi na msimbo huu unaotumika mara moja.",
    expires: "Muda wa msimbo huu unaisha {{time}}, na msimbo hupotea ukifunga dirisha hili.",
    expired: "Muda wa msimbo umekwisha. Funga dirisha hili na uombe msimbo mpya.",
    pairFailed: "Imeshindwa kupata msimbo. Angalia orodha ya kompyuta kabla ya kujaribu tena.",
    rename: "Badilisha jina",
    save: "Hifadhi jina",
    test: "Jaribu muunganisho",
    testing: "Inajaribu muunganisho…",
    testOk: "Kompyuta imejibu.",
    testFailed:
      "Kompyuta haijajibu. Hakikisha programu shirikishi inafanya kazi, kisha ujaribu tena.",
    disconnect: "Sitisha muunganisho",
    reconnect: "Unganisha upya",
    rotate: "Badilisha ufunguo wa kuoanisha",
    recoveryId: "ID ya kompyuta ya kurejesha kutoka nakala rudufu",
    rotateWarning:
      "Ukiunda msimbo, ufunguo wa sasa utaacha kufanya kazi papo hapo. Kompyuta hii lazima ioanishwe tena kabla ya kuunganishwa upya.",
    revoke: "Ondoa ufikiaji",
    revokeWarning:
      "Kompyuta hii haitaweza tena kufikia eneo hili la kazi. Kitendo hiki hakiwezi kutenduliwa. Data iliyo kwenye kompyuta hiyo itabaki huko.",
    saving: "Inahifadhi mabadiliko…",
    failed:
      "Imeshindwa kuthibitisha mabadiliko. Pakia upya orodha ya kompyuta kabla ya kujaribu tena.",
  },
  maintenanceRisk:
    "Matengenezo yanaweza pia kukatiza kazi kwenye {{names}}. Unganisha upya kompyuta zilizo nje ya mtandao, na upange pamoja sasisho au urekebishaji kwenye kompyuta zinazotumia Hermes moja.",
  unknownMachine: "kompyuta isiyotambulika",
  updates: {
    title: "Masasisho ya Novogent",
    notSetUp: "Toleo hili halina masasisho ya kiotomatiki. Haliangalii matoleo mapya lenyewe.",
    neverChecked: "Bado haijaangaliwa",
    checked: "Ni toleo la karibuni. Iliangaliwa mwisho {{time}}.",
    checkedWaiting: "Iliangaliwa mwisho {{time}}",
    check: "Angalia sasa",
    checking: "Inaangalia…",
    checkFailed: "Imeshindwa kuangalia masasisho. Jaribu tena.",
    loadFailed: "Imeshindwa kupakia masasisho ya Novogent.",
    problem: {
      unreachable:
        "Mara ya mwisho kuangalia, hakuna jibu lililopatikana. Novogent itajaribu tena baada ya takriban saa moja.",
      refused:
        "Mara ya mwisho kuangalia, kilipatikana kitu ambacho hakikusainiwa na watengenezaji wa Novogent. Hakikutumika, na toleo hili linaendelea kufanya kazi.",
      tooNew:
        "Kuna toleo jipya ambalo toleo hili haliwezi kulisoma. Endesha novogent update kwenye seva, au sakinisha programu ya kompyuta ya karibuni zaidi.",
      older:
        "Mara ya mwisho kuangalia, lilipatikana toleo la zamani kuliko lile lililoonekana awali. Halikutumika.",
    },
    quiet: {
      unreached:
        "Kwa wiki mbili sasa Novogent haijafikia anwani yake ya masasisho, kwa hiyo huenda inakosa masasisho ya usalama. Angalia intaneti ya seva.",
      old: "Novogent haijaona lolote jipya kwa miezi kadhaa. Ikiwa unajua kuna toleo jipya zaidi, huenda seva hii inashindwa kulifikia.",
    },
    waitingTitle: "Novogent {{version}}",
    urgency: {
      urgent: "Sasisho la dharura la usalama",
      security: "Sasisho la usalama",
      ordinary: "Toleo jipya",
    },
    when: "Litajisakinisha lenyewe baada ya {{from}}, Bot wako wakimaliza wanachofanya. Mwisho kabisa: {{latest}}.",
    postponed:
      "Limeahirishwa hadi {{from}}. Baada ya hapo litajisakinisha lenyewe. Mwisho kabisa: {{latest}}.",
    hold: {
      ordinary: "Litasakinishwa utakapoamua.",
      hermes:
        "Linahitaji Hermes {{hermes}} au toleo jipya zaidi. Sasisha kwanza Hermes hapa chini. Sasisho la Hermes haliwezi kutenduliwa, kwa hiyo Novogent haiisasishi yenyewe.",
      shared:
        "Novogent nyingine kwenye kompyuta hii inatumia Hermes hiyohiyo, kwa hiyo toleo hili halitajisakinisha lenyewe. Chagua wakati unaofaa, kisha ulisakinishe hapa.",
      off: "Usakinishaji wa kiotomatiki umezimwa, kwa hiyo linakusubiri.",
      takenBack:
        "Mtu fulani alirudi kwenye toleo lililotangulia, kwa hiyo hili halitajisakinisha lenyewe.",
      failed: "Usakinishaji umeshindikana mara kadhaa, kwa hiyo Novogent haitajaribu tena yenyewe.",
    },
    way: {
      container:
        "Novogent hii inaendeshwa kutoka kwenye image ya Docker. Ili upate matoleo mapya, sasisha image hiyo mahali unapoiendeshea.",
      noService:
        "Seva hii haina huduma ya chinichini, kwa hiyo haiwezi kujianzisha upya. Ili upate matoleo mapya, endesha novogent update kwenye seva.",
      development:
        "Hii ni nakala ya wasanidi programu. Hupata matoleo mapya pamoja na msimbo wake.",
      workspace:
        "Eneo la kwanza la kazi kwenye seva hii hushughulikia masasisho ya maeneo yote. Fungua mipangilio yake ili uyaone.",
    },
    notes: "Kinachobadilika",
    install: "Sakinisha sasa",
    postpone: "Ahirisha siku moja",
    installHint:
      "Novogent haitapatikana kwa dakika moja au mbili wakati wa kusakinisha. Bot wako wataendelea na kazi zao.",
    failedAction: "Haikufanikiwa. Ukurasa sasa unaonyesha hali ilivyo.",
    running: {
      starting: "Inasakinisha Novogent {{version}}. Inajiandaa…",
      downloading: "Inasakinisha Novogent {{version}}. Inapakua…",
      checking: "Inasakinisha Novogent {{version}}. Inakagua faili iliyopakuliwa…",
      installing:
        "Inasakinisha Novogent {{version}}. Novogent haitapatikana kwa dakika moja au mbili…",
    },
    lastDone: "Novogent {{version}} ilisakinishwa {{time}}.",
    lastFailed: "Usakinishaji wa Novogent {{version}} ulishindikana {{time}}. {{why}}",
    why: {
      busy: "Kulikuwa na nakala rudufu au mabadiliko mengine yanayoendelea. Novogent itajaribu tena.",
      download: "Upakuaji haukukamilika.",
      refused: "Faili iliyopakuliwa haikuwa toleo lililosainiwa, kwa hiyo haikutumika.",
      hermes: "Hermes iliyopo ni ya toleo la zamani kuliko linalohitajika.",
      update: "Toleo la awali bado linafanya kazi.",
      interrupted: "Usakinishaji ulikatizwa, na toleo la awali bado linafanya kazi.",
    },
    automatic: "Sakinisha masasisho ya usalama kiotomatiki",
    automaticHint:
      "Utapata ujumbe kabla na baada ya kila sasisho. Masasisho mengine husubiri hadi uyasakinishe.",
    automaticFailed: "Imeshindwa kubadilisha mpangilio huu. Jaribu tena.",
    tell: {
      willTitle: "Novogent {{version}} inarekebisha tatizo la usalama",
      willBody:
        "Itajisakinisha yenyewe baada ya {{from}}, Bot wako wakimaliza wanachofanya. Mwisho kabisa: {{latest}}. Unaweza kuiahirisha kwenye Mipangilio > Seva.\n\n{{notes}}",
      newTitle: "Novogent {{version}} imetoka",
      newBody: "Isakinishe kwenye Mipangilio > Seva wakati unaokufaa.\n\n{{notes}}",
      needsTitle: "Novogent {{version}} inarekebisha tatizo la usalama na inakusubiri",
      needs: {
        hermes:
          "Inahitaji Hermes {{hermes}} au toleo jipya zaidi. Sasisho la Hermes haliwezi kutenduliwa. Kwenye Mipangilio > Seva, sasisha kwanza Hermes, kisha usakinishe Novogent.",
        shared:
          "Novogent nyingine kwenye kompyuta hii inatumia Hermes hiyohiyo, kwa hiyo toleo hili halitajisakinisha lenyewe. Chagua wakati unaofaa, kisha ulisakinishe kwenye Mipangilio > Seva.",
        off: "Usakinishaji wa kiotomatiki umezimwa. Isakinishe kwenye Mipangilio > Seva.",
        container:
          "Novogent hii inaendeshwa kutoka kwenye image ya Docker. Sasisha image hiyo mahali unapoiendeshea.",
        noService: "Ili uisakinishe, endesha novogent update kwenye seva.",
      },
      doneTitle: "Novogent {{version}} imesakinishwa",
      doneBody: "Imechukua nafasi ya toleo la {{from}}. Kila kitu kinafanya kazi tena.",
      failedTitle: "Novogent {{version}} haikusakinishwa",
      failedBody:
        "Toleo la {{from}} bado linafanya kazi, na Novogent haitajaribu tena yenyewe. Angalia kilichotokea kwenye Mipangilio > Seva.",
      failedAgain:
        "Toleo la {{from}} bado linafanya kazi. Novogent itajaribu tena yenyewe. Angalia kilichotokea kwenye Mipangilio > Seva.",
      quietTitle: "Huenda Novogent inakosa masasisho",
      quietBody:
        "Seva hii haijapata taarifa mpya ya masasisho kwa muda mrefu. Angalia sababu kwenye Mipangilio > Seva.",
    },
  },
  hermesUpdate: {
    start: "Sasisha",
    startUntested: "Sasisha hata hivyo",
    untested: "Hermes {{version}} imetoka, bado haijajaribiwa na Novogent hii",
    untestedAny: "Hermes mpya imetoka, bado haijajaribiwa na Novogent hii",
    untestedHint:
      "Sasisho la Novogent litaleta toleo lililojaribiwa. Ukisasisha Hermes sasa, baadhi ya sehemu za Novogent huenda zikaacha kufanya kazi, na Novogent haiwezi kuirudisha Hermes kwenye toleo la awali.",
    ahead: "Hermes {{version}} ni mpya kuliko matoleo yaliyojaribiwa na Novogent hii",
    aheadFine:
      "Kila kitu ambacho Novogent hukihitaji kwenye Hermes bado kipo. Mabadiliko ya namna Hermes inavyofanya kazi hayangeonekana hapa.",
    aheadUnknown:
      "Novogent imeshindwa kuangalia kama kila kitu inachohitaji kwenye Hermes bado kipo.",
    aheadAffected:
      "Sehemu hizi huenda zisifanye kazi hadi Novogent isasishwe: {{parts}}. Hermes haitoi tena kitu ambacho sehemu hizo hutumia.",
    part: {
      connection: "muunganisho na Hermes",
      plugin: "plugin ya Novogent kwenye Hermes",
      chat: "gumzo",
      bots: "Bot",
      groups: "vikundi",
      models: "modeli na akaunti",
      connections: "miunganisho",
      passwords: "manenosiri na funguo",
      abilities: "uwezo",
      tasks: "kazi",
      routines: "taratibu",
      memory: "kumbukumbu",
      files: "faili",
      messaging: "programu za ujumbe",
      computer: "kompyuta ya Bot",
      voice: "sauti",
      apps: "programu",
      settings: "mipangilio ya seva",
    },
    starting: "Inaanza kusasisha…",
    waiting: "Inasubiri kazi za {{names}} zimalizike. Hadi hapo Hermes haibadilishi chochote.",
    waitingAnyone:
      "Inasubiri kazi zinazoendelea zimalizike. Hadi hapo Hermes haibadilishi chochote.",
    waitLeft_one:
      "Kazi ikiendelea kwa zaidi ya dakika {{count}}, sasisho litasimama bila kubadilisha chochote.",
    waitLeft_other:
      "Kazi ikiendelea kwa zaidi ya dakika {{count}}, sasisho litasimama bila kubadilisha chochote.",
    stopWork: "Simamisha kazi zao na usasishe sasa",
    cancel: "Ghairi sasisho",
    cancelling: "Inaghairi sasisho…",
    updating: "Inasasisha Hermes…",
    fitting: "Hermes imesasishwa. Novogent inajiandaa kuitumia…",
    steps: "Hatua za Hermes",
    passed: "Chaguo hilo halipo tena.",
    restarting: "Hermes mpya imesakinishwa. Novogent inaanza upya ili kuitumia…",
    restartingVersion: "Hermes {{version}} imesakinishwa. Novogent inaanza upya ili kuitumia…",
    done: "Hermes mpya iko tayari, na Bot wako wanapatikana tena.",
    doneVersion: "Hermes {{version}} iko tayari, na Bot wako wanapatikana tena.",
    note: "Hermes imekuachia jambo moja la kufanya:",
    notReached:
      "Hermes imesasishwa, lakini Novogent bado haiwezi kuifikia. Rekebisha muunganisho ili ipatikane tena.",
    failed: "Sasisho halikukamilika. Bot asipojibu, rekebisha muunganisho.",
    refused: "Hermes haikuanza kusasisha.",
    lost: "Novogent imeshindwa kuendelea kufuatilia sasisho. Angalia tena baada ya muda mfupi, na urekebishe muunganisho Bot asipojibu.",
    cancelled: "Sasisho limeghairiwa. Hakuna kilichobadilika.",
    notInstalled:
      "Seva hii haitumii usakinishaji ambao Novogent inaweza kusasisha, kwa hiyo Hermes husasishwa mahali iliposakinishwa.",
    elsewhere:
      "Hermes hii husasishwa pamoja na kinachoiendesha, kama vile image ya container yake, si kutoka hapa.",
    hermesSays: "Ujumbe kutoka Hermes",
  },
  whatsNew: {
    title: "Mambo mapya",
    heading: "Mapya kwenye Novogent {{version}}",
    intro: "Novogent imesasishwa. Haya ndiyo yaliyoongezwa.",
    row: "Mambo mapya",
    rowHint: "Yaliyoletwa na toleo hili la Novogent",
    done: "Nimeelewa",
    open: "Fungua",
    notes: {
      makingBot: {
        title: "Tazama Bot mpya akiandaliwa",
        body: "Hermes ikimwandaa Bot mpya, ukurasa wake huonyesha kila hatua inapokamilika. Unaweza kuondoka: Bot ataendelea kuandaliwa.",
      },
      languageLook: {
        title: "Lugha na mwonekano wako tangu mwanzo",
        body: "Mtu mpya huchagua kwanza lugha na mwonekano wa kifaa chake. Lugha huanza na ile ya kifaa, au Kiingereza ikiwa haipo.",
      },
      securityUpdates: {
        title: "Masasisho ya usalama hujisakinisha yenyewe",
        body: "Novogent sasa husakinisha yenyewe masasisho yake ya usalama na kumjulisha mmiliki. Pale isipoweza, kwa mfano kwenye Docker, mmiliki huona taarifa inayoeleza la kufanya. Mmiliki anaweza kuzima usakinishaji wa kiotomatiki kwenye Mipangilio > Seva.",
      },
      botsCall: {
        title: "Bot wanaweza kukupigia simu",
        body: "Bot anaweza kukupigia simu ndani ya Novogent ukimwomba au kukiwa na jambo muhimu. Unachagua Bot wanaoweza kupiga simu na wakati wanaoweza kupiga.",
      },
      setupInChat: {
        title: "Fanya maandalizi kwa kuzungumza na Bot",
        body: "Bot mkuu humwongoza mmiliki hatua kwa hatua kwenye gumzo. Mmiliki akikubali, Bot hufanya sehemu kubwa ya maandalizi yeye mwenyewe.",
      },
      designedCards: {
        title: "Kadi nzuri zaidi kutoka kwa Bot wako",
        body: "Anachochora Bot kwenye jibu sasa hukaa kwenye kadi yenye nafasi pembeni, pamoja na fonti na aikoni zake. Bot huanza na miundo kumi na mitano iliyo tayari, na huambiwa maandishi yakiwa magumu kusomeka au yakitoka nje ya kadi.",
      },
      cardsEverywhere: {
        title: "Kadi zilizochorwa hazitegemei tovuti nyingine",
        body: "Kadi anayochora Bot haisubiri tena fonti au mitindo kutoka tovuti nyingine, na huonekana pia ukifungua Novogent kwa anwani isiyo na https.",
      },
      repliesStay: {
        title: "Majibu hubaki mahali pake",
        body: "Jibu, au ukurasa uliofungua kutoka kwenye jibu kwa skrini nzima, haufungwi tena wala kupotea kwa muda jibu linalofuata la Bot likianza mara baada yake.",
      },
      onAMac: {
        title: "Imejaribiwa kwenye Mac",
        body: "Novogent sasa imejaribiwa kwenye Mac yenye Apple silicon: programu ya kompyuta, seva inayofanya kazi chinichini, masasisho yake na Cloudflare Tunnel.",
      },
      pullToRefresh: {
        title: "Vuta ili kupakia upya kwenye simu",
        body: "Kwenye programu iliyoongezwa kwenye Skrini ya kwanza ya simu, vuta ukurasa chini kutoka juu ili uupakie upya kwa toleo la karibuni.",
      },
      pagesAfterUpdate: {
        title: "Kurasa hufunguka baada ya sasisho",
        body: "Ukurasa ulioachwa wazi kabla ya sasisho hupakia toleo jipya wenyewe, badala ya kukwama kwenye hitilafu.",
      },
      memoryCap: {
        title: "Kumbukumbu hufanya kazi na modeli zaidi",
        body: "Kumbukumbu sasa huomba jibu kutoka kila modeli kwa namna modeli hiyo inavyotarajia, kwa hiyo modeli kama DeepSeek zinaweza kuchota mafunzo kutoka kwenye mazungumzo.",
      },
      notePlaces: {
        title: "Arifa hufungua mahali pake",
        body: "Arifa ya jibu la Bot hufungua gumzo lake kwenye jibu hilo, hata kwenye programu iliyoongezwa kwenye Skrini ya kwanza ya simu. Ombi la kuchukua udhibiti wa kompyuta hufungua ombi hilo.",
      },
      memoryFormat: {
        title: "Kumbukumbu hujifunza kwa modeli zaidi",
        body: "Modeli ya kumbukumbu inayokataa muundo wa jibu unaoombwa sasa hujibu bila muundo huo, kwa hiyo mafunzo ya mazungumzo yanaendelea kuhifadhiwa.",
      },
      liveChat: {
        title: "Majibu unayoweza kuyafuatilia",
        body: "Jibu huonekana Bot anapoliandika, hata kwenye simu. Ujumbe uliohaririwa huonekana papo hapo, na maandishi ya hatua za Bot yanaweza kunakiliwa.",
      },
      pauseAll: {
        title: "Sitisha wote",
        body: "Swichi moja husitisha kila Bot: taratibu na zamu mpya husubiri hadi mtu awaruhusu kuendelea, na kazi zilizokwisha kuanza humalizika.",
      },
      forYou: {
        title: "“Kwa ajili yako” sasa ni orodha",
        body: "Yanayokusubiri hukaa kwenye orodha moja, mapya yakiwa juu. Kila moja hufunguka kando yake, na unaweza kulijibu na kulitendua hapohapo.",
      },
      views: {
        title: "Mionekano ya data ya Bot",
        body: "Bot wanaweza kutumia tena mwonekano uliohifadhiwa kuonyesha matokeo kwenye majibu. Fungua Mionekano ili uone au uondoe mionekano ya eneo lako la kazi.",
      },
      calls: {
        title: "Simu zinazokusikia moja kwa moja",
        body: "Kwenye simu, Bot hukusikia unapozungumza, hujibu kwa lugha yako na huanza kuongea sauti yake ikiwa bado inatengenezwa.",
      },
      planBudget: {
        title: "Kilichobaki kwenye kifurushi",
        body: "Kwa Bot anayelipiwa kwa kifurushi, ukurasa wa Bajeti huonyesha kiasi kilichobaki kwenye kifurushi hicho.",
      },
      restoreBackup: {
        title: "Rejesha nakala rudufu ndani ya programu",
        body: "Wewe au Bot mnaweza kurejesha eneo la kazi kutoka kwenye nakala kwenye ukurasa wa Nakala rudufu.",
      },
      usageHistory: {
        title: "Historia ya matumizi",
        body: "Gharama za Bot na tokeni walizotumia, kwa kila huduma, modeli na Bot, kwa siku 7, 30 au 90.",
      },
      pageLinks: {
        title: "Viungo vya ukurasa sahihi",
        body: "Bot akikuelekeza kwenye mpangilio, kiungo chake hufungua ukurasa huo ndani ya programu. Kikiwa peke yake, huonekana kama kadi.",
      },
      reviews: {
        title: "Kagua machaguo ya Bot moja baada ya lingine",
        body: "Idhinisha, badilisha kwa dokezo au ruka kila chaguo ambalo Bot anakuomba ukague, kisha uyatume yote pamoja.",
      },
      tasksLine: {
        title: "Kazi za Bot juu ya gumzo lake",
        body: "Mstari ulio juu ya sehemu ya kuandika ujumbe huorodhesha kazi ambazo Bot bado hajafanya, na kila kazi hufunguka kutoka hapo.",
      },
      learning: {
        title: "Chagua jinsi Bot anavyojifunza",
        body: "Kwenye ukurasa wa kumbukumbu wa Bot, washa au zima kujifunza kwake mwenyewe, au mtake aulize kabla ya kuhifadhi kitu.",
      },
      filePanel: {
        title: "Faili hufunguka kando ya gumzo",
        body: "Faili anayokukabidhi Bot hufunguka kwenye paneli ya kando, kwa hiyo unaisoma bila kuondoka kwenye mazungumzo.",
      },
    },
  },
  about: {
    title: "Kuhusu",
    versionRow: "Toleo",
    hermes: "Hermes",
    connection: "Muunganisho",
    connected: "Imeunganishwa",
    notConnected: "Haijaunganishwa",
    chats: "Mahali magumzo yako yanapohifadhiwa",
    chatsLine: "Kwenye Hermes ndani ya seva hii.",
    license: "Leseni",
    licenseLine:
      "PolyForm Noncommercial 1.0.0. Matumizi ya kibiashara yanahitaji leseni ya kibiashara kutoka Novogent.",
    diagnostics: "Pakua faili ya uchunguzi",
    diagnosticsPreparing: "Inaandaa…",
    diagnosticsFooter:
      "Matoleo na mipangilio kwa ajili ya msaada wa kiufundi. Funguo huonyeshwa tu kama zimewekwa au hazijawekwa, na hakuna ujumbe, kumbukumbu wala faili ndani yake. Hakuna kinachotumwa popote.",
    diagnosticsFailed: "Imeshindwa kuandaa faili ya uchunguzi. Jaribu tena.",
  },
};
