import type { Translated } from "../../translation";

export const settings: Translated = {
  title: "Socruithe",
  loadError:
    "Níl an freastalaí ag freagairt faoi láthair. Féach an bhfuil sé ag rith agus bain triail eile as.",
  hermesOffline:
    "Níl Hermes ag freagairt faoi láthair. Féach an bhfuil sé ag rith agus bain triail eile as.",
  repair: {
    intro:
      "Aimsíonn an deisiú Hermes arís, nuashonraíonn sé seirbhís an gheata agus seiceálann sé an ceangal. Ní athraítear sonraí an spáis oibre.",
    start: "Deisigh an ceangal",
    running: "Á dheisiú…",
    reason: "Teachtaireacht ó Hermes",
    done: "Deisithe. Tá Novogent ceangailte le Hermes arís.",
    restarting: "Deisithe. Tá Novogent ag atosú chun é a úsáid…",
    notDone: "Níl Hermes ag freagairt Novogent fós. Tá an chúis sna céimeanna deireanacha thuas.",
    failed: "Stop an deisiú sular críochnaíodh é. Bain triail eile as.",
    notInstalled: "Níl an freastalaí seo ag rith ó shuiteáil ar féidir le Novogent í a dheisiú.",
  },
  readOnly: "Ní féidir ach leis an duine a shuiteáil Novogent é seo a athrú.",
  mainBot: {
    fallback: "An príomh-Bhot",
  },
  sections: {
    label: "Rannóga na socruithe",
    setup: "Socrú",
    account: "Cuntas",
    company: "Spás oibre",
    models: "Samhlacha",
    notifications: "Fógraí",
    security: "Slándáil",
    remoteAccess: "Cianrochtain",
    backups: "Cúltacaí",
    memory: "Cuimhne",
    server: "Freastalaí",
    about: "Maidir leis",
  },
  frame: {
    person: "{{name}}, {{title}}",
    line: "{{company}} · {{person}}",
  },
  index: {
    titleEmail: "{{title}} · {{email}}",
    companyAndBots: "Spás oibre agus Botanna",
    access: "Rochtain agus slándáil",
    services_one: "Seirbhís amháin",
    services_two: "{{count}} sheirbhís",
    services_few: "{{count}} sheirbhís",
    services_many: "{{count}} seirbhís",
    services_other: "{{count}} seirbhís",
    quiet: "Ciúin {{start}}–{{end}}",
    devices_one: "Gléas amháin",
    devices_two: "{{count}} ghléas",
    devices_few: "{{count}} ghléas",
    devices_many: "{{count}} ngléas",
    devices_other: "{{count}} gléas",
    version: "Leagan {{version}}",
    serverHealthy: "Ag obair mar is ceart",
    serverDegraded: "Is fiú féachaint air",
    serverUnreachable: "Níl Hermes ag freagairt",
  },
  account: {
    title: "Cuntas",
    intro: "Feiceann daoine sa spás oibre seo d’ainm agus do ghrianghraf.",
  },
  company: {
    title: "Spás oibre",
    intro: "Feiceann gach duine sa spás oibre seo an t-ainm, an dath agus an lógó céanna.",
    name: "Ainm",
    nameHint:
      "Le feiceáil in aice le deilbhín an spáis oibre, i roghchláir agus ar leathanach an spáis oibre.",
    nameFailed: "Níor sábháladh an t-ainm. Bain triail eile as.",
    saveName: "Sábháil an t-ainm",
    timeZone: "Crios ama",
    timeZoneNote:
      "Leanann gnáthaimh nua agus tuairiscí seachtainiúla an clog seo. Coinníonn na gnáthaimh atá agat cheana a gclog féin.",
    timeZoneFailed: "Níor sábháladh an crios ama. Bain triail eile as.",
    contents: "Sa spás oibre seo",
    teams: "Foirne",
    budget: "Buiséad",
    monthlyLimit: "Teorainn mhíosúil",
    noLimit: "Gan teorainn",
    spent: "Caite an mhí seo",
    spentShare: "{{spent}} · {{share}}%",
  },
  rows: {
    models: "Samhlacha",
    modelsNone: "Níl aon cheann ann fós",
    bots: "Botanna",
    people: "Daoine",
    transfer: "Bog agus tabhair ar láimh",
    server: "Freastalaí",
    remoteAccess: "Cianrochtain",
    backups: "Cúltacaí",
    backupsOn: "Ar siúl",
    backupsOff: "Múchta",
    security: "Logáil isteach agus slándáil",
    changes: "Stair na n-athruithe",
    about: "Maidir leis",
  },
  chat: {
    title: "Comhrá",
    steps: "Taispeáin na céimeanna fad atá Bot ag obair",
    stepsNote:
      "Nuair atá sé múchta, ní fheictear ach an chéim is déanaí. Tapáil í chun iad go léir a fheiceáil.",
    lookout: "Nótaí taoibh fad atá Bot ag obair",
    lookoutNote:
      "Tar éis do Bhot píosa oibre níos faide a dhéanamh duit, tugtar súil ghasta ar an gcomhrá agus luaitear rud amháin nár mhaith leat a chailleadh, má tá a leithéid ann. Úsáidtear samhail an Bhot féin chuige sin.",
  },
  appearance: {
    title: "Cuma",
    theme: "Téama",
    system: "Córas",
    light: "Geal",
    dark: "Dorcha",
    sample: "A",
    textSize: "Méid an téacs",
    small: "Téacs beag",
    default: "Gnáthmhéid téacs",
    large: "Téacs mór",
    larger: "Téacs níos mó",
    largest: "An téacs is mó",
    note: "Coinnítear é seo le do chuntas, mar sin bíonn an chuma chéanna ar gach gléas a logálann tú isteach air.",
    companyColour: "Dath an spáis oibre",
    companyColourNote:
      "Bíonn an dath seo ar an deilbhín ag barr an roghchláir do gach duine. Roghnaigh dath a chabhróidh leat do chuid spásanna oibre a aithint óna chéile.",
    companyColourFailed: "Níor athraíodh an dath. Bain triail eile as.",
    companyLogo: "Lógó an spáis oibre",
    companyLogoNote:
      "Feiceann gach duine an lógó seo ar thaobh na láimhe clé de scáileán leathan, i gcluaisín an bhrabhsálaí agus i liosta spásanna oibre na haipe deisce.",
    companyLogoFailed: "Níor athraíodh an lógó. Bain triail eile as.",
  },
  picture: {
    choose: "Roghnaigh pictiúr",
    change: "Athraigh",
    remove: "Bain",
    unreadable:
      "Ní féidir le Novogent an comhad sin a léamh mar phictiúr. Roghnaigh PNG, JPEG, WebP nó SVG.",
  },
  profile: {
    title: "Próifíl",
    picture: "Do ghrianghraf",
    pictureNote: "Feiceann gach duine sa spás oibre seo é in aice le d’ainm.",
    pictureFailed: "Níor athraíodh an grianghraf. Bain triail eile as.",
    name: "Ainm",
    nameHint: "An t-ainm a fheiceann daoine sa spás oibre seo.",
    nameEmpty: "Scríobh ainm.",
    nameFailed: "Níor athraíodh an t-ainm. Bain triail eile as.",
    save: "Sábháil",
    email: "Ríomhphost",
  },
  language: {
    title: "Teanga",
    beta: "{{name}} (béite)",
  },
  timeZone: {
    title: "Crios ama",
    note: "Taispeántar agus socraítear amanna de réir an chloig seo.",
    device: "Uathoibríoch ({{zone}})",
    server: "Clog an fhreastalaí",
    company: "Clog an spáis oibre",
  },
  signOut: "Logáil amach",
  signingOut: "Á logáil amach…",
  signOutFailed:
    "Níorbh fhéidir logáil amach. Féach an bhfuil ceangal agat agus bain triail eile as.",
  backups: {
    title: "Cúltacaí",
    intro:
      "De réir an sceidil a shocraíonn tú, déanann Novogent cúltaca de thaifid, de chuntais, d’fhillteán oibre agus de chuimhne an spáis oibre. Déanann sé cúltaca freisin de na Botanna, na comhráite agus na gnáthaimh ar gach ríomhaire ceangailte.",
    unavailable:
      "Níl aon fhillteán suiteála ag an bhfreastalaí seo, mar sin ní dhéanann sé cúltacaí. Déan cúltaca d’fhillteán na sonraí san áit a bhfuil sé ag rith.",
    unavailableRestore:
      "Chun filleadh ar staid níos luaithe, stop an coimeádán, cuir a imleabhar sonraí ar ais ón gcúltaca atá ag an ardán a ritheann é (Docker, Coolify), agus tosaigh arís é.",
    off: {
      title: "Déan cúltaca den spás oibre de réir sceidil",
      body: "Criptítear gach cúltaca le heochair athshlánaithe nach bhfuil ag aon duine ach tusa. Gan an eochair, ní féidir le haon duine cúltaca a oscailt, Novogent san áireamh.",
      start: "Cuir cúltacaí ar siúl",
    },
    key: {
      title: "D’eochair athshlánaithe",
      body: "Coinnigh i mbainisteoir pasfhocal í, nó priontáil í agus cuir in áit shábháilte í. Osclaíonn sí gach cúltaca a dhéanfar as seo amach. Ní choinníonn Novogent í agus ní féidir leis í a thaispeáint arís.",
      replacing:
        "Ní osclóidh ach an tseaneochair na cúltacaí a rinneadh roimhe seo. Coinnigh í go dtí go mbeidh siad imithe.",
      copy: "Cóipeáil",
      copied: "Cóipeáilte",
      save: "Sábháil mar chomhad",
      fileName: "novogent-eochair-athshlanaithe.txt",
      fileText:
        "# Eochair athshlánaithe Novogent\n# Osclaíonn sí na cúltacaí a rinneadh léi: novogent restore --key-file <an comhad seo>, nó age -d -i <an comhad seo>.\n{{key}}\n",
      saved: "Shábháil mé an eochair athshlánaithe",
      turnOn: "Cuir cúltacaí ar siúl",
      useNew: "Úsáid an eochair nua",
      failed: "Níorbh fhéidir eochair a dhéanamh. Bain triail eile as.",
    },
    status: {
      title: "Stádas",
      last: "An cúltaca deireanach",
      never: "Níl aon cheann ann fós",
      next: "An chéad chúltaca eile",
      soon: "I gceann cúpla nóiméad",
      running: "Cúltaca á dhéanamh",
      now: "Déan cúltaca anois",
      failed: "Theip ar an gcúltaca deireanach",
    },
    steps: {
      hermes: "Cúltaca de na Botanna á dhéanamh",
      database: "Cúltaca de thaifid Novogent á dhéanamh",
      memory: "Cúltaca den chuimhne á dhéanamh",
      archive: "An cúltaca á chriptiú",
      folder: "Á chóipeáil go dtí an fillteán",
      s3: "Á uaslódáil go dtí an stóras",
    },
    problems: {
      off: "Níl aon eochair athshlánaithe ag na cúltacaí fós.",
      notInstalled: "Ní dhéanann an freastalaí seo cúltacaí.",
      busy: "Tá cúltaca nó athchóiriú eile idir lámha. Bain triail eile as nuair a bheidh sé críochnaithe.",
      hermes:
        "Níorbh fhéidir le Hermes cúltaca de féin a dhéanamh. Féach an bhfuil sé ag rith agus bain triail eile as.",
      database: "Níorbh fhéidir taifid Novogent a léamh.",
      archive:
        "Níorbh fhéidir an cúltaca a scríobh. Seiceáil an spás saor ar dhiosca an fhreastalaí.",
    },
    missingMachines:
      "Tá sonraí ó ríomhaire péireáilte amháin nó níos mó in easnamh ón gcúltaca deireanach. Ceangail arís iad agus déan cúltaca nua sula n-athchóiríonn tú an spás oibre.",
    missingMemory:
      "Níl bunachar sonraí na cuimhne sa chúltaca deireanach, mar ní raibh seirbhís na cuimhne ag rith. Tá a stádas le feiceáil in Socruithe > Cuimhne.",
    missingHermesFiles:
      "D’fhág Hermes cúpla comhad as an gcúltaca deireanach. Tá an chuid eile ann.",
    folderFailed: "Níorbh fhéidir an cúltaca deireanach a chóipeáil go dtí an fillteán.",
    s3Failed: "Níorbh fhéidir an cúltaca deireanach a uaslódáil go dtí an stóras.",
    kept: {
      title: "Ar an bhfreastalaí",
      footer_one:
        "An fillteán ar an bhfreastalaí: {{location}}. Coinnítear an cúltaca is nuaí i ngach áit.",
      footer_two:
        "An fillteán ar an bhfreastalaí: {{location}}. Coinnítear an {{count}} chúltaca is nuaí i ngach áit.",
      footer_few:
        "An fillteán ar an bhfreastalaí: {{location}}. Coinnítear na {{count}} chúltaca is nuaí i ngach áit.",
      footer_many:
        "An fillteán ar an bhfreastalaí: {{location}}. Coinnítear na {{count}} gcúltaca is nuaí i ngach áit.",
      footer_other:
        "An fillteán ar an bhfreastalaí: {{location}}. Coinnítear na {{count}} cúltaca is nuaí i ngach áit.",
      incomplete: "Cúltaca neamhiomlán",
      memory: "cuimhne san áireamh",
      beforeRestore: "déanta roimh athchóiriú",
      download: "Íoslódáil an cúltaca: {{date}}",
      none: "Beidh an chéad chúltaca le feiceáil anseo nuair a bheidh sé déanta.",
    },
    schedule: {
      title: "Sceideal",
      shortcuts: "Roghanna gasta",
      nightly: "Gach oíche ag 04:00",
      sixHours: "Gach 6 huaire an chloig",
      hourly: "Gach uair an chloig",
      weekly: "Gach Domhnach ag 04:00",
      label: "Slonn cron",
      hint: "Nóiméad, uair, lá den mhí, mí agus lá den tseachtain, de réir chlog an fhreastalaí ({{zone}}).",
      next: "Le teacht: {{runs}}.",
      invalid:
        "Ní sceideal bailí é sin. Scríobh cúig réimse, mar shampla 0 4 * * * do gach oíche ag 04:00.",
      save: "Sábháil",
      footer:
        "Má chailltear cúltaca fad atá an freastalaí múchta, déantar é chomh luath agus a bhíonn sé ar ais. Le “Déan cúltaca anois”, is féidir ceann a dhéanamh am ar bith.",
    },
    keep: {
      title: "Coinnigh",
      label: "Líon na gcúltacaí i ngach áit",
      roomLabel: "Uasmhéid spáis i ngach áit, in GB",
      roomHint:
        "Fág folamh é mura bhfuil teorainn uait. Imíonn na cinn is sine ar dtús, agus fanann an ceann is nuaí fiú má tá sé níos mó ná an teorainn.",
      roomInvalid: "Scríobh slánuimhir GB, nó fág folamh é.",
      hint: "Imíonn an ceann is sine nuair a dhéantar ceann nua.",
      invalid: "Scríobh slánuimhir ó 1 go {{max}}.",
      save: "Sábháil",
    },
    folder: {
      title: "Cóipeáil go fillteán",
      footer:
        "Fillteán ar ríomhaire an fhreastalaí, mar shampla ar dhiosca eile, nó fillteán a uaslódálann aip sioncronaithe. Cóipeáiltear gach cúltaca ansin freisin.",
      label: "Fillteán",
      hint: "Cosán iomlán fillteáin atá ann cheana, mar shampla /mnt/backup/novogent",
      none: "Gan fillteán",
      save: "Sábháil",
      remove: "Stop an chóipeáil",
      unwritable:
        "Ní féidir le Novogent scríobh san fhillteán seo. Féach an bhfuil sé ann agus an bhfuil cead ag an bhfreastalaí scríobh ann.",
    },
    s3: {
      title: "Cóipeáil go stóras S3",
      footer:
        "Amazon S3, Cloudflare R2, Backblaze B2 nó stóras ar bith a bhfuil API S3 aige. Uaslódáiltear gach cúltaca ansin freisin, agus é criptithe.",
      endpoint: "Críochphointe",
      endpointHint:
        "Mar shampla https://<account>.r2.cloudflarestorage.com nó https://s3.eu-central-1.amazonaws.com",
      region: "Réigiún",
      regionHint: "auto do Cloudflare R2",
      bucket: "Bucket",
      prefix: "Fillteán sa bucket",
      prefixHint: "Roghnach. Críochnaíonn sé le /, mar shampla novogent/",
      accessKeyId: "ID na heochrach rochtana",
      secretAccessKey: "Eochair rochtana rúnda",
      secretKept: "Fág folamh é chun an ceann sábháilte a choinneáil",
      save: "Seiceáil agus sábháil",
      remove: "Stop an uaslódáil",
      refused:
        "Dhiúltaigh an stóras do na heochracha ({{code}}). Seiceáil an bucket agus ceadanna na heochrach.",
      unreachable: "Níl an stóras ag freagairt. Seiceáil an críochphointe.",
      needsSecret: "Scríobh an eochair rochtana rúnda.",
    },
    recovery: {
      title: "Eochair athshlánaithe",
      newKey: "Déan eochair athshlánaithe nua",
      newKeyHint: "Más féidir go bhfaca duine eile an ceann atá agat",
    },
    turnOff: "Múch cúltacaí",
    restore: {
      title: "Athchóiriú",
      footer:
        "Déanann Novogent cúltaca den fhreastalaí seo ar dtús ionas gur féidir an t-athchóiriú a chur ar ceal. Cuireann an t-athchóiriú sonraí an chúltaca in áit shonraí an spáis oibre agus logálann sé gach duine amach. Má baineadh Bot de dhuine tar éis an chúltaca, ní thabharfar ar ais é. Ar ríomhaire nua, is ag úinéirí amháin a bhíonn a gcuid Botanna ar dtús. Le “Cuir ar ceal” faoi “Athruithe le déanaí ar an gcairt” ar an leathanach Cairt na foirne, faigheann gach duine a gcuid féin ar ais in éineacht.",
      pairing:
        "Oscail aip deisce Novogent ar gach ríomhaire péireáilte. Úsáid cartlann an ríomhaire sin féin ón gcúltaca athchóirithe agus cód péireála nua ón spás oibre.",
      start: "Athchóirigh cúltaca",
      startHint: "Ón bhfreastalaí, ón bhfillteán, ón stóras nó ó chomhad ar an ngléas seo",
      noService: {
        title: "Ní féidir leis an bhfreastalaí seo é féin a atosú",
        body: "Stopann Novogent chun cúltaca a chur ina áit, agus níl aon seirbhís anseo a thosódh arís é. Rith novogent restore le comhad an chúltaca ar ríomhaire an fhreastalaí.",
      },
      last: "An t-athchóiriú deireanach",
      stages: {
        fetching: "An cúltaca á íoslódáil ón stóras",
        opening: "An cúltaca á oscailt",
        undoPoint:
          "Cúltaca á dhéanamh dá bhfuil anseo anois, ionas gur féidir an t-athchóiriú a chur ar ceal",
        stopping: "Novogent agus a chuid Botanna á stopadh",
        hermes: "Na Botanna á gcur ar ais",
        database: "Taifid Novogent á gcur ar ais",
        workspace: "An fillteán oibre á chur ar ais",
        memory: "An chuimhne á cur ar ais",
        starting: "Novogent á thosú arís",
      },
      restarting:
        "Tá Novogent stoptha fad atá an cúltaca á chur isteach. Leanfaidh an leathanach seo ar aghaidh uaidh féin nuair a bheidh sé ar ais.",
      done: "Athchóiríodh an freastalaí seo. Dáta an chúltaca: {{date}}.",
      undo: "Chun é a chur ar ceal, athchóirigh an cúltaca a rinneadh roimhe ({{backup}}) leis an eochair athshlánaithe chéanna.",
      changedUndo:
        "Tá cuid den chúltaca curtha isteach. Chun dul ar ais, athchóirigh an cúltaca a rinneadh roimhe ({{backup}}) leis an eochair athshlánaithe chéanna.",
      hermesNote: "D’fhág Hermes roinnt comhad ar lár.",
      hermesSays: "Teachtaireacht ó Hermes",
      workspaceAside:
        "Tá an fillteán oibre a bhí anseo le fáil ar an bhfreastalaí anois ag {{folder}}.",
      memoryFailed:
        "Níorbh fhéidir an chuimhne a chur ar ais. Tá a bhfuil ag teastáil uaithi le feiceáil in Socruithe > Cuimhne.",
      signIn:
        "Tá Novogent ar ais leis na cuntais a bhí sa chúltaca. Logáil isteach le ceann acu, mar a bhí sé an uair sin, chun toradh an athchóirithe a fheiceáil.",
      signInAction: "Logáil isteach",
      notBack:
        "Níl Novogent ar ais fós. Athlódáil an leathanach seo i gceann cúpla nóiméad. Mura bhfuil sé ar ais faoin am sin, tosaigh Novogent ar ríomhaire an fhreastalaí.",
      problems: {
        notInstalled: "Níl aon suiteáil le hathchóiriú ar an bhfreastalaí seo.",
        noService:
          "Níl aon seirbhís ann a thosódh an freastalaí seo arís tar éis athchóirithe. Rith novogent restore ar ríomhaire an fhreastalaí.",
        busy: "Tá cúltaca nó athchóiriú eile idir lámha. Bain triail eile as nuair a bheidh sé críochnaithe.",
        updating:
          "Tá Hermes á nuashonrú. Déan an t-athchóiriú nuair a bheidh an nuashonrú críochnaithe.",
        noFile: "Níl an cúltaca san áit a raibh sé. Roghnaigh arís é.",
        fetch:
          "Níorbh fhéidir an cúltaca a íoslódáil ón stóras. Seiceáil “Cóipeáil go stóras S3” agus bain triail eile as.",
        wrongKey: "Ní osclaíonn an eochair athshlánaithe seo an cúltaca.",
        notABackup:
          "Níorbh fhéidir le Novogent an cúltaca seo a fhíorú. Roghnaigh cúltaca iomlán eile.",
        undoPoint:
          "Níorbh fhéidir cúltaca a dhéanamh ar dtús dá bhfuil anseo anois, mar sin níor athchóiríodh aon rud.",
        hermesRefused:
          "Dhiúltaigh Hermes don chúltaca agus níor athchóirigh sé aon rud. Níor athraíodh an Novogent seo.",
        failed: "Stop an t-athchóiriú sular críochnaíodh é.",
        lost: "Tháinig deireadh leis an athchóiriú, ach ní fios conas a d’éirigh leis.",
      },
      sheet: {
        title: "Athchóirigh cúltaca",
        description:
          "Tiocfaidh an cúltaca a roghnaíonn tú in áit shonraí an spáis oibre ar an bhfreastalaí seo.",
        backup: "Cúltaca",
        choose: "Roghnaigh cúltaca",
        loadFailed: "Ní féidir liosta na gcúltacaí a lódáil faoi láthair.",
        none: "Níl aon chúltaca anseo fós. Uaslódáil ceann ón ngléas seo.",
        incomplete:
          "Teastaíonn cúltaca iomlán chun an spás oibre a athchóiriú. Roghnaigh cúltaca eile nó uaslódáil comhad.",
        unverified: "Gan fíorú",
        checkOnOpen:
          "Níor fíoraíodh an comhad seo. Seiceálfaidh Novogent é le d’eochair athshlánaithe sula n-athrófar sonraí ar bith.",
        places: {
          here: "Ar an bhfreastalaí",
          folder: "San fhillteán",
          s3: "Sa stóras",
        },
        unread: {
          folder:
            "Níorbh fhéidir fillteán na gcúltacaí a léamh, mar sin níl na cúltacaí atá ann ar an liosta.",
          s3: "Níl an stóras ag freagairt, mar sin níl na cúltacaí atá ann ar an liosta.",
        },
        upload: "Uaslódáil comhad cúltaca",
        uploading: "{{name}} á uaslódáil: {{percent}}",
        uploaded: "Ón ngléas seo: {{name}}",
        uploadFailed: "Stop an uaslódáil. Bain triail eile as.",
        uploadNoRoom:
          "Níl spás don chúltaca seo ar dhiosca an fhreastalaí. Saor roinnt spáis agus bain triail eile as.",
        cancelUpload: "Cealaigh an uaslódáil",
        key: "Eochair athshlánaithe",
        keyHint:
          "An eochair a shábháil tú nuair a cuireadh cúltacaí ar siúl. Tosaíonn sí le AGE-SECRET-KEY-PQ-1.",
        warning:
          "Déanann Novogent cúltaca de na sonraí reatha, cuireann sé sonraí an chúltaca ina n-áit agus logálann sé gach duine amach. Tar éis an atosaithe, logáil isteach le cuntas ón gcúltaca.",
        run: "Athchóirigh",
      },
    },
    moving: {
      title: "Bogadh go ríomhaire eile",
      steps:
        "Déan cúltaca iomlán agus múch an seanfhreastalaí, ionas nach mbeidh na Botanna ag rith ach in áit amháin. Suiteáil Novogent ar an ríomhaire nua. Oscail Socruithe > Cúltacaí agus uaslódáil an comhad, nó roghnaigh an fillteán nó an stóras ina bhfuil sé. Athchóirigh é le d’eochair athshlánaithe.",
    },
  },
  remoteAccess: {
    title: "Cianrochtain",
    intro:
      "An chaoi a gceanglaíonn gutháin agus ríomhairí eile leis an Novogent seo, sa bhaile, san oifig nó áit ar bith.",
    now: "Anois",
    alsoAt: "Freagraíonn sé anseo freisin: {{addresses}}.",
    choose: "Athraigh go",
    kinds: {
      local: "An ríomhaire seo amháin",
      lan: "Líonra áitiúil",
      cloudflare: "Cloudflare Tunnel",
      cloudflareToken: "Cloudflare Tunnel le token",
      tailscale: "Tailscale",
      proxy: "D’fhearann féin agus reverse proxy",
    },
    hints: {
      local: "Osclaíonn sé ar an ríomhaire seo amháin, ag {{address}}.",
      lan: "Osclaíonn gléasanna ar an líonra céanna {{address}}. Teastaíonn HTTPS ó phaseochracha agus ó fhógraí, mar sin logáil isteach le do phasfhocal ansin.",
      lanNone: "Níl aon seoladh líonra áitiúil ag an ríomhaire seo.",
      cloudflare:
        "An rogha is fearr le rochtain a fháil ó áit ar bith: seoladh https seasta ar d’fhearann féin, gan aon phort oscailte. Teastaíonn cuntas Cloudflare a bhfuil an fearann ann.",
      cloudflareToken: "Do thollán a chruthaíonn tú i ndeais Cloudflare: greamaigh a token anseo.",
      tailscaleReady:
        "Osclaíonn do ghléasanna ar an líonra Tailscale https://{{name}} fad atá Tailscale ar siúl.",
      tailscaleStopped: "Tá Tailscale suiteáilte ar an ríomhaire seo ach níl sé ceangailte.",
      tailscaleMissing: "Níl Tailscale suiteáilte ar an ríomhaire seo.",
      proxy: "Caddy, nginx nó reverse proxy eile a ritheann tú os comhair an ríomhaire seo.",
    },
    hostname: "Seoladh ar d’fhearann",
    hostnameHint:
      "Mar shampla novogent.example.com, gan https://. Caithfidh an fearann a bheith i do chuntas Cloudflare.",
    signedIn: "Tá an ríomhaire seo logáilte isteach ar Cloudflare.",
    signInFirst:
      "Iarrann Cloudflare ort logáil isteach ar dtús: feicfidh tú nasc anseo, roghnóidh tú an fearann agus faomhfaidh tú é.",
    tokenSteps:
      "I ndeais Cloudflare, oscail Zero Trust, Networks, Tunnels agus cruthaigh tollán (Cloudflared). Cuir public hostname leis agus http://127.0.0.1:{{port}} mar sheirbhís aige, ansin cóipeáil an token ón ordú suiteála a thaispeántar ann: an téacs fada i ndiaidh --token.",
    tokenStepsSocket:
      "I ndeais Cloudflare, oscail Zero Trust, Networks, Tunnels agus cruthaigh tollán (Cloudflared). Cuir public hostname leis agus unix:{{socket}} mar sheirbhís aige, ansin cóipeáil an token ón ordú suiteála a thaispeántar ann: an téacs fada i ndiaidh --token.",
    token: "Token an tolláin",
    tokenHint: "Fanann sé ar an ríomhaire seo, agus is é Novogent amháin atá in ann é a léamh.",
    proxyUrl: "An seoladh a osclaíonn daoine",
    proxyUrlHint: "Mar shampla https://novogent.example.com.",
    remoteProxy: "Tá an seachfhreastalaí ag rith ar ríomhaire eile",
    remoteProxyHint: "Sa chás sin éisteann Novogent ar an líonra, ní ar an ríomhaire seo amháin.",
    proxyAddress: "Seoladh IP ríomhaire an tseachfhreastalaí",
    proxyAddressHint:
      "Mar shampla 192.168.1.10. Cuireann Novogent teorainn le hiarrachtaí logála isteach gach cuairteora, agus is ón seoladh seo amháin a fhaigheann sé amach cé atá ar cuairt.",
    leaving:
      "Ní oibreoidh seoladh an leathanaigh seo, {{address}}, tar éis an athraithe. Oscail {{next}} ina dhiaidh sin. Osclaíonn an ríomhaire seo http://localhost:{{port}} i gcónaí.",
    passkeys:
      "Ní oibríonn paseochair ach ag an seoladh ar cruthaíodh ann í. Ag an seoladh nua, logáil isteach le do phasfhocal uair amháin agus cuir paseochair leis ansin.",
    apply: "Cuir i bhfeidhm",
    applying: "Á chur i bhfeidhm…",
    stop: "Stop",
    stopped: "Stoptha. Níor athraíodh aon rud.",
    steps: {
      download: "cloudflared á íoslódáil",
      signIn: "Ag fanacht leis an logáil isteach ar Cloudflare",
      tunnel: "An tollán á shocrú",
      route: "An seoladh á dhíriú ar an tollán",
      serve: "An seoladh Tailscale á chur ar siúl",
    },
    starting: "Á thosú",
    signInTitle: "Logáil isteach ar Cloudflare",
    signInBody:
      "Oscail an logáil isteach, roghnaigh an fearann agus faomh é. Leanfaidh an leathanach seo ar aghaidh uaidh féin ansin. Oibríonn an nasc ar ghléas ar bith.",
    signInOpen: "Oscail logáil isteach Cloudflare",
    restarting: "Sábháilte. Tá Novogent ag atosú leis an seoladh nua…",
    back: "Athraíodh an chianrochtain. Freagraíonn Novogent ag {{address}}.",
    elsewhere:
      "Sábháilte. Ní oibreoidh an seoladh seo as seo amach: oscail Novogent ag a sheoladh nua.",
    openNew: "Oscail {{address}}",
    later: "Sábháilte. Beidh feidhm leis an chéad uair eile a thosóidh Novogent.",
    timeout: "Níl Novogent ar ais fós. Fan nóiméad agus athlódáil an leathanach seo.",
    proxySettings:
      "Cuir na socruithe seo i do sheachfhreastalaí. Tá siad sábháilte anseo freisin: {{folder}}.",
    done: "Déanta",
    tryAgain: "Bain triail eile as",
    replaceRecord: "Dírigh anseo é",
    notInstalled:
      "Tá an Novogent seo ag rith gan an suiteálaí, i gcoimeádán mar shampla, mar sin socraítear a sheoladh san áit a bhfuil sé ag rith.",
    answersAt: "Freagraíonn sé anseo: {{addresses}}.",
    problems: {
      busy: "Tá athrú eile idir lámha. Bain triail eile as nuair a bheidh sé críochnaithe.",
      notInstalled:
        "Tá an Novogent seo ag rith gan an suiteálaí, mar sin socraítear a sheoladh san áit a bhfuil sé ag rith.",
      hostname: "Scríobh seoladh, mar shampla novogent.example.com, gan https://.",
      token: "Níl cuma token tolláin air sin.",
      proxyUrl: "Scríobh seoladh iomlán, mar shampla https://novogent.example.com.",
      proxyAddress: "Scríobh seoladh IP, mar shampla 192.168.1.10.",
      noLanAddress: "Níl aon seoladh líonra áitiúil ag an ríomhaire seo.",
      download:
        "Níorbh fhéidir cloudflared a íoslódáil. Féach an bhfuil ceangal idirlín ag an ríomhaire seo agus bain triail eile as.",
      signIn:
        "Níor críochnaíodh an logáil isteach ar Cloudflare. Bain triail eile as agus faomh é ar an leathanach a osclóidh.",
      tunnel: "Níor shocraigh Cloudflare an tollán. Bain triail eile as i gceann nóiméid.",
      recordExists:
        "Tá {{host}} dírithe ar áit eile cheana. Ar mhaith leat é a dhíriú ar an tollán seo ina áit sin?",
      route:
        "Níor chruthaigh Cloudflare an seoladh. Féach an bhfuil an fearann sa chuntas Cloudflare ar logáil tú isteach air.",
      tailscaleMissing:
        "Níl Tailscale suiteáilte ar an ríomhaire seo. Suiteáil ó tailscale.com é, ceangail é agus bain triail eile as.",
      tailscaleStopped:
        "Tá Tailscale suiteáilte ach níl sé ceangailte. Ceangail é agus bain triail eile as.",
      addressUsed: "Tá an seoladh seo in úsáid ag spás oibre eile. Roghnaigh óstainm eile.",
      tailscaleServe:
        "Níor oscail Tailscale an seoladh. B’fhéidir go gcaithfear HTTPS a chur ar siúl don líonra i gconsól riaracháin Tailscale.",
      failed: "Níorbh fhéidir an chianrochtain a athrú. Bain triail eile as.",
    },
  },
  keepAwake: {
    title: "Coinnigh an ríomhaire seo ina dhúiseacht",
    off: "Múchta",
    offHint: "Téann an ríomhaire a chodladh mar is gnách, fiú agus Botanna ag obair.",
    working: "Fad atá Botanna ag obair",
    workingHint: "Fanann an ríomhaire ina dhúiseacht fad atá Bot ar bith air ag obair.",
    always: "I gcónaí",
    alwaysHint: "Fanann an ríomhaire ina dhúiseacht fad atá Novogent ag rith.",
    holding: "Á choinneáil ina dhúiseacht anois.",
    resting: "Níl sé á choinneáil ina dhúiseacht anois.",
    lid: "Téann ríomhaire glúine a chodladh fós nuair a dhúntar an clúdach.",
    notHere:
      "Tá Novogent ag rith i gcoimeádán anseo, mar sin níl sé in ann an ríomhaire a choinneáil ina dhúiseacht. Socraigh an codladh ar an ríomhaire a ritheann an coimeádán.",
    failed: "Níorbh fhéidir é a athrú. Bain triail eile as.",
  },
  health: {
    title: "Sláinte an chórais",
    logs: "Logaí",
    logsLine: "An méid a scríobh Hermes agus an freastalaí seo síos agus iad ag obair",
    hermesLogs: "An méid a thaifead Hermes ar an ríomhaire seo",
    issues: "Fadhbanna sna socruithe",
    issuesNone: "Níl aon rud cearr i socruithe aon Bhot ar an ríomhaire seo, dar le Hermes.",
    issuesCount_one: "Fadhb amháin",
    issuesCount_two: "{{count}} fhadhb",
    issuesCount_few: "{{count}} fhadhb",
    issuesCount_many: "{{count}} bhfadhb",
    issuesCount_other: "{{count}} fadhb",
    issuesFailed: "Níorbh fhéidir na fadhbanna sna socruithe a léamh.",
    codex:
      "Ar shamhlacha OpenAI, freagraíonn Codex don Bhot seo in áit Hermes. Ní thacaíonn Novogent leis sin: ní féidir leis an mBot a chuimhne ná uirlisí Novogent a úsáid ansin.",
    codexLeave: "Úsáid Hermes",
    codexLeaveFor: "Úsáid Hermes don Bhot {{name}}",
    codexLeft: "Is é Hermes a fhreagróidh don Bhot {{name}} ón gcéad fhreagra eile",
    codexFailed: "Níorbh fhéidir é a athrú. Bain triail eile as.",
    error: "Earráid",
    warning: "Rabhadh",
    audit: "Seiceáil slándála",
    auditRun: "Seiceáil anois",
    auditRunning: "Pacáistí a úsáideann Hermes á seiceáil…",
    auditNever: "Níor seiceáladh fós",
    auditClean_one: "Pacáiste amháin seiceáilte, gan aon leochaileacht aitheanta",
    auditClean_two: "{{count}} phacáiste seiceáilte, gan aon leochaileacht aitheanta",
    auditClean_few: "{{count}} phacáiste seiceáilte, gan aon leochaileacht aitheanta",
    auditClean_many: "{{count}} bpacáiste seiceáilte, gan aon leochaileacht aitheanta",
    auditClean_other: "{{count}} pacáiste seiceáilte, gan aon leochaileacht aitheanta",
    auditFound_one: "Leochaileacht amháin aimsithe. Pacáistí seiceáilte: {{components}}",
    auditFound_two: "{{count}} leochaileacht aimsithe. Pacáistí seiceáilte: {{components}}",
    auditFound_few: "{{count}} leochaileacht aimsithe. Pacáistí seiceáilte: {{components}}",
    auditFound_many: "{{count}} leochaileacht aimsithe. Pacáistí seiceáilte: {{components}}",
    auditFound_other: "{{count}} leochaileacht aimsithe. Pacáistí seiceáilte: {{components}}",
    auditAt: "Seiceáilte: {{day}}, {{time}}",
    auditFailed: "Níor críochnaíodh an tseiceáil. Teachtaireacht ó Hermes:",
    auditStartFailed: "Níorbh fhéidir an tseiceáil a thosú. Bain triail eile as.",
    auditPrivacy:
      "Seiceálann Hermes na pacáistí a úsáideann sé féin, a chuid breiseán agus ceangail an Bhot réamhshocraithe ar an ríomhaire seo. Ní sheolann sé ach ainmneacha agus leaganacha na bpacáistí chuig OSV.dev, bunachar sonraí poiblí leochaileachtaí.",
    fixedIn: "Deisithe i leagan {{versions}}",
    noFix: "Níl aon leagan deisithe ann fós",
    severity: {
      critical: "Criticiúil",
      high: "Ard",
      moderate: "Measartha",
      low: "Íseal",
      unknown: "Gan rátáil",
    },
  },
  logs: {
    title: "Logaí",
    intro:
      "Na línte is nuaí, agus an ceann is nuaí ag an deireadh. D’fhéadfadh rudaí a léigh nó a scríobh Bot a bheith iontu, mar sin ní fheiceann aon duine iad ach tusa.",
    source: "Loga",
    bot: "Bot",
    level: "Leibhéal",
    search: "Cuardaigh",
    searchHint: "Ní thaispeántar ach na línte a bhfuil na focail seo iontu.",
    refresh: "Athnuaigh",
    sources: {
      errors: "Earráidí",
      agent: "Obair na mBotanna",
      gateway: "Geata",
      mcp: "Ceangail",
      update: "Nuashonruithe Hermes",
      server: "Freastalaí Novogent",
    },
    levels: {
      all: "Gach leibhéal",
      info: "Eolas",
      warning: "Rabhaidh",
      error: "Earráidí",
    },
    lines: "Línte an loga",
    empty: "Níl aon líne mar sin ann.",
    noServerLog:
      "Níl an freastalaí seo suiteáilte mar sheirbhís anseo, mar sin tá a loga san áit ar tosaíodh Novogent.",
    failed: "Níorbh fhéidir an loga a léamh.",
  },
  server: {
    title: "Freastalaí",
    intro: "An bhail atá ar Hermes ar an ríomhaire seo.",
    status: "Stádas",
    healthy: "Ag obair mar is ceart",
    degraded: "Is fiú féachaint air",
    hermes: "Hermes",
    plugin: "Breiseán Novogent",
    pluginOff: "Níl sé ar siúl",
    pluginStopped:
      "Fanann gnéithe an spáis oibre i bhfolach go dtí go gcuirtear an breiseán ar siúl. Scríobh chuig {{name}} sa chomhrá agus iarr go gcuirfí an breiseán novogent ar siúl in Hermes.",
    background: "Aipeanna teachtaireachtaí agus gnáthaimh",
    running: "Ag rith",
    stopped: "Stoptha",
    backgroundStopped:
      "Fanann gnáthaimh agus aipeanna teachtaireachtaí go dtí go mbeidh sé ag rith arís. Scríobh chuig {{name}} sa chomhrá agus iarr go dtosófaí é.",
    storage: "Stóráil",
    storageOk: "Ag obair mar is ceart",
    storageDegraded: "Is fiú féachaint air",
    unknown: "Anaithnid",
    apps: "Aipeanna teachtaireachtaí",
    appsCount: "{{connected}} as {{configured}} ceangailte",
    memory: "Cuimhne RAM",
    disk: "Diosca",
    free: "{{free}} saor as {{total}}",
    memoryElevated: "Níl mórán cuimhne RAM fágtha. D’fhéadfadh na Botanna a bheith níos moille.",
    memoryCritical:
      "Tá an chuimhne RAM beagnach lán. D’fhéadfadh Hermes stopadh go dtí go saorfar cuid di.",
    diskElevated: "Níl mórán spáis fágtha ar an diosca.",
    diskCritical:
      "Tá an diosca beagnach lán. B’fhéidir nach sábhálfar obair nua go dtí go saorfar spás.",
    data: "An áit a gcoinníonn Hermes sonraí",
    dataLine:
      "Is anseo a choinníonn Hermes comhráite, cuimhne, gnáthaimh agus clár tascanna an ríomhaire seo.",
    update: "Nuashonruithe Hermes",
    checking: "Á sheiceáil…",
    upToDate: "Cothrom le dáta",
    updateAvailable: "Tá leagan níos nuaí de Hermes ar fáil",
    behind_one: "Athrú amháin ar gcúl",
    behind_two: "{{count}} athrú ar gcúl",
    behind_few: "{{count}} athrú ar gcúl",
    behind_many: "{{count}} n-athrú ar gcúl",
    behind_other: "{{count}} athrú ar gcúl",
    updateUnknown: "Níorbh fhéidir nuashonruithe a lorg faoi láthair.",
  },
  workspaces: {
    title: "Spásanna oibre eile ar an bhfreastalaí seo",
    refresh: "Athnuaigh na spásanna oibre",
    loadFailed: "Níorbh fhéidir liosta na spásanna oibre a lódáil. Triail é a athnuachan.",
    empty: "Is é seo an t-aon spás oibre ar an bhfreastalaí seo.",
    name: "Ainm an spáis oibre nua",
    hint: "Tá a chuntais, a Bhotanna agus a chomhaid féin ag gach spás oibre.",
    invalid: "Scríobh ainm nach bhfuil níos faide ná 80 carachtar.",
    create: "Cruthaigh spás oibre",
    making:
      "D’fhéadfadh sé seo thart ar nóiméad a thógáil, agus ansin osclaíonn sé uaidh féin. Má fhágann tú an leathanach seo, leanann an socrú ar aghaidh agus is féidir leat an spás oibre a oscailt ó na Socruithe.",
    steps: {
      hermes: "A áit féin in Hermes",
      plugin: "An nasc idir Hermes agus Novogent",
      start: "A bhunachar sonraí agus an chéad tosú",
    },
    createFailed:
      "Ní fios ar cruthaíodh an spás oibre nua. Féach ar an liosta sula mbaineann tú triail eile as.",
    open: "Oscail",
    openNamed: "Oscail {{name}}",
    openFailed: "Níorbh fhéidir an spás oibre seo a oscailt. Bain triail eile as.",
    unavailable: "Níl sé ar fáil. Athnuaigh an liosta chun féachaint arís.",
  },
  machines: {
    title: "Ríomhairí Hermes",
    primary: "An freastalaí seo",
    unnamed: "Ríomhaire {{id}}",
    add: "Péireáil ríomhaire eile",
    empty: "Níl aon ríomhaire péireáilte fós.",
    refresh: "Athnuaigh na ríomhairí",
    loadFailed: "Níorbh fhéidir na ríomhairí atá ceangailte leis an spás oibre seo a lódáil.",
    state: {
      online: "Ar líne",
      pending: "Le seiceáil",
      offline: "As líne",
      paused: "Ar sos",
      unpaired: "Le péireáil",
    },
    pending:
      "Tá an obair ar feitheamh go dtí go seiceálfaidh Novogent rialacha, buiséid, breiseáin agus rochtain ar chomhaid an spáis oibre.",
    paused: "Ceangail arís é chun rochtain ar an spás oibre a thabhairt don ríomhaire seo.",
    unpaired: "Cruthaigh cód péireála nua chun an ríomhaire seo a cheangal arís.",
    address: "Seoladh an ríomhaire",
    version: "Leagan Hermes",
    identity: "ID na suiteála Hermes",
    seen: "An ceangal deireanach",
    never: "Níor ceanglaíodh riamh é",
    capabilities: "Gnéithe tuairiscithe",
    pluginFailed: "Níorbh fhéidir breiseán Novogent a sheiceáil.",
    noModules: "Gan mhodúil",
    roster: "Liosta na mBotanna",
    busyInput: "Teachtaireachtaí fad atá Bot ag obair",
    none: "Níor tuairiscíodh aon cheann",
    name: "Ainm an ríomhaire",
    invalid:
      "Úsáid ó 1 go 64 carachtar. Ceadaítear litreacha, uimhreacha, spásanna, poncanna, fostríoca, fleiscíní agus lúibíní.",
    create: "Faigh cód péireála",
    pairHelp:
      "Oscail suiteálaí na haipe tacaíochta ar an ríomhaire eile. Scríobh isteach seoladh HTTPS an spáis oibre agus an cód aonuaire seo.",
    expires:
      "Rachaidh an cód seo as feidhm ag {{time}}, agus imeoidh sé nuair a dhúnfaidh tú an fhuinneog seo.",
    expired: "Chuaigh an cód as feidhm. Dún an fhuinneog seo agus iarr cód nua.",
    pairFailed:
      "Níorbh fhéidir cód a fháil. Féach ar liosta na ríomhairí sula mbaineann tú triail eile as.",
    rename: "Athainmnigh",
    save: "Sábháil an t-ainm",
    test: "Tástáil an ceangal",
    testing: "Ceangal á thástáil…",
    testOk: "D’fhreagair an ríomhaire.",
    testFailed:
      "Níor tháinig aon fhreagra. Féach an bhfuil an aip thacaíochta ag rith agus bain triail eile as.",
    disconnect: "Cuir an ceangal ar sos",
    reconnect: "Ceangail arís",
    rotate: "Athraigh an eochair phéireála",
    recoveryId: "ID an ríomhaire le hathchóiriú ó chúltaca",
    rotateWarning:
      "Chomh luath agus a chruthaítear cód, ní oibreoidh an eochair reatha a thuilleadh. Caithfear an ríomhaire seo a phéireáil arís sular féidir é a cheangal.",
    revoke: "Bain an rochtain",
    revokeWarning:
      "Bainfear rochtain an ríomhaire ar an spás oibre seo go buan. Ní féidir é seo a chur ar ceal. Fanann na sonraí atá ar an ríomhaire eile san áit a bhfuil siad.",
    saving: "Athruithe á sábháil…",
    failed:
      "Ní fios ar cuireadh an t-athrú i bhfeidhm. Athnuaigh liosta na ríomhairí sula mbaineann tú triail eile as.",
  },
  maintenanceRisk:
    "D’fhéadfadh an obair chothabhála cur isteach orthu seo freisin: {{names}}. Ceangail arís aon ríomhaire atá as líne, agus déan an nuashonrú nó an deisiú in éineacht ar na ríomhairí a bhfuil Hermes i bpáirt acu.",
  unknownMachine: "ríomhaire anaithnid",
  updates: {
    title: "Nuashonruithe Novogent",
    notSetUp:
      "Níl nuashonruithe uathoibríocha socraithe sa leagan seo. Ní lorgaíonn sé leaganacha nua uaidh féin.",
    neverChecked: "Níor seiceáladh fós",
    checked: "Cothrom le dáta. An tseiceáil dheireanach: {{time}}.",
    checkedWaiting: "An tseiceáil dheireanach: {{time}}",
    check: "Seiceáil anois",
    checking: "Á sheiceáil…",
    checkFailed: "Níorbh fhéidir nuashonruithe a lorg. Bain triail eile as.",
    loadFailed: "Níorbh fhéidir nuashonruithe Novogent a lódáil.",
    problem: {
      unreachable:
        "Ní bhfuarthas freagra ar an tseiceáil dheireanach. Bainfidh Novogent triail eile as laistigh d’uair an chloig nó mar sin.",
      refused:
        "Sa tseiceáil dheireanach fuarthas rud nár shínigh lucht déanta Novogent. Níor úsáideadh é, agus tá an leagan seo fós ag rith.",
      tooNew:
        "Tá leagan nua ann nach féidir leis an gceann seo a léamh. Rith novogent update ar an bhfreastalaí, nó suiteáil an aip deisce is nuaí.",
      older:
        "Sa tseiceáil dheireanach fuarthas leagan níos sine ná ceann a chonacthas cheana. Níor úsáideadh é.",
    },
    quiet: {
      unreached:
        "Níor éirigh le Novogent a sheoladh nuashonruithe a shroicheadh le coicís anuas, agus mar sin seans go bhfuil nuashonruithe slándála in easnamh air. Seiceáil ceangal idirlín an fhreastalaí.",
      old: "Ní fhaca Novogent aon rud nua le míonna. Má tá a fhios agat go bhfuil leagan níos nuaí ann, seans nach bhfuil an freastalaí seo in ann teacht air.",
    },
    waitingTitle: "Novogent {{version}}",
    urgency: {
      urgent: "Nuashonrú slándála práinneach",
      security: "Nuashonrú slándála",
      ordinary: "Leagan nua",
    },
    when: "Suiteálfar go huathoibríoch é nuair a bheidh do chuid Botanna críochnaithe lena bhfuil idir lámha acu. Ní roimh: {{from}}. Ar a dhéanaí: {{latest}}.",
    postponed:
      "Curtha siar go dtí: {{from}}. Suiteálfar go huathoibríoch é ina dhiaidh sin. Ar a dhéanaí: {{latest}}.",
    hold: {
      ordinary: "Suiteálfar é nuair a iarrfaidh tú é.",
      hermes:
        "Teastaíonn Hermes {{hermes}} nó leagan níos nuaí uaidh. Nuashonraigh Hermes thíos ar dtús. Ní féidir nuashonrú Hermes a chur ar ceal, agus mar sin ní dhéanann Novogent uaidh féin é.",
      shared:
        "Tá Novogent eile ar an ríomhaire seo ag úsáid an Hermes chéanna, agus mar sin ní shuiteálfar é seo go huathoibríoch. Roghnaigh am a oireann duit agus suiteáil anseo é.",
      off: "Tá an tsuiteáil uathoibríoch múchta, agus mar sin tá sé ag fanacht leat.",
      takenBack:
        "D’fhill duine éigin ar an leagan roimhe, agus mar sin ní shuiteálfar é seo go huathoibríoch.",
      failed:
        "Theip ar an tsuiteáil roinnt uaireanta, agus mar sin ní bhainfear triail eile aisti go huathoibríoch.",
    },
    way: {
      container:
        "Tá an Novogent seo ag rith ó íomhá Docker. Chun leaganacha nua a fháil, nuashonraigh an íomhá san áit a bhfuil sí á hóstáil agat.",
      noService:
        "Níl seirbhís chúlra ag an bhfreastalaí seo, agus mar sin ní féidir leis atosú uaidh féin. Rith novogent update ar an bhfreastalaí chun leaganacha nua a fháil.",
      development: "Cóip forbartha í seo. Tagann leaganacha nua in éineacht lena cód.",
      workspace:
        "Is sa chéad spás oibre ar an bhfreastalaí seo a dhéantar na nuashonruithe do na spásanna oibre ar fad. Oscail na socruithe ansin chun iad a fheiceáil.",
    },
    notes: "Cad a athróidh",
    install: "Suiteáil anois",
    postpone: "Cuir siar lá amháin",
    installHint:
      "Beidh Novogent as líne ar feadh nóiméid nó dhó le linn na suiteála. Leanfaidh do chuid Botanna lena gcuid oibre.",
    failedAction: "Níor oibrigh sé sin. Taispeánann an leathanach anois mar atá an scéal.",
    running: {
      starting: "Novogent {{version}} á shuiteáil. Á ullmhú…",
      downloading: "Novogent {{version}} á shuiteáil. Á íoslódáil…",
      checking: "Novogent {{version}} á shuiteáil. An íoslódáil á seiceáil…",
      installing:
        "Novogent {{version}} á shuiteáil. Beidh Novogent as líne ar feadh nóiméid nó dhó…",
    },
    lastDone: "Suiteáladh Novogent {{version}} ({{time}}).",
    lastFailed: "Níorbh fhéidir Novogent {{version}} a shuiteáil ({{time}}). {{why}}",
    why: {
      busy: "Bhí cúltaca nó athrú eile idir lámha. Bainfidh Novogent triail eile as.",
      download: "Níor críochnaíodh an íoslódáil.",
      refused: "Níorbh é an leagan sínithe a íoslódáladh, agus mar sin níor úsáideadh é.",
      hermes: "Tá Hermes róshean don leagan nua.",
      update: "Tá an leagan roimhe fós ag rith.",
      interrupted:
        "Stopadh an tsuiteáil sular críochnaíodh í, agus tá an leagan roimhe fós ag rith.",
    },
    automatic: "Suiteáil nuashonruithe slándála go huathoibríoch",
    automaticHint:
      "Gheobhaidh tú teachtaireacht roimh gach ceann agus ina dhiaidh. Fanfaidh nuashonruithe eile go dtí go suiteálfaidh tú iad.",
    automaticFailed: "Níorbh fhéidir é seo a athrú. Bain triail eile as.",
    tell: {
      willTitle: "Réitíonn Novogent {{version}} fadhb shlándála",
      willBody:
        "Suiteálfar go huathoibríoch é nuair a bheidh do chuid Botanna críochnaithe lena bhfuil idir lámha acu. Ní roimh: {{from}}. Ar a dhéanaí: {{latest}}. Is féidir leat é a chur siar in Socruithe > Freastalaí.\n\n{{notes}}",
      newTitle: "Tá Novogent {{version}} amuigh",
      newBody: "Suiteáil é in Socruithe > Freastalaí nuair a oireann sé duit.\n\n{{notes}}",
      needsTitle: "Réitíonn Novogent {{version}} fadhb shlándála agus tá sé ag fanacht leat",
      needs: {
        hermes:
          "Teastaíonn Hermes {{hermes}} nó leagan níos nuaí uaidh. Ní féidir nuashonrú Hermes a chur ar ceal, agus mar sin is fútsa atá sé: nuashonraigh Hermes in Socruithe > Freastalaí ar dtús, agus suiteáil Novogent ansin.",
        shared:
          "Tá Novogent eile ar an ríomhaire seo ag úsáid an Hermes chéanna, agus mar sin ní shuiteálfar é seo go huathoibríoch. Roghnaigh am a oireann duit agus suiteáil é in Socruithe > Freastalaí.",
        off: "Tá an tsuiteáil uathoibríoch múchta. Suiteáil é in Socruithe > Freastalaí.",
        container:
          "Tá an Novogent seo ag rith ó íomhá Docker. Nuashonraigh an íomhá san áit a bhfuil sí á hóstáil agat.",
        noService: "Rith novogent update ar an bhfreastalaí chun é a shuiteáil.",
      },
      doneTitle: "Tá Novogent {{version}} suiteáilte",
      doneBody: "Tháinig sé in áit {{from}}. Tá gach rud ag rith arís.",
      failedTitle: "Níorbh fhéidir Novogent {{version}} a shuiteáil",
      failedBody:
        "Tá leagan {{from}} fós ag rith, agus ní bhainfidh Novogent triail eile as uaidh féin. Féach cad a tharla in Socruithe > Freastalaí.",
      failedAgain:
        "Tá leagan {{from}} fós ag rith. Bainfidh Novogent triail eile as uaidh féin. Féach cad a tharla in Socruithe > Freastalaí.",
      quietTitle: "Seans go bhfuil nuashonruithe in easnamh ar Novogent",
      quietBody:
        "Ní bhfuair an freastalaí seo fógra nua faoi nuashonruithe le fada. Tá an chúis le feiceáil in Socruithe > Freastalaí.",
    },
  },
  hermesUpdate: {
    start: "Nuashonraigh",
    startUntested: "Nuashonraigh mar sin féin",
    untested: "Tá Hermes {{version}} amuigh, ach níor tástáladh leis an Novogent seo fós é",
    untestedAny:
      "Tá leagan níos nuaí de Hermes amuigh, ach níor tástáladh leis an Novogent seo fós é",
    untestedHint:
      "Tiocfaidh an leagan tástáilte le nuashonrú ar Novogent. Má nuashonraíonn tú Hermes anois, d’fhéadfadh codanna de Novogent stopadh ag obair, agus ní féidir le Novogent dul ar ais go dtí an sean-Hermes.",
    ahead: "Tá Hermes {{version}} níos nuaí ná an leagan ar tástáladh an Novogent seo leis",
    aheadFine:
      "Tá gach rud a úsáideann Novogent ann fós. Ní fheicfí anseo athrú ar an gcaoi a n-oibríonn Hermes.",
    aheadUnknown:
      "Níorbh fhéidir le Novogent a sheiceáil an bhfuil gach rud a úsáideann sé ann fós.",
    aheadAffected:
      "B’fhéidir nach n-oibreoidh na codanna seo go dtí go nuashonrófar Novogent: {{parts}}. Níl rud éigin a úsáideann siad ar fáil ó Hermes a thuilleadh.",
    part: {
      connection: "an ceangal le Hermes",
      plugin: "breiseán Novogent in Hermes",
      chat: "comhrá",
      bots: "Botanna",
      groups: "grúpaí",
      models: "samhlacha agus cuntais",
      connections: "ceangail",
      passwords: "pasfhocail agus eochracha",
      abilities: "cumais",
      tasks: "tascanna",
      routines: "gnáthaimh",
      memory: "cuimhne",
      files: "comhaid",
      messaging: "aipeanna teachtaireachtaí",
      computer: "ríomhaire na mBotanna",
      voice: "guth",
      apps: "aipeanna",
      settings: "socruithe an fhreastalaí",
    },
    starting: "Nuashonrú á thosú…",
    waiting:
      "Ag fanacht go mbeidh {{names}} críochnaithe leis an obair. Ní athróidh Hermes aon rud go dtí sin.",
    waitingAnyone:
      "Ag fanacht go mbeidh an obair reatha críochnaithe. Ní athróidh Hermes aon rud go dtí sin.",
    waitLeft_one:
      "Má leanann an obair níos faide ná nóiméad amháin, stopfaidh an nuashonrú gan aon rud a athrú.",
    waitLeft_two:
      "Má leanann an obair níos faide ná {{count}} nóiméad, stopfaidh an nuashonrú gan aon rud a athrú.",
    waitLeft_few:
      "Má leanann an obair níos faide ná {{count}} nóiméad, stopfaidh an nuashonrú gan aon rud a athrú.",
    waitLeft_many:
      "Má leanann an obair níos faide ná {{count}} nóiméad, stopfaidh an nuashonrú gan aon rud a athrú.",
    waitLeft_other:
      "Má leanann an obair níos faide ná {{count}} nóiméad, stopfaidh an nuashonrú gan aon rud a athrú.",
    stopWork: "Stop an obair agus nuashonraigh anois",
    cancel: "Cealaigh an nuashonrú",
    cancelling: "Nuashonrú á chealú…",
    updating: "Hermes á nuashonrú…",
    fitting: "Tá Hermes nuashonraithe. Tá Novogent á ullmhú féin chun é a úsáid…",
    steps: "Céimeanna Hermes",
    passed: "Níl an rogha sin ar fáil a thuilleadh.",
    restarting: "Tá an Hermes nua suiteáilte. Tá Novogent ag atosú chun é a úsáid…",
    restartingVersion: "Tá Hermes {{version}} suiteáilte. Tá Novogent ag atosú chun é a úsáid…",
    done: "Tá an Hermes nua réidh, agus tá do chuid Botanna ar fáil arís.",
    doneVersion: "Tá Hermes {{version}} réidh, agus tá do chuid Botanna ar fáil arís.",
    note: "D’fhág Hermes rud amháin le déanamh agat:",
    notReached:
      "Nuashonraíodh Hermes, ach níl sé ag freagairt Novogent fós. Deisigh an ceangal chun é a thabhairt ar ais.",
    failed: "Níor críochnaíodh an nuashonrú. Mura bhfreagraíonn Bot, deisigh an ceangal.",
    refused: "Níor thosaigh Hermes an nuashonrú.",
    lost: "Níl a fhios ag Novogent cá bhfuil an nuashonrú anois. Seiceáil arís i gceann nóiméid, agus deisigh an ceangal mura bhfreagraíonn Bot.",
    cancelled: "Cealaíodh an nuashonrú. Níor athraíodh aon rud.",
    notInstalled:
      "Níl an freastalaí seo ag rith ó shuiteáil ar féidir le Novogent í a nuashonrú, mar sin nuashonraítear Hermes san áit ar suiteáladh é.",
    elsewhere:
      "Ní anseo a nuashonraítear an Hermes seo, ach leis an rud a ritheann é, mar shampla íomhá an choimeádáin.",
    hermesSays: "Teachtaireacht ó Hermes",
  },
  whatsNew: {
    title: "Cad atá nua",
    heading: "Nua in Novogent {{version}}",
    intro: "Nuashonraíodh Novogent. Seo a bhfuil nua ann.",
    row: "Cad atá nua",
    rowHint: "A bhfuil nua sa leagan seo de Novogent",
    done: "Tuigim",
    open: "Oscail",
    notes: {
      makingBot: {
        title: "Féach ar Bhot nua á ullmhú",
        body: "Fad atá Hermes ag socrú Bot nua, taispeánann a leathanach gach céim de réir mar a chríochnaítear í. Is féidir leat imeacht, agus cruthófar an Bot mar sin féin.",
      },
      languageLook: {
        title: "Do theanga agus do chuma ón tús",
        body: "Roghnaíonn duine nua teanga agus cuma don ghléas sula ndéantar aon rud eile. Is í teanga an ghléis a bhíonn roghnaithe ó thús, nó Béarla mura bhfuil sí ar fáil.",
      },
      securityUpdates: {
        title: "Suiteáiltear nuashonruithe slándála go huathoibríoch",
        body: "Suiteálann Novogent a chuid nuashonruithe slándála féin anois agus cuireann sé an t-úinéir ar an eolas. Nuair nach féidir leis é sin a dhéanamh, in Docker mar shampla, feiceann an t-úinéir fógra a deir cad atá le déanamh. Is féidir leis an úinéir é seo a mhúchadh in Socruithe > Freastalaí.",
      },
      botsCall: {
        title: "Is féidir le Botanna glaoch ort",
        body: "Is féidir le Bot glaoch ort in Novogent nuair a iarrann tú air é nó nuair a bhíonn rud éigin tábhachtach ann. Is tusa a roghnaíonn cé na Botanna a bhfuil cead glaoch acu, agus cathain.",
      },
      setupInChat: {
        title: "Socraigh Novogent trí chomhrá le Bot",
        body: "Treoraíonn an príomh-Bhot an t-úinéir tríd an socrú sa chomhrá, agus déanann sé féin an chuid is mó de nuair a thugann an t-úinéir cead dó.",
      },
      designedCards: {
        title: "Cártaí níos deise ó do chuid Botanna",
        body: "Bíonn an méid a tharraingíonn Bot i bhfreagra ar chárta anois, le spás timpeall air agus a chlónna agus a dheilbhíní féin aige. Tosaíonn Botanna le cúig dhearadh déag réamhdhéanta, agus cuirtear in iúl dóibh é má bhí téacs deacair a léamh nó má chuaigh sé thar imeall an chárta.",
      },
      cardsEverywhere: {
        title: "Ní fhanann cártaí le haon rud ón taobh amuigh",
        body: "Ní fhanann cárta a tharraingíonn Bot le clónna ná stíleanna ó shuíomh eile a thuilleadh, agus feictear é freisin nuair a osclaíonn tú Novogent ag seoladh gan https.",
      },
      repliesStay: {
        title: "Fanann freagraí san áit a bhfuil siad",
        body: "Má thosaíonn an Bot ar fhreagra eile láithreach, ní dhúnann an freagra a bhí á léamh agat a thuilleadh, ná an leathanach a d’oscail tú uaidh ar an scáileán iomlán, agus ní imíonn siad as radharc ar feadh soicind.",
      },
      onAMac: {
        title: "Tástáilte ar Mac",
        body: "Tá Novogent tástáilte anois ar Mac le Apple silicon: an aip deisce, an freastalaí sa chúlra, a chuid nuashonruithe agus Cloudflare Tunnel.",
      },
      pullToRefresh: {
        title: "Tarraing anuas le hathnuachan ar ghuthán",
        body: "San aip atá curtha ar scáileán baile gutháin, tarraing anuas ó bharr leathanaigh chun an leagan is nuaí de a lódáil.",
      },
      pagesAfterUpdate: {
        title: "Osclaíonn leathanaigh tar éis nuashonraithe",
        body: "Má bhí leathanach oscailte ó roimh nuashonrú, lódálann sé an leagan nua uaidh féin anois in áit stopadh ar earráid.",
      },
      memoryCap: {
        title: "Oibríonn an chuimhne le níos mó samhlacha",
        body: "Iarrann an chuimhne a freagra ar gach samhail anois ar an mbealach a bhfuil an tsamhail sin ag súil leis, mar sin tá samhlacha ar nós DeepSeek in ann foghlaim ó chomhráite.",
      },
      notePlaces: {
        title: "Osclaíonn fógraí an áit cheart",
        body: "Osclaíonn fógra faoi fhreagra ó Bhot an comhrá ag an bhfreagra sin, san aip ar scáileán baile gutháin freisin. Osclaíonn iarratas ar stiúir ríomhaire a ghlacadh an t-iarratas sin.",
      },
      memoryFormat: {
        title: "Foghlaimíonn an chuimhne le níos mó samhlacha",
        body: "Má dhiúltaíonn samhail chuimhne don fhormáid freagra a iarrann an chuimhne, freagraíonn sí gan í anois. Mar sin coinníonn an chuimhne an méid a fhoghlaimítear ó chomhráite.",
      },
      liveChat: {
        title: "Freagraí is féidir a leanúint",
        body: "Feiceann tú freagra agus an Bot á scríobh, ar ghuthán freisin. Feictear teachtaireacht athraithe láithreach, agus is féidir téacs chéimeanna an Bhot a chóipeáil.",
      },
      pauseAll: {
        title: "Cuir gach rud ar sos",
        body: "Cuireann lasc amháin gach Bot ar sos: fanann gnáthaimh agus babhtaí nua go dtí go leanfaidh duine éigin ar aghaidh, agus críochnaítear an obair atá idir lámha.",
      },
      forYou: {
        title: "“Duitse” ina liosta",
        body: "Tá gach rud atá ag fanacht leat in aon liosta amháin, an ceann is nuaí ar dtús. Osclaíonn gach ceann in aice leis an liosta, freagraíonn tú ansin é, agus is féidir é a chur ar ceal.",
      },
      views: {
        title: "Amhairc do shonraí Bot",
        body: "Tá Botanna in ann amharc sábháilte a úsáid arís chun torthaí a thaispeáint i bhfreagraí. Oscail Amhairc chun na hamhairc sa spás oibre a fheiceáil nó a bhaint.",
      },
      calls: {
        title: "Glaonna a chloiseann beo thú",
        body: "Cloiseann an glao thú agus tú ag caint, freagraíonn sé i do theanga féin agus tosaíonn sé ag labhairt fad atá an fhuaim fós á déanamh.",
      },
      planBudget: {
        title: "An méid atá fágtha de shíntiús",
        body: "I gcás Bot a úsáideann síntiús, taispeánann an leathanach Buiséad cé mhéad den síntiús sin atá fágtha.",
      },
      restoreBackup: {
        title: "Athchóirigh cúltaca san aip",
        body: "Is féidir leatsa nó le Bot an spás oibre a athchóiriú ó chúltaca ar an leathanach Cúltacaí.",
      },
      usageHistory: {
        title: "Stair úsáide",
        body: "Costas na mBotanna agus na tokens a d’úsáid siad, de réir seirbhíse, samhla agus Bot, thar 7, 30 nó 90 lá.",
      },
      pageLinks: {
        title: "Naisc chuig an leathanach ceart",
        body: "Nuair a threoraíonn Bot chuig socrú thú, osclaíonn an nasc an leathanach sin san aip. Feictear mar chárta é nuair a sheasann sé leis féin.",
      },
      reviews: {
        title: "Féach ar roghanna Bot ceann ar cheann",
        body: "Faomh gach rogha a iarrann Bot ort a athbhreithniú, athraigh í le nóta nó ná bac léi, agus seol iad go léir in éineacht ansin.",
      },
      tasksLine: {
        title: "Tascanna oscailte an Bhot os cionn an chomhrá",
        body: "Liostaíonn líne os cionn réimse na teachtaireachta a bhfuil fós le déanamh ag an mBot, agus osclaíonn gach tasc uaithi.",
      },
      learning: {
        title: "Roghnaigh conas a fhoghlaimíonn Bot",
        body: "Ar leathanach cuimhne an Bhot, cuir an fhéinfhoghlaim ar siúl nó múch í, nó abair leis fiafraí díot sula gcoinníonn sé rud éigin.",
      },
      filePanel: {
        title: "Osclaíonn comhaid in aice leis an gcomhrá",
        body: "Osclaíonn comhad a thugann Bot duit sa phainéal taoibh, agus is féidir leat é a léamh gan an comhrá a fhágáil.",
      },
    },
  },
  about: {
    title: "Maidir leis",
    versionRow: "Leagan",
    hermes: "Hermes",
    connection: "Ceangal",
    connected: "Ceangailte",
    notConnected: "Gan cheangal",
    chats: "An áit a bhfuil do chuid comhráite",
    chatsLine: "In Hermes ar an bhfreastalaí seo.",
    license: "Ceadúnas",
    licenseLine:
      "PolyForm Noncommercial 1.0.0. Teastaíonn ceadúnas tráchtála ó Novogent d’úsáid tráchtála.",
    diagnostics: "Íoslódáil comhad diagnóisice",
    diagnosticsPreparing: "Á ullmhú…",
    diagnosticsFooter:
      "Leaganacha agus socruithe don fhoireann tacaíochta. I gcás eochracha, ní thaispeántar ach an bhfuil siad socraithe nó nach bhfuil. Níl teachtaireachtaí, cuimhne ná comhaid ann, agus ní sheoltar aon rud chuig aon duine.",
    diagnosticsFailed: "Níorbh fhéidir an comhad diagnóisice a ullmhú. Bain triail eile as.",
  },
};
