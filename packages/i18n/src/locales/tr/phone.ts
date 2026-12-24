import type { Catalog } from "../en";

export const phone: Catalog["phone"] = {
  start: {
    signedIn: "{{name}} olarak giriş yapıldı",
    workspaces: "Çalışma alanların",
    remove: "Bu telefondan kaldır",
    connected: "{{host}} adresinde Novogent var.",
    offline: "{{host}} cevap vermedi. Bağlantını ya da sunucunun açık olup olmadığını kontrol et.",
    serverTooOld: {
      title: "Bu çalışma alanının güncellenmesi gerekiyor",
      body: "{{host}} bu uygulamanın çalıştığından daha eski bir Novogent kullanıyor. Sahibi onu webde, Ayarlar, Sunucu sayfasından güncelleyebilir.",
    },
    appTooOld: {
      title: "Bu uygulamanın güncellenmesi gerekiyor",
      reopen:
        "{{host}} daha yeni bir Novogent kullanıyor ve güncelleme onda hazır. Uygulamayı kapatıp yeniden aç.",
      install:
        "{{host}} bu uygulamanın çalıştığından daha yeni bir Novogent kullanıyor. En yeni uygulamayı kur, sonra tekrar aç.",
    },
  },
  signIn: {
    title: "{{host}} adresine giriş yap",
    waiting: "Orada giriş yap ve bu kodu onayla. Uygulama kendiliğinden giriş yapar.",
    wrongPassword: "E-posta ya da şifre yanlış.",
    tooMany: "Çok fazla deneme oldu. Bir dakika bekleyip tekrar dene.",
    denied: "Giriş tarayıcıda reddedildi.",
    expired: "Kod onaylanmadan süresi doldu. Tekrar dene.",
    failed: "Giriş yapılamadı. Bağlantıyı kontrol edip tekrar dene.",
  },
  pair: {
    scan: "Kod tara",
    where: "Giriş yaptığın bir bilgisayarda Ayarlar, Giriş ve güvenlik sayfasını açıp kodu göster.",
    body: "Yalnızca az önce kendi Novogent’inden bir kod taradıysan devam et.",
    noCamera: "Uygulama kamerayı kullanamıyor. Telefonunun ayarlarından izin ver ya da adresi yaz.",
    unreachable:
      "{{host}} yanıt vermedi. Telefonunun internete bağlı olduğunu ve bu adrese ulaşabildiğini kontrol et.",
    used: "Bu kodun süresi doldu ya da kod zaten kullanıldı. Yeni bir kod gösterip onu tara.",
    failed: "Giriş yapılamadı. Tekrar dene.",
  },
  lock: {
    title: "Uygulama kilidi",
    body: "Uygulamaya döndüğünde yüzünü, parmak izini ya da şifreni sorar. Uygulama değiştirici ekranında içerik gizlenir.",
    bodyAndroid:
      "Uygulamaya döndüğünde yüzünü, parmak izini ya da ekran kilidini sorar. Son uygulamalar ekranında içerik gizlenir ve uygulamanın ekran görüntüsü alınamaz.",
    noPasscode: "Önce telefonunun ayarlarından bir ekran kilidi kur.",
    locked: "Novogent kilitli",
    unlock: "Kilidi aç",
    ask: "Novogent kilidini aç",
  },
  notFound: {
    title: "Böyle bir sayfa yok",
    home: "Başa dön",
  },
};
