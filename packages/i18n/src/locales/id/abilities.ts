import type { Translated } from "../../translation";

export const abilities: Translated = {
  title: "Yang bisa dilakukan {{name}}",
  subtitle:
    "Keahlian yang dipelajari {{name}} atau diberikan orang, dan alat yang bisa dipakai. Nonaktifkan yang tidak boleh dipakai.",
  tile: "Kemampuan",
  tileOn_other: "{{count}} aktif",
  tileNone: "Belum ada",
  on_other: "{{count}} aktif",
  skills: {
    title: "Keahlian",
    find: "Cari keahlian",
    noMatch: "Tidak ada yang cocok dengan “{{query}}”.",
    empty:
      "{{name}} belum punya keahlian. {{name}} mencatatnya sambil mempelajari cara kerja yang Anda sukai.",
    loadFailed: "Saat ini tidak bisa memuat keahlian.",
    changeFailed: "Gagal mengubah {{title}}. Coba lagi.",
    sections: {
      learned: "Dipelajari di sini",
      company: "Keahlian bersama",
      installed: "Terinstal",
      builtIn: "Bawaan Hermes",
    },
    origins: {
      learned: "Dipelajari sendiri oleh {{name}}",
      taught: "Diajarkan seseorang kepada {{name}}",
      made: "Ditambahkan ke {{name}}",
      installed: "Diinstal dari luar",
      company: "Dari keahlian bersama",
      builtIn: "Bawaan Hermes",
    },
  },
  changes: {
    title: "Perubahan terbaru",
    footer: "Pilih “Urungkan” untuk mengembalikan keahlian seperti sebelum perubahan itu.",
    created: {
      bot: "Dicatat {{name}}",
      review: "Dicatat {{name}} saat meninjau pekerjaannya",
      person: "Ditambahkan seseorang",
    },
    changed: {
      bot: "Diubah {{name}}",
      review: "Diubah {{name}} saat meninjau pekerjaannya",
      person: "Diubah seseorang",
    },
    removed: {
      bot: "Dihapus {{name}}",
      review: "Disingkirkan {{name}} saat meninjau pekerjaannya",
      person: "Dihapus seseorang",
    },
    restored: {
      bot: "Dikembalikan seperti semula",
      review: "Dikembalikan seperti semula",
      person: "Dikembalikan seseorang",
    },
    undo: "Urungkan",
    undoLabel: "Urungkan perubahan pada {{title}}",
    undone: "{{title}} kembali seperti semula.",
    undoFailed: "Gagal mengurungkan perubahan pada {{title}}. Coba lagi.",
    loadFailed: "Saat ini tidak bisa memuat perubahan terbaru.",
  },
  hub: {
    open: "Cari keahlian lain",
    title: "Cari keahlian",
    subtitle: "Keahlian yang ditulis orang lain, diperiksa Hermes sebelum sampai ke {{name}}.",
    search: "Cari keahlian",
    hint: "Cari menurut pekerjaan yang ingin diselesaikan, misalnya “invoice” atau “media sosial”.",
    searching: "Mencari…",
    searchFailed: "Saat ini tidak bisa mencari. Coba lagi.",
    noMatch: "Tidak ada hasil untuk “{{query}}”.",
    installed: "Sudah terinstal",
    back: "Hasil",
    scanning: "Hermes sedang memeriksa keamanannya…",
    scanFailed: "Saat ini tidak bisa diperiksa. Coba lagi nanti.",
    install: "Instal",
    installing: "Menginstal…",
    installedFor: "Terinstal. {{name}} bisa memakainya mulai pesan berikutnya.",
    installFailed: "Gagal menginstal. Coba lagi.",
    blocked: "Hermes menemukan sesuatu yang berbahaya di dalamnya, jadi tidak bisa diinstal.",
    ownerOnly:
      "Hanya orang yang menyiapkan Novogent yang bisa menginstal keahlian, karena ini menambahkan file buatan orang lain.",
    trust: {
      builtin: "Bawaan Hermes",
      trusted: "Dari sumber tepercaya",
      community: "Ditulis komunitas",
    },
    policy: {
      allow: "Tidak ditemukan risiko.",
      ask: "Ada yang perlu dilihat, tetapi bisa diinstal.",
      block: "Ditemukan sesuatu yang berbahaya. Tidak bisa diinstal.",
    },
    severity: {
      critical: "Kritis",
      high: "Tinggi",
      medium: "Sedang",
      low: "Rendah",
    },
  },
  plugins: {
    title: "Plugin",
    loadFailed: "Saat ini tidak bisa memuat plugin.",
    empty: "Belum ada plugin. Plugin dari katalog Hermes memberi {{name}} alat baru.",
    open: "Cari plugin",
    ownerOnly:
      "Hanya orang yang menyiapkan Novogent yang bisa mengaktifkan atau menonaktifkan plugin, karena plugin menjalankan kodenya sendiri di server.",
    changeFailed: "Gagal mengubah {{plugin}}. Coba lagi.",
    removed: "Sudah dikeluarkan dari katalog Hermes sejak diinstal",
    fromGit: "Diinstal dari alamatnya sendiri, bukan dari katalog",
    store: {
      title: "Cari plugin",
      subtitle:
        "Plugin dari katalog Hermes. Masing-masing menjalankan kodenya sendiri di server dengan akses {{name}}.",
      search: "Cari plugin",
      hint: "Cari menurut pekerjaan yang ingin diselesaikan, misalnya “kalender” atau “invoice”.",
      searching: "Mencari…",
      searchFailed: "Saat ini tidak bisa mencari. Coba lagi.",
      noMatch: "Tidak ada hasil untuk “{{query}}”.",
      installed: "Sudah terinstal",
      back: "Hasil",
      by: "Oleh {{maintainer}}",
      version: "Versi {{version}}",
      adds: "Yang ditambahkan",
      tools_other: "{{count}} alat: {{tools}}",
      hooks_other: "Ikut berperan dalam pekerjaan {{name}} di {{count}} titik",
      keys: "Perlu kunci sendiri ({{keys}}), yang belum bisa ditambahkan lewat Novogent.",
      knownIssues_other: "Hermes mencatat {{count}} masalah yang sudah diketahui.",
      docs: "Baca kegunaannya",
      consent:
        "Saat diinstal, kodenya diunduh, paket yang diperlukan ditambahkan ke Hermes, dan plugin diaktifkan untuk {{name}}. Hermes memeriksanya dulu dan menolak yang berisiko.",
      install: "Instal",
      installing: "Menginstal… Ini bisa memakan waktu beberapa menit.",
      installedFor: "Terinstal. {{name}} bisa memakainya mulai pesan berikutnya.",
      installFailed:
        "Gagal menginstal. Mungkin ditolak Hermes setelah diperiksa, atau unduhannya gagal.",
      tooNew: "Plugin ini perlu Hermes yang lebih baru daripada yang ada di server ini.",
      ownerOnly:
        "Hanya orang yang menyiapkan Novogent yang bisa menginstal plugin, karena plugin menjalankan kode buatan orang lain.",
      tier: {
        official: "Buatan Hermes",
        verified: "Diperiksa Hermes",
        community: "Ditulis komunitas",
      },
    },
  },
  use: {
    title: "Kapan dipakai {{name}}",
    off: "Nonaktif",
    needed: "Saat perlu",
    always: "Selalu",
    offNote: "{{name}} tidak melihatnya.",
    neededNote:
      "{{name}} tahu kapan memakainya, dan membaca selebihnya saat pekerjaan memerlukannya.",
    alwaysNote:
      "{{name}} membaca seluruh isinya di setiap percakapan. Khususkan untuk hal yang berlaku di semua pekerjaan, karena teks panjang membuat setiap balasan lebih mahal.",
  },
  form: {
    new: "Tulis keahlian",
    edit: "Ubah {{title}}",
    forOne: "{{name}} memakainya mulai pesan berikutnya.",
    forAll: "Semua Bot yang memakai keahlian ini membaca yang Anda tulis di sini.",
    name: "Nama",
    nameHint: "Beberapa kata tentang pekerjaan yang dicakup.",
    namePlaceholder: "Penawaran harga",
    savedAs: "Disimpan sebagai {{value}}",
    taken: "Sudah ada keahlian bernama {{title}}. Pilih nama lain.",
    when: "Kapan dipakai",
    whenHint:
      "{{name}} hanya membaca baris ini sampai perlu selebihnya, jadi sebutkan untuk pekerjaan apa.",
    whenPlaceholder: "Pakai setiap kali pelanggan meminta penawaran harga.",
    whenLong:
      "Panjangnya {{used}} karakter, padahal maksimal {{max}}. Pindahkan sisanya ke langkah-langkah di bawah.",
    how: "Yang perlu dikerjakan",
    howHint: "Tulis seperti menjelaskan kepada rekan kerja baru: langkah, aturan, dan satu contoh.",
    howPlaceholder: "1. Mulai dari daftar harga di File…",
    add: "Tambah",
    save: "Simpan",
    discard: "Buang",
    added: "{{name}} bisa memakai {{title}} mulai pesan berikutnya.",
    addedForAll: "Semua Bot bisa memakai {{title}} mulai pesan berikutnya.",
    saved: "{{title}} disimpan.",
    overtaken:
      "Seseorang mengubah ini setelah Anda membukanya. Simpan lagi untuk menggantinya dengan teks Anda, atau buang teks Anda untuk melihat versinya.",
    refused: "Hermes tidak menerimanya: {{reason}}",
    failed: "Gagal menyimpan. Coba lagi.",
  },
  readers: {
    pending: "Menunggu komputer ini menerapkan perubahan",
    localOnly: "Hanya tersedia di komputer asalnya",
    title: "Bot lain yang memakainya",
    loadFailed: "Saat ini tidak bisa memuat daftar Bot yang memakainya.",
    uses: "{{name}} memakai {{title}}",
    other: "Punya versi sendiri dengan nama ini",
    taken:
      "Bot itu punya keahlian sendiri bernama {{title}}, jadi yang ini tidak bisa diaktifkan di sana.",
    newBots: "Bot yang ditambahkan nanti",
    own: "Aktifkan untuk Bot lain agar jadi keahlian bersama. Semua Bot yang memakainya melihat teks dan perubahan yang sama.",
    shared: "Teksnya satu: perubahan sampai ke semua Bot yang memakainya.",
    sharedByOwner:
      "Teksnya satu untuk semua Bot yang memakainya, jadi hanya pemilik ruang kerja ini yang bisa mengubahnya. Anda tetap bisa mengaktifkan atau menonaktifkannya untuk Bot Anda.",
    ownerOnly:
      "Hanya orang yang menyiapkan Novogent yang bisa mengaktifkannya untuk Bot lain, karena ini ditulis orang lain.",
  },
  skill: {
    content: "Isinya",
    files: "Filenya",
    filesNote:
      "File ini ikut terbawa saat Bot lain memakai keahlian ini, dan Bot bisa menjalankan script di dalamnya. Buka salah satu untuk membacanya.",
    fileFailed:
      "Saat ini tidak bisa menampilkan file ini. Mungkin sudah berubah: buka lagi halaman ini.",
    edit: "Ubah",
    remove: "Hapus dari {{name}}",
    removeForAll: "Hapus dari semua Bot",
    removeForAllNote:
      "Agar hanya satu Bot yang berhenti memakainya, nonaktifkan saja untuk Bot itu.",
    removed: "{{title}} dihapus dari {{name}}.",
    removedForAll: "{{title}} dihapus dari semua Bot.",
    removeFailed: "Gagal menghapus {{title}}. Coba lagi.",
    loadFailed: "Saat ini tidak bisa membukanya.",
    gone: "Keahlian ini sudah tidak ada.",
    used_other: "Dipakai {{count}} kali",
    neverUsed: "Belum pernah dipakai",
    locked: "{{name}} menyimpan ini apa adanya dan tidak mengubahnya.",
    technical: "Nama teknis: {{value}}",
    category: "Kategori: {{value}}",
    version: "Versi {{value}}",
    author: "Oleh {{value}}",
    license: "Lisensi: {{value}}",
  },
  tools: {
    title: "Alat",
    loadFailed: "Saat ini tidak bisa memuat alat.",
    empty: "Tidak ada alat untuk ditampilkan.",
    needsSetup: "Layanannya perlu disiapkan dulu",
    setUp: "Siapkan",
    setUpInModels: "Siapkan di Model",
    ownerOnly:
      "Hanya orang yang menyiapkan Novogent yang bisa mengaktifkannya, karena ini menginstal program di server.",
    settingUp: "{{name}} sedang menyiapkan {{tool}}. Ini bisa memakan waktu beberapa menit.",
    changeFailed: "Gagal mengubah {{tool}}. Coba lagi.",
    detail: "{{tool}}: {{toolset}} ({{tools}})",
    groups: {
      work: "Bekerja",
      media: "Gambar dan suara",
      thinking: "Berpikir dan merencanakan",
      company: "Ruang kerja",
      outside: "Layanan luar",
    },
  },
  setup: {
    title: "Siapkan {{tool}}",
    description: "Pilih layanan yang dipakai {{name}} untuk ini, lalu isi yang diperlukan.",
    service: "Layanan",
    loadFailed: "Saat ini tidak bisa memuat layanan.",
    none: "Tidak ada layanan yang bisa dipilih untuk alat ini.",
    onlyElsewhere:
      "Semua layanan untuk ini perlu login yang tidak bisa dilakukan Novogent di sini: {{services}}.",
    elsewhere:
      "Tersedia juga, dengan login yang tidak bisa dilakukan Novogent di sini: {{services}}.",
    state: {
      ready: "Siap dipakai.",
      values: "Perlu kuncinya.",
      install: "Diinstal di server setelah disimpan. Ini bisa memakan waktu beberapa menit.",
    },
    savedPlaceholder: "Tersimpan",
    savedNote: "Tersimpan. Ketik nilai baru untuk menggantinya.",
    whereToGet: "Cara mendapatkannya",
    privacy:
      "Kunci langsung masuk ke pengaturan {{name}} di server dan tidak pernah ditampilkan lagi.",
    turnOn: "Aktifkan {{tool}} untuk {{name}}",
    save: "Simpan",
    saving: "Menyimpan…",
    ownerOnly:
      "Hanya orang yang menyiapkan Novogent yang bisa menghubungkan layanan, karena penggunaan kuncinya bisa menimbulkan biaya.",
    refused: "Hermes tidak menerima salah satu nilainya. Periksa, lalu coba lagi.",
    failed: "Gagal menyiapkan. Coba lagi.",
    stillNeeds: "{{service}} masih perlu kuncinya.",
    ready: "{{tool}} siap dipakai {{name}}.",
  },
  families: {
    web: {
      name: "Web",
      description: "Mencari di web dan membaca halaman",
    },
    browser: {
      name: "Browser",
      description: "Membuka situs dan menjelajahinya",
    },
    terminal: {
      name: "Perintah",
      description: "Menjalankan perintah di server",
    },
    file: {
      name: "File",
      description: "Membaca dan menulis file",
    },
    code_execution: {
      name: "Kode",
      description: "Menjalankan kode yang ditulisnya",
    },
    computer_use: {
      name: "Komputer",
      description: "Memakai layar, mouse, dan keyboard server",
    },
    vision: {
      name: "Melihat gambar",
      description: "Melihat gambar dan tangkapan layar",
    },
    video: {
      name: "Menonton video",
      description: "Menonton video dan menjelaskan isinya",
    },
    image_gen: {
      name: "Membuat gambar",
      description: "Membuat gambar dari deskripsi",
    },
    video_gen: {
      name: "Membuat video",
      description: "Membuat video pendek",
    },
    tts: {
      name: "Berbicara",
      description: "Membacakan balasannya",
    },
    stt: {
      name: "Mendengarkan",
      description: "Memahami pesan suara",
    },
    skills: {
      name: "Keahlian",
      description: "Memakai keahliannya dan mencatat yang baru",
    },
    todo: {
      name: "Rencana",
      description: "Menyusun rencana langkah demi langkah untuk pekerjaan panjang",
    },
    memory: {
      name: "Memori",
      description: "Mengingat hal-hal dari satu chat ke chat lain",
    },
    session_search: {
      name: "Chat sebelumnya",
      description: "Mencari di percakapan sebelumnya",
    },
    context_engine: {
      name: "Percakapan panjang",
      description: "Bantuan tambahan untuk mengingat percakapan panjang",
    },
    clarify: {
      name: "Pertanyaan",
      description: "Bertanya kepada Anda saat ada yang kurang jelas",
    },
    delegation: {
      name: "Asisten",
      description: "Menyerahkan sebagian pekerjaan kepada asisten",
    },
    kanban: {
      name: "Papan",
      description: "Mengambil dan memperbarui tugas di papan",
    },
    cronjob: {
      name: "Rutinitas",
      description: "Menyiapkan dan menjalankan rutinitas",
    },
    connections: {
      name: "Koneksi",
      description: "Memakai layanan dan akun yang Anda hubungkan",
    },
    x_search: {
      name: "Pencarian X",
      description: "Mencari postingan di X",
    },
    discord: {
      name: "Discord",
      description: "Membaca dan bergabung di saluran Discord",
    },
    discord_admin: {
      name: "Admin Discord",
      description: "Mengelola server Discord",
    },
    a2a: {
      name: "Agen lain",
      description: "Berkomunikasi dengan agen AI di luar ruang kerja ini",
    },
    spotify: {
      name: "Spotify",
      description: "Mencari dan memutar musik di Spotify",
    },
  },
};
