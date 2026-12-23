import type { Translated } from "../../translation";

export const botSettings: Translated = {
  row: "Conas a oibríonn {{name}}",
  rowNote: "Teorainneacha, luas agus eile",
  title: "Conas a oibríonn {{name}}",
  intro:
    "Roghnaíonn Hermes luach maith do gach ceann díobh seo. Ná hathraigh ceann ach nuair a bhraitheann tú rud éigin in easnamh. Tagann athruithe i bhfeidhm sa chéad chomhrá nua eile, nó nuair a osclaíonn Hermes an comhrá seo arís.",
  loadError:
    "Níorbh fhéidir na socruithe a léamh. Féach an bhfuil Hermes ag rith agus bain triail eile as.",
  groups: {
    work: "Cé chomh fada a oibríonn sé",
    summary: "Achoimrí ar chomhráite fada",
    helpers: "Cúntóirí",
    time: "Teorainneacha ama",
    speed: "Luas",
    channels: "In aipeanna teachtaireachtaí",
  },
  summaryNote: "Tagann athruithe anseo i bhfeidhm ón gcéad teachtaireacht eile.",
  helpersNote:
    "Is cóipeanna den Bhot iad na cúntóirí. Oibríonn siad ar chodanna de thasc mór ag an am céanna.",
  known: {
    maxTurns: "Céimeanna in aghaidh na teachtaireachta",
    maxTurnsNote:
      "Is ionann gach uirlis a úsáideann an Bot agus céim. Stopann sé nuair a shroicheann sé an teorainn.",
    runBudget: "Am in aghaidh na teachtaireachta",
    runBudgetNote:
      "I dtreo dheireadh an ama seo, deirtear leis an mBot an obair a thabhairt chun críche.",
    summarize: "Déan achoimre ar chomhráite fada",
    summarizeNote:
      "Déantar achoimre de na teachtaireachtaí is sine, ionas nach mbíonn comhrá rófhada don tsamhail riamh.",
    summarizeAt: "Déan achoimre nuair atá cuimhne na samhla",
    summarizeAtNote:
      "Samhlacha a bhfuil cuimhne bheag acu, fanann siad go dtí go mbíonn sí 75% lán ar a laghad.",
    helpersAtOnce: "Cúntóirí ag an am céanna",
    helpersAtOnceNote:
      "Críochnaíonn níos mó cúntóirí an obair níos luaithe, ach cosnaíonn siad níos mó.",
    helperSteps: "Céimeanna in aghaidh an chúntóra",
    helperStepsNote: "Stopann cúntóir nuair a shroicheann sé an teorainn.",
    questionWait: "Fanacht le d’fhreagra",
    questionWaitNote:
      "Nuair a chuireann an Bot ceist, leanann sé ar aghaidh gan tú nuair a bhíonn an t-am seo caite.",
    helperIdle: "Fanacht le cúntóir sáinnithe",
    helperIdleNote: "Stoptar cúntóir nach ndéanann aon dul chun cinn ar feadh an ama seo.",
    fast: "Freagraí tapa",
    fastNote:
      "Níl ach roinnt samhlacha in ann freagairt níos tapúla, agus cosnaíonn sé níos mó de ghnáth.",
    streaming: "Taispeáin freagraí agus iad á scríobh",
    streamingNote:
      "Tosaíonn sé nuair a atosaítear na haipeanna teachtaireachtaí. Níl ach roinnt aipeanna in ann é a thaispeáint.",
    interim: "Inis cad atá idir lámha",
    interimNote:
      "Teachtaireachtaí gearra fad atá an Bot ag obair, roimh an bhfreagra deiridh. In Novogent freisin.",
    footer: "Cuir mionsonraí le freagraí",
    footerNote:
      "Líne faoin bhfreagra a thaispeánann an tsamhail agus cé chomh lán is atá a cuimhne.",
  },
  fast: {
    off: "Múchta",
    fast: "I gcónaí",
    auto: "Tús gach freagra",
    cold: "An chéad fhreagra i gcomhrá",
  },
  noLimit: "Gan teorainn",
  steps_one: "Céim amháin",
  steps_two: "{{count}} chéim",
  steps_few: "{{count}} chéim",
  steps_many: "{{count}} gcéim",
  steps_other: "{{count}} céim",
  helpers_one: "Cúntóir amháin",
  helpers_two: "{{count}} chúntóir",
  helpers_few: "{{count}} chúntóir",
  helpers_many: "{{count}} gcúntóir",
  helpers_other: "{{count}} cúntóir",
  full: "{{percent}} lán",
  standard: "Réamhshocrú Hermes: {{value}}",
  reset: "Fill ar an réamhshocrú",
  resetNamed: "Fill ar an réamhshocrú: “{{setting}}”",
  saved: "Sábháladh “{{setting}}”.",
  applies: {
    now: "Tagann sé i bhfeidhm ón gcéad teachtaireacht eile.",
    nextSession:
      "Tagann sé i bhfeidhm sa chéad chomhrá nua eile, nó nuair a osclaíonn Hermes an comhrá seo arís.",
    messagingRestart: "Tagann sé i bhfeidhm nuair a atosaítear na haipeanna teachtaireachtaí.",
  },
  undo: "Cuir ar ceal",
  undone: "Cuireadh ar ceal é. Tá an socrú ar ais mar a bhí.",
  failed: "Níorbh fhéidir an socrú a shábháil. Bain triail eile as.",
  refused: "Níor ghlac Hermes leis an luach seo.",
  changes: "Stair na n-athruithe",
  advanced: {
    title: "Ardsocruithe",
    note: "Gach socrú eile atá ag Hermes, i bhfocail Hermes féin. Má tá luach mícheart, d’fhéadfadh an Bot stopadh den obair.",
    search: "Cuardaigh gach socrú",
    none: "Níl aon socrú ag teacht leis na focail seo.",
    more_one: "Tá toradh amháin ann. Cuir focal leis chun níos lú a fheiceáil.",
    more_two: "Tá {{count}} thoradh ann. Cuir focal leis chun níos lú a fheiceáil.",
    more_few: "Tá {{count}} thoradh ann. Cuir focal leis chun níos lú a fheiceáil.",
    more_many: "Tá {{count}} dtoradh ann. Cuir focal leis chun níos lú a fheiceáil.",
    more_other: "Tá {{count}} toradh ann. Cuir focal leis chun níos lú a fheiceáil.",
    failed: "Níorbh fhéidir na socruithe a chuardach. Bain triail eile as.",
    elsewhere: "Ar leathanach eile",
    locked: "Faoi ghlas",
    secret: "Rún",
    parts: "Roinnt luachanna",
    on: "Ar siúl",
    off: "Múchta",
    empty: "Folamh",
    value: "Luach",
    listHint: "Ceann amháin ar gach líne.",
    anyHint: "Téacs, uimhir, true nó false. Fág folamh é mura bhfuil luach uait.",
    notNumber: "Scríobh uimhir.",
    save: "Sábháil",
    openPage: "Oscail an leathanach sin",
    held: {
      action: "Tá a áit féin ag an socrú seo in Novogent, agus is ansin a athraítear é.",
      secret:
        "Tá pasfhocal nó eochair anseo, agus mar sin ní thaispeántar riamh é. Cuirtear pasfhocail leis ar leathanach Pasfhocail an Bhot.",
      shape: "Tá roinnt luachanna sa socrú seo, agus mar sin ní féidir é a athrú anseo.",
      bot: "Ní féidir le Bot é seo a athrú.",
    },
    guard: {
      approvals:
        "Is é seo a shocraíonn cad a ritheann Bot gan fiafraí. Leagtar síos é i bpolasaí do chomhlachta.",
      allowedCommands:
        "Ritheann ordú atá ar an liosta seo gan fiafraí. Cuireann tú ceann leis nuair a fhreagraíonn tú iarratas ón mBot.",
      container: "Ligfeadh sé seo d’orduithe an Bhot an spás dúnta ina ritheann siad a fhágáil.",
      suggestions:
        "Ní thaispeánann Novogent teachtaireachtaí molta, agus mar sin ní bheadh iontu ach costas.",
      apiHost: "Úsáideann Novogent féin an chuid seo de Hermes.",
      remoteAccess:
        "D’osclódh sé seo bealach eile isteach sa ríomhaire. Faoi Socruithe > Cianrochtain a shocraítear cé a thagann isteach.",
      skillWords:
        "Coinníonn Novogent é seo leathan go leor le go mbeidh a fhios ag an mBot cathain is cóir gach scil a úsáid.",
    },
  },
};
