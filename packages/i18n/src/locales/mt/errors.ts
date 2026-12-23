import type { Translated } from "../../translation";

export const errors: Translated = {
  signUpClosed: "Biex tiftaħ kont trid stedina. Itlob link lil min installa Novogent.",
  invitationInvalid:
    "Dan il-link tal-istedina ma jaħdimx. Ara li kkupjajtu kollu, jew itlob wieħed ġdid.",
  invitationExpired: "Din l-istedina skadiet. Itlob link ġdid.",
  invitationUsed: "Din l-istedina diġà ntużat. Itlob link ġdid.",
  invitationRevoked: "Din l-istedina ġiet ikkanċellata. Itlob link ġdid.",
  ownerCodeInvalid:
    "Dan il-kodiċi tal-issettjar ma jaqbilx. Uża dak li ħareġ fi tmiem l-installazzjoni.",
  invitationNotPending: "Din l-istedina m’għadekx tista’ tikkanċellaha.",
  wrongCredentials: "L-email u l-password ma jaqblux.",
  emailTaken: "Diġà hemm kont b’din l-email. Idħol minflok.",
  passwordTooShort: "Din il-password qasira wisq.",
  passwordTooLong: "Din il-password twila wisq.",
  wrongPassword: "Il-password mhix tajba.",
  passwordAlreadySet: "Dan il-kont diġà għandu password. Biex tibdilha, erġa’ llowdja l-paġna.",
  passkeyCancelled: "It-tieqa tal-passkey ingħalqet. Erġa’ pprova meta tkun trid.",
  passkeyWrongAddress:
    "Il-passkeys jaħdmu mill-indirizz prinċipali ta’ dan l-ispazju tax-xogħol. Iftaħ Novogent minn hemm jew uża l-password.",
  passkeyExists: "Dan l-apparat diġà għandu passkey għal dan il-kont.",
  passkeyNotRecognized:
    "Din il-passkey m’għadhiex irreġistrata hawn. Idħol bil-password, imbagħad żid waħda ġdida.",
  passkeyUnsupported: "Dan l-apparat ma jistax jissejvja passkey. Uża password minflok.",
  signUpExpired: "Ir-reġistrazzjoni damet wisq u skadiet. Erġa’ ibda.",
  sessionNotFresh: "Għas-sigurtà tiegħek, erġa’ idħol qabel ma żżid passkey.",
  forbidden: "Dan jista’ jagħmlu biss min installa Novogent.",
  unknown: "Inqalgħet problema. Erġa’ pprova.",
  page: "Din il-paġna ma nfetħitx.",
  pageUpdated: "Novogent ġie aġġornat. Qed tillowdja l-verżjoni l-ġdida…",
  pageRetry: "Erġa’ llowdja",
};
