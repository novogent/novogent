import type { Catalog } from "../en";

export const security: Catalog["security"] = {
  title: "Giriş ve güvenlik",
  loadFailed: "Bu yüklenemedi. Tekrar dene.",
  confirm: {
    title: "Sen olduğunu doğrula",
    body: "Güvenliğin için devam etmeden önce yeniden giriş yap.",
    passkey: "Geçiş anahtarıyla doğrula",
    password: "Parola",
    submit: "Parolayla doğrula",
    working: "Kontrol ediliyor…",
  },
  passkeys: {
    title: "Geçiş anahtarları",
    footer:
      "Geçiş anahtarıyla parmak izini, yüzünü ya da cihaz şifreni kullanarak oturum açarsın. Bu anahtar çalışma alanının ana adresinde çalışır.",
    unnamed: "Geçiş anahtarı",
    added: "{{date}} eklendi",
    empty: "Henüz geçiş anahtarı yok",
    add: "Geçiş anahtarı ekle",
    adding: "Geçiş anahtarın bekleniyor…",
    remove: "Kaldır",
    lastWayIn:
      "Tek geçiş anahtarını kaldırmadan önce bir parola ya da başka bir geçiş anahtarı ekle.",
    notHere: "Geçiş anahtarı bu pencerede ya da bu adreste çalışmıyor.",
  },
  password: {
    title: "Parola",
    footer:
      "Geçiş anahtarının çalışmadığı yerlerde, örneğin masaüstü uygulamasında parolanı kullan.",
    isSet: "Ayarlı",
    none: "Yok",
    setUp: "Yedek parola belirle",
    change: "Parolayı değiştir",
    current: "Şu anki parola",
    new: "Yeni parola",
    save: "Parolayı kaydet",
    saving: "Kaydediliyor…",
    saved: "Parola kaydedildi.",
    changed: "Parola değişti. Diğer cihazlarının oturumu kapatıldı.",
    cancel: "Vazgeç",
  },
  pairing: {
    title: "Telefon uygulaması",
    body: "Adres ya da şifre yazmadan telefonunda giriş yap.",
    show: "Kod göster",
    scan: "Bu kodu telefonunla tara. Kod beş dakika içinde bir kez çalışır ve telefonda senin adına giriş yapar, bu yüzden kimseye gösterme.",
    done: "Telefonunda giriş yapıldı.",
    unreachable:
      "Telefon bu Novogent’e henüz ulaşamıyor, çünkü yalnızca kendi bilgisayarında açılıyor. Sahibi bunu Ayarlar, Uzaktan erişim bölümünden değiştirebilir.",
    failed: "Kod oluşturulamadı. Bağlantıyı kontrol edip tekrar dene.",
  },
  devices: {
    phoneApp: "Novogent telefon uygulaması",
    title: "Cihazlar",
    footer: "Bir cihazdan çıkış yapınca oradaki giriş sona erer. O cihaz yeniden giriş yapabilir.",
    thisDevice: "Bu cihaz",
    lastActive: "Son kullanım: {{time}}",
    desktop: "Novogent masaüstü uygulaması",
    unknown: "Bilinmeyen cihaz",
    signOut: "Çıkış yap",
    signOutOthers: "Diğer tüm cihazlardan çıkış yap",
  },
};
