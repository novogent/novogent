import type { Translated } from "../../translation";

export const call: Translated = {
  start: "Gọi",
  startLabel: "Gọi {{name}}",
  heading: "Cuộc gọi với {{name}}",
  back: "Quay lại cuộc gọi",
  onCall: "Đang gọi",
  status: {
    connecting: "Đang kết nối…",
    listening: "Đang nghe",
    transcribing: "Đang suy nghĩ",
    thinking: "Đang suy nghĩ",
    speaking: "Đang nói",
    waiting: "{{name}} đang chờ bạn trên màn hình",
    ended: "Cuộc gọi đã kết thúc",
    muted: "Đã tắt mic",
  },
  you: "Bạn",
  spokenMark: "Nói trong cuộc gọi",
  doneTalking: "Tôi nói xong rồi",
  mute: "Tắt mic",
  typeInstead: "Chuyển sang nhập chữ",
  end: "Kết thúc cuộc gọi",
  openChat: "Mở đoạn chat",
  tryAgain: "Thử lại",
  chooseVoice: "Chọn giọng nói",
  turnByTurn: "Lần lượt từng người nói",
  problems: {
    notSetUp: "{{name}} chưa nghe và nói được. Chọn một giọng nói để trò chuyện.",
    notHeard: "Không nghe rõ. Hãy nói lại.",
    notSent: "{{name}} chưa nhận được câu vừa rồi. Hãy nói lại.",
    notSpoken: "Không đọc thành tiếng được. Nội dung có trong đoạn chat.",
    replyFailed: "{{name}} không trả lời được. Hãy nói lại hoặc kết thúc cuộc gọi.",
    liveFailed:
      "Giọng nói trực tiếp của {{name}} đã bị ngắt. Hãy thử lại hoặc nói lần lượt từng người.",
  },
};
