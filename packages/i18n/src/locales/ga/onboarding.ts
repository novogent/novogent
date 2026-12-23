import type { Translated } from "../../translation";

export const onboarding: Translated = {
  skip: "Ná bac leis",
  welcome: {
    title: "Seo é Novogent",
    body: "Botanna a oibríonn duit ar do ríomhaire féin.",
    start: "Tosaigh",
  },
  look: {
    title: "Cuir do chuma féin air",
    body: "Roghnaigh teanga agus cuma. Is féidir iad a athrú am ar bith sna socruithe.",
    detected: "Tógtha ó theanga an ghléis seo.",
    fallback: "Níl teanga an ghléis seo ag Novogent fós, mar sin tosaíonn sé i mBéarla.",
    continue: "Lean ar aghaidh",
  },
  ready: {
    title: "Á ullmhú",
    body: "Tá Novogent ag ceangal le Hermes.",
    slow: "Níl sé réidh fós. Tógann sé nóiméad nó dhó uaireanta an chéad uair.",
    failedTitle: "Níl Hermes ag freagairt",
    failedBody:
      "Ní féidir le freastalaí Novogent teacht ar Hermes. Féach an bhfuil Hermes ag rith agus bain triail eile as.",
    retry: "Bain triail eile as",
    later: "Ná bac leis anois",
  },
  connect: {
    title: "Ceangail samhail",
    body: "Teastaíonn samhail ó do chuid Botanna chun smaoineamh. Is féidir í a athrú am ar bith sna socruithe.",
    checking: "Á sheiceáil an féidir le Hermes í a úsáid…",
    unusable:
      "Tá {{name}} ceangailte, ach ní féidir le Hermes é a úsáid fós. Triail bealach eile, nó ná bac leis agus socraigh níos déanaí é sna socruithe.",
    unusableUnnamed:
      "Tá an tseirbhís sin ceangailte, ach ní féidir le Hermes í a úsáid fós. Triail bealach eile, nó ná bac leis agus socraigh níos déanaí é sna socruithe.",
    unreachable:
      "Níl Hermes ag freagairt, mar sin níorbh fhéidir an tsamhail a sheiceáil. Féach an bhfuil sé ag rith agus bain triail eile as.",
    localUnsupported:
      "Ní féidir leis an Hermes seo samhlacha a rith ar an bhfreastalaí seo. Roghnaigh bealach eile.",
    localEmpty: "Níl aon samhail ag Hermes a oireann don fhreastalaí seo. Roghnaigh bealach eile.",
    localStarting: "Íoslódáil á tosú…",
  },
  name: {
    title: "Cén t-ainm a bheidh ar do Bhot?",
    body: "Is leis an mBot seo a bheidh do chéad chomhrá. Is féidir a ainm a athrú am ar bith.",
  },
  purpose: {
    title: "Cad ba mhaith leat a dhéanamh le Novogent?",
    body: "Múnlaíonn do rogha an roghchlár agus an chéad chomhrá le do Bhot. Tá gach gné ar fáil duit ar aon nós.",
    personal: {
      title: "Cúntóir pearsanta",
      body: "Pleanáil mo lá agus coinnigh súil ar a bhfuil le déanamh agam.",
    },
    study: {
      title: "Staidéar agus taighde",
      body: "Cuir eagar ar mo chuid léitheoireachta agus lean a bhfoghlaimím.",
    },
    freelance: {
      title: "Féinfhostaíocht agus tionscadail",
      body: "Bainistigh obair do chliaint agus spriocdhátaí.",
    },
    company: {
      title: "Comhlacht agus foireann",
      body: "Roinn an obair idir m’fhoireann agus na Botanna.",
    },
    custom: {
      title: "Rud éigin eile",
      body: "Inseoidh mé do mo Bhot cad atá i gceist agam.",
    },
  },
  done: {
    title: "Tá {{name}} réidh",
    body: "Inis do do Bhot cén cúnamh atá uait ar dtús.",
    meet: "Cuir aithne ar an mBot {{name}}",
    needsModel: "Ceangail samhail sna socruithe ionas go mbeidh do Bhot in ann freagairt.",
    start: "Tosaigh an comhrá",
    lookFailed:
      "Níorbh fhéidir a ainm agus a chuma a thabhairt don phríomh-Bhot. Is féidir iad a athrú ar a leathanach.",
    setupFailed:
      "Níor thosaigh {{name}} an comhrá. Bain triail eile as, nó roghnaigh “Ná bac leis” chun an comhrá a oscailt.",
  },
  arrived: {
    title_one: "Tá do Bhot anseo",
    title_two: "Tá do chuid Botanna anseo",
    title_few: "Tá do chuid Botanna anseo",
    title_many: "Tá do chuid Botanna anseo",
    title_other: "Tá do chuid Botanna anseo",
    withChats: "Tháinig {{who}} agus na comhráite ar fad.",
    ready_one: "Tá {{who}} réidh chun comhrá.",
    ready_two: "Tá {{who}} réidh chun comhrá.",
    ready_few: "Tá {{who}} réidh chun comhrá.",
    ready_many: "Tá {{who}} réidh chun comhrá.",
    ready_other: "Tá {{who}} réidh chun comhrá.",
    more_one: "Bot amháin eile",
    more_two: "{{count}} Bhot eile",
    more_few: "{{count}} Bhot eile",
    more_many: "{{count}} mBot eile",
    more_other: "{{count}} Bot eile",
    faces: "+{{count}}",
    counts: "{{bots}} · {{chats}}",
    bots_one: "Bot amháin",
    bots_two: "{{count}} Bhot",
    bots_few: "{{count}} Bhot",
    bots_many: "{{count}} mBot",
    bots_other: "{{count}} Bot",
    chats_one: "Comhrá amháin",
    chats_two: "{{count}} chomhrá",
    chats_few: "{{count}} chomhrá",
    chats_many: "{{count}} gcomhrá",
    chats_other: "{{count}} comhrá",
    chatsCapped: "100+ comhrá",
    openChat: "Tosaigh an comhrá",
    openRoster: "Féach ar do chuid Botanna",
  },
  waiting: {
    title: "Tá an spás oibre fós á shocrú",
    body: "Níl an duine a shuiteáil Novogent críochnaithe fós. Leanfaidh an leathanach seo ar aghaidh uaidh féin nuair a bheidh an socrú déanta.",
    model: "Fós le teacht: samhail do na Botanna le smaoineamh léi.",
    bot: "Tá an príomh-Bhot fós á ullmhú.",
    lookAround: "Féach timpeall mar sin féin",
  },
};
