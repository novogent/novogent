import type { Translated } from "../../translation";

export const errors: Translated = {
  signUpClosed:
    "Për një llogari të re duhet ftesë. Kërkoji një link personit që instaloi Novogent.",
  invitationInvalid:
    "Ky link ftese nuk vlen. Kontrollo nëse e ke kopjuar të plotë ose kërko një të ri.",
  invitationExpired: "Kjo ftesë ka skaduar. Kërko një link të ri.",
  invitationUsed: "Kjo ftesë është përdorur tashmë. Kërko një link të ri.",
  invitationRevoked: "Kjo ftesë u anulua. Kërko një link të ri.",
  ownerCodeInvalid:
    "Ky kod konfigurimi nuk është i saktë. Përdor atë që u shfaq në fund të instalimit.",
  invitationNotPending: "Kjo ftesë nuk anulohet dot më.",
  wrongCredentials: "Emaili dhe fjalëkalimi nuk përputhen.",
  emailTaken: "Ekziston tashmë një llogari me këtë email. Hyr me të.",
  passwordTooShort: "Ky fjalëkalim është shumë i shkurtër.",
  passwordTooLong: "Ky fjalëkalim është shumë i gjatë.",
  wrongPassword: "Fjalëkalimi nuk është i saktë.",
  passwordAlreadySet: "Kjo llogari ka tashmë një fjalëkalim. Për ta ndryshuar, ringarko faqen.",
  passkeyCancelled: "Dritarja e çelësit të kalimit u mbyll. Provo përsëri kur të duash.",
  passkeyWrongAddress:
    "Çelësat e kalimit punojnë te adresa kryesore e kësaj hapësire pune. Hape Novogent atje ose përdor fjalëkalimin.",
  passkeyExists: "Kjo pajisje ka tashmë një çelës kalimi për këtë llogari.",
  passkeyNotRecognized:
    "Ky çelës kalimi nuk është më i regjistruar këtu. Hyr me fjalëkalim, pastaj shto një të ri.",
  passkeyUnsupported: "Kjo pajisje nuk ruan dot çelësa kalimi. Përdor një fjalëkalim.",
  signUpExpired: "Krijimi i llogarisë zgjati shumë dhe skadoi. Fillo nga e para.",
  sessionNotFresh: "Për sigurinë tënde, hyr përsëri para se të shtosh një çelës kalimi.",
  forbidden: "Këtë mund ta bëjë vetëm personi që instaloi Novogent.",
  unknown: "Diçka shkoi keq. Provo përsëri.",
  page: "Kjo faqe nuk u hap.",
  pageUpdated: "Novogent u përditësua. Po ngarkohet versioni i ri…",
  pageRetry: "Ringarko",
};
