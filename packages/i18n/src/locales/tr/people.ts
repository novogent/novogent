import type { Catalog } from "../en";

export const people: Catalog["people"] = {
  title: "Kişiler",
  intro: "Kimin hesabı var, hangi Bot’ları kullanıyor ve başka neler yapabilir.",
  introInviter: "Oluşturduğun davet bağlantıları. Her biri bir kişinin hesap açmasını sağlar.",
  forbidden: "Bu sayfayı yalnızca bir sahip ya da sahibin davet izni verdiği biri açabilir.",
  loadError: "Kişiler yüklenemedi.",
  list: "Hesaplar",
  closed: "Kapalı hesaplar",
  closedSince: "{{date}} tarihinde kapatıldı",
  you: "{{name}} (sen)",
  everything: "Sahip · bütün Bot’lar ve bütün izinler",
  role: {
    label: "Rol",
    owner: "Sahip",
    member: "Üye",
    ownerHint:
      "Çalışma alanında her şeyi yapar ve bütün Bot’larla çalışır. Başkalarının özel sohbetleri ona da kapalıdır.",
    memberHint: "Verdiğin Bot’ları kullanır ve aşağıda açtığın işleri yapar.",
    last: "Çalışma alanının bir sahibi olmalı. Önce başka birini sahip yap.",
    made: "{{name}} artık sahip.",
    removed: "{{name}} artık üye.",
    failed: "Değiştirilemedi. Tekrar dene.",
  },
  permissions: {
    title: "Çalışma alanında",
    makeBots: "Bot oluşturma",
    files: "Çalışma klasörü",
    budget: "Bütçe",
    invite: "Kişi davet etme",
  },
  hints: {
    makeBots:
      "Oluşturduğu Bot’lar komutları bir konteynerde çalıştırır ama tarayıcıdaki adımlar sunucunun kendisinde çalışır. Yalnızca sunucuyu emanet edebileceğin kişilere aç.",
    files: "Bot’ların çalıştığı bütün dosyaları açar, değiştirir ve siler.",
    budget: "Maliyetleri görür, çalışma alanının ve kullandığı Bot’ların bütçesini değiştirir.",
    invite: "Yeni kişiye kendisinde olandan fazlasını veremez.",
  },
  switch: {
    makeBots: "{{name}} Bot oluşturabilir",
    files: "{{name}} çalışma klasörünü kullanabilir",
    budget: "{{name}} bütçeleri değiştirebilir",
    invite: "{{name}} kişi davet edebilir",
  },
  changedMeanwhile: "Bu arada biri bunu değiştirdi. Yeniden bakıp öyle değiştir.",
  saveFailed: "Kaydedilemedi. Tekrar dene.",
  close: {
    title: "Hesabı kapat",
    hint: "Her yerde oturumu kapanır ve yeniden giriş yapamaz. Sohbetleri ve Bot’ları, hesabı yeniden açacağın güne kadar durur.",
    own: "Kendi hesabını kapatamazsın. Bunu başka bir sahip yapabilir.",
    reopen: "Hesabı yeniden aç",
    reopenHint: "Eskisi gibi giriş yapar, Bot’larına ve sohbetlerine kavuşur.",
    done: "{{name}} için hesap kapatıldı.",
    undo: "Geri al",
    reopened: "{{name}} için hesap yeniden açıldı.",
    failed: "Hesap değiştirilemedi. Tekrar dene.",
  },
};
