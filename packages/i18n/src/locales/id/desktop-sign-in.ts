import type { Translated } from "../../translation";

export const desktopSignIn: Translated = {
  withBrowser: "Masuk lewat browser",
  withBrowserHint: "Browser bisa memakai kunci sandi Anda.",
  starting: "Membuka browser…",
  waitingTitle: "Lanjutkan di browser",
  waitingBody:
    "Masuk di sana dan setujui kode ini. Setelah itu, Anda otomatis masuk di jendela ini.",
  code: "Kode",
  openAgain: "Buka browser lagi",
  cancel: "Batal",
  denied: "Permintaan login ditolak di browser.",
  expired: "Kode kedaluwarsa sebelum disetujui.",
  failed: "Gagal memulai login. Periksa koneksi, lalu coba lagi.",
  tryAgain: "Coba lagi",
  approval: {
    title: "Masuk ke aplikasi desktop",
    signInFirst: "Masuk di sini dulu. Setelah itu, setujui kode yang tampil di aplikasi desktop.",
    body: "Aplikasi desktop Novogent meminta masuk sebagai {{name}}. Setujui hanya jika aplikasi desktop Anda sedang menampilkan kode yang sama.",
    approve: "Setujui",
    deny: "Tolak",
    working: "Menyimpan…",
    approved: "Aplikasi desktop sudah masuk. Halaman ini bisa ditutup.",
    denied: "Ditolak. Aplikasi desktop tidak jadi masuk.",
    invalid: "Kode ini tidak berlaku. Mulai lagi di aplikasi desktop.",
    expired: "Kode ini sudah kedaluwarsa. Mulai lagi di aplikasi desktop.",
    used: "Kode ini sudah dipakai. Mulai lagi di aplikasi desktop jika perlu.",
    enterCode: "Kode dari aplikasi desktop",
    continue: "Lanjut",
    loadFailed: "Gagal memeriksa kode. Coba lagi.",
  },
};
