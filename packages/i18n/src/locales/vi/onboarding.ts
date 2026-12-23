import type { Translated } from "../../translation";

export const onboarding: Translated = {
  skip: "Bỏ qua",
  welcome: {
    title: "Làm quen với Novogent",
    body: "Những Bot làm việc cho bạn, ngay trên máy tính của bạn.",
    start: "Bắt đầu",
  },
  look: {
    title: "Chỉnh theo ý bạn",
    body: "Chọn ngôn ngữ và giao diện. Bạn đổi lại được bất cứ lúc nào trong Cài đặt.",
    detected: "Lấy theo ngôn ngữ của thiết bị này.",
    fallback: "Novogent chưa có ngôn ngữ của thiết bị này nên bắt đầu bằng tiếng Anh.",
    continue: "Tiếp tục",
  },
  ready: {
    title: "Đang chuẩn bị",
    body: "Novogent đang kết nối với Hermes.",
    slow: "Vẫn đang chạy. Lần khởi động đầu tiên có thể mất một hai phút.",
    failedTitle: "Không kết nối được với Hermes",
    failedBody:
      "Máy chủ Novogent không kết nối được với Hermes. Kiểm tra xem Hermes có đang chạy không rồi thử lại.",
    retry: "Thử lại",
    later: "Tạm bỏ qua",
  },
  connect: {
    title: "Kết nối mô hình",
    body: "Bot cần một mô hình để suy nghĩ. Bạn đổi lại được bất cứ lúc nào trong Cài đặt.",
    checking: "Đang kiểm tra xem Hermes có dùng được mô hình này không…",
    unusable:
      "Đã kết nối {{name}} nhưng Hermes chưa dùng được. Hãy thử cách khác, hoặc bỏ qua rồi xử lý sau trong Cài đặt.",
    unusableUnnamed:
      "Đã kết nối dịch vụ này nhưng Hermes chưa dùng được. Hãy thử cách khác, hoặc bỏ qua rồi xử lý sau trong Cài đặt.",
    unreachable:
      "Không kết nối được với Hermes để kiểm tra mô hình. Kiểm tra xem Hermes có đang chạy không rồi thử lại.",
    localUnsupported: "Hermes này không chạy được mô hình trên máy chủ này. Hãy chọn cách khác.",
    localEmpty: "Hermes không có mô hình nào vừa với máy chủ này. Hãy chọn cách khác.",
    localStarting: "Đang bắt đầu tải xuống…",
  },
  name: {
    title: "Bạn muốn đặt tên Bot là gì?",
    body: "Đây là Bot đầu tiên bạn sẽ chat cùng. Tên đổi lại được bất cứ lúc nào.",
  },
  purpose: {
    title: "Bạn muốn dùng Novogent để làm gì?",
    body: "Menu và cuộc trò chuyện đầu tiên với Bot sẽ theo lựa chọn này. Bạn vẫn dùng được mọi tính năng.",
    personal: {
      title: "Trợ lý cá nhân",
      body: "Lên kế hoạch trong ngày và theo dõi việc vặt.",
    },
    study: {
      title: "Học tập và nghiên cứu",
      body: "Sắp xếp tài liệu cần đọc và theo dõi những gì đã học.",
    },
    freelance: {
      title: "Làm việc tự do và dự án",
      body: "Quản lý việc của khách hàng và hạn chót.",
    },
    company: {
      title: "Công ty và đội",
      body: "Chia việc cho cả đội và các Bot.",
    },
    custom: {
      title: "Mục đích khác",
      body: "Nói cho Bot biết tôi đang cần gì.",
    },
  },
  done: {
    title: "{{name}} đã sẵn sàng",
    body: "Hãy cho Bot biết bạn cần giúp gì trước tiên.",
    meet: "Làm quen với {{name}}",
    needsModel: "Kết nối một mô hình trong Cài đặt để Bot trả lời được.",
    start: "Bắt đầu chat",
    lookFailed: "Chưa đặt được tên và diện mạo cho Bot chính. Bạn đổi được ở trang của Bot.",
    setupFailed:
      "{{name}} chưa bắt đầu được cuộc trò chuyện. Hãy thử lại, hoặc bỏ qua để mở đoạn chat.",
  },
  arrived: {
    title_one: "Bot của bạn đã có mặt",
    title_other: "Các Bot của bạn đã có mặt",
    withChats: "{{who}} đã đến cùng mọi đoạn chat trước đây.",
    ready_one: "{{who}} đã sẵn sàng chat.",
    ready_other: "{{who}} đã sẵn sàng chat.",
    more_one: "{{count}} Bot khác",
    more_other: "{{count}} Bot khác",
    faces: "+{{count}}",
    counts: "{{bots}} · {{chats}}",
    bots_one: "{{count}} Bot",
    bots_other: "{{count}} Bot",
    chats_one: "{{count}} đoạn chat",
    chats_other: "{{count}} đoạn chat",
    chatsCapped: "Hơn 100 đoạn chat",
    openChat: "Bắt đầu chat",
    openRoster: "Xem các Bot",
  },
  waiting: {
    title: "Không gian làm việc vẫn đang được thiết lập",
    body: "Người thiết lập Novogent chưa làm xong. Khi xong, trang này sẽ tự chuyển tiếp.",
    model: "Còn thiếu: một mô hình để Bot suy nghĩ.",
    bot: "Bot chính vẫn đang chuẩn bị.",
    lookAround: "Cứ vào xem trước",
  },
};
