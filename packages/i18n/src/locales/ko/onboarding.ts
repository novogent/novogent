import type { Translated } from "../../translation";

export const onboarding: Translated = {
  skip: "건너뛰기",
  welcome: {
    title: "Novogent를 만나 보세요",
    body: "내 컴퓨터에서 나 대신 일하는 봇이에요.",
    start: "시작하기",
  },
  look: {
    title: "나에게 맞게 설정하기",
    body: "언어와 테마를 고르세요. 설정에서 언제든지 바꿀 수 있어요.",
    detected: "이 기기의 언어로 맞췄어요.",
    fallback: "이 기기의 언어는 아직 지원하지 않아서 영어로 시작해요.",
    continue: "계속",
  },
  ready: {
    title: "준비 중",
    body: "Novogent를 Hermes에 연결하고 있어요.",
    slow: "아직 진행 중이에요. 처음 시작할 때는 1~2분 정도 걸릴 수 있어요.",
    failedTitle: "Hermes에 연결하지 못했어요",
    failedBody:
      "Novogent 서버가 Hermes에 연결할 수 없어요. Hermes가 실행 중인지 확인하고 다시 시도해 주세요.",
    retry: "다시 시도",
    later: "나중에 하기",
  },
  connect: {
    title: "모델 연결",
    body: "봇이 생각하려면 모델이 필요해요. 설정에서 언제든지 바꿀 수 있어요.",
    checking: "Hermes에서 쓸 수 있는지 확인 중…",
    unusable:
      "{{name}} 서비스를 연결했지만 아직 Hermes에서 쓸 수 없어요. 다른 방법을 써 보거나, 건너뛰고 나중에 설정에서 해결하세요.",
    unusableUnnamed:
      "서비스를 연결했지만 아직 Hermes에서 쓸 수 없어요. 다른 방법을 써 보거나, 건너뛰고 나중에 설정에서 해결하세요.",
    unreachable:
      "모델을 확인하려는데 Hermes에 연결할 수 없어요. 실행 중인지 확인하고 다시 시도해 주세요.",
    localUnsupported: "이 서버에서는 Hermes가 모델을 실행할 수 없어요. 다른 방법을 고르세요.",
    localEmpty: "이 서버에서 실행할 수 있는 모델이 없어요. 다른 방법을 고르세요.",
    localStarting: "다운로드 시작 중…",
  },
  name: {
    title: "봇 이름을 무엇으로 할까요?",
    body: "가장 먼저 대화하게 될 봇이에요. 이름은 언제든지 바꿀 수 있어요.",
  },
  purpose: {
    title: "Novogent를 어디에 쓰고 싶나요?",
    body: "선택에 따라 메뉴와 봇과의 첫 채팅이 달라져요. 무엇을 골라도 모든 기능을 쓸 수 있어요.",
    personal: {
      title: "개인 비서",
      body: "하루를 계획하고 할 일을 챙기고 싶어요.",
    },
    study: {
      title: "공부와 연구",
      body: "읽을거리를 정리하고 배운 내용을 기록하고 싶어요.",
    },
    freelance: {
      title: "프리랜서와 프로젝트",
      body: "클라이언트 일과 마감일을 관리하고 싶어요.",
    },
    company: {
      title: "회사와 팀",
      body: "팀원, 봇과 일을 나누고 싶어요.",
    },
    custom: {
      title: "그 밖의 용도",
      body: "봇에게 직접 설명할게요.",
    },
  },
  done: {
    title: "{{name}} 준비 완료",
    body: "먼저 어떤 일을 도와주면 좋을지 봇에게 알려 주세요.",
    meet: "{{name}} 만나기",
    needsModel: "봇이 답장할 수 있도록 설정에서 모델을 연결하세요.",
    start: "채팅 시작",
    lookFailed: "메인 봇의 이름과 모습을 적용하지 못했어요. 봇 페이지에서 바꿀 수 있어요.",
    setupFailed: "{{name}} 봇이 대화를 시작하지 못했어요. 다시 시도하거나, 건너뛰고 채팅을 여세요.",
  },
  arrived: {
    title_other: "봇이 도착했어요",
    withChats: "{{who}}의 채팅까지 모두 그대로 가져왔어요.",
    ready_other: "이제 {{who}}에게 말을 걸 수 있어요.",
    more_other: "다른 봇 {{count}}개",
    faces: "+{{count}}",
    counts: "{{bots}} · {{chats}}",
    bots_other: "봇 {{count}}개",
    chats_other: "채팅 {{count}}개",
    chatsCapped: "채팅 100개 이상",
    openChat: "채팅 시작",
    openRoster: "내 봇 보기",
  },
  waiting: {
    title: "아직 워크스페이스를 설정하고 있어요",
    body: "Novogent를 설치한 사람이 설정을 마치면 이 페이지가 자동으로 넘어가요.",
    model: "남은 단계: 봇이 생각할 때 쓸 모델 연결.",
    bot: "메인 봇이 아직 준비 중이에요.",
    lookAround: "먼저 둘러보기",
  },
};
