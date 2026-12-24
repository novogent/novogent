import type { Catalog } from "../en";

export const transfer: Catalog["transfer"] = {
  title: "Taşıma ve devir",
  intro: "Bu çalışma alanını başka bir Novogent kurulumuna taşı ya da birine devret.",
  settings: {
    title: "Çalışma alanı ayarları",
    explain:
      "Yetki sınırları, hedefler ve projeler, her Bot’un kime bağlı olduğu ve neleri tuttuğu, bütçeler: hepsi tek dosyada. Başka bir Novogent bunu sahibinin değişiklikleri olarak alır; her biri geri alınabilir şekilde değişiklik kaydında durur. İnsanlar, unvanlar ve geçmiş burada kalır.",
    export: "Ayarları dışa aktar",
    exporting: "Dışa aktarılıyor…",
    exportFailed: "Ayarlar dışa aktarılamadı. Tekrar dene.",
    import: "Ayarları içe aktar",
    importing: "İçe aktarılıyor…",
    ownerOnly: "Ayarları ve Bot dosyalarını yalnızca bir sahip dışa ve içe aktarır.",
    notSettings: "Bu bir Novogent ayar dosyası değil.",
    tooLong: "Bu dosyadaki yetki sınırları Bot’ların talimatlarına sığmayacak kadar uzun.",
    unreachable:
      "Bot’lar şu an okunamıyor, bu yüzden hiçbir şey içe aktarılmadı. Biraz sonra tekrar dene.",
    importFailed: "Ayarlar içe aktarılamadı. Tekrar dene.",
    done: "Ayarlar içe aktarıldı.",
    broughtIn: "Alınanlar: {{list}}.",
    nothing: "Bu ayarlar çalışma alanında zaten var.",
    match:
      "Henüz hiçbir ayar değişmedi. Dosyadaki her Bot için burada farklı bir Bot seç. Kimliği eşleşen Bot’lara dosyadaki ayarlar uygulanır.",
    choose: "Bot seç",
    notEnough:
      "Yeterli sayıda kullanılabilir Bot yok. Bilgisayarlarını bağla veya eksik Bot dosyalarını içe aktar, sonra ayar dosyasını yeniden seç.",
    cycle:
      "Bu eşleştirme bağlılık zincirinde döngü oluşturur. Seçtiğin Bot’ları ve ekip şemasını kontrol et.",
    summary: {
      policy: "yetki sınırları",
      goals_one: "{{count}} hedef",
      goals_other: "{{count}} hedef",
      projects_one: "{{count}} proje",
      projects_other: "{{count}} proje",
      bots_one: "{{count}} Bot’un bağlılığı ve girişi",
      bots_other: "{{count}} Bot’un bağlılığı ve girişi",
      budgets_one: "{{count}} bütçe",
      budgets_other: "{{count}} bütçe",
    },
  },
  bots: {
    title: "Bot’lar",
    explain:
      "Her Bot kendi dosyasıyla taşınır: talimatları, hafızası, becerileri ve rutinleriyle. Anahtarlar ve oturumlar burada kalır.",
    export: "Dışa aktar",
    exportFailed: "{{name}} adlı Bot dışa aktarılamadı. Tekrar dene.",
    import: "Bot dosyası al",
  },
  owner: {
    title: "Sahipler",
    you: "Bu kurulumun sahiplerinden birisin: insanları davet eder, yetki sınırlarını ve bütçeleri değiştirir, Bot’ların sahiplere sorduklarını cevaplarsın.",
    member:
      "Sahipler insanları davet eder, yetki sınırlarını ve bütçeleri değiştirir, Bot’ların sahiplere sorduklarını cevaplar.",
    unknown: "Sahipler şu an okunamıyor.",
    nobody: "Önce birini davet et: yalnızca hesabı olan biri sahip olabilir.",
    switch: "{{name}} sahip",
    last: "Kurulumun bir sahibi olmalı.",
    made: "{{name}} artık sahip.",
    removed: "{{name}} artık üye.",
    failed: "Değiştirilemedi. Tekrar dene.",
  },
  webhooks: {
    title: "Yenilenecek webhook’lar",
    explain:
      "Artık sahip olmayan biri bu webhook’ların gizli anahtarını biliyor ve rutinleri hâlâ başlatabilir. Her birini aç, yeni bir gizli anahtar oluştur ve onu çağıran servise yapıştır.",
    unknown: "Hangi webhook’ların yeni gizli anahtar istediği şu an kontrol edilemiyor.",
  },
};
