import type { Translated } from "../../translation";

export const installer: Translated = {
  common: {
    yes: "ya",
    no: "tidak",
    cancelled:
      "Dihentikan. Langkah yang sudah selesai tetap tersimpan. Jalankan lagi perintah ini untuk melanjutkan.",
    needsAnswer:
      "Belum ada jawaban untuk “{{question}}”. Jalankan perintah ini di terminal, atau berikan jawabannya sebagai opsi (novogent help).",
  },
  companion: {
    title: "Hubungkan Hermes ke ruang kerja yang sudah ada",
    origin:
      "Masukkan alamat HTTPS ruang kerja. Langsung di servernya, Anda bisa memakai http://127.0.0.1 beserta port server.",
    name: "Beri nama instalasi Hermes di komputer ini. Pakai nama yang sama untuk menghubungkannya lagi.",
    invalidName:
      "Pakai 1–32 huruf kecil a sampai z, angka, atau tanda hubung. Awali dengan huruf atau angka.",
    invalidOrigin: "Masukkan alamat ruang kerja saja. Koneksi jarak jauh wajib memakai HTTPS.",
    secret: "Masukkan kode penautan sekali pakai dari Pengaturan > Server di ruang kerja Anda.",
    code: "Masukkan kode penautan selengkapnya.",
    restore: "Pulihkan instalasi Hermes yang hilang ke komputer ini dari cadangan ruang kerja?",
    renewCode:
      "Di Pengaturan > Server, perbarui kode untuk instalasi yang hilang, lalu masukkan di sini. Kode itu menunjukkan ruang kerjanya.",
    backupFile: "Masukkan path lengkap ke file cadangan .age milik pemilik di komputer ini.",
    invalidFile: "Masukkan path lengkap ke file .age yang sudah ada.",
    installation: "Salin ID instalasi yang hilang dari Pengaturan > Server, lalu masukkan di sini.",
    invalidInstallation: "Masukkan ID instalasi selengkapnya, termasuk tanda hubungnya.",
    restoring: "Memulihkan instalasi Hermes yang dipilih",
    restoreFailed:
      "Gagal memulihkan instalasi ini. Periksa cadangan, ruang kerja, dan ID instalasinya. Pakai nama baru untuk mengganti tujuannya.",
    incomplete:
      "Folder ini sudah berisi data. Untuk memulihkan cadangan, ulangi dengan nama yang belum dipakai.",
    retry:
      "Instalasi ini menunggu ditautkan. Buka penginstal, pakai nama dan alamat ruang kerja yang sama, lalu perbarui kode instalasi ini di Pengaturan > Server.",
    foreign: "Nama ini milik ruang kerja lain. Pilih nama baru.",
    busy: "Instalasi Hermes ini sedang ditautkan atau dalam pemeliharaan. Tunggu sampai selesai.",
    protected:
      "Folder ini berisi instalasi Hermes yang terpisah. Hapus Novogent tanpa menghapus datanya.",
    options:
      "Pemeliharaan koneksi ini tidak perlu memperbarui Hermes atau menghapus datanya. Jangan sertakan --hermes dan --purge.",
    missing:
      "Tidak ada instalasi tertaut dengan nama itu. Periksa namanya atau tautkan Hermes lagi.",
    incompatible:
      "Instalasi ini perlu Hermes {{min}} atau yang lebih baru beserta klien gateway-nya. Periksa versi yang terinstal di komputer ini.",
    working:
      "Tidak bisa memastikan semua Bot sedang siaga. Periksa Hermes dan tunggu sampai pekerjaan yang berjalan selesai.",
    older:
      "Paket ini lebih lama daripada versi yang terinstal. Jalankan rollback dengan nama instalasi yang sama.",
    affected: "Perubahan ini berdampak pada {{bots}} di instalasi {{name}}.",
    maintained: "{{name}} terhubung kembali ke ruang kerja dengan Novogent {{version}}.",
    removed:
      "Layanan koneksi dan versi yang terinstal sudah dihapus. Folder data Hermes, penautan, dan ruang kerja tetap utuh.",
    maintenanceFailed:
      "Pemeliharaan gagal. Periksa file instalasi ini dan koneksinya ke ruang kerja sebelum mencoba lagi.",
    recovered:
      "Versi sebelumnya sudah dipulihkan. Jalankan lagi perintah ini untuk mengulang perubahan.",
    recoveryFailed:
      "Pemulihan tidak selesai. Periksa Hermes dan koneksi ke ruang kerja, lalu jalankan repair dengan nama yang sama.",
    unavailable: "Komputer ini tidak bisa menjalankan layanan latar belakang.",
    pairing: "Memeriksa ruang kerja dan instalasi Hermes",
    failed:
      "Koneksi gagal diverifikasi. Periksa alamatnya dan minta kode baru kepada pemilik ruang kerja.",
    done: "Hermes sudah tertaut. Lihat status pemeriksaan akses di Pengaturan > Server.",
  },
  help: {
    companion: "Hubungkan instalasi Hermes terpisah ke ruang kerja yang sudah ada",
    usage: "Cara pakai: novogent <command> [opsi]",
    onboard: "Instal Novogent di komputer ini, atau jalankan ulang instalasinya",
    doctor: "Periksa komputer ini, Hermes, dan instalasinya tanpa mengubah apa pun",
    repair: "Cari Hermes lagi dan atasi yang menghalangi koneksi Novogent ke sana",
    status: "Tampilkan info instalasi, termasuk apakah server merespons",
    control: "Jalankan, hentikan, atau mulai ulang server (beserta tunnel-nya)",
    logs: "Tampilkan output server; -f untuk terus mengikutinya, --tunnel untuk output tunnel",
    update:
      "Instal versi ini lalu mulai ulang; Hermes diperbarui dulu jika versi ini memerlukannya, atau dengan --hermes",
    updateCheck:
      "Coba pembaruan pada salinan data dan tampilkan apa yang akan terjadi; versi yang berjalan tidak diubah",
    rollback: "Kembali ke versi yang terinstal sebelum ini",
    connect: "Ubah cara orang membuka Novogent",
    quick: "Buka alamat publik sementara tanpa akun Cloudflare, sampai Ctrl+C ditekan",
    serve: "Jalankan server di terminal ini (perintah yang dipakai layanan)",
    uninstall: "Hapus layanan dan versi yang terinstal; --purge juga menghapus datanya",
    backup: "Cadangkan seluruh instalasi sekarang, sama seperti pencadangan terjadwal",
    restore: "Ganti data instalasi ini dengan isi cadangan; kunci pemulihannya akan diminta",
    options: "Opsi:",
    home: "Folder instalasi (default ~/.novogent)",
    lang: "Bahasa pesan di terminal",
    yes: "Jangan tanyakan apa pun, pakai jawaban default untuk setiap pertanyaan",
    access: "Cara orang membuka Novogent, tanpa ditanya",
    memory: "Siapkan Honcho untuk memori di Docker, atau tidak, tanpa ditanya",
  },
  system: {
    title: "Komputer ini",
    checking: "Memeriksa komputer ini",
    checked: "Komputer sudah diperiksa",
    lowMemory: "RAM komputer ini kurang dari 2 GB. Bot bisa berjalan lambat atau berhenti.",
    lowDisk: "Ruang disk yang kosong kurang dari 5 GB.",
    inContainer:
      "Tampaknya ini container. Di dalam container, image Novogent (deploy/docker) lebih mudah dipakai.",
  },
  node: {
    looking: "Mencari Node untuk menjalankan server Novogent",
    hermes: "Node {{version}} dari Hermes",
    system: "Node {{version}} di komputer ini ({{path}})",
    installing: "Meminta Hermes menginstal Node miliknya",
    installFailed: "Hermes gagal menginstal Node (kode keluar {{code}}).",
    missing:
      "Node {{min}} atau yang lebih baru tidak ada di Hermes maupun di komputer ini, dan Hermes gagal menginstalnya.",
  },
  report: {
    os: "{{name}} ({{arch}})",
    memory: "RAM: {{free}} GB kosong dari {{total}} GB",
    disk: "Disk: {{free}} GB kosong",
    service: "Layanan latar belakang: {{manager}}",
    serviceNone:
      "Tidak ada pengelola layanan latar belakang; Novogent hanya berjalan selama terminalnya terbuka",
    linger:
      "Layanan milik {{user}} berhenti saat keluar dari sesi. Agar Novogent tetap berjalan, jalankan sekali: sudo loginctl enable-linger {{user}}",
    container: "Berjalan di dalam container",
    root: "Berjalan sebagai root. Akun biasa lebih aman untuk Bot.",
    tools: "Ditemukan: {{tools}}",
    hermesNone: "Tidak ada Hermes di komputer ini",
    hermesBroken: "tidak bisa berjalan: {{error}}",
    hermesMethod: "diinstal dengan {{method}} di {{dir}}",
    hermesOld: "lebih lama dari {{min}}, versi Hermes terlama yang didukung Novogent",
    hermesNoClient: "Hermes ini tidak punya klien gateway untuk Node; perbarui dulu",
    hermesDesktop: "Aplikasi desktop Hermes terinstal: {{path}}",
    hermesContainer: "Ada container Hermes yang berjalan: {{name}}",
    homeMissing: "{{path}} belum ada",
    home: "{{path}}",
    homeProfiles_other: "{{count}} agen: {{names}}",
    homeModel: "Model: {{model}} ({{provider}})",
    homeNoModel: "Belum ada model yang dipilih",
    homeGatewayUp: "Gateway berjalan (v{{version}})",
    homeGatewayDown: "Gateway tidak berjalan",
    homePluginOn: "Plugin Novogent aktif ({{target}})",
    homePluginOff: "Plugin Novogent sudah tertaut tetapi nonaktif ({{target}})",
    homeBotMode: "Sudah berisi Bot Novogent",
  },
  hermes: {
    title: "Hermes",
    looking: "Mencari Hermes",
    shared:
      "Dihentikan karena perubahan pada Hermes bisa mengganggu pekerjaan di {{names}}. Periksa instalasi mana saja yang memakai Hermes yang sama sebelum memperbarui atau memperbaikinya.",
    unknown: "instalasi lokal yang tidak dikenali",
    found_other: "{{count}} instalasi Hermes ditemukan",
    oldQuestion: "Hermes {{version}} lebih lama dari {{min}}. Apa yang ingin Anda lakukan?",
    update: "Perbarui Hermes ini",
    install: "Instal Hermes baru dengan penginstal resminya",
    stop: "Berhenti di sini",
    stopHint: "Instal Hermes sendiri, lalu jalankan lagi",
    missingQuestion:
      "Tidak ada Hermes yang bisa dipakai Novogent di komputer ini. Instal sekarang?",
    namedBroken:
      "Hermes yang dipilih untuk Novogent tidak bisa berjalan ({{bin}}: {{problem}}). Tidak ada yang diubah. Perbaiki Hermes itu atau pilih yang lain, lalu jalankan lagi.",
    namedNoClient:
      "Hermes yang dipilih untuk Novogent ({{bin}}) tidak punya klien gateway untuk Novogent. Tidak ada yang diubah. Perbarui Hermes itu atau pilih yang lain, lalu jalankan lagi.",
    stopped: "Dihentikan. Instal Hermes ({{url}}), lalu jalankan lagi novogent onboard.",
    stopped_app:
      "Dihentikan. Instal Hermes ({{url}}), lalu ulangi instalasi Novogent di komputer ini.",
    updating: "Memperbarui Hermes dengan pembaru bawaannya",
    updateFailed: "Pembaruan Hermes berakhir dengan kode {{code}}.",
    installing: "Menjalankan penginstal Hermes ({{url}})",
    installFailed: "Penginstal Hermes berakhir dengan kode {{code}}.",
    installed: "Hermes terinstal",
    notSettled:
      "Masih belum ada Hermes yang bisa dipakai Novogent, bahkan setelah instalasi dan pembaruan. Periksa dengan novogent doctor.",
    notSettled_app:
      "Masih belum ada Hermes yang bisa dipakai Novogent, bahkan setelah instalasi dan pembaruan. Di menu, buka Novogent di komputer ini > Periksa komputer ini.",
    preparing: "Menyiapkan Hermes untuk ruang kerja",
    prepared: "Hermes siap",
  },
  home: {
    title: "Folder data Hermes",
    question: "Bot ruang kerja ini akan disimpan di mana?",
    separate: "Di folder data Hermes tersendiri (disarankan)",
    separateHint: "{{path}}; Hermes Anda tidak berubah",
    existing: "Di Hermes Anda",
    existingHint_other: "{{path}}; {{count}} agen di dalamnya menjadi Bot",
    existingNew: "{{path}}, dibuat sekarang",
    sharedGateway: "Gateway Hermes Anda sedang berjalan; Novogent ikut memakainya.",
  },
  workspace: {
    question: "Folder untuk file dan proyek Bot",
    absolute: "Masukkan path lengkap: diawali /, atau huruf drive di Windows.",
    inRepository:
      "{{repository}} adalah repositori git. Bot yang bekerja di dalamnya akan menganggap repositori itu sebagai proyeknya.",
  },
  port: {
    invalid: "{{port}} bukan nomor port (1 sampai 65535).",
    moved: "Port {{from}} sudah dipakai; Novogent memakai {{to}}.",
    busy: "Port {{port}} sedang dipakai program lain.",
  },
  access: {
    question: "Bagaimana orang akan membuka Novogent?",
    addressUsed: "Alamat ini dipakai ruang kerja lain. Pilih hostname lain.",
    invalidHostname: "Masukkan hostname seperti novogent.example.com, tanpa https://.",
    local: {
      label: "Hanya komputer ini",
      hint: "http://localhost; akses dari tempat lain bisa ditambahkan kapan saja di Pengaturan > Akses jarak jauh, atau dengan novogent connect",
      hint_app:
        "http://localhost; akses dari tempat lain bisa ditambahkan kapan saja lewat menu “Novogent di komputer ini”",
    },
    lan: {
      label: "Jaringan lokal",
      hint: "Ponsel di jaringan yang sama membuka {{address}}",
      none: "Komputer ini tidak punya alamat jaringan lokal.",
      passkeys:
        "Browser hanya mengizinkan kunci sandi dan notifikasi lewat HTTPS atau di localhost. Di alamat jaringan lokal, masuk dengan kata sandi.",
    },
    cloudflare: {
      label: "Cloudflare Tunnel (disarankan untuk akses dari tempat lain)",
      hint: "Alamat https tetap di domain Anda tanpa membuka port; perlu akun Cloudflare yang memuat domain itu",
      hostname: "Alamat di domain Anda",
      downloading: "Mengunduh cloudflared",
      downloaded: "cloudflared terunduh",
      needsLogin:
        "Masuk ke Cloudflare perlu browser. Jalankan novogent connect di terminal, atau pilih cara dengan token (cloudflare-token).",
      loginNote:
        "Halaman Cloudflare akan terbuka di browser: masuk, pilih domainnya, lalu setujui. Jika browser tidak terbuka, buka tautan yang ditampilkan cloudflared.",
      loginFailed: "Login Cloudflare belum selesai.",
      downloadFailed: "Gagal mengunduh cloudflared.",
      creating: "Menyiapkan tunnel",
      tunnelFailed: "Gagal menyiapkan tunnel.",
      routing: "Mengarahkan alamat ke tunnel",
      recordExists: "{{host}} sudah mengarah ke tempat lain. Arahkan ke tunnel ini saja?",
      routeFailed: "Gagal membuat data DNS.",
    },
    cloudflareToken: {
      label: "Cloudflare Tunnel dengan token",
      hint: "Buat tunnel di dasbor Cloudflare, lalu tempel tokennya; tidak perlu browser di sini",
      steps:
        "1. Di dasbor Cloudflare: Zero Trust > Networks > Tunnels > Create a tunnel (Cloudflared).\n2. Tambahkan public hostname dan isi service-nya dengan {{service}}\n3. Salin token dari perintah instalasi yang ditampilkan di sana (teks panjang setelah --token).",
      token: "Token tunnel",
      invalid: "Itu sepertinya bukan token tunnel.",
    },
    tailscale: {
      label: "Tailscale (jaringan pribadi)",
      ready: "Perangkat Anda di tailnet membuka https://{{name}}",
      stopped: "Tailscale terinstal tetapi belum terhubung. Jalankan tailscale up dulu.",
      missing: "Tailscale belum terinstal (tailscale.com/download).",
      serving: "Mengaktifkan alamat tailnet",
      serveFailed:
        "tailscale serve gagal. HTTPS mungkin perlu diaktifkan untuk tailnet di konsol admin Tailscale. Agar bisa dipakai tanpa sudo, jalankan sekali: sudo tailscale set --operator=$USER",
    },
    proxy: {
      address:
        "Alamat IP komputer proxy (hanya alamat ini yang dipercaya Novogent soal siapa yang berkunjung)",
      invalidAddress: "Masukkan alamat IP, misalnya 192.168.1.10.",
      label: "Domain dan reverse proxy sendiri",
      hint: "Caddy, nginx, Traefik, atau proxy lain di depan komputer ini",
      url: "Alamat yang dibuka orang",
      invalid: "Masukkan alamat lengkap, misalnya https://novogent.example.com.",
      remote:
        "Apakah proxy berjalan di komputer lain? Jika ya, Novogent akan menerima koneksi dari jaringan, tidak hanya dari komputer ini.",
      snippet: "Pengaturan proxy (juga disimpan di {{folder}})",
    },
  },
  app: {
    installing: "Menginstal Novogent",
    installed: "Novogent {{folder}} terinstal",
  },
  plugin: {
    enabling: "Mengaktifkan plugin Hermes milik Novogent",
    enabled: "Plugin aktif",
    keptFolder: "Folder plugin tidak diubah",
    keptFolderNote:
      "Hermes sudah punya folder plugins/novogent sendiri, jadi folder itu tidak diubah. Hapus folder itu lalu jalankan lagi untuk memakai plugin versi ini.",
    reloading: "Memuat plugin baru ke Hermes",
    reloaded_other: "Hermes menjalankan plugin baru untuk {{count}} Bot",
    noGateway: "Gateway Hermes tidak berjalan; plugin baru akan dimuat saat gateway dijalankan",
    notReloaded: "Hermes masih memakai plugin sebelumnya",
    reloadFailed:
      "Hermes masih memakai plugin sebelumnya untuk {{bots}} sampai gateway-nya dimulai ulang (hermes gateway restart).",
    reloadFailed_app:
      "Hermes masih memakai plugin sebelumnya untuk {{bots}} sampai gateway-nya dimulai ulang, misalnya saat komputer ini dimulai ulang.",
  },
  gateway: {
    installing: "Menyiapkan gateway Hermes sebagai layanan",
    installed: "Layanan gateway Hermes siap",
    failed:
      "Gagal menyiapkan layanan gateway Hermes; server Novogent akan menjalankan gateway saat diperlukan",
    stopping: "Menghentikan gateway Hermes untuk Bot Novogent",
    stopped: "Gateway Hermes berhenti",
    notStopped:
      "Gateway Hermes belum berhenti; semua Bot di sana tetap bekerja sampai gateway berhenti",
    checking: "Memeriksa koneksi Novogent ke Hermes",
    reachable: "Novogent terhubung ke Hermes",
    unreachable: "Novogent tidak bisa terhubung ke Hermes",
    reasonTitle: "Pesan dari Hermes",
    repairLater:
      "Bot tidak bisa menjawab sampai Novogent terhubung ke Hermes. Setelah penyebab di atas teratasi, jalankan novogent repair untuk memeriksa dan memperbaiki koneksinya.",
    repairLater_app:
      "Bot tidak bisa menjawab sampai Novogent terhubung ke Hermes. Setelah penyebab di atas teratasi, pilih Novogent di komputer ini > Perbaiki koneksi ke Hermes di menu untuk memeriksa dan memperbaikinya.",
  },
  service: {
    installing: "Menyiapkan layanan latar belakang",
    installed: "Layanan siap ({{manager}})",
    starting: "Menjalankan Novogent",
    started: "Novogent berjalan",
    unavailable:
      "Komputer ini tidak punya pengelola layanan latar belakang; jalankan Novogent sendiri.",
    linger:
      "Layanan milik {{user}} berhenti saat keluar dari sesi. Agar Novogent tetap berjalan, jalankan sekali: sudo loginctl enable-linger {{user}}",
    lingerOn: "Novogent tetap berjalan setelah Anda keluar dari sesi",
    runYourself: "Jalankan Novogent dengan",
  },
  health: {
    waiting: "Menunggu server merespons",
    up: "Server merespons (v{{version}})",
    timeout: "Server tidak merespons dalam 90 detik",
    failed: "Novogent gagal dijalankan.",
    logsTitle: "Lihat penyebabnya dengan",
  },
  done: {
    title: "Novogent siap",
    open: "Buka {{url}}",
    addresses: "Bisa juga dibuka di:",
    ownerLink:
      "Buat akun pemilik ruang kerja lewat tautan ini; kode penyiapannya sudah disertakan:",
    ownerCode: "Kode penyiapan, jika Anda mengetik alamatnya sendiri: {{code}}",
    model: "Setelah itu aplikasi akan meminta akun model, dan Bot pertama menunggu di chat-nya.",
    connectLater: "Untuk membukanya dari ponsel atau tempat lain: novogent connect",
    outro: "Selesai.",
  },
  onboard: {
    title: "Novogent {{version}}",
    again:
      "Novogent {{version}} sudah terinstal di {{home}}. Kali ini data ruang kerja tetap dipertahankan dan hanya pilihan Anda yang diubah.",
    applying: "Menginstal",
    stopped: "Instalasi dihentikan.",
  },
  doctor: {
    title: "Pemeriksaan Novogent",
    noInstall: "Novogent belum terinstal di {{home}} (novogent onboard).",
    noInstall_app: "Novogent belum terinstal di {{home}}.",
    done: "Pemeriksaan selesai; tidak ada yang diubah.",
  },
  status: {
    title: "Instalasi",
    version: "Versi {{version}} ({{root}})",
    address: "Alamat: {{url}}",
    access: "Dibuka lewat: {{kind}}",
    workspace: "Folder kerja: {{path}}",
    hermes: "Hermes: {{bin}}, folder data {{home}}",
    server: "Layanan server: {{state}}",
    tunnel: "Layanan tunnel: {{state}}",
    noService: "Tanpa layanan latar belakang; dijalankan manual",
    up: "Merespons (v{{version}})",
    down: "Tidak merespons",
    ownerLink: "Pendaftaran pemilik (sampai ada akun pertama): {{link}}",
    memory: "Memori (Honcho): {{url}}, {{state}}",
    memoryUp: "berjalan",
    memoryDown: "berhenti",
    memoryUnknown: "Docker tidak merespons",
    kinds: {
      local: "hanya komputer ini",
      lan: "jaringan lokal",
      cloudflare: "Cloudflare Tunnel",
      "cloudflare-token": "Cloudflare Tunnel dengan token",
      tailscale: "Tailscale",
      proxy: "domain dan reverse proxy sendiri",
    },
  },
  manage: {
    notInstalled: "Novogent tidak terinstal di {{home}} (novogent onboard).",
    notInstalled_app: "Novogent tidak terinstal di {{home}}.",
    noService: "Instalasi ini tidak punya layanan latar belakang; jalankan dengan novogent serve.",
    noService_app:
      "Instalasi ini berjalan tanpa layanan latar belakang, jadi aplikasi tidak bisa menjalankan atau menghentikannya.",
    started: "Dijalankan",
    stopped: "Dihentikan",
    restarted: "Dimulai ulang",
    restartYourself: "Mulai ulang novogent serve yang sedang berjalan untuk memakai versi baru.",
    restartYourself_app: "Mulai ulang Novogent di tempatnya berjalan untuk memakai versi baru.",
  },
  memory: {
    ask: "Siapkan memori di komputer ini? Novogent akan mengunduh Honcho, layanan yang menjalankan memori, ke Docker sekarang, lalu menjalankannya setelah Anda memilih model untuk memori di aplikasi.",
    preparing: "Mengunduh Honcho untuk memori (pertama kali perlu beberapa menit)",
    prepared: "Honcho untuk memori sudah diunduh",
    turnOn:
      "Untuk mengaktifkan memori, buka Pengaturan > Memori di aplikasi, pilih modelnya, lalu pilih “Siapkan memori”.",
    elsewhere:
      "Memori berjalan di Honcho. Di Linux dan macOS, Novogent menyiapkannya sendiri; di sini, hubungkan Honcho yang Anda jalankan lewat Pengaturan > Memori di aplikasi.",
    docker: {
      missing:
        "Memori berjalan di Honcho dalam Docker, dan komputer ini tidak punya Docker. Instal Docker beserta Compose, lalu siapkan memori lewat Pengaturan > Memori di aplikasi.",
      stopped:
        "Memori berjalan di Honcho dalam Docker, dan Docker sedang tidak berjalan. Jalankan Docker, lalu siapkan memori lewat Pengaturan > Memori di aplikasi.",
      denied:
        "Memori berjalan di Honcho dalam Docker, dan Docker menolak akun sistem ini. Tambahkan akunnya ke grup docker, lalu siapkan memori lewat Pengaturan > Memori di aplikasi.",
    },
    problems: {
      unsupported: "Novogent hanya bisa menyiapkan sendiri Honcho untuk memori di Linux dan macOS.",
      noDocker: "Docker beserta Compose tidak ada.",
      dockerStopped: "Docker tidak berjalan.",
      dockerDenied: "Docker menolak akun sistem ini.",
      portsBusy: "Port untuk Honcho sedang dipakai program lain.",
      download:
        "Gagal mengunduh Honcho untuk memori; coba lagi lewat Pengaturan > Memori di aplikasi.",
      start: "Honcho untuk memori gagal dijalankan.",
      timeout: "Honcho untuk memori tidak merespons tepat waktu.",
      database: "Database memori tidak bisa dibaca atau ditulis.",
    },
    failed:
      "Gagal menyiapkan Honcho untuk memori; coba lagi lewat Pengaturan > Memori di aplikasi.",
    updating: "Memperbarui Honcho untuk memori",
    updated: "Honcho untuk memori sudah versi terbaru",
    updateFailed: "Honcho untuk memori tidak diperbarui",
    updateFailedNote:
      "Honcho untuk memori tetap berjalan dengan versi sebelumnya. Pastikan Docker berjalan, lalu perbarui lagi.",
  },
  update: {
    title: "Memperbarui Novogent",
    done: "Diperbarui.",
    same: "Novogent {{version}} sudah menjalankan build ini.",
    older:
      "Paket ini berisi versi {{version}}, lebih lama dari {{installed}} yang terinstal. Untuk kembali ke versi sebelumnya, pakai novogent rollback.",
    older_app:
      "Aplikasi ini berisi versi {{version}}, lebih lama dari {{installed}} yang terinstal. Untuk kembali ke versi sebelumnya, pilih Novogent di komputer ini > Kembali ke versi sebelumnya di menu.",
    busy: "Pencadangan atau pemulihan sedang berjalan. Perbarui setelah selesai.",
    checkTitle: "Memeriksa pembaruan ke Novogent {{version}}",
    checkInstalled: "Paket versi baru berhasil diinstal",
    checkBefore: "Sebelum memperbarui",
    checkOneWay:
      "Pembaruan ini memberi Bot identitas baru, dan novogent rollback tidak bisa mengembalikannya setelah pembaruan berhasil. Buat dulu salinan disk komputer ini.",
    checkHermes:
      "Pembaruan ini juga membawa Hermes ke versi terbaru, dan itu tidak bisa dikembalikan.",
    checkUntried:
      "Pemeriksaan ini tidak bisa mencoba menjalankan versi baru. Jika versi baru gagal dijalankan, pembaruan memulihkan versi sekarang.",
    checkDone:
      "Pembaruan berhasil pada salinan data Anda. Tidak ada yang berubah: Novogent {{version}} tetap berjalan. Jalankan novogent update untuk menginstalnya.",
    checkFailed:
      "Pembaruan akan berhenti di sini. Tidak ada yang berubah: Novogent {{version}} tetap berjalan.",
    diskFilled:
      "Disk penuh saat database memori sedang disimpan. Kosongkan sebagian ruang disk, lalu perbarui lagi.",
    noRoom:
      "Pembaruan perlu ruang kosong {{needed}} di disk ini, sedangkan yang tersedia {{free}}.",
    hermesNeeded:
      "Versi ini perlu Hermes {{min}} atau yang lebih baru, sedangkan yang terinstal {{version}}. Hermes diperbarui setelah versi baru dicoba pada salinan data Anda.",
    hermesOld:
      "Hermes masih versi {{version}}, sedangkan versi Novogent ini perlu {{min}} atau yang lebih baru. Novogent tidak diubah. Perbarui Hermes, lalu perbarui Novogent lagi.",
    hermesUntested:
      "Versi Novogent ini belum diuji dengan Hermes {{version}}; versi terbaru yang sudah diuji {{tested}}. Lihat Pengaturan > Server untuk mengetahui apakah ada bagian Novogent yang terdampak.",
    stopping: "Menghentikan server",
    stopped: "Server berhenti",
    saving: "Menyimpan database dalam kondisi sekarang",
    saved: "Database disimpan di {{file}}",
    savingMemory: "Menyimpan database memori",
    memorySaved: "Database memori disimpan di {{file}}",
    memoryNotSaved:
      "Gagal menyimpan database memori, jadi kali ini memori tetap di versi sekarang.",
    memoryKept: "Memori tetap di versi sekarang karena databasenya tidak bisa disimpan lebih dulu.",
    trying: "Mencoba perubahan database versi baru pada salinannya",
    tried_other: "{{count}} perubahan database berhasil diterapkan",
    noChanges: "Versi ini tidak mengubah apa pun di database",
    transferring: "Memverifikasi identitas Bot dan data ruang kerja",
    transferred: "Data ruang kerja dan tautan Bot terverifikasi",
    incompatible: "Build ini tidak bisa membuka semua ruang kerja. Pilih build yang mendukungnya.",
    protected:
      "Instalasi ini berisi ruang kerja lain. Hapus instalasinya tanpa menghapus data ruang kerja itu.",
    savedTransfer: "Database lama untuk build ini sudah ada. File pemulihannya tetap disimpan.",
    uncertain:
      "Sebagian data gagal diverifikasi. Pakai instalasi Hermes, riwayat Bot, dan ruang kerja yang asli.",
    unverified: {
      home: "{{subject}} berbeda dari saat instalasi ini disiapkan. Kembalikan folder data Hermes, tautan plugin, dan folder kerja yang asli, lalu perbarui lagi.",
      renamed:
        "Bot {{subject}} dulu punya nama lain, jadi data lamanya tidak bisa dibedakan dari data Bot lain.",
      older:
        "{{subject}} lebih lama daripada Bot dengan nama itu, jadi mungkin milik Bot sebelumnya. Folder data Hermes hasil salinan atau pemulihan juga terlihat lebih baru daripada datanya.",
      history:
        "Tindakan yang tercatat untuk Bot {{subject}} ada di riwayat Bot lain, jadi mungkin milik Bot itu.",
      folder: "{{subject}} hanya berupa tautan. Ganti dengan folder aslinya, lalu perbarui lagi.",
      database: "Database ini tidak dibuat oleh versi yang pernah dirilis ({{subject}}).",
      record: "Data ini tidak bisa dibaca: {{subject}}.",
      changed: "{{subject}} berubah saat pembaruan berjalan. Perbarui lagi.",
    },
    deletedBots:
      "Data dan file Bot yang sudah dihapus disimpan dengan identitasnya masing-masing: {{names}}.",
    severalPeople:
      "Sekarang setiap orang punya chat sendiri. Chat yang sudah ada tetap pada pemilik pertama, dan semua akun lain bisa chat dengan setiap Bot dan memberinya tugas. Ubah ini di Pengaturan > Orang.",
    unclaimed_other:
      "Pembuat {{count}} rutinitas dan kartu tidak diketahui, jadi untuk sementara hanya bisa membaca. Buka dan simpan satu per satu agar bisa bertindak atas nama Anda.",
    trialFailed: "Perubahan database versi baru gagal pada salinannya",
    stoppedBy: "Penyebab pembaruan berhenti",
    unchanged:
      "Tidak ada yang berubah: Novogent {{version}} berjalan lagi dengan data seperti semula.",
    stillDown:
      "Tidak ada yang berubah, tetapi Novogent {{version}} tidak merespons saat dijalankan lagi. Lihat penyebabnya dengan novogent logs.",
    stillDown_app:
      "Tidak ada yang berubah, tetapi Novogent {{version}} tidak merespons saat dijalankan lagi. Lihat penyebabnya lewat Novogent di komputer ini > Output server di menu.",
    waiting: "Menunggu Novogent {{version}} merespons",
    noAnswer: "Novogent {{version}} tidak merespons",
    didNotStart: "Novogent {{version}} gagal dijalankan.",
    serverOutput: "Output terakhir server:",
    reverting: "Mengembalikan ke {{version}}, dengan database seperti sebelum pembaruan",
    reverted:
      "Novogent {{version}} berjalan lagi dengan data seperti sebelum pembaruan. Pembaruan tidak diterapkan.",
    revertFailed:
      "Novogent {{version}} juga gagal dijalankan. Database seperti sebelum pembaruan ada di {{file}}. Lihat penyebabnya dengan novogent logs.",
    revertFailed_app:
      "Novogent {{version}} juga gagal dijalankan. Database seperti sebelum pembaruan ada di {{file}}. Lihat penyebabnya lewat Novogent di komputer ini > Output server di menu.",
    cannotRevert:
      "Tidak ada versi sebelumnya yang bisa dipulihkan. Lihat penyebabnya dengan novogent logs.",
    cannotRevert_app:
      "Tidak ada versi sebelumnya yang bisa dipulihkan. Lihat penyebabnya lewat Novogent di komputer ini > Output server di menu.",
  },
  connect: {
    title: "Cara orang membuka Novogent",
    address: "Alamat baru",
    done: "Novogent kini bisa dibuka di {{url}}.",
  },
  quick: {
    starting: "Membuka alamat sementara",
    ready: "Alamat sementara (sampai Ctrl+C ditekan)",
    temporary:
      "Siapa pun yang tahu alamat ini bisa membuka halaman login. Alamatnya berganti setiap kali dijalankan; untuk alamat tetap, pakai novogent connect.",
    closed: "Alamat sementara sudah ditutup.",
  },
  backup: {
    title: "Mencadangkan Novogent",
    off: "Cadangan belum punya kunci pemulihan. Aktifkan lewat Pengaturan > Cadangan di aplikasi; kuncinya hanya ditampilkan sekali.",
    steps: {
      hermes:
        "Mencadangkan Hermes: setiap Bot beserta percakapan, memori, keahlian, rutinitas, dan info login",
      database: "Mencadangkan database dan data rahasia Novogent",
      memory: "Mencadangkan database memori",
      archive: "Mengenkripsi cadangan dengan kunci pemulihan, termasuk folder kerja",
      folder: "Menyalinnya ke folder cadangan",
      s3: "Mengunggah ke penyimpanan",
    },
    problems: {
      off: "Cadangan belum punya kunci pemulihan.",
      notInstalled: "Novogent tidak terinstal di sini.",
      busy: "Pencadangan atau pemulihan lain sedang berjalan.",
      hermes: "Hermes gagal mencadangkan datanya.",
      database: "Database Novogent tidak bisa dibaca.",
      archive: "Gagal menulis file cadangan. Periksa ruang disk yang kosong.",
    },
    done: "Dicadangkan: {{file}} ({{size}})",
    missingMachines:
      "Cadangan ini tidak memuat data dari satu atau beberapa instalasi Hermes. Periksa koneksinya di Pengaturan > Server, lalu cadangkan lagi.",
    missingMemory: "Database memori tidak ada di cadangan ini: Honcho sedang tidak berjalan.",
    missingHermesFiles: "Hermes tidak menyertakan sebagian filenya; sisanya ada di cadangan.",
    folderFailed: "Gagal menyalin ke folder cadangan.",
    s3Failed: "Gagal mengunggah ke penyimpanan.",
  },
  restore: {
    title: "Memulihkan cadangan",
    noFile: "Tidak ada file di {{file}}.",
    askKey: "Kunci pemulihan cadangan",
    notAKey: "Kunci pemulihan diawali dengan AGE-SECRET-KEY-PQ-1.",
    fetching: "Mengunduh cadangan dari penyimpanan",
    opening: "Membuka cadangan",
    opened: "Cadangan yang dibuat {{date}} sudah dibuka",
    wrongKey: "Kunci pemulihan ini tidak cocok dengan cadangannya.",
    notABackup: "File ini bukan cadangan Novogent, atau filenya rusak.",
    summaryTitle: "Isi cadangan",
    summary: "Dibuat {{date}} oleh Novogent {{novogent}}, dengan Hermes {{hermes}}.",
    summaryMemory: "Database memori ada di dalamnya.",
    summaryNoMemory: "Database memori tidak ada di dalamnya.",
    undoPoint: "Mencadangkan instalasi ini dulu agar pemulihan bisa diurungkan",
    undoPointMade: "Cadangan instalasi ini ada di {{file}}",
    stopping: "Menghentikan Novogent beserta semua Bot",
    steps: {
      hermes: "Memulihkan Hermes: setiap Bot beserta percakapan, memori, dan info login",
      database: "Memulihkan database dan data rahasia Novogent",
      workspace: "Memulihkan folder kerja",
      memory: "Memulihkan database memori dan menjalankan Honcho",
    },
    hermesNote: "File yang tidak disertakan Hermes:",
    hermesRefused:
      "Hermes menolak cadangan ini dan tidak memulihkan apa pun. Instalasi ini tidak berubah.",
    unchanged: "Novogent berjalan lagi seperti semula.",
    startYourself: "Jalankan lagi Novogent: instalasi ini tidak punya layanan yang menjalankannya.",
    workspaceAside: "Folder kerja yang tadinya di sini sekarang ada di {{folder}}.",
    memoryFailed:
      "Gagal memulihkan Honcho untuk memori: {{problem}} Bot tidak bisa membuka memori sampai Honcho berjalan lagi.",
    done: "Dipulihkan. Untuk mengurungkannya, pulihkan {{file}} dengan kunci pemulihan yang sama.",
    failed: "Pemulihan berhenti sebelum selesai.",
    undo: "Sebagian isi cadangan sudah dipulihkan. Untuk kembali seperti semula, pulihkan {{file}} dengan kunci pemulihan yang sama.",
  },
  rollback: {
    incompatible:
      "Versi ini tidak bisa membaca ID Bot ruang kerja. Pulihkan versi sebelumnya beserta database dan folder ruang kerjanya sendiri.",
    none: "Tidak ada versi sebelumnya yang bisa dipulihkan.",
    done: "Sudah kembali ke {{folder}}.",
  },
  repair: {
    title: "Memperbaiki koneksi Novogent ke Hermes",
    noVersion:
      "Instalasi ini tidak punya versi yang bisa diperbaiki; jalankan novogent onboard untuk menginstalnya lagi.",
    noVersion_app:
      "Instalasi ini tidak punya versi yang bisa diperbaiki; instal lagi lewat Novogent di komputer ini > Jalankan ulang instalasi di menu.",
    moved: "Novogent kini menjalankan Hermes dari {{to}} (sebelumnya {{from}})",
    gateway: "Memperbarui layanan gateway Hermes",
    gatewayStarted: "Layanan gateway Hermes sudah terbaru dan berjalan",
    gatewayFailed: "Layanan gateway Hermes gagal dijalankan",
    noGatewayService:
      "Tidak ada layanan gateway di folder data Hermes ini; server Novogent yang menjalankan gateway",
    done: "Diperbaiki: Novogent terhubung ke Hermes.",
    notDone:
      "Novogent masih tidak bisa terhubung ke Hermes; penyebabnya ada di pesan Hermes di atas.",
    stopped: "Perbaikan dihentikan.",
  },
  uninstall: {
    purgeQuestion:
      "Hapus {{home}} beserta database ruang kerja, data rahasianya, dan folder data Hermes milik Novogent? Tindakan ini tidak bisa diurungkan.",
    keptData:
      "Novogent dihapus. Data ruang kerja tetap ada di {{home}}; novogent onboard akan menemukannya lagi.",
    keptData_app:
      "Novogent dihapus. Data ruang kerja tetap ada di {{home}} dan akan ditemukan lagi jika Novogent diinstal ulang di komputer ini.",
    purged: "Novogent dihapus beserta semua datanya.",
  },
};
