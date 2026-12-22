import type { Translated } from "../../translation";

export const security: Translated = {
  title: "Login dan keamanan",
  loadFailed: "Gagal memuat bagian ini. Coba lagi.",
  confirm: {
    title: "Pastikan ini Anda",
    body: "Demi keamanan, masuk lagi sebelum melanjutkan.",
    passkey: "Konfirmasi dengan kunci sandi",
    password: "Kata sandi",
    submit: "Konfirmasi dengan kata sandi",
    working: "Memeriksa…",
  },
  passkeys: {
    title: "Kunci sandi",
    footer:
      "Dengan kunci sandi, Anda masuk memakai sidik jari, wajah, atau PIN perangkat. Kunci ini berfungsi di alamat utama ruang kerja ini.",
    unnamed: "Kunci sandi",
    added: "Ditambahkan {{date}}",
    empty: "Belum ada kunci sandi",
    add: "Tambah kunci sandi",
    adding: "Menunggu kunci sandi Anda…",
    remove: "Hapus",
    lastWayIn:
      "Tambahkan kata sandi atau kunci sandi lain sebelum menghapus satu-satunya kunci sandi Anda.",
    notHere: "Kunci sandi tidak berfungsi di jendela atau alamat ini.",
  },
  password: {
    title: "Kata sandi",
    footer:
      "Pakai kata sandi di tempat yang tidak mendukung kunci sandi, misalnya aplikasi desktop.",
    isSet: "Sudah diatur",
    none: "Belum ada",
    setUp: "Atur kata sandi cadangan",
    change: "Ubah kata sandi",
    current: "Kata sandi saat ini",
    new: "Kata sandi baru",
    save: "Simpan kata sandi",
    saving: "Menyimpan…",
    saved: "Kata sandi disimpan.",
    changed: "Kata sandi diubah. Perangkat Anda yang lain sudah dikeluarkan.",
    cancel: "Batal",
  },
  devices: {
    title: "Perangkat",
    footer:
      "Login di perangkat yang dikeluarkan langsung berakhir, tetapi perangkat itu bisa masuk lagi.",
    thisDevice: "Perangkat ini",
    lastActive: "Aktif {{time}}",
    desktop: "Aplikasi desktop Novogent",
    unknown: "Perangkat tidak dikenal",
    signOut: "Keluarkan",
    signOutOthers: "Keluarkan semua perangkat lain",
  },
};
