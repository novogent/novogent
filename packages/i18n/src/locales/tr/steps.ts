import type { Catalog } from "../en";

export const steps: Catalog["steps"] = {
  command: {
    running: "Komut çalıştırıyor",
    done: "Komut çalıştırdı",
    failed: "Komut tamamlanmadı",
  },
  read: { running: "Okuyor", done: "Okudu", failed: "Okuyamadı" },
  write: { running: "Yazıyor", done: "Yazdı", failed: "Yazamadı" },
  edit: { running: "Düzenliyor", done: "Düzenledi", failed: "Düzenleyemedi" },
  searchFiles: {
    running: "Dosyalarda arıyor",
    done: "Dosyalarda aradı",
    failed: "Dosya araması tamamlanmadı",
  },
  webSearch: { running: "Web’de arıyor", done: "Web’de aradı", failed: "Web araması tamamlanmadı" },
  webRead: {
    running: "Bir sayfayı okuyor",
    done: "Bir sayfayı okudu",
    failed: "Sayfayı okuyamadı",
  },
  browser: {
    running: "Tarayıcıyı kullanıyor",
    done: "Tarayıcıyı kullandı",
    failed: "Tarayıcı işi tamamlanmadı",
  },
  look: { running: "Bir resme bakıyor", done: "Bir resme baktı", failed: "Resme bakamadı" },
  image: { running: "Resim yapıyor", done: "Resim yaptı", failed: "Resmi yapamadı" },
  helpers: {
    running: "Yardımcı gönderiyor",
    done: "Yardımcı gönderdi",
    failed: "Yardımcı gönderemedi",
  },
  plan: { running: "Plan yapıyor", done: "Planı güncelledi", failed: "Planı güncelleyemedi" },
  ask: { running: "Sana soruyor", done: "Sana sordu", failed: "Sana soramadı" },
  memory: { running: "Aklına yazıyor", done: "Aklına yazdı", failed: "Aklına yazamadı" },
  knowHow: {
    running: "Nasıl yapılacağına bakıyor",
    done: "Nasıl yapılacağına baktı",
    failed: "Bakamadı",
  },
  skill: {
    running: "Nasıl yapılacağını not alıyor",
    done: "Nasıl yapılacağını not aldı",
    failed: "Not alamadı",
  },
  code: { running: "Kod çalıştırıyor", done: "Kod çalıştırdı", failed: "Kod tamamlanmadı" },
  chats: {
    running: "Eski sohbetlerde arıyor",
    done: "Eski sohbetlerde aradı",
    failed: "Sohbet araması tamamlanmadı",
  },
  routine: { running: "Rutin kuruyor", done: "Rutin kurdu", failed: "Rutini kuramadı" },
  board: {
    running: "Panoyu güncelliyor",
    done: "Panoyu güncelledi",
    failed: "Panoyu güncelleyemedi",
  },
  audio: { running: "Ses kaydediyor", done: "Ses kaydetti", failed: "Ses kaydedemedi" },
  message: { running: "Mesaj gönderiyor", done: "Mesaj gönderdi", failed: "Mesaj gönderilmedi" },
  findTool: { running: "Araç arıyor", done: "Bir araç buldu", failed: "Araç bulamadı" },
  computer: {
    running: "Bilgisayarı kullanıyor",
    done: "Bilgisayarı kullandı",
    failed: "Bilgisayar yanıt vermedi",
  },
  connect: {
    running: "Bir bağlantıya bakıyor",
    done: "Bir bağlantıya baktı",
    failed: "Bağlantıya bakamadı",
  },
  takeover: {
    running: "Devralmanı istiyor",
    done: "Devralmanı istedi",
    failed: "Devralmanı isteyemedi",
  },
  review: {
    running: "İncelemeni istiyor",
    done: "İncelemeni istedi",
    failed: "İncelemeni isteyemedi",
  },
  secret: {
    running: "Bir anahtar ya da parola istiyor",
    done: "Bir anahtar ya da parola istedi",
    failed: "Anahtarı ya da parolayı isteyemedi",
  },
  scan: {
    running: "Bir kodun taranmasını istiyor",
    done: "Bir kodun taranmasını istedi",
    failed: "Kodun taranmasını isteyemedi",
  },
  settings: {
    running: "Ayar öneriyor",
    done: "Ayar önerdi",
    failed: "Ayarları öneremedi",
  },
  share: {
    running: "Başkaları da bilsin mi diye soruyor",
    done: "Başkaları da bilsin mi diye sordu",
    failed: "Başkaları da bilsin mi diye soramadı",
  },
  checkReply: {
    running: "Yanıtın nasıl göründüğüne bakıyor",
    done: "Yanıtın nasıl göründüğüne baktı",
    failed: "Yanıtın nasıl göründüğüne bakamadı",
  },
  workspace: {
    running: "Çalışma alanında işlem yapıyor",
    done: "Çalışma alanında işlem yaptı",
    failed: "Çalışma alanında işlem yapamadı",
  },
  newBot: {
    running: "Bir Bot kuruyor",
    done: "Bir Bot kurdu",
    failed: "Bot’u kuramadı",
  },
  decision: {
    running: "Bir kararı kaydediyor",
    done: "Bir kararı kaydetti",
    failed: "Kararı kaydedemedi",
  },
  bring: {
    running: "Sana getiriyor",
    done: "Sana getirdi",
    failed: "Sana getiremedi",
  },
  precedent: {
    running: "Önceki kararlara bakıyor",
    done: "Önceki kararlara baktı",
    failed: "Önceki kararlara bakamadı",
  },
  goal: {
    running: "Bir hedefi güncelliyor",
    done: "Bir hedefi güncelledi",
    failed: "Hedefi güncelleyemedi",
  },
  report: {
    running: "Rapor yayımlıyor",
    done: "Rapor yayımladı",
    failed: "Raporu yayımlayamadı",
  },
  react: {
    running: "Bir mesaja tepki veriyor",
    done: "Bir mesaja tepki verdi",
    failed: "Mesaja tepki veremedi",
  },
  video: {
    running: "Video hazırlıyor",
    done: "Video hazırladı",
    failed: "Videoyu hazırlayamadı",
  },
  other: { running: "Çalışıyor", done: "Üzerinde çalıştı", failed: "Tamamlanmadı" },
};
