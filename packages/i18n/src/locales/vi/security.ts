import type { Translated } from "../../translation";

export const security: Translated = {
  title: "Đăng nhập và bảo mật",
  loadFailed: "Không tải được phần này. Hãy thử lại.",
  confirm: {
    title: "Xác minh đó là bạn",
    body: "Để bảo mật, hãy đăng nhập lại trước khi tiếp tục.",
    passkey: "Xác minh bằng khóa truy cập",
    password: "Mật khẩu",
    submit: "Xác minh bằng mật khẩu",
    working: "Đang kiểm tra…",
  },
  passkeys: {
    title: "Khóa truy cập",
    footer:
      "Khóa truy cập cho bạn đăng nhập bằng vân tay, khuôn mặt hoặc mã PIN của thiết bị. Khóa dùng được ở địa chỉ chính của không gian làm việc này.",
    unnamed: "Khóa truy cập",
    added: "Đã thêm {{date}}",
    empty: "Chưa có khóa truy cập nào",
    add: "Thêm khóa truy cập",
    adding: "Đang chờ khóa truy cập…",
    remove: "Xóa",
    lastWayIn: "Thêm mật khẩu hoặc một khóa truy cập khác trước khi xóa khóa duy nhất này.",
    notHere: "Khóa truy cập không dùng được trong cửa sổ này hoặc ở địa chỉ này.",
  },
  password: {
    title: "Mật khẩu",
    footer: "Dùng mật khẩu ở những nơi không dùng được khóa truy cập, như ứng dụng máy tính.",
    isSet: "Đã đặt",
    none: "Chưa có",
    setUp: "Đặt mật khẩu dự phòng",
    change: "Đổi mật khẩu",
    current: "Mật khẩu hiện tại",
    new: "Mật khẩu mới",
    save: "Lưu mật khẩu",
    saving: "Đang lưu…",
    saved: "Đã lưu mật khẩu.",
    changed: "Đã đổi mật khẩu. Các thiết bị khác của bạn đã bị đăng xuất.",
    cancel: "Hủy",
  },
  devices: {
    title: "Thiết bị",
    footer:
      "Đăng xuất một thiết bị sẽ kết thúc phiên đăng nhập ở đó. Thiết bị ấy vẫn đăng nhập lại được.",
    thisDevice: "Thiết bị này",
    lastActive: "Dùng lần cuối: {{time}}",
    desktop: "Ứng dụng Novogent trên máy tính",
    unknown: "Thiết bị không xác định",
    signOut: "Đăng xuất",
    signOutOthers: "Đăng xuất khỏi mọi thiết bị khác",
  },
};
