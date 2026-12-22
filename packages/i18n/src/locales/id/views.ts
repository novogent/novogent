import type { Translated } from "../../translation";

export const views: Translated = {
  title: "Tampilan",
  intro:
    "Halaman yang didaftarkan Bot untuk menyajikan satu jenis hasil dengan cara yang selalu sama. Balasan hanya menyimpan datanya sendiri, jadi tetap terlihat seperti saat ditulis meski tampilannya kemudian berubah.",
  rowDetail: "Cara Bot menyajikan hasil yang berulang",
  count_other: "{{count}} tampilan",
  empty:
    "Belum ada tampilan. Minta Bot selalu menyajikan suatu hasil dengan cara tertentu, misalnya hasil iklan per kampanye, dan Bot akan mendaftarkan tampilannya di sini.",
  loadError: "Gagal memuat tampilan.",
  sample: "Dengan data contohnya",
  name: "Nama di balasan",
  fields: "Data yang dibaca",
  by: "Didaftarkan {{name}}",
  changed: "Diubah {{when}}",
  someone: "seseorang",
  remove: "Hapus",
  removed: "{{view}} dihapus. Balasan yang sudah memakainya tetap menampilkannya.",
  removeFailed: "Gagal menghapus tampilan.",
  recentChanges: "Perubahan terbaru pada tampilan",
  ready: {
    title: "Tampilan siap pakai",
    note: "Tambahkan satu, dan semua Bot bisa menyajikan hasilnya dengan tampilan itu.",
    add: "Tambah",
    added: "{{view}} ditambahkan. Semua Bot bisa memakainya sekarang.",
    addFailed: "Gagal menambahkan {{view}}. Coba lagi.",
  },
};
