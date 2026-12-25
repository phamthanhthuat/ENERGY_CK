# Giao diện Ant Design (nền trắng) – ghi chú & bàn giao

## Đã làm
- Viết lại TOÀN BỘ frontend bằng React 18 + Ant Design 5.29 (UMD, chạy offline qua `/vendor/*`), màu chủ đạo trắng, màu nhấn chàm `#4263eb`.
- Mã nguồn JSX: thư mục `frontend/` → build bằng esbuild ra `public/js/app.bundle.js` (đã build sẵn, KHÔNG cần build để chạy).
  - Sửa giao diện: sửa file trong `frontend/`, rồi chạy `npm install` (lần đầu, để có esbuild) và `npm run build:ui`.
- Cấu trúc: `frontend/Shell.jsx` (theme, đăng nhập, sider/header), `frontend/core.jsx` (API, định dạng, in), `frontend/charts.jsx` (biểu đồ SVG, không cần Chart.js), `frontend/Receipt.jsx` (hóa đơn K80), `frontend/views/*.jsx` (10 màn hình).
- Xóa file cũ: `public/css/app.css`, `public/css/antd-theme.css`, `public/js/{app,pos,inventory,cod,reports,admin,antd-shell}.js`. CSS mới: `public/css/theme.css`.
- Sửa nhỏ: `server.js` (thêm route `/vendor/antd-icons`), `main.js` (nền cửa sổ trắng), `print-k80.css` (chỉ in hóa đơn khi `body.printing-receipt`, nhờ đó nút "In báo cáo" in được), `package.json` (script build + devDependency esbuild).
- Giữ tương thích: `window.App.switchView()/logout()` và input `#pos-search-input` (menu Electron trong `main.js` đang gọi), phím F2/F4, key localStorage cũ.
- Thay `alert/confirm/prompt` bằng Modal/Popconfirm của antd.

## Đã kiểm thử (Chromium headless, 5 vai trò, không lỗi console)
Đăng nhập, Dashboard, POS (thêm giỏ, voucher, thanh toán F4, hóa đơn K80), Báo cáo, Lập phiếu nhập kho (kích hoạt QD05).

## CHƯA làm / cần làm tiếp
1. Xem lại bằng mắt (chưa xem ảnh chụp): Sản phẩm, Kiểm kê, Đối soát COD, Khách hàng, Quản trị (các tab RBAC, tham số, máy in, audit, sao lưu), Đổi trả. Chụp bằng Playwright rồi chỉnh CSS nếu lệch.
2. Thử các luồng ghi dữ liệu chưa chạy thật: thêm/sửa/xóa sản phẩm, duyệt/từ chối phiếu nhập (Giám đốc), kiểm kê, đối soát COD, đổi trả, thêm khách, đề xuất/duyệt khuyến mãi, thêm nhân viên, tick RBAC, sao lưu.
3. Kiểm tra responsive (<1100px, <768px) và nút thu gọn sider.
4. In thật trên máy in K80 / Electron (đã code `PrintProvider` nhưng chưa thử máy in thật).
5. `quanlibanhang-main.exe` là bản đóng gói cũ, KHÔNG có giao diện mới – cần đóng gói lại (electron-builder/packager) nếu còn dùng.
6. Cập nhật `README.md` (đang có dấu xung đột git `<<<<<<<`) và `docs/LAB4_THIET_KE_GIAO_DIEN.md` + ảnh chụp màn hình cho báo cáo.
7. Lỗi có sẵn từ backend (chưa sửa, ngoài phạm vi): `GET /promotions` chỉ cho quyền BAN_HANG nên Kế toán không xem được khuyến mãi (UI đã ẩn gọn); `POST /promotions` chỉ Giám đốc có quyền nhưng Giám đốc không có màn Khách hàng → nút "Đề xuất mã" thực tế không ai dùng được.

## Icon: chuyển sang Lucide (https://lucide.dev/icons/)
- Toàn bộ icon giao diện dùng `lucide-react`, KHÔNG còn `@ant-design/icons` (đã bỏ script `/vendor/antd-icons` khỏi `index.html` và `server.js`).
- File trung tâm: `frontend/icons.jsx` – import icon Lucide, bọc trong `<span class="anticon lucide-icon">` (nét 1.75, kích thước = 1em) để Button/Menu/Input của antd căn lề như cũ. Dùng: `<Ic.Plus />` (tên = tên Lucide dạng PascalCase). `Zap` luôn tô đặc (logo, nút thanh toán).
- Thêm icon mới: tìm tên trên lucide.dev, thêm vào cả `import` và object `LUCIDE` trong `frontend/icons.jsx`. Tên icon theo menu nằm ở `VIEW_ICONS` (`frontend/core.jsx`), tài khoản mẫu ở `DEMO_ACCOUNTS` (`frontend/Shell.jsx`).
- Build: `npm install` rồi `npm run build:ui` (script đã có `--alias:react=./frontend/react-shim.js` để lucide dùng React toàn cục UMD).
- Bảng đổi tên chính: Dashboard→LayoutDashboard, POS→ShoppingCart, Đổi trả→Undo2, Sản phẩm→LayoutGrid, Nhập kho→PackagePlus, Kiểm kê→ClipboardCheck, COD→Truck, Khách hàng→Users, Báo cáo→ChartColumn, Quản trị→Settings, Xóa→Trash2, Sửa→Pencil.

### Chưa làm cho phần icon
1. Icon nội bộ của antd (mũi tên Select/Dropdown, sắp xếp Table, nút đóng Modal/Message, dấu phân trang, Steps) vẫn là SVG gốc của antd; muốn thay hết cần truyền `suffixIcon`, `closeIcon`, `expandIcon`... hoặc ghi đè bằng CSS.
2. Mới chụp thử đăng nhập + khung Dashboard với API giả lập; chưa xem bằng mắt 9 màn còn lại (icon có thể lệch cỡ trong bảng, Tag, Statistic).
3. Chưa chạy server thật vì zip không kèm file `database/energy_pos.db` (SQLite cần DB có sẵn, tạo DB trống sẽ lỗi `no such table: GIAO_HANG_COD`); khi giải nén đè lên dự án cũ thì DB cũ vẫn dùng được.
4. Chưa đóng gói lại `.exe`; README, báo cáo Lab 4 chưa cập nhật.
