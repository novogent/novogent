import type { Translated } from "../../translation";

export const views: Translated = {
  title: "Chế độ xem",
  intro:
    "Những trang do các Bot tạo để lần nào cũng trình bày một loại kết quả theo cùng một cách. Câu trả lời chỉ giữ số liệu của riêng mình nên vẫn y như lúc được viết, kể cả khi chế độ xem thay đổi về sau.",
  rowDetail: "Cách Bot trình bày những kết quả lặp lại",
  count_one: "{{count}} chế độ xem",
  count_other: "{{count}} chế độ xem",
  empty:
    "Chưa có chế độ xem nào. Hãy nhờ một Bot luôn trình bày một kết quả theo cách nhất định, ví dụ kết quả quảng cáo theo chiến dịch, và chế độ xem Bot tạo ra sẽ hiện ở đây.",
  loadError: "Không tải được các chế độ xem.",
  sample: "Với dữ liệu mẫu",
  name: "Tên trong câu trả lời",
  fields: "Dữ liệu được đọc",
  by: "Do {{name}} tạo",
  changed: "Thay đổi lần cuối {{when}}",
  someone: "ai đó",
  remove: "Xóa",
  removed: "Đã xóa {{view}}. Những câu trả lời đã dùng chế độ xem này vẫn giữ nguyên.",
  removeFailed: "Không xóa được chế độ xem.",
  recentChanges: "Thay đổi gần đây",
  ready: {
    title: "Chế độ xem có sẵn",
    note: "Thêm một chế độ xem để mọi Bot dùng khi trình bày kết quả.",
    add: "Thêm",
    added: "Đã thêm {{view}}. Giờ mọi Bot đều dùng được.",
    addFailed: "Không thêm được {{view}}. Hãy thử lại.",
  },
};
