import type { Translated } from "../../translation";

export const installer: Translated = {
  common: {
    yes: "bẹ́ẹ̀ ni",
    no: "rárá",
    cancelled: "Ó ti dúró. Àwọn ìgbésẹ̀ tó ti parí wà bí wọ́n ṣe wà; tún àṣẹ náà lò láti tẹ̀síwájú.",
    needsAnswer:
      "Kò sí ìdáhùn fún “{{question}}”. Lo àṣẹ náà nínú terminal, tàbí fi ìdáhùn náà kún àṣẹ gẹ́gẹ́ bí àṣàyàn (novogent help).",
  },
  companion: {
    title: "So Hermes mọ́ ibi iṣẹ́ tó ti wà",
    origin:
      "Kọ àdírẹ́sì HTTPS ibi iṣẹ́ náà. Lórí sáfà fúnra rẹ̀, o lè lo http://127.0.0.1 pẹ̀lú port sáfà.",
    name: "Fún Hermes orí kọ̀ǹpútà yìí ní orúkọ. Orúkọ kan náà ni kí o lò tí o bá fẹ́ tún un so pọ̀.",
    invalidName:
      "Lo lẹ́tà kékeré a sí z, nọ́ńbà tàbí àmì ìsopọ̀ (-), 1 sí 32. Fi lẹ́tà tàbí nọ́ńbà bẹ̀rẹ̀.",
    invalidOrigin: "Àdírẹ́sì ibi iṣẹ́ nìkan ni kí o kọ. Ìsopọ̀ láti òkèèrè nílò HTTPS.",
    secret: "Kọ kóòdù ìsopọ̀ ìlò ẹ̀ẹ̀kan tó wà ní Ààtò > Sáfà nínú ibi iṣẹ́ rẹ.",
    code: "Kọ kóòdù ìsopọ̀ náà tán pátápátá.",
    restore: "Ṣé o fẹ́ mú Hermes tó sọnù padà láti inú ẹ̀dà ìpamọ́ ibi iṣẹ́ tó wà lórí kọ̀ǹpútà yìí?",
    renewCode:
      "Ní Ààtò > Sáfà, gba kóòdù tuntun fún Hermes tó sọnù náà, kí o sì kọ ọ́ síbí. Kóòdù náà ló ń fi ibi iṣẹ́ náà hàn.",
    backupFile: "Kọ ọ̀nà kíkún sí ẹ̀dà ìpamọ́ .age ti olùdarí lórí kọ̀ǹpútà yìí.",
    invalidFile: "Kọ ọ̀nà kíkún sí fáìlì .age tó wà lóòótọ́.",
    installation: "Ṣàdàkọ ID Hermes tó sọnù náà láti Ààtò > Sáfà, kí o sì kọ ọ́ síbí.",
    invalidInstallation: "Kọ ID náà tán, pẹ̀lú àwọn àmì ìsopọ̀ (-) inú rẹ̀.",
    restoring: "Ń mú Hermes tí o yàn padà",
    restoreFailed:
      "Hermes yìí kò ṣeé mú padà. Yẹ ẹ̀dà ìpamọ́, ibi iṣẹ́ àti ID náà wò. Tí o bá fẹ́ mú òmíràn padà, lo orúkọ tuntun.",
    incomplete:
      "Dátà ti wà nínú fódà yìí. Láti mú ẹ̀dà ìpamọ́ padà, tún bẹ̀rẹ̀ pẹ̀lú orúkọ tí o kò tíì lò.",
    retry:
      "Hermes yìí ṣì ń dúró kí o so ó pọ̀. Ṣí ètò ìfisórí-ẹ̀rọ, lo orúkọ àti àdírẹ́sì ibi iṣẹ́ kan náà, kí o sì gba kóòdù tuntun fún un ní Ààtò > Sáfà.",
    foreign: "Ibi iṣẹ́ mìíràn ló ni orúkọ yìí. Yan orúkọ tuntun.",
    busy: "Ìsopọ̀ tàbí àtúnṣe ń lọ lọ́wọ́ lórí Hermes yìí. Dúró kó parí.",
    protected: "Hermes mìíràn tún wà nínú fódà yìí. Yọ Novogent kúrò láìpa dátà rẹ̀ rẹ́.",
    options:
      "O lè tọ́jú ìsopọ̀ yìí láìmú Hermes dójú ìwọ̀n àti láìpa dátà rẹ̀ rẹ́. Yọ --hermes àti --purge kúrò.",
    missing: "Kò sí Hermes tó so pọ̀ tó ń jẹ́ orúkọ yẹn. Yẹ orúkọ náà wò tàbí tún Hermes so pọ̀.",
    incompatible:
      "Ìsopọ̀ yìí nílò Hermes {{min}} tàbí èyí tó tuntun jù ú lọ, pẹ̀lú gateway client rẹ̀. Yẹ ẹ̀yà tó wà lórí kọ̀ǹpútà yìí wò.",
    working:
      "Kò dájú pé ọwọ́ àwọn Bot ti dilẹ̀. Yẹ Hermes wò, kí o sì dúró kí iṣẹ́ tó ń lọ lọ́wọ́ parí.",
    older:
      "Ẹ̀yà tó wà nínú àkójọ yìí ti pẹ́ ju èyí tó wà lórí ẹ̀rọ lọ. Lo rollback pẹ̀lú orúkọ kan náà.",
    affected: "Àyípadà yìí máa kan {{bots}} lórí {{name}}.",
    maintained: "{{name}} ti tún so mọ́ ibi iṣẹ́ pẹ̀lú Novogent {{version}}.",
    removed:
      "Ètò ìsopọ̀ àti àwọn ẹ̀yà tó wà lórí ẹ̀rọ ti kúrò. Fódà Hermes, ìsopọ̀ àti ibi iṣẹ́ kò yí padà.",
    maintenanceFailed:
      "Àtúnṣe náà kùnà. Yẹ àwọn fáìlì Hermes yìí àti ìsopọ̀ rẹ̀ mọ́ ibi iṣẹ́ wò kí o tó tún gbìyànjú.",
    recovered: "Ẹ̀yà tó ṣáájú ti padà. Tún àṣẹ náà lò láti tún àyípadà náà gbìyànjú.",
    recoveryFailed:
      "Ìmúpadà kò parí. Yẹ Hermes àti ìsopọ̀ ibi iṣẹ́ wò, kí o sì lo repair pẹ̀lú orúkọ kan náà.",
    unavailable: "Ètò abẹ́lẹ̀ kò lè ṣiṣẹ́ lórí kọ̀ǹpútà yìí.",
    pairing: "Ń yẹ ibi iṣẹ́ àti Hermes wò",
    failed:
      "Ìsopọ̀ náà kò ṣeé fìdí múlẹ̀. Yẹ àdírẹ́sì náà wò, kí o sì gba kóòdù tuntun lọ́wọ́ olùdarí ibi iṣẹ́.",
    done: "Hermes ti so pọ̀. Wo ibi tí àyẹ̀wò àyè dé ní Ààtò > Sáfà.",
  },
  help: {
    companion: "So Hermes mìíràn mọ́ ibi iṣẹ́ tó ti wà",
    usage: "Bí a ṣe ń lò ó: novogent <command> [àṣàyàn]",
    onboard: "Fi Novogent sórí kọ̀ǹpútà yìí, tàbí tún un fi sórí rẹ̀",
    doctor: "Yẹ kọ̀ǹpútà yìí, Hermes rẹ̀ àti Novogent wò láìyí ohunkóhun padà",
    repair: "Wá Hermes lẹ́ẹ̀kan sí i, kí o sì tún ohun tí kò jẹ́ kí Novogent kàn sí i ṣe",
    status: "Fi ipò Novogent hàn àti bóyá ó ń dáhùn",
    control: "Bẹ̀rẹ̀ sáfà (àti tunnel rẹ̀), dá a dúró tàbí tún un bẹ̀rẹ̀",
    logs: "Fi ohun tí sáfà kọ hàn; -f máa ń bá a lọ, --tunnel máa ń fi ti tunnel hàn",
    update:
      "Fi ẹ̀yà yìí sórí ẹ̀rọ kí o sì tún bẹ̀rẹ̀; ó máa kọ́kọ́ mú Hermes dójú ìwọ̀n tí ẹ̀yà yìí bá nílò rẹ̀, tàbí tí o bá lo --hermes",
    updateCheck:
      "Dán ìmúdójúìwọ̀n náà wò lórí ẹ̀dà dátà, kí o sì sọ ohun tó máa ṣe; ẹ̀yà tó ń ṣiṣẹ́ máa wà bó ṣe wà",
    rollback: "Padà sí ẹ̀yà tó wà lórí ẹ̀rọ ṣáájú èyí",
    connect: "Yí ọ̀nà tí èèyàn ń gbà wọ Novogent padà",
    quick: "Ṣí àdírẹ́sì ìta gbangba fúngbà díẹ̀ láìsí àkáǹtì Cloudflare, títí o fi máa tẹ Ctrl+C",
    serve: "Jẹ́ kí sáfà ṣiṣẹ́ nínú terminal yìí (èyí ni ètò abẹ́lẹ̀ ń lò)",
    uninstall: "Yọ ètò abẹ́lẹ̀ àti àwọn ẹ̀yà tó wà lórí ẹ̀rọ kúrò; --purge máa ń pa dátà rẹ́ pẹ̀lú",
    backup: "Ṣe ẹ̀dà ìpamọ́ gbogbo Novogent yìí báyìí, bíi ti èyí tó ní àkókò",
    restore: "Fi ẹ̀dà ìpamọ́ rọ́pò dátà Novogent yìí; ó máa béèrè kọ́kọ́rọ́ ìmúpadà rẹ̀",
    options: "Àṣàyàn:",
    home: "Fódà Novogent (àtilẹ̀wá ni ~/.novogent)",
    lang: "Èdè tí àwọn ọ̀rọ̀ yìí máa fi hàn",
    yes: "Má béèrè ohunkóhun, lo ìdáhùn àtilẹ̀wá fún ìbéèrè kọ̀ọ̀kan",
    access: "Ọ̀nà tí èèyàn máa gbà wọ Novogent, láìbéèrè",
    memory: "Ṣètò Honcho ìrántí nínú Docker tàbí má ṣètò rẹ̀, láìbéèrè",
  },
  system: {
    title: "Kọ̀ǹpútà yìí",
    checking: "Ń yẹ kọ̀ǹpútà yìí wò",
    checked: "Àyẹ̀wò kọ̀ǹpútà ti parí",
    lowMemory: "RAM kọ̀ǹpútà yìí kò tó 2 GB. Àwọn Bot lè máa falẹ̀ tàbí kí wọ́n dúró.",
    lowDisk: "Àyè dísìkì tó ṣẹ́ kù kò tó 5 GB.",
    inContainer:
      "Ó jọ pé inú container ni èyí. Nínú container, Novogent image (deploy/docker) ló rọrùn jù.",
  },
  node: {
    looking: "Ń wá Node tí sáfà Novogent máa lò",
    hermes: "Node {{version}} láti ọ̀dọ̀ Hermes",
    system: "Node {{version}} lórí kọ̀ǹpútà yìí ({{path}})",
    installing: "Ń ní kí Hermes fi Node tirẹ̀ sórí ẹ̀rọ",
    installFailed: "Hermes kò lè fi Node rẹ̀ sórí ẹ̀rọ (kóòdù {{code}}).",
    missing:
      "Hermes àti kọ̀ǹpútà yìí kò ní Node {{min}} tàbí èyí tó tuntun jù ú lọ, Hermes kò sì lè fi sórí ẹ̀rọ.",
  },
  report: {
    os: "{{name}} ({{arch}})",
    memory: "RAM: {{free}} GB ló ṣófo nínú {{total}} GB",
    disk: "Dísìkì: {{free}} GB ló ṣófo",
    service: "Ètò abẹ́lẹ̀: {{manager}}",
    serviceNone:
      "Kò sí ohun tó ń bójú tó ètò abẹ́lẹ̀; Novogent máa ṣiṣẹ́ nígbà tí terminal bá wà ní ṣíṣí nìkan",
    linger:
      "Ètò abẹ́lẹ̀ {{user}} máa ń dúró tó bá ti jáde. Kí Novogent lè máa ṣiṣẹ́ lọ, lo àṣẹ yìí lẹ́ẹ̀kan: sudo loginctl enable-linger {{user}}",
    container: "Ó ń ṣiṣẹ́ nínú container",
    root: "Ó ń ṣiṣẹ́ gẹ́gẹ́ bí root. Àkáǹtì lásán ló ní ààbò jù fún àwọn Bot.",
    tools: "Ohun tó rí: {{tools}}",
    hermesNone: "Kò sí Hermes lórí kọ̀ǹpútà yìí",
    hermesBroken: "kò ṣiṣẹ́: {{error}}",
    hermesMethod: "{{method}} ló fi sórí ẹ̀rọ, ó wà nínú {{dir}}",
    hermesOld: "ó ti pẹ́ ju {{min}} lọ, ẹ̀yà Hermes tó pẹ́ jù tí Novogent lè lò",
    hermesNoClient: "Hermes yìí kò ní gateway client fún Node; mú un dójú ìwọ̀n",
    hermesDesktop: "Áàpù Hermes fún kọ̀ǹpútà wà lórí ẹ̀rọ: {{path}}",
    hermesContainer: "Hermes kan ń ṣiṣẹ́ nínú container: {{name}}",
    homeMissing: "{{path}} kò tíì sí",
    home: "{{path}}",
    homeProfiles_other: "Aṣojú {{count}}: {{names}}",
    homeModel: "Módẹ́lì: {{model}} ({{provider}})",
    homeNoModel: "O kò tíì yan módẹ́lì",
    homeGatewayUp: "Hermes gateway ń ṣiṣẹ́ (v{{version}})",
    homeGatewayDown: "Hermes gateway kò ṣiṣẹ́",
    homePluginOn: "Ó ti tan plugin Novogent ({{target}})",
    homePluginOff: "Ó ti so plugin Novogent mọ́ ọn, àmọ́ kò tíì tàn án ({{target}})",
    homeBotMode: "Àwọn Bot Novogent ti wà nínú rẹ̀",
  },
  hermes: {
    title: "Hermes",
    looking: "Ń wá Hermes",
    shared:
      "Ó dúró nítorí pé àyípadà sí Hermes lè dá iṣẹ́ dúró lórí {{names}}. Wo àwọn tó jọ ń lo Hermes yìí kí o tó mú un dójú ìwọ̀n tàbí tún un ṣe.",
    unknown: "Novogent kan tí a kò dá mọ̀ lórí kọ̀ǹpútà yìí",
    found_other: "Ó rí Hermes {{count}}",
    oldQuestion: "Hermes {{version}} ti pẹ́ ju {{min}} lọ. Kí ni kó ṣe?",
    update: "Mú Hermes yìí dójú ìwọ̀n",
    install: "Fi Hermes tuntun sórí ẹ̀rọ láti orísun rẹ̀ gangan",
    stop: "Dúró síbí",
    stopHint: "Fi Hermes sórí ẹ̀rọ fúnra rẹ, lẹ́yìn náà tún bẹ̀rẹ̀",
    missingQuestion: "Kò sí Hermes tí Novogent lè lò lórí kọ̀ǹpútà yìí. Ṣé kó fi sórí ẹ̀rọ báyìí?",
    namedBroken:
      "Hermes tí o yàn fún Novogent kò ṣiṣẹ́ ({{bin}}: {{problem}}). Kò sí ohun tó yí padà. Tún Hermes yẹn ṣe tàbí yan òmíràn, lẹ́yìn náà tún bẹ̀rẹ̀.",
    namedNoClient:
      "Hermes tí o yàn fún Novogent ({{bin}}) kò ní gateway client tí Novogent ń lò. Kò sí ohun tó yí padà. Mú Hermes yẹn dójú ìwọ̀n tàbí yan òmíràn, lẹ́yìn náà tún bẹ̀rẹ̀.",
    stopped: "Ó ti dúró. Fi Hermes sórí ẹ̀rọ ({{url}}), lẹ́yìn náà tún novogent onboard lò.",
    stopped_app:
      "Ó ti dúró. Fi Hermes sórí ẹ̀rọ ({{url}}), lẹ́yìn náà tún Novogent fi sórí kọ̀ǹpútà yìí.",
    updating: "Hermes ń mú ara rẹ̀ dójú ìwọ̀n",
    updateFailed: "Ìmúdójúìwọ̀n Hermes parí pẹ̀lú kóòdù {{code}}.",
    installing: "Ń fi Hermes sórí ẹ̀rọ ({{url}})",
    installFailed: "Ìfisórí-ẹ̀rọ Hermes parí pẹ̀lú kóòdù {{code}}.",
    installed: "Hermes ti wà lórí ẹ̀rọ",
    notSettled:
      "Lẹ́yìn ìfisórí-ẹ̀rọ àti ìmúdójúìwọ̀n, kò tíì sí Hermes tí Novogent lè lò. Lo novogent doctor láti mọ ìdí.",
    notSettled_app:
      "Lẹ́yìn ìfisórí-ẹ̀rọ àti ìmúdójúìwọ̀n, kò tíì sí Hermes tí Novogent lè lò. Nínú mẹ́nù, lọ sí Novogent orí kọ̀ǹpútà yìí > Yẹ kọ̀ǹpútà yìí wò.",
    preparing: "Ń ṣètò Hermes ibi iṣẹ́",
    prepared: "Hermes ti ṣe tán",
  },
  home: {
    title: "Fódà Hermes",
    question: "Ibo ni kí àwọn Bot ibi iṣẹ́ máa gbé?",
    separate: "Nínú fódà Hermes tiwọn (èyí ló dára jù)",
    separateHint: "{{path}}; Hermes tìrẹ kò ní yí padà",
    existing: "Nínú Hermes rẹ",
    existingHint_other: "{{path}}; aṣojú {{count}} inú rẹ̀ máa di Bot",
    existingNew: "{{path}}, ó máa ṣẹ̀dá rẹ̀ báyìí",
    sharedGateway: "Gateway Hermes rẹ ń ṣiṣẹ́; Novogent náà máa lò ó.",
  },
  workspace: {
    question: "Fódà fún fáìlì àti iṣẹ́ àkànṣe àwọn Bot",
    absolute: "Kọ ọ̀nà kíkún: kó bẹ̀rẹ̀ pẹ̀lú /, tàbí lẹ́tà dísìkì lórí Windows.",
    inRepository:
      "{{repository}} jẹ́ git repository. Àwọn Bot tó bá ń ṣiṣẹ́ nínú rẹ̀ máa rò pé iṣẹ́ àkànṣe wọn ni.",
  },
  port: {
    invalid: "{{port}} kì í ṣe nọ́ńbà port (1 sí 65535).",
    moved: "Nǹkan mìíràn ń lo port {{from}}; Novogent máa lo {{to}}.",
    busy: "Áàpù mìíràn ń lo port {{port}}.",
  },
  access: {
    question: "Ọ̀nà wo ni èèyàn máa gbà wọ Novogent?",
    addressUsed: "Ibi iṣẹ́ mìíràn ń lo àdírẹ́sì yìí. Yan òmíràn.",
    invalidHostname: "Kọ àdírẹ́sì bíi novogent.example.com, láìsí https://.",
    local: {
      label: "Kọ̀ǹpútà yìí nìkan",
      hint: "http://localhost; o lè fi ọ̀nà láti ibòmíràn kún un nígbàkígbà ní Ààtò > Ìwọlé láti òkèèrè, tàbí pẹ̀lú novogent connect",
      hint_app:
        "http://localhost; o lè fi ọ̀nà láti ibòmíràn kún un nígbàkígbà lábẹ́ Novogent orí kọ̀ǹpútà yìí nínú mẹ́nù",
    },
    lan: {
      label: "Nẹ́tíwọ̀kì àdúgbò",
      hint: "Àwọn fóònù orí nẹ́tíwọ̀kì kan náà máa ṣí {{address}}",
      none: "Kọ̀ǹpútà yìí kò ní àdírẹ́sì lórí nẹ́tíwọ̀kì àdúgbò.",
      passkeys:
        "Orí HTTPS tàbí localhost nìkan ni aṣàwákiri ti ń gba kọ́kọ́rọ́ ìwọlé àti ìfitónilétí láàyè. Lórí àdírẹ́sì nẹ́tíwọ̀kì àdúgbò, fi ọ̀rọ̀ aṣínà wọlé.",
    },
    cloudflare: {
      label: "Cloudflare Tunnel (ó dára jù fún ìwọlé láti ibòmíràn)",
      hint: "Àdírẹ́sì https tí kì í yí padà lórí domain rẹ, láìṣí port kankan; o nílò àkáǹtì Cloudflare tí domain náà wà lórí rẹ̀",
      hostname: "Àdírẹ́sì lórí domain rẹ",
      downloading: "Ń gba cloudflared sílẹ̀",
      downloaded: "Ó ti gba cloudflared sílẹ̀",
      needsLogin:
        "O nílò aṣàwákiri láti wọ Cloudflare. Lo novogent connect nínú terminal, tàbí yan ọ̀nà token (cloudflare-token).",
      loginNote:
        "Ojú ìwé Cloudflare máa ṣí nínú aṣàwákiri: wọlé, yan domain náà, kí o sì fọwọ́ sí i. Tí aṣàwákiri kò bá ṣí, ṣí líǹkì tí cloudflared bá kọ jáde.",
      loginFailed: "Ìwọlé sí Cloudflare kò parí.",
      downloadFailed: "Ètò cloudflared kò ṣeé gbà sílẹ̀.",
      creating: "Ń ṣètò tunnel",
      tunnelFailed: "Ìṣètò tunnel kùnà.",
      routing: "Ń darí àdírẹ́sì náà sí tunnel",
      recordExists: "{{host}} ti ń darí síbòmíràn. Ṣé kó darí sí tunnel yìí dípò rẹ̀?",
      routeFailed: "Àkọsílẹ̀ DNS náà kò ṣeé ṣẹ̀dá.",
    },
    cloudflareToken: {
      label: "Cloudflare Tunnel pẹ̀lú token",
      hint: "Ṣẹ̀dá tunnel náà ní ojú ìwé ìṣàkóso Cloudflare, kí o sì lẹ token rẹ̀; kò nílò aṣàwákiri níbí",
      steps:
        "1. Ní ojú ìwé ìṣàkóso Cloudflare: Zero Trust > Networks > Tunnels > Create a tunnel (Cloudflared).\n2. Fi public hostname kan kún un, kí o sì kọ èyí sí service rẹ̀: {{service}}\n3. Ṣàdàkọ token náà láti inú àṣẹ ìfisórí-ẹ̀rọ tó wà níbẹ̀ (ọ̀rọ̀ gígùn tó tẹ̀ lé --token).",
      token: "Token fún tunnel",
      invalid: "Èyí kò jọ token tunnel.",
    },
    tailscale: {
      label: "Tailscale (nẹ́tíwọ̀kì àdáni)",
      ready: "Àwọn ẹ̀rọ rẹ lórí tailnet máa ṣí https://{{name}}",
      stopped: "Tailscale wà lórí ẹ̀rọ àmọ́ kò so pọ̀. Kọ́kọ́ lo tailscale up.",
      missing: "Tailscale kò sí lórí ẹ̀rọ (tailscale.com/download).",
      serving: "Ń tan àdírẹ́sì tailnet",
      serveFailed:
        "Àṣẹ tailscale serve kùnà. Ó ṣeé ṣe kí o ní láti tan HTTPS fún tailnet náà ní ojú ìwé ìṣàkóso Tailscale. Tí o kò bá lo sudo, lo àṣẹ yìí lẹ́ẹ̀kan: sudo tailscale set --operator=$USER",
    },
    proxy: {
      address:
        "Àdírẹ́sì IP kọ̀ǹpútà proxy náà (òun nìkan ni Novogent máa gbà gbọ́ nípa ẹni tó ń wọlé)",
      invalidAddress: "Kọ àdírẹ́sì IP, bíi 192.168.1.10.",
      label: "Domain àti reverse proxy tèmi",
      hint: "Caddy, nginx, Traefik tàbí proxy mìíràn níwájú kọ̀ǹpútà yìí",
      url: "Àdírẹ́sì tí àwọn èèyàn máa ṣí",
      invalid: "Kọ àdírẹ́sì kíkún, bíi https://novogent.example.com.",
      remote:
        "Ṣé orí kọ̀ǹpútà mìíràn ni proxy náà ti ń ṣiṣẹ́? Tó bá rí bẹ́ẹ̀, Novogent máa gba ìsopọ̀ láti orí nẹ́tíwọ̀kì, kì í ṣe láti orí kọ̀ǹpútà yìí nìkan.",
      snippet: "Ààtò proxy (ó tún wà nínú {{folder}})",
    },
  },
  app: {
    installing: "Ń fi Novogent sórí ẹ̀rọ",
    installed: "Novogent {{folder}} ti wà lórí ẹ̀rọ",
  },
  plugin: {
    enabling: "Ń tan plugin Novogent nínú Hermes",
    enabled: "Ó ti tan plugin",
    keptFolder: "Fódà plugin wà bó ṣe wà",
    keptFolderNote:
      "Hermes ti ní fódà plugins/novogent tirẹ̀, nítorí náà kò sí ohun tó yí padà nínú rẹ̀. Yọ ọ́ kúrò, kí o sì tún bẹ̀rẹ̀ láti lo plugin ẹ̀yà yìí.",
    reloading: "Ń gbé plugin tuntun wọ Hermes",
    reloaded_other: "Hermes ti ń lo plugin tuntun fún Bot {{count}}",
    noGateway: "Hermes gateway kò ṣiṣẹ́; ó máa lo plugin tuntun nígbà tó bá bẹ̀rẹ̀",
    notReloaded: "Hermes ṣì ń lo plugin tó ṣáájú",
    reloadFailed:
      "Hermes ṣì máa lo plugin tó ṣáájú fún {{bots}} títí gateway rẹ̀ fi máa tún bẹ̀rẹ̀ (hermes gateway restart).",
    reloadFailed_app:
      "Hermes ṣì máa lo plugin tó ṣáájú fún {{bots}} títí gateway rẹ̀ fi máa tún bẹ̀rẹ̀, bí àpẹẹrẹ nígbà tí kọ̀ǹpútà yìí bá tún bẹ̀rẹ̀.",
  },
  gateway: {
    installing: "Ń ṣètò Hermes gateway gẹ́gẹ́ bí ètò abẹ́lẹ̀",
    installed: "Hermes gateway ti ṣe tán",
    failed:
      "Hermes gateway kò ṣeé ṣètò gẹ́gẹ́ bí ètò abẹ́lẹ̀; sáfà Novogent máa bẹ̀rẹ̀ rẹ̀ nígbà tó bá nílò rẹ̀",
    stopping: "Ń dá Hermes gateway àwọn Bot Novogent dúró",
    stopped: "Hermes gateway ti dúró",
    notStopped: "Hermes gateway kò dúró; àwọn Bot rẹ̀ máa ṣiṣẹ́ lọ títí ó fi máa parí",
    checking: "Ń wò ó bóyá Novogent lè kàn sí Hermes",
    reachable: "Novogent ti kàn sí Hermes",
    unreachable: "Novogent kò lè kàn sí Hermes",
    reasonTitle: "Ohun tí Hermes sọ",
    repairLater:
      "Àwọn Bot kò lè dáhùn títí Novogent fi máa kàn sí Hermes. Tí o bá ti yanjú ohun tó fà á lókè yìí, lo novogent repair láti yẹ ìsopọ̀ náà wò àti láti tún un ṣe.",
    repairLater_app:
      "Àwọn Bot kò lè dáhùn títí Novogent fi máa kàn sí Hermes. Tí o bá ti yanjú ohun tó fà á lókè yìí, lọ sí Novogent orí kọ̀ǹpútà yìí > Tún ìsopọ̀ Hermes ṣe nínú mẹ́nù.",
  },
  service: {
    installing: "Ń ṣètò ètò abẹ́lẹ̀",
    installed: "Ètò abẹ́lẹ̀ ti ṣe tán ({{manager}})",
    starting: "Ń bẹ̀rẹ̀ Novogent",
    started: "Novogent ti bẹ̀rẹ̀",
    unavailable: "Kọ̀ǹpútà yìí kò ní ohun tó ń bójú tó ètò abẹ́lẹ̀; bẹ̀rẹ̀ Novogent fúnra rẹ.",
    linger:
      "Ètò abẹ́lẹ̀ {{user}} máa ń dúró tó bá ti jáde. Kí Novogent lè máa ṣiṣẹ́ lọ, lo àṣẹ yìí lẹ́ẹ̀kan: sudo loginctl enable-linger {{user}}",
    lingerOn: "Novogent á máa ṣiṣẹ́ lọ lẹ́yìn tí o bá jáde",
    runYourself: "Láti bẹ̀rẹ̀ Novogent, lo",
  },
  health: {
    waiting: "Ń dúró kí sáfà dáhùn",
    up: "Sáfà ń dáhùn (v{{version}})",
    timeout: "Sáfà kò dáhùn láàárín ìṣẹ́jú àáyá 90",
    failed: "Novogent kò bẹ̀rẹ̀.",
    logsTitle: "Láti mọ ìdí, lo",
  },
  done: {
    title: "Novogent ti ṣe tán",
    open: "Ṣí {{url}}",
    addresses: "O tún lè ṣí i ní:",
    ownerLink: "Ṣẹ̀dá àkáǹtì olùdarí ibi iṣẹ́ ní líǹkì yìí; kóòdù ìṣètò wà nínú rẹ̀:",
    ownerCode: "Kóòdù ìṣètò, tí o bá kọ àdírẹ́sì náà fúnra rẹ: {{code}}",
    model:
      "Lẹ́yìn náà, áàpù máa béèrè àkáǹtì módẹ́lì, Bot àkọ́kọ́ á sì máa dúró dè ọ́ nínú ìtàkùrọ̀sọ rẹ̀.",
    connectLater: "Láti wọlé láti orí fóònù tàbí láti ibòmíràn: novogent connect",
    outro: "Ó parí.",
  },
  onboard: {
    title: "Novogent {{version}}",
    again:
      "Novogent {{version}} ti wà nínú {{home}}. Dátà ibi iṣẹ́ máa wà bó ṣe wà; ohun tí o bá yàn nìkan ló máa yí padà.",
    applying: "Ń fi sórí ẹ̀rọ",
    stopped: "Ìfisórí-ẹ̀rọ ti dúró.",
  },
  doctor: {
    title: "Àyẹ̀wò Novogent",
    noInstall: "Novogent kò tíì sí nínú {{home}} (novogent onboard).",
    noInstall_app: "Novogent kò tíì sí nínú {{home}}.",
    done: "Àyẹ̀wò ti parí; kò sí ohun tó yí padà.",
  },
  status: {
    title: "Novogent yìí",
    version: "Ẹ̀yà {{version}} ({{root}})",
    address: "Àdírẹ́sì: {{url}}",
    access: "Ọ̀nà ìwọlé: {{kind}}",
    workspace: "Fódà iṣẹ́: {{path}}",
    hermes: "Hermes: {{bin}}, fódà rẹ̀ {{home}}",
    server: "Ètò sáfà: {{state}}",
    tunnel: "Ètò tunnel: {{state}}",
    noService: "Kò sí ètò abẹ́lẹ̀; ọwọ́ ni a fi bẹ̀rẹ̀ rẹ̀",
    up: "Ó ń dáhùn (v{{version}})",
    down: "Kò dáhùn",
    ownerLink: "Ìforúkọsílẹ̀ olùdarí (títí di àkáǹtì àkọ́kọ́): {{link}}",
    memory: "Ìrántí (Honcho): {{url}}, {{state}}",
    memoryUp: "ó ń ṣiṣẹ́",
    memoryDown: "ó ti dúró",
    memoryUnknown: "Docker kò dáhùn",
    kinds: {
      local: "kọ̀ǹpútà yìí nìkan",
      lan: "nẹ́tíwọ̀kì àdúgbò",
      cloudflare: "Cloudflare Tunnel",
      "cloudflare-token": "Cloudflare Tunnel pẹ̀lú token",
      tailscale: "Tailscale",
      proxy: "domain àti reverse proxy tìrẹ",
    },
  },
  manage: {
    notInstalled: "Novogent kò sí nínú {{home}} (novogent onboard).",
    notInstalled_app: "Novogent kò sí nínú {{home}}.",
    noService: "Novogent yìí kò ní ètò abẹ́lẹ̀; lo novogent serve láti bẹ̀rẹ̀ rẹ̀.",
    noService_app:
      "Novogent yìí ń ṣiṣẹ́ láìsí ètò abẹ́lẹ̀, nítorí náà áàpù kò lè bẹ̀rẹ̀ rẹ̀ tàbí dá a dúró.",
    started: "Ó ti bẹ̀rẹ̀",
    stopped: "Ó ti dúró",
    restarted: "Ó ti tún bẹ̀rẹ̀",
    restartYourself: "Tún novogent serve tó ń ṣiṣẹ́ bẹ̀rẹ̀ láti lo ẹ̀yà tuntun.",
    restartYourself_app: "Tún Novogent bẹ̀rẹ̀ níbi tó ti ń ṣiṣẹ́ láti lo ẹ̀yà tuntun.",
  },
  memory: {
    ask: "Ṣé o fẹ́ ṣètò ìrántí lórí kọ̀ǹpútà yìí? Novogent máa gba Honcho, olùpèsè ìrántí, sílẹ̀ sínú Docker báyìí, á sì bẹ̀rẹ̀ rẹ̀ tí o bá ti yan módẹ́lì ìrántí nínú áàpù.",
    preparing: "Ń gba Honcho ìrántí sílẹ̀ (ìgbà àkọ́kọ́ máa ń gba ìṣẹ́jú díẹ̀)",
    prepared: "Ó ti gba Honcho ìrántí sílẹ̀",
    turnOn:
      "Láti tan ìrántí, yan módẹ́lì rẹ̀ nínú áàpù ní Ààtò > Ìrántí, lẹ́yìn náà tẹ “Ṣètò ìrántí”.",
    elsewhere:
      "Honcho ni ìrántí ń lò. Orí Linux àti macOS ni Novogent ti lè ṣètò rẹ̀ fúnra rẹ̀; níbí, so Honcho tí ìwọ fúnra rẹ ń lò pọ̀ nínú áàpù ní Ààtò > Ìrántí.",
    docker: {
      missing:
        "Honcho nínú Docker ni ìrántí ń lò, Docker kò sì sí lórí kọ̀ǹpútà yìí. Fi Docker pẹ̀lú Compose sórí ẹ̀rọ, lẹ́yìn náà ṣètò ìrántí nínú áàpù ní Ààtò > Ìrántí.",
      stopped:
        "Honcho nínú Docker ni ìrántí ń lò, àmọ́ Docker kò ṣiṣẹ́. Bẹ̀rẹ̀ Docker, lẹ́yìn náà ṣètò ìrántí nínú áàpù ní Ààtò > Ìrántí.",
      denied:
        "Honcho nínú Docker ni ìrántí ń lò, àmọ́ Docker kò gba àkáǹtì kọ̀ǹpútà yìí láàyè. Fi àkáǹtì náà kún ẹgbẹ́ docker, lẹ́yìn náà ṣètò ìrántí nínú áàpù ní Ààtò > Ìrántí.",
    },
    problems: {
      unsupported: "Orí Linux àti macOS nìkan ni Novogent ti lè ṣètò Honcho ìrántí fúnra rẹ̀.",
      noDocker: "Kò sí Docker pẹ̀lú Compose.",
      dockerStopped: "Docker kò ṣiṣẹ́.",
      dockerDenied: "Docker kò gba àkáǹtì kọ̀ǹpútà yìí láàyè.",
      portsBusy: "Áàpù mìíràn ń lo àwọn port tí Honcho ìrántí nílò.",
      download: "Honcho ìrántí kò ṣeé gbà sílẹ̀; lọ sí Ààtò > Ìrántí nínú áàpù láti tún gbìyànjú.",
      start: "Honcho ìrántí kò bẹ̀rẹ̀.",
      timeout: "Honcho ìrántí kò dáhùn lásìkò.",
      database: "Ibùdó dátà ìrántí kò ṣeé kà tàbí kọ sí.",
    },
    failed: "Honcho ìrántí kò ṣeé ṣètò; lọ sí Ààtò > Ìrántí nínú áàpù láti tún gbìyànjú.",
    updating: "Ń mú Honcho ìrántí dójú ìwọ̀n",
    updated: "Honcho ìrántí ti dójú ìwọ̀n",
    updateFailed: "Honcho ìrántí kò dójú ìwọ̀n",
    updateFailedNote:
      "Honcho ìrántí ṣì ń ṣiṣẹ́ pẹ̀lú ẹ̀yà tó ṣáájú. Rí i dájú pé Docker ń ṣiṣẹ́, kí o sì tún un mú dójú ìwọ̀n.",
  },
  update: {
    title: "Ń mú Novogent dójú ìwọ̀n",
    done: "Ó ti dójú ìwọ̀n.",
    same: "Ẹ̀yà yìí gan-an ni Novogent {{version}} ń lò tẹ́lẹ̀.",
    older:
      "Ẹ̀yà {{version}} ló wà nínú àkójọ yìí, ó sì ti pẹ́ ju {{installed}} tó wà lórí ẹ̀rọ lọ. Lo novogent rollback láti padà sí ẹ̀yà tó ṣáájú.",
    older_app:
      "Ẹ̀yà {{version}} ló wà nínú áàpù yìí, ó sì ti pẹ́ ju {{installed}} tó wà lórí ẹ̀rọ lọ. Láti padà sí ẹ̀yà àtijọ́, lọ sí Novogent orí kọ̀ǹpútà yìí > Padà sí ẹ̀yà tó ṣáájú nínú mẹ́nù.",
    busy: "Ẹ̀dà ìpamọ́ tàbí ìmúpadà kan ń lọ lọ́wọ́. Mú un dójú ìwọ̀n tó bá parí.",
    checkTitle: "Ń dán ìmúdójúìwọ̀n sí Novogent {{version}} wò",
    checkInstalled: "Àwọn àkójọ ẹ̀yà tuntun ṣeé fi sórí ẹ̀rọ",
    checkBefore: "Kí o tó mú un dójú ìwọ̀n",
    checkOneWay:
      "Ìmúdójúìwọ̀n yìí máa fún àwọn Bot ní ID tuntun, novogent rollback kò sì ní lè dá a padà tó bá ti parí láìsí ìṣòro. Kọ́kọ́ ṣe ẹ̀dà dísìkì kọ̀ǹpútà yìí.",
    checkHermes:
      "Ìmúdójúìwọ̀n náà tún máa mú Hermes dé ẹ̀yà rẹ̀ tó tuntun jù, ìyẹn kò sì ní ṣeé dá padà.",
    checkUntried:
      "Àyẹ̀wò yìí kò lè dán ìbẹ̀rẹ̀ ẹ̀yà tuntun wò. Tí ẹ̀yà tuntun kò bá bẹ̀rẹ̀, ìmúdójúìwọ̀n náà á dá ẹ̀yà yìí padà.",
    checkDone:
      "Ìmúdójúìwọ̀n náà ṣiṣẹ́ láìsí ìṣòro lórí ẹ̀dà dátà rẹ. Kò sí ohun tó yí padà: Novogent {{version}} ṣì ń ṣiṣẹ́. Lo novogent update láti fi ẹ̀yà tuntun sórí ẹ̀rọ.",
    checkFailed:
      "Ibí ni ìmúdójúìwọ̀n náà ì bá ti dúró. Kò sí ohun tó yí padà: Novogent {{version}} ṣì ń ṣiṣẹ́.",
    diskFilled:
      "Dísìkì kún nígbà tí ibùdó dátà ìrántí ń wọ ìpamọ́. Wá àyè sí i lórí dísìkì, lẹ́yìn náà tún un mú dójú ìwọ̀n.",
    noRoom: "Ìmúdójúìwọ̀n náà nílò àyè {{needed}} lórí dísìkì yìí, {{free}} ló sì wà.",
    hermesNeeded:
      "Ẹ̀yà yìí nílò Hermes {{min}} tàbí èyí tó tuntun jù ú lọ, àmọ́ {{version}} ló wà lórí ẹ̀rọ. Ó máa kọ́kọ́ dán ẹ̀yà tuntun wò lórí ẹ̀dà dátà rẹ, kó tó mú Hermes dójú ìwọ̀n.",
    hermesOld:
      "Hermes ṣì wà ní {{version}}, ẹ̀yà Novogent yìí sì nílò {{min}} tàbí èyí tó tuntun jù ú lọ. Novogent kò yí padà. Mú Hermes dójú ìwọ̀n, lẹ́yìn náà tún Novogent mú dójú ìwọ̀n.",
    hermesUntested:
      "A kò tíì dán ẹ̀yà Novogent yìí wò pẹ̀lú Hermes {{version}}; {{tested}} ni èyí tó tuntun jù tí a ti dán wò. Ààtò > Sáfà máa fi hàn tí apá kan Novogent bá níṣòro.",
    stopping: "Ń dá sáfà dúró",
    stopped: "Sáfà ti dúró",
    saving: "Ń fi ibùdó dátà pamọ́ bó ṣe wà",
    saved: "Ibùdó dátà ti wọ ìpamọ́ nínú {{file}}",
    savingMemory: "Ń fi ibùdó dátà ìrántí pamọ́",
    memorySaved: "Ibùdó dátà ìrántí ti wọ ìpamọ́ nínú {{file}}",
    memoryNotSaved: "Ibùdó dátà ìrántí kò wọ ìpamọ́, nítorí náà ẹ̀yà ìrántí kò ní yí padà lọ́tẹ̀ yìí.",
    memoryKept: "Ìrántí ṣì wà lórí ẹ̀yà rẹ̀ báyìí, nítorí pé ibùdó dátà rẹ̀ kò kọ́kọ́ wọ ìpamọ́.",
    trying: "Ń dán àyípadà ẹ̀yà tuntun wò lórí ẹ̀dà ibùdó dátà",
    tried_other: "Àyípadà {{count}} nínú ibùdó dátà ṣiṣẹ́ láìsí ìṣòro",
    noChanges: "Ẹ̀yà yìí kò yí ohunkóhun padà nínú ibùdó dátà",
    transferring: "Ń fìdí ID àwọn Bot àti àkọsílẹ̀ ibi iṣẹ́ múlẹ̀",
    transferred: "Àkọsílẹ̀ ibi iṣẹ́ àti ìsopọ̀ àwọn Bot ti fìdí múlẹ̀",
    incompatible: "Ẹ̀yà yìí kò lè ṣí gbogbo ibi iṣẹ́ náà. Yan ẹ̀yà tó lè ṣí wọn.",
    protected: "Ibi iṣẹ́ mìíràn tún wà nínú Novogent yìí. Yọ ọ́ kúrò láìpa dátà wọn rẹ́.",
    savedTransfer: "Ibùdó dátà àtijọ́ fún ẹ̀yà yìí ti wà. Àwọn fáìlì ìmúpadà rẹ̀ kò yí padà.",
    uncertain: "Àwọn àkọsílẹ̀ kan kò ṣeé fìdí múlẹ̀. Lo Hermes, ìtàn àwọn Bot àti fódà iṣẹ́ ti àkọ́kọ́.",
    unverified: {
      home: "{{subject}} kọ́ ni a fi ṣètò Novogent yìí. Dá fódà Hermes, líǹkì plugin àti fódà iṣẹ́ ti àkọ́kọ́ padà sáyè wọn, lẹ́yìn náà tún un mú dójú ìwọ̀n.",
      renamed:
        "Bot {{subject}} ti ní orúkọ mìíràn rí, nítorí náà àkọsílẹ̀ rẹ̀ àtijọ́ kò ṣeé yà sọ́tọ̀ kúrò lára ti Bot mìíràn.",
      older:
        "{{subject}} ti wà ṣáájú Bot tó ń jẹ́ orúkọ yẹn, nítorí náà ó lè jẹ́ ti Bot kan tó ti wà tẹ́lẹ̀. Fódà Hermes tí a ṣàdàkọ tàbí mú padà náà máa ń dà bí ẹni pé ó tuntun ju àkọsílẹ̀ rẹ̀ lọ.",
      history:
        "Inú ìtàn Bot mìíràn ni ohun tí a kọ sílẹ̀ pé Bot {{subject}} ṣe wà, nítorí náà ó lè jẹ́ ti Bot yẹn.",
      folder: "Líǹkì ni {{subject}}. Fi fódà náà gan-an síbẹ̀, lẹ́yìn náà tún un mú dójú ìwọ̀n.",
      database: "Ibùdó dátà yìí kò wá láti ẹ̀yà Novogent kankan tó ti jáde ({{subject}}).",
      record: "Àkọsílẹ̀ yìí kò ṣeé kà: {{subject}}.",
      changed: "{{subject}} yí padà nígbà tí ìmúdójúìwọ̀n ń lọ lọ́wọ́. Tún un mú dójú ìwọ̀n.",
    },
    deletedBots: "Àkọsílẹ̀ àti fáìlì àwọn Bot tí a ti yọ kúrò ṣì wà lábẹ́ ID tiwọn: {{names}}.",
    severalPeople:
      "Báyìí, ẹnì kọ̀ọ̀kan ti ní ìtàkùrọ̀sọ tirẹ̀. Olùdarí àkọ́kọ́ ló ni gbogbo ìtàkùrọ̀sọ tó ti wà títí di òní. Gbogbo àkáǹtì yòókù lè bá Bot èyíkéyìí sọ̀rọ̀, wọ́n sì lè fún un ní iṣẹ́. Yí èyí padà ní Ààtò > Èèyàn.",
    unclaimed_other:
      "Kò hàn ẹni tó ṣètò iṣẹ́ déédéé àti káàdì {{count}}, nítorí náà kíkà nìkan ni wọ́n lè ṣe báyìí. Ṣí ọ̀kọ̀ọ̀kan, kí o sì fi pamọ́ kó lè máa ṣiṣẹ́ fún ọ.",
    trialFailed: "Àyípadà ẹ̀yà tuntun kùnà lórí ẹ̀dà ibùdó dátà",
    stoppedBy: "Ohun tó dá ìmúdójúìwọ̀n dúró",
    unchanged: "Kò sí ohun tó yí padà: Novogent {{version}} tún ti ń ṣiṣẹ́, dátà rẹ̀ sì wà bó ṣe wà.",
    stillDown:
      "Kò sí ohun tó yí padà, àmọ́ Novogent {{version}} kò dáhùn nígbà tó tún bẹ̀rẹ̀. Lo novogent logs láti mọ ìdí.",
    stillDown_app:
      "Kò sí ohun tó yí padà, àmọ́ Novogent {{version}} kò dáhùn nígbà tó tún bẹ̀rẹ̀. Láti mọ ìdí, lọ sí Novogent orí kọ̀ǹpútà yìí > Ohun tí sáfà kọ nínú mẹ́nù.",
    waiting: "Ń dúró kí Novogent {{version}} dáhùn",
    noAnswer: "Novogent {{version}} kò dáhùn",
    didNotStart: "Novogent {{version}} kò bẹ̀rẹ̀.",
    serverOutput: "Ohun tí sáfà kọ kẹ́yìn:",
    reverting: "Ń padà sí {{version}}, pẹ̀lú ibùdó dátà bó ṣe wà ṣáájú ìmúdójúìwọ̀n",
    reverted:
      "Novogent {{version}} tún ti ń ṣiṣẹ́, dátà rẹ̀ sì wà bó ṣe wà ṣáájú ìmúdójúìwọ̀n. Ìmúdójúìwọ̀n náà kò wáyé.",
    revertFailed:
      "Novogent {{version}} náà kò bẹ̀rẹ̀. Ibùdó dátà bó ṣe wà ṣáájú ìmúdójúìwọ̀n wà nínú {{file}}. Lo novogent logs láti mọ ìdí.",
    revertFailed_app:
      "Novogent {{version}} náà kò bẹ̀rẹ̀. Ibùdó dátà bó ṣe wà ṣáájú ìmúdójúìwọ̀n wà nínú {{file}}. Láti mọ ìdí, lọ sí Novogent orí kọ̀ǹpútà yìí > Ohun tí sáfà kọ nínú mẹ́nù.",
    cannotRevert: "Kò sí ẹ̀yà àtijọ́ tó lè padà sí. Lo novogent logs láti mọ ìdí.",
    cannotRevert_app:
      "Kò sí ẹ̀yà àtijọ́ tó lè padà sí. Láti mọ ìdí, lọ sí Novogent orí kọ̀ǹpútà yìí > Ohun tí sáfà kọ nínú mẹ́nù.",
  },
  connect: {
    title: "Ọ̀nà tí èèyàn ń gbà wọ Novogent",
    address: "Àdírẹ́sì tuntun",
    done: "{{url}} ni èèyàn máa fi wọ Novogent báyìí.",
  },
  quick: {
    starting: "Ń ṣí àdírẹ́sì ìgbà díẹ̀",
    ready: "Àdírẹ́sì ìgbà díẹ̀ (títí o fi máa tẹ Ctrl+C)",
    temporary:
      "Ẹnikẹ́ni tó bá ní àdírẹ́sì yìí lè dé ojú ìwé ìwọlé. Ó máa ń yí padà nígbà kọ̀ọ̀kan; tí o bá fẹ́ èyí tí kì í yí padà, lo novogent connect.",
    closed: "Àdírẹ́sì ìgbà díẹ̀ náà kò ṣiṣẹ́ mọ́.",
  },
  backup: {
    title: "Ń ṣe ẹ̀dà ìpamọ́ Novogent",
    off: "Ẹ̀dà ìpamọ́ kò tíì ní kọ́kọ́rọ́ ìmúpadà. Tàn án nínú áàpù ní Ààtò > Ẹ̀dà ìpamọ́; ẹ̀ẹ̀kan ṣoṣo ló máa fi kọ́kọ́rọ́ náà hàn.",
    steps: {
      hermes:
        "Ń ṣe ẹ̀dà ìpamọ́ Hermes: gbogbo Bot, ìtàkùrọ̀sọ, ìrántí, ìmọ̀ iṣẹ́, iṣẹ́ déédéé àti àlàyé ìwọlé wọn",
      database: "Ń ṣe ẹ̀dà ìpamọ́ ibùdó dátà àti ohun àṣírí Novogent",
      memory: "Ń ṣe ẹ̀dà ìpamọ́ ibùdó dátà ìrántí",
      archive: "Ń fi kóòdù di ẹ̀dà ìpamọ́ náà pẹ̀lú kọ́kọ́rọ́ ìmúpadà, fódà iṣẹ́ náà sì wà nínú rẹ̀",
      folder: "Ń ṣàdàkọ rẹ̀ sínú fódà ẹ̀dà ìpamọ́",
      s3: "Ń gbé e lọ sí ibi ìpamọ́",
    },
    problems: {
      off: "Ẹ̀dà ìpamọ́ kò tíì ní kọ́kọ́rọ́ ìmúpadà.",
      notInstalled: "Novogent kò sí lórí ẹ̀rọ níbí.",
      busy: "Ẹ̀dà ìpamọ́ tàbí ìmúpadà mìíràn ń lọ lọ́wọ́.",
      hermes: "Hermes kò lè ṣe ẹ̀dà ìpamọ́ ara rẹ̀.",
      database: "Ibùdó dátà Novogent kò ṣeé kà.",
      archive: "Fáìlì ẹ̀dà ìpamọ́ kò ṣeé kọ. Wo iye àyè dísìkì tó ṣẹ́ kù.",
    },
    done: "Ẹ̀dà ìpamọ́ ti wà: {{file}} ({{size}})",
    missingMachines:
      "Dátà Hermes kan tàbí jù bẹ́ẹ̀ lọ kò sí nínú ẹ̀dà ìpamọ́ yìí. Yẹ ìsopọ̀ wọn wò ní Ààtò > Sáfà, kí o sì tún ṣe ẹ̀dà ìpamọ́.",
    missingMemory: "Ibùdó dátà ìrántí kò sí nínú ẹ̀dà ìpamọ́ yìí: Honcho rẹ̀ kò ṣiṣẹ́.",
    missingHermesFiles: "Hermes yọ àwọn fáìlì kan sílẹ̀ nínú apá tirẹ̀; ìyókù wà nínú ẹ̀dà ìpamọ́.",
    folderFailed: "Ẹ̀dà ìpamọ́ náà kò dé inú fódà rẹ̀.",
    s3Failed: "Ẹ̀dà ìpamọ́ náà kò dé ibi ìpamọ́.",
  },
  restore: {
    title: "Ń mú ẹ̀dà ìpamọ́ padà",
    noFile: "Kò sí fáìlì ní {{file}}.",
    askKey: "Kọ́kọ́rọ́ ìmúpadà ẹ̀dà ìpamọ́ náà",
    notAKey: "Kọ́kọ́rọ́ ìmúpadà máa ń bẹ̀rẹ̀ pẹ̀lú AGE-SECRET-KEY-PQ-1.",
    fetching: "Ń gba ẹ̀dà ìpamọ́ sílẹ̀ láti ibi ìpamọ́",
    opening: "Ń ṣí ẹ̀dà ìpamọ́",
    opened: "Ó ti ṣí ẹ̀dà ìpamọ́ {{date}}",
    wrongKey: "Kọ́kọ́rọ́ ìmúpadà yìí kò ṣí ẹ̀dà ìpamọ́ náà.",
    notABackup: "Fáìlì yìí kì í ṣe ẹ̀dà ìpamọ́ Novogent, tàbí ó ti bàjẹ́.",
    summaryTitle: "Ohun tó wà nínú ẹ̀dà ìpamọ́",
    summary: "Novogent {{novogent}} ló ṣe é {{date}}, pẹ̀lú Hermes {{hermes}}.",
    summaryMemory: "Ibùdó dátà ìrántí wà nínú rẹ̀.",
    summaryNoMemory: "Ibùdó dátà ìrántí kò sí nínú rẹ̀.",
    undoPoint: "Ó ń kọ́kọ́ ṣe ẹ̀dà ìpamọ́ Novogent yìí, kí ìmúpadà náà lè ṣeé dá padà",
    undoPointMade: "Ẹ̀dà ìpamọ́ Novogent yìí wà nínú {{file}}",
    stopping: "Ń dá Novogent àti àwọn Bot rẹ̀ dúró",
    steps: {
      hermes: "Ń mú Hermes padà: gbogbo Bot, ìtàkùrọ̀sọ, ìrántí àti àlàyé ìwọlé wọn",
      database: "Ń mú ibùdó dátà àti ohun àṣírí Novogent padà",
      workspace: "Ń mú fódà iṣẹ́ padà",
      memory: "Ń mú ibùdó dátà ìrántí padà, ó sì ń bẹ̀rẹ̀ Honcho rẹ̀",
    },
    hermesNote: "Hermes yọ àwọn fáìlì kan sílẹ̀:",
    hermesRefused: "Hermes kò gba ẹ̀dà ìpamọ́ náà, kò sì mú ohunkóhun padà. Novogent yìí kò yí padà.",
    unchanged: "Novogent tún ti ń ṣiṣẹ́ bó ṣe wà tẹ́lẹ̀.",
    startYourself: "Tún Novogent bẹ̀rẹ̀ fúnra rẹ: kò sí ètò abẹ́lẹ̀ tó máa bẹ̀rẹ̀ rẹ̀.",
    workspaceAside: "Fódà iṣẹ́ tó wà níbí tẹ́lẹ̀ ti di {{folder}}.",
    memoryFailed:
      "Honcho ìrántí kò ṣeé mú padà: {{problem}} Àwọn Bot kò lè lo ìrántí títí ó fi máa tún ṣiṣẹ́.",
    done: "Ó ti padà. Tí o bá fẹ́ dá a padà sí bó ṣe wà, mú {{file}} padà pẹ̀lú kọ́kọ́rọ́ ìmúpadà kan náà.",
    failed: "Ìmúpadà náà dúró kó tó parí.",
    undo: "Apá kan ẹ̀dà ìpamọ́ ti wọlé. Láti padà sí bó ṣe wà, mú {{file}} padà pẹ̀lú kọ́kọ́rọ́ ìmúpadà kan náà.",
  },
  rollback: {
    incompatible:
      "Ẹ̀yà yìí kò lè ka ID àwọn Bot ibi iṣẹ́. Mú ẹ̀yà tó ṣáájú padà pẹ̀lú ibùdó dátà àti fódà iṣẹ́ tirẹ̀.",
    none: "Kò sí ẹ̀yà àtijọ́ tó lè padà sí.",
    done: "Ó ti padà sí {{folder}}.",
  },
  repair: {
    title: "Ń tún ìsopọ̀ Novogent àti Hermes ṣe",
    noVersion:
      "Kò sí ẹ̀yà tó ṣeé tún ṣe nínú Novogent yìí; lo novogent onboard láti tún un fi sórí ẹ̀rọ.",
    noVersion_app:
      "Kò sí ẹ̀yà tó ṣeé tún ṣe nínú Novogent yìí. Nínú mẹ́nù, lọ sí Novogent orí kọ̀ǹpútà yìí > Tún Novogent fi sórí ẹ̀rọ.",
    moved: "Hermes tó wà ní {{to}} ni Novogent ń lò báyìí ({{from}} ló ń lò tẹ́lẹ̀)",
    gateway: "Ń mú Hermes gateway dójú ìwọ̀n",
    gatewayStarted: "Hermes gateway ti dójú ìwọ̀n, ó sì ń ṣiṣẹ́",
    gatewayFailed: "Hermes gateway kò bẹ̀rẹ̀",
    noGatewayService: "Kò sí ètò gateway nínú fódà Hermes yìí; sáfà Novogent ló máa ń bẹ̀rẹ̀ gateway",
    done: "Àtúnṣe ti parí: Novogent ti kàn sí Hermes.",
    notDone: "Novogent kò tíì lè kàn sí Hermes; ohun tí Hermes sọ lókè yìí ló fà á.",
    stopped: "Àtúnṣe ti dúró.",
  },
  uninstall: {
    purgeQuestion:
      "Ṣé o fẹ́ pa {{home}} rẹ́ pẹ̀lú ibùdó dátà ibi iṣẹ́, ohun àṣírí rẹ̀ àti fódà Hermes Novogent? Kò ní ṣeé dá padà.",
    keptData: "Ó ti kúrò. Dátà ibi iṣẹ́ ṣì wà nínú {{home}}; novogent onboard máa tún un rí.",
    keptData_app:
      "Ó ti kúrò. Dátà ibi iṣẹ́ ṣì wà nínú {{home}}; tí o bá tún Novogent fi sórí kọ̀ǹpútà yìí, ó máa rí i.",
    purged: "Ó ti kúrò pẹ̀lú gbogbo dátà.",
  },
};
