import type { Catalog } from "../en";

export const phone: Catalog["phone"] = {
  start: {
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
  notFound: {
    title: "Böyle bir sayfa yok",
    home: "Başa dön",
  },
};
