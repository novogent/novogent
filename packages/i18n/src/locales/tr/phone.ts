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
      body: "{{host}} bu uygulamanın çalıştığından daha yeni bir Novogent kullanıyor. Uygulamayı güncelle, sonra tekrar aç.",
    },
  },
  notFound: {
    title: "Böyle bir sayfa yok",
    home: "Başa dön",
  },
};
