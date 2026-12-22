import type { Translated } from "../../translation";

export const errors: Translated = {
  signUpClosed:
    "Cần có lời mời để tạo tài khoản mới. Hãy hỏi người thiết lập Novogent để lấy liên kết.",
  invitationInvalid:
    "Liên kết mời này không dùng được. Kiểm tra xem bạn đã sao chép đủ chưa, hoặc xin liên kết mới.",
  invitationExpired: "Lời mời này đã hết hạn. Hãy xin liên kết mới.",
  invitationUsed: "Lời mời này đã được dùng. Hãy xin liên kết mới.",
  invitationRevoked: "Lời mời này đã bị hủy. Hãy xin liên kết mới.",
  ownerCodeInvalid: "Mã thiết lập không khớp. Hãy dùng mã hiện ra khi cài đặt xong Novogent.",
  invitationNotPending: "Không hủy được lời mời này nữa.",
  wrongCredentials: "Email và mật khẩu không khớp.",
  emailTaken: "Email này đã có tài khoản. Hãy đăng nhập.",
  passwordTooShort: "Mật khẩu này quá ngắn.",
  passwordTooLong: "Mật khẩu này quá dài.",
  wrongPassword: "Mật khẩu không đúng.",
  passwordAlreadySet: "Tài khoản này đã có mật khẩu. Tải lại trang để đổi.",
  passkeyCancelled: "Hộp thoại khóa truy cập đã đóng. Hãy thử lại khi bạn sẵn sàng.",
  passkeyWrongAddress:
    "Khóa truy cập chỉ dùng được ở địa chỉ chính của không gian làm việc này. Hãy mở Novogent ở đó hoặc dùng mật khẩu.",
  passkeyExists: "Thiết bị này đã có khóa truy cập cho tài khoản này.",
  passkeyNotRecognized:
    "Khóa truy cập này không còn dùng được ở đây. Hãy đăng nhập bằng mật khẩu rồi thêm khóa mới.",
  passkeyUnsupported: "Thiết bị này không lưu được khóa truy cập. Hãy dùng mật khẩu.",
  signUpExpired: "Phiên tạo tài khoản đã hết hạn vì để quá lâu. Hãy bắt đầu lại.",
  sessionNotFresh: "Để bảo mật, hãy đăng nhập lại trước khi thêm khóa truy cập.",
  forbidden: "Chỉ người thiết lập Novogent mới làm được việc này.",
  unknown: "Đã xảy ra lỗi. Hãy thử lại.",
  page: "Không mở được trang này.",
  pageUpdated: "Novogent vừa được cập nhật. Đang tải phiên bản mới…",
  pageRetry: "Tải lại",
};
