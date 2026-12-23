import type { Translated } from "../../translation";

export const onboarding: Translated = {
  skip: "Ruka",
  welcome: {
    title: "Karibu Novogent",
    body: "Bot wanaokufanyia kazi, kwenye kompyuta yako mwenyewe.",
    start: "Anza",
  },
  look: {
    title: "Ifanye iwe yako",
    body: "Chagua lugha na mwonekano. Unaweza kubadilisha wakati wowote kwenye Mipangilio.",
    detected: "Imechaguliwa kulingana na lugha ya kifaa hiki.",
    fallback: "Novogent bado haina lugha ya kifaa hiki, kwa hiyo inaanza kwa Kiingereza.",
    continue: "Endelea",
  },
  ready: {
    title: "Inajiandaa",
    body: "Novogent inaunganishwa na Hermes.",
    slow: "Bado inaendelea. Mara ya kwanza inaweza kuchukua dakika moja au mbili.",
    failedTitle: "Imeshindwa kufikia Hermes",
    failedBody:
      "Seva ya Novogent haiwezi kufikia Hermes. Hakikisha Hermes inafanya kazi, kisha ujaribu tena.",
    retry: "Jaribu tena",
    later: "Ruka kwa sasa",
  },
  connect: {
    title: "Unganisha modeli",
    body: "Bot wako wanahitaji modeli ili wafikirie. Unaweza kuibadilisha wakati wowote kwenye Mipangilio.",
    checking: "Inaangalia kama Hermes inaweza kuitumia…",
    unusable:
      "{{name}} imeunganishwa, lakini Hermes bado haiwezi kuitumia. Jaribu njia nyingine, au ruka na uitatue kwenye Mipangilio.",
    unusableUnnamed:
      "Huduma hiyo imeunganishwa, lakini Hermes bado haiwezi kuitumia. Jaribu njia nyingine, au ruka na uitatue kwenye Mipangilio.",
    unreachable:
      "Imeshindwa kufikia Hermes ili kukagua modeli. Hakikisha inafanya kazi, kisha ujaribu tena.",
    localUnsupported: "Hermes hii haiwezi kuendesha modeli kwenye seva hii. Chagua njia nyingine.",
    localEmpty: "Hermes haina modeli inayotosha kwenye seva hii. Chagua njia nyingine.",
    localStarting: "Inaanza kupakua…",
  },
  name: {
    title: "Ungependa kumpa Bot wako jina gani?",
    body: "Huyu ndiye Bot utakayepiga gumzo naye kwanza. Unaweza kubadilisha jina lake wakati wowote.",
  },
  purpose: {
    title: "Ungependa kutumia Novogent kufanya nini?",
    body: "Chaguo lako hupanga menyu na gumzo la kwanza na Bot wako. Unaweza kutumia vipengele vyote.",
    personal: {
      title: "Msaidizi binafsi",
      body: "Kupanga siku yangu na kufuatilia shughuli zangu.",
    },
    study: {
      title: "Masomo na utafiti",
      body: "Kupanga ninayosoma na kufuatilia ninayojifunza.",
    },
    freelance: {
      title: "Kazi za kujitegemea na miradi",
      body: "Kusimamia kazi za wateja na tarehe za mwisho.",
    },
    company: {
      title: "Kampuni na timu",
      body: "Kugawa kazi kati ya timu yangu na Bot.",
    },
    custom: {
      title: "Kitu kingine",
      body: "Kumweleza Bot wangu ninachofikiria.",
    },
  },
  done: {
    title: "{{name}} yuko tayari",
    body: "Mwambie Bot wako ungependa akusaidie nini kwanza.",
    meet: "Kutana na {{name}}",
    needsModel: "Unganisha modeli kwenye Mipangilio ili Bot wako aweze kujibu.",
    start: "Anza gumzo",
    lookFailed:
      "Imeshindwa kumpa Bot mkuu jina na sura yake. Unaweza kuvibadilisha kwenye ukurasa wake.",
    setupFailed:
      "{{name}} ameshindwa kuanzisha mazungumzo. Jaribu tena, au ruka ili ufungue gumzo.",
  },
  arrived: {
    title_one: "Bot wako amefika",
    title_other: "Bot wako wamefika",
    withChats: "Magumzo yote ya {{who}} yamekuja pia.",
    ready_one: "{{who}} yuko tayari kupiga gumzo.",
    ready_other: "{{who}} wako tayari kupiga gumzo.",
    more_one: "mwingine {{count}}",
    more_other: "wengine {{count}}",
    faces: "+{{count}}",
    counts: "{{bots}} · {{chats}}",
    bots_one: "Bot {{count}}",
    bots_other: "Bot {{count}}",
    chats_one: "Gumzo {{count}}",
    chats_other: "Magumzo {{count}}",
    chatsCapped: "Magumzo 100+",
    openChat: "Anza gumzo",
    openRoster: "Angalia Bot wako",
  },
  waiting: {
    title: "Eneo lako la kazi bado linaandaliwa",
    body: "Mtu aliyesakinisha Novogent bado hajamaliza. Akimaliza, ukurasa huu utaendelea wenyewe.",
    model: "Kilichobaki: modeli ya Bot kufikiria nayo.",
    bot: "Bot mkuu bado anaandaliwa.",
    lookAround: "Angalia tu kwa sasa",
  },
};
