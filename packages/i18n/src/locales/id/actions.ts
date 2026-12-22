import type { Translated } from "../../translation";

export const actions: Translated = {
  open: "Yang dilakukan {{name}}",
  openNote_other: "{{count}} hari terakhir",
  title: "Yang dilakukan {{name}}",
  intro:
    "Alat yang dipakai {{name}} beserta waktunya, terbaru di atas. Novogent hanya menyimpan ringkasan singkat, selama {{count}} hari.",
  empty_other: "{{name}} tidak memakai alat apa pun dalam {{count}} hari terakhir.",
  loadFailed: "Saat ini tidak bisa memuat aktivitas {{name}}.",
  error: "Gagal",
  blocked: "Dihentikan sebelum berjalan",
  private: "Di percakapan orang lain",
  earlier: "Tampilkan yang lebih lama",
};
