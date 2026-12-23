import type { Translated } from "../../translation";

export const transfer: Translated = {
  title: "Bog agus tabhair ar láimh",
  intro: "Bog an spás oibre seo go suiteáil eile de Novogent nó tabhair ar láimh do dhuine eile é.",
  settings: {
    title: "Socruithe an spáis oibre",
    explain:
      "An polasaí oibriúcháin, spriocanna agus tionscadail, ceannaire agus cúraimí gach Bot, agus na buiséid, in aon chomhad amháin. Nuair a iompórtáiltear an comhad i suiteáil eile de Novogent, taifeadtar gach athrú i stair na n-athruithe mar athrú a rinne an t-úinéir ansin, agus is féidir é a chur ar ceal. Fanann daoine, teidil agus stair anseo.",
    export: "Easpórtáil na socruithe",
    exporting: "Á n-easpórtáil…",
    exportFailed: "Níorbh fhéidir na socruithe a easpórtáil. Bain triail eile as.",
    import: "Iompórtáil socruithe",
    importing: "Á n-iompórtáil…",
    ownerOnly: "Is ag an úinéir amháin atá cead socruithe a iompórtáil.",
    notSettings: "Ní comhad socruithe Novogent é sin.",
    tooLong: "Tá an polasaí oibriúcháin sa chomhad sin rófhada do threoracha na mBotanna.",
    unreachable:
      "Ní féidir na Botanna a léamh faoi láthair, mar sin níor iompórtáladh aon rud. Bain triail eile as i gceann nóiméid.",
    importFailed: "Níorbh fhéidir na socruithe a iompórtáil. Bain triail eile as.",
    done: "Iompórtáladh na socruithe.",
    broughtIn: "Tugtha isteach: {{list}}.",
    nothing: "Tá na socruithe seo ag an spás oibre seo cheana.",
    match:
      "Níor athraíodh aon rud fós. Roghnaigh Bot difriúil anseo do gach Bot sa chomhad. Faigheann Botanna a bhfuil an ID céanna acu a gcuid socruithe ón gcomhad.",
    choose: "Roghnaigh Bot",
    notEnough:
      "Níl go leor Botanna ar fáil. Ceangail a gcuid ríomhairí nó iompórtáil na comhaid Bot atá in easnamh, ansin roghnaigh an comhad socruithe arís.",
    cycle:
      "Bheadh lúb i gcairt na foirne leis na ceannairí seo. Seiceáil na Botanna a roghnaigh tú agus cairt na foirne.",
    summary: {
      policy: "an polasaí oibriúcháin",
      goals_one: "sprioc amháin",
      goals_two: "{{count}} sprioc",
      goals_few: "{{count}} sprioc",
      goals_many: "{{count}} sprioc",
      goals_other: "{{count}} sprioc",
      projects_one: "tionscadal amháin",
      projects_two: "{{count}} thionscadal",
      projects_few: "{{count}} thionscadal",
      projects_many: "{{count}} dtionscadal",
      projects_other: "{{count}} tionscadal",
      bots_one: "ceannaire agus cúraimí do Bhot amháin",
      bots_two: "ceannairí agus cúraimí do {{count}} Bhot",
      bots_few: "ceannairí agus cúraimí do {{count}} Bhot",
      bots_many: "ceannairí agus cúraimí do {{count}} mBot",
      bots_other: "ceannairí agus cúraimí do {{count}} Bot",
      budgets_one: "buiséad amháin",
      budgets_two: "{{count}} bhuiséad",
      budgets_few: "{{count}} bhuiséad",
      budgets_many: "{{count}} mbuiséad",
      budgets_other: "{{count}} buiséad",
    },
  },
  bots: {
    title: "Botanna",
    explain:
      "Bogann gach Bot ina chomhad féin, lena threoracha, a chuimhne, a scileanna agus a ghnáthaimh. Fanann eochracha agus logálacha isteach anseo.",
    export: "Easpórtáil",
    exportFailed: "Níorbh fhéidir {{name}} a easpórtáil. Bain triail eile as.",
    import: "Tabhair comhad Bot isteach",
  },
  owner: {
    title: "Úinéirí",
    you: "Tá tú i d’úinéir ar an tsuiteáil seo: tugann tú cuireadh do dhaoine, athraíonn tú an polasaí agus na buiséid, agus freagraíonn tú ceisteanna na mBotanna ar na húinéirí.",
    member:
      "Tugann úinéirí cuireadh do dhaoine, athraíonn siad an polasaí agus na buiséid, agus freagraíonn siad ceisteanna na mBotanna ar na húinéirí.",
    unknown: "Ní féidir na húinéirí a léamh faoi láthair.",
    nobody: "Tabhair cuireadh do dhuine éigin ar dtús: teastaíonn cuntas ó gach úinéir.",
    switch: "Úinéir: {{name}}",
    last: "Teastaíonn úinéir amháin ar a laghad ón tsuiteáil.",
    made: "Úinéir anois: {{name}}.",
    removed: "Ball anois: {{name}}.",
    failed: "Níorbh fhéidir é sin a athrú. Bain triail eile as.",
  },
  webhooks: {
    title: "Webhooks le hathnuachan",
    explain:
      "Tá rúin na webhooks seo ar eolas ag duine nach úinéir a thuilleadh, agus is féidir na gnáthaimh a thosú leo fós. Oscail gach ceann, cruthaigh rún nua agus greamaigh é sa tseirbhís a ghlaonn air.",
    unknown: "Ní féidir a fháil amach faoi láthair cé na webhooks a dteastaíonn rún nua uathu.",
  },
};
