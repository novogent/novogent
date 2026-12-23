import type { Translated } from "../../translation";

export const installer: Translated = {
  common: {
    yes: "예",
    no: "아니요",
    cancelled:
      "중지했어요. 이미 끝난 단계는 그대로 남아요. 이어서 하려면 명령어를 다시 실행하세요.",
    needsAnswer:
      "“{{question}}” 질문에 답변이 없어요. 터미널에서 명령어를 실행하거나 답변을 옵션으로 지정하세요 (novogent help).",
  },
  companion: {
    title: "기존 워크스페이스에 Hermes 연결",
    origin:
      "워크스페이스의 HTTPS 주소를 입력하세요. 서버가 있는 컴퓨터라면 http://127.0.0.1 뒤에 서버 포트를 붙여 써도 돼요.",
    name: "이 컴퓨터에 설치된 Hermes의 이름을 정하세요. 다시 연결할 때도 같은 이름을 쓰세요.",
    invalidName:
      "영문 소문자, 숫자, 하이픈으로 1~32자를 입력하세요. 첫 글자는 영문자나 숫자여야 해요.",
    invalidOrigin: "워크스페이스 주소만 입력하세요. 원격으로 연결하려면 HTTPS가 필요해요.",
    secret: "워크스페이스의 설정 > 서버에서 받은 일회용 페어링 코드를 입력하세요.",
    code: "페어링 코드를 끝까지 입력하세요.",
    restore: "유실된 Hermes를 워크스페이스 백업에서 이 컴퓨터로 복원할까요?",
    renewCode:
      "설정 > 서버에서 유실된 설치의 새 페어링 코드를 만들어 여기에 입력하세요. 이 코드로 어떤 워크스페이스인지 확인해요.",
    backupFile: "이 컴퓨터에 있는 소유자의 .age 백업 파일 전체 경로를 입력하세요.",
    invalidFile: "실제로 있는 .age 파일의 전체 경로를 입력하세요.",
    installation: "설정 > 서버에서 유실된 설치의 ID를 복사해 여기에 입력하세요.",
    invalidInstallation: "하이픈까지 포함해 설치 ID 전체를 입력하세요.",
    restoring: "선택한 Hermes 복원 중",
    restoreFailed:
      "복원하지 못했어요. 백업, 워크스페이스, 설치 ID를 확인하세요. 다른 곳에 복원하려면 새 이름을 쓰세요.",
    incomplete:
      "이 폴더에는 이미 데이터가 있어요. 백업을 복원하려면 아직 쓰지 않은 이름으로 다시 시작하세요.",
    retry:
      "이 설치는 페어링을 기다리고 있어요. 설치 프로그램을 열어 같은 이름과 워크스페이스 주소를 입력하고, 설정 > 서버에서 이 설치의 새 페어링 코드를 만드세요.",
    foreign: "다른 워크스페이스에서 쓰는 이름이에요. 새 이름을 고르세요.",
    busy: "이 Hermes에서 이미 페어링이나 유지 관리 작업이 진행 중이에요. 끝날 때까지 기다려 주세요.",
    protected:
      "이 폴더에는 별도로 설치한 Hermes가 있어요. 데이터는 삭제하지 말고 Novogent만 제거하세요.",
    options:
      "이 연결은 Hermes를 업데이트하거나 데이터를 삭제하지 않고도 관리할 수 있어요. --hermes와 --purge를 빼고 실행하세요.",
    missing: "이 이름으로 페어링된 설치가 없어요. 이름을 확인하거나 Hermes를 다시 페어링하세요.",
    incompatible:
      "Hermes {{min}} 이상과 게이트웨이 클라이언트가 필요해요. 이 컴퓨터에 설치된 버전을 확인하세요.",
    working:
      "봇이 모두 대기 중인지 확인하지 못했어요. Hermes를 확인하고 진행 중인 일이 끝날 때까지 기다려 주세요.",
    older: "이 패키지는 설치된 버전보다 오래됐어요. 같은 설치 이름으로 rollback을 실행하세요.",
    affected: "변경하면 {{name}}에 있는 다음 봇이 영향을 받아요: {{bots}}.",
    maintained: "{{name}}: Novogent {{version}} 버전으로 워크스페이스에 다시 연결했어요.",
    removed:
      "연결 서비스와 설치된 버전을 제거했어요. Hermes 데이터 폴더, 페어링과 워크스페이스는 그대로 있어요.",
    maintenanceFailed:
      "작업을 마치지 못했어요. 이 설치의 파일과 워크스페이스 연결을 확인하고 다시 시도해 주세요.",
    recovered: "이전 버전으로 되돌렸어요. 다시 변경하려면 명령어를 한 번 더 실행하세요.",
    recoveryFailed:
      "복구를 마치지 못했어요. Hermes와 워크스페이스 연결을 확인한 다음 같은 이름으로 repair를 실행하세요.",
    unavailable: "이 컴퓨터에서는 백그라운드 서비스를 실행할 수 없어요.",
    pairing: "워크스페이스와 Hermes 확인 중",
    failed: "연결을 확인하지 못했어요. 주소를 확인하고 워크스페이스 소유자에게 새 코드를 받으세요.",
    done: "Hermes를 페어링했어요. 접속 확인 결과는 설정 > 서버에서 볼 수 있어요.",
  },
  help: {
    companion: "따로 설치한 Hermes를 기존 워크스페이스에 연결",
    usage: "사용법: novogent <command> [옵션]",
    onboard: "이 컴퓨터에 Novogent를 설치하거나 설치를 다시 실행",
    doctor: "아무것도 변경하지 않고 이 컴퓨터, Hermes, 설치 상태를 점검",
    repair: "Hermes를 다시 찾아 Novogent가 연결하지 못하는 문제를 해결",
    status: "설치 정보와 응답 여부 표시",
    control: "서버(와 터널)를 시작, 중지 또는 다시 시작",
    logs: "서버 로그 표시. -f는 계속 이어서 표시, --tunnel은 터널 로그 표시",
    update:
      "이 버전을 설치하고 다시 시작. 이 버전에 필요하거나 --hermes를 쓰면 Hermes를 먼저 업데이트",
    updateCheck:
      "데이터 사본에 업데이트를 시험해 보고 결과를 알려 줌. 실행 중인 버전은 그대로 유지",
    rollback: "바로 전에 설치했던 버전으로 되돌리기",
    connect: "Novogent 접속 방법 변경",
    quick: "Cloudflare 계정 없이 임시 공개 주소 열기 (Ctrl+C를 누를 때까지)",
    serve: "이 터미널에서 서버 실행 (서비스가 쓰는 명령어)",
    uninstall: "서비스와 설치된 버전 제거. --purge는 데이터까지 삭제",
    backup: "예약 백업과 똑같이 설치 전체를 지금 백업",
    restore: "이 설치의 데이터를 백업으로 교체. 복구 키를 물어봄",
    options: "옵션:",
    home: "설치 폴더 (기본값 ~/.novogent)",
    lang: "이 메시지의 언어",
    yes: "묻지 않고 모든 질문에 기본값 사용",
    access: "Novogent 접속 방법을 묻지 않고 지정",
    memory: "메모리용 Honcho를 Docker에 준비할지 묻지 않고 지정",
  },
  system: {
    title: "이 컴퓨터",
    checking: "컴퓨터 확인 중",
    checked: "컴퓨터 확인 완료",
    lowMemory: "이 컴퓨터의 RAM이 2GB보다 적어요. 봇이 느려지거나 멈출 수 있어요.",
    lowDisk: "디스크 여유 공간이 5GB보다 적어요.",
    inContainer:
      "컨테이너 안에서 실행 중인 것 같아요. 컨테이너에서는 Novogent 이미지(deploy/docker)를 쓰는 편이 더 간단해요.",
  },
  node: {
    looking: "Novogent 서버를 실행할 Node 찾는 중",
    hermes: "Hermes의 Node {{version}}",
    system: "이 컴퓨터의 Node {{version}} ({{path}})",
    installing: "Hermes로 Node 설치 중",
    installFailed: "Hermes가 Node를 설치하지 못했어요 (종료 코드 {{code}}).",
    missing: "Hermes에도 이 컴퓨터에도 Node {{min}} 이상이 없고, Hermes가 설치하지도 못했어요.",
  },
  report: {
    os: "{{name}} ({{arch}})",
    memory: "RAM: {{total}}GB 중 {{free}}GB 사용 가능",
    disk: "디스크: {{free}}GB 사용 가능",
    service: "백그라운드 서비스: {{manager}}",
    serviceNone: "백그라운드 서비스 관리자가 없어서 터미널을 열어 둔 동안에만 Novogent가 실행돼요",
    linger:
      "{{user}} 계정의 서비스는 로그아웃하면 중지돼요. Novogent를 계속 실행하려면 한 번만 실행하세요: sudo loginctl enable-linger {{user}}",
    container: "컨테이너 안에서 실행 중",
    root: "root로 실행하고 있어요. 봇에게는 일반 계정이 더 안전해요.",
    tools: "찾은 도구: {{tools}}",
    hermesNone: "이 컴퓨터에 Hermes가 없음",
    hermesBroken: "실행되지 않음: {{error}}",
    hermesMethod: "설치 방식: {{method}}, 위치: {{dir}}",
    hermesOld: "Novogent에 필요한 최소 버전 {{min}}보다 오래됨",
    hermesNoClient: "이 Hermes에는 Node용 게이트웨이 클라이언트가 없음. 업데이트 필요",
    hermesDesktop: "Hermes 데스크톱 앱이 설치되어 있음: {{path}}",
    hermesContainer: "Hermes 컨테이너 실행 중: {{name}}",
    homeMissing: "{{path}} 폴더가 아직 없음",
    home: "{{path}}",
    homeProfiles_other: "에이전트 {{count}}개: {{names}}",
    homeModel: "모델: {{model}} ({{provider}})",
    homeNoModel: "아직 고른 모델 없음",
    homeGatewayUp: "게이트웨이 실행 중 (v{{version}})",
    homeGatewayDown: "게이트웨이 실행 중 아님",
    homePluginOn: "Novogent 플러그인 켜짐 ({{target}})",
    homePluginOff: "Novogent 플러그인이 연결됐지만 꺼져 있음 ({{target}})",
    homeBotMode: "이미 Novogent의 봇이 있음",
  },
  hermes: {
    title: "Hermes",
    looking: "Hermes 찾는 중",
    shared:
      "Hermes를 변경하면 {{names}}에서 하던 일이 끊길 수 있어서 중지했어요. 업데이트하거나 복구하기 전에 어떤 설치가 같은 Hermes를 쓰는지 확인하세요.",
    unknown: "확인되지 않은 로컬 설치",
    found_other: "Hermes {{count}}개를 찾았어요",
    oldQuestion: "Hermes {{version}} 버전은 필요한 {{min}} 버전보다 오래됐어요. 어떻게 할까요?",
    update: "이 Hermes 업데이트",
    install: "공식 설치 프로그램으로 새 Hermes 설치",
    stop: "여기서 중지",
    stopHint: "Hermes를 직접 설치한 다음 다시 실행하세요",
    missingQuestion: "이 컴퓨터에는 Novogent가 쓸 수 있는 Hermes가 없어요. 지금 설치할까요?",
    namedBroken:
      "Novogent용으로 고른 Hermes가 실행되지 않아요 ({{bin}}: {{problem}}). 변경한 것은 없어요. 이 Hermes를 복구하거나 다른 것을 고른 다음 다시 실행하세요.",
    namedNoClient:
      "Novogent용으로 고른 Hermes({{bin}})에 Novogent가 쓰는 게이트웨이 클라이언트가 없어요. 변경한 것은 없어요. 이 Hermes를 업데이트하거나 다른 것을 고른 다음 다시 실행하세요.",
    stopped: "중지했어요. Hermes를 설치한 다음({{url}}) novogent onboard 명령어를 다시 실행하세요.",
    stopped_app:
      "중지했어요. Hermes를 설치한 다음({{url}}) 이 컴퓨터에 Novogent를 다시 설치하세요.",
    updating: "Hermes 자체 업데이트 실행 중",
    updateFailed: "Hermes 업데이트가 끝나지 못했어요 (종료 코드 {{code}}).",
    installing: "Hermes 설치 프로그램 실행 중 ({{url}})",
    installFailed: "Hermes 설치 프로그램이 끝나지 못했어요 (종료 코드 {{code}}).",
    installed: "Hermes 설치 완료",
    notSettled:
      "설치하고 업데이트했지만 여전히 Novogent가 쓸 수 있는 Hermes가 없어요. novogent doctor 명령어로 확인하세요.",
    notSettled_app:
      "설치하고 업데이트했지만 여전히 Novogent가 쓸 수 있는 Hermes가 없어요. 메뉴에서 이 컴퓨터의 Novogent > 이 컴퓨터 점검을 실행해 확인하세요.",
    preparing: "워크스페이스용 Hermes 준비 중",
    prepared: "Hermes 준비 완료",
  },
  home: {
    title: "Hermes 데이터 폴더",
    question: "워크스페이스의 봇을 어디에 둘까요?",
    separate: "봇 전용 Hermes 데이터 폴더 (추천)",
    separateHint: "{{path}}, 내 Hermes는 그대로 유지돼요",
    existing: "내 Hermes",
    existingHint_other: "{{path}}, 에이전트 {{count}}개가 봇이 돼요",
    existingNew: "{{path}}, 지금 만들어요",
    sharedGateway: "내 Hermes의 게이트웨이가 실행 중이에요. Novogent도 함께 써요.",
  },
  workspace: {
    question: "봇의 파일과 프로젝트를 둘 폴더",
    absolute: "전체 경로를 입력하세요. / 문자로 시작하고, Windows에서는 드라이브 문자로 시작해요.",
    inRepository:
      "{{repository}} 폴더는 git 저장소예요. 이 안에서 일하는 봇은 저장소를 자기 프로젝트로 여길 수 있어요.",
  },
  port: {
    invalid: "{{port}}: 올바른 포트 번호가 아니에요 (1~65535).",
    moved: "{{from}}번 포트를 이미 쓰고 있어서 Novogent는 {{to}}번을 써요.",
    busy: "다른 프로그램이 {{port}}번 포트를 쓰고 있어요.",
  },
  access: {
    question: "Novogent에 어떻게 접속할까요?",
    addressUsed: "다른 워크스페이스에서 쓰는 주소예요. 다른 호스트 이름을 고르세요.",
    invalidHostname: "https:// 없이 novogent.example.com 같은 호스트 이름을 입력하세요.",
    local: {
      label: "이 컴퓨터에서만",
      hint: "http://localhost. 다른 곳에서 접속하는 방법은 설정 > 원격 접속이나 novogent connect 명령어로 언제든 추가할 수 있어요",
      hint_app:
        "http://localhost. 다른 곳에서 접속하는 방법은 메뉴에 있는 “이 컴퓨터의 Novogent”에서 언제든 추가할 수 있어요",
    },
    lan: {
      label: "로컬 네트워크",
      hint: "같은 네트워크의 휴대폰에서 {{address}} 주소로 열어요",
      none: "이 컴퓨터에 로컬 네트워크 주소가 없어요.",
      passkeys:
        "브라우저는 HTTPS나 localhost에서만 패스키와 알림을 허용해요. 로컬 네트워크 주소에서는 비밀번호로 로그인하세요.",
    },
    cloudflare: {
      label: "Cloudflare Tunnel (외부 접속에 추천)",
      hint: "포트를 열지 않고 내 도메인에 고정 https 주소를 만들어요. 도메인이 등록된 Cloudflare 계정이 필요해요",
      hostname: "내 도메인에서 쓸 주소",
      downloading: "cloudflared 다운로드 중",
      downloaded: "cloudflared 다운로드 완료",
      needsLogin:
        "Cloudflare에 로그인하려면 브라우저가 필요해요. 터미널에서 novogent connect 명령어를 실행하거나 토큰 방식(cloudflare-token)을 고르세요.",
      loginNote:
        "브라우저에 Cloudflare 페이지가 열리면 로그인하고 도메인을 골라 승인하세요. 브라우저가 열리지 않으면 cloudflared가 표시하는 링크를 여세요.",
      loginFailed: "Cloudflare 로그인을 마치지 못했어요.",
      downloadFailed: "cloudflared를 다운로드하지 못했어요.",
      creating: "터널 설정 중",
      tunnelFailed: "터널을 설정하지 못했어요.",
      routing: "주소를 터널에 연결 중",
      recordExists: "{{host}} 주소는 이미 다른 곳에 연결되어 있어요. 이 터널로 바꿀까요?",
      routeFailed: "DNS 레코드를 만들지 못했어요.",
    },
    cloudflareToken: {
      label: "토큰으로 Cloudflare Tunnel 연결",
      hint: "Cloudflare 대시보드에서 터널을 만들고 토큰을 붙여넣으세요. 여기에는 브라우저가 없어도 돼요",
      steps:
        "1. Cloudflare 대시보드에서 Zero Trust > Networks > Tunnels > Create a tunnel (Cloudflared)로 이동하세요.\n2. Public hostname을 추가하고 서비스를 다음으로 설정하세요: {{service}}\n3. 화면에 나온 설치 명령어에서 토큰을 복사하세요 (--token 뒤의 긴 문자열).",
      token: "터널 토큰",
      invalid: "터널 토큰이 아닌 것 같아요.",
    },
    tailscale: {
      label: "Tailscale (사설 네트워크)",
      ready: "tailnet에 있는 내 기기에서 https://{{name}} 주소로 열어요",
      stopped:
        "Tailscale이 설치되어 있지만 연결되지 않았어요. 먼저 tailscale up 명령어를 실행하세요.",
      missing: "Tailscale이 설치되어 있지 않아요 (tailscale.com/download).",
      serving: "tailnet 주소 켜는 중",
      serveFailed:
        "tailscale serve 명령어가 실패했어요. Tailscale 관리 콘솔에서 tailnet의 HTTPS를 켜야 할 수 있어요. sudo 없이 쓰려면 한 번만 실행하세요: sudo tailscale set --operator=$USER",
    },
    proxy: {
      address: "프록시 컴퓨터의 IP 주소 (Novogent는 이 주소가 알려 주는 방문자 정보만 믿어요)",
      invalidAddress: "192.168.1.10 같은 IP 주소를 입력하세요.",
      label: "내 도메인과 리버스 프록시",
      hint: "이 컴퓨터 앞에 둔 Caddy, nginx, Traefik 같은 프록시",
      url: "접속할 때 여는 주소",
      invalid: "https://novogent.example.com 같은 전체 주소를 입력하세요.",
      remote:
        "프록시가 다른 컴퓨터에서 실행되나요? 그렇다면 Novogent가 이 컴퓨터뿐 아니라 네트워크에서 오는 연결도 받아요.",
      snippet: "프록시 설정 ({{folder}} 폴더에도 저장됨)",
    },
  },
  app: {
    installing: "Novogent 설치 중",
    installed: "Novogent {{folder}} 설치 완료",
  },
  plugin: {
    enabling: "Novogent의 Hermes 플러그인 켜는 중",
    enabled: "플러그인 켜짐",
    keptFolder: "플러그인 폴더를 그대로 두었어요",
    keptFolderNote:
      "Hermes에 이미 별도의 plugins/novogent 폴더가 있어서 그대로 두었어요. 이 버전의 플러그인을 쓰려면 그 폴더를 제거하고 다시 실행하세요.",
    reloading: "Hermes에 새 플러그인 불러오는 중",
    reloaded_other: "봇 {{count}}개에 새 플러그인이 적용됐어요",
    noGateway: "Hermes 게이트웨이가 실행 중이 아니에요. 시작할 때 새 플러그인을 불러와요",
    notReloaded: "Hermes가 이전 플러그인을 계속 쓰고 있어요",
    reloadFailed:
      "Hermes 게이트웨이를 다시 시작할 때까지(hermes gateway restart) 다음 봇은 이전 플러그인을 써요: {{bots}}.",
    reloadFailed_app:
      "Hermes 게이트웨이가 다시 시작될 때까지(예: 컴퓨터를 다시 시작할 때) 다음 봇은 이전 플러그인을 써요: {{bots}}.",
  },
  gateway: {
    installing: "Hermes 게이트웨이를 서비스로 설정 중",
    installed: "Hermes 게이트웨이 서비스 준비 완료",
    failed:
      "Hermes 게이트웨이 서비스를 설정하지 못했어요. 필요할 때 Novogent 서버가 게이트웨이를 시작해요",
    stopping: "Novogent 봇의 Hermes 게이트웨이 중지 중",
    stopped: "Hermes 게이트웨이 중지됨",
    notStopped:
      "Hermes 게이트웨이가 중지되지 않았어요. 게이트웨이가 종료될 때까지 봇이 계속 일해요",
    checking: "Novogent와 Hermes의 연결 확인 중",
    reachable: "Novogent가 Hermes에 연결됐어요",
    unreachable: "Novogent가 Hermes에 연결할 수 없어요",
    reasonTitle: "Hermes 메시지",
    repairLater:
      "Novogent가 Hermes에 연결될 때까지 봇이 답할 수 없어요. 위의 원인을 해결한 다음 novogent repair 명령어로 연결을 확인하고 복구하세요.",
    repairLater_app:
      "Novogent가 Hermes에 연결될 때까지 봇이 답할 수 없어요. 위의 원인을 해결한 다음 메뉴에서 이 컴퓨터의 Novogent > Hermes 연결 복구를 실행하세요.",
  },
  service: {
    installing: "백그라운드 서비스 설정 중",
    installed: "서비스 준비 완료 ({{manager}})",
    starting: "Novogent 시작 중",
    started: "Novogent 시작됨",
    unavailable: "이 컴퓨터에는 백그라운드 서비스 관리자가 없어요. Novogent를 직접 시작하세요.",
    linger:
      "{{user}} 계정의 서비스는 로그아웃하면 중지돼요. Novogent를 계속 실행하려면 한 번만 실행하세요: sudo loginctl enable-linger {{user}}",
    lingerOn: "로그아웃해도 Novogent가 계속 실행돼요",
    runYourself: "Novogent를 시작하는 명령어",
  },
  health: {
    waiting: "서버 응답 기다리는 중",
    up: "서버가 응답해요 (v{{version}})",
    timeout: "서버가 90초 안에 응답하지 않았어요",
    failed: "Novogent가 시작되지 않았어요.",
    logsTitle: "원인을 확인하는 명령어",
  },
  done: {
    title: "Novogent를 쓸 준비가 됐어요",
    open: "{{url}} 주소를 여세요",
    addresses: "이 주소로도 열 수 있어요:",
    ownerLink: "이 링크에서 워크스페이스 소유자 계정을 만드세요. 설정 코드가 들어 있어요:",
    ownerCode: "주소를 직접 입력할 때 쓰는 설정 코드: {{code}}",
    model: "그다음 앱에서 모델 계정을 연결하면 첫 번째 봇이 채팅에서 기다리고 있어요.",
    connectLater: "휴대폰이나 다른 곳에서 접속하려면: novogent connect",
    outro: "완료했어요.",
  },
  onboard: {
    title: "Novogent {{version}}",
    again:
      "Novogent {{version}} 버전이 이미 {{home}} 폴더에 설치되어 있어요. 이번 실행은 워크스페이스 데이터를 그대로 두고 고른 것만 변경해요.",
    applying: "설치 중",
    stopped: "설치를 중지했어요.",
  },
  doctor: {
    title: "Novogent 점검",
    noInstall: "아직 {{home}} 폴더에 Novogent가 설치되어 있지 않아요 (novogent onboard).",
    noInstall_app: "아직 {{home}} 폴더에 Novogent가 설치되어 있지 않아요.",
    done: "점검을 마쳤어요. 변경한 것은 없어요.",
  },
  status: {
    title: "설치 정보",
    version: "버전 {{version}} ({{root}})",
    address: "주소: {{url}}",
    access: "접속 방법: {{kind}}",
    workspace: "작업 폴더: {{path}}",
    hermes: "Hermes: {{bin}}, 데이터 폴더 {{home}}",
    server: "서버 서비스: {{state}}",
    tunnel: "터널 서비스: {{state}}",
    noService: "백그라운드 서비스 없음, 직접 시작",
    up: "응답함 (v{{version}})",
    down: "응답 없음",
    ownerLink: "소유자 가입 (첫 계정을 만들 때까지): {{link}}",
    memory: "메모리 (Honcho): {{url}}, {{state}}",
    memoryUp: "실행 중",
    memoryDown: "중지됨",
    memoryUnknown: "Docker 응답 없음",
    kinds: {
      local: "이 컴퓨터에서만",
      lan: "로컬 네트워크",
      cloudflare: "Cloudflare Tunnel",
      "cloudflare-token": "토큰으로 연결한 Cloudflare Tunnel",
      tailscale: "Tailscale",
      proxy: "내 도메인과 리버스 프록시",
    },
  },
  manage: {
    notInstalled: "{{home}} 폴더에 Novogent가 설치되어 있지 않아요 (novogent onboard).",
    notInstalled_app: "{{home}} 폴더에 Novogent가 설치되어 있지 않아요.",
    noService: "이 설치에는 백그라운드 서비스가 없어요. novogent serve 명령어로 실행하세요.",
    noService_app: "이 설치는 백그라운드 서비스 없이 실행돼서 앱에서 시작하거나 중지할 수 없어요.",
    started: "시작됨",
    stopped: "중지됨",
    restarted: "다시 시작됨",
    restartYourself: "새 버전을 쓰려면 실행 중인 novogent serve를 다시 시작하세요.",
    restartYourself_app: "새 버전을 쓰려면 Novogent를 실행한 곳에서 다시 시작하세요.",
  },
  memory: {
    ask: "이 컴퓨터에 메모리를 설정할까요? 메모리 서비스인 Honcho를 지금 Docker로 다운로드하고, 앱에서 메모리용 모델을 고르면 시작해요.",
    preparing: "메모리용 Honcho 다운로드 중 (처음에는 몇 분 걸려요)",
    prepared: "메모리용 Honcho 다운로드 완료",
    turnOn:
      "메모리를 켜려면 앱의 설정 > 메모리에서 메모리용 모델을 고르고 “메모리 설정”을 누르세요.",
    elsewhere:
      "메모리는 Honcho에서 실행돼요. Linux와 macOS에서는 Novogent가 Honcho를 직접 설정해요. 여기에서는 운영 중인 Honcho를 앱의 설정 > 메모리에서 연결하세요.",
    docker: {
      missing:
        "메모리는 Docker의 Honcho에서 실행되는데 이 컴퓨터에는 Docker가 없어요. Compose가 포함된 Docker를 설치한 다음 앱의 설정 > 메모리에서 메모리를 설정하세요.",
      stopped:
        "메모리는 Docker의 Honcho에서 실행되는데 Docker가 꺼져 있어요. Docker를 시작한 다음 앱의 설정 > 메모리에서 메모리를 설정하세요.",
      denied:
        "메모리는 Docker의 Honcho에서 실행되는데 이 계정에는 Docker를 쓸 권한이 없어요. 계정을 docker 그룹에 추가한 다음 앱의 설정 > 메모리에서 메모리를 설정하세요.",
    },
    problems: {
      unsupported: "Novogent가 메모리용 Honcho를 직접 설정하는 것은 Linux와 macOS에서만 가능해요.",
      noDocker: "Compose가 포함된 Docker가 없어요.",
      dockerStopped: "Docker가 실행 중이 아니에요.",
      dockerDenied: "이 계정에는 Docker를 쓸 권한이 없어요.",
      portsBusy: "메모리용 Honcho에 필요한 포트를 다른 프로그램이 쓰고 있어요.",
      download:
        "메모리용 Honcho를 다운로드하지 못했어요. 앱의 설정 > 메모리에서 다시 시도해 주세요.",
      start: "메모리용 Honcho가 시작되지 않았어요.",
      timeout: "메모리용 Honcho가 제때 응답하지 않았어요.",
      database: "메모리 데이터베이스를 읽거나 쓰지 못했어요.",
    },
    failed: "메모리용 Honcho를 준비하지 못했어요. 앱의 설정 > 메모리에서 다시 시도해 주세요.",
    updating: "메모리용 Honcho 업데이트 중",
    updated: "메모리용 Honcho가 최신 버전이에요",
    updateFailed: "메모리용 Honcho를 업데이트하지 못했어요",
    updateFailedNote:
      "메모리용 Honcho는 이전 버전으로 계속 실행돼요. Docker가 실행 중인지 확인하고 다시 업데이트하세요.",
  },
  update: {
    title: "Novogent 업데이트",
    done: "업데이트했어요.",
    same: "Novogent {{version}} 버전이 이미 이 빌드로 실행되고 있어요.",
    older:
      "이 패키지의 {{version}} 버전은 설치된 {{installed}} 버전보다 오래됐어요. 이전 버전으로 되돌리려면 novogent rollback 명령어를 쓰세요.",
    older_app:
      "이 앱의 {{version}} 버전은 설치된 {{installed}} 버전보다 오래됐어요. 이전 버전으로 되돌리려면 메뉴에서 이 컴퓨터의 Novogent > 이전 버전으로 되돌리기를 고르세요.",
    busy: "백업이나 복원이 진행 중이에요. 끝나면 업데이트하세요.",
    checkTitle: "Novogent {{version}} 업데이트 시험 중",
    checkInstalled: "새 버전의 패키지를 설치할 수 있어요",
    checkBefore: "업데이트하기 전에",
    checkOneWay:
      "이번 업데이트에서는 봇의 ID가 새로 바뀌고, 업데이트가 끝나면 novogent rollback 명령어로도 되돌릴 수 없어요. 먼저 이 컴퓨터의 디스크를 복사해 두세요.",
    checkHermes: "Hermes도 최신 버전으로 함께 업데이트되고, 이전 버전으로 되돌릴 수 없어요.",
    checkUntried:
      "새 버전이 제대로 시작되는지는 미리 시험할 수 없어요. 시작되지 않으면 업데이트가 지금 버전으로 되돌려요.",
    checkDone:
      "데이터 사본에서 업데이트가 문제없이 끝났어요. 바뀐 것은 없고 Novogent {{version}} 버전이 계속 실행되고 있어요. 설치하려면 novogent update 명령어를 실행하세요.",
    checkFailed:
      "업데이트하면 여기에서 멈춰요. 바뀐 것은 없고 Novogent {{version}} 버전이 계속 실행되고 있어요.",
    diskFilled:
      "메모리 데이터베이스를 저장하는 동안 디스크가 가득 찼어요. 공간을 확보한 다음 다시 업데이트하세요.",
    noRoom:
      "업데이트하려면 이 디스크에 여유 공간 {{needed}} 이상이 필요해요. 지금은 {{free}} 남아 있어요.",
    hermesNeeded:
      "이 버전에는 Hermes {{min}} 이상이 필요한데 {{version}} 버전이 설치되어 있어요. 데이터 사본에서 새 버전을 시험한 다음 Hermes를 업데이트해요.",
    hermesOld:
      "Hermes가 아직 {{version}} 버전이에요. 이 버전의 Novogent에는 {{min}} 이상이 필요해요. Novogent는 변경하지 않았어요. Hermes를 업데이트한 다음 Novogent를 다시 업데이트하세요.",
    hermesUntested:
      "이 버전의 Novogent는 아직 Hermes {{version}} 버전으로 테스트하지 않았어요. 테스트한 최신 버전: {{tested}}. 영향을 받는 기능이 있으면 설정 > 서버에 표시돼요.",
    stopping: "서버 중지 중",
    stopped: "서버 중지됨",
    saving: "현재 데이터베이스 저장 중",
    saved: "데이터베이스를 {{file}} 파일에 저장했어요",
    savingMemory: "메모리 데이터베이스 저장 중",
    memorySaved: "메모리 데이터베이스를 {{file}} 파일에 저장했어요",
    memoryNotSaved:
      "메모리 데이터베이스를 저장하지 못해서 이번에는 메모리를 지금 버전으로 유지해요.",
    memoryKept: "데이터베이스를 먼저 저장하지 못해서 메모리를 지금 버전으로 유지해요.",
    trying: "사본에서 새 버전의 데이터베이스 변경 사항 시험 중",
    tried_other: "데이터베이스 변경 사항 {{count}}개를 문제없이 적용할 수 있어요",
    noChanges: "이 버전에서는 데이터베이스가 바뀌지 않아요",
    transferring: "봇 ID와 워크스페이스 기록 확인 중",
    transferred: "워크스페이스 기록과 봇 연결 확인 완료",
    incompatible: "이 빌드로는 일부 워크스페이스를 열 수 없어요. 모두 지원하는 빌드를 고르세요.",
    protected: "이 설치에는 다른 워크스페이스도 있어요. 데이터를 삭제하지 말고 제거하세요.",
    savedTransfer: "이 빌드의 이전 데이터베이스가 이미 있어요. 복구 파일은 그대로 두었어요.",
    uncertain: "일부 기록을 확인하지 못했어요. 원래의 Hermes, 봇 기록과 워크스페이스를 쓰세요.",
    unverified: {
      home: "{{subject}}: 이 설치를 처음 설정할 때와 달라요. 원래의 Hermes 데이터 폴더, 플러그인 링크, 작업 폴더를 되돌려 놓은 다음 다시 업데이트하세요.",
      renamed:
        "{{subject}} 봇은 전에 다른 이름을 썼기 때문에 이전 기록을 다른 봇의 기록과 구별할 수 없어요.",
      older:
        "{{subject}}: 이 이름의 봇보다 오래돼서, 이름이 같았던 이전 봇의 것일 수 있어요. 복사하거나 복원한 Hermes 데이터 폴더도 기록보다 나중에 만든 것처럼 보여요.",
      history:
        "{{subject}} 봇이 한 것으로 기록된 일이 다른 봇의 기록에 있어서, 그 봇이 한 일일 수 있어요.",
      folder:
        "{{subject}}: 폴더가 아니라 링크예요. 그 자리에 실제 폴더를 두고 다시 업데이트하세요.",
      database: "정식 버전에서 만든 데이터베이스가 아니에요({{subject}}).",
      record: "이 기록을 읽지 못했어요: {{subject}}.",
      changed: "{{subject}}: 업데이트하는 동안 바뀌었어요. 다시 업데이트하세요.",
    },
    deletedBots: "삭제된 봇의 기록과 파일은 각 봇의 ID로 따로 보관했어요: {{names}}.",
    severalPeople:
      "이제 사람마다 채팅이 따로 있어요. 지금까지의 채팅은 첫 번째 소유자에게 남고, 다른 계정도 모두 모든 봇과 대화하고 일을 맡길 수 있어요. 설정 > 사람에서 변경하세요.",
    unclaimed_other:
      "루틴과 카드 {{count}}개는 누가 만들었는지 알 수 없어서 지금은 읽기만 해요. 나를 대신해 일하게 하려면 하나씩 열어서 저장하세요.",
    trialFailed: "사본에서 새 버전의 데이터베이스 변경 사항을 적용하지 못했어요",
    stoppedBy: "업데이트가 중지된 이유",
    unchanged: "변경된 것은 없어요. Novogent {{version}} 버전이 원래 데이터 그대로 다시 실행돼요.",
    stillDown:
      "변경된 것은 없지만 Novogent {{version}} 버전이 다시 시작한 뒤 응답하지 않았어요. novogent logs 명령어로 원인을 확인하세요.",
    stillDown_app:
      "변경된 것은 없지만 Novogent {{version}} 버전이 다시 시작한 뒤 응답하지 않았어요. 메뉴에서 이 컴퓨터의 Novogent > 서버 로그를 열어 원인을 확인하세요.",
    waiting: "Novogent {{version}} 응답 기다리는 중",
    noAnswer: "Novogent {{version}} 응답 없음",
    didNotStart: "Novogent {{version}} 버전이 시작되지 않았어요.",
    serverOutput: "서버의 마지막 로그:",
    reverting: "업데이트 전 데이터베이스와 함께 {{version}} 버전으로 되돌리는 중",
    reverted:
      "Novogent {{version}} 버전이 업데이트 전 데이터 그대로 다시 실행돼요. 업데이트는 적용되지 않았어요.",
    revertFailed:
      "Novogent {{version}} 버전도 시작되지 않았어요. 업데이트 전 데이터베이스는 {{file}} 파일에 있어요. novogent logs 명령어로 원인을 확인하세요.",
    revertFailed_app:
      "Novogent {{version}} 버전도 시작되지 않았어요. 업데이트 전 데이터베이스는 {{file}} 파일에 있어요. 메뉴에서 이 컴퓨터의 Novogent > 서버 로그를 열어 원인을 확인하세요.",
    cannotRevert: "되돌릴 이전 버전이 없어요. novogent logs 명령어로 원인을 확인하세요.",
    cannotRevert_app:
      "되돌릴 이전 버전이 없어요. 메뉴에서 이 컴퓨터의 Novogent > 서버 로그를 열어 원인을 확인하세요.",
  },
  connect: {
    title: "Novogent 접속 방법",
    address: "새 주소",
    done: "이제 {{url}} 주소로 Novogent에 접속할 수 있어요.",
  },
  quick: {
    starting: "임시 주소 여는 중",
    ready: "임시 주소 (Ctrl+C를 누를 때까지)",
    temporary:
      "이 주소를 아는 사람은 누구나 로그인 페이지를 열 수 있어요. 주소는 실행할 때마다 바뀌어요. 고정 주소가 필요하면 novogent connect 명령어를 쓰세요.",
    closed: "임시 주소를 닫았어요.",
  },
  backup: {
    title: "Novogent 백업",
    off: "아직 백업용 복구 키가 없어요. 앱의 설정 > 백업에서 켜세요. 키는 한 번만 표시돼요.",
    steps: {
      hermes: "Hermes 백업 중: 모든 봇의 대화, 메모리, 스킬, 루틴과 로그인 정보",
      database: "Novogent의 데이터베이스와 비밀 정보 백업 중",
      memory: "메모리 데이터베이스 백업 중",
      archive: "작업 폴더까지 포함해 복구 키로 백업 암호화 중",
      folder: "백업 폴더로 복사 중",
      s3: "저장소에 업로드 중",
    },
    problems: {
      off: "아직 백업용 복구 키가 없어요.",
      notInstalled: "여기에는 Novogent가 설치되어 있지 않아요.",
      busy: "다른 백업이나 복원이 진행 중이에요.",
      hermes: "Hermes를 백업하지 못했어요.",
      database: "Novogent의 데이터베이스를 읽지 못했어요.",
      archive: "백업 파일을 저장하지 못했어요. 디스크 여유 공간을 확인하세요.",
    },
    done: "백업 완료: {{file}} ({{size}})",
    missingMachines:
      "이 백업에는 일부 Hermes의 데이터가 빠져 있어요. 설정 > 서버에서 연결을 확인하고 다시 백업하세요.",
    missingMemory: "Honcho가 실행 중이 아니어서 이 백업에는 메모리 데이터베이스가 없어요.",
    missingHermesFiles: "Hermes가 일부 파일을 백업에서 뺐어요. 나머지는 모두 들어 있어요.",
    folderFailed: "백업 폴더로 복사하지 못했어요.",
    s3Failed: "저장소에 업로드하지 못했어요.",
  },
  restore: {
    title: "백업 복원",
    noFile: "{{file}} 경로에 파일이 없어요.",
    askKey: "백업의 복구 키",
    notAKey: "복구 키는 AGE-SECRET-KEY-PQ-1로 시작해요.",
    fetching: "저장소에서 백업 다운로드 중",
    opening: "백업 여는 중",
    opened: "{{date}} 백업을 열었어요",
    wrongKey: "이 복구 키로는 백업을 열 수 없어요.",
    notABackup: "Novogent 백업이 아니거나 손상된 파일이에요.",
    summaryTitle: "백업에 들어 있는 내용",
    summary: "만든 날짜: {{date}}, Novogent {{novogent}}, Hermes {{hermes}}.",
    summaryMemory: "메모리 데이터베이스가 들어 있어요.",
    summaryNoMemory: "메모리 데이터베이스는 들어 있지 않아요.",
    undoPoint: "복원을 되돌릴 수 있도록 현재 상태를 먼저 백업 중",
    undoPointMade: "현재 상태를 {{file}} 파일에 백업했어요",
    stopping: "Novogent와 봇 중지 중",
    steps: {
      hermes: "Hermes 복원 중: 모든 봇의 대화, 메모리와 로그인 정보",
      database: "Novogent의 데이터베이스와 비밀 정보 복원 중",
      workspace: "작업 폴더 복원 중",
      memory: "메모리 데이터베이스를 복원하고 Honcho 시작 중",
    },
    hermesNote: "Hermes가 제외한 파일:",
    hermesRefused: "Hermes가 백업을 거부해서 아무것도 복원하지 않았어요. 이 설치는 그대로예요.",
    unchanged: "Novogent가 원래대로 다시 실행돼요.",
    startYourself: "Novogent를 다시 시작하세요. 이 설치에는 자동으로 시작하는 서비스가 없어요.",
    workspaceAside: "원래 있던 작업 폴더는 이제 {{folder}} 폴더에 있어요.",
    memoryFailed:
      "메모리용 Honcho를 복원하지 못했어요. {{problem}} 다시 실행될 때까지 봇이 메모리를 쓸 수 없어요.",
    done: "복원했어요. 복원하기 전으로 되돌리려면 같은 복구 키로 {{file}} 파일을 복원하세요.",
    failed: "복원이 끝나기 전에 중지됐어요.",
    undo: "백업의 일부만 복원됐어요. 복원하기 전으로 되돌리려면 같은 복구 키로 {{file}} 파일을 복원하세요.",
  },
  rollback: {
    incompatible:
      "이 버전은 워크스페이스의 봇 ID를 읽을 수 없어요. 이전 버전을 그때의 데이터베이스와 워크스페이스 폴더로 함께 복원하세요.",
    none: "되돌릴 이전 버전이 없어요.",
    done: "{{folder}} 버전으로 되돌렸어요.",
  },
  repair: {
    title: "Novogent와 Hermes의 연결 복구",
    noVersion: "이 설치에는 복구할 버전이 없어요. novogent onboard 명령어로 다시 설치하세요.",
    noVersion_app:
      "이 설치에는 복구할 버전이 없어요. 메뉴에서 이 컴퓨터의 Novogent > 설치 다시 실행을 골라 다시 설치하세요.",
    moved: "이제 Novogent가 {{to}} 위치의 Hermes를 실행해요 (이전: {{from}})",
    gateway: "Hermes 게이트웨이 서비스 업데이트 중",
    gatewayStarted: "Hermes 게이트웨이 서비스가 최신 상태로 실행 중이에요",
    gatewayFailed: "Hermes 게이트웨이 서비스가 시작되지 않았어요",
    noGatewayService:
      "이 Hermes 데이터 폴더에는 게이트웨이 서비스가 없어요. Novogent 서버가 게이트웨이를 시작해요",
    done: "복구했어요. Novogent가 Hermes에 연결됐어요.",
    notDone: "아직 Novogent가 Hermes에 연결할 수 없어요. 원인은 위의 Hermes 메시지에 있어요.",
    stopped: "복구를 중지했어요.",
  },
  uninstall: {
    purgeQuestion:
      "{{home}} 폴더를 워크스페이스 데이터베이스, 비밀 정보, Novogent의 Hermes 데이터 폴더와 함께 삭제할까요? 삭제하면 되돌릴 수 없어요.",
    keptData:
      "제거했어요. 워크스페이스 데이터는 {{home}} 폴더에 남아 있어요. novogent onboard 명령어를 실행하면 다시 쓸 수 있어요.",
    keptData_app:
      "제거했어요. 워크스페이스 데이터는 {{home}} 폴더에 남아 있어요. 이 컴퓨터에 Novogent를 다시 설치하면 다시 쓸 수 있어요.",
    purged: "모든 데이터와 함께 제거했어요.",
  },
};
