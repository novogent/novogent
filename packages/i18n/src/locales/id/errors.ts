import type { Translated } from "../../translation";

export const errors: Translated = {
  signUpClosed: "Akun baru perlu undangan. Minta tautannya kepada orang yang menyiapkan Novogent.",
  invitationInvalid:
    "Tautan undangan ini tidak berfungsi. Pastikan tautannya tersalin utuh, atau minta yang baru.",
  invitationExpired: "Undangan ini sudah kedaluwarsa. Minta tautan baru.",
  invitationUsed: "Undangan ini sudah dipakai. Minta tautan baru.",
  invitationRevoked: "Undangan ini sudah dibatalkan. Minta tautan baru.",
  ownerCodeInvalid: "Kode penyiapan ini tidak cocok. Pakai kode yang muncul di akhir instalasi.",
  invitationNotPending: "Undangan ini tidak bisa dibatalkan lagi.",
  wrongCredentials: "Email dan kata sandi tidak cocok.",
  emailTaken: "Sudah ada akun dengan email ini. Masuk saja dengan akun itu.",
  passwordTooShort: "Kata sandi ini terlalu pendek.",
  passwordTooLong: "Kata sandi ini terlalu panjang.",
  wrongPassword: "Kata sandi salah.",
  passwordAlreadySet: "Akun ini sudah punya kata sandi. Muat ulang halaman untuk mengubahnya.",
  passkeyCancelled: "Permintaan kunci sandi ditutup. Coba lagi saat Anda siap.",
  passkeyWrongAddress:
    "Kunci sandi berfungsi di alamat utama ruang kerja ini. Buka Novogent di sana atau pakai kata sandi.",
  passkeyExists: "Perangkat ini sudah punya kunci sandi untuk akun ini.",
  passkeyNotRecognized:
    "Kunci sandi ini sudah tidak terdaftar di sini. Masuk dengan kata sandi, lalu tambahkan yang baru.",
  passkeyUnsupported: "Perangkat ini tidak bisa menyimpan kunci sandi. Pakai kata sandi saja.",
  signUpExpired: "Pendaftaran ini terlalu lama dan sudah kedaluwarsa. Mulai lagi dari awal.",
  sessionNotFresh: "Demi keamanan, masuk lagi sebelum menambahkan kunci sandi.",
  forbidden: "Hanya orang yang menyiapkan Novogent yang bisa melakukan ini.",
  unknown: "Terjadi kesalahan. Coba lagi.",
  page: "Halaman ini tidak bisa dibuka.",
  pageUpdated: "Novogent sudah diperbarui. Memuat versi baru…",
  pageRetry: "Muat ulang",
};
