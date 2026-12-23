import type { Translated } from "../../translation";

export const settings: Translated = {
  title: "Pengaturan",
  loadError: "Saat ini tidak bisa terhubung ke server. Pastikan server berjalan, lalu coba lagi.",
  hermesOffline:
    "Saat ini tidak bisa terhubung ke Hermes. Pastikan Hermes berjalan, lalu coba lagi.",
  repair: {
    intro:
      "Perbaikan akan mencari Hermes lagi, memperbarui layanan gateway-nya, dan memeriksa koneksi. Data ruang kerja tidak berubah.",
    start: "Perbaiki koneksi",
    running: "Memperbaiki…",
    reason: "Pesan dari Hermes",
    done: "Sudah diperbaiki. Novogent kembali terhubung ke Hermes.",
    restarting: "Sudah diperbaiki. Novogent sedang dimulai ulang agar perbaikannya berlaku…",
    notDone:
      "Novogent masih belum bisa terhubung ke Hermes. Penyebabnya ada di langkah-langkah terakhir di atas.",
    failed: "Perbaikan berhenti sebelum selesai. Coba lagi.",
    notInstalled: "Server ini tidak berjalan dari instalasi yang bisa diperbaiki Novogent.",
  },
  readOnly: "Hanya orang yang menyiapkan Novogent yang bisa mengubah ini.",
  mainBot: {
    fallback: "Bot utama Anda",
  },
  sections: {
    label: "Bagian pengaturan",
    setup: "Penyiapan",
    account: "Akun",
    company: "Ruang kerja",
    models: "Model",
    notifications: "Notifikasi",
    security: "Keamanan",
    remoteAccess: "Akses jarak jauh",
    backups: "Cadangan",
    memory: "Memori",
    server: "Server",
    about: "Tentang",
  },
  frame: {
    person: "{{name}}, {{title}}",
    line: "{{company}} · {{person}}",
  },
  index: {
    titleEmail: "{{title}} · {{email}}",
    companyAndBots: "Ruang kerja dan Bot",
    access: "Akses dan keamanan",
    services_other: "{{count}} layanan",
    quiet: "Jam tenang {{start}}–{{end}}",
    devices_other: "{{count}} perangkat",
    version: "Versi {{version}}",
    serverHealthy: "Berjalan lancar",
    serverDegraded: "Perlu perhatian",
    serverUnreachable: "Tidak bisa terhubung ke Hermes",
  },
  account: {
    title: "Akun",
    intro: "Nama dan foto ini terlihat oleh orang-orang di ruang kerja ini.",
  },
  company: {
    title: "Ruang kerja",
    intro: "Nama, warna, dan logo ini sama untuk semua orang di ruang kerja ini.",
    name: "Nama",
    nameHint: "Muncul di samping ikon ruang kerja, di menu, dan di halaman Ruang kerja.",
    nameFailed: "Gagal menyimpan nama. Coba lagi.",
    saveName: "Simpan nama",
    timeZone: "Zona waktu",
    timeZoneNote:
      "Rutinitas baru dan laporan mingguan mengikuti zona waktu ini. Rutinitas yang sudah ada tetap memakai zona waktunya sendiri.",
    timeZoneFailed: "Gagal menyimpan zona waktu. Coba lagi.",
    contents: "Di ruang kerja ini",
    teams: "Tim",
    budget: "Anggaran",
    monthlyLimit: "Batas bulanan",
    noLimit: "Tidak ada",
    spent: "Terpakai bulan ini",
    spentShare: "{{spent}} · {{share}}%",
  },
  rows: {
    models: "Model",
    modelsNone: "Belum ada",
    bots: "Bot",
    people: "Orang",
    transfer: "Pindahkan dan serahkan",
    server: "Server",
    remoteAccess: "Akses jarak jauh",
    backups: "Cadangan",
    backupsOn: "Aktif",
    backupsOff: "Nonaktif",
    security: "Login dan keamanan",
    changes: "Riwayat perubahan",
    about: "Tentang",
  },
  chat: {
    title: "Chat",
    steps: "Tampilkan langkah saat Bot bekerja",
    stepsNote: "Jika nonaktif, hanya langkah terakhir yang terlihat. Ketuk untuk melihat semuanya.",
    lookout: "Catatan samping saat Bot bekerja",
    lookoutNote:
      "Setelah Bot menyelesaikan pekerjaan yang agak panjang untuk Anda, chat diperiksa sekilas. Jika ada satu hal yang sayang dilewatkan, hal itu ditunjukkan sebagai catatan. Pemeriksaan ini memakai model Bot itu sendiri.",
  },
  appearance: {
    title: "Penampilan",
    theme: "Tema",
    system: "Sistem",
    light: "Terang",
    dark: "Gelap",
    sample: "A",
    textSize: "Ukuran teks",
    small: "Teks kecil",
    default: "Ukuran teks default",
    large: "Teks besar",
    larger: "Teks lebih besar",
    largest: "Teks terbesar",
    note: "Tersimpan di akun Anda, jadi tampil sama di setiap perangkat tempat Anda masuk.",
    companyColour: "Warna ruang kerja",
    companyColourNote:
      "Ikon di bagian atas menu memakai warna ini untuk semua orang. Pilih warna yang memudahkan Anda membedakan ruang kerja.",
    companyColourFailed: "Gagal mengubah warna. Coba lagi.",
    companyLogo: "Logo ruang kerja",
    companyLogoNote:
      "Semua orang melihat logo ini di sisi kiri layar lebar, di tab browser, dan di daftar ruang kerja pada aplikasi desktop.",
    companyLogoFailed: "Gagal mengubah logo. Coba lagi.",
  },
  picture: {
    choose: "Pilih gambar",
    change: "Ubah",
    remove: "Hapus",
    unreadable:
      "Novogent tidak bisa membaca file itu sebagai gambar. Pilih file PNG, JPEG, WebP, atau SVG.",
  },
  profile: {
    title: "Profil",
    picture: "Foto Anda",
    pictureNote: "Semua orang di ruang kerja ini melihatnya di samping nama Anda.",
    pictureFailed: "Gagal mengubah foto. Coba lagi.",
    name: "Nama",
    nameHint: "Nama yang dilihat orang di ruang kerja ini.",
    nameEmpty: "Tulis nama.",
    nameFailed: "Gagal mengubah nama. Coba lagi.",
    save: "Simpan",
    email: "Email",
  },
  language: {
    title: "Bahasa",
    beta: "{{name}} (beta)",
  },
  timeZone: {
    title: "Zona waktu",
    note: "Jam ditampilkan dan diatur menurut zona waktu ini.",
    device: "Otomatis ({{zone}})",
    server: "Waktu server",
    company: "Waktu ruang kerja",
  },
  signOut: "Keluar",
  signingOut: "Sedang keluar…",
  signOutFailed: "Gagal keluar. Periksa koneksi, lalu coba lagi.",
  backups: {
    title: "Cadangan",
    intro:
      "Sesuai jadwal Anda, Novogent mencadangkan data, akun, folder kerja, dan memori ruang kerja. Bot, percakapan, dan rutinitas di setiap komputer yang terhubung juga ikut dicadangkan.",
    unavailable:
      "Server ini berjalan tanpa folder instalasi, jadi tidak membuat cadangan. Cadangkan folder data di tempat server ini berjalan.",
    unavailableRestore:
      "Untuk kembali ke keadaan sebelumnya, hentikan container, pulihkan volume datanya dari cadangan milik platform yang menjalankannya (Docker, Coolify), lalu jalankan lagi.",
    off: {
      title: "Cadangkan ruang kerja secara terjadwal",
      body: "Setiap cadangan dienkripsi dengan kunci pemulihan yang hanya Anda simpan. Tanpa kunci itu, tidak ada yang bisa membukanya, termasuk Novogent.",
      start: "Aktifkan cadangan",
    },
    key: {
      title: "Kunci pemulihan Anda",
      body: "Simpan di pengelola kata sandi, atau cetak dan simpan di tempat aman. Kunci ini membuka semua cadangan yang dibuat mulai sekarang. Novogent tidak menyimpannya dan tidak bisa menampilkannya lagi.",
      replacing:
        "Cadangan yang dibuat sebelumnya tetap hanya bisa dibuka dengan kunci lama. Simpan kunci lama sampai semua cadangan itu terhapus.",
      copy: "Salin",
      copied: "Disalin",
      save: "Simpan sebagai file",
      fileName: "novogent-kunci-pemulihan.txt",
      fileText:
        "# Kunci pemulihan Novogent\n# Membuka cadangan yang dibuat dengannya: novogent restore --key-file <file ini>, atau age -d -i <file ini>.\n{{key}}\n",
      saved: "Kunci pemulihan sudah saya simpan",
      turnOn: "Aktifkan cadangan",
      useNew: "Pakai kunci baru",
      failed: "Gagal membuat kunci. Coba lagi.",
    },
    status: {
      title: "Status",
      last: "Cadangan terakhir",
      never: "Belum ada",
      next: "Cadangan berikutnya",
      soon: "Beberapa menit lagi",
      running: "Mencadangkan",
      now: "Cadangkan sekarang",
      failed: "Pencadangan terakhir gagal",
    },
    steps: {
      hermes: "Mencadangkan Bot",
      database: "Mencadangkan data Novogent",
      memory: "Mencadangkan memori",
      archive: "Mengenkripsi cadangan",
      folder: "Menyalin ke folder",
      s3: "Mengunggah ke penyimpanan",
    },
    problems: {
      off: "Cadangan belum punya kunci pemulihan.",
      notInstalled: "Server ini tidak membuat cadangan.",
      busy: "Pencadangan atau pemulihan lain sedang berjalan. Coba lagi setelah selesai.",
      hermes: "Hermes gagal mencadangkan datanya. Pastikan Hermes berjalan, lalu coba lagi.",
      database: "Data Novogent tidak bisa dibaca.",
      archive: "Gagal menulis cadangan. Periksa sisa ruang disk di server.",
    },
    missingMachines:
      "Cadangan terakhir tidak memuat data dari satu atau beberapa komputer yang ditautkan. Hubungkan lagi komputer itu dan buat cadangan baru sebelum memulihkan ruang kerja.",
    missingMemory:
      "Database memori tidak ada di cadangan terakhir karena layanan memori tidak berjalan. Lihat statusnya di Pengaturan > Memori.",
    missingHermesFiles:
      "Hermes melewatkan beberapa file dari cadangan terakhir. Selebihnya sudah masuk.",
    folderFailed: "Cadangan terakhir gagal disalin ke folder.",
    s3Failed: "Cadangan terakhir gagal diunggah ke penyimpanan.",
    kept: {
      title: "Di server",
      footer: "Ada di {{location}} di server. Setiap tempat menyimpan {{count}} cadangan terbaru.",
      incomplete: "Cadangan tidak lengkap",
      memory: "termasuk memori",
      beforeRestore: "dibuat sebelum pemulihan",
      download: "Unduh cadangan {{date}}",
      none: "Cadangan pertama muncul di sini setelah selesai.",
    },
    schedule: {
      title: "Jadwal",
      shortcuts: "Pintasan",
      nightly: "Setiap malam pukul 04.00",
      sixHours: "Setiap 6 jam",
      hourly: "Setiap jam",
      weekly: "Setiap hari Minggu pukul 04.00",
      label: "Ekspresi cron",
      hint: "Menit, jam, tanggal, bulan, dan hari dalam minggu, menurut jam server ({{zone}}).",
      next: "Berikutnya: {{runs}}.",
      invalid:
        "Jadwal ini tidak akan pernah berjalan. Tulis lima nilai, misalnya 0 4 * * * untuk setiap malam pukul 04.00.",
      save: "Simpan",
      footer:
        "Cadangan yang terlewat saat server mati akan dibuat begitu server menyala lagi. Pakai “Cadangkan sekarang” untuk membuatnya kapan saja.",
    },
    keep: {
      title: "Cadangan yang disimpan",
      label: "Jumlah cadangan di setiap tempat",
      roomLabel: "Ruang maksimal di setiap tempat (GB)",
      roomHint:
        "Kosongkan jika tidak ingin dibatasi. Yang terlama dihapus lebih dulu, dan yang terbaru tetap disimpan meskipun ukurannya melebihi batas.",
      roomInvalid: "Masukkan bilangan bulat dalam GB, atau kosongkan.",
      hint: "Cadangan tertua dihapus saat ada yang baru.",
      invalid: "Masukkan bilangan bulat dari 1 sampai {{max}}.",
      save: "Simpan",
    },
    folder: {
      title: "Salin ke folder",
      footer:
        "Folder di komputer server, misalnya di disk lain atau folder yang diunggah aplikasi sinkronisasi. Setiap cadangan juga disalin ke sana.",
      label: "Folder",
      hint: "Path lengkap folder yang sudah ada, misalnya /mnt/backup/novogent",
      none: "Tidak ada",
      save: "Simpan",
      remove: "Berhenti menyalin",
      unwritable:
        "Novogent tidak bisa menulis ke folder ini. Pastikan foldernya ada dan server punya izin menulis di sana.",
    },
    s3: {
      title: "Salin ke penyimpanan S3",
      footer:
        "Amazon S3, Cloudflare R2, Backblaze B2, atau penyimpanan lain dengan API S3. Setiap cadangan juga diunggah ke sana dalam keadaan terenkripsi.",
      endpoint: "Endpoint",
      endpointHint:
        "Misalnya https://<account>.r2.cloudflarestorage.com atau https://s3.eu-central-1.amazonaws.com",
      region: "Region",
      regionHint: "auto untuk Cloudflare R2",
      bucket: "Bucket",
      prefix: "Folder di bucket",
      prefixHint: "Opsional, diakhiri dengan /, misalnya novogent/",
      accessKeyId: "ID kunci akses",
      secretAccessKey: "Kunci akses rahasia",
      secretKept: "Kosongkan untuk tetap memakai yang tersimpan",
      save: "Periksa dan simpan",
      remove: "Berhenti mengunggah",
      refused: "Penyimpanan menolak kunci ini ({{code}}). Periksa bucket dan izin kuncinya.",
      unreachable: "Tidak bisa terhubung ke penyimpanan. Periksa endpoint-nya.",
      needsSecret: "Masukkan kunci akses rahasia.",
    },
    recovery: {
      title: "Kunci pemulihan",
      newKey: "Buat kunci pemulihan baru",
      newKeyHint: "Jika kunci lama mungkin pernah dilihat orang lain",
    },
    turnOff: "Nonaktifkan cadangan",
    restore: {
      title: "Pemulihan",
      footer:
        "Novogent mencadangkan server ini lebih dulu agar pemulihan bisa diurungkan. Pemulihan mengganti data ruang kerja dan mengeluarkan semua orang dari akunnya. Akses ke Bot yang dicabut dari seseorang setelah cadangan dibuat tetap dicabut. Di komputer baru, awalnya hanya pemilik yang masih punya akses ke Bot mereka. Pilih “Urungkan” di bawah “Perubahan terbaru pada struktur tim” di Struktur tim untuk mengembalikan akses semua orang sekaligus.",
      pairing:
        "Di setiap komputer yang ditautkan, buka aplikasi desktop Novogent. Pakai arsip komputer itu dari cadangan yang dipulihkan dan kode penautan baru dari ruang kerja.",
      start: "Pulihkan cadangan",
      startHint: "Dari server, folder, penyimpanan, atau file di perangkat ini",
      noService: {
        title: "Server ini tidak bisa memulai ulang sendiri",
        body: "Novogent berhenti dulu untuk memasukkan cadangan, sedangkan di sini tidak ada layanan yang menjalankannya lagi. Jalankan novogent restore dengan file cadangannya di komputer server.",
      },
      last: "Pemulihan terakhir",
      stages: {
        fetching: "Mengunduh cadangan dari penyimpanan",
        opening: "Membuka cadangan",
        undoPoint: "Mencadangkan data saat ini agar pemulihan bisa diurungkan",
        stopping: "Menghentikan Novogent beserta semua Bot",
        hermes: "Memulihkan Bot",
        database: "Memulihkan data Novogent",
        workspace: "Memulihkan folder kerja",
        memory: "Memulihkan memori",
        starting: "Menjalankan Novogent lagi",
      },
      restarting:
        "Novogent berhenti selama cadangan dimasukkan. Halaman ini lanjut sendiri setelah Novogent kembali.",
      done: "Server ini dipulihkan dari cadangan {{date}}.",
      undo: "Untuk mengurungkannya, pulihkan cadangan yang dibuat sebelumnya ({{backup}}) dengan kunci pemulihan yang sama.",
      changedUndo:
        "Sebagian cadangan sudah masuk. Untuk kembali seperti semula, pulihkan cadangan yang dibuat sebelumnya ({{backup}}) dengan kunci pemulihan yang sama.",
      hermesNote: "Hermes melewatkan beberapa file.",
      hermesSays: "Pesan dari Hermes",
      workspaceAside: "Folder kerja yang tadinya di sini sekarang ada di {{folder}} di server.",
      memoryFailed: "Memori gagal dipulihkan. Lihat yang diperlukan di Pengaturan > Memori.",
      signIn:
        "Novogent sudah kembali dengan akun-akun dari cadangan. Masuk dengan salah satunya, dengan info login saat itu, untuk melihat hasil pemulihan.",
      signInAction: "Masuk",
      notBack:
        "Novogent belum kembali. Muat ulang halaman ini beberapa menit lagi. Jika tetap tidak kembali, jalankan Novogent di komputer server.",
      problems: {
        notInstalled: "Tidak ada instalasi yang bisa dipulihkan di server ini.",
        noService:
          "Tidak ada layanan yang menjalankan server ini lagi setelah pemulihan. Jalankan novogent restore di komputer server.",
        busy: "Pencadangan atau pemulihan lain sedang berjalan. Coba lagi setelah selesai.",
        updating: "Hermes sedang diperbarui. Pulihkan setelah pembaruan selesai.",
        noFile: "Cadangan itu sudah tidak ada di tempatnya. Pilih lagi.",
        fetch:
          "Cadangan gagal diunduh dari penyimpanan. Periksa bagian “Salin ke penyimpanan S3”, lalu coba lagi.",
        wrongKey: "Kunci pemulihan ini tidak cocok dengan cadangannya.",
        notABackup:
          "Novogent tidak bisa memverifikasi cadangan ini. Pilih cadangan lengkap yang lain.",
        undoPoint: "Data saat ini gagal dicadangkan lebih dulu, jadi tidak ada yang dipulihkan.",
        hermesRefused:
          "Hermes menolak cadangan ini dan tidak memulihkan apa pun. Novogent ini tidak berubah.",
        failed: "Pemulihan berhenti sebelum selesai.",
        lost: "Pemulihan berakhir tanpa keterangan hasilnya.",
      },
      sheet: {
        title: "Pulihkan cadangan",
        description: "Cadangan yang Anda pilih menggantikan data ruang kerja di server ini.",
        backup: "Cadangan",
        choose: "Pilih cadangan",
        loadFailed: "Saat ini daftar cadangan tidak bisa dimuat.",
        none: "Belum ada cadangan di sini. Unggah dari perangkat ini.",
        incomplete:
          "Ruang kerja hanya bisa dipulihkan dari cadangan lengkap. Pilih cadangan lain atau unggah file.",
        unverified: "Belum diverifikasi",
        checkOnOpen:
          "File ini belum diverifikasi. Novogent memeriksanya dengan kunci pemulihan Anda sebelum mengganti data apa pun.",
        places: {
          here: "Di server",
          folder: "Di folder",
          s3: "Di penyimpanan",
        },
        unread: {
          folder:
            "Folder salinan cadangan tidak bisa dibaca, jadi cadangan di sana tidak ditampilkan.",
          s3: "Penyimpanan tidak bisa dihubungi, jadi cadangan di sana tidak ditampilkan.",
        },
        upload: "Unggah file cadangan",
        uploading: "Mengunggah {{name}}: {{percent}}",
        uploaded: "Dari perangkat ini: {{name}}",
        uploadFailed: "Unggahan terhenti. Coba lagi.",
        uploadNoRoom:
          "Ruang disk server tidak cukup untuk cadangan ini. Kosongkan sebagian, lalu coba lagi.",
        cancelUpload: "Batalkan unggahan",
        key: "Kunci pemulihan",
        keyHint:
          "Kunci yang Anda simpan saat mengaktifkan cadangan. Awalannya AGE-SECRET-KEY-PQ-1.",
        warning:
          "Novogent mencadangkan data saat ini, menggantinya, lalu mengeluarkan semua orang dari akunnya. Setelah dimulai ulang, masuk dengan akun dari cadangan.",
        run: "Pulihkan",
      },
    },
    moving: {
      title: "Pindah ke komputer lain",
      steps:
        "Buat cadangan lengkap, lalu matikan server lama agar Bot hanya berjalan di satu tempat. Instal Novogent di komputer baru. Buka Pengaturan > Cadangan, lalu unggah filenya atau pilih folder atau penyimpanannya. Pulihkan dengan kunci pemulihan Anda.",
    },
  },
  remoteAccess: {
    title: "Akses jarak jauh",
    intro:
      "Cara ponsel dan komputer lain terhubung ke Novogent ini, dari rumah, kantor, atau mana saja.",
    now: "Saat ini",
    alsoAt: "Bisa juga dibuka di {{addresses}}.",
    choose: "Ganti ke",
    kinds: {
      local: "Hanya komputer ini",
      lan: "Jaringan lokal",
      cloudflare: "Cloudflare Tunnel",
      cloudflareToken: "Cloudflare Tunnel dengan token",
      tailscale: "Tailscale",
      proxy: "Domain sendiri dan reverse proxy",
    },
    hints: {
      local: "Hanya bisa dibuka di komputer ini, di {{address}}.",
      lan: "Perangkat di jaringan yang sama membuka {{address}}. Kunci sandi dan notifikasi perlu HTTPS, jadi masuk di sana dengan kata sandi.",
      lanNone: "Komputer ini tidak punya alamat jaringan lokal.",
      cloudflare:
        "Disarankan untuk akses dari mana saja: alamat https tetap di domain Anda sendiri, tanpa membuka port. Perlu akun Cloudflare yang memegang domain itu.",
      cloudflareToken: "Untuk tunnel yang Anda buat di dasbor Cloudflare: tempel tokennya di sini.",
      tailscaleReady: "Perangkat Anda di tailnet membuka https://{{name}} selama Tailscale aktif.",
      tailscaleStopped: "Tailscale terinstal di komputer ini, tetapi tidak terhubung.",
      tailscaleMissing: "Tailscale belum terinstal di komputer ini.",
      proxy: "Caddy, nginx, atau reverse proxy lain yang Anda jalankan di depan komputer ini.",
    },
    hostname: "Alamat di domain Anda",
    hostnameHint:
      "Misalnya novogent.example.com, tanpa https://. Domainnya harus ada di akun Cloudflare Anda.",
    signedIn: "Komputer ini sudah masuk ke Cloudflare.",
    signInFirst:
      "Anda perlu masuk ke Cloudflare dulu: tautannya muncul di sini, lalu pilih domain dan setujui.",
    tokenSteps:
      "Di dasbor Cloudflare, buka Zero Trust, Networks, Tunnels, lalu buat tunnel (Cloudflared). Tambahkan public hostname dengan service http://127.0.0.1:{{port}}, lalu salin token dari perintah instalasi yang ditampilkan di sana: teks panjang setelah --token.",
    tokenStepsSocket:
      "Di dasbor Cloudflare, buka Zero Trust, Networks, Tunnels, lalu buat tunnel (Cloudflared). Tambahkan public hostname dengan service unix:{{socket}}, lalu salin token dari perintah instalasi yang ditampilkan di sana: teks panjang setelah --token.",
    token: "Token tunnel",
    tokenHint: "Tetap di komputer ini dan hanya bisa dibaca Novogent.",
    proxyUrl: "Alamat yang dibuka orang",
    proxyUrlHint: "Misalnya https://novogent.example.com.",
    remoteProxy: "Proxy berjalan di komputer lain",
    remoteProxyHint: "Novogent akan menerima koneksi dari jaringan, tidak hanya dari komputer ini.",
    proxyAddress: "Alamat IP komputer proxy",
    proxyAddressHint:
      "Misalnya 192.168.1.10. Novogent membatasi percobaan masuk per pengunjung dan hanya memercayai alamat ini untuk mengenali pengunjungnya.",
    leaving:
      "Alamat halaman ini, {{address}}, tidak berfungsi lagi setelah perubahan. Setelah itu, buka {{next}}. Komputer ini selalu bisa membuka http://localhost:{{port}}.",
    passkeys:
      "Kunci sandi hanya berfungsi di alamat tempat kunci itu dibuat. Di alamat baru, masuk sekali dengan kata sandi, lalu tambahkan kunci sandi di sana.",
    apply: "Terapkan",
    applying: "Menerapkan…",
    stop: "Hentikan",
    stopped: "Dihentikan. Tidak ada yang berubah.",
    steps: {
      download: "Mengunduh cloudflared",
      signIn: "Menunggu login Cloudflare",
      tunnel: "Menyiapkan tunnel",
      route: "Mengarahkan alamat ke tunnel",
      serve: "Mengaktifkan alamat tailnet",
    },
    starting: "Memulai",
    signInTitle: "Masuk ke Cloudflare",
    signInBody:
      "Buka halaman login, pilih domain, lalu setujui. Halaman ini lanjut sendiri setelah Anda setujui. Tautannya bisa dibuka di perangkat apa pun.",
    signInOpen: "Buka login Cloudflare",
    restarting: "Tersimpan. Novogent sedang dimulai ulang dengan alamat baru…",
    back: "Akses jarak jauh diubah. Novogent kini bisa dibuka di {{address}}.",
    elsewhere: "Tersimpan. Alamat ini tidak berfungsi lagi. Buka Novogent di alamat barunya.",
    openNew: "Buka {{address}}",
    later: "Tersimpan. Berlaku saat Novogent dijalankan lagi.",
    timeout: "Novogent belum kembali. Tunggu sebentar, lalu muat ulang halaman ini.",
    proxySettings:
      "Masukkan pengaturan ini ke proxy Anda. Salinannya juga tersimpan di {{folder}}.",
    done: "Selesai",
    tryAgain: "Coba lagi",
    replaceRecord: "Arahkan ke sini",
    notInstalled:
      "Novogent ini berjalan tanpa penginstal, misalnya di dalam container, jadi alamatnya diatur di tempat Novogent berjalan.",
    answersAt: "Bisa dibuka di {{addresses}}.",
    problems: {
      busy: "Perubahan lain sedang berlangsung. Coba lagi setelah selesai.",
      notInstalled:
        "Novogent ini berjalan tanpa penginstal, jadi alamatnya diatur di tempat Novogent berjalan.",
      hostname: "Masukkan alamat seperti novogent.example.com, tanpa https://.",
      token: "Ini sepertinya bukan token tunnel.",
      proxyUrl: "Masukkan alamat lengkap, misalnya https://novogent.example.com.",
      proxyAddress: "Masukkan alamat IP, misalnya 192.168.1.10.",
      noLanAddress: "Komputer ini tidak punya alamat jaringan lokal.",
      download:
        "Gagal mengunduh cloudflared. Periksa koneksi internet komputer ini, lalu coba lagi.",
      signIn: "Login Cloudflare belum selesai. Coba lagi dan setujui di halaman yang terbuka.",
      tunnel: "Cloudflare gagal menyiapkan tunnel. Tunggu sebentar, lalu coba lagi.",
      recordExists: "{{host}} sudah mengarah ke tempat lain. Arahkan ke tunnel ini saja?",
      route:
        "Cloudflare gagal membuat alamatnya. Pastikan domain itu ada di akun Cloudflare yang Anda pakai untuk masuk.",
      tailscaleMissing:
        "Tailscale belum terinstal di komputer ini. Instal dari tailscale.com dan hubungkan, lalu coba lagi.",
      tailscaleStopped: "Tailscale terinstal, tetapi tidak terhubung. Hubungkan, lalu coba lagi.",
      addressUsed: "Alamat ini dipakai ruang kerja lain. Pilih hostname lain.",
      tailscaleServe:
        "Tailscale gagal membuka alamatnya. HTTPS untuk tailnet mungkin perlu diaktifkan di konsol admin Tailscale.",
      failed: "Gagal mengubah akses jarak jauh. Coba lagi.",
    },
  },
  keepAwake: {
    title: "Biarkan komputer ini tetap menyala",
    off: "Nonaktif",
    offHint: "Komputer masuk mode tidur sesuai pengaturannya sendiri, meskipun Bot sedang bekerja.",
    working: "Saat Bot bekerja",
    workingHint: "Komputer tetap menyala selama ada Bot yang bekerja di komputer ini.",
    always: "Selalu",
    alwaysHint: "Komputer tetap menyala selama Novogent berjalan.",
    holding: "Sekarang dijaga tetap menyala.",
    resting: "Sekarang bisa masuk mode tidur.",
    lid: "Laptop tetap masuk mode tidur jika layarnya ditutup.",
    notHere:
      "Di sini Novogent berjalan di dalam container, jadi tidak bisa menjaga komputer tetap menyala. Atur mode tidur di komputer yang menjalankan container itu.",
    failed: "Gagal mengubahnya. Coba lagi.",
  },
  health: {
    title: "Kondisi",
    logs: "Log",
    logsLine: "Yang dicatat Hermes dan server ini selama bekerja",
    hermesLogs: "Yang dicatat Hermes di komputer ini",
    issues: "Masalah pengaturan",
    issuesNone: "Di komputer ini, Hermes tidak menemukan masalah di pengaturan Bot mana pun.",
    issuesCount_other: "{{count}} masalah",
    issuesFailed: "Gagal membaca masalah pengaturan.",
    codex:
      "Pada model OpenAI, Codex yang menjawab untuk Bot ini, bukan Hermes. Novogent tidak mendukungnya: di sana Bot tidak bisa memakai memorinya atau alat Novogent.",
    codexLeave: "Pakai Hermes",
    codexLeaveFor: "Pakai Hermes untuk {{name}}",
    codexLeft: "Hermes menjawab untuk {{name}} mulai balasan berikutnya",
    codexFailed: "Gagal mengubahnya. Coba lagi.",
    error: "Error",
    warning: "Peringatan",
    audit: "Pemeriksaan keamanan",
    auditRun: "Periksa sekarang",
    auditRunning: "Memeriksa paket yang dipakai Hermes…",
    auditNever: "Belum diperiksa",
    auditClean_other: "Tidak ada kerentanan yang diketahui di {{count}} paket",
    auditFound_other: "{{count}} kerentanan yang diketahui, {{components}} paket diperiksa",
    auditAt: "Diperiksa {{day}}, {{time}}",
    auditFailed: "Pemeriksaan tidak selesai. Pesan dari Hermes:",
    auditStartFailed: "Gagal memulai pemeriksaan. Coba lagi.",
    auditPrivacy:
      "Hermes memeriksa paket yang dipakai Hermes, plugin-nya, dan koneksi Bot default di komputer ini. Yang dikirim hanya nama dan versi paket, ke OSV.dev, database kerentanan publik.",
    fixedIn: "Diperbaiki di versi {{versions}}",
    noFix: "Belum ada versi perbaikan",
    severity: {
      critical: "Kritis",
      high: "Tinggi",
      moderate: "Sedang",
      low: "Rendah",
      unknown: "Belum dinilai",
    },
  },
  logs: {
    title: "Log",
    intro:
      "Baris-baris terbaru, yang paling baru di bawah. Isinya bisa memuat hal yang dibaca atau ditulis Bot, jadi hanya Anda yang melihatnya.",
    source: "Log",
    bot: "Bot",
    level: "Tingkat",
    search: "Cari",
    searchHint: "Hanya menampilkan baris yang memuat kata-kata ini.",
    refresh: "Muat ulang",
    sources: {
      errors: "Error",
      agent: "Pekerjaan Bot",
      gateway: "Gateway",
      mcp: "Koneksi",
      update: "Pembaruan Hermes",
      server: "Server Novogent",
    },
    levels: {
      all: "Semua",
      info: "Info",
      warning: "Peringatan",
      error: "Error",
    },
    lines: "Baris log",
    empty: "Tidak ada baris yang cocok.",
    noServerLog:
      "Server ini tidak diinstal sebagai layanan di sini, jadi lognya ada di tempat Novogent dijalankan.",
    failed: "Gagal membaca log.",
  },
  server: {
    title: "Server",
    intro: "Kondisi Hermes di komputer ini.",
    status: "Status",
    healthy: "Berjalan lancar",
    degraded: "Perlu perhatian",
    hermes: "Hermes",
    plugin: "Plugin Novogent",
    pluginOff: "Belum aktif",
    pluginStopped:
      "Fitur ruang kerja tetap tersembunyi sampai plugin aktif. Di chat, minta {{name}} mengaktifkan plugin novogent di Hermes.",
    background: "Aplikasi pesan dan rutinitas",
    running: "Berjalan",
    stopped: "Berhenti",
    backgroundStopped:
      "Rutinitas dan aplikasi pesan menunggu sampai ini berjalan lagi. Minta {{name}} di chat untuk menjalankannya.",
    storage: "Penyimpanan",
    storageOk: "Baik",
    storageDegraded: "Perlu perhatian",
    unknown: "Tidak diketahui",
    apps: "Aplikasi pesan",
    appsCount: "{{connected}} dari {{configured}} terhubung",
    memory: "RAM",
    disk: "Disk",
    free: "{{free}} tersisa dari {{total}}",
    memoryElevated: "RAM mulai menipis. Bot bisa melambat.",
    memoryCritical: "RAM hampir penuh. Hermes bisa berhenti sampai ada yang dikosongkan.",
    diskElevated: "Ruang disk mulai menipis.",
    diskCritical:
      "Disk hampir penuh. Pekerjaan baru mungkin tidak tersimpan sampai ada ruang yang dikosongkan.",
    data: "Tempat Hermes menyimpan data",
    dataLine: "Hermes menyimpan chat, memori, rutinitas, dan papan tugas komputer ini di sini.",
    update: "Pembaruan Hermes",
    checking: "Memeriksa…",
    upToDate: "Sudah versi terbaru",
    updateAvailable: "Ada Hermes versi baru",
    behind_other: "Tertinggal {{count}} perubahan",
    updateUnknown: "Saat ini tidak bisa memeriksa pembaruan.",
  },
  workspaces: {
    title: "Ruang kerja lain di server ini",
    refresh: "Muat ulang daftar ruang kerja",
    loadFailed: "Gagal memuat daftar ruang kerja. Coba muat ulang.",
    empty: "Ini satu-satunya ruang kerja di server ini.",
    name: "Nama ruang kerja baru",
    hint: "Setiap ruang kerja punya akun, Bot, dan file sendiri.",
    invalid: "Masukkan nama dengan 1 sampai 80 karakter.",
    create: "Buat ruang kerja",
    making:
      "Ini bisa memakan waktu sekitar satu menit, lalu terbuka sendiri. Jika kamu meninggalkan halaman ini, penyiapan tetap berjalan dan ruang kerja bisa dibuka dari Pengaturan.",
    steps: {
      hermes: "Tempatnya sendiri di Hermes",
      plugin: "Koneksi antara Hermes dan Novogent",
      start: "Basis data dan awal pertama",
    },
    createFailed:
      "Belum bisa dipastikan apakah ruang kerja baru sudah dibuat. Periksa daftarnya sebelum mencoba lagi.",
    open: "Buka",
    openNamed: "Buka {{name}}",
    openFailed: "Gagal membuka ruang kerja ini. Coba lagi.",
    unavailable: "Tidak tersedia. Muat ulang daftar untuk memeriksa lagi.",
  },
  machines: {
    title: "Komputer Hermes",
    primary: "Server ini",
    unnamed: "Komputer {{id}}",
    add: "Tautkan komputer lain",
    empty: "Belum ada komputer yang ditautkan.",
    refresh: "Muat ulang daftar komputer",
    loadFailed: "Gagal memuat komputer yang terhubung ke ruang kerja ini.",
    state: {
      online: "Online",
      pending: "Menunggu pemeriksaan",
      offline: "Offline",
      paused: "Dijeda",
      unpaired: "Perlu ditautkan",
    },
    pending:
      "Pekerjaan ditahan sampai Novogent memeriksa aturan, anggaran, plugin, dan akses file ruang kerja.",
    paused: "Hubungkan lagi agar komputer ini bisa mengakses ruang kerja.",
    unpaired: "Buat kode penautan baru untuk menghubungkan komputer ini lagi.",
    address: "Alamat komputer",
    version: "Versi Hermes",
    identity: "ID instalasi Hermes",
    seen: "Terakhir terhubung",
    never: "Belum pernah",
    capabilities: "Fitur yang dilaporkan",
    pluginFailed: "Gagal memeriksa plugin Novogent.",
    noModules: "Tidak ada modul",
    roster: "Daftar Bot",
    busyInput: "Pesan saat Bot sedang bekerja",
    none: "Tidak ada yang dilaporkan",
    name: "Nama komputer",
    invalid:
      "Pakai 1 sampai 64 karakter: huruf, angka, spasi, titik, garis bawah, tanda hubung, dan tanda kurung.",
    create: "Dapatkan kode penautan",
    pairHelp:
      "Buka penginstal aplikasi pendamping di komputer lain itu. Masukkan alamat HTTPS ruang kerja Anda dan kode sekali pakai ini.",
    expires: "Kode ini berlaku sampai pukul {{time}} dan hilang saat jendela ini ditutup.",
    expired: "Kode sudah kedaluwarsa. Tutup jendela ini dan minta kode baru.",
    pairFailed: "Gagal mendapatkan kode. Periksa daftar komputer sebelum mencoba lagi.",
    rename: "Ganti nama",
    save: "Simpan nama",
    test: "Uji koneksi",
    testing: "Menguji koneksi…",
    testOk: "Komputer merespons.",
    testFailed: "Tidak ada respons. Pastikan aplikasi pendamping berjalan, lalu coba lagi.",
    disconnect: "Jeda koneksi",
    reconnect: "Hubungkan lagi",
    rotate: "Ganti kunci penautan",
    recoveryId: "ID komputer untuk pemulihan dari cadangan",
    rotateWarning:
      "Begitu kode dibuat, kunci yang sekarang langsung tidak berlaku. Komputer ini harus ditautkan lagi sebelum bisa terhubung.",
    revoke: "Cabut akses",
    revokeWarning:
      "Akses komputer ini ke ruang kerja dihapus secara permanen dan tidak bisa diurungkan. Data di komputer itu tetap ada.",
    saving: "Menyimpan perubahan…",
    failed:
      "Belum bisa dipastikan apakah perubahan tersimpan. Muat ulang daftar komputer sebelum mencoba lagi.",
  },
  maintenanceRisk:
    "Pemeliharaan juga bisa mengganggu {{names}}. Hubungkan lagi komputer yang offline, dan koordinasikan pembaruan atau perbaikan di komputer yang memakai Hermes yang sama.",
  unknownMachine: "komputer tidak dikenal",
  updates: {
    title: "Pembaruan Novogent",
    notSetUp:
      "Pembaruan otomatis belum disiapkan di versi ini, jadi Novogent tidak mencari versi baru sendiri.",
    neverChecked: "Belum diperiksa",
    checked: "Sudah versi terbaru. Terakhir diperiksa {{time}}.",
    checkedWaiting: "Terakhir diperiksa {{time}}",
    check: "Periksa sekarang",
    checking: "Memeriksa…",
    checkFailed: "Gagal memeriksa pembaruan. Coba lagi.",
    loadFailed: "Gagal memuat pembaruan Novogent.",
    problem: {
      unreachable:
        "Tidak ada respons saat pemeriksaan terakhir. Novogent mencoba lagi dalam waktu sekitar satu jam.",
      refused:
        "Pemeriksaan terakhir menemukan versi yang tidak ditandatangani pembuat Novogent. Versi itu tidak dipakai, dan versi ini tetap berjalan.",
      tooNew:
        "Ada versi baru yang tidak bisa dibaca versi ini. Jalankan novogent update di server, atau instal aplikasi desktop terbaru.",
      older:
        "Pemeriksaan terakhir menemukan versi yang lebih lama daripada yang pernah ditemukan sebelumnya. Versi itu tidak dipakai.",
    },
    quiet: {
      unreached:
        "Sudah dua minggu Novogent tidak bisa menjangkau alamat pembaruannya, jadi mungkin ada pembaruan keamanan yang terlewat. Periksa koneksi internet server.",
      old: "Sudah berbulan-bulan Novogent tidak menemukan versi baru. Jika Anda tahu ada versi yang lebih baru, mungkin server ini tidak bisa menjangkaunya.",
    },
    waitingTitle: "Novogent {{version}}",
    urgency: {
      urgent: "Pembaruan keamanan mendesak",
      security: "Pembaruan keamanan",
      ordinary: "Versi baru",
    },
    when: "Diinstal otomatis setelah {{from}}, begitu Bot Anda menyelesaikan pekerjaannya, dan paling lambat {{latest}}.",
    postponed: "Ditunda sampai {{from}}. Setelah itu diinstal otomatis, paling lambat {{latest}}.",
    hold: {
      ordinary: "Baru diinstal saat Anda memilih untuk menginstalnya.",
      hermes:
        "Perlu Hermes {{hermes}} atau yang lebih baru. Perbarui dulu Hermes di bawah. Pembaruan Hermes tidak bisa diurungkan, jadi Novogent tidak melakukannya secara otomatis.",
      shared:
        "Novogent lain di komputer ini memakai Hermes yang sama, jadi versi ini tidak diinstal otomatis. Pilih waktu yang tepat, lalu instal di sini.",
      off: "Instalasi otomatis nonaktif, jadi versi ini menunggu Anda.",
      takenBack:
        "Seseorang mengembalikan Novogent ke versi sebelumnya, jadi versi ini tidak diinstal otomatis.",
      failed:
        "Versi ini sudah beberapa kali gagal diinstal, jadi tidak dicoba lagi secara otomatis.",
    },
    way: {
      container:
        "Novogent ini berjalan dari image Docker. Untuk mendapatkan versi baru, perbarui image-nya di tempat Anda menjalankannya.",
      noService:
        "Server ini tidak punya layanan latar belakang, jadi tidak bisa memulai ulang sendiri. Jalankan novogent update di server untuk mendapatkan versi baru.",
      development: "Ini salinan pengembangan. Versi barunya datang bersama kodenya.",
      workspace:
        "Ruang kerja pertama di server ini mengurus pembaruan untuk semua ruang kerja. Buka pengaturan ruang kerja itu untuk melihatnya.",
    },
    notes: "Yang berubah",
    install: "Instal sekarang",
    postpone: "Tunda sehari",
    installHint:
      "Novogent tidak bisa dibuka selama satu atau dua menit saat diinstal. Bot Anda tetap bekerja.",
    failedAction: "Tidak berhasil. Halaman ini sekarang menampilkan keadaan terbaru.",
    running: {
      starting: "Menginstal Novogent {{version}}. Bersiap…",
      downloading: "Menginstal Novogent {{version}}. Mengunduh…",
      checking: "Menginstal Novogent {{version}}. Memeriksa hasil unduhan…",
      installing:
        "Menginstal Novogent {{version}}. Novogent tidak bisa dibuka selama satu atau dua menit…",
    },
    lastDone: "Novogent {{version}} sudah diinstal pada {{time}}.",
    lastFailed: "Novogent {{version}} gagal diinstal pada {{time}}. {{why}}",
    why: {
      busy: "Pencadangan atau perubahan lain sedang berjalan saat itu. Novogent akan mencoba lagi.",
      download: "Unduhan tidak selesai.",
      refused: "Hasil unduhan bukan versi yang ditandatangani, jadi tidak dipakai.",
      hermes: "Versi Hermes lebih lama daripada yang diperlukan.",
      update: "Versi sebelumnya tetap berjalan.",
      interrupted: "Instalasi terputus di tengah jalan, dan versi sebelumnya tetap berjalan.",
    },
    automatic: "Instal pembaruan keamanan secara otomatis",
    automaticHint:
      "Anda mendapat pesan sebelum dan sesudah setiap instalasi. Pembaruan lain menunggu sampai Anda menginstalnya.",
    automaticFailed: "Gagal mengubah pengaturan ini. Coba lagi.",
    tell: {
      willTitle: "Novogent {{version}} memperbaiki masalah keamanan",
      willBody:
        "Versi ini diinstal otomatis setelah {{from}}, begitu Bot Anda menyelesaikan pekerjaannya, dan paling lambat {{latest}}. Anda bisa menundanya di Pengaturan > Server.\n\n{{notes}}",
      newTitle: "Novogent {{version}} sudah dirilis",
      newBody: "Instal di Pengaturan > Server kapan pun Anda sempat.\n\n{{notes}}",
      needsTitle: "Novogent {{version}} memperbaiki masalah keamanan dan menunggu Anda",
      needs: {
        hermes:
          "Perlu Hermes {{hermes}} atau yang lebih baru. Pembaruan Hermes tidak bisa diurungkan, jadi perbarui dulu Hermes di Pengaturan > Server, lalu instal Novogent di sana.",
        shared:
          "Novogent lain di komputer ini memakai Hermes yang sama, jadi versi ini tidak diinstal otomatis. Pilih waktu yang tepat, lalu instal di Pengaturan > Server.",
        off: "Instalasi otomatis nonaktif. Instal versi ini di Pengaturan > Server.",
        container:
          "Novogent ini berjalan dari image Docker. Perbarui image-nya di tempat Anda menjalankannya.",
        noService: "Jalankan novogent update di server untuk menginstalnya.",
      },
      doneTitle: "Novogent {{version}} sudah terinstal",
      doneBody: "Versi ini menggantikan versi {{from}}. Semuanya sudah berjalan lagi.",
      failedTitle: "Novogent {{version}} gagal diinstal",
      failedBody:
        "Versi {{from}} tetap berjalan, dan Novogent tidak mencoba lagi secara otomatis. Lihat apa yang terjadi di Pengaturan > Server.",
      failedAgain:
        "Versi {{from}} tetap berjalan. Novogent akan mencoba lagi secara otomatis. Lihat apa yang terjadi di Pengaturan > Server.",
      quietTitle: "Mungkin ada pembaruan Novogent yang terlewat",
      quietBody:
        "Sudah lama server ini tidak menerima kabar pembaruan. Lihat penyebabnya di Pengaturan > Server.",
    },
  },
  hermesUpdate: {
    start: "Perbarui",
    startUntested: "Tetap perbarui",
    untested: "Hermes {{version}} sudah dirilis, tetapi belum diuji dengan Novogent ini",
    untestedAny: "Hermes versi baru sudah dirilis, tetapi belum diuji dengan Novogent ini",
    untestedHint:
      "Versi yang sudah diuji akan datang bersama pembaruan Novogent. Jika Hermes diperbarui sekarang, sebagian fitur Novogent bisa berhenti berfungsi, dan Novogent tidak bisa mengembalikan Hermes ke versi lama.",
    ahead: "Hermes {{version}} lebih baru daripada versi yang diuji dengan Novogent ini",
    aheadFine:
      "Semua fungsi yang dipakai Novogent masih tersedia. Perubahan pada perilaku Hermes tidak akan terlihat di sini.",
    aheadUnknown:
      "Novogent tidak bisa memeriksa apakah semua fungsi yang dipakainya masih tersedia.",
    aheadAffected:
      "Bagian berikut mungkin tidak berfungsi sampai Novogent diperbarui: {{parts}}. Hermes tidak lagi menyediakan fungsi yang diperlukan bagian itu.",
    part: {
      connection: "koneksi ke Hermes",
      plugin: "plugin Novogent di Hermes",
      chat: "chat",
      bots: "Bot",
      groups: "grup",
      models: "model dan akun",
      connections: "koneksi",
      passwords: "kata sandi dan kunci",
      abilities: "kemampuan",
      tasks: "tugas",
      routines: "rutinitas",
      memory: "memori",
      files: "file",
      messaging: "aplikasi pesan",
      computer: "komputer Bot",
      voice: "suara",
      apps: "aplikasi",
      settings: "pengaturan server",
    },
    starting: "Memulai pembaruan…",
    waiting:
      "Menunggu {{names}} menyelesaikan pekerjaannya. Sampai saat itu, Hermes tidak mengubah apa pun.",
    waitingAnyone:
      "Menunggu pekerjaan yang sedang berjalan selesai. Sampai saat itu, Hermes tidak mengubah apa pun.",
    waitLeft_other:
      "Jika pekerjaan berlangsung lebih dari {{count}} menit, pembaruan berhenti tanpa mengubah apa pun.",
    stopWork: "Hentikan pekerjaannya dan perbarui sekarang",
    cancel: "Batalkan pembaruan",
    cancelling: "Membatalkan pembaruan…",
    updating: "Memperbarui Hermes…",
    fitting: "Hermes sudah diperbarui. Novogent sedang bersiap memakainya…",
    steps: "Langkah-langkah Hermes",
    passed: "Pilihan itu sudah tidak tersedia.",
    restarting: "Hermes yang baru sudah terinstal. Novogent sedang dimulai ulang untuk memakainya…",
    restartingVersion:
      "Hermes {{version}} sudah terinstal. Novogent sedang dimulai ulang untuk memakainya…",
    done: "Hermes yang baru sudah siap, dan Bot Anda bisa dihubungi lagi.",
    doneVersion: "Hermes {{version}} sudah siap, dan Bot Anda bisa dihubungi lagi.",
    note: "Ada satu hal dari Hermes yang perlu Anda lakukan:",
    notReached:
      "Hermes sudah diperbarui, tetapi Novogent belum bisa terhubung. Perbaiki koneksi untuk menyambungkannya lagi.",
    failed: "Pembaruan tidak selesai. Jika ada Bot yang tidak menjawab, perbaiki koneksi.",
    refused: "Hermes tidak memulai pembaruan.",
    lost: "Novogent kehilangan jejak pembaruan ini. Tunggu sebentar, lalu periksa lagi, dan perbaiki koneksi jika ada Bot yang tidak menjawab.",
    cancelled: "Pembaruan dibatalkan. Tidak ada yang berubah.",
    notInstalled:
      "Server ini tidak berjalan dari instalasi yang bisa diperbarui Novogent, jadi Hermes diperbarui di tempat Hermes diinstal.",
    elsewhere:
      "Hermes ini diperbarui lewat sistem yang menjalankannya, misalnya image container-nya, bukan dari sini.",
    hermesSays: "Pesan dari Hermes",
  },
  whatsNew: {
    title: "Yang baru",
    heading: "Yang baru di Novogent {{version}}",
    intro: "Novogent sudah diperbarui. Ini yang baru.",
    row: "Yang baru",
    rowHint: "Hal baru di versi Novogent ini",
    done: "Mengerti",
    open: "Buka",
    notes: {
      makingBot: {
        title: "Lihat Bot baru disiapkan",
        body: "Saat Hermes menyiapkan Bot baru, halamannya menampilkan setiap langkah yang selesai. Anda bisa meninggalkan halaman itu, Bot tetap dibuat.",
      },
      languageLook: {
        title: "Bahasa dan penampilan pilihan Anda sejak awal",
        body: "Orang baru lebih dulu memilih bahasa dan penampilan untuk perangkatnya. Pilihan awalnya bahasa perangkat itu, atau bahasa Inggris jika bahasa itu belum tersedia.",
      },
      securityUpdates: {
        title: "Pembaruan keamanan diinstal otomatis",
        body: "Novogent kini menginstal sendiri pembaruan keamanannya dan memberi tahu pemilik. Jika tidak bisa, misalnya di Docker, pemilik mendapat pesan tentang apa yang perlu dilakukan. Pemilik bisa menonaktifkan instalasi otomatis ini di Pengaturan > Server.",
      },
      botsCall: {
        title: "Bot bisa menelepon Anda",
        body: "Bot bisa menelepon Anda di Novogent saat Anda memintanya atau saat ada hal penting. Anda yang menentukan Bot mana yang boleh menelepon, dan kapan.",
      },
      setupInChat: {
        title: "Siapkan Novogent lewat chat dengan Bot",
        body: "Bot utama memandu pemilik selama penyiapan di chat. Setelah disetujui, Bot ini mengerjakan sebagian besarnya sendiri.",
      },
      designedCards: {
        title: "Kartu dari Bot kini lebih cantik",
        body: "Gambar atau diagram yang dibuat Bot dalam balasan kini tampil di kartu dengan tepi yang lega, lengkap dengan font dan ikonnya sendiri. Bot memulai dari lima belas desain siap pakai, dan diberi tahu jika teksnya sulit dibaca atau keluar dari kartu.",
      },
      cardsEverywhere: {
        title: "Kartu buatan Bot tampil tanpa menunggu situs lain",
        body: "Kartu buatan Bot tidak lagi menunggu font atau gaya dari situs lain, dan tetap tampil saat Anda membuka Novogent di alamat tanpa https.",
      },
      repliesStay: {
        title: "Balasan tetap di tempatnya",
        body: "Balasan, atau halaman yang Anda buka darinya dalam layar penuh, tidak lagi tertutup atau hilang sesaat jika balasan Bot berikutnya langsung menyusul.",
      },
      onAMac: {
        title: "Sudah diuji di Mac",
        body: "Novogent kini sudah dijalankan di Mac dengan Apple silicon: aplikasi desktop, server di latar belakang, pembaruannya, dan Cloudflare Tunnel.",
      },
      pullToRefresh: {
        title: "Tarik untuk memuat ulang di ponsel",
        body: "Di aplikasi yang ditambahkan ke layar utama ponsel, tarik ke bawah dari bagian atas halaman untuk memuatnya lagi dengan versi terbaru.",
      },
      pagesAfterUpdate: {
        title: "Halaman tetap bisa dibuka setelah pembaruan",
        body: "Halaman yang sudah terbuka sejak sebelum pembaruan memuat versi baru dengan sendirinya, tidak lagi berhenti di pesan kesalahan.",
      },
      memoryCap: {
        title: "Memori mendukung lebih banyak model",
        body: "Memori kini meminta jawaban dari setiap model dengan cara yang dikenali model itu, sehingga model seperti DeepSeek bisa menarik pelajaran dari percakapan.",
      },
      notePlaces: {
        title: "Notifikasi membuka tempat yang tepat",
        body: "Notifikasi balasan Bot membuka chat tepat di balasan itu, juga di aplikasi yang ditambahkan ke layar utama ponsel. Permintaan untuk mengambil alih komputer langsung membuka permintaannya.",
      },
      memoryFormat: {
        title: "Memori belajar dengan lebih banyak model",
        body: "Model memori yang menolak format jawaban yang diminta kini menjawab tanpa format itu, sehingga memori tetap menyimpan pelajaran dari percakapan.",
      },
      liveChat: {
        title: "Balasan yang bisa diikuti",
        body: "Balasan muncul selagi Bot menulisnya, juga di ponsel. Pesan yang diedit langsung terlihat, dan teks pada langkah Bot bisa disalin.",
      },
      pauseAll: {
        title: "Jeda semua",
        body: "Satu tombol menahan semua Bot: rutinitas dan pekerjaan baru menunggu sampai ada yang melanjutkan, sedangkan pekerjaan yang sudah berjalan tetap diselesaikan.",
      },
      forYou: {
        title: "Untuk Anda dalam satu daftar",
        body: "Semua yang menunggu Anda ada dalam satu daftar, yang terbaru di atas. Setiap hal terbuka di sampingnya, bisa dijawab di sana, dan bisa diurungkan.",
      },
      views: {
        title: "Tampilan untuk data Bot",
        body: "Bot bisa memakai ulang tampilan tersimpan untuk menyajikan hasil dalam balasan. Buka Tampilan untuk melihat atau menghapus tampilan di ruang kerja Anda.",
      },
      calls: {
        title: "Panggilan yang langsung mendengar Anda",
        body: "Panggilan mendengarkan selagi Anda berbicara, menjawab dalam bahasa Anda, dan mulai bersuara selagi audionya masih dibuat.",
      },
      planBudget: {
        title: "Sisa kuota paket",
        body: "Untuk Bot yang memakai paket langganan, halaman Anggaran menampilkan sisa kuota paket itu.",
      },
      restoreBackup: {
        title: "Pulihkan cadangan dari aplikasi",
        body: "Anda atau Bot bisa memulihkan ruang kerja dari cadangan di halaman Cadangan.",
      },
      usageHistory: {
        title: "Riwayat penggunaan",
        body: "Biaya Bot dan token yang terpakai, per layanan, model, dan Bot, selama 7, 30, atau 90 hari.",
      },
      pageLinks: {
        title: "Tautan ke halaman yang tepat",
        body: "Saat Bot mengarahkan Anda ke pengaturan tertentu, tautannya membuka halaman itu di aplikasi, dan tampil sebagai kartu jika berdiri sendiri.",
      },
      reviews: {
        title: "Tinjau opsi dari Bot satu per satu",
        body: "Setujui, ubah dengan catatan, atau lewati setiap opsi yang diminta Bot untuk ditinjau, lalu kirim semuanya sekaligus.",
      },
      tasksLine: {
        title: "Tugas Bot yang belum selesai di atas chat",
        body: "Baris di atas kotak pesan menampilkan yang masih perlu dikerjakan Bot, dan setiap tugas bisa dibuka dari sana.",
      },
      learning: {
        title: "Pilih cara Bot belajar",
        body: "Di halaman memori Bot, aktifkan atau nonaktifkan belajar mandiri, atau minta Bot bertanya dulu sebelum menyimpan sesuatu.",
      },
      filePanel: {
        title: "File terbuka di samping chat",
        body: "File yang diserahkan Bot terbuka di panel samping, jadi Anda bisa membacanya tanpa meninggalkan percakapan.",
      },
    },
  },
  about: {
    title: "Tentang",
    versionRow: "Versi",
    hermes: "Hermes",
    connection: "Koneksi",
    connected: "Terhubung",
    notConnected: "Tidak terhubung",
    chats: "Tempat chat Anda disimpan",
    chatsLine: "Di Hermes pada server ini.",
    license: "Lisensi",
    licenseLine:
      "PolyForm Noncommercial 1.0.0. Penggunaan komersial memerlukan lisensi komersial dari Novogent.",
    diagnostics: "Unduh file diagnostik",
    diagnosticsPreparing: "Menyiapkan…",
    diagnosticsFooter:
      "Versi dan pengaturan untuk keperluan dukungan. Kunci hanya tertulis sudah diatur atau belum, dan tidak ada pesan, memori, atau file di dalamnya. Tidak ada yang dikirim ke mana pun.",
    diagnosticsFailed: "Gagal menyiapkan file diagnostik. Coba lagi.",
  },
};
