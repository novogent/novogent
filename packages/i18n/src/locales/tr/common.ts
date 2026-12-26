import type { Catalog } from "../en";

export const common: Catalog["common"] = {
  retry: "Tekrar dene",
  copyFailed: "Kopyalanamadı. Seçip kendin kopyala.",
  loadFailed: "Sayfanın bir kısmı yüklenemedi.",
  refreshFailed: "Yenilenemedi. Gördüklerin güncel olmayabilir.",
  ownerOnly: "Bunu yalnızca bir sahip açabilir. İhtiyacın varsa bir sahipten iste.",
  loading: "Yükleniyor…",
  refreshing: "Sayfa yeniden yükleniyor…",
  back: "Geri",
  close: "Kapat",
  fullScreen: "Tam ekran",
  search: "Ara",
  noMatch: "“{{query}}” ile eşleşen bir şey yok",
  serverDays: "Buradaki günler sunucunun saatine göredir ({{zone}}).",
  colour: {
    system: "Renk seçiciyi aç",
    label: "Özel renk, hex ya da rgb olarak",
    placeholder: "Özel, #0ea5e9 gibi",
    invalid: "Rengi #0ea5e9 ya da rgb(14, 165, 233) gibi yaz.",
  },
  time: {
    hour: "Saat",
    minute: "Dakika",
    half: "ÖÖ ya da ÖS",
  },
  date: {
    previousMonth: "Önceki ay",
    nextMonth: "Sonraki ay",
  },
};
