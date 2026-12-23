import type { Translated } from "../../translation";

export const installer: Translated = {
  common: {
    yes: "はい",
    no: "いいえ",
    cancelled:
      "停止しました。完了した手順はそのまま残ります。続けるには、もう一度コマンドを実行してください。",
    needsAnswer:
      "「{{question}}」への回答がありません。コマンドをターミナルで実行するか、回答をオプションで指定してください（novogent help）。",
  },
  companion: {
    title: "既存のワークスペースにHermesを接続",
    origin:
      "ワークスペースのHTTPSアドレスを入力してください。サーバーと同じコンピューターなら、http://127.0.0.1にサーバーのポートを付けたアドレスも使えます。",
    name: "このコンピューターのHermesに名前を付けてください。再接続するときも同じ名前を使います。",
    invalidName:
      "半角の英小文字、数字、ハイフンを使って1〜32文字で入力してください。先頭は英字か数字にします。",
    invalidOrigin:
      "ワークスペースのアドレスだけを入力してください。離れた場所からの接続にはHTTPSが必要です。",
    secret:
      "ワークスペースの 設定 > サーバー に表示される、1回限りのペアリングコードを入力してください。",
    code: "ペアリングコードを最後まで入力してください。",
    restore: "ワークスペースのバックアップから、失われたHermesをこのコンピューターに復元しますか？",
    renewCode:
      "設定 > サーバー で、失われたHermesのコードを更新し、ここに入力してください。接続先のワークスペースはコードで決まります。",
    backupFile:
      "このコンピューターにある、オーナーの.ageバックアップのフルパスを入力してください。",
    invalidFile: "実在する.ageファイルのフルパスを入力してください。",
    installation: "設定 > サーバー で失われたHermesのIDをコピーし、ここに入力してください。",
    invalidInstallation: "IDをハイフンも含めて最後まで入力してください。",
    restoring: "選択したHermesを復元中",
    restoreFailed:
      "Hermesを復元できませんでした。バックアップ、ワークスペース、IDを確認してください。復元先を変えるには、新しい名前を使ってください。",
    incomplete:
      "このフォルダにはすでにデータがあります。バックアップを復元するには、まだ使っていない名前で最初からやり直してください。",
    retry:
      "このHermesはペアリング待ちです。インストーラーを開いて同じ名前とワークスペースのアドレスを使い、設定 > サーバー でこのHermesのコードを更新してください。",
    foreign: "この名前は別のワークスペースで使われています。新しい名前を選んでください。",
    busy: "このHermesはペアリング中かメンテナンス中です。終わるまでお待ちください。",
    protected:
      "このフォルダには別のHermesも入っています。データを残したままNovogentを削除してください。",
    options:
      "この接続のメンテナンスでは、Hermesのアップデートもデータの削除も必要ありません。--hermesと--purgeを外してください。",
    missing:
      "この名前でペアリングしたHermesは見つかりません。名前を確認するか、もう一度ペアリングしてください。",
    incompatible:
      "Hermes {{min}}以降と、そのゲートウェイクライアントが必要です。このコンピューターに入っているバージョンを確認してください。",
    working:
      "ボットが待機中か確認できませんでした。Hermesを確認し、進行中の作業が終わるまでお待ちください。",
    older:
      "このパッケージは、インストール済みのバージョンより古いものです。前のバージョンに戻すには、同じ名前を指定してrollbackを実行してください。",
    affected: "この変更は{{name}}の{{bots}}に影響します。",
    maintained: "{{name}}がNovogent {{version}}でワークスペースに再接続しました。",
    removed:
      "接続用のサービスとインストール済みのバージョンを削除しました。Hermesホーム、ペアリング、ワークスペースはそのまま残っています。",
    maintenanceFailed:
      "メンテナンスに失敗しました。このHermesのファイルとワークスペースへの接続を確認してから、もう一度お試しください。",
    recovered:
      "前のバージョンに戻しました。変更をやり直すには、もう一度コマンドを実行してください。",
    recoveryFailed:
      "復旧を完了できませんでした。Hermesとワークスペースへの接続を確認してから、同じ名前でrepairを実行してください。",
    unavailable: "このコンピューターではバックグラウンドサービスを実行できません。",
    pairing: "ワークスペースとHermesを確認中",
    failed:
      "接続を確認できませんでした。アドレスを確認し、ワークスペースのオーナーから新しいコードを受け取ってください。",
    done: "Hermesをペアリングしました。アクセス確認の状況は 設定 > サーバー で確認できます。",
  },
  help: {
    companion: "別のHermesを既存のワークスペースに接続",
    usage: "使い方: novogent <command> [オプション]",
    onboard: "このコンピューターにNovogentをインストール、またはインストールをやり直す",
    doctor: "このコンピューター、Hermes、インストール状態を確認（何も変更しません）",
    repair: "Hermesを探し直し、Novogentが接続できない原因を修復",
    status: "インストール状態と、応答があるかどうかを表示",
    control: "サーバー（とトンネル）を起動、停止、再起動",
    logs: "サーバーの出力を表示。-fで表示を続け、--tunnelでトンネルの出力を表示",
    update:
      "このバージョンをインストールして再起動。必要な場合や--hermesを付けた場合は、先にHermesをアップデート",
    updateCheck:
      "データのコピーでアップデートを試し、何が行われるかを表示（実行中のバージョンは変更しません）",
    rollback: "1つ前にインストールしたバージョンに戻す",
    connect: "Novogentへのアクセス方法を変更",
    quick: "Cloudflareのアカウントなしで一時的な公開アドレスを開く（Ctrl+Cで終了）",
    serve: "このターミナルでサーバーを実行（サービスが使うコマンド）",
    uninstall: "サービスとインストール済みのバージョンを削除。--purgeでデータも削除",
    backup: "スケジュールされたバックアップと同じ内容で、全体を今すぐバックアップ",
    restore: "現在のデータをバックアップの内容に置き換える（復旧キーの入力が必要）",
    options: "オプション:",
    home: "インストール先のフォルダ（デフォルトは~/.novogent）",
    lang: "表示する言語",
    yes: "質問せず、すべてデフォルトの回答で進める",
    access: "Novogentへのアクセス方法を質問なしで指定",
    memory: "メモリ用のHonchoをDockerに用意するかどうかを質問なしで指定",
  },
  system: {
    title: "このコンピューター",
    checking: "このコンピューターを確認中",
    checked: "コンピューターを確認しました",
    lowMemory:
      "このコンピューターのRAMは2GB未満です。ボットの動作が遅くなったり、止まったりすることがあります。",
    lowDisk: "ディスクの空き容量が5GB未満です。",
    inContainer:
      "コンテナの中で実行しているようです。コンテナでは、Novogentのイメージ（deploy/docker）を使うほうが簡単です。",
  },
  node: {
    looking: "Novogentのサーバーを動かすNodeを検索中",
    hermes: "Hermesに含まれるNode {{version}}",
    system: "このコンピューターのNode {{version}}（{{path}}）",
    installing: "HermesにNodeのインストールを依頼中",
    installFailed: "HermesがNodeをインストールできませんでした（終了コード {{code}}）。",
    missing:
      "Node {{min}}以降がHermesにもこのコンピューターにもなく、Hermesからもインストールできませんでした。",
  },
  report: {
    os: "{{name}}（{{arch}}）",
    memory: "RAM: {{total}}GB中{{free}}GBの空き",
    disk: "ディスク: {{free}}GBの空き",
    service: "バックグラウンドサービス: {{manager}}",
    serviceNone:
      "バックグラウンドサービスを管理する仕組みがありません。Novogentはターミナルを開いている間だけ動きます",
    linger:
      "{{user}}のサービスは、ログアウトすると停止します。Novogentを動かし続けるには、次のコマンドを1回実行してください: sudo loginctl enable-linger {{user}}",
    container: "コンテナの中で実行中",
    root: "rootで実行中です。ボットには通常のユーザーアカウントのほうが安全です。",
    tools: "見つかったもの: {{tools}}",
    hermesNone: "このコンピューターにHermesはありません",
    hermesBroken: "起動できません: {{error}}",
    hermesMethod: "{{method}}で{{dir}}にインストール済み",
    hermesOld: "Novogentが対応する最も古いHermes {{min}}より前のバージョンです",
    hermesNoClient:
      "このHermesにはNode用のゲートウェイクライアントがありません。アップデートしてください",
    hermesDesktop: "Hermesのデスクトップアプリがインストールされています: {{path}}",
    hermesContainer: "Hermesのコンテナが動作中です: {{name}}",
    homeMissing: "{{path}}はまだありません",
    home: "{{path}}",
    homeProfiles_other: "エージェント{{count}}体: {{names}}",
    homeModel: "モデル: {{model}}（{{provider}}）",
    homeNoModel: "モデルはまだ選ばれていません",
    homeGatewayUp: "ゲートウェイは動作中（v{{version}}）",
    homeGatewayDown: "ゲートウェイは停止中",
    homePluginOn: "Novogentのプラグインはオン（{{target}}）",
    homePluginOff: "Novogentのプラグインはリンク済みですがオフです（{{target}}）",
    homeBotMode: "Novogentのボットがすでに入っています",
  },
  hermes: {
    title: "Hermes",
    looking: "Hermesを検索中",
    shared:
      "Hermesを変更すると{{names}}の作業が中断するおそれがあるため、停止しました。アップデートや修復の前に、同じHermesを使っているものを確認してください。",
    unknown: "このコンピューターの不明なインストール",
    found_other: "Hermesが{{count}}個見つかりました",
    oldQuestion: "Hermes {{version}}は{{min}}より古いバージョンです。どうしますか？",
    update: "このHermesをアップデート",
    install: "公式インストーラーで新しいHermesをインストール",
    stop: "ここで停止",
    stopHint: "自分でHermesをインストールしてから、もう一度実行",
    missingQuestion:
      "このコンピューターには、Novogentで使えるHermesがありません。今すぐインストールしますか？",
    namedBroken:
      "Novogent用に選んだHermesを起動できません（{{bin}}: {{problem}}）。何も変更していません。このHermesを修復するか別のものを選んで、もう一度実行してください。",
    namedNoClient:
      "Novogent用に選んだHermes（{{bin}}）には、Novogentが使うゲートウェイクライアントがありません。何も変更していません。このHermesをアップデートするか別のものを選んで、もう一度実行してください。",
    stopped:
      "停止しました。Hermesをインストールしてから（{{url}}）、もう一度novogent onboardを実行してください。",
    stopped_app:
      "停止しました。Hermesをインストールしてから（{{url}}）、もう一度このコンピューターにNovogentをインストールしてください。",
    updating: "Hermesの更新機能でアップデート中",
    updateFailed: "Hermesのアップデートがコード{{code}}で終了しました。",
    installing: "Hermesのインストーラーを実行中（{{url}}）",
    installFailed: "Hermesのインストーラーがコード{{code}}で終了しました。",
    installed: "Hermesをインストールしました",
    notSettled:
      "インストールとアップデートをしても、Novogentで使えるHermesがありません。novogent doctorで確認してください。",
    notSettled_app:
      "インストールとアップデートをしても、Novogentで使えるHermesがありません。メニューの「このコンピューターのNovogent」にある「このコンピューターを確認」を開いてください。",
    preparing: "ワークスペースのHermesを準備中",
    prepared: "Hermesの準備完了",
  },
  home: {
    title: "Hermesホーム",
    question: "ワークスペースのボットをどこに置きますか？",
    separate: "ボット専用のHermesホーム（おすすめ）",
    separateHint: "{{path}}。今使っているHermesはそのまま残ります",
    existing: "今使っているHermes",
    existingHint_other: "{{path}}。{{count}}体のエージェントがボットになります",
    existingNew: "{{path}}（新しく作成）",
    sharedGateway:
      "今使っているHermesのゲートウェイが動作中です。Novogentも同じゲートウェイを使います。",
  },
  workspace: {
    question: "ボットのファイルとプロジェクトを置くフォルダ",
    absolute: "フルパスを入力してください。先頭は/、Windowsではドライブ文字です。",
    inRepository:
      "{{repository}}はgitリポジトリです。この中で作業するボットは、リポジトリを自分のプロジェクトとして扱います。",
  },
  port: {
    invalid: "{{port}}はポート番号ではありません（1〜65535）。",
    moved: "ポート{{from}}は使用中のため、Novogentは{{to}}を使います。",
    busy: "ポート{{port}}は別のプログラムが使用中です。",
  },
  access: {
    question: "Novogentにどうやってアクセスしますか？",
    addressUsed: "このアドレスは別のワークスペースで使われています。別のホスト名を選んでください。",
    invalidHostname: "novogent.example.comのように、https://を付けずに入力してください。",
    local: {
      label: "このコンピューターのみ",
      hint: "http://localhost。ほかの場所からのアクセスは、設定 > リモートアクセス かnovogent connectでいつでも追加できます",
      hint_app:
        "http://localhost。ほかの場所からのアクセスは、メニューの「このコンピューターのNovogent」でいつでも追加できます",
    },
    lan: {
      label: "ローカルネットワーク",
      hint: "同じネットワークのスマートフォンから{{address}}を開けます",
      none: "このコンピューターにはローカルネットワークのアドレスがありません。",
      passkeys:
        "ブラウザでパスキーと通知を使えるのは、HTTPSかlocalhostだけです。ローカルネットワークのアドレスでは、パスワードでログインしてください。",
    },
    cloudflare: {
      label: "Cloudflare Tunnel（外からのアクセスにおすすめ）",
      hint: "ポートを開けずに、独自ドメインの固定のhttpsアドレスを使えます。ドメインを登録したCloudflareアカウントが必要です",
      hostname: "独自ドメインのアドレス",
      downloading: "cloudflaredをダウンロード中",
      downloaded: "cloudflaredをダウンロードしました",
      needsLogin:
        "Cloudflareへのログインにはブラウザが必要です。ターミナルでnovogent connectを実行するか、トークンを使う方法（cloudflare-token）を選んでください。",
      loginNote:
        "ブラウザでCloudflareのページが開きます。ログインしてドメインを選び、承認してください。ブラウザが開かないときは、cloudflaredが表示するリンクを開いてください。",
      loginFailed: "Cloudflareへのログインが完了しませんでした。",
      downloadFailed: "cloudflaredをダウンロードできませんでした。",
      creating: "トンネルをセットアップ中",
      tunnelFailed: "トンネルをセットアップできませんでした。",
      routing: "アドレスをトンネルに割り当て中",
      recordExists: "{{host}}にはすでに別の接続先が設定されています。このトンネルに変更しますか？",
      routeFailed: "DNSレコードを作成できませんでした。",
    },
    cloudflareToken: {
      label: "Cloudflare Tunnel（トークン使用）",
      hint: "Cloudflareのダッシュボードでトンネルを作成し、トークンを貼り付けます。ここでブラウザは必要ありません",
      steps:
        "1. Cloudflareのダッシュボードで Zero Trust > Networks > Tunnels > Create a tunnel（Cloudflared）を開きます。\n2. public hostnameを追加し、serviceを{{service}}に設定します。\n3. 表示されたインストール用コマンドからトークン（--tokenの後ろの長い文字列）をコピーします。",
      token: "トンネルのトークン",
      invalid: "トンネルのトークンではないようです。",
    },
    tailscale: {
      label: "Tailscale（プライベートネットワーク）",
      ready: "tailnetにあるデバイスからhttps://{{name}}を開けます",
      stopped:
        "Tailscaleはインストール済みですが、接続されていません。先にtailscale upを実行してください。",
      missing: "Tailscaleがインストールされていません（tailscale.com/download）。",
      serving: "tailnetのアドレスをオンにしています",
      serveFailed:
        "tailscale serveに失敗しました。Tailscaleの管理画面で、tailnetのHTTPSをオンにする必要があるかもしれません。sudoなしで使うには、次のコマンドを1回実行してください: sudo tailscale set --operator=$USER",
    },
    proxy: {
      address:
        "プロキシのIPアドレス（アクセス元の情報は、このアドレスから届いたものだけを信頼します）",
      invalidAddress: "192.168.1.10のように、IPアドレスを入力してください。",
      label: "独自ドメインとリバースプロキシ",
      hint: "このコンピューターの手前に置いたCaddy、nginx、Traefikなどのプロキシ",
      url: "アクセス用のアドレス",
      invalid: "https://novogent.example.comのように、アドレス全体を入力してください。",
      remote:
        "プロキシは別のコンピューターで動いていますか？その場合、Novogentはこのコンピューターの中だけでなく、ネットワークからの接続も受け付けます。",
      snippet: "プロキシの設定（{{folder}}にも保存しました）",
    },
  },
  app: {
    installing: "Novogentをインストール中",
    installed: "Novogent {{folder}}をインストールしました",
  },
  plugin: {
    enabling: "NovogentのHermesプラグインをオンにしています",
    enabled: "プラグインはオンです",
    keptFolder: "プラグインのフォルダはそのまま残しました",
    keptFolderNote:
      "Hermesに別のplugins/novogentフォルダがすでにあるため、そのまま残しました。このバージョンのプラグインを使うには、フォルダを削除してもう一度実行してください。",
    reloading: "新しいプラグインをHermesに読み込み中",
    reloaded_other: "{{count}}体のボットで新しいプラグインが動いています",
    noGateway: "Hermesのゲートウェイは停止中です。新しいプラグインは次の起動時に読み込まれます",
    notReloaded: "Hermesは以前のプラグインのままです",
    reloadFailed:
      "Hermesのゲートウェイを再起動するまで、{{bots}}では以前のプラグインが使われます（hermes gateway restart）。",
    reloadFailed_app:
      "このコンピューターの再起動などでHermesのゲートウェイが再起動するまで、{{bots}}では以前のプラグインが使われます。",
  },
  gateway: {
    installing: "Hermesのゲートウェイをサービスとしてセットアップ中",
    installed: "Hermesのゲートウェイサービスの準備完了",
    failed:
      "Hermesのゲートウェイサービスをセットアップできませんでした。必要なときにNovogentのサーバーがゲートウェイを起動します",
    stopping: "Novogentのボットが使うHermesのゲートウェイを停止中",
    stopped: "Hermesのゲートウェイを停止しました",
    notStopped: "Hermesのゲートウェイが停止しませんでした。終了するまでボットは動き続けます",
    checking: "NovogentからHermesへの接続を確認中",
    reachable: "NovogentからHermesに接続できます",
    unreachable: "NovogentからHermesに接続できません",
    reasonTitle: "Hermesからのメッセージ",
    repairLater:
      "NovogentがHermesに接続できるまで、ボットは返信できません。上の原因を解決したら、novogent repairで接続を確認して修復できます。",
    repairLater_app:
      "NovogentがHermesに接続できるまで、ボットは返信できません。上の原因を解決したら、メニューの「このコンピューターのNovogent」にある「Hermesとの接続を修復」で確認と修復ができます。",
  },
  service: {
    installing: "バックグラウンドサービスをセットアップ中",
    installed: "サービスの準備完了（{{manager}}）",
    starting: "Novogentを起動中",
    started: "Novogentを起動しました",
    unavailable:
      "このコンピューターにはバックグラウンドサービスを管理する仕組みがありません。Novogentは手動で起動してください。",
    linger:
      "{{user}}のサービスは、ログアウトすると停止します。Novogentを動かし続けるには、次のコマンドを1回実行してください: sudo loginctl enable-linger {{user}}",
    lingerOn: "ログアウトしてもNovogentは動き続けます",
    runYourself: "Novogentを起動するコマンド",
  },
  health: {
    waiting: "サーバーの応答を待っています",
    up: "サーバーが応答しました（v{{version}}）",
    timeout: "サーバーが90秒以内に応答しませんでした",
    failed: "Novogentが起動しませんでした。",
    logsTitle: "原因を確認するコマンド",
  },
  done: {
    title: "Novogentの準備ができました",
    open: "{{url}}を開く",
    addresses: "次のアドレスでも開けます:",
    ownerLink:
      "次のリンクで、ワークスペースのオーナーのアカウントを作成してください。セットアップコードはリンクに含まれています:",
    ownerCode: "アドレスを自分で入力する場合のセットアップコード: {{code}}",
    model: "続いて、アプリでモデルのアカウントを追加すると、最初のボットとチャットを始められます。",
    connectLater: "スマートフォンやほかの場所からアクセスするには: novogent connect",
    outro: "完了しました。",
  },
  onboard: {
    title: "Novogent {{version}}",
    again:
      "{{home}}にはNovogent {{version}}がすでにインストールされています。ワークスペースのデータは残り、選んだ項目だけが変わります。",
    applying: "インストール中",
    stopped: "インストールを停止しました。",
  },
  doctor: {
    title: "Novogentの確認",
    noInstall: "{{home}}にはまだNovogentがインストールされていません（novogent onboard）。",
    noInstall_app: "{{home}}にはまだNovogentがインストールされていません。",
    done: "確認が終わりました。何も変更していません。",
  },
  status: {
    title: "インストール状態",
    version: "バージョン {{version}}（{{root}}）",
    address: "アドレス: {{url}}",
    access: "アクセス方法: {{kind}}",
    workspace: "作業フォルダ: {{path}}",
    hermes: "Hermes: {{bin}}、ホーム: {{home}}",
    server: "サーバーのサービス: {{state}}",
    tunnel: "トンネルのサービス: {{state}}",
    noService: "バックグラウンドサービスなし（手動で起動）",
    up: "応答あり（v{{version}}）",
    down: "応答なし",
    ownerLink: "オーナーのアカウントを作成（最初のアカウントができるまで有効）: {{link}}",
    memory: "メモリ（Honcho）: {{url}}、{{state}}",
    memoryUp: "動作中",
    memoryDown: "停止中",
    memoryUnknown: "Dockerの応答なし",
    kinds: {
      local: "このコンピューターのみ",
      lan: "ローカルネットワーク",
      cloudflare: "Cloudflare Tunnel",
      "cloudflare-token": "Cloudflare Tunnel（トークン使用）",
      tailscale: "Tailscale",
      proxy: "独自ドメインとリバースプロキシ",
    },
  },
  manage: {
    notInstalled: "{{home}}にNovogentはインストールされていません（novogent onboard）。",
    notInstalled_app: "{{home}}にNovogentはインストールされていません。",
    noService: "バックグラウンドサービスがありません。novogent serveで実行してください。",
    noService_app:
      "このNovogentはバックグラウンドサービスなしで動いているため、アプリから起動や停止ができません。",
    started: "起動しました",
    stopped: "停止しました",
    restarted: "再起動しました",
    restartYourself: "新しいバージョンを使うには、実行中のnovogent serveを再起動してください。",
    restartYourself_app:
      "新しいバージョンを使うには、Novogentを実行している場所で再起動してください。",
  },
  memory: {
    ask: "このコンピューターにメモリをセットアップしますか？メモリ用のサービスHonchoを今Dockerにダウンロードし、アプリでメモリのモデルを選ぶと起動します。",
    preparing: "メモリ用のHonchoをダウンロード中（初回は数分かかります）",
    prepared: "メモリ用のHonchoをダウンロードしました",
    turnOn:
      "メモリをオンにするには、アプリの 設定 > メモリ でメモリのモデルを選び、「メモリをセットアップ」を押してください。",
    elsewhere:
      "メモリはHonchoで動きます。Novogentが自動でセットアップできるのは、LinuxとmacOSです。このコンピューターでは、自分で動かしているHonchoをアプリの 設定 > メモリ で接続してください。",
    docker: {
      missing:
        "メモリはDocker上のHonchoで動きますが、このコンピューターにはDockerがありません。DockerとComposeをインストールしてから、アプリの 設定 > メモリ でメモリをセットアップしてください。",
      stopped:
        "メモリはDocker上のHonchoで動きますが、Dockerが起動していません。Dockerを起動してから、アプリの 設定 > メモリ でメモリをセットアップしてください。",
      denied:
        "メモリはDocker上のHonchoで動きますが、このユーザーにはDockerを使う権限がありません。ユーザーをdockerグループに追加してから、アプリの 設定 > メモリ でメモリをセットアップしてください。",
    },
    problems: {
      unsupported:
        "Novogentがメモリ用のHonchoを自動でセットアップできるのは、LinuxとmacOSだけです。",
      noDocker: "DockerとComposeがありません。",
      dockerStopped: "Dockerが起動していません。",
      dockerDenied: "このユーザーにはDockerを使う権限がありません。",
      portsBusy: "メモリ用のHonchoが使うポートを、別のプログラムが使用中です。",
      download:
        "メモリ用のHonchoをダウンロードできませんでした。アプリの 設定 > メモリ でやり直せます。",
      start: "メモリ用のHonchoが起動しませんでした。",
      timeout: "メモリ用のHonchoが時間内に応答しませんでした。",
      database: "メモリのデータベースを読み書きできませんでした。",
    },
    failed: "メモリ用のHonchoを準備できませんでした。アプリの 設定 > メモリ でやり直せます。",
    updating: "メモリ用のHonchoをアップデート中",
    updated: "メモリ用のHonchoは最新です",
    updateFailed: "メモリ用のHonchoをアップデートできませんでした",
    updateFailedNote:
      "メモリ用のHonchoは以前のバージョンのまま動いています。Dockerが起動しているか確認して、もう一度アップデートしてください。",
  },
  update: {
    title: "Novogentをアップデート中",
    done: "アップデートしました。",
    same: "Novogent {{version}}は、すでにこのビルドで動いています。",
    older:
      "このパッケージのバージョンは{{version}}で、インストール済みの{{installed}}より古いものです。前のバージョンに戻すには、novogent rollbackを使ってください。",
    older_app:
      "このアプリに含まれるバージョンは{{version}}で、インストール済みの{{installed}}より古いものです。前のバージョンに戻すには、メニューの「このコンピューターのNovogent」にある「前のバージョンに戻す」を使ってください。",
    busy: "バックアップか復元の実行中です。終わってからアップデートしてください。",
    checkTitle: "Novogent {{version}}へのアップデートを確認中",
    checkInstalled: "新しいバージョンのパッケージをインストールできます",
    checkBefore: "アップデートの前に",
    checkOneWay:
      "このアップデートではボットに新しいIDが付きます。成功したあとは、novogent rollbackでも元に戻せません。先にこのコンピューターのディスクのコピーを取ってください。",
    checkHermes: "Hermesも最新バージョンになります。これは元に戻せません。",
    checkUntried:
      "新しいバージョンが起動するかどうかは、この確認では試せません。起動しなければ、自動で現在のバージョンに戻ります。",
    checkDone:
      "データのコピーでは、アップデートに問題はありませんでした。何も変更しておらず、Novogent {{version}}は動作を続けています。インストールするには、novogent updateを実行してください。",
    checkFailed:
      "アップデートはここで止まります。何も変更しておらず、Novogent {{version}}は動作を続けています。",
    diskFilled:
      "メモリのデータベースを保存している間に、ディスクの空き容量がなくなりました。空き容量を増やしてから、もう一度アップデートしてください。",
    noRoom: "アップデートにはこのディスクに{{needed}}の空き容量が必要ですが、残りは{{free}}です。",
    hermesNeeded:
      "このバージョンにはHermes {{min}}以降が必要です。今は{{version}}なので、新しいバージョンをデータのコピーで試したあとに、Hermesをアップデートします。",
    hermesOld:
      "Hermesは{{version}}のままですが、このバージョンのNovogentには{{min}}以降が必要です。Novogentは変更していません。Hermesをアップデートしてから、もう一度Novogentをアップデートしてください。",
    hermesUntested:
      "このバージョンのNovogentは、Hermes {{version}}ではまだテストされていません。テスト済みの最新バージョンは{{tested}}です。影響を受ける機能があるかどうかは、設定 > サーバー で確認できます。",
    stopping: "サーバーを停止中",
    stopped: "サーバーを停止しました",
    saving: "現在のデータベースを保存中",
    saved: "データベースを{{file}}に保存しました",
    savingMemory: "メモリのデータベースを保存中",
    memorySaved: "メモリのデータベースを{{file}}に保存しました",
    memoryNotSaved:
      "メモリのデータベースを保存できなかったため、今回はメモリをアップデートせず、現在のバージョンのまま使います。",
    memoryKept: "事前にデータベースを保存できなかったため、メモリは現在のバージョンのままです。",
    trying: "新しいバージョンのデータベース変更をコピーで試しています",
    tried_other: "{{count}}件のデータベース変更を問題なく適用できます",
    noChanges: "このバージョンではデータベースの変更はありません",
    transferring: "ボットのIDとワークスペースのデータを確認中",
    transferred: "ワークスペースのデータとボットの対応を確認しました",
    incompatible:
      "このビルドでは開けないワークスペースがあります。すべてに対応するビルドを選んでください。",
    protected:
      "ここにはほかのワークスペースも入っています。データを残したままアンインストールしてください。",
    savedTransfer:
      "このビルド用に保存した以前のデータベースがすでにあります。復旧用のファイルはそのまま残しました。",
    uncertain:
      "確認できないデータがありました。元のHermes、ボットの履歴、ワークスペースを使ってください。",
    unverified: {
      home: "{{subject}}が、インストール時に設定したものと異なります。元のHermesホーム、プラグインのリンク、作業フォルダを戻してから、もう一度アップデートしてください。",
      renamed:
        "ボット{{subject}}は以前は別の名前だったため、当時のデータを別のボットのものと区別できません。",
      older:
        "{{subject}}は同じ名前のボットより古いため、以前にいた別のボットのものかもしれません。Hermesホームをコピーまたは復元した場合も、データより新しく見えます。",
      history:
        "ボット{{subject}}の操作の記録が別のボットの履歴にあるため、そのボットのものかもしれません。",
      folder:
        "{{subject}}はリンクです。フォルダそのものを置いてから、もう一度アップデートしてください。",
      database: "このデータベースは、公開版のNovogentが作成したものではありません（{{subject}}）。",
      record: "このデータを読み込めませんでした: {{subject}}。",
      changed: "アップデート中に{{subject}}が変更されました。もう一度アップデートしてください。",
    },
    deletedBots: "次の削除済みのボットのデータとファイルは、それぞれのIDで残しました: {{names}}。",
    severalPeople:
      "これからは、チャットが人ごとに分かれます。これまでのチャットは最初のオーナーに残り、ほかのアカウントはすべてのボットと話して仕事を頼めます。変更するには、設定 > メンバー を開いてください。",
    unclaimed_other:
      "設定した人がわからないルーティンとカードが{{count}}件あり、今は読み取りしかできません。自分の権限で実行させるには、それぞれを開いて保存してください。",
    trialFailed: "新しいバージョンのデータベース変更をコピーに適用できませんでした",
    stoppedBy: "アップデートが止まった原因",
    unchanged: "何も変更していません。Novogent {{version}}が、データもそのままで再び動いています。",
    stillDown:
      "何も変更していませんが、Novogent {{version}}を起動し直しても応答がありませんでした。原因はnovogent logsで確認できます。",
    stillDown_app:
      "何も変更していませんが、Novogent {{version}}を起動し直しても応答がありませんでした。原因は、メニューの「このコンピューターのNovogent」にある「サーバーの出力」で確認できます。",
    waiting: "Novogent {{version}}の応答を待っています",
    noAnswer: "Novogent {{version}}が応答しませんでした",
    didNotStart: "Novogent {{version}}が起動しませんでした。",
    serverOutput: "サーバーの最後の出力:",
    reverting: "データベースをアップデート前の状態にして、{{version}}に戻しています",
    reverted:
      "Novogent {{version}}が、アップデート前のデータで再び動いています。アップデートは適用していません。",
    revertFailed:
      "Novogent {{version}}も起動しませんでした。アップデート前のデータベースは{{file}}にあります。原因はnovogent logsで確認できます。",
    revertFailed_app:
      "Novogent {{version}}も起動しませんでした。アップデート前のデータベースは{{file}}にあります。原因は、メニューの「このコンピューターのNovogent」にある「サーバーの出力」で確認できます。",
    cannotRevert: "戻せる前のバージョンがありません。原因はnovogent logsで確認できます。",
    cannotRevert_app:
      "戻せる前のバージョンがありません。原因は、メニューの「このコンピューターのNovogent」にある「サーバーの出力」で確認できます。",
  },
  connect: {
    title: "Novogentへのアクセス方法",
    address: "新しいアドレス",
    done: "Novogentには{{url}}でアクセスできます。",
  },
  quick: {
    starting: "一時的なアドレスを準備中",
    ready: "一時的なアドレス（Ctrl+Cで終了）",
    temporary:
      "このアドレスを知っている人は誰でもログインページを開けます。アドレスは実行するたびに変わります。固定のアドレスを使うには、novogent connectを実行してください。",
    closed: "一時的なアドレスを閉じました。",
  },
  backup: {
    title: "Novogentをバックアップ中",
    off: "バックアップの復旧キーがまだありません。アプリの 設定 > バックアップ でオンにしてください。キーが表示されるのは1回だけです。",
    steps: {
      hermes:
        "Hermesをバックアップ中: すべてのボットと、その会話、メモリ、スキル、ルーティン、ログイン情報",
      database: "Novogentのデータベースと機密情報をバックアップ中",
      memory: "メモリのデータベースをバックアップ中",
      archive: "作業フォルダも含めて、バックアップを復旧キーで暗号化中",
      folder: "バックアップ用のフォルダにコピー中",
      s3: "ストレージにアップロード中",
    },
    problems: {
      off: "バックアップの復旧キーがまだありません。",
      notInstalled: "ここにはNovogentがインストールされていません。",
      busy: "別のバックアップか復元が実行中です。",
      hermes: "Hermesをバックアップできませんでした。",
      database: "Novogentのデータベースを読み込めませんでした。",
      archive: "バックアップファイルを書き込めませんでした。ディスクの空き容量を確認してください。",
    },
    done: "バックアップしました: {{file}}（{{size}}）",
    missingMachines:
      "このバックアップには、一部のHermesのデータが入っていません。設定 > サーバー で接続を確認して、もう一度バックアップしてください。",
    missingMemory:
      "Honchoが起動していなかったため、このバックアップにはメモリのデータベースが入っていません。",
    missingHermesFiles:
      "Hermesのファイルの一部は含まれていません。残りはすべてバックアップに入っています。",
    folderFailed: "バックアップ用のフォルダにコピーできませんでした。",
    s3Failed: "ストレージにアップロードできませんでした。",
  },
  restore: {
    title: "バックアップを復元中",
    noFile: "{{file}}にファイルがありません。",
    askKey: "バックアップの復旧キー",
    notAKey: "復旧キーはAGE-SECRET-KEY-PQ-1で始まります。",
    fetching: "ストレージからバックアップをダウンロード中",
    opening: "バックアップを開いています",
    opened: "バックアップを開きました（作成日: {{date}}）",
    wrongKey: "この復旧キーではバックアップを開けません。",
    notABackup: "このファイルはNovogentのバックアップではないか、壊れています。",
    summaryTitle: "バックアップの内容",
    summary: "作成日: {{date}}、Novogent {{novogent}}、Hermes {{hermes}}。",
    summaryMemory: "メモリのデータベースも入っています。",
    summaryNoMemory: "メモリのデータベースは入っていません。",
    undoPoint: "復元を元に戻せるように、先に現在の状態をバックアップ中",
    undoPointMade: "現在の状態を{{file}}にバックアップしました",
    stopping: "Novogentとボットを停止中",
    steps: {
      hermes: "Hermesを復元中: すべてのボットと、その会話、メモリ、ログイン情報",
      database: "Novogentのデータベースと機密情報を復元中",
      workspace: "作業フォルダを復元中",
      memory: "メモリのデータベースを復元し、Honchoを起動中",
    },
    hermesNote: "Hermesが復元しなかったファイル:",
    hermesRefused:
      "Hermesがバックアップを受け付けず、何も復元されませんでした。現在の状態は変わっていません。",
    unchanged: "Novogentは元の状態で再び動いています。",
    startYourself: "Novogentをもう一度起動してください。自動で起動するサービスはありません。",
    workspaceAside: "元の作業フォルダは{{folder}}に移しました。",
    memoryFailed:
      "メモリ用のHonchoを復元できませんでした: {{problem}} Honchoが再び動くまで、ボットはメモリを使えません。",
    done: "復元しました。元に戻すには、同じ復旧キーで{{file}}を復元してください。",
    failed: "復元が途中で止まりました。",
    undo: "バックアップの一部はすでに反映されています。元に戻すには、同じ復旧キーで{{file}}を復元してください。",
  },
  rollback: {
    incompatible:
      "このバージョンでは、ワークスペースのボットIDを読み取れません。前のバージョンに戻すときは、当時のデータベースと作業フォルダも一緒に復元してください。",
    none: "戻せる前のバージョンがありません。",
    done: "{{folder}}に戻しました。",
  },
  repair: {
    title: "NovogentとHermesの接続を修復中",
    noVersion:
      "修復できるバージョンが見つかりません。novogent onboardを実行して、もう一度インストールしてください。",
    noVersion_app:
      "修復できるバージョンが見つかりません。メニューの「このコンピューターのNovogent」にある「インストールをやり直す」で、もう一度インストールしてください。",
    moved: "Novogentが使うHermesを{{to}}に変更しました（以前は{{from}}）",
    gateway: "Hermesのゲートウェイサービスを更新中",
    gatewayStarted: "Hermesのゲートウェイサービスは最新の状態で動いています",
    gatewayFailed: "Hermesのゲートウェイサービスが起動しませんでした",
    noGatewayService:
      "このHermesホームにはゲートウェイサービスがありません。Novogentのサーバーがゲートウェイを起動します",
    done: "修復しました。NovogentからHermesに接続できます。",
    notDone:
      "まだNovogentからHermesに接続できません。原因は、上のHermesからのメッセージを確認してください。",
    stopped: "修復を停止しました。",
  },
  uninstall: {
    purgeQuestion:
      "{{home}}を、ワークスペースのデータベース、機密情報、Novogent用のHermesホームごと削除しますか？この操作は取り消せません。",
    keptData:
      "削除しました。ワークスペースのデータは{{home}}に残っています。novogent onboardを実行すると、また使えます。",
    keptData_app:
      "削除しました。ワークスペースのデータは{{home}}に残っています。このコンピューターにもう一度Novogentをインストールすると、また使えます。",
    purged: "すべてのデータとともに削除しました。",
  },
};
