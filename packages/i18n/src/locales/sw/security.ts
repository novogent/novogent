import type { Translated } from "../../translation";

export const security: Translated = {
  title: "Kuingia na usalama",
  loadFailed: "Imeshindwa kupakia sehemu hii. Jaribu tena.",
  confirm: {
    title: "Thibitisha kuwa ni wewe",
    body: "Kwa usalama wako, ingia tena kabla ya kuendelea.",
    passkey: "Thibitisha kwa ufunguo wa siri",
    password: "Nenosiri",
    submit: "Thibitisha kwa nenosiri",
    working: "Inaangalia…",
  },
  passkeys: {
    title: "Funguo za siri",
    footer:
      "Ufunguo wa siri hukuwezesha kuingia kwa alama ya kidole, uso au PIN ya kifaa. Hufanya kazi kwenye anwani kuu ya eneo hili la kazi.",
    unnamed: "Ufunguo wa siri",
    added: "Uliongezwa {{date}}",
    empty: "Bado hakuna funguo za siri",
    add: "Ongeza ufunguo wa siri",
    adding: "Inasubiri ufunguo wako wa siri…",
    remove: "Ondoa",
    lastWayIn: "Weka nenosiri au ufunguo mwingine wa siri kabla ya kuondoa huu wa pekee.",
    notHere: "Funguo za siri hazifanyi kazi kwenye dirisha hili au kwenye anwani hii.",
  },
  password: {
    title: "Nenosiri",
    footer:
      "Tumia nenosiri mahali ambapo funguo za siri hazifanyi kazi, kama vile kwenye programu ya kompyuta.",
    isSet: "Limewekwa",
    none: "Hakuna",
    setUp: "Weka nenosiri la akiba",
    change: "Badilisha nenosiri",
    current: "Nenosiri la sasa",
    new: "Nenosiri jipya",
    save: "Hifadhi nenosiri",
    saving: "Inahifadhi…",
    saved: "Nenosiri limehifadhiwa.",
    changed: "Nenosiri limebadilishwa. Vifaa vyako vingine vimeondolewa kwenye akaunti.",
    cancel: "Ghairi",
  },
  devices: {
    title: "Vifaa",
    footer: "Ukiondoa kifaa kwenye akaunti, kitahitaji kuingia tena ili kuitumia.",
    thisDevice: "Kifaa hiki",
    lastActive: "Kilitumika {{time}}",
    desktop: "Programu ya kompyuta ya Novogent",
    unknown: "Kifaa kisichojulikana",
    signOut: "Ondoa",
    signOutOthers: "Ondoa vifaa vingine vyote kwenye akaunti",
  },
};
