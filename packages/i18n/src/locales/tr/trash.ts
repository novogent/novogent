import type { Catalog } from "../en";

export const trash: Catalog["trash"] = {
  title: "Silinenler",
  intro: "Bot’lar ve konular 30 gün burada kalır. Sonra kalıcı olarak silinir.",
  restoreNote:
    "Bot; sohbetleri, belleği, becerileri ve onu kullanabilen kişilerle geri gelir. Rutinleri duraklatılmış olarak döner. Başka bir Bot’un devraldığı işler onda kalır.",
  empty: "Son 30 günde silinen bir şey yok.",
  loadError: "Silinenler okunamadı.",
  bots: "Bot’lar",
  topics: "Konular",
  untitled: "Adsız bir konu",
  deletedOn: "Silindi: {{date}}",
  deletedBy: "{{name}} sildi: {{date}}",
  goesOn: "Kalıcı olarak silinecek: {{date}}",
  with: "Bot: {{name}}",
  botFirst: "Önce {{name}} adlı Bot’u geri getir. Konu o zaman bu sayfadan geri getirilebilir.",
  botFirstUnnamed: "Önce Bot’unu geri getir. Konu o zaman bu sayfadan geri getirilebilir.",
  notYours: "Bu konuyu başlatan kişi geri getirebilir.",
  failed: {
    unreachable:
      "Kalıcı olarak silinemedi: bulunduğu bilgisayar yanıt vermedi. Sunucu yeniden dener.",
    busy: "Kalıcı olarak silinemedi: bir Bot içinde çalışıyor. Sunucu yeniden dener.",
    refused: "Kalıcı olarak silinemedi. Sunucu yeniden dener.",
  },
  restore: "Geri getir",
  restoreNamed: "Geri getir: {{name}}",
  undo: "Geri al",
  botRestored: "{{name}} geri geldi. Rutinleri duraklatıldı.",
  topicRestored: "{{name}} geri geldi.",
  restoreFailed: "{{name}} geri getirilemedi. Ayarlar, Silinenler altında duruyor.",
  purge: "Şimdi sil",
  options: "{{name}} için seçenekler",
  confirm: {
    title: "{{name}} kalıcı olarak silinsin mi?",
    bot: "Sohbetleri, belleği, becerileri, ayarları ve toplantı notları herkes için şimdi silinir. Hiçbir şey geri getiremez.",
    topic:
      "Mesajları okuyan herkes için şimdi silinir. Hiçbir şey geri getiremez. Bot’un buradan öğrendikleri belleğinde kalır.",
    cancel: "Kalsın",
    confirm: "Kalıcı olarak sil",
  },
  purged: "{{name}} kalıcı olarak silindi.",
  purgeLater: "{{name}} henüz kalıcı olarak silinemedi. Sunucu yeniden dener.",
  purgeFailed: "{{name}} kalıcı olarak silinemedi. Yeniden dene.",
};
