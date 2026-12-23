import type { Translated } from "../../translation";

export const security: Translated = {
  title: "Logáil isteach agus slándáil",
  loadFailed: "Níorbh fhéidir é seo a lódáil. Bain triail eile as.",
  confirm: {
    title: "Deimhnigh gur tusa atá ann",
    body: "Ar mhaithe le slándáil, logáil isteach arís sula leanann tú ar aghaidh.",
    passkey: "Deimhnigh le paseochair",
    password: "Pasfhocal",
    submit: "Deimhnigh le pasfhocal",
    working: "Á sheiceáil…",
  },
  passkeys: {
    title: "Paseochracha",
    footer:
      "Le paseochair, logálann tú isteach le do mhéarlorg, le d’aghaidh nó le PIN an ghléis. Oibríonn sí ag príomhsheoladh an spáis oibre seo.",
    unnamed: "Paseochair",
    added: "Curtha leis: {{date}}",
    empty: "Níl aon phaseochair ann fós",
    add: "Cuir paseochair leis",
    adding: "Ag fanacht le do phaseochair…",
    remove: "Bain",
    lastWayIn:
      "Cuir pasfhocal nó paseochair eile leis sula mbaineann tú an t-aon phaseochair atá agat.",
    notHere: "Ní oibríonn paseochracha san fhuinneog seo nó ag an seoladh seo.",
  },
  password: {
    title: "Pasfhocal",
    footer: "Úsáid do phasfhocal san áit nach n-oibríonn paseochracha, mar shampla san aip deisce.",
    isSet: "Socraithe",
    none: "Gan socrú",
    setUp: "Socraigh pasfhocal cúltaca",
    change: "Athraigh an pasfhocal",
    current: "An pasfhocal reatha",
    new: "Pasfhocal nua",
    save: "Sábháil an pasfhocal",
    saving: "Á shábháil…",
    saved: "Sábháladh an pasfhocal.",
    changed: "Athraíodh an pasfhocal. Logáladh do chuid gléasanna eile amach.",
    cancel: "Cealaigh",
  },
  devices: {
    title: "Gléasanna",
    footer:
      "Má logálann tú gléas amach, ní bheidh rochtain aige go dtí go logálfar isteach arís air.",
    thisDevice: "An gléas seo",
    lastActive: "Úsáid dheireanach: {{time}}",
    desktop: "Aip deisce Novogent",
    unknown: "Gléas anaithnid",
    signOut: "Logáil amach",
    signOutOthers: "Logáil gach gléas eile amach",
  },
};
