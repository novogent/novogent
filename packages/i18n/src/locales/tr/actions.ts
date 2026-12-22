import type { Catalog } from "../en";

export const actions: Catalog["actions"] = {
  open: "{{name}} neler yaptı",
  openNote_one: "Son gün",
  openNote_other: "Son {{count}} gün",
  title: "{{name}} neler yaptı",
  intro:
    "{{name}} hangi aracı ne zaman kullandı, en yenisi üstte. Novogent yalnızca kısa bir özeti {{count}} gün saklar.",
  empty_one: "{{name}} son gün hiçbir araç kullanmadı.",
  empty_other: "{{name}} son {{count}} günde hiçbir araç kullanmadı.",
  loadFailed: "{{name}} için kayıtlar şu an yüklenemiyor.",
  error: "Başarısız",
  blocked: "Çalışmadan durduruldu",
  private: "Başka birinin sohbetinde",
  earlier: "Öncekileri göster",
};
