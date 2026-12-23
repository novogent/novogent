import type { Translated } from "../../translation";

export const errors: Translated = {
  signUpClosed:
    "Jaunam kontam vajadzīgs uzaicinājums. Palūdziet saiti cilvēkam, kurš instalēja Novogent.",
  invitationInvalid:
    "Šī uzaicinājuma saite nedarbojas. Pārbaudiet, vai nokopējāt to visu, vai palūdziet jaunu.",
  invitationExpired: "Šī uzaicinājuma derīgums beidzies. Palūdziet jaunu saiti.",
  invitationUsed: "Šis uzaicinājums jau ir izmantots. Palūdziet jaunu saiti.",
  invitationRevoked: "Šis uzaicinājums ir atsaukts. Palūdziet jaunu saiti.",
  ownerCodeInvalid:
    "Šis iestatīšanas kods neder. Izmantojiet to, kas tika parādīts instalēšanas beigās.",
  invitationNotPending: "Šo uzaicinājumu vairs nevar atsaukt.",
  wrongCredentials: "E-pasta adrese vai parole nav pareiza.",
  emailTaken: "Konts ar šo e-pasta adresi jau ir. Pierakstieties tajā.",
  passwordTooShort: "Šī parole ir pārāk īsa.",
  passwordTooLong: "Šī parole ir pārāk gara.",
  wrongPassword: "Parole nav pareiza.",
  passwordAlreadySet: "Šim kontam jau ir parole. Lai to mainītu, ielādējiet lapu vēlreiz.",
  passkeyCancelled: "Piekļuves atslēgas logs tika aizvērts. Mēģiniet vēlreiz, kad vēlaties.",
  passkeyWrongAddress:
    "Piekļuves atslēgas darbojas šīs darbvietas galvenajā adresē. Atveriet Novogent tur vai izmantojiet paroli.",
  passkeyExists: "Šajā ierīcē jau ir šī konta piekļuves atslēga.",
  passkeyNotRecognized:
    "Šī piekļuves atslēga šeit vairs nav reģistrēta. Pierakstieties ar paroli un pievienojiet jaunu.",
  passkeyUnsupported: "Šajā ierīcē nevar saglabāt piekļuves atslēgu. Izmantojiet paroli.",
  signUpExpired: "Reģistrācija ieilga un vairs nav derīga. Sāciet no jauna.",
  sessionNotFresh: "Drošības labad pirms piekļuves atslēgas pievienošanas pierakstieties vēlreiz.",
  forbidden: "To drīkst darīt tikai cilvēks, kurš instalēja Novogent.",
  unknown: "Radās kļūda. Mēģiniet vēlreiz.",
  page: "Šo lapu neizdevās atvērt.",
  pageUpdated: "Novogent ir atjaunināts. Ielādē jauno versiju…",
  pageRetry: "Ielādēt vēlreiz",
};
