import type { Translated } from "../../translation";

export const installer: Translated = {
  common: {
    yes: "tá",
    no: "níl",
    cancelled:
      "Stoptha. Coinnítear na céimeanna atá déanta cheana; rith an t-ordú arís chun leanúint ar aghaidh.",
    needsAnswer:
      "Níl freagra ann ar “{{question}}”. Rith an t-ordú i dteirminéal, nó tabhair an freagra mar rogha (novogent help).",
  },
  companion: {
    title: "Ceangail Hermes le spás oibre atá ann cheana",
    origin:
      "Scríobh seoladh HTTPS an spáis oibre. Ar an bhfreastalaí féin, is féidir leat http://127.0.0.1 a úsáid le port an fhreastalaí.",
    name: "Tabhair ainm ar an tsuiteáil Hermes ar an ríomhaire seo. Úsáid an t-ainm céanna chun í a cheangal arís.",
    invalidName:
      "Úsáid idir 1 agus 32 carachtar: litreacha beaga ó a go z, digití nó fleiscíní. Tosaigh le litir nó le digit.",
    invalidOrigin:
      "Ná scríobh ach seoladh an spáis oibre. Tá HTTPS riachtanach le ceangal i gcéin.",
    secret: "Scríobh an cód péireála aonuaire ó Socruithe > Freastalaí i do spás oibre.",
    code: "Scríobh an cód péireála ina iomláine.",
    restore:
      "An bhfuil tú ag iarraidh suiteáil Hermes a cailleadh a athchóiriú ar an ríomhaire seo ó chúltaca den spás oibre?",
    renewCode:
      "In Socruithe > Freastalaí, faigh cód nua don tsuiteáil a cailleadh agus scríobh anseo é. Aithnítear an spás oibre ón gcód.",
    backupFile: "Scríobh an cosán iomlán chuig cúltaca .age an úinéara ar an ríomhaire seo.",
    invalidFile: "Scríobh an cosán iomlán chuig comhad .age atá ann.",
    installation:
      "Téigh go Socruithe > Freastalaí, cóipeáil ID na suiteála a cailleadh agus scríobh anseo é.",
    invalidInstallation: "Scríobh ID iomlán na suiteála, na fleiscíní san áireamh.",
    restoring: "An tsuiteáil Hermes a roghnaíodh á hathchóiriú",
    restoreFailed:
      "Níorbh fhéidir an tsuiteáil seo a athchóiriú. Seiceáil an cúltaca, an spás oibre agus ID na suiteála. Úsáid ainm nua chun suiteáil eile a roghnú.",
    incomplete:
      "Tá sonraí san fhillteán seo cheana. Chun an cúltaca a athchóiriú, tosaigh arís le hainm nár úsáideadh fós.",
    retry:
      "Tá an tsuiteáil seo ag fanacht le péireáil. Oscail an suiteálaí, úsáid an t-ainm agus an seoladh céanna, agus faigh cód nua don tsuiteáil seo in Socruithe > Freastalaí.",
    foreign: "Baineann an t-ainm seo le spás oibre eile. Roghnaigh ainm nua.",
    busy: "Tá an tsuiteáil Hermes seo á péireáil nó á cothabháil cheana. Fan go mbeidh sé sin déanta.",
    protected:
      "Tá suiteálacha Hermes ar leith san fhillteán seo. Bain Novogent gan a chuid sonraí a scriosadh.",
    options:
      "Is féidir an ceangal seo a chothabháil gan Hermes a nuashonrú ná a chuid sonraí a scriosadh. Fág --hermes agus --purge ar lár.",
    missing:
      "Níor aimsíodh aon suiteáil phéireáilte leis an ainm sin. Seiceáil an t-ainm nó péireáil Hermes arís.",
    incompatible:
      "Teastaíonn Hermes {{min}} nó níos nuaí agus cliant a gheata ón tsuiteáil seo. Seiceáil an leagan atá suiteáilte ar an ríomhaire seo.",
    working:
      "Níorbh fhéidir a dhearbhú go bhfuil na Botanna saor. Seiceáil Hermes agus fan go mbeidh aon obair atá idir lámha déanta.",
    older:
      "Tá an pacáiste seo níos sine ná an leagan atá suiteáilte. Úsáid rollback le hainm na suiteála céanna.",
    affected: "Baineann an t-athrú seo leis na Botanna seo ar an tsuiteáil {{name}}: {{bots}}.",
    maintained: "Tá {{name}} ceangailte leis an spás oibre arís, ar Novogent {{version}}.",
    removed:
      "Baineadh an tseirbhís cheangail agus na leaganacha suiteáilte. Tá an fillteán Hermes, an phéireáil agus an spás oibre slán.",
    maintenanceFailed:
      "Theip ar an gcothabháil. Seiceáil comhaid na suiteála seo agus an ceangal leis an spás oibre sula mbaineann tú triail eile as.",
    recovered:
      "Tá an leagan roimhe seo ar ais. Rith an t-ordú arís chun triail eile a bhaint as an athrú.",
    recoveryFailed:
      "Níorbh fhéidir an t-athshlánú a chríochnú. Seiceáil Hermes agus an ceangal leis an spás oibre, ansin rith repair leis an ainm céanna.",
    unavailable: "Ní féidir seirbhís chúlra a rith ar an ríomhaire seo.",
    pairing: "An spás oibre agus an tsuiteáil Hermes á seiceáil",
    failed:
      "Níorbh fhéidir an ceangal a dhearbhú. Seiceáil an seoladh agus faigh cód nua ó úinéir an spáis oibre.",
    done: "Tá Hermes péireáilte. Féach ar stádas na seiceálacha rochtana in Socruithe > Freastalaí.",
  },
  help: {
    companion: "Ceangail suiteáil Hermes ar leith le spás oibre atá ann cheana",
    usage: "Úsáid: novogent <command> [roghanna]",
    onboard: "Suiteáil Novogent ar an ríomhaire seo, nó rith an tsuiteáil arís",
    doctor: "Seiceáil an ríomhaire seo, Hermes agus an tsuiteáil gan aon rud a athrú",
    repair: "Aimsigh Hermes arís agus deisigh cibé rud nach ligeann do Novogent ceangal leis",
    status: "Taispeáin an tsuiteáil agus an bhfuil sí ag freagairt",
    control: "Tosaigh, stop nó atosaigh an freastalaí (agus a thollán)",
    logs: "Taispeáin aschur an fhreastalaí; le -f, leantar á thaispeáint; le --tunnel, taispeántar aschur an tolláin",
    update:
      "Suiteáil an leagan seo agus atosaigh; nuashonraítear Hermes ar dtús má theastaíonn sé ón leagan seo, nó le --hermes",
    updateCheck:
      "Triail an nuashonrú ar chóip de na sonraí agus féach cad a dhéanfadh sé; fanann an leagan atá ag rith mar atá sé",
    rollback: "Fill ar an leagan a bhí suiteáilte roimhe seo",
    connect: "Athraigh an chaoi a gceanglaíonn daoine le Novogent",
    quick: "Oscail seoladh poiblí sealadach gan cuntas Cloudflare, go dtí Ctrl+C",
    serve: "Rith an freastalaí sa teirminéal seo (is é an t-ordú seo a ritheann an tseirbhís)",
    uninstall:
      "Bain na seirbhísí agus na leaganacha suiteáilte; scriosann --purge na sonraí freisin",
    backup: "Déan cúltaca den tsuiteáil iomlán anois, mar a dhéantar de réir sceidil",
    restore: "Cuir cúltaca in áit shonraí na suiteála seo; iarrfar a eochair athshlánaithe ort",
    options: "Roghanna:",
    home: "Fillteán na suiteála (~/.novogent de réir réamhshocraithe)",
    lang: "Teanga na dteachtaireachtaí seo",
    yes: "Ná fiafraigh aon rud, glac leis an réamhshocrú ar gach ceist",
    access: "An chaoi a gceanglaíonn daoine le Novogent, gan fiafraí",
    memory: "Ullmhaigh Honcho don chuimhne in Docker, nó ná hullmhaigh, gan fiafraí",
  },
  system: {
    title: "An ríomhaire seo",
    checking: "An ríomhaire seo á sheiceáil",
    checked: "Seiceáladh an ríomhaire",
    lowMemory:
      "Tá níos lú ná 2 GB de chuimhne RAM ar an ríomhaire seo. D’fhéadfadh na Botanna a bheith mall nó stopadh.",
    lowDisk: "Tá níos lú ná 5 GB saor ar an diosca.",
    inContainer:
      "Tá cuma coimeádáin air seo. I gcoimeádán, is simplí íomhá Novogent (deploy/docker) a úsáid.",
  },
  node: {
    looking: "Node á lorg chun freastalaí Novogent a rith",
    hermes: "Node {{version}} ó Hermes",
    system: "Node {{version}} ar an ríomhaire seo ({{path}})",
    installing: "Á iarraidh ar Hermes a Node féin a shuiteáil",
    installFailed: "Níorbh fhéidir le Hermes a Node a shuiteáil (cód scoir {{code}}).",
    missing:
      "Níl Node {{min}} nó níos nuaí ag Hermes ná ar an ríomhaire seo, agus níorbh fhéidir le Hermes é a shuiteáil.",
  },
  report: {
    os: "{{name}} ({{arch}})",
    memory: "Cuimhne RAM: {{free}} GB saor as {{total}} GB",
    disk: "Diosca: {{free}} GB saor",
    service: "Seirbhísí cúlra: {{manager}}",
    serviceNone:
      "Níl bainisteoir seirbhísí cúlra ann; ní bheidh Novogent ag rith ach fad atá teirminéal ar oscailt",
    linger:
      "Stopann na seirbhísí atá ag {{user}} nuair a logáiltear amach. Chun Novogent a choinneáil ag rith, rith é seo uair amháin: sudo loginctl enable-linger {{user}}",
    container: "Ag rith i gcoimeádán",
    root: "Ag rith mar root. Tá gnáthchuntas níos sábháilte do Bhotanna.",
    tools: "Aimsithe: {{tools}}",
    hermesNone: "Níl Hermes ar an ríomhaire seo",
    hermesBroken: "ní ritheann sé: {{error}}",
    hermesMethod: "suiteáilte le {{method}} san fhillteán {{dir}}",
    hermesOld: "níos sine ná {{min}}, an leagan is sine de Hermes a oibríonn le Novogent",
    hermesNoClient: "níl cliant geata do Node ag an Hermes seo; nuashonraigh é",
    hermesDesktop: "Tá aip deisce Hermes suiteáilte: {{path}}",
    hermesContainer: "Tá coimeádán Hermes ag rith: {{name}}",
    homeMissing: "Níl {{path}} ann fós",
    home: "{{path}}",
    homeProfiles_one: "Gníomhaire amháin: {{names}}",
    homeProfiles_two: "{{count}} ghníomhaire: {{names}}",
    homeProfiles_few: "{{count}} ghníomhaire: {{names}}",
    homeProfiles_many: "{{count}} ngníomhaire: {{names}}",
    homeProfiles_other: "{{count}} gníomhaire: {{names}}",
    homeModel: "Samhail: {{model}} ({{provider}})",
    homeNoModel: "Níor roghnaíodh samhail fós",
    homeGatewayUp: "Tá an geata ag rith (v{{version}})",
    homeGatewayDown: "Níl an geata ag rith",
    homePluginOn: "Tá breiseán Novogent ar siúl ({{target}})",
    homePluginOff: "Tá breiseán Novogent nasctha ach múchta ({{target}})",
    homeBotMode: "Tá Botanna Novogent ann cheana",
  },
  hermes: {
    title: "Hermes",
    looking: "Hermes á lorg",
    shared:
      "Stopadh anseo, mar d’fhéadfadh athrú ar Hermes cur isteach ar an obair sna suiteálacha seo: {{names}}. Féach cé acu a úsáideann an Hermes céanna sula ndéanann tú é a nuashonrú nó a dheisiú.",
    unknown: "suiteáil áitiúil anaithnid",
    found_one: "Aimsíodh Hermes",
    found_two: "Aimsíodh {{count}} shuiteáil Hermes",
    found_few: "Aimsíodh {{count}} shuiteáil Hermes",
    found_many: "Aimsíodh {{count}} suiteáil Hermes",
    found_other: "Aimsíodh {{count}} suiteáil Hermes",
    oldQuestion: "Tá Hermes {{version}} níos sine ná {{min}}. Cad ba cheart a dhéanamh?",
    update: "Nuashonraigh an Hermes seo",
    install: "Suiteáil Hermes nua lena shuiteálaí oifigiúil",
    stop: "Stop anseo",
    stopHint: "Suiteáil Hermes tú féin, ansin rith é seo arís",
    missingQuestion:
      "Níl aon Hermes ar an ríomhaire seo a d’oibreodh le Novogent. An bhfuil tú ag iarraidh é a shuiteáil anois?",
    namedBroken:
      "Ní ritheann an Hermes a roghnaíodh do Novogent ({{bin}}: {{problem}}). Níor athraíodh aon rud. Deisigh an Hermes sin nó roghnaigh ceann eile, ansin rith é seo arís.",
    namedNoClient:
      "Níl cliant geata do Novogent ag an Hermes a roghnaíodh ({{bin}}). Níor athraíodh aon rud. Nuashonraigh an Hermes sin nó roghnaigh ceann eile, ansin rith é seo arís.",
    stopped: "Stoptha. Suiteáil Hermes ({{url}}), ansin rith novogent onboard arís.",
    stopped_app:
      "Stoptha. Suiteáil Hermes ({{url}}), ansin suiteáil Novogent ar an ríomhaire seo arís.",
    updating: "Hermes á nuashonrú lena nuashonraitheoir féin",
    updateFailed: "Chríochnaigh nuashonrú Hermes le cód {{code}}.",
    installing: "Suiteálaí Hermes á rith ({{url}})",
    installFailed: "Chríochnaigh suiteálaí Hermes le cód {{code}}.",
    installed: "Suiteáladh Hermes",
    notSettled:
      "Níl aon Hermes ann fós a d’oibreodh le Novogent, tar éis é a shuiteáil agus a nuashonrú. Rith novogent doctor chun an chúis a fheiceáil.",
    notSettled_app:
      "Níl aon Hermes ann fós a d’oibreodh le Novogent, tar éis é a shuiteáil agus a nuashonrú. Roghnaigh “Seiceáil an ríomhaire seo”, faoi “Novogent ar an ríomhaire seo” sa roghchlár.",
    preparing: "Hermes an spáis oibre á ullmhú",
    prepared: "Tá Hermes réidh",
  },
  home: {
    title: "Fillteáin Hermes",
    question: "Cá gcoinneofar Botanna an spáis oibre?",
    separate: "I bhfillteán Hermes dá gcuid féin (molta)",
    separateHint: "{{path}}; fanann do Hermes féin mar atá sé",
    existing: "I do Hermes féin",
    existingHint_one: "{{path}}; déanfar Bot den ghníomhaire atá ann",
    existingHint_two: "{{path}}; tá {{count}} ghníomhaire ann, agus déanfar Botanna díobh",
    existingHint_few: "{{path}}; tá {{count}} ghníomhaire ann, agus déanfar Botanna díobh",
    existingHint_many: "{{path}}; tá {{count}} ngníomhaire ann, agus déanfar Botanna díobh",
    existingHint_other: "{{path}}; tá {{count}} gníomhaire ann, agus déanfar Botanna díobh",
    existingNew: "{{path}}, le cruthú anois",
    sharedGateway: "Tá geata do Hermes féin ag rith; úsáidfidh Novogent é freisin.",
  },
  workspace: {
    question: "Fillteán do chomhaid agus do thionscadail na mBotanna",
    absolute: "Tabhair cosán iomlán: tosaigh le /, nó le litir tiomántáin ar Windows.",
    inRepository:
      "Is stór git é {{repository}}. Cheapfadh Botanna a bheadh ag obair ann gurb é a dtionscadal é.",
  },
  port: {
    invalid: "Ní uimhir phoirt é {{port}} (1 go 65535).",
    moved: "Tá port {{from}} in úsáid cheana; úsáidfidh Novogent {{to}}.",
    busy: "Tá port {{port}} in úsáid ag ríomhchlár eile.",
  },
  access: {
    question: "Conas a cheanglóidh daoine le Novogent?",
    addressUsed: "Tá an seoladh seo in úsáid ag spás oibre eile. Roghnaigh óstainm eile.",
    invalidHostname: "Tabhair óstainm ar nós novogent.example.com, gan https://.",
    local: {
      label: "An ríomhaire seo amháin",
      hint: "http://localhost; cuir bealach isteach ó áit eile leis am ar bith in Socruithe > Cianrochtain, nó le novogent connect",
      hint_app:
        "http://localhost; cuir bealach isteach ó áit eile leis am ar bith faoi “Novogent ar an ríomhaire seo” sa roghchlár",
    },
    lan: {
      label: "Líonra áitiúil",
      hint: "Osclaíonn gutháin ar an líonra céanna {{address}}",
      none: "Níl seoladh líonra áitiúil ag an ríomhaire seo.",
      passkeys:
        "Ní cheadaíonn brabhsálaithe paseochracha ná fógraí ach thar HTTPS nó ar localhost. Ar sheoladh líonra áitiúil, logáil isteach le pasfhocal.",
    },
    cloudflare: {
      label: "Cloudflare Tunnel (molta le haghaidh cianrochtana)",
      hint: "Seoladh buan https ar d’fhearann féin, gan aon phort oscailte; teastaíonn cuntas Cloudflare a bhfuil an fearann ann",
      hostname: "Seoladh ar d’fhearann",
      downloading: "cloudflared á íoslódáil",
      downloaded: "Íoslódáladh cloudflared",
      needsLogin:
        "Teastaíonn brabhsálaí chun logáil isteach ar Cloudflare. Rith novogent connect i dteirminéal, nó roghnaigh an bealach le token (cloudflare-token).",
      loginNote:
        "Osclófar leathanach Cloudflare sa bhrabhsálaí: logáil isteach, roghnaigh an fearann agus faomh é. Mura n-osclaíonn brabhsálaí, oscail an nasc a thaispeánann cloudflared.",
      loginFailed: "Níor críochnaíodh an logáil isteach ar Cloudflare.",
      downloadFailed: "Níorbh fhéidir cloudflared a íoslódáil.",
      creating: "An tollán á shocrú",
      tunnelFailed: "Níorbh fhéidir an tollán a shocrú.",
      routing: "An seoladh á dhíriú ar an tollán",
      recordExists:
        "Tá {{host}} dírithe ar áit eile cheana. An bhfuil tú ag iarraidh é a dhíriú ar an tollán seo?",
      routeFailed: "Níorbh fhéidir an taifead DNS a chruthú.",
    },
    cloudflareToken: {
      label: "Cloudflare Tunnel le token",
      hint: "Cruthaigh an tollán i ndeais Cloudflare agus greamaigh a token; ní theastaíonn brabhsálaí anseo",
      steps:
        "1. I ndeais Cloudflare: Zero Trust > Networks > Tunnels > Create a tunnel (Cloudflared).\n2. Cuir public hostname leis agus socraigh a service mar {{service}}\n3. Cóipeáil an token ón ordú suiteála a thaispeántar ansin (an téacs fada i ndiaidh --token).",
      token: "Token an tolláin",
      invalid: "Níl cuma token tolláin air sin.",
    },
    tailscale: {
      label: "Tailscale (líonra príobháideach)",
      ready: "Osclaíonn do ghléasanna ar an líonra Tailscale https://{{name}}",
      stopped: "Tá Tailscale suiteáilte ach níl sé ceangailte. Rith tailscale up ar dtús.",
      missing: "Níl Tailscale suiteáilte (tailscale.com/download).",
      serving: "An seoladh Tailscale á chur ar siúl",
      serveFailed:
        "Theip ar tailscale serve. B’fhéidir nach mór HTTPS a chur ar siúl don líonra i gconsól riaracháin Tailscale. Chun Tailscale a úsáid gan sudo, rith an t-ordú seo uair amháin: sudo tailscale set --operator=$USER",
    },
    proxy: {
      address:
        "Seoladh IP ríomhaire an tseachfhreastalaí (is uaidh sin amháin a ghlacann Novogent le heolas faoi cé atá ag teacht isteach)",
      invalidAddress: "Scríobh seoladh IP, mar shampla 192.168.1.10.",
      label: "M’fhearann féin agus reverse proxy",
      hint: "Caddy, nginx, Traefik nó seachfhreastalaí eile os comhair an ríomhaire seo",
      url: "An seoladh a osclaíonn daoine",
      invalid: "Scríobh seoladh iomlán, mar shampla https://novogent.example.com.",
      remote:
        "An bhfuil an seachfhreastalaí ag rith ar ríomhaire eile? Má tá, éistfidh Novogent ar an líonra, ní ar an ríomhaire seo amháin.",
      snippet: "Socruithe an tseachfhreastalaí (sábháilte san fhillteán {{folder}} freisin)",
    },
  },
  app: {
    installing: "Novogent á shuiteáil",
    installed: "Suiteáladh Novogent {{folder}}",
  },
  plugin: {
    enabling: "Breiseán Hermes Novogent á chur ar siúl",
    enabled: "Tá an breiseán ar siúl",
    keptFolder: "Fágadh fillteán an bhreiseáin mar a bhí",
    keptFolderNote:
      "Bhí a fhillteán plugins/novogent féin ag Hermes cheana, agus fágadh mar a bhí é. Bain é agus rith é seo arís chun breiseán an leagain seo a úsáid.",
    reloading: "An breiseán nua á lódáil in Hermes",
    reloaded_one: "Tá an breiseán nua á rith ag Hermes do Bhot amháin",
    reloaded_two: "Tá an breiseán nua á rith ag Hermes do {{count}} Bhot",
    reloaded_few: "Tá an breiseán nua á rith ag Hermes do {{count}} Bhot",
    reloaded_many: "Tá an breiseán nua á rith ag Hermes do {{count}} mBot",
    reloaded_other: "Tá an breiseán nua á rith ag Hermes do {{count}} Bot",
    noGateway: "Níl geata Hermes ag rith; lódálfaidh sé an breiseán nua nuair a thosóidh sé",
    notReloaded: "Choinnigh Hermes an breiseán roimhe seo",
    reloadFailed:
      "Beidh an seanbhreiseán ag {{bots}} go dtí go n-atosóidh geata Hermes (hermes gateway restart).",
    reloadFailed_app:
      "Beidh an seanbhreiseán ag {{bots}} go dtí go n-atosóidh geata Hermes, mar shampla nuair a atosóidh an ríomhaire seo.",
  },
  gateway: {
    installing: "Geata Hermes á shocrú mar sheirbhís",
    installed: "Tá seirbhís gheata Hermes réidh",
    failed:
      "Níorbh fhéidir seirbhís gheata Hermes a shocrú; tosóidh freastalaí Novogent an geata nuair a bheidh sé ag teastáil",
    stopping: "Geata Hermes do Bhotanna Novogent á stopadh",
    stopped: "Stopadh geata Hermes",
    notStopped:
      "Níor stop geata Hermes; leanfaidh a chuid Botanna orthu ag obair go dtí go stopfaidh sé",
    checking: "An ceangal idir Novogent agus Hermes á sheiceáil",
    reachable: "Tá Hermes ag freagairt Novogent",
    unreachable: "Níl Hermes ag freagairt Novogent",
    reasonTitle: "Teachtaireacht ó Hermes",
    repairLater:
      "Ní féidir leis na Botanna freagairt go dtí go mbeidh Hermes ag freagairt Novogent. Nuair a bheidh an fhadhb thuas réitithe, seiceálfaidh agus deiseoidh novogent repair an ceangal.",
    repairLater_app:
      "Ní féidir leis na Botanna freagairt go dtí go mbeidh Hermes ag freagairt Novogent. Nuair a bheidh an fhadhb thuas réitithe, roghnaigh “Deisigh an ceangal le Hermes”, faoi “Novogent ar an ríomhaire seo” sa roghchlár.",
  },
  service: {
    installing: "An tseirbhís chúlra á socrú",
    installed: "Tá an tseirbhís réidh ({{manager}})",
    starting: "Novogent á thosú",
    started: "Tosaíodh Novogent",
    unavailable: "Níl bainisteoir seirbhísí cúlra ar an ríomhaire seo; tosaigh Novogent tú féin.",
    linger:
      "Stopann na seirbhísí atá ag {{user}} nuair a logáiltear amach. Chun Novogent a choinneáil ag rith, rith é seo uair amháin: sudo loginctl enable-linger {{user}}",
    lingerOn: "Fanfaidh Novogent ag rith tar éis duit logáil amach",
    runYourself: "Tosaigh Novogent leis seo",
  },
  health: {
    waiting: "Ag fanacht le freagra ón bhfreastalaí",
    up: "Tá an freastalaí ag freagairt (v{{version}})",
    timeout: "Níor fhreagair an freastalaí laistigh de 90 soicind",
    failed: "Níor thosaigh Novogent.",
    logsTitle: "Faigh amach cén fáth leis seo",
  },
  done: {
    title: "Tá Novogent réidh",
    open: "Oscail {{url}}",
    addresses: "Freagraíonn sé anseo freisin:",
    ownerLink: "Cruthaigh cuntas úinéara an spáis oibre ag an nasc seo; tá an cód socraithe ann:",
    ownerCode: "An cód socraithe, má scríobhann tú an seoladh tú féin: {{code}}",
    model: "Ansin iarrfaidh an aip cuntas samhla, agus beidh an chéad Bhot ag fanacht ina chomhrá.",
    connectLater: "Chun é a oscailt ó ghuthán nó ó áit eile: novogent connect",
    outro: "Déanta.",
  },
  onboard: {
    title: "Novogent {{version}}",
    again:
      "Tá Novogent {{version}} suiteáilte cheana san fhillteán {{home}}. Coinnítear sonraí an spáis oibre an uair seo, agus ní athraítear ach an méid a roghnaíonn tú.",
    applying: "Á shuiteáil",
    stopped: "Stopadh an tsuiteáil.",
  },
  doctor: {
    title: "Seiceáil Novogent",
    noInstall: "Níl Novogent suiteáilte san fhillteán {{home}} fós (novogent onboard).",
    noInstall_app: "Níl Novogent suiteáilte san fhillteán {{home}} fós.",
    done: "Tá an tseiceáil déanta; níor athraíodh aon rud.",
  },
  status: {
    title: "Suiteáil",
    version: "Leagan {{version}} ({{root}})",
    address: "Seoladh: {{url}}",
    access: "Bealach isteach: {{kind}}",
    workspace: "Fillteán oibre: {{path}}",
    hermes: "Hermes: {{bin}}, fillteán {{home}}",
    server: "Seirbhís an fhreastalaí: {{state}}",
    tunnel: "Seirbhís an tolláin: {{state}}",
    noService: "Gan seirbhís chúlra; tosaithe de láimh",
    up: "Ag freagairt (v{{version}})",
    down: "Gan freagra",
    ownerLink: "Clárú an úinéara (go dtí an chéad chuntas): {{link}}",
    memory: "Cuimhne (Honcho): {{url}}, {{state}}",
    memoryUp: "ag rith",
    memoryDown: "stoptha",
    memoryUnknown: "níl Docker ag freagairt",
    kinds: {
      local: "an ríomhaire seo amháin",
      lan: "líonra áitiúil",
      cloudflare: "Cloudflare Tunnel",
      "cloudflare-token": "Cloudflare Tunnel le token",
      tailscale: "Tailscale",
      proxy: "d’fhearann féin agus reverse proxy",
    },
  },
  manage: {
    notInstalled: "Níl Novogent suiteáilte san fhillteán {{home}} (novogent onboard).",
    notInstalled_app: "Níl Novogent suiteáilte san fhillteán {{home}}.",
    noService: "Níl seirbhís chúlra ag an tsuiteáil seo; rith í le novogent serve.",
    noService_app:
      "Tá an tsuiteáil seo ag rith gan seirbhís chúlra, mar sin ní féidir leis an aip í a thosú ná a stopadh.",
    started: "Tosaithe",
    stopped: "Stoptha",
    restarted: "Atosaithe",
    restartYourself: "Atosaigh an novogent serve atá ag rith chun an leagan nua a úsáid.",
    restartYourself_app:
      "Atosaigh Novogent san áit a bhfuil sé ag rith chun an leagan nua a úsáid.",
  },
  memory: {
    ask: "An bhfuil tú ag iarraidh an chuimhne a shocrú ar an ríomhaire seo? Íoslódálfaidh Novogent Honcho, seirbhís na cuimhne, in Docker anois, agus tosóidh sé í nuair a roghnóidh tú samhlacha na cuimhne san aip.",
    preparing: "Honcho á íoslódáil don chuimhne (tógann sé cúpla nóiméad an chéad uair)",
    prepared: "Íoslódáladh Honcho don chuimhne",
    turnOn:
      "Chun an chuimhne a chur ar siúl, roghnaigh a cuid samhlacha san aip faoi Socruithe > Cuimhne, agus ansin “Socraigh an chuimhne”.",
    elsewhere:
      "Ritheann an chuimhne ar Honcho. Socraíonn Novogent féin é ar Linux agus ar macOS; anseo, téigh go Socruithe > Cuimhne san aip agus ceangail Honcho atá ag rith agat.",
    docker: {
      missing:
        "Ritheann an chuimhne ar Honcho in Docker, agus níl Docker ar an ríomhaire seo. Suiteáil Docker le Compose, ansin socraigh an chuimhne san aip faoi Socruithe > Cuimhne.",
      stopped:
        "Ritheann an chuimhne ar Honcho in Docker, agus níl Docker ag rith. Tosaigh Docker, ansin socraigh an chuimhne san aip faoi Socruithe > Cuimhne.",
      denied:
        "Ritheann an chuimhne ar Honcho in Docker, agus níl cead ag an úsáideoir seo Docker a úsáid. Cuir an t-úsáideoir leis an ngrúpa docker, ansin socraigh an chuimhne san aip faoi Socruithe > Cuimhne.",
    },
    problems: {
      unsupported: "Ní shocraíonn Novogent féin Honcho don chuimhne ach ar Linux agus ar macOS.",
      noDocker: "Níl Docker le Compose ann.",
      dockerStopped: "Níl Docker ag rith.",
      dockerDenied: "Níl cead ag an úsáideoir seo Docker a úsáid.",
      portsBusy: "Tá na poirt a theastaíonn ó Honcho in úsáid ag ríomhchlár eile.",
      download:
        "Níorbh fhéidir Honcho a íoslódáil don chuimhne; bain triail eile as san aip faoi Socruithe > Cuimhne.",
      start: "Níor thosaigh Honcho na cuimhne.",
      timeout: "Níor fhreagair Honcho na cuimhne in am.",
      database: "Níorbh fhéidir léamh ó bhunachar sonraí na cuimhne ná scríobh ann.",
    },
    failed:
      "Níorbh fhéidir Honcho a ullmhú don chuimhne; bain triail eile as san aip faoi Socruithe > Cuimhne.",
    updating: "Honcho na cuimhne á nuashonrú",
    updated: "Tá Honcho na cuimhne cothrom le dáta",
    updateFailed: "Níor nuashonraíodh Honcho na cuimhne",
    updateFailedNote:
      "Tá Honcho na cuimhne fós ag rith ar an leagan a bhí ann. Féach an bhfuil Docker ag rith, ansin nuashonraigh arís.",
  },
  update: {
    title: "Novogent á nuashonrú",
    done: "Nuashonraithe.",
    same: "Tá an leagan seo de Novogent ({{version}}) ag rith cheana.",
    older:
      "Tá {{version}} sa phacáiste seo, atá níos sine ná an leagan suiteáilte, {{installed}}. Fill ar leagan níos luaithe le novogent rollback.",
    older_app:
      "Tá {{version}} san aip seo, atá níos sine ná an leagan suiteáilte, {{installed}}. Chun filleadh ar leagan níos luaithe, roghnaigh “Fill ar an leagan roimhe seo”, faoi “Novogent ar an ríomhaire seo” sa roghchlár.",
    busy: "Tá cúltaca nó athchóiriú idir lámha. Nuashonraigh nuair a bheidh sé déanta.",
    checkTitle: "An nuashonrú go Novogent {{version}} á thriail",
    checkInstalled: "Suiteáladh pacáistí an leagain nua",
    checkBefore: "Sula nuashonraíonn tú",
    checkOneWay:
      "Tugann an nuashonrú seo aitheantas nua do na Botanna, agus nuair a éireoidh leis ní féidir é a chur ar ceal le novogent rollback. Déan cóip de dhiosca an ríomhaire seo ar dtús.",
    checkHermes:
      "Tugann an nuashonrú Hermes go dtí an leagan is nuaí freisin, agus ní féidir é sin a chur ar ceal.",
    checkUntried:
      "Ní féidir tosú an leagain nua a thriail anseo. Mura dtosaíonn sé, cuirfidh an nuashonrú an leagan seo ar ais.",
    checkDone:
      "D’éirigh leis an nuashonrú ar chóip de do shonraí. Níor athraíodh aon rud: d’fhan Novogent {{version}} ag rith. Rith novogent update chun é a shuiteáil.",
    checkFailed:
      "Stopfadh an nuashonrú anseo. Níor athraíodh aon rud: d’fhan Novogent {{version}} ag rith.",
    diskFilled:
      "Líon an diosca agus bunachar sonraí na cuimhne á shábháil. Saor spás, ansin nuashonraigh arís.",
    noRoom: "Teastaíonn {{needed}} saor ar an diosca seo don nuashonrú, agus níl ach {{free}} ann.",
    hermesNeeded:
      "Teastaíonn Hermes {{min}} nó níos nuaí ón leagan seo, agus is é {{version}} atá suiteáilte. Nuashonrófar Hermes tar éis an leagan nua a thriail ar chóip de do shonraí.",
    hermesOld:
      "Tá Hermes fós ar {{version}}, agus teastaíonn {{min}} nó níos nuaí ón leagan seo de Novogent. Níor athraíodh Novogent. Nuashonraigh Hermes, ansin nuashonraigh Novogent arís.",
    hermesUntested:
      "Níor tástáladh an leagan seo de Novogent le Hermes {{version}} fós; is é {{tested}} an ceann is nuaí a tástáladh. Taispeántar in Socruithe > Freastalaí an gcuireann sé isteach ar chuid de Novogent.",
    stopping: "An freastalaí á stopadh",
    stopped: "Stopadh an freastalaí",
    saving: "An bunachar sonraí á shábháil mar atá sé",
    saved: "Sábháladh an bunachar sonraí in {{file}}",
    savingMemory: "Bunachar sonraí na cuimhne á shábháil",
    memorySaved: "Sábháladh bunachar sonraí na cuimhne in {{file}}",
    memoryNotSaved:
      "Níorbh fhéidir bunachar sonraí na cuimhne a shábháil, mar sin fanann an chuimhne ar an leagan atá aici an uair seo.",
    memoryKept:
      "Fanann an chuimhne ar an leagan atá aici, mar níorbh fhéidir a bunachar sonraí a shábháil ar dtús.",
    trying: "Athruithe an leagain nua ar an mbunachar sonraí á dtriail ar chóip",
    tried_one: "Oibríonn athrú amháin ar an mbunachar sonraí gan fadhb",
    tried_two: "Oibríonn {{count}} athrú ar an mbunachar sonraí gan fadhb",
    tried_few: "Oibríonn {{count}} athrú ar an mbunachar sonraí gan fadhb",
    tried_many: "Oibríonn {{count}} n-athrú ar an mbunachar sonraí gan fadhb",
    tried_other: "Oibríonn {{count}} athrú ar an mbunachar sonraí gan fadhb",
    noChanges: "Ní athraíonn an leagan seo aon rud sa bhunachar sonraí",
    transferring: "Aitheantas na mBotanna agus taifid an spáis oibre á ndearbhú",
    transferred: "Dearbhaíodh taifid an spáis oibre agus ceangail na mBotanna",
    incompatible:
      "Ní féidir leis an leagan seo na spásanna oibre go léir a oscailt. Roghnaigh leagan a oibríonn leo.",
    protected:
      "Tá spásanna oibre eile sa tsuiteáil seo. Díshuiteáil í gan a gcuid sonraí a scriosadh.",
    savedTransfer:
      "Tá seanbhunachar sonraí ann cheana don leagan seo. Coinníodh a chomhaid athshlánaithe.",
    uncertain:
      "Níorbh fhéidir cuid de na taifid a dhearbhú. Úsáid an tsuiteáil Hermes, stair na mBotanna agus an spás oibre bunaidh.",
    unverified: {
      home: "Níl {{subject}} mar a bhí nuair a socraíodh an tsuiteáil seo. Cuir an fillteán Hermes, nasc an bhreiseáin agus an spás oibre bunaidh ar ais, ansin nuashonraigh arís.",
      renamed:
        "Bhí ainm eile ar an mBot {{subject}} roimhe seo, mar sin ní féidir a sheantaifid a aithint ó na taifid atá ag Bot eile.",
      older:
        "Tá {{subject}} níos sine ná an Bot a bhfuil an t-ainm sin air, mar sin b’fhéidir gur le Bot níos luaithe é. Bíonn cuma níos nuaí ná a thaifid ar fhillteán Hermes a cóipeáladh nó a athchóiríodh freisin.",
      history:
        "Tá na gníomhartha a taifeadadh don Bhot {{subject}} i stair Bot eile, mar sin b’fhéidir gur leis an mBot sin iad.",
      folder: "Is nasc é {{subject}}. Cuir an fillteán féin ansin, agus nuashonraigh arís.",
      database: "Níor scríobh aon leagan eisithe an bunachar sonraí seo ({{subject}}).",
      record: "Níorbh fhéidir an taifead seo a léamh: {{subject}}.",
      changed: "Athraíodh {{subject}} le linn an nuashonraithe. Nuashonraigh arís.",
    },
    deletedBots:
      "Coinníodh taifid agus comhaid na mBotanna scriosta faoina n-aitheantas féin: {{names}}.",
    severalPeople:
      "Tá a chomhráite féin ag gach duine anois. Is ag an gcéad úinéir a fhanann na comhráite go dtí seo, agus is féidir le gach cuntas eile labhairt le gach Bot agus obair a thabhairt dó. Athraigh é seo in Socruithe > Daoine.",
    unclaimed_one:
      "Níl a fhios cé a shocraigh ceann amháin de na gnáthaimh nó na cártaí, mar sin ní dhéanann sé ach léamh faoi láthair. Oscail agus sábháil é chun go n-oibreoidh sé ar do shon.",
    unclaimed_two:
      "Níl a fhios cé a shocraigh {{count}} cheann de na gnáthaimh agus na cártaí, mar sin ní dhéanann siad ach léamh faoi láthair. Oscail agus sábháil gach ceann acu chun go n-oibreoidh siad ar do shon.",
    unclaimed_few:
      "Níl a fhios cé a shocraigh {{count}} cinn de na gnáthaimh agus na cártaí, mar sin ní dhéanann siad ach léamh faoi láthair. Oscail agus sábháil gach ceann acu chun go n-oibreoidh siad ar do shon.",
    unclaimed_many:
      "Níl a fhios cé a shocraigh {{count}} gcinn de na gnáthaimh agus na cártaí, mar sin ní dhéanann siad ach léamh faoi láthair. Oscail agus sábháil gach ceann acu chun go n-oibreoidh siad ar do shon.",
    unclaimed_other:
      "Níl a fhios cé a shocraigh {{count}} ceann de na gnáthaimh agus na cártaí, mar sin ní dhéanann siad ach léamh faoi láthair. Oscail agus sábháil gach ceann acu chun go n-oibreoidh siad ar do shon.",
    trialFailed: "Theip ar athruithe an leagain nua ar an mbunachar sonraí sa chóip",
    stoppedBy: "Cad a stop an nuashonrú",
    unchanged:
      "Níor athraíodh aon rud: tá Novogent {{version}} ag rith arís, agus a chuid sonraí mar a bhí.",
    stillDown:
      "Níor athraíodh aon rud, ach níor fhreagair Novogent {{version}} nuair a thosaigh sé arís. Faigh amach cén fáth le novogent logs.",
    stillDown_app:
      "Níor athraíodh aon rud, ach níor fhreagair Novogent {{version}} nuair a thosaigh sé arís. Faigh amach cén fáth in “Aschur an fhreastalaí”, faoi “Novogent ar an ríomhaire seo” sa roghchlár.",
    waiting: "Ag fanacht le freagra ó Novogent {{version}}",
    noAnswer: "Níor fhreagair Novogent {{version}}",
    didNotStart: "Níor thosaigh Novogent {{version}}.",
    serverOutput: "An t-aschur deireanach ón bhfreastalaí:",
    reverting: "Ag filleadh ar {{version}}, agus an bunachar sonraí mar a bhí roimh an nuashonrú",
    reverted:
      "Tá Novogent {{version}} ag rith arís, agus a chuid sonraí mar a bhí roimh an nuashonrú. Níor cuireadh an nuashonrú i bhfeidhm.",
    revertFailed:
      "Níor thosaigh Novogent {{version}} ach an oiread. Tá an bunachar sonraí mar a bhí roimh an nuashonrú in {{file}}. Faigh amach cén fáth le novogent logs.",
    revertFailed_app:
      "Níor thosaigh Novogent {{version}} ach an oiread. Tá an bunachar sonraí mar a bhí roimh an nuashonrú in {{file}}. Faigh amach cén fáth in “Aschur an fhreastalaí”, faoi “Novogent ar an ríomhaire seo” sa roghchlár.",
    cannotRevert:
      "Níl leagan níos luaithe ann le filleadh air. Faigh amach cén fáth le novogent logs.",
    cannotRevert_app:
      "Níl leagan níos luaithe ann le filleadh air. Faigh amach cén fáth in “Aschur an fhreastalaí”, faoi “Novogent ar an ríomhaire seo” sa roghchlár.",
  },
  connect: {
    title: "Conas a cheanglaíonn daoine le Novogent",
    address: "An seoladh nua",
    done: "Tá Novogent le fáil anois ag {{url}}.",
  },
  quick: {
    starting: "Seoladh sealadach á oscailt",
    ready: "Seoladh sealadach (go dtí Ctrl+C)",
    temporary:
      "Feicfidh aon duine a osclaíonn an seoladh seo an leathanach logála isteach. Bíonn seoladh nua ann gach uair a ritear an t-ordú; chun seoladh buan a fháil, úsáid novogent connect.",
    closed: "Tá an seoladh sealadach dúnta.",
  },
  backup: {
    title: "Cúltaca de Novogent á dhéanamh",
    off: "Níl eochair athshlánaithe ag na cúltacaí fós. Cuir ar siúl iad san aip faoi Socruithe > Cúltacaí; taispeánfar an eochair uair amháin.",
    steps: {
      hermes:
        "Cúltaca de Hermes á dhéanamh: gach Bot, a chomhráite, a chuimhne, a scileanna, a ghnáthaimh agus a logálacha isteach",
      database: "Cúltaca de bhunachar sonraí agus de rúin Novogent á dhéanamh",
      memory: "Cúltaca de bhunachar sonraí na cuimhne á dhéanamh",
      archive: "An cúltaca á chriptiú leis an eochair athshlánaithe, an fillteán oibre san áireamh",
      folder: "Á chóipeáil isteach i bhfillteán na gcúltacaí",
      s3: "Á uaslódáil go dtí an stóras",
    },
    problems: {
      off: "Níl aon eochair athshlánaithe ag na cúltacaí fós.",
      notInstalled: "Níl Novogent suiteáilte anseo.",
      busy: "Tá cúltaca nó athchóiriú eile idir lámha.",
      hermes: "Níorbh fhéidir le Hermes cúltaca a dhéanamh de féin.",
      database: "Níorbh fhéidir bunachar sonraí Novogent a léamh.",
      archive:
        "Níorbh fhéidir comhad an chúltaca a scríobh. Féach an bhfuil spás saor ar an diosca.",
    },
    done: "Cúltaca déanta: {{file}} ({{size}})",
    missingMachines:
      "Tá sonraí ó shuiteáil Hermes amháin nó níos mó in easnamh sa chúltaca seo. Seiceáil a gceangail in Socruithe > Freastalaí agus déan cúltaca arís.",
    missingMemory: "Níl bunachar sonraí na cuimhne sa chúltaca seo: ní raibh a Honcho ag rith.",
    missingHermesFiles:
      "D’fhág Hermes roinnt comhad as a chuid féin; tá an chuid eile sa chúltaca.",
    folderFailed: "Theip ar an gcóipeáil isteach i bhfillteán na gcúltacaí.",
    s3Failed: "Theip ar an uaslódáil chuig an stóras.",
  },
  restore: {
    title: "Cúltaca á athchóiriú",
    noFile: "Níl aon chomhad anseo: {{file}}.",
    askKey: "Eochair athshlánaithe an chúltaca",
    notAKey: "Tosaíonn eochair athshlánaithe le AGE-SECRET-KEY-PQ-1.",
    fetching: "An cúltaca á íoslódáil ón stóras",
    opening: "An cúltaca á oscailt",
    opened: "Osclaíodh an cúltaca a rinneadh: {{date}}",
    wrongKey: "Ní osclaíonn an eochair athshlánaithe seo an cúltaca.",
    notABackup: "Ní cúltaca Novogent é an comhad seo, nó tá sé millte.",
    summaryTitle: "Sa chúltaca",
    summary: "Déanta: {{date}}, ag Novogent {{novogent}}, le Hermes {{hermes}}.",
    summaryMemory: "Tá bunachar sonraí na cuimhne ann.",
    summaryNoMemory: "Níl bunachar sonraí na cuimhne ann.",
    undoPoint:
      "Cúltaca den tsuiteáil seo á dhéanamh ar dtús, le go bhféadfar an t-athchóiriú a chur ar ceal",
    undoPointMade: "Cúltaca den tsuiteáil seo: {{file}}",
    stopping: "Novogent agus a chuid Botanna á stopadh",
    steps: {
      hermes: "Hermes á chur ar ais: gach Bot, a chomhráite, a chuimhne agus a logálacha isteach",
      database: "Bunachar sonraí agus rún Novogent á gcur ar ais",
      workspace: "An fillteán oibre á chur ar ais",
      memory: "Bunachar sonraí na cuimhne á chur ar ais agus a Honcho á thosú",
    },
    hermesNote: "D’fhág Hermes roinnt comhad ar lár:",
    hermesRefused:
      "Dhiúltaigh Hermes don chúltaca agus níor athchóirigh sé aon rud. Níor athraíodh an tsuiteáil seo.",
    unchanged: "Tá Novogent ag rith arís mar a bhí.",
    startYourself: "Tosaigh Novogent arís: níl seirbhís ag an tsuiteáil seo a thosaíonn é.",
    workspaceAside: "Is é {{folder}} anois an fillteán oibre a bhí anseo.",
    memoryFailed:
      "Níorbh fhéidir Honcho na cuimhne a chur ar ais: {{problem}} Ní bheidh cuimhne ag na Botanna go dtí go mbeidh sé ag rith arís.",
    done: "Athchóirithe. Chun é a chur ar ceal, athchóirigh {{file}} leis an eochair athshlánaithe chéanna.",
    failed: "Stop an t-athchóiriú sular críochnaíodh é.",
    undo: "Tá cuid den chúltaca curtha ar ais. Chun filleadh ar an rud a bhí ann, athchóirigh {{file}} leis an eochair athshlánaithe chéanna.",
  },
  rollback: {
    incompatible:
      "Ní féidir leis an leagan seo ID na mBotanna sa spás oibre a léamh. Athchóirigh an leagan roimhe seo lena bhunachar sonraí agus a fhillteáin oibre féin.",
    none: "Níl leagan níos luaithe ann le filleadh air.",
    done: "Ar ais ar {{folder}}.",
  },
  repair: {
    title: "Ceangal Novogent le Hermes á dheisiú",
    noVersion:
      "Níl aon leagan sa tsuiteáil seo le deisiú; rith novogent onboard chun é a shuiteáil arís.",
    noVersion_app:
      "Níl aon leagan sa tsuiteáil seo le deisiú; chun Novogent a shuiteáil arís, roghnaigh “Rith an tsuiteáil arís”, faoi “Novogent ar an ríomhaire seo” sa roghchlár.",
    moved: "Ritheann Novogent Hermes ó {{to}} anois ({{from}} a bhí ann)",
    gateway: "Seirbhís gheata Hermes á nuashonrú",
    gatewayStarted: "Tá seirbhís gheata Hermes cothrom le dáta agus ag rith",
    gatewayFailed: "Níor thosaigh seirbhís gheata Hermes",
    noGatewayService:
      "Níl seirbhís gheata san fhillteán Hermes seo; tosaíonn freastalaí Novogent an geata",
    done: "Deisithe: tá Hermes ag freagairt Novogent.",
    notDone: "Níl Hermes ag freagairt Novogent fós; tá an chúis sa teachtaireacht ó Hermes thuas.",
    stopped: "Stopadh an deisiú.",
  },
  uninstall: {
    purgeQuestion:
      "An bhfuil tú ag iarraidh {{home}} a scriosadh, mar aon le bunachar sonraí an spáis oibre, a rún agus fillteán Hermes Novogent? Ní féidir é seo a chur ar ceal.",
    keptData:
      "Bainte. Fanann sonraí an spáis oibre san fhillteán {{home}}; aimseoidh novogent onboard arís iad.",
    keptData_app:
      "Bainte. Fanann sonraí an spáis oibre san fhillteán {{home}}; aimseofar arís iad má shuiteálann tú Novogent ar an ríomhaire seo arís.",
    purged: "Bainte, mar aon leis na sonraí go léir.",
  },
};
