import type { Translated } from "../../translation";

export const transfer: Translated = {
  title: "Kó lọ tàbí fi lé lọ́wọ́",
  intro: "Kó ibi iṣẹ́ yìí lọ sínú Novogent mìíràn, tàbí fi lé ẹlòmíràn lọ́wọ́.",
  settings: {
    title: "Ààtò ibi iṣẹ́",
    explain:
      "Ìlànà ìṣàkóso, àfojúsùn àti iṣẹ́ àkànṣe, ẹni tí Bot kọ̀ọ̀kan ń jábọ̀ fún àti ohun tó wà níkàáwọ́ rẹ̀, pẹ̀lú ìṣúná, gbogbo rẹ̀ nínú fáìlì kan. Novogent mìíràn máa kó wọn wọlé gẹ́gẹ́ bí àyípadà olùdarí rẹ̀; ọ̀kọ̀ọ̀kan á wà nínú àkọsílẹ̀ àyípadà, á sì ṣeé dá padà. Èèyàn, ipò iṣẹ́ àti ìtàn máa dúró síbí.",
    export: "Kó ààtò jáde",
    exporting: "Ń kó o jáde…",
    exportFailed: "Ààtò náà kò ṣeé kó jáde. Tún gbìyànjú.",
    import: "Kó ààtò wọlé",
    importing: "Ń kó o wọlé…",
    ownerOnly: "Olùdarí nìkan ló lè kó ààtò wọlé.",
    notSettings: "Ìyẹn kì í ṣe fáìlì ààtò Novogent.",
    tooLong: "Ìlànà ìṣàkóso inú fáìlì yẹn gùn jù fún ìtọ́ni àwọn Bot.",
    unreachable: "Àwọn Bot kò ṣeé kàn sí báyìí, nítorí náà kò sí ohun tó wọlé. Tún gbìyànjú láìpẹ́.",
    importFailed: "Ààtò náà kò ṣeé kó wọlé. Tún gbìyànjú.",
    done: "Ààtò ti wọlé.",
    broughtIn: "Ohun tó wọlé: {{list}}.",
    nothing: "Ibi iṣẹ́ yìí ti ní àwọn ààtò yìí tẹ́lẹ̀.",
    match:
      "Kò tíì sí ohun tó yí padà. Yan Bot tó yàtọ̀ níbí fún Bot kọ̀ọ̀kan inú fáìlì náà. Bot tí ID rẹ̀ bá bára mu máa gba ààtò rẹ̀ láti inú fáìlì.",
    choose: "Yan Bot",
    notEnough:
      "Àwọn Bot tó wà kò tó. So kọ̀ǹpútà wọn pọ̀ tàbí kó fáìlì àwọn Bot tó kù wọlé, lẹ́yìn náà tún yan fáìlì ààtò.",
    cycle:
      "Pẹ̀lú àṣàyàn yìí, àwọn Bot kan á máa jábọ̀ fún ara wọn yípo. Yẹ àwọn Bot tí o yàn àti àtẹ ikọ̀ wò.",
    summary: {
      policy: "ìlànà ìṣàkóso",
      goals_other: "àfojúsùn {{count}}",
      projects_other: "iṣẹ́ àkànṣe {{count}}",
      bots_other: "ipò àti ojúṣe Bot {{count}}",
      budgets_other: "ìṣúná {{count}}",
    },
  },
  bots: {
    title: "Àwọn Bot",
    explain:
      "Bot kọ̀ọ̀kan máa lọ nínú fáìlì tirẹ̀, pẹ̀lú ìtọ́ni, ìrántí, ìmọ̀ iṣẹ́ àti iṣẹ́ déédéé rẹ̀. Kọ́kọ́rọ́ àti àlàyé ìwọlé máa dúró síbí.",
    export: "Kó jáde",
    exportFailed: "{{name}} kò ṣeé kó jáde. Tún gbìyànjú.",
    import: "Kó fáìlì Bot wọlé",
  },
  owner: {
    title: "Olùdarí",
    you: "O jẹ́ olùdarí Novogent yìí: ìwọ lò ń pe èèyàn wá, tó ń yí ìlànà àti ìṣúná padà, tó sì ń dáhùn ohun tí àwọn Bot bá béèrè lọ́wọ́ olùdarí.",
    member:
      "Àwọn olùdarí ló ń pe èèyàn wá, tó ń yí ìlànà àti ìṣúná padà, tó sì ń dáhùn ohun tí àwọn Bot bá béèrè lọ́wọ́ wọn.",
    unknown: "Orúkọ àwọn olùdarí kò ṣeé kà báyìí.",
    nobody: "Kọ́kọ́ pe ẹnì kan wá: ẹni tó ní àkáǹtì nìkan ló lè di olùdarí.",
    switch: "{{name}} jẹ́ olùdarí",
    last: "Novogent yìí gbọ́dọ̀ ní olùdarí kan.",
    made: "{{name}} ti di olùdarí.",
    removed: "{{name}} ti di ọmọ ẹgbẹ́.",
    failed: "Kò yí padà. Tún gbìyànjú.",
  },
  webhooks: {
    title: "Webhook tó nílò ohun àṣírí tuntun",
    explain:
      "Ẹnì kan tí kì í ṣe olùdarí mọ́ mọ ohun àṣírí àwọn webhook yìí, ó sì ṣì lè bẹ̀rẹ̀ iṣẹ́ déédéé wọn. Ṣí ọ̀kọ̀ọ̀kan, ṣẹ̀dá ohun àṣírí tuntun, kí o sì lẹ̀ ẹ́ sínú olùpèsè tó ń pè é.",
    unknown: "A kò lè mọ webhook tó nílò ohun àṣírí tuntun báyìí.",
  },
};
