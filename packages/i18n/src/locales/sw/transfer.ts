import type { Translated } from "../../translation";

export const transfer: Translated = {
  title: "Kuhamisha na kukabidhi",
  intro:
    "Hamishia eneo hili la kazi kwenye usakinishaji mwingine wa Novogent, au likabidhi kwa mtu mwingine.",
  settings: {
    title: "Mipangilio ya eneo la kazi",
    explain:
      "Faili moja yenye sera ya uendeshaji, malengo na miradi, kila Bot anaripoti kwa nani na anasimamia nini, pamoja na bajeti. Novogent nyingine huileta kama mabadiliko ya mmiliki wake, na kila badiliko huingia kwenye historia ya mabadiliko likiwa na njia ya kulitendua. Watu, vyeo na historia hubaki hapa.",
    export: "Hamishia mipangilio nje",
    exporting: "Inahamishia nje…",
    exportFailed: "Imeshindwa kuhamishia mipangilio nje. Jaribu tena.",
    import: "Leta mipangilio",
    importing: "Inaleta…",
    ownerOnly: "Ni mmiliki pekee anayeweza kuleta mipangilio.",
    notSettings: "Hiyo si faili ya mipangilio ya Novogent.",
    tooLong:
      "Sera ya uendeshaji iliyo kwenye faili hiyo ni ndefu mno kuingia kwenye maelekezo ya Bot.",
    unreachable:
      "Bot hawapatikani kwa sasa, kwa hiyo hakuna kilicholetwa. Jaribu tena baada ya muda mfupi.",
    importFailed: "Imeshindwa kuleta mipangilio. Jaribu tena.",
    done: "Mipangilio imeletwa.",
    broughtIn: "Vilivyoletwa: {{list}}.",
    nothing: "Eneo hili la kazi tayari lina mipangilio hii.",
    match:
      "Bado hakuna kilichobadilika. Kwa kila Bot aliye kwenye faili, chagua Bot tofauti wa hapa. Bot ambao ID zao zinalingana watapata mipangilio yao kutoka kwenye faili.",
    choose: "Chagua Bot",
    notEnough:
      "Hakuna Bot wa kutosha wanaopatikana. Unganisha kompyuta zao au leta faili za Bot wanaokosekana, kisha uchague faili ya mipangilio tena.",
    cycle:
      "Kwa machaguo haya, Bot wataripoti kwa mzunguko usio na mwisho. Angalia Bot uliochagua na muundo wa timu.",
    summary: {
      policy: "sera ya uendeshaji",
      goals_one: "lengo {{count}}",
      goals_other: "malengo {{count}}",
      projects_one: "mradi {{count}}",
      projects_other: "miradi {{count}}",
      bots_one: "nafasi ya Bot {{count}} kwenye timu na anachosimamia",
      bots_other: "nafasi za Bot {{count}} kwenye timu na wanachosimamia",
      budgets_one: "bajeti {{count}}",
      budgets_other: "bajeti {{count}}",
    },
  },
  bots: {
    title: "Bot",
    explain:
      "Kila Bot huhama kama faili yake mwenyewe, pamoja na maelekezo, kumbukumbu, ujuzi na taratibu zake. Funguo na maelezo ya kuingia hubaki hapa.",
    export: "Hamishia nje",
    exportFailed: "Imeshindwa kumhamishia {{name}} nje. Jaribu tena.",
    import: "Leta faili ya Bot",
  },
  owner: {
    title: "Wamiliki",
    you: "Wewe ni mmoja wa wamiliki wa usakinishaji huu: unaalika watu, unabadilisha sera na bajeti, na unajibu maswali ambayo Bot huwauliza wamiliki.",
    member:
      "Wamiliki hualika watu, hubadilisha sera na bajeti, na hujibu maswali ambayo Bot huwauliza.",
    unknown: "Imeshindwa kupakia wamiliki kwa sasa.",
    nobody: "Alika mtu kwanza: ni mtu mwenye akaunti pekee anayeweza kuwa mmiliki.",
    switch: "{{name}} ni mmiliki",
    last: "Usakinishaji unahitaji angalau mmiliki mmoja.",
    made: "{{name}} sasa ni mmiliki.",
    removed: "{{name}} sasa ni mwanachama.",
    failed: "Imeshindwa kubadilisha hilo. Jaribu tena.",
  },
  webhooks: {
    title: "Webhook za kubadilishiwa siri",
    explain:
      "Mtu ambaye si mmiliki tena anajua siri za webhook hizi na bado anaweza kuanzisha taratibu zake. Fungua kila moja, tengeneza siri mpya, kisha uibandike kwenye huduma inayoiita.",
    unknown: "Imeshindwa kuangalia ni webhook zipi zinahitaji siri mpya kwa sasa.",
  },
};
