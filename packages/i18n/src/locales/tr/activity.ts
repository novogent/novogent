import type { Catalog } from "../en";

export const activity: Catalog["activity"] = {
  title: "Etkinlik",
  intro: "Botların ne yaptı ve ne zaman yaptı.",
  between: {
    title: "Botlar arasında",
    intro_one: "Botların son bir günde birbirine sordukları.",
    intro_other: "Botların son {{count}} günde birbirine sordukları.",
    empty: "Son günlerde hiçbir Bot diğerine bir şey sormadı.",
    loadFailed: "Botların birbirine sordukları şu an yüklenemiyor.",
    unread: "{{names}} şu an okunamıyor, bu yüzden eksik olabilir.",
    earlier: "Öncekileri göster",
    forCard: "“{{title}}” için",
    answer: "Yanıtlayan: {{name}}",
    why: "Neden yanıt yok",
    line: {
      answered: "{{from}} sordu, {{to}} yanıtladı",
      waiting: "{{from}} sordu, {{to}} henüz yanıtlamadı",
      elsewhere: "{{from}} sordu, {{to}} sonra yanıtladı",
      failed: "{{from}} sordu, {{to}} yanıt vermedi",
      told: "{{from}} yazdı, alıcı: {{to}}",
    },
    note: {
      waiting: "Henüz yanıt yok.",
      elsewhere: "Yanıt sonradan geldi. Şu Bot’un sohbetinde: {{to}}.",
      failed: "Soru yanıtsız kapandı.",
      told: "Yanıt istenmedi.",
    },
  },
};
