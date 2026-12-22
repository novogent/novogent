import type { Translated } from "../../translation";

export const errors: Translated = {
  signUpClosed: "새 계정을 만들려면 초대가 필요해요. Novogent를 설치한 사람에게 링크를 요청하세요.",
  invitationInvalid:
    "쓸 수 없는 초대 링크예요. 링크를 끝까지 복사했는지 확인하거나 새 링크를 요청하세요.",
  invitationExpired: "만료된 초대예요. 새 링크를 요청하세요.",
  invitationUsed: "이미 사용한 초대예요. 새 링크를 요청하세요.",
  invitationRevoked: "취소된 초대예요. 새 링크를 요청하세요.",
  ownerCodeInvalid: "설정 코드가 맞지 않아요. 설치가 끝날 때 표시된 코드를 쓰세요.",
  invitationNotPending: "이 초대는 더 이상 취소할 수 없어요.",
  wrongCredentials: "이메일이나 비밀번호가 맞지 않아요.",
  emailTaken: "이 이메일로 만든 계정이 이미 있어요. 그 계정으로 로그인하세요.",
  passwordTooShort: "비밀번호가 너무 짧아요.",
  passwordTooLong: "비밀번호가 너무 길어요.",
  wrongPassword: "비밀번호가 맞지 않아요.",
  passwordAlreadySet: "이 계정에는 이미 비밀번호가 있어요. 변경하려면 페이지를 새로고침하세요.",
  passkeyCancelled: "패스키 창이 닫혔어요. 준비되면 다시 시도해 주세요.",
  passkeyWrongAddress:
    "패스키는 이 워크스페이스의 기본 주소에서만 쓸 수 있어요. 그 주소로 Novogent를 열거나 비밀번호를 쓰세요.",
  passkeyExists: "이 기기에는 이미 이 계정의 패스키가 있어요.",
  passkeyNotRecognized:
    "이 패스키는 더 이상 등록되어 있지 않아요. 비밀번호로 로그인한 다음 새 패스키를 추가하세요.",
  passkeyUnsupported: "이 기기에는 패스키를 저장할 수 없어요. 비밀번호를 쓰세요.",
  signUpExpired: "시간이 너무 오래 걸려 가입이 만료됐어요. 처음부터 다시 시작해 주세요.",
  sessionNotFresh: "패스키를 추가하려면 보안을 위해 다시 로그인하세요.",
  forbidden: "Novogent를 설치한 사람만 할 수 있어요.",
  unknown: "문제가 발생했어요. 다시 시도해 주세요.",
  page: "페이지를 열지 못했어요.",
  pageUpdated: "Novogent가 업데이트됐어요. 새 버전 불러오는 중…",
  pageRetry: "다시 불러오기",
};
