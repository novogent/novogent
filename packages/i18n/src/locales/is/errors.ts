import type { Translated } from "../../translation";

export const errors: Translated = {
  signUpClosed: "Til að stofna reikning þarf boð. Biddu þann sem setti Novogent upp um tengil.",
  invitationInvalid:
    "Þessi boðstengill virkar ekki. Athugaðu hvort þú afritaðir hann allan eða biddu um nýjan.",
  invitationExpired: "Þetta boð er útrunnið. Biddu um nýjan tengil.",
  invitationUsed: "Þetta boð hefur þegar verið notað. Biddu um nýjan tengil.",
  invitationRevoked: "Þetta boð var afturkallað. Biddu um nýjan tengil.",
  ownerCodeInvalid:
    "Þessi uppsetningarkóði passar ekki. Notaðu þann sem birtist í lok uppsetningarinnar.",
  invitationNotPending: "Ekki er lengur hægt að afturkalla þetta boð.",
  wrongCredentials: "Netfangið og lykilorðið passa ekki saman.",
  emailTaken: "Reikningur með þessu netfangi er þegar til. Skráðu þig inn á hann.",
  passwordTooShort: "Lykilorðið er of stutt.",
  passwordTooLong: "Lykilorðið er of langt.",
  wrongPassword: "Lykilorðið er ekki rétt.",
  passwordAlreadySet:
    "Þessi reikningur er þegar með lykilorð. Endurhladdu síðuna til að breyta því.",
  passkeyCancelled: "Glugganum fyrir aðgangslykilinn var lokað. Reyndu aftur þegar þér hentar.",
  passkeyWrongAddress:
    "Aðgangslyklar virka á aðalveffangi vinnusvæðisins. Opnaðu Novogent þar eða notaðu lykilorðið.",
  passkeyExists: "Þetta tæki er þegar með aðgangslykil að reikningnum.",
  passkeyNotRecognized:
    "Þessi aðgangslykill er ekki lengur skráður hér. Skráðu þig inn með lykilorði og bættu svo við nýjum.",
  passkeyUnsupported: "Þetta tæki getur ekki vistað aðgangslykil. Notaðu lykilorð í staðinn.",
  signUpExpired: "Skráningin tók of langan tíma og rann út. Byrjaðu aftur.",
  sessionNotFresh:
    "Af öryggisástæðum þarftu að skrá þig aftur inn áður en þú bætir við aðgangslykli.",
  forbidden: "Aðeins sá sem setti Novogent upp getur gert þetta.",
  unknown: "Eitthvað fór úrskeiðis. Reyndu aftur.",
  page: "Ekki tókst að opna þessa síðu.",
  pageUpdated: "Novogent var uppfært. Hleður nýju útgáfunni…",
  pageRetry: "Endurhlaða",
};
