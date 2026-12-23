import type { Translated } from "../../translation";

export const errors: Translated = {
  signUpClosed:
    "Teastaíonn cuireadh chun cuntas nua a oscailt. Iarr nasc ar an duine a shuiteáil Novogent.",
  invitationInvalid:
    "Ní oibríonn an nasc cuiridh seo. Féach ar chóipeáil tú é ina iomláine, nó iarr ceann nua.",
  invitationExpired: "Chuaigh an cuireadh seo as feidhm. Iarr nasc nua.",
  invitationUsed: "Úsáideadh an cuireadh seo cheana. Iarr nasc nua.",
  invitationRevoked: "Cealaíodh an cuireadh seo. Iarr nasc nua.",
  ownerCodeInvalid:
    "Níl an cód socraithe seo ceart. Úsáid an ceann a tugadh ag deireadh na suiteála.",
  invitationNotPending: "Ní féidir an cuireadh seo a chealú a thuilleadh.",
  wrongCredentials: "Níl an ríomhphost nó an pasfhocal ceart.",
  emailTaken: "Tá cuntas ann cheana leis an ríomhphost seo. Logáil isteach air.",
  passwordTooShort: "Tá an pasfhocal seo róghearr.",
  passwordTooLong: "Tá an pasfhocal seo rófhada.",
  wrongPassword: "Níl an pasfhocal sin ceart.",
  passwordAlreadySet:
    "Tá pasfhocal ar an gcuntas seo cheana. Athlódáil an leathanach chun é a athrú.",
  passkeyCancelled: "Dúnadh fuinneog na paseochrach. Bain triail eile as nuair a bheidh tú réidh.",
  passkeyWrongAddress:
    "Oibríonn paseochracha ag príomhsheoladh an spáis oibre seo. Oscail Novogent ansin nó úsáid do phasfhocal.",
  passkeyExists: "Tá paseochair don chuntas seo ar an ngléas seo cheana.",
  passkeyNotRecognized:
    "Níl an phaseochair seo cláraithe anseo a thuilleadh. Logáil isteach le do phasfhocal, ansin cuir ceann nua leis.",
  passkeyUnsupported: "Ní féidir paseochair a shábháil ar an ngléas seo. Úsáid pasfhocal ina áit.",
  signUpExpired: "Thóg an clárú seo rófhada agus chuaigh sé as feidhm. Tosaigh arís.",
  sessionNotFresh: "Ar mhaithe le slándáil, logáil isteach arís sula gcuireann tú paseochair leis.",
  forbidden: "Níl cead é seo a dhéanamh ach ag an duine a shuiteáil Novogent.",
  unknown: "Chuaigh rud éigin amú. Bain triail eile as.",
  page: "Níorbh fhéidir an leathanach seo a oscailt.",
  pageUpdated: "Nuashonraíodh Novogent. An leagan nua á lódáil…",
  pageRetry: "Lódáil arís",
};
