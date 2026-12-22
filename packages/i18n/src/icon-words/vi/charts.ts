import type { Translated } from "../../translation";

export const charts: Translated = {
  name: "Biểu đồ",
  icons: {
    "chart-area": "Biểu đồ miền, biểu đồ vùng, thống kê, báo cáo, phân tích, số liệu",
    "chart-bar": "Biểu đồ thanh ngang, thống kê, so sánh, báo cáo, số liệu",
    "chart-bar-big": "Biểu đồ thanh ngang dày, thống kê, báo cáo, số liệu",
    "chart-bar-decreasing": "Biểu đồ thanh ngang giảm dần, đi xuống, sụt giảm, thống kê, báo cáo",
    "chart-bar-increasing": "Biểu đồ thanh ngang tăng dần, đi lên, tăng trưởng, thống kê, báo cáo",
    "chart-bar-stacked": "Biểu đồ thanh ngang xếp chồng, tỷ trọng, cơ cấu, thống kê, báo cáo",
    "chart-bell-curve":
      "Biểu đồ hình chuông, đường cong chuông, phân phối chuẩn, xác suất, thống kê, phổ điểm",
    "chart-candlestick": "Biểu đồ nến, chứng khoán, cổ phiếu, đầu tư, coin, giá",
    "chart-column": "Biểu đồ cột, thống kê, so sánh, báo cáo, doanh số",
    "chart-column-big": "Biểu đồ cột dày, thống kê, báo cáo, số liệu",
    "chart-column-decreasing": "Biểu đồ cột giảm dần, đi xuống, sụt giảm, thống kê, báo cáo",
    "chart-column-increasing": "Biểu đồ cột tăng dần, đi lên, tăng trưởng, doanh số, báo cáo",
    "chart-column-stacked": "Biểu đồ cột xếp chồng, tỷ trọng, cơ cấu, thống kê, báo cáo",
    "chart-gantt": "Biểu đồ Gantt, kế hoạch dự án, tiến độ, lịch trình, lộ trình, hạn chót",
    "chart-line": "Biểu đồ đường, xu hướng, diễn biến, thống kê, báo cáo",
    "chart-network": "Biểu đồ mạng lưới, liên kết, mối quan hệ, cụm, kết nối",
    "chart-no-axes-column": "Biểu đồ cột không trục, thống kê, xếp hạng, khảo sát, báo cáo",
    "chart-no-axes-column-decreasing":
      "Biểu đồ cột không trục giảm dần, đi xuống, sụt giảm, tín hiệu",
    "chart-no-axes-column-increasing":
      "Biểu đồ cột không trục tăng dần, đi lên, tăng trưởng, vạch sóng, tín hiệu",
    "chart-no-axes-combined":
      "Biểu đồ kết hợp không trục, tăng trưởng, xu hướng, phân tích, báo cáo",
    "chart-no-axes-gantt": "Biểu đồ Gantt không trục, kế hoạch dự án, tiến độ, lịch trình",
    "chart-pie": "Biểu đồ tròn, biểu đồ bánh, tỷ lệ, phần trăm, cơ cấu, thị phần",
    "chart-quadrant": "Biểu đồ bốn góc phần tư, ma trận, SWOT, phân tích rủi ro, mức ưu tiên",
    "chart-radar": "Biểu đồ radar, biểu đồ mạng nhện, năng lực, so sánh, hiệu suất, chỉ số",
    "chart-scatter": "Biểu đồ phân tán, điểm dữ liệu, tương quan, thống kê, phân tích",
    "chart-spline": "Biểu đồ đường cong, xu hướng, hàm số, thống kê, báo cáo",
    "diagram-flow-horizontal":
      "Sơ đồ luồng ngang, sơ đồ tư duy, mindmap, lên ý tưởng, quy trình, lập kế hoạch",
    "diagram-flow-vertical":
      "Sơ đồ luồng dọc, lưu đồ, flowchart, quy trình, cây quyết định, phân cấp",
    "diagram-sankey": "Biểu đồ Sankey, dòng chảy, phân bổ, chuyển đổi, dòng tiền",
    "file-chart-column": "Tệp có biểu đồ cột, báo cáo, thống kê, phân tích, tài liệu",
    "file-chart-column-increasing":
      "Tệp có biểu đồ cột tăng dần, báo cáo tăng trưởng, báo cáo doanh số, phân tích",
    "file-chart-line": "Tệp có biểu đồ đường, báo cáo, xu hướng, phân tích, tài liệu",
    "file-chart-pie": "Tệp có biểu đồ tròn, báo cáo, tỷ lệ, báo cáo ngân sách, phân tích",
    "folder-kanban": "Thư mục có bảng Kanban, dự án, công việc, nhiệm vụ, kế hoạch",
    gauge: "Đồng hồ đo, tốc độ, công tơ mét, hiệu suất, áp suất, bảng điều khiển",
    "graph-path": "Đồ thị đường đi, lộ trình, phân nhánh, cột mốc, phân tích",
    "graph-ring": "Mạng vòng tròn, chu trình, vòng lặp, phân tán, ngang hàng, P2P",
    "graph-star": "Mạng hình sao, sơ đồ tư duy, ý tưởng, trung tâm, liên kết, phân tử",
    kanban: "Bảng Kanban, dự án, công việc, nhiệm vụ, theo dõi tiến độ, kế hoạch",
    "square-chart-gantt": "Biểu đồ Gantt trong ô vuông, kế hoạch dự án, tiến độ, lịch trình",
    "square-dashed-kanban": "Kanban trong ô vuông nét đứt, bảng dự án, công việc, bản nháp, mẫu",
    "square-kanban": "Kanban trong ô vuông, bảng dự án, công việc, nhiệm vụ, theo dõi tiến độ",
    "square-kanban-plus": "Kanban trong ô vuông có dấu cộng, dự án mới, tạo bảng, thêm công việc",
    "trending-down": "Xu hướng giảm, đi xuống, sụt giảm, thua lỗ, mũi tên xuống",
    "trending-up": "Xu hướng tăng, đi lên, tăng trưởng, lợi nhuận, mũi tên lên, trend",
    "trending-up-down": "Xu hướng lên xuống, biến động, thất thường, dự báo, chứng khoán",
  },
};
