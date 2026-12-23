import type { Translated } from "../../translation";

export const abilities: Translated = {
  title: "An méid atá {{name}} in ann a dhéanamh",
  subtitle:
    "Scileanna a d’fhoghlaim {{name}} nó a tugadh dó, agus na huirlisí atá sé in ann a úsáid. Múch aon rud nár cheart dó a úsáid.",
  tile: "Cumais",
  tileOn_one: "Ceann amháin ar siúl",
  tileOn_two: "{{count}} ar siúl",
  tileOn_few: "{{count}} ar siúl",
  tileOn_many: "{{count}} ar siúl",
  tileOn_other: "{{count}} ar siúl",
  tileNone: "Níl aon cheann ann fós",
  on_one: "Ceann amháin ar siúl",
  on_two: "{{count}} ar siúl",
  on_few: "{{count}} ar siúl",
  on_many: "{{count}} ar siúl",
  on_other: "{{count}} ar siúl",
  skills: {
    title: "Scileanna",
    find: "Aimsigh scil",
    noMatch: "Níl aon toradh ar “{{query}}”.",
    empty:
      "Níl aon scil ag {{name}} fós. Scríobhann sé síos iad de réir mar a fhoghlaimíonn sé conas is maith leat go ndéantar rudaí.",
    loadFailed: "Ní féidir na scileanna a lódáil faoi láthair.",
    changeFailed: "Níorbh fhéidir “{{title}}” a athrú. Bain triail eile as.",
    sections: {
      learned: "Foghlamtha anseo",
      company: "Scileanna comhroinnte",
      installed: "Suiteáilte",
      builtIn: "Tháinig siad le Hermes",
    },
    origins: {
      learned: "D’fhoghlaim {{name}} é seo uaidh féin",
      taught: "D’fhoghlaim {{name}} é seo ó dhuine",
      made: "Curtha leis an mBot {{name}}",
      installed: "Suiteáilte ón taobh amuigh",
      company: "Ó na scileanna comhroinnte",
      builtIn: "Tháinig sé le Hermes",
    },
  },
  changes: {
    title: "Athruithe le déanaí",
    footer: "Má chuireann tú athrú ar ceal, beidh an scil ar ais mar a bhí roimhe.",
    created: {
      bot: "Scríobh {{name}} síos í",
      review: "Scríobh {{name}} síos í agus é ag athbhreithniú a chuid oibre",
      person: "Curtha leis ag duine",
    },
    changed: {
      bot: "D’athraigh {{name}} í",
      review: "D’athraigh {{name}} í agus é ag athbhreithniú a chuid oibre",
      person: "Athraithe ag duine",
    },
    removed: {
      bot: "Bhain {{name}} í",
      review: "Chuir {{name}} i leataobh í agus é ag athbhreithniú a chuid oibre",
      person: "Bainte ag duine",
    },
    restored: {
      bot: "Curtha ar ais mar a bhí",
      review: "Curtha ar ais mar a bhí",
      person: "Curtha ar ais ag duine",
    },
    undo: "Cuir ar ceal",
    undoLabel: "Cuir an t-athrú ar “{{title}}” ar ceal",
    undone: "Tá “{{title}}” ar ais mar a bhí.",
    undoFailed: "Níorbh fhéidir an t-athrú ar “{{title}}” a chur ar ceal. Bain triail eile as.",
    loadFailed: "Ní féidir na hathruithe le déanaí a lódáil faoi láthair.",
  },
  hub: {
    open: "Aimsigh tuilleadh scileanna",
    title: "Aimsigh scileanna",
    subtitle:
      "Scileanna a scríobh daoine eile. Seiceálann Hermes iad sula bhfaigheann {{name}} iad.",
    search: "Cuardaigh scileanna",
    hint: "Cuardaigh de réir an ruda atá le déanamh, mar shampla “sonraisc” nó “na meáin shóisialta”.",
    searching: "Ag cuardach…",
    searchFailed: "Ní féidir cuardach a dhéanamh faoi láthair. Bain triail eile as.",
    noMatch: "Níl aon toradh ar “{{query}}”.",
    installed: "Suiteáilte cheana",
    back: "Torthaí",
    scanning: "Tá Hermes ag seiceáil an bhfuil sí sábháilte…",
    scanFailed: "Níorbh fhéidir í a sheiceáil faoi láthair. Bain triail eile as níos déanaí.",
    install: "Suiteáil",
    installing: "Á suiteáil…",
    installedFor: "Suiteáladh í. Beidh {{name}} in ann í a úsáid ón gcéad teachtaireacht eile.",
    installFailed: "Níorbh fhéidir í a shuiteáil. Bain triail eile as.",
    blocked: "D’aimsigh Hermes rud contúirteach inti, agus mar sin ní féidir í a shuiteáil.",
    ownerOnly:
      "Níl ach an duine a shuiteáil Novogent in ann scileanna a shuiteáil, mar tagann comhaid a scríobh daoine eile leo.",
    trust: {
      builtin: "Tagann sí le Hermes",
      trusted: "Ó fhoinse iontaofa",
      community: "Scríofa ag an bpobal",
    },
    policy: {
      allow: "Níor aimsíodh aon rud baolach.",
      ask: "Tá rud ann ar fiú féachaint air, ach is féidir í a shuiteáil.",
      block: "Aimsíodh rud contúirteach. Ní féidir í a shuiteáil.",
    },
    severity: {
      critical: "Criticiúil",
      high: "Ard",
      medium: "Meánach",
      low: "Íseal",
    },
  },
  plugins: {
    title: "Breiseáin",
    loadFailed: "Ní féidir na breiseáin a lódáil faoi láthair.",
    empty:
      "Níl aon bhreiseán ann fós. Tugann breiseáin ó chatalóg Hermes uirlisí nua don Bhot {{name}}.",
    open: "Aimsigh breiseáin",
    ownerOnly:
      "Níl ach an duine a shuiteáil Novogent in ann breiseáin a chur ar siúl nó a mhúchadh, mar ritheann siad a gcód féin ar an bhfreastalaí.",
    changeFailed: "Níorbh fhéidir {{plugin}} a athrú. Bain triail eile as.",
    removed: "Baineadh as catalóg Hermes é ó suiteáladh é",
    fromGit: "Suiteáilte óna sheoladh féin, ní ón gcatalóg",
    store: {
      title: "Aimsigh breiseáin",
      subtitle:
        "Breiseáin ó chatalóg Hermes. Ritheann gach ceann a chód féin ar an bhfreastalaí leis an rochtain atá ag {{name}}.",
      search: "Cuardaigh breiseáin",
      hint: "Cuardaigh de réir an ruda atá le déanamh, mar shampla “féilire” nó “sonraisc”.",
      searching: "Ag cuardach…",
      searchFailed: "Ní féidir cuardach a dhéanamh faoi láthair. Bain triail eile as.",
      noMatch: "Níl aon toradh ar “{{query}}”.",
      installed: "Suiteáilte cheana",
      back: "Torthaí",
      by: "Déanta ag {{maintainer}}",
      version: "Leagan {{version}}",
      adds: "Cad a chuireann sé leis",
      tools_one: "Uirlis amháin: {{tools}}",
      tools_two: "{{count}} uirlis: {{tools}}",
      tools_few: "{{count}} uirlis: {{tools}}",
      tools_many: "{{count}} n-uirlis: {{tools}}",
      tools_other: "{{count}} uirlis: {{tools}}",
      hooks_one: "Tagann sé isteach in obair an Bhot {{name}} ag pointe amháin",
      hooks_two: "Tagann sé isteach in obair an Bhot {{name}} ag {{count}} phointe",
      hooks_few: "Tagann sé isteach in obair an Bhot {{name}} ag {{count}} phointe",
      hooks_many: "Tagann sé isteach in obair an Bhot {{name}} ag {{count}} bpointe",
      hooks_other: "Tagann sé isteach in obair an Bhot {{name}} ag {{count}} pointe",
      keys: "Teastaíonn a eochair féin uaidh ({{keys}}), agus níl Novogent in ann í a chur leis fós.",
      knownIssues_one: "Tá fadhb amháin leis ar eolas ag Hermes.",
      knownIssues_two: "Tá {{count}} fhadhb leis ar eolas ag Hermes.",
      knownIssues_few: "Tá {{count}} fhadhb leis ar eolas ag Hermes.",
      knownIssues_many: "Tá {{count}} bhfadhb leis ar eolas ag Hermes.",
      knownIssues_other: "Tá {{count}} fadhb leis ar eolas ag Hermes.",
      docs: "Léigh cad a dhéanann sé",
      consent:
        "Nuair a shuiteálann tú é, íoslódáiltear a chód, cuirtear na pacáistí a theastaíonn uaidh le Hermes agus cuirtear ar siúl é don Bhot {{name}}. Seiceálann Hermes ar dtús é agus diúltaíonn sé do cheann baolach.",
      install: "Suiteáil",
      installing: "Á shuiteáil… D’fhéadfadh sé seo cúpla nóiméad a thógáil.",
      installedFor: "Suiteáladh é. Beidh {{name}} in ann é a úsáid ón gcéad teachtaireacht eile.",
      installFailed:
        "Níorbh fhéidir é a shuiteáil. B’fhéidir gur dhiúltaigh Hermes dó tar éis é a sheiceáil, nó gur theip ar an íoslódáil.",
      tooNew: "Teastaíonn Hermes níos nuaí uaidh ná an ceann atá ag rith ar an bhfreastalaí seo.",
      ownerOnly:
        "Níl ach an duine a shuiteáil Novogent in ann breiseáin a shuiteáil, mar ritheann siad cód a scríobh daoine eile.",
      tier: {
        official: "Déanta ag Hermes",
        verified: "Seiceáilte ag Hermes",
        community: "Scríofa ag an bpobal",
      },
    },
  },
  use: {
    title: "Cathain a úsáideann {{name}} í",
    off: "Múchta",
    needed: "Nuair is gá",
    always: "I gcónaí",
    offNote: "Ní fheiceann {{name}} í.",
    neededNote:
      "Feiceann {{name}} cathain is cóir í a úsáid, agus léann sé an chuid eile nuair a theastaíonn sí don obair.",
    alwaysNote:
      "Bíonn an scil ar fad ag {{name}} i ngach comhrá. Coinnigh é seo don mhéid a bhaineann lena chuid oibre ar fad: cuireann téacs fada le costas gach freagra.",
  },
  form: {
    new: "Scríobh scil",
    edit: "Athraigh “{{title}}”",
    forOne: "Úsáidfidh {{name}} í ón gcéad teachtaireacht eile.",
    forAll: "Léann gach Bot a úsáideann an scil seo an méid a scríobhann tú anseo.",
    name: "Ainm",
    nameHint: "Cúpla focal faoin obair lena mbaineann sí.",
    namePlaceholder: "Luachana praghais",
    savedAs: "Coinnítear í mar {{value}}",
    taken: "Tá scil darb ainm “{{title}}” ann cheana. Roghnaigh ainm eile.",
    when: "Cathain is cóir í a úsáid",
    whenHint:
      "Ní léann {{name}} ach an líne seo go dtí go dteastaíonn an chuid eile, agus mar sin luaigh an obair lena mbaineann sí.",
    whenPlaceholder: "Úsáid í do gach luachan a iarrann custaiméir.",
    whenLong:
      "{{used}} carachtar, agus {{max}} an t-uasmhéid. Bog an chuid eile chuig na céimeanna thíos.",
    how: "Cad atá le déanamh",
    howHint: "Scríobh é mar a déarfá le comhghleacaí nua é: na céimeanna, na rialacha agus sampla.",
    howPlaceholder: "1. Tosaigh leis an liosta praghsanna sna Comhaid…",
    add: "Cuir leis",
    save: "Sábháil",
    discard: "Ná sábháil",
    added: "Beidh {{name}} in ann “{{title}}” a úsáid ón gcéad teachtaireacht eile.",
    addedForAll: "Beidh gach Bot in ann “{{title}}” a úsáid ón gcéad teachtaireacht eile.",
    saved: "Sábháladh “{{title}}”.",
    overtaken:
      "D’athraigh duine éigin í seo tar éis duit í a oscailt. Sábháil arís chun do théacs a chur ina áit, nó ná sábháil do cheann féin chun an téacs eile a fheiceáil.",
    refused: "Níor ghlac Hermes léi: {{reason}}",
    failed: "Níorbh fhéidir í a shábháil. Bain triail eile as.",
  },
  readers: {
    pending: "Ag fanacht leis an ríomhaire seo an t-athrú a chur i bhfeidhm",
    localOnly: "Ar fáil ar an ríomhaire foinse amháin",
    title: "Botanna eile a úsáideann í",
    loadFailed: "Ní féidir a lódáil faoi láthair cé na Botanna a úsáideann í.",
    uses: "Úsáideann {{name}} “{{title}}”",
    other: "Tá a cheann féin aige leis an ainm seo",
    taken:
      "Tá a scil féin darb ainm “{{title}}” ag an mBot sin, agus mar sin ní féidir an ceann seo a chur ar siúl dó.",
    newBots: "Botanna a chuirfidh tú leis níos déanaí",
    own: "Cuir ar siúl do Bhot eile í chun í a chomhroinnt. Feiceann gach Bot a úsáideann í an téacs céanna agus gach athrú a dhéantar air.",
    shared: "Aon téacs amháin atá ann: téann athrú chuig gach Bot a úsáideann í.",
    sharedByOwner:
      "Aon téacs amháin atá ann do gach Bot a úsáideann í, agus mar sin níl ach úinéir an spáis oibre seo in ann í a athrú. Is féidir leat í a chur ar siúl nó a mhúchadh do do chuid Botanna fós.",
    ownerOnly:
      "Níl ach an duine a shuiteáil Novogent in ann í seo a chur ar siúl do thuilleadh Botanna, mar is daoine eile a scríobh í.",
  },
  skill: {
    content: "Cad a deir sí",
    files: "A cuid comhad",
    filesNote:
      "Téann siad in éineacht léi nuair a úsáideann Bot eile an scil seo, agus tá Bot in ann na scripteanna a rith. Oscail ceann chun é a léamh.",
    fileFailed:
      "Ní féidir an comhad seo a thaispeáint faoi láthair. B’fhéidir gur athraíodh é: oscail an leathanach seo arís.",
    edit: "Athraigh",
    remove: "Bain den Bhot {{name}}",
    removeForAll: "Bain de gach Bot",
    removeForAllNote:
      "Chun cosc a chur ar Bhot amháin í a úsáid, múch don Bhot sin í ina ionad sin.",
    removed: "Baineadh “{{title}}” den Bhot {{name}}.",
    removedForAll: "Baineadh “{{title}}” de gach Bot.",
    removeFailed: "Níorbh fhéidir “{{title}}” a bhaint. Bain triail eile as.",
    loadFailed: "Ní féidir í seo a oscailt faoi láthair.",
    gone: "Níl an scil seo anseo a thuilleadh.",
    used_one: "Úsáidte uair amháin",
    used_two: "Úsáidte {{count}} uair",
    used_few: "Úsáidte {{count}} huaire",
    used_many: "Úsáidte {{count}} n-uaire",
    used_other: "Úsáidte {{count}} uair",
    neverUsed: "Gan úsáid fós",
    locked: "Coinníonn {{name}} í seo mar a scríobhadh í agus ní athraíonn sé í.",
    technical: "Ainm teicniúil: {{value}}",
    category: "Catagóir: {{value}}",
    version: "Leagan {{value}}",
    author: "Scríofa ag {{value}}",
    license: "Ceadúnas: {{value}}",
  },
  tools: {
    title: "Uirlisí",
    loadFailed: "Ní féidir na huirlisí a lódáil faoi láthair.",
    empty: "Níl aon uirlis le taispeáint.",
    needsSetup: "Ní mór seirbhís a shocrú ar dtús",
    setUp: "Socraigh í",
    setUpInModels: "Socraigh í sna Samhlacha",
    ownerOnly:
      "Níl ach an duine a shuiteáil Novogent in ann í seo a chur ar siúl, mar suiteálann sí ríomhchlár ar an bhfreastalaí.",
    settingUp:
      "Tá {{name}} ag ullmhú na huirlise seo: {{tool}}. D’fhéadfadh sé seo cúpla nóiméad a thógáil.",
    changeFailed: "Níorbh fhéidir “{{tool}}” a athrú. Bain triail eile as.",
    detail: "{{tool}}: {{toolset}} ({{tools}})",
    groups: {
      work: "Obair",
      media: "Pictiúir agus fuaim",
      thinking: "Smaointeoireacht agus pleanáil",
      company: "Spás oibre",
      outside: "Seirbhísí seachtracha",
    },
  },
  setup: {
    title: "Socraigh uirlis: {{tool}}",
    description:
      "Roghnaigh an tseirbhís a úsáidfidh {{name}} don uirlis seo agus líon isteach an méid a theastaíonn.",
    service: "Seirbhís",
    loadFailed: "Ní féidir na seirbhísí a lódáil faoi láthair.",
    none: "Níl aon seirbhís le roghnú don uirlis seo.",
    onlyElsewhere:
      "Éilíonn gach seirbhís don uirlis seo logáil isteach nach bhfuil Novogent in ann a dhéanamh anseo: {{services}}.",
    elsewhere:
      "Ar fáil freisin, le logáil isteach nach bhfuil Novogent in ann a dhéanamh anseo: {{services}}.",
    state: {
      ready: "Réidh le húsáid.",
      values: "Tá a cuid eochracha ag teastáil.",
      install:
        "Suiteálfar ar an bhfreastalaí í nuair a shábhálfaidh tú. D’fhéadfadh sé seo cúpla nóiméad a thógáil.",
    },
    savedPlaceholder: "Sábháilte",
    savedNote: "Sábháilte. Scríobh luach nua chun é a athrú.",
    whereToGet: "Cá bhfuil sé le fáil",
    privacy:
      "Téann eochracha díreach chuig socruithe an Bhot {{name}} ar an bhfreastalaí agus ní thaispeántar arís iad.",
    turnOn: "Cuir “{{tool}}” ar siúl don Bhot {{name}}",
    save: "Sábháil",
    saving: "Á shábháil…",
    ownerOnly:
      "Níl ach an duine a shuiteáil Novogent in ann seirbhís a cheangal, mar d’fhéadfadh costas a bheith ar úsáid a cuid eochracha.",
    refused: "Níor ghlac Hermes le ceann de na luachanna. Féach air agus bain triail eile as.",
    failed: "Níorbh fhéidir í a shocrú. Bain triail eile as.",
    stillNeeds: "Tá a cuid eochracha fós ag teastáil ó {{service}}.",
    ready: "Tá “{{tool}}” réidh don Bhot {{name}}.",
  },
  families: {
    web: {
      name: "Gréasán",
      description: "Cuardaíonn sé an gréasán agus léann sé leathanaigh",
    },
    browser: {
      name: "Brabhsálaí",
      description: "Osclaíonn sé suíomhanna agus cliceálann sé tríothu",
    },
    terminal: {
      name: "Orduithe",
      description: "Ritheann sé orduithe ar an bhfreastalaí",
    },
    file: {
      name: "Comhaid",
      description: "Léann agus scríobhann sé comhaid",
    },
    code_execution: {
      name: "Cód",
      description: "Ritheann sé cód a scríobhann sé",
    },
    computer_use: {
      name: "Ríomhaire",
      description: "Úsáideann sé scáileán, luch agus méarchlár an fhreastalaí",
    },
    vision: {
      name: "Pictiúir a fheiceáil",
      description: "Féachann sé ar phictiúir agus ar sheatanna scáileáin",
    },
    video: {
      name: "Féachaint ar fhíseáin",
      description: "Féachann sé ar fhíseáin agus deir sé cad atá iontu",
    },
    image_gen: {
      name: "Pictiúir a dhéanamh",
      description: "Tarraingíonn sé pictiúir ó chur síos",
    },
    video_gen: {
      name: "Físeáin a dhéanamh",
      description: "Déanann sé físeáin ghearra",
    },
    tts: {
      name: "Caint",
      description: "Léann sé a fhreagraí os ard",
    },
    stt: {
      name: "Éisteacht",
      description: "Tuigeann sé teachtaireachtaí gutha",
    },
    skills: {
      name: "Scileanna",
      description: "Úsáideann sé a scileanna agus scríobhann sé cinn nua",
    },
    todo: {
      name: "Pleananna",
      description: "Coinníonn sé plean céim ar chéim d’obair fhada",
    },
    memory: {
      name: "Cuimhne",
      description: "Coinníonn sé rudaí i gcuimhne ó chomhrá go comhrá",
    },
    session_search: {
      name: "Seanchomhráite",
      description: "Féachann sé siar trí chomhráite roimhe seo",
    },
    context_engine: {
      name: "Comhráite fada",
      description: "Cabhair bhreise chun comhráite fada a choinneáil i gcuimhne",
    },
    clarify: {
      name: "Ceisteanna",
      description: "Fiafraíonn sé díot nuair nach bhfuil rud soiléir",
    },
    delegation: {
      name: "Cúntóirí",
      description: "Tugann sé codanna den obair do chúntóirí",
    },
    kanban: {
      name: "Clár",
      description: "Glacann agus nuashonraíonn sé tascanna ar an gclár",
    },
    cronjob: {
      name: "Gnáthaimh",
      description: "Socraíonn agus ritheann sé gnáthaimh",
    },
    connections: {
      name: "Ceangail",
      description: "Úsáideann sé na seirbhísí agus na cuntais a cheanglaíonn tú",
    },
    x_search: {
      name: "Cuardach ar X",
      description: "Cuardaíonn sé postálacha ar X",
    },
    discord: {
      name: "Discord",
      description: "Léann sé agus glacann sé páirt i gcainéil Discord",
    },
    discord_admin: {
      name: "Riaradh Discord",
      description: "Bainistíonn sé freastalaí Discord",
    },
    a2a: {
      name: "Gníomhairí eile",
      description: "Labhraíonn sé le gníomhairí AI lasmuigh den spás oibre seo",
    },
    spotify: {
      name: "Spotify",
      description: "Aimsíonn agus seinneann sé ceol ar Spotify",
    },
  },
};
