import type { Catalog } from "../en";

export const errors: Catalog["errors"] = {
  signUpClosed: "Yeni hesap için davet gerekiyor. Novogent’i kuran kişiden bir bağlantı iste.",
  invitationInvalid:
    "Bu davet bağlantısı çalışmıyor. Tamamını kopyaladığından emin ol ya da yeni bir bağlantı iste.",
  invitationExpired: "Bu davetin süresi doldu. Yeni bir bağlantı iste.",
  invitationUsed: "Bu davet zaten kullanıldı. Yeni bir bağlantı iste.",
  invitationRevoked: "Bu davet iptal edildi. Yeni bir bağlantı iste.",
  ownerCodeInvalid: "Bu kurulum kodu eşleşmiyor. Kurulumun sonunda verilen kodu kullan.",
  invitationNotPending: "Bu davet artık iptal edilemez.",
  wrongCredentials: "E-posta ile parola eşleşmiyor.",
  emailTaken: "Bu e-postayla bir hesap zaten var. Bunun yerine giriş yap.",
  passwordTooShort: "Bu parola çok kısa.",
  passwordTooLong: "Bu parola çok uzun.",
  wrongPassword: "Parola doğru değil.",
  passwordAlreadySet: "Bu hesabın zaten bir parolası var. Değiştirmek için sayfayı yenile.",
  passkeyCancelled: "Geçiş anahtarı penceresi kapandı. Hazır olduğunda tekrar dene.",
  passkeyWrongAddress:
    "Geçiş anahtarları bu çalışma alanının ana adresinde çalışır. Novogent’i orada aç ya da parolanı kullan.",
  passkeyExists: "Bu cihazda bu hesap için zaten bir geçiş anahtarı var.",
  passkeyNotRecognized:
    "Bu geçiş anahtarı artık burada kayıtlı değil. Parolanla giriş yap, sonra yenisini ekle.",
  passkeyUnsupported: "Bu cihaz geçiş anahtarı kaydedemiyor. Bunun yerine parola kullan.",
  signUpExpired: "Bu kayıt çok uzun sürdüğü için süresi doldu. Baştan başla.",
  sessionNotFresh: "Güvenliğin için geçiş anahtarı eklemeden önce yeniden giriş yap.",
  forbidden: "Bunu yalnız Novogent’i kuran kişi yapabilir.",
  unknown: "Bir sorun çıktı. Tekrar dene.",
  page: "Bu sayfa açılamadı.",
  pageUpdated: "Novogent güncellendi. Yeni sürüm yükleniyor…",
  pageRetry: "Yeniden yükle",
  noPage: "Bu adreste bir şey yok.",
  noPageBody: "Bağlantı eski olabilir ya da bir parçası eksiktir.",
  noPageAction: "Bot’lara git",
};
