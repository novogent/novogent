import type { Catalog } from "../en";

export const mail: Catalog["mail"] = {
  title: "E-posta adresi",
  open: "{{name}} için e-posta adresi",
  none: "Henüz yok",
  intro:
    "Bir e-postayı {{name}} adlı Bot’a ilet, üstüne ne istediğini yaz. Cevap aynı yazışmada yalnızca sana gelir. İşi buradan da izlersin.",
  loadError: "E-posta adresi yüklenemedi.",
  notSetUp: {
    title: "{{name}} için henüz e-posta adresi yok",
    body: "Bir sahip, elinizdeki bir posta kutusuyla adres kurabilir.",
  },
  address: {
    copy: "Adresi kopyala",
    copied: "Kopyalandı",
    contact: "Kişilere kaydet",
    looked: "Son bakış: {{when}}",
    soon: "Posta kutusuna bir dakika içinde bakılır.",
    behind: "Posta kutusu: {{mailbox}}",
  },
  mine: {
    counts: "Şu adreslerinden gönderdiğin e-postalar iş başlatır: {{addresses}}",
    none: "E-postaların henüz iş başlatmıyor. Önce yazdığın adresi onayla.",
    open: "E-posta adreslerin",
  },
  trouble: {
    signIn:
      "Posta kutusu artık şifresini kabul etmiyor. Yenisini girene kadar e-postalar orada bekler.",
    unreachable: "Posta kutusuna şu an ulaşılamıyor. E-postalar orada bekler.",
    channel:
      "Bu Bot artık e-postaya mesajlaşma uygulaması olarak cevap veriyor. Orada E-postayı kapat ya da bu adresi kaldır.",
    missing: "Posta kutusunun giriş bilgisi artık yok. Adresi yeniden kur.",
  },
  setUp: {
    title: "Elindeki bir posta kutusunu kullan",
    change: "Posta kutusunu değiştir",
    note: "Bu Bot’a ait bir kutu seç, örneğin onun için yeni açtığın bir kutu. {{name}} yalnızca kendi adresine gelen yeni e-postaları okur, ötekilere dokunmaz.",
    mailbox: "Posta kutusu",
    mailboxHint: "Kutuya giriş yaptığın adres",
    invalid: "Adresin tamamını yaz, örneğin ada@sirket.com.",
    password: "Şifresi",
    passwordHint:
      "Gmail, iCloud, Yahoo ve iki adımlı giriş kullanan çoğu hizmet burada bir uygulama şifresi ister. Onu posta kutusunun güvenlik ayarlarında oluşturursun.",
    imap: "Gelen posta sunucusu (IMAP)",
    smtp: "Giden posta sunucusu (SMTP)",
    serverHint: "E-posta hizmetin ikisini de yardım sayfalarında yazar.",
    other: "Başka bir adrese yazılıyor",
    otherHint:
      "Yalnızca o adrese gelen e-postalar bu kutuya düşüyorsa doldur, örneğin kendi alan adındaki bir yönlendirme adresi. Yoksa boş bırak.",
    submit: "Kur",
    working: "Posta kutusuna giriş yapılıyor. Bir dakika sürebilir.",
    done: "{{name}} artık bir e-posta adresine sahip.",
    failed: "Kurulamadı. Tekrar dene.",
  },
  refused: {
    signIn: "Posta kutusu bu adresi ve şifreyi kabul etmedi.",
    unreachable: "Posta sunucusu cevap vermedi. İki sunucunun adını kontrol et.",
    channel:
      "Bir Bot bu kutuya zaten mesajlaşma uygulaması olarak cevap veriyor. Önce orada E-postayı kapat.",
    missing: "Giriş bilgisi kaydedilemedi. Tekrar dene.",
    receiver:
      "Bu kutu bir e-postayı gerçekte kimin gönderdiğini henüz göstermiyor, bu yüzden bir sahteci Bot’a iş verebilir. Kutuya iki farklı e-posta hizmetinden en az üç e-posta gönder, sonra tekrar dene. Böyle kalırsa başka bir hizmetin kutusunu kullan.",
    taken: "Bu e-postalar zaten başka bir Bot’a gidiyor. Başka bir adres seç.",
  },
  turnOff: {
    action: "Adresi kaldır",
    title: "Adres kaldırılsın mı?",
    body: "{{name}} artık e-posta okumaz ve cevaplamaz, kutunun şifresi buradan silinir. E-postalar kutuda kalır.",
    confirm: "Kaldır",
    done: "Adres kaldırıldı.",
    failed: "Kaldırılamadı. Tekrar dene.",
  },
  others: {
    title: "Başkalarından gelenler",
    note: "Bu e-postalar hiçbir iş başlatmadı ve kimseye cevap gitmedi. 30 gün listede kalırlar.",
    empty: "Başka e-posta gelmedi.",
    loadError: "Diğer e-postalar yüklenemedi.",
    noSubject: "Konu yok",
    reason: {
      unknown: "Bu adresi burada kimse onaylamadı",
      automated: "Bir makine gönderdi, örneğin izin yanıtı",
      unproven: "Göndereni doğrulanamadı",
      rights: "Bu kişi Bot’a iş veremez",
      large: "{{size}} MB sınırından büyük",
      many: "Bu kişiden bir saatte {{count}} e-postadan fazlası geldi",
    },
    add: "Göndereni ekle",
    addTitle: "Bu adres kimin?",
    addNote:
      "{{address}} adresine bir bağlantı gider. Bu kişi onu burada, kendi hesabıyla açınca oradan gelen e-postalar iş başlatır. Bu e-posta işlenmez, yeniden göndermesini iste.",
    person: "Kişi",
    choose: "Bir kişi seç",
    send: "Bağlantıyı gönder",
    sent: "Bağlantı {{address}} adresine yola çıktı.",
    delete: "Sil",
    deleteLabel: "“{{subject}}” e-postasını sil",
    deleted: "Kutunun çöpüne taşındı.",
    onlyHere: "Bu listeden çıkarıldı. E-postanın kendisi hâlâ kutuda.",
    deleteFailed: "Silinemedi. Tekrar dene.",
  },
  my: {
    title: "E-posta adreslerin",
    row: "Bu adreslerden bir Bot’a gönderdiğin e-postalar iş başlatır",
    intro:
      "E-posta adresi olan bir Bot, ona ilettiğin e-postalar üzerinde çalışır. Bir e-postayı yalnızca burada onayladığın bir adresten gelirse senin sayar. İçindekiler sohbetinde kalır. Göndereni ve konusu 90 gün saklanır, böylece aynı yazışmadaki sonraki e-postan o sohbette sürer.",
    loadError: "Adreslerin yüklenemedi.",
    empty: "Henüz bir adres onaylamadın.",
    confirmed: "Onaylandı",
    waiting: "Bağlantıyı açmanı bekliyor",
    remove: "Kaldır",
    removeLabel: "{{address}} adresini kaldır",
    removed: "{{address}} artık iş başlatmaz.",
    removeFailed: "Kaldırılamadı. Tekrar dene.",
    label: "Adres ekle",
    hint: "Bir gün geçerli bir bağlantı e-postayla gelir.",
    add: "Bağlantıyı gönder",
    sent: "Bağlantı {{address}} adresine yola çıktı.",
    again: "Yeniden gönder",
    confirmTitle: "Adresini onayla",
    confirmBody:
      "Bu bağlantının gönderildiği adresten gelen e-postalar senin adına iş başlatır. Yalnızca bağlantıyı sen istediysen ya da bir sahip senin için gönderdiyse onayla.",
    confirm: "Onayla",
    done: "{{address}} adresinden gelen e-postalar artık iş başlatır.",
    expired:
      "Bu bağlantı eski, daha önce kullanılmış ya da başka birinin hesabına gönderilmiş. Aşağıdan yenisini iste.",
    confirmFailed: "Onaylanamadı. Tekrar dene.",
  },
  link: {
    noMailbox:
      "Yazabildiğin hiçbir Bot’un e-posta adresi yok, bu yüzden bağlantıyı gönderecek bir kutu da yok.",
    tooMany:
      "Şimdilik adres ya da bağlantı sayısı doldu. Bir saat sonra tekrar dene ya da birini kaldır.",
    taken: "Bu adres zaten bir hesap için onaylı.",
    unsent: "E-posta gönderilemedi. Adresi kontrol edip tekrar dene.",
    failed: "Bağlantı gönderilemedi. Tekrar dene.",
  },
  notice: {
    list: "Senin adına gelen e-postalar",
    title: {
      unproven: "Senin adına bir e-posta geldi ve doğrulanamadı",
      unknown: "Senin adına gelen bir e-posta iş başlatmadı",
      automated: "Senin adına gelen otomatik bir e-posta iş başlatmadı",
      rights: "{{name}} adlı Bot’a e-postayla iş veremezsin",
      large: "E-postan {{name}} için fazla büyüktü",
      many: "{{name}} adlı Bot’a bir saatte çok e-posta gönderdin",
      read: "{{name}} e-postanı okuyamadı",
      work: "{{name}} e-postandaki işi bitiremedi",
      unsent: "{{name}} cevap yazdı ama e-posta ulaşmamış olabilir",
    },
    body: {
      unproven:
        "Hiçbir iş başlamadı ve kimseye cevap gitmedi. Sen gönderdiysen {{name}} adlı Bot’un adresini Kime alanına yazıp yeniden gönder. Adres zaten oradaysa e-posta hizmetin bunun senden geldiğini kanıtlamadı, başka bir adresinden yaz. Sen göndermediysen biri adresini kullandı.",
      unknown: "Onayladığın bir adresten yeniden gönder.",
      automated:
        "Kendin yazmadıysan yapacak bir şey yok. Yazdıysan yeni bir e-posta olarak yeniden gönder.",
      rights: "Bir sahipten bu Bot’a iş verme hakkını iste, sonra yeniden gönder.",
      large:
        "En çok {{size}} MB büyüklüğünde e-posta alınır. Daha küçük dosyalarla gönder ya da dosyaları sohbete ekle.",
      many: "Bu e-posta saatte {{count}} sınırını aştı ve işlenmedi. Daha sonra yeniden gönder.",
      read: "E-posta artık kutuda değil ya da göndereni yeniden doğrulanamadı. Bir kez daha gönder.",
      work: "Nereye kadar geldiğini görmek için sohbeti aç ya da e-postayı yeniden gönder.",
      unsent: "Cevap ikinci kez gönderilmedi. Sohbette okuyabilirsin.",
    },
    line: "“{{subject}}”, {{address}} adresine, {{when}}",
    seen: "Tamam",
    seenFailed: "Kaldırılamadı. Tekrar dene.",
  },
  chat: {
    line: "{{name}} e-posta gönderdi: {{subject}}",
    noSubject: "{{name}} e-posta gönderdi",
    files: "Yanında: {{files}}",
  },
  letter: {
    answer: "{{name}} bunu Novogent'te cevapladı. Konuşmanın tamamı: {{url}}",
    confirmSubject: "Novogent için e-posta adresini onayla",
    confirm:
      "Merhaba,\n\n{{address}} adresini onaylarsan oradan {{name}} adlı Bot’a e-posta iletebilir, cevabını yine burada alabilirsin.\n\nBu bağlantıyı kendi Novogent hesabınla giriş yapmışken aç. Bir gün geçerli:\n{{url}}\n\nBunun ne olduğunu bilmiyorsan hiçbir şey yapma.",
  },
};
