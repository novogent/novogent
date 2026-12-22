import type { Translated } from "../../translation";

export const common: Translated = {
  retry: "Thử lại",
  loadFailed: "Một phần của trang chưa tải được.",
  loading: "Đang tải…",
  refreshing: "Đang tải lại trang…",
  back: "Quay lại",
  close: "Đóng",
  fullScreen: "Toàn màn hình",
  search: "Tìm kiếm",
  noMatch: "Không có kết quả nào khớp với “{{query}}”",
  serverDays: "Các ngày ở đây tính theo giờ máy chủ ({{zone}}).",
  colour: {
    system: "Mở bộ chọn màu",
    label: "Màu tùy chỉnh, dạng hex hoặc rgb",
    placeholder: "Tùy chỉnh, ví dụ #0ea5e9",
    invalid: "Nhập màu theo dạng #0ea5e9 hoặc rgb(14, 165, 233).",
  },
  time: {
    hour: "Giờ",
    minute: "Phút",
    half: "SA hoặc CH",
  },
  date: {
    previousMonth: "Tháng trước",
    nextMonth: "Tháng sau",
  },
};
