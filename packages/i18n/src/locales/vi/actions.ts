import type { Translated } from "../../translation";

export const actions: Translated = {
  open: "{{name}} đã làm gì",
  openNote_one: "{{count}} ngày qua",
  openNote_other: "{{count}} ngày qua",
  title: "{{name}} đã làm gì",
  intro:
    "Từng công cụ {{name}} đã dùng và thời điểm dùng, mới nhất ở trên cùng. Novogent chỉ giữ một bản tóm tắt ngắn trong {{count}} ngày.",
  empty_one: "{{name}} không dùng công cụ nào trong {{count}} ngày qua.",
  empty_other: "{{name}} không dùng công cụ nào trong {{count}} ngày qua.",
  loadFailed: "Hiện không tải được những gì {{name}} đã làm.",
  error: "Thất bại",
  blocked: "Bị dừng trước khi chạy",
  private: "Trong cuộc trò chuyện của người khác",
  earlier: "Xem các mục cũ hơn",
};
