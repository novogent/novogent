import type { Catalog } from "../en";

export const meetings: Catalog["meetings"] = {
  guest: "Not tutucu ({{company}})",
  notice:
    "Merhaba, ben bir yapay zekâ asistanıyım ({{company}}) ve bu görüşmede benden isteyen kişi için not alıyorum. Google altyazılarını okurum, ses ya da görüntü kaydetmem. Not alınmasını istemiyorsanız beni görüşmeden çıkarabilirsiniz.",
  title: "Toplantı notları",
  untitled: "Google Meet görüşmesi",
  intro:
    "{{name}} başlattığın ya da davet edildiğin bir Google Meet görüşmesine katılsın. Sonrasında özet, kararlar ve görevler burada olur.",
  loadError: "Toplantıların yüklenemedi.",
  setUp: {
    title: "{{name}} görüşmelere hazırlansın",
    body: "{{name}} için Hermes Agent’ın Google Meet eklentisi ve ayrı bir tarayıcı gerekiyor. İndirme birkaç dakika sürer ve ücretsizdir.",
    action: "Kur",
    working: "Görüşmelere hazırlanıyor. Birkaç dakika sürer, bu sayfadan çıkabilirsin.",
    failed:
      "Kurulum tamamlanmadı. Sunucunun bağlantısını ve boş alanını kontrol edip yeniden dene.",
    failedStart: "Kurulum başlatılamadı.",
    owner: "Bunu önce bir sahibin kurması gerekiyor. Bu sayfada tek dokunuş yeter.",
  },
  unfit: {
    title: "{{name}} burada görüşmelere katılamıyor",
    body: "Bilgisayarı ya da oradaki Google Meet eklentisinin sürümü buna uygun değil. Bir Novogent güncellemesi bunu düzeltebilir.",
  },
  away: "{{name}} için kullanılan bilgisayar şu anda yanıt vermiyor, bu yüzden bir görüşmeye katılamaz.",
  noRight:
    "Notlarını burada okuyabilirsin. {{name}} bir görüşmeye katılsın istiyorsan ona iş verme iznin olmalı.",
  start: {
    title: "Bir görüşmede not aldır",
    link: "Google Meet bağlantısı",
    linkHint: "Aynı anda tek görüşme, örneğin meet.google.com/abc-defg-hij",
    language: "Görüşmede konuşulan dil",
    action: "Not al",
    failed: "{{name}} görüşmeye gönderilemedi. Yeniden dene.",
    refused: {
      link: "Bu bir Google Meet görüşmesinin bağlantısı değil. Bağlantıyı davetten ya da görüşmenin içinden kopyala.",
      busy: "Bir Bot zaten buradan biri için bir görüşmede. Aynı anda yalnızca bir görüşmede not alınır.",
      held: "{{name}} duraklatılmış ya da bu ayki bütçesi dolmuş.",
      notReady: "{{name}} henüz görüşmelere hazır değil. Birazdan bu sayfaya yeniden bak.",
    },
  },
  upcoming: {
    title: "Takviminden",
    footer: "Önümüzdeki 24 saatteki görüşmeler. Birini seç, sonra Not al’a bas.",
    none: "Önümüzdeki 24 saatte Google Meet görüşmesi yok.",
    failed: "Takvimin okunamadı.",
    connect: "Google Takvim’ini bağla",
    connectNote: "O zaman bağlantı yapıştırmak yerine görüşmeyi buradan seçersin.",
  },
  facts: {
    title: "Başlamadan önce",
    notice:
      "{{name}} önce görüşmenin sohbetine not aldığını yazar. Yazamazsa ayrılır ve not almaz.",
    enters:
      "Not aldığını söyleyen bir adla katılır ve görüşmedeki birinin onu içeri alması gerekir. Kapıda {{minutes}} dakika bekledikten sonra ayrılır.",
    server:
      "Google Meet, veri merkezindeki bir sunucuyu geri çevirebilir. Böyle olursa burada görürsün.",
    source:
      "Notlar Google’ın kendi altyazılarından gelir, bu yüzden bir ad ya da sayı yanlış olabilir. Ses ve görüntü kaydedilmez.",
    kept: "Görüşmede söylenenler {{days}} gün boyunca yalnızca senin için saklanır, sonra silinir. {{name}} için kullanılan yapay zekâ hizmeti notları yazmak üzere onları bir kez okur.",
  },
  list: {
    title: "Görüşmelerin",
    footer:
      "Bunları yalnızca sen görürsün. Notlar sen silene ya da Bot kalıcı olarak silinene kadar kalır.",
    empty: "Henüz görüşme yok.",
  },
  stage: {
    starting: "Görüşmeye katılıyor",
    waiting: "İçeri alınmayı bekliyor",
    joined: "Görüşmedekilere haber veriyor",
    noting: "Not alıyor",
    notingFor_one: "{{count}} dakikadır not alıyor",
    notingFor_other: "{{count}} dakikadır not alıyor",
    writing: "Notlar yazılıyor",
    done: "Notlar hazır",
    failed: "Notlar yazılamadı",
    empty: "Kimse konuşmadı, bu yüzden not yok",
    ended: "Bitti",
  },
  hint: {
    waiting: "Onu görüşmenin içinden kabul et. Oradaki adı not aldığını söyler.",
    captions: "Google altyazıları açılmadı, bu yüzden henüz bir şey yazılmıyor.",
    language: "Google altyazıları seçtiğinden başka bir dilde kaldı.",
  },
  reason: {
    nobody: "{{minutes}} dakika içinde kimse içeri almadığı için {{name}} ayrıldı.",
    refused:
      "Google Meet ya da toplantı sahibi {{name}} için girişi reddetti. Kullanılan bilgisayar veri merkezindeki bir sunucuysa bu olabilir.",
    notice: "{{name}} görüşmenin sohbetine yazamadı, bu yüzden not almadan ayrıldı.",
    over: "Herkes görüşmeden ayrıldı.",
    left: "{{name}} görüşme bitmeden ayrıldı.",
    removed: "Biri {{name}} adlı katılımcıyı görüşmeden çıkardı.",
    long: "{{name}} bir görüşmede en fazla {{hours}} saat kalır ve bu süre dolunca ayrıldı.",
    unfit:
      "Google Meet eklentisi değişti ve {{name}} artık kendini duyuramıyor. Görüşmeye katılmadı.",
    failed: "Görüşmeyle bağlantı koptu.",
  },
  trouble: {
    held: "{{name}} duraklatılmış ya da bu ayki bütçesi dolmuş. Söylenenler saklandı, yeniden deneyebilirsin.",
    signedOut:
      "{{name}} için kullanılan yapay zekâ hizmetinde bunun için oturum açılmamış. Söylenenler saklandı, yeniden deneyebilirsin.",
    model: "{{name}} için kullanılan yapay zekâ hizmeti işe yarar bir yanıt vermedi. Yeniden dene.",
    interrupted: "{{name}} için kullanılan bilgisayar yanıt vermedi. Yeniden dene.",
  },
  leave: "Şimdi ayrıl",
  leaveFailed: "{{name}} isteğini almadı. Görüşmede kalırsa onu kendin çıkar.",
  open: "Notları aç",
  close: "Kapat",
  again: "Notları yaz",
  againFailed: "Yazma başlatılamadı. Yeniden dene.",
  loadOne: "Bu görüşme yüklenemedi.",
  gone: "Bu görüşme artık burada değil.",
  summary: "Özet",
  decisions: "Kararlar",
  tasks: {
    title: "Görevler",
    footer: "Panodaki bir kartı orada çalışan herkes görür. Kartta görevi kimin üstlendiği yazar.",
    nobody: "Kimsenin adı geçmedi",
    outside: "{{who}}, bu çalışma alanında değil",
    add: "Kart ekle",
    added: "Panoda",
    all_one: "{{count}} kart ekle",
    all_other: "{{count}} kart ekle",
    failed: "Kart eklenemedi. Yeniden dene.",
  },
  card: {
    who: "Üstlenen: {{name}}",
    when: "Ne zaman: {{when}}",
    from: "Bir görüşmenin notlarından: {{title}}",
  },
  words: {
    title: "Söylenenler",
    footer:
      "{{date}} tarihine kadar yalnızca senin için saklanır. Ondan önce alınmış bir yedekte kalmaya devam eder.",
    forget: "Söylenenleri sil",
    ask: "Söylenenler silinsin mi?",
    body: "Notlar kalır. Bundan sonra yeniden yazılamazlar.",
    failed: "Söylenenler silinemedi.",
  },
  delete: {
    action: "Bu görüşmeyi sil",
    ask: "Bu görüşme silinsin mi?",
    body: "Notları ve söylenenler kalıcı olarak silinir. Eklediğin kartlar kalır.",
    failed: "Görüşme silinemedi.",
    done: "Görüşme silindi",
  },
};
