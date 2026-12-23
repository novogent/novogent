import type { Translated } from "../../translation";

export const settings: Translated = {
  title: "設定",
  loadError: "現在、サーバーに接続できません。起動しているか確認して、もう一度お試しください。",
  hermesOffline: "現在、Hermesに接続できません。起動しているか確認して、もう一度お試しください。",
  repair: {
    intro:
      "修復では、Hermesを探し直し、ゲートウェイサービスをアップデートして、接続を確認します。ワークスペースのデータは変わりません。",
    start: "接続を修復",
    running: "修復中…",
    reason: "Hermesからのメッセージ",
    done: "修復しました。NovogentからHermesに再び接続できます。",
    restarting: "修復しました。反映するため、Novogentを再起動中…",
    notDone: "NovogentからまだHermesに接続できません。原因は、上の最後の手順に表示されています。",
    failed: "修復が途中で止まりました。もう一度お試しください。",
    notInstalled: "このサーバーは、Novogentが修復できる方法でインストールされていません。",
  },
  readOnly: "変更できるのは、Novogentをセットアップした人だけです。",
  mainBot: {
    fallback: "メインボット",
  },
  sections: {
    label: "設定の項目",
    setup: "セットアップ",
    account: "アカウント",
    company: "ワークスペース",
    models: "モデル",
    notifications: "通知",
    security: "セキュリティ",
    remoteAccess: "リモートアクセス",
    backups: "バックアップ",
    memory: "メモリ",
    server: "サーバー",
    about: "Novogentについて",
  },
  frame: {
    person: "{{name}}、{{title}}",
    line: "{{company}} · {{person}}",
  },
  index: {
    titleEmail: "{{title}} · {{email}}",
    companyAndBots: "ワークスペースとボット",
    access: "アクセスとセキュリティ",
    services_other: "{{count}}件のサービス",
    quiet: "サイレント時間: {{start}}〜{{end}}",
    devices_other: "{{count}}台のデバイス",
    version: "バージョン{{version}}",
    serverHealthy: "正常",
    serverDegraded: "要確認",
    serverUnreachable: "Hermesに接続できません",
  },
  account: {
    title: "アカウント",
    intro: "名前と画像は、このワークスペースのメンバーに表示されます。",
  },
  company: {
    title: "ワークスペース",
    intro: "名前、色、ロゴは、このワークスペースの全員に同じものが表示されます。",
    name: "名前",
    nameHint: "ワークスペースのアイコンの横、メニュー、「ワークスペース」ページに表示されます。",
    nameFailed: "名前を保存できませんでした。もう一度お試しください。",
    saveName: "名前を保存",
    timeZone: "タイムゾーン",
    timeZoneNote:
      "新しいルーティンと週間レポートに、このタイムゾーンを使います。すでにあるルーティンのタイムゾーンは変わりません。",
    timeZoneFailed: "タイムゾーンを保存できませんでした。もう一度お試しください。",
    contents: "このワークスペースの内容",
    teams: "チーム",
    budget: "予算",
    monthlyLimit: "月の上限",
    noLimit: "なし",
    spent: "今月の支出",
    spentShare: "{{spent}} · {{share}}%",
  },
  rows: {
    models: "モデル",
    modelsNone: "まだありません",
    bots: "ボット",
    people: "メンバー",
    transfer: "移行と引き継ぎ",
    server: "サーバー",
    remoteAccess: "リモートアクセス",
    backups: "バックアップ",
    backupsOn: "オン",
    backupsOff: "オフ",
    security: "ログインとセキュリティ",
    changes: "変更履歴",
    about: "Novogentについて",
  },
  chat: {
    title: "チャット",
    steps: "作業中の手順を表示",
    stepsNote: "オフにすると、最新の手順だけが表示されます。タップするとすべて見られます。",
    lookout: "作業中のひとことメモ",
    lookoutNote:
      "ボットが長めの作業を終えると、チャットを軽く見直して、見落とすと困ることを1つだけ知らせる場合があります。見直しには、そのボットのモデルを使います。",
  },
  appearance: {
    title: "外観",
    theme: "テーマ",
    system: "システム",
    light: "ライト",
    dark: "ダーク",
    sample: "あ",
    textSize: "文字サイズ",
    small: "小さい文字",
    default: "標準の文字サイズ",
    large: "大きい文字",
    larger: "さらに大きい文字",
    largest: "最大の文字",
    note: "アカウントに保存されるため、ログインしたどのデバイスでも同じ外観になります。",
    companyColour: "ワークスペースの色",
    companyColourNote:
      "メニューの一番上のアイコンが、全員にこの色で表示されます。ほかのワークスペースと見分けやすい色を選んでください。",
    companyColourFailed: "色を変更できませんでした。もう一度お試しください。",
    companyLogo: "ワークスペースのロゴ",
    companyLogoNote:
      "大きい画面の左側、ブラウザのタブ、デスクトップアプリのワークスペース一覧で、全員に表示されます。",
    companyLogoFailed: "ロゴを変更できませんでした。もう一度お試しください。",
  },
  picture: {
    choose: "画像を選択",
    change: "変更",
    remove: "削除",
    unreadable:
      "このファイルは画像として読み込めません。PNG、JPEG、WebP、SVGのいずれかを選んでください。",
  },
  profile: {
    title: "プロフィール",
    picture: "プロフィール画像",
    pictureNote: "名前の横に、このワークスペースの全員に表示されます。",
    pictureFailed: "画像を変更できませんでした。もう一度お試しください。",
    name: "名前",
    nameHint: "このワークスペースのメンバーに表示される名前です。",
    nameEmpty: "名前を入力してください。",
    nameFailed: "名前を変更できませんでした。もう一度お試しください。",
    save: "保存",
    email: "メールアドレス",
  },
  language: {
    title: "言語",
    beta: "{{name}}（ベータ版）",
  },
  timeZone: {
    title: "タイムゾーン",
    note: "時刻の表示と設定に、このタイムゾーンを使います。",
    device: "自動（{{zone}}）",
    server: "サーバーのタイムゾーン",
    company: "ワークスペースのタイムゾーン",
  },
  signOut: "ログアウト",
  signingOut: "ログアウト中…",
  signOutFailed: "ログアウトできませんでした。接続を確認して、もう一度お試しください。",
  backups: {
    title: "バックアップ",
    intro:
      "スケジュールに沿って、ワークスペースのデータ、アカウント、作業フォルダ、メモリをバックアップします。接続中の各コンピューターのボット、会話、ルーティンも含まれます。",
    unavailable:
      "このサーバーはインストールフォルダなしで動いているため、バックアップを作成できません。サーバーを動かしている環境のデータフォルダをバックアップしてください。",
    unavailableRestore:
      "以前の状態に戻すには、コンテナを停止し、実行環境（Docker、Coolify）が保存しているバックアップからデータボリュームを戻して、もう一度起動してください。",
    off: {
      title: "ワークスペースを定期的にバックアップ",
      body: "バックアップは、自分だけが持つ復旧キーで暗号化されます。キーがなければ、Novogentを含め誰もバックアップを開けません。",
      start: "バックアップをオンにする",
    },
    key: {
      title: "復旧キー",
      body: "パスワードマネージャーに保存するか、印刷して安全な場所に保管してください。これから作成するバックアップは、すべてこのキーで開けます。Novogentはキーを保存しないため、もう一度表示することはできません。",
      replacing:
        "これまでのバックアップは、古いキーでしか開けません。残っている間は、古いキーも保管してください。",
      copy: "コピー",
      copied: "コピーしました",
      save: "ファイルに保存",
      fileName: "novogent-recovery-key.txt",
      fileText:
        "# Novogentの復旧キー\n# このキーで作成したバックアップを開けます: novogent restore --key-file <このファイル>、または age -d -i <このファイル>\n{{key}}\n",
      saved: "復旧キーを保存しました",
      turnOn: "バックアップをオンにする",
      useNew: "新しいキーを使用",
      failed: "キーを作成できませんでした。もう一度お試しください。",
    },
    status: {
      title: "状態",
      last: "前回のバックアップ",
      never: "まだありません",
      next: "次回のバックアップ",
      soon: "数分以内",
      running: "バックアップ中",
      now: "今すぐバックアップ",
      failed: "前回のバックアップに失敗しました",
    },
    steps: {
      hermes: "ボットをバックアップ中",
      database: "Novogentのデータをバックアップ中",
      memory: "メモリをバックアップ中",
      archive: "バックアップを暗号化中",
      folder: "フォルダにコピー中",
      s3: "ストレージにアップロード中",
    },
    problems: {
      off: "バックアップの復旧キーがまだありません。",
      notInstalled: "このサーバーはバックアップを作成しません。",
      busy: "別のバックアップまたは復元が進行中です。終わってから、もう一度お試しください。",
      hermes:
        "Hermesをバックアップできませんでした。起動しているか確認して、もう一度お試しください。",
      database: "Novogentのデータを読み込めませんでした。",
      archive:
        "バックアップを書き込めませんでした。サーバーのディスクの空き容量を確認してください。",
    },
    missingMachines:
      "前回のバックアップには、ペアリング済みのコンピューターのデータが一部含まれていません。ワークスペースを復元する前に、コンピューターを接続し直して、もう一度バックアップしてください。",
    missingMemory:
      "メモリのサービスが動いていなかったため、前回のバックアップにメモリのデータベースが含まれていません。状態は「設定 > メモリ」で確認できます。",
    missingHermesFiles:
      "前回のバックアップには、Hermesの一部のファイルが含まれていません。それ以外は保存されています。",
    folderFailed: "前回のバックアップをフォルダにコピーできませんでした。",
    s3Failed: "前回のバックアップをストレージにアップロードできませんでした。",
    kept: {
      title: "サーバー上",
      footer:
        "サーバーの{{location}}にあります。保存先ごとに、新しいものから{{count}}件が残ります。",
      incomplete: "不完全なバックアップ",
      memory: "メモリを含む",
      beforeRestore: "復元前に作成",
      download: "バックアップをダウンロード（{{date}}）",
      none: "最初のバックアップが完了すると、ここに表示されます。",
    },
    schedule: {
      title: "スケジュール",
      shortcuts: "ショートカット",
      nightly: "毎晩4:00",
      sixHours: "6時間ごと",
      hourly: "1時間ごと",
      weekly: "毎週日曜日 4:00",
      label: "cron式",
      hint: "分、時、日、月、曜日の順に指定します。時刻はサーバーのタイムゾーン（{{zone}}）に従います。",
      next: "次回: {{runs}}。",
      invalid:
        "このスケジュールは実行できません。5つの項目を入力してください。例: 毎晩4:00は 0 4 * * *",
      save: "保存",
      footer:
        "サーバーの停止中に実行できなかったバックアップは、起動後すぐに作成されます。「今すぐバックアップ」なら、いつでも作成できます。",
    },
    keep: {
      title: "保存数",
      label: "保存先ごとに残すバックアップの数",
      roomLabel: "保存先ごとの容量の上限（GB）",
      roomHint:
        "上限を設けない場合は空欄にしてください。古いものから削除されます。最新のバックアップは、上限を超えていても残ります。",
      roomInvalid: "GB単位の整数を入力するか、空欄にしてください。",
      hint: "新しいバックアップを作成すると、一番古いものが削除されます。",
      invalid: "1から{{max}}までの整数を入力してください。",
      save: "保存",
    },
    folder: {
      title: "フォルダにコピー",
      footer:
        "別のディスクや、同期アプリがアップロードするフォルダなど、サーバーのコンピューターにあるフォルダを指定します。バックアップのたびに、そこにもコピーされます。",
      label: "フォルダ",
      hint: "既存のフォルダのフルパス。例: /mnt/backup/novogent",
      none: "なし",
      save: "保存",
      remove: "コピーを停止",
      unwritable:
        "このフォルダに書き込めません。フォルダが存在し、サーバーに書き込み権限があるか確認してください。",
    },
    s3: {
      title: "S3ストレージにコピー",
      footer:
        "Amazon S3、Cloudflare R2、Backblaze B2など、S3 APIに対応したストレージを使えます。バックアップのたびに、暗号化してそこにもアップロードします。",
      endpoint: "エンドポイント",
      endpointHint:
        "例: https://<account>.r2.cloudflarestorage.com、https://s3.eu-central-1.amazonaws.com",
      region: "リージョン",
      regionHint: "Cloudflare R2の場合はauto",
      bucket: "バケット",
      prefix: "バケット内のフォルダ",
      prefixHint: "任意。末尾に/を付けます。例: novogent/",
      accessKeyId: "アクセスキーID",
      secretAccessKey: "シークレットアクセスキー",
      secretKept: "保存済みのキーを使う場合は空欄にします",
      save: "確認して保存",
      remove: "アップロードを停止",
      refused:
        "ストレージがキーを受け付けませんでした（{{code}}）。バケットとキーの権限を確認してください。",
      unreachable: "ストレージに接続できませんでした。エンドポイントを確認してください。",
      needsSecret: "シークレットアクセスキーを入力してください。",
    },
    recovery: {
      title: "復旧キー",
      newKey: "新しい復旧キーを作成",
      newKeyHint: "今のキーをほかの人に見られた可能性があるとき",
    },
    turnOff: "バックアップをオフにする",
    restore: {
      title: "復元",
      footer:
        "復元を元に戻せるように、まずこのサーバーをバックアップします。復元すると、ワークスペースのデータが置き換わり、全員がログアウトされます。バックアップのあとにメンバーから取り消したボットのアクセス権は、復元しても戻りません。新しいコンピューターでは、最初はオーナーだけが自分のボットを使えます。「組織図」の「組織図の最近の変更」で元に戻すと、全員のボットが一度に戻ります。",
      pairing:
        "ペアリング済みの各コンピューターで、Novogentデスクトップアプリを開いてください。復元したバックアップに含まれるそのコンピューターのアーカイブと、ワークスペースで発行した新しいペアリングコードを使います。",
      start: "バックアップを復元",
      startHint: "サーバー、フォルダ、ストレージ、またはこのデバイスのファイルから",
      noService: {
        title: "このサーバーは自動で再起動できません",
        body: "バックアップを復元するときはNovogentが停止しますが、この環境には再起動するサービスがありません。サーバーのコンピューターで、バックアップファイルを指定してnovogent restoreを実行してください。",
      },
      last: "前回の復元",
      stages: {
        fetching: "ストレージからバックアップをダウンロード中",
        opening: "バックアップを開いています",
        undoPoint: "元に戻せるように、現在の状態をバックアップ中",
        stopping: "Novogentとボットを停止中",
        hermes: "ボットを復元中",
        database: "Novogentのデータを復元中",
        workspace: "作業フォルダを復元中",
        memory: "メモリを復元中",
        starting: "Novogentを再起動中",
      },
      restarting:
        "復元のため、Novogentは停止しています。再び起動すると、このページは自動で先に進みます。",
      done: "このサーバーをバックアップから復元しました（{{date}}）。",
      undo: "元に戻すには、復元前に作成したバックアップ（{{backup}}）を同じ復旧キーで復元してください。",
      changedUndo:
        "バックアップの一部だけが復元されています。元の状態に戻すには、復元前に作成したバックアップ（{{backup}}）を同じ復旧キーで復元してください。",
      hermesNote: "Hermesの一部のファイルは復元されませんでした。",
      hermesSays: "Hermesからのメッセージ",
      workspaceAside: "元の作業フォルダは、サーバーの{{folder}}に移しました。",
      memoryFailed: "メモリを復元できませんでした。必要な対応は「設定 > メモリ」で確認できます。",
      signIn:
        "Novogentがバックアップ時のアカウントで起動しました。復元の結果を見るには、当時のアカウントとパスワードでログインしてください。",
      signInAction: "ログイン",
      notBack:
        "Novogentがまだ起動していません。数分後にこのページを再読み込みしてください。それでも開かない場合は、サーバーのコンピューターでNovogentを起動してください。",
      problems: {
        notInstalled: "このサーバーには、復元できるインストールがありません。",
        noService:
          "復元後にこのサーバーを再起動するサービスがありません。サーバーのコンピューターでnovogent restoreを実行してください。",
        busy: "バックアップまたは別の復元が進行中です。終わってから、もう一度お試しください。",
        updating: "Hermesをアップデート中です。終わってから復元してください。",
        noFile: "バックアップが元の場所にありません。もう一度選んでください。",
        fetch:
          "ストレージからバックアップをダウンロードできませんでした。「S3ストレージにコピー」の設定を確認して、もう一度お試しください。",
        wrongKey: "この復旧キーでは、バックアップを開けません。",
        notABackup:
          "このバックアップを確認できませんでした。別の完全なバックアップを選んでください。",
        undoPoint: "現在のデータを先にバックアップできなかったため、何も復元されていません。",
        hermesRefused:
          "Hermesがバックアップを受け付けなかったため、何も復元されていません。このNovogentに変更はありません。",
        failed: "復元が途中で止まりました。",
        lost: "復元は終了しましたが、結果を確認できませんでした。",
      },
      sheet: {
        title: "バックアップを復元",
        description: "選んだバックアップで、このサーバーのワークスペースのデータが置き換わります。",
        backup: "バックアップ",
        choose: "バックアップを選択",
        loadFailed: "現在、バックアップの一覧を表示できません。",
        none: "まだバックアップはありません。このデバイスからアップロードしてください。",
        incomplete:
          "ワークスペースの復元には、完全なバックアップが必要です。別のバックアップを選ぶか、ファイルをアップロードしてください。",
        unverified: "未確認",
        checkOnOpen:
          "このファイルはまだ確認されていません。データを置き換える前に、復旧キーを使って確認します。",
        places: {
          here: "サーバー上",
          folder: "フォルダ内",
          s3: "ストレージ内",
        },
        unread: {
          folder:
            "コピー先のフォルダを読み込めなかったため、そこにあるバックアップは表示されていません。",
          s3: "ストレージに接続できなかったため、そこにあるバックアップは表示されていません。",
        },
        upload: "バックアップファイルをアップロード",
        uploading: "{{name}}をアップロード中: {{percent}}",
        uploaded: "このデバイスから: {{name}}",
        uploadFailed: "アップロードが止まりました。もう一度お試しください。",
        uploadNoRoom:
          "サーバーのディスクに、このバックアップを保存できる空き容量がありません。空き容量を増やして、もう一度お試しください。",
        cancelUpload: "アップロードをキャンセル",
        key: "復旧キー",
        keyHint:
          "バックアップをオンにしたときに保存したキーです。AGE-SECRET-KEY-PQ-1で始まります。",
        warning:
          "現在のデータをバックアップしてから置き換え、全員をログアウトします。再起動したら、バックアップに含まれるアカウントでログインしてください。",
        run: "復元",
      },
    },
    moving: {
      title: "別のコンピューターへの移行",
      steps:
        "完全なバックアップを作成し、ボットが2か所で同時に動かないように、古いサーバーを停止します。新しいコンピューターにNovogentをインストールして、「設定 > バックアップ」を開きます。ファイルをアップロードするか、バックアップのあるフォルダまたはストレージを選び、復旧キーで復元してください。",
    },
  },
  remoteAccess: {
    title: "リモートアクセス",
    intro:
      "自宅、職場、外出先のスマートフォンやほかのコンピューターから、このNovogentに接続する方法です。",
    now: "現在",
    alsoAt: "次のアドレスでも開けます: {{addresses}}。",
    choose: "変更先",
    kinds: {
      local: "このコンピューターのみ",
      lan: "ローカルネットワーク",
      cloudflare: "Cloudflare Tunnel",
      cloudflareToken: "Cloudflare Tunnel（トークン使用）",
      tailscale: "Tailscale",
      proxy: "独自ドメインとリバースプロキシ",
    },
    hints: {
      local: "このコンピューターでのみ、{{address}}で開けます。",
      lan: "同じネットワークのデバイスから{{address}}で開けます。パスキーと通知にはHTTPSが必要なため、パスワードでログインしてください。",
      lanNone: "このコンピューターには、ローカルネットワークのアドレスがありません。",
      cloudflare:
        "どこからでも使うなら、この方法がおすすめです。ポートを開けずに、独自ドメインの固定のhttpsアドレスを使えます。そのドメインを登録したCloudflareアカウントが必要です。",
      cloudflareToken:
        "Cloudflareのダッシュボードで作成したトンネルを使います。トークンをここに貼り付けてください。",
      tailscaleReady: "Tailscaleがオンの間、tailnetのデバイスからhttps://{{name}}で開けます。",
      tailscaleStopped:
        "Tailscaleはこのコンピューターにインストールされていますが、接続されていません。",
      tailscaleMissing: "Tailscaleはこのコンピューターにインストールされていません。",
      proxy: "このコンピューターの手前で動かすCaddy、nginxなどのリバースプロキシを使います。",
    },
    hostname: "独自ドメインのアドレス",
    hostnameHint:
      "https://を付けずに入力します。例: novogent.example.com。ドメインはCloudflareアカウントに登録されている必要があります。",
    signedIn: "このコンピューターはCloudflareにログイン済みです。",
    signInFirst:
      "最初にCloudflareへのログインが必要です。ここに表示されるリンクを開き、ドメインを選んで承認してください。",
    tokenSteps:
      "CloudflareのダッシュボードでZero Trust > Networks > Tunnelsを開き、トンネル（Cloudflared）を作成します。サービスがhttp://127.0.0.1:{{port}}のpublic hostnameを追加し、表示されるインストールコマンドからトークンをコピーしてください。--tokenのあとに続く長い文字列です。",
    tokenStepsSocket:
      "CloudflareのダッシュボードでZero Trust > Networks > Tunnelsを開き、トンネル（Cloudflared）を作成します。サービスがunix:{{socket}}のpublic hostnameを追加し、表示されるインストールコマンドからトークンをコピーしてください。--tokenのあとに続く長い文字列です。",
    token: "トンネルのトークン",
    tokenHint: "このコンピューターに保存され、読み取れるのはNovogentだけです。",
    proxyUrl: "アクセス用のアドレス",
    proxyUrlHint: "例: https://novogent.example.com",
    remoteProxy: "プロキシは別のコンピューターで動いている",
    remoteProxyHint:
      "オンにすると、Novogentはこのコンピューターだけでなく、ネットワークからの接続も受け付けます。",
    proxyAddress: "プロキシのコンピューターのIPアドレス",
    proxyAddressHint:
      "例: 192.168.1.10。Novogentはアクセス元ごとにログインの試行回数を制限します。アクセス元の情報は、このアドレスから届いたものだけを信頼します。",
    leaving:
      "変更すると、このページのアドレス（{{address}}）は使えなくなります。変更後は{{next}}を開いてください。このコンピューターでは、いつでもhttp://localhost:{{port}}で開けます。",
    passkeys:
      "パスキーは、作成したアドレスでしか使えません。新しいアドレスでは、一度パスワードでログインしてからパスキーを追加してください。",
    apply: "適用",
    applying: "適用中…",
    stop: "停止",
    stopped: "停止しました。何も変更されていません。",
    steps: {
      download: "cloudflaredをダウンロード中",
      signIn: "Cloudflareへのログインを待っています",
      tunnel: "トンネルをセットアップ中",
      route: "アドレスをトンネルに割り当て中",
      serve: "tailnetのアドレスをオンにしています",
    },
    starting: "開始中",
    signInTitle: "Cloudflareにログイン",
    signInBody:
      "ログインページを開き、ドメインを選んで承認してください。承認すると、このページは自動で先に進みます。リンクはどのデバイスでも開けます。",
    signInOpen: "Cloudflareのログインを開く",
    restarting: "保存しました。新しいアドレスでNovogentを再起動中…",
    back: "リモートアクセスを変更しました。Novogentは{{address}}で開けます。",
    elsewhere:
      "保存しました。このアドレスは使えなくなります。新しいアドレスでNovogentを開いてください。",
    openNew: "{{address}}を開く",
    later: "保存しました。次にNovogentを起動したときに反映されます。",
    timeout: "Novogentがまだ起動していません。少し待ってから、このページを再読み込みしてください。",
    proxySettings: "この設定をプロキシに追加してください。{{folder}}にも保存されています。",
    done: "完了",
    tryAgain: "再試行",
    replaceRecord: "ここに向ける",
    notInstalled:
      "このNovogentは、コンテナなど、インストーラーを使わない環境で動いています。アドレスはその環境で設定します。",
    answersAt: "次のアドレスで開けます: {{addresses}}。",
    problems: {
      busy: "別の変更が進行中です。終わってから、もう一度お試しください。",
      notInstalled:
        "このNovogentはインストーラーを使わずに動いているため、アドレスは実行環境で設定します。",
      hostname: "novogent.example.comのように、https://を付けずに入力してください。",
      token: "トンネルのトークンではないようです。",
      proxyUrl: "https://novogent.example.comのように、アドレス全体を入力してください。",
      proxyAddress: "192.168.1.10のように、IPアドレスを入力してください。",
      noLanAddress: "このコンピューターには、ローカルネットワークのアドレスがありません。",
      download:
        "cloudflaredをダウンロードできませんでした。このコンピューターのインターネット接続を確認して、もう一度お試しください。",
      signIn:
        "Cloudflareへのログインが完了しませんでした。もう一度試して、開いたページで承認してください。",
      tunnel:
        "Cloudflareでトンネルを作成できませんでした。少し待ってから、もう一度お試しください。",
      recordExists: "{{host}}は、すでに別の場所に向いています。このトンネルに向けますか？",
      route:
        "Cloudflareでアドレスを作成できませんでした。ログインしたCloudflareアカウントにドメインが登録されているか確認してください。",
      tailscaleMissing:
        "Tailscaleがこのコンピューターにインストールされていません。tailscale.comからインストールして接続し、もう一度お試しください。",
      tailscaleStopped:
        "Tailscaleはインストールされていますが、接続されていません。接続して、もう一度お試しください。",
      addressUsed:
        "このアドレスは別のワークスペースで使われています。別のホスト名を選んでください。",
      tailscaleServe:
        "Tailscaleでアドレスをオンにできませんでした。Tailscaleの管理コンソールで、tailnetのHTTPSをオンにする必要があるかもしれません。",
      failed: "リモートアクセスを変更できませんでした。もう一度お試しください。",
    },
  },
  keepAwake: {
    title: "このコンピューターをスリープさせない",
    off: "オフ",
    offHint: "ボットの作業中でも、コンピューターの設定どおりにスリープします。",
    working: "ボットの作業中",
    workingHint: "このコンピューターのボットが1体でも作業している間は、スリープしません。",
    always: "常に",
    alwaysHint: "Novogentの起動中は、スリープしません。",
    holding: "現在、スリープを防いでいます。",
    resting: "現在、スリープを防いでいません。",
    lid: "ふたを閉じた場合は、この設定でもスリープします。",
    notHere:
      "Novogentがコンテナで動いているため、ここからはスリープを防げません。コンテナを動かしているコンピューターで、スリープを設定してください。",
    failed: "変更できませんでした。もう一度お試しください。",
  },
  health: {
    title: "動作状況",
    logs: "ログ",
    logsLine: "Hermesとこのサーバーの動作の記録",
    hermesLogs: "このコンピューターでのHermesの記録",
    issues: "設定の問題",
    issuesNone: "このコンピューターのボットの設定に、問題は見つかっていません。",
    issuesCount_other: "{{count}}件の問題",
    issuesFailed: "設定の問題を読み込めませんでした。",
    codex:
      "OpenAIのモデルでは、HermesではなくCodexがこのボットの返信を作成しています。Novogentはこの使い方に対応していないため、ボットはメモリやNovogentのツールを使えません。",
    codexLeave: "Hermesを使用",
    codexLeaveFor: "{{name}}でHermesを使用",
    codexLeft: "次の返信から、{{name}}はHermesを使います",
    codexFailed: "変更できませんでした。もう一度お試しください。",
    error: "エラー",
    warning: "警告",
    audit: "セキュリティチェック",
    auditRun: "今すぐ確認",
    auditRunning: "Hermesが使うパッケージを確認中…",
    auditNever: "まだ確認していません",
    auditClean_other: "{{count}}個のパッケージに既知の脆弱性はありません",
    auditFound_other: "既知の脆弱性{{count}}件（{{components}}個のパッケージを確認）",
    auditAt: "最終確認: {{day}} {{time}}",
    auditFailed: "確認が完了しませんでした。Hermesからのメッセージ:",
    auditStartFailed: "確認を開始できませんでした。もう一度お試しください。",
    auditPrivacy:
      "このコンピューターで、Hermes、プラグイン、デフォルトのボットの連携が使うパッケージを確認します。公開の脆弱性データベースOSV.devに送信するのは、パッケージの名前とバージョンだけです。",
    fixedIn: "修正済みのバージョン: {{versions}}",
    noFix: "修正済みのバージョンはまだありません",
    severity: {
      critical: "緊急",
      high: "高",
      moderate: "中",
      low: "低",
      unknown: "未評価",
    },
  },
  logs: {
    title: "ログ",
    intro:
      "最近の記録です。一番下が最新です。ボットが読み書きした内容が含まれることがあるため、自分にだけ表示されます。",
    source: "ログ",
    bot: "ボット",
    level: "レベル",
    search: "検索",
    searchHint: "入力した言葉を含む行だけを表示します。",
    refresh: "更新",
    sources: {
      errors: "エラー",
      agent: "ボットの作業",
      gateway: "ゲートウェイ",
      mcp: "連携",
      update: "Hermesのアップデート",
      server: "Novogentサーバー",
    },
    levels: {
      all: "すべて",
      info: "情報",
      warning: "警告",
      error: "エラー",
    },
    lines: "ログの行",
    empty: "一致する行はありません。",
    noServerLog:
      "このサーバーはサービスとしてインストールされていないため、ログはNovogentを起動した場所にあります。",
    failed: "ログを読み込めませんでした。",
  },
  server: {
    title: "サーバー",
    intro: "このコンピューターでのHermesの動作状況です。",
    status: "状態",
    healthy: "正常",
    degraded: "要確認",
    hermes: "Hermes",
    plugin: "Novogentプラグイン",
    pluginOff: "オフ",
    pluginStopped:
      "プラグインをオンにするまで、ワークスペースの機能は表示されません。チャットで{{name}}に、Hermesのnovogentプラグインをオンにするよう頼んでください。",
    background: "メッセージアプリとルーティン",
    running: "動作中",
    stopped: "停止中",
    backgroundStopped:
      "再び動き出すまで、ルーティンとメッセージアプリは止まったままです。チャットで{{name}}に、起動するよう頼んでください。",
    storage: "ストレージ",
    storageOk: "正常",
    storageDegraded: "要確認",
    unknown: "不明",
    apps: "メッセージアプリ",
    appsCount: "{{configured}}個中{{connected}}個が接続中",
    memory: "RAM",
    disk: "ディスク",
    free: "{{total}}中{{free}}空き",
    memoryElevated: "RAMの空きが少なくなっています。ボットの動作が遅くなることがあります。",
    memoryCritical:
      "RAMの空きがほとんどありません。空きができるまで、Hermesが停止することがあります。",
    diskElevated: "ディスクの空き容量が少なくなっています。",
    diskCritical:
      "ディスクの空き容量がほとんどありません。空き容量を増やすまで、新しい作業を保存できないことがあります。",
    data: "Hermesのデータの保存場所",
    dataLine:
      "このコンピューターのチャット、メモリ、ルーティン、タスクのボードがここに保存されます。",
    update: "Hermesのアップデート",
    checking: "確認中…",
    upToDate: "最新の状態です",
    updateAvailable: "新しいHermesがあります",
    behind_other: "未反映の変更が{{count}}件",
    updateUnknown: "現在、アップデートを確認できません。",
  },
  workspaces: {
    title: "このサーバーのほかのワークスペース",
    refresh: "ワークスペースを更新",
    loadFailed: "ワークスペースの一覧を読み込めませんでした。一覧を更新してください。",
    empty: "このサーバーにあるワークスペースは、これだけです。",
    name: "新しいワークスペースの名前",
    hint: "アカウント、ボット、ファイルは、ワークスペースごとに分かれています。",
    invalid: "1〜80文字の名前を入力してください。",
    create: "ワークスペースを作成",
    making:
      "1分ほどかかることがあります。終わると自動で開きます。このページを離れても準備は続き、ワークスペースは設定から開けます。",
    steps: {
      hermes: "Hermes内の専用の場所",
      plugin: "HermesとNovogentの接続",
      start: "データベースと最初の起動",
    },
    createFailed:
      "ワークスペースを作成できたか確認できませんでした。もう一度試す前に、一覧を確認してください。",
    open: "開く",
    openNamed: "{{name}}を開く",
    openFailed: "ワークスペースを開けませんでした。もう一度お試しください。",
    unavailable: "現在使えません。一覧を更新して、もう一度確認してください。",
  },
  machines: {
    title: "Hermesのコンピューター",
    primary: "このサーバー",
    unnamed: "コンピューター{{id}}",
    add: "別のコンピューターをペアリング",
    empty: "まだペアリング済みのコンピューターはありません。",
    refresh: "コンピューターを更新",
    loadFailed: "このワークスペースのコンピューターを読み込めませんでした。",
    state: {
      online: "オンライン",
      pending: "確認待ち",
      offline: "オフライン",
      paused: "一時停止中",
      unpaired: "ペアリングが必要",
    },
    pending:
      "ワークスペースのルール、予算、プラグイン、ファイルのアクセス権をNovogentが確認するまで、仕事は保留されます。",
    paused: "再接続すると、このコンピューターからまたワークスペースにアクセスできます。",
    unpaired:
      "このコンピューターをもう一度接続するには、新しいペアリングコードを作成してください。",
    address: "コンピューターのアドレス",
    version: "Hermesのバージョン",
    identity: "HermesのインストールID",
    seen: "最終接続",
    never: "なし",
    capabilities: "使える機能",
    pluginFailed: "Novogentプラグインを確認できませんでした。",
    noModules: "モジュールなし",
    roster: "ボットの一覧",
    busyInput: "ボットの作業中のメッセージ",
    none: "情報なし",
    name: "コンピューターの名前",
    invalid:
      "1〜64文字で入力してください。文字、数字、スペース、ピリオド、アンダースコア、ハイフン、かっこを使えます。",
    create: "ペアリングコードを取得",
    pairHelp:
      "もう一方のコンピューターで、コンパニオンアプリのインストーラーを開いてください。ワークスペースのHTTPSアドレスと、このワンタイムコードを入力します。",
    expires: "コードの有効期限: {{time}}。このウィンドウを閉じると、コードは表示されなくなります。",
    expired:
      "コードの有効期限が切れました。このウィンドウを閉じて、新しいコードを取得してください。",
    pairFailed:
      "コードを取得できませんでした。もう一度試す前に、コンピューターの一覧を確認してください。",
    rename: "名前を変更",
    save: "名前を保存",
    test: "接続をテスト",
    testing: "接続をテスト中…",
    testOk: "コンピューターから応答がありました。",
    testFailed:
      "応答がありません。コンパニオンアプリが起動しているか確認して、もう一度お試しください。",
    disconnect: "接続を一時停止",
    reconnect: "再接続",
    rotate: "ペアリングキーを交換",
    recoveryId: "バックアップからの復旧用コンピューターID",
    rotateWarning:
      "コードを作成すると、現在のキーはすぐに使えなくなります。このコンピューターを再接続するには、もう一度ペアリングが必要です。",
    revoke: "アクセス権を取り消す",
    revokeWarning:
      "このコンピューターは、ワークスペースに二度とアクセスできなくなります。この操作は取り消せません。コンピューター内のデータはそのまま残ります。",
    saving: "変更を保存中…",
    failed:
      "変更できたか確認できませんでした。もう一度試す前に、コンピューターの一覧を更新してください。",
  },
  maintenanceRisk:
    "メンテナンス中は、{{names}}の作業も中断されることがあります。オフラインのコンピューターを再接続し、Hermesを共有するコンピューターのアップデートや修復はタイミングを合わせて行ってください。",
  unknownMachine: "不明なコンピューター",
  updates: {
    title: "Novogentのアップデート",
    notSetUp:
      "このバージョンでは自動アップデートがセットアップされていません。新しいバージョンの自動確認は行われません。",
    neverChecked: "まだ確認していません",
    checked: "最新の状態です。最終確認: {{time}}。",
    checkedWaiting: "最終確認: {{time}}",
    check: "今すぐ確認",
    checking: "確認中…",
    checkFailed: "確認できませんでした。もう一度お試しください。",
    loadFailed: "Novogentのアップデート情報を読み込めませんでした。",
    problem: {
      unreachable:
        "前回の確認では応答がありませんでした。約1時間以内に、Novogentがもう一度確認します。",
      refused:
        "前回の確認で、Novogentの開発元の署名がないものが見つかりました。それは使わずに、現在のバージョンのまま動いています。",
      tooNew:
        "新しいバージョンがありますが、現在のバージョンでは読み込めません。サーバーでnovogent updateを実行するか、最新のデスクトップアプリをインストールしてください。",
      older:
        "前回の確認で見つかったのは、すでに確認済みのものより古いバージョンでした。使用していません。",
    },
    quiet: {
      unreached:
        "Novogentが2週間アップデートの配信元に接続できていないため、セキュリティアップデートを受け取れていない可能性があります。サーバーのインターネット接続を確認してください。",
      old: "数か月間、新しいアップデートが見つかっていません。新しいバージョンが出ているはずなら、このサーバーから配信元に接続できていない可能性があります。",
    },
    waitingTitle: "Novogent {{version}}",
    urgency: {
      urgent: "緊急のセキュリティアップデート",
      security: "セキュリティアップデート",
      ordinary: "新しいバージョン",
    },
    when: "{{from}}以降、ボットの作業が終わりしだい、自動でインストールされます。遅くとも{{latest}}までにインストールされます。",
    postponed:
      "{{from}}まで延期しました。その後、遅くとも{{latest}}までに自動でインストールされます。",
    hold: {
      ordinary: "好きなときにインストールできます。",
      hermes:
        "Hermes {{hermes}}以降が必要です。先に、下の項目でHermesをアップデートしてください。Hermesのアップデートは元に戻せないため、Novogentが自動で行うことはありません。",
      shared:
        "このコンピューターの別のNovogentが同じHermesを使っているため、自動ではインストールされません。都合のよいときに、ここからインストールしてください。",
      off: "自動インストールがオフのため、手動でインストールしてください。",
      takenBack: "このバージョンから前のバージョンに戻されたため、自動ではインストールされません。",
      failed: "何度かインストールに失敗したため、自動での再試行は行いません。",
    },
    way: {
      container:
        "このNovogentはDockerイメージで動いています。新しいバージョンを使うには、実行環境でイメージをアップデートしてください。",
      noService:
        "このサーバーにはバックグラウンドサービスがないため、自動で再起動できません。新しいバージョンを使うには、サーバーでnovogent updateを実行してください。",
      development: "これは開発用のNovogentです。新しいバージョンはコードと一緒に届きます。",
      workspace:
        "アップデートは、このサーバーの最初のワークスペースでまとめて管理しています。確認するには、そのワークスペースの設定を開いてください。",
    },
    notes: "変更点",
    install: "今すぐインストール",
    postpone: "1日延期",
    installHint:
      "インストール中は、Novogentを1〜2分ほど使えません。ボットの作業はそのまま続きます。",
    failedAction: "操作を完了できませんでした。ページには現在の状態が表示されています。",
    running: {
      starting: "Novogent {{version}}をインストールします。準備中…",
      downloading: "Novogent {{version}}をインストールします。ダウンロード中…",
      checking: "Novogent {{version}}をインストールします。ダウンロードしたファイルを確認中…",
      installing: "Novogent {{version}}をインストール中です。Novogentを1〜2分ほど使えなくなります…",
    },
    lastDone: "Novogent {{version}}をインストールしました（{{time}}）。",
    lastFailed: "Novogent {{version}}をインストールできませんでした（{{time}}）。{{why}}",
    why: {
      busy: "バックアップまたは別の変更が進行中でした。Novogentがもう一度試します。",
      download: "ダウンロードが完了しませんでした。",
      refused:
        "ダウンロードしたファイルが署名済みのバージョンではなかったため、使用しませんでした。",
      hermes: "Hermesのバージョンが古すぎます。",
      update: "前のバージョンのまま動いています。",
      interrupted: "途中で中断されたため、前のバージョンのまま動いています。",
    },
    automatic: "セキュリティアップデートを自動でインストール",
    automaticHint:
      "インストールの前後にメッセージでお知らせします。ほかのアップデートは、自分でインストールするまで適用されません。",
    automaticFailed: "変更できませんでした。もう一度お試しください。",
    tell: {
      willTitle: "Novogent {{version}}でセキュリティの問題が修正されます",
      willBody:
        "{{from}}以降、ボットの作業が終わりしだい、自動でインストールされます。遅くとも{{latest}}までにインストールされます。延期するには、「設定 > サーバー」を開いてください。\n\n{{notes}}",
      newTitle: "Novogent {{version}}が公開されました",
      newBody: "都合のよいときに、「設定 > サーバー」でインストールしてください。\n\n{{notes}}",
      needsTitle: "セキュリティの問題を修正するNovogent {{version}}には、対応が必要です",
      needs: {
        hermes:
          "Hermes {{hermes}}以降が必要です。Hermesのアップデートは元に戻せません。「設定 > サーバー」で先にHermesをアップデートしてから、Novogentをインストールしてください。",
        shared:
          "このコンピューターの別のNovogentが同じHermesを使っているため、自動ではインストールされません。都合のよいときに、「設定 > サーバー」でインストールしてください。",
        off: "自動インストールがオフになっています。「設定 > サーバー」でインストールしてください。",
        container:
          "このNovogentはDockerイメージで動いています。実行環境でイメージをアップデートしてください。",
        noService: "インストールするには、サーバーでnovogent updateを実行してください。",
      },
      doneTitle: "Novogent {{version}}をインストールしました",
      doneBody: "バージョン{{from}}からアップデートしました。すべて元どおり動いています。",
      failedTitle: "Novogent {{version}}をインストールできませんでした",
      failedBody:
        "バージョン{{from}}のまま動いています。自動での再試行は行いません。何が起きたかは「設定 > サーバー」で確認できます。",
      failedAgain:
        "バージョン{{from}}のまま動いています。Novogentが自動でもう一度試します。何が起きたかは「設定 > サーバー」で確認できます。",
      quietTitle: "Novogentのアップデートを受け取れていない可能性があります",
      quietBody:
        "このサーバーには、アップデートの新しい情報が長い間届いていません。原因は「設定 > サーバー」で確認できます。",
    },
  },
  hermesUpdate: {
    start: "アップデート",
    startUntested: "このままアップデート",
    untested: "Hermes {{version}}が公開されました（このNovogentでは未検証）",
    untestedAny: "新しいHermesが公開されました（このNovogentでは未検証）",
    untestedHint:
      "検証済みのバージョンは、Novogentのアップデートで届きます。今Hermesをアップデートすると、Novogentの一部が動かなくなる可能性があり、Novogentから元のバージョンに戻すことはできません。",
    ahead: "Hermes {{version}}は、このNovogentで検証済みのバージョンより新しいものです",
    aheadFine:
      "Novogentが使う機能はすべてそろっています。ただし、Hermesの動作が変わっていても、ここには表示されません。",
    aheadUnknown: "Novogentが使う機能がすべてそろっているか、確認できませんでした。",
    aheadAffected:
      "Novogentをアップデートするまで、次の部分が動かない可能性があります: {{parts}}。必要な機能の一部が、Hermesで提供されなくなりました。",
    part: {
      connection: "Hermesへの接続",
      plugin: "HermesのNovogentプラグイン",
      chat: "チャット",
      bots: "ボット",
      groups: "グループ",
      models: "モデルとアカウント",
      connections: "連携",
      passwords: "パスワードとキー",
      abilities: "できること",
      tasks: "タスク",
      routines: "ルーティン",
      memory: "メモリ",
      files: "ファイル",
      messaging: "メッセージアプリ",
      computer: "ボットのコンピューター",
      voice: "音声",
      apps: "アプリ",
      settings: "サーバーの設定",
    },
    starting: "アップデートを開始中…",
    waiting: "{{names}}の作業が終わるのを待っています。それまでHermesは何も変更しません。",
    waitingAnyone: "実行中の作業が終わるのを待っています。それまでHermesは何も変更しません。",
    waitLeft_other:
      "あと{{count}}分たっても作業が終わらない場合、アップデートは何も変更せずに停止します。",
    stopWork: "作業を止めて今すぐアップデート",
    cancel: "アップデートをキャンセル",
    cancelling: "アップデートをキャンセル中…",
    updating: "Hermesをアップデート中…",
    fitting: "Hermesをアップデートしました。Novogentで使う準備をしています…",
    steps: "Hermesの手順",
    passed: "この操作はもう選べません。",
    restarting: "新しいHermesをインストールしました。Novogentを再起動中…",
    restartingVersion: "Hermes {{version}}をインストールしました。Novogentを再起動中…",
    done: "新しいHermesの準備ができました。ボットとまたやり取りできます。",
    doneVersion: "Hermes {{version}}の準備ができました。ボットとまたやり取りできます。",
    note: "Hermesについて、対応が必要なことが1つあります:",
    notReached:
      "Hermesはアップデートされましたが、Novogentからまだ接続できません。接続を修復すると、また使えるようになります。",
    failed: "アップデートが完了しませんでした。ボットが返信しない場合は、接続を修復してください。",
    refused: "Hermesがアップデートを開始しませんでした。",
    lost: "アップデートの状況を確認できなくなりました。少し待ってからもう一度確認し、ボットが返信しない場合は接続を修復してください。",
    cancelled: "アップデートをキャンセルしました。何も変更されていません。",
    notInstalled:
      "このサーバーは、Novogentがアップデートできる方法でインストールされていません。Hermesは、インストールした環境でアップデートしてください。",
    elsewhere:
      "このHermesは、ここからではなく、コンテナイメージなどの実行環境ごとアップデートします。",
    hermesSays: "Hermesからのメッセージ",
  },
  whatsNew: {
    title: "新機能",
    heading: "Novogent {{version}}の新機能",
    intro: "Novogentがアップデートされました。変わった点を紹介します。",
    row: "新機能",
    rowHint: "このバージョンのNovogentで変わったこと",
    done: "OK",
    open: "開く",
    notes: {
      makingBot: {
        title: "新しいボットの準備が見える",
        body: "Hermesが新しいボットをセットアップしている間、終わった手順がボットのページに順に表示されます。ページを離れても、作成は続きます。",
      },
      languageLook: {
        title: "最初から自分の言語と外観で",
        body: "新しいメンバーは、最初にそのデバイスで使う言語と外観を選びます。言語はデバイスの設定に合わせて始まり、対応していない場合は英語になります。",
      },
      securityUpdates: {
        title: "セキュリティアップデートを自動でインストール",
        body: "Novogentのセキュリティアップデートが自動でインストールされ、オーナーに通知が届くようになりました。Dockerなど、自動でインストールできない環境では、必要な操作の案内がオーナーに表示されます。オーナーは「設定 > サーバー」でこの機能をオフにできます。",
      },
      botsCall: {
        title: "ボットからの通話を受けられる",
        body: "頼んでおいたときや重要な用件があるときに、ボットがNovogentで通話をかけてきます。どのボットからの通話をいつ受けるかは、自分で選べます。",
      },
      setupInChat: {
        title: "ボットと話しながらセットアップ",
        body: "メインボットがチャットでオーナーにセットアップを案内します。オーナーが同意すると、作業のほとんどをボットが自分で進めます。",
      },
      designedCards: {
        title: "ボットのカードがもっときれいに",
        body: "ボットが返信に描く内容が、余白のあるカードに専用のフォントとアイコンで表示されます。ボットは15種類の完成したデザインをもとに作り、文字が読みにくいときやカードからはみ出したときは、そのことがボットに伝わります。",
      },
      cardsEverywhere: {
        title: "カードがすぐに表示される",
        body: "ボットが描くカードは、ほかのサイトのフォントやスタイルを待たずに表示されます。https以外のアドレスでNovogentを開いたときも表示されます。",
      },
      repliesStay: {
        title: "返信が消えない",
        body: "ボットが続けて次の返信を始めても、前の返信や、そこから全画面で開いたページが閉じたり、一瞬消えたりしなくなりました。",
      },
      onAMac: {
        title: "Macで動作を確認",
        body: "Appleシリコン搭載のMacで、デスクトップアプリ、バックグラウンドのサーバー、そのアップデート、Cloudflare Tunnelの動作を確認しました。",
      },
      pullToRefresh: {
        title: "スマートフォンで引っ張って更新",
        body: "ホーム画面に追加したアプリでは、ページの一番上から下に引っ張ると、最新バージョンで読み込み直せます。",
      },
      pagesAfterUpdate: {
        title: "アップデート後もページが開く",
        body: "アップデート前から開いていたページは、エラーで止まらずに、自動で新しいバージョンを読み込みます。",
      },
      memoryCap: {
        title: "メモリがより多くのモデルに対応",
        body: "メモリが、モデルごとに合った形で回答を求めるようになりました。DeepSeekなどのモデルでも、覚えておくべきことを会話から取り出せます。",
      },
      notePlaces: {
        title: "通知から目的の場所へ",
        body: "ボットの返信の通知を開くと、チャットのその返信が表示されます。ホーム画面に追加したアプリでも同じです。コンピューターの操作を代わる依頼の通知からは、その依頼が開きます。",
      },
      memoryFormat: {
        title: "より多くのモデルでメモリが学習",
        body: "メモリが求める回答形式に対応していないモデルも、その形式なしで回答するようになりました。会話から学んだことが、メモリに残ります。",
      },
      liveChat: {
        title: "返信をリアルタイムで表示",
        body: "スマートフォンでも、ボットが書いている途中の返信が表示されます。編集したメッセージはすぐに反映され、ボットの手順の文字もコピーできます。",
      },
      pauseAll: {
        title: "すべて一時停止",
        body: "1つのスイッチで、すべてのボットを止められます。誰かが再開するまで、ルーティンと新しい作業は始まりません。実行中の作業は最後まで続きます。",
      },
      forYou: {
        title: "「自分宛て」がリストに",
        body: "対応待ちのものが、新しい順に1つのリストに並びます。選ぶと横に開き、その場で回答できます。回答は元に戻せます。",
      },
      views: {
        title: "ボットのデータを見せるビュー",
        body: "ボットは、保存したビューを使って返信に結果を表示できます。ワークスペースのビューは「ビュー」で確認、削除できます。",
      },
      calls: {
        title: "話しながら伝わる通話",
        body: "通話では、話している途中から声を聞き取り、話した言語で答えます。音声がすべてできあがる前に話し始めます。",
      },
      planBudget: {
        title: "プランの残りがわかる",
        body: "プランを使うボットは、そのプランの残りが「予算」ページに表示されます。",
      },
      restoreBackup: {
        title: "アプリでバックアップを復元",
        body: "自分で操作しても、ボットに頼んでも、「バックアップ」ページからワークスペースを復元できます。",
      },
      usageHistory: {
        title: "利用履歴",
        body: "ボットの費用と使ったトークンを、サービス、モデル、ボットごとに、7日間、30日間、90日間で確認できます。",
      },
      pageLinks: {
        title: "目的のページへのリンク",
        body: "ボットが設定を案内すると、リンクからアプリ内のそのページを開けます。リンクだけの場合は、カードで表示されます。",
      },
      reviews: {
        title: "ボットの案を1つずつレビュー",
        body: "ボットがレビューを依頼した案ごとに、承認、メモ付きの修正、スキップを選び、最後にまとめて送信できます。",
      },
      tasksLine: {
        title: "残りのタスクをチャットの上に表示",
        body: "メッセージの入力欄の上に、ボットの残りのタスクが並びます。そこから各タスクを開けます。",
      },
      learning: {
        title: "ボットの学び方を選ぶ",
        body: "ボットのメモリのページで、自動で学ぶかどうかを切り替えられます。覚える前に確認させることもできます。",
      },
      filePanel: {
        title: "ファイルをチャットの横で開く",
        body: "ボットが渡したファイルはサイドパネルで開くため、会話を離れずに読めます。",
      },
    },
  },
  about: {
    title: "Novogentについて",
    versionRow: "バージョン",
    hermes: "Hermes",
    connection: "接続",
    connected: "接続済み",
    notConnected: "未接続",
    chats: "チャットの保存場所",
    chatsLine: "このサーバーのHermesに保存されます。",
    license: "ライセンス",
    licenseLine: "PolyForm Noncommercial 1.0.0。商用利用には、Novogentの商用ライセンスが必要です。",
    diagnostics: "診断ファイルをダウンロード",
    diagnosticsPreparing: "準備中…",
    diagnosticsFooter:
      "サポート用に、バージョンと設定をまとめたファイルです。キーは設定の有無だけが記載され、メッセージ、メモリ、ファイルは含まれません。どこにも送信されません。",
    diagnosticsFailed: "診断ファイルを準備できませんでした。もう一度お試しください。",
  },
};
