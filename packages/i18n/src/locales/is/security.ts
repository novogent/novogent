import type { Translated } from "../../translation";

export const security: Translated = {
  title: "Innskráning og öryggi",
  loadFailed: "Ekki tókst að sækja þetta. Reyndu aftur.",
  confirm: {
    title: "Staðfestu að þetta sért þú",
    body: "Til öryggis skaltu skrá þig aftur inn áður en þú heldur áfram.",
    passkey: "Staðfesta með aðgangslykli",
    password: "Lykilorð",
    submit: "Staðfesta með lykilorði",
    working: "Athugar…",
  },
  passkeys: {
    title: "Aðgangslyklar",
    footer:
      "Með aðgangslykli skráirðu þig inn með fingrafari, andliti eða PIN-númeri tækisins. Hann virkar á aðalveffangi vinnusvæðisins.",
    unnamed: "Aðgangslykill",
    added: "Bætt við {{date}}",
    empty: "Engir aðgangslyklar enn",
    add: "Bæta við aðgangslykli",
    adding: "Bíður eftir aðgangslyklinum…",
    remove: "Fjarlægja",
    lastWayIn:
      "Bættu við lykilorði eða öðrum aðgangslykli áður en þú fjarlægir eina aðgangslykilinn þinn.",
    notHere: "Aðgangslyklar virka ekki í þessum glugga eða á þessu veffangi.",
  },
  password: {
    title: "Lykilorð",
    footer: "Notaðu lykilorðið þar sem aðgangslyklar virka ekki, til dæmis í tölvuforritinu.",
    isSet: "Til staðar",
    none: "Ekkert",
    setUp: "Velja lykilorð til vara",
    change: "Breyta lykilorði",
    current: "Núverandi lykilorð",
    new: "Nýtt lykilorð",
    save: "Vista lykilorð",
    saving: "Vistar…",
    saved: "Lykilorð vistað.",
    changed: "Lykilorði breytt. Hin tækin þín hafa verið skráð út.",
    cancel: "Hætta við",
  },
  devices: {
    title: "Tæki",
    footer:
      "Þegar þú skráir tæki út lýkur innskráningunni þar. Hægt er að skrá sig aftur inn á því.",
    thisDevice: "Þetta tæki",
    lastActive: "Síðast í notkun: {{time}}",
    desktop: "Novogent-tölvuforritið",
    unknown: "Óþekkt tæki",
    signOut: "Skrá út",
    signOutOthers: "Skrá út á öllum öðrum tækjum",
  },
};
