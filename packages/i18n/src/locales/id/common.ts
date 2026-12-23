import type { Translated } from "../../translation";

export const common: Translated = {
  retry: "Coba lagi",
  loadFailed: "Sebagian halaman ini gagal dimuat.",
  loading: "Memuat…",
  refreshing: "Memuat ulang halaman…",
  back: "Kembali",
  close: "Tutup",
  fullScreen: "Layar penuh",
  search: "Cari",
  noMatch: "Tidak ada yang cocok dengan “{{query}}”",
  serverDays: "Hari di sini mengikuti waktu server ({{zone}}).",
  colour: {
    system: "Buka pemilih warna",
    label: "Warna kustom, dalam hex atau rgb",
    placeholder: "Kustom, misalnya #0ea5e9",
    invalid: "Tulis warna seperti #0ea5e9 atau rgb(14, 165, 233).",
  },
  time: {
    hour: "Jam",
    minute: "Menit",
    half: "AM atau PM",
  },
  date: {
    previousMonth: "Bulan sebelumnya",
    nextMonth: "Bulan berikutnya",
  },
};
