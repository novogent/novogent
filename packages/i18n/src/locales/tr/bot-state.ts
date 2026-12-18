import type { Catalog } from "../en";

export const botState: Catalog["botState"] = {
  idle: "Boşta",
  thinking: "Düşünüyor",
  working: "Çalışıyor",
  waiting: "Seni bekliyor",
  done: "Bitti",
  listening: "Dinliyor",
  error: "Bir sorun var",
  offline: "Çevrimdışı",
};
