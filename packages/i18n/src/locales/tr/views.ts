import type { Catalog } from "../en";

export const views: Catalog["views"] = {
  title: "Görünümler",
  intro:
    "Bot’larınızın bir sonucu her seferinde aynı biçimde göstermek için kaydettiği sayfalar. Bir yanıt yalnızca kendi verisini taşır; görünümü sonradan değişse de yazıldığı gibi kalır.",
  rowDetail: "Bot’ların tekrar eden sonuçları nasıl gösterdiği",
  count_one: "{{count}} görünüm",
  count_other: "{{count}} görünüm",
  empty:
    "Henüz görünüm yok. Bir Bot’tan bir sonucu hep belirli bir biçimde göstermesini isteyin, örneğin kampanyalara göre reklam sonuçlarını; Bot görünümü buraya kaydeder.",
  loadError: "Görünümler yüklenemedi.",
  sample: "Örnek verisiyle",
  name: "Yanıtlardaki adı",
  fields: "Okuduğu veri",
  by: "Kaydeden: {{name}}",
  changed: "Değişiklik: {{when}}",
  someone: "biri",
  remove: "Kaldır",
  removed: "{{view}} kaldırıldı. Onunla çizilmiş yanıtlar onu korur.",
  removeFailed: "Görünüm kaldırılamadı.",
  recentChanges: "Görünümlerdeki son değişiklikler",
  ready: {
    title: "Hazır görünümler",
    note: "Birini eklersen her Bot sonuçlarını onunla gösterebilir.",
    add: "Ekle",
    added: "{{view}} eklendi. Artık her Bot kullanabilir.",
    addFailed: "{{view}} eklenemedi. Tekrar dene.",
  },
};
