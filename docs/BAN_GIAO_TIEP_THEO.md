# Bàn giao: đối chiếu giao diện với database.sql (cập nhật 13/12/2026, bản v5)

Ngữ cảnh: React 18 + Ant Design 5 + Lucide, mã giao diện ở `frontend/`, build bằng `npm run build:ui` ra `public/js/app.bundle.js` (luôn build lại sau khi sửa `frontend/`).
Backend Express ở `src/`, DB SQLite (thử) hoặc SQL Server (`DB_TYPE=mssql`). Tài khoản: giamdoc, thungan, thukho, ketoan, admin / 123456.
Icon dùng `Ic.<TênLucide>` từ `frontend/icons.jsx` (muốn thêm icon: import từ `lucide-react` và thêm vào object `LUCIDE`).
Mẫu bảng + Modal thêm/sửa/xóa đã có sẵn để copy: `SupplierManager` trong `frontend/views/Inventory.jsx`, `LookupManager` trong `Products.jsx`.

## Đã làm trong lượt này (v4)
Đã kiểm thử bằng script gọi API thật trên SQLite (42 kiểm tra, đều qua; script kiểm thử không đưa vào zip). CHƯA mở giao diện bằng trình duyệt/Playwright: bước này cần làm (xem mục "Việc cần làm").

1. **Lỗ hổng QD03 (duyệt kiểm kê lệch > 2%) đã vá.**
   - API mới: `GET /api/inventory/stock-checks/:id` (chi tiết + tỷ lệ lệch), `POST /api/inventory/stock-checks/:id/approve` (`{action:'approve'|'reject'}`, quyền `DUYET_NHAP_KHO`, chỉ Giám đốc `MaVaiTro=1`).
   - Duyệt: tồn kho được cân chỉnh theo **chênh lệch** (`SoLuongTon = SoLuongTon + (ThucTe - HeThong)`, kẹp tối thiểu 0), KHÔNG ghi đè bằng số thực tế như bản bàn giao cũ đề xuất. Lý do: từ lúc kiểm kê đến lúc duyệt có thể đã bán/nhập hàng, ghi đè sẽ làm mất các biến động đó. Phiếu → "Hoàn tất". Từ chối → "Bị từ chối", tồn giữ nguyên.
   - Chống duyệt hai lần: chuyển trạng thái bằng `UPDATE ... WHERE TrangThai = 'Chờ Giám đốc duyệt lệch > 2%'` rồi kiểm tra `changes`; trả 409 nếu người khác vừa xử lý.
   - `GET /stock-checks` và `/stock-checks/:id` mở thêm cho quyền `DUYET_NHAP_KHO` (trước đây chỉ `KIEM_KE` nên Giám đốc không xem được).
   - Giao diện: menu mới "Duyệt kiểm kê" cho Giám đốc (`ROLE_NAVIGATION[1]` trong `core.jsx`); `StockCheck.jsx` giờ có tab "Kiểm kê mới" + "Lịch sử kiểm kê" (Thủ kho) hoặc chỉ trang duyệt (Giám đốc), Modal chi tiết có công tắc "chỉ hiện sản phẩm chênh lệch" và nút Duyệt/Từ chối.
2. **Lịch sử kiểm kê**: xong cùng mục 1 (bảng có cột SP lệch, tổng lệch, tỷ lệ lệch, trạng thái).
3. **Nhà cung cấp**: tab "Nhà cung cấp" trong `Inventory.jsx` (chỉ Thủ kho thấy), thêm/sửa/xóa có tìm kiếm. API mới `PUT/DELETE /api/suppliers/:id` (quyền `QUAN_LY_KHO`), xóa bị chặn 400 nếu NCC đã có phiếu nhập. Có ghi audit log.
4. **Khách hàng**: thêm cột Địa chỉ và Ngày tạo (có sắp xếp) trong `Customers.jsx`.
5. **Đối soát COD**: thêm cột Ghi chú, nút "Sửa vận đơn" (đơn vị VC, mã vận đơn/tracking, ghi chú) trong `Cod.jsx`. `codController.updateDelivery` được siết: kiểm tra trạng thái hợp lệ, giới hạn độ dài, đơn đã "Đã đối soát" (chốt sổ QD04) chỉ được sửa ghi chú, audit log không còn in "undefined". Cột "Ngày đối soát" đã có sẵn từ trước.
6. **Nhân viên**: nút "Sửa" trong tab nhân viên của `Admin.jsx` (họ tên, SĐT, vai trò, đặt lại mật khẩu tùy chọn; tên đăng nhập không đổi được). API mới `PUT /api/system/employees/:id`. Chặn: tự đổi vai trò mình, đổi vai trò quản trị viên cuối cùng, mật khẩu < 6 ký tự, SĐT sai định dạng, vai trò không tồn tại. Nút khóa bị vô hiệu với chính tài khoản đang đăng nhập (backend cũng chặn).
7. **Sửa 2 lỗi trên SQL Server** (cột `TrangThai BIT` trả về `true/false` chứ không phải `1/0`): `toggleEmployeeStatus` (so sánh `=== 1` khiến khóa/mở khóa sai), `authController.login` (so sánh `=== 0` khiến tài khoản bị khóa vẫn đăng nhập được), và `Admin.jsx` hiển thị trạng thái. Đã đổi sang `Number(...)`.

## Việc còn lại (theo thứ tự ưu tiên)
Cả 6 tính năng đã viết code xong. Phần dưới là sửa lỗi và kiểm thử. Chỉ sửa đúng các mục này.

1. **Sửa lỗi lưu phiếu kiểm kê trên SQL Server** (chưa sửa; xác định bằng đọc code, chưa chạy thử).
   - `database/database.sql` dòng ~263: `ChenhLech AS (SoLuongThucTe - SoLuongHeThong)` là cột tính toán.
   - `src/controllers/inventoryController.js`, `processStockCheck` (dòng ~216): INSERT vào `CHI_TIET_KIEM_KE` có ghi cột `ChenhLech`, SQL Server sẽ từ chối. Phiếu `KIEM_KE` được INSERT trước đó nên có thể còn lại phiếu không có chi tiết.
   - Cách sửa: khi engine đang chạy là MSSQL thì bỏ `ChenhLech` khỏi câu INSERT (cần export engine đang chạy từ `database/db.js`, hiện chưa export). SQLite có thể vẫn cần ghi cột này, kiểm tra schema file `.db` đang dùng. Rà thêm các file seed trong `database/`.
   - Xong khi: lưu được phiếu trên SQL Server, chi tiết hiện đúng chênh lệch, duyệt cập nhật đúng tồn kho.
2. **Chạy thử giao diện trên trình duyệt** (chưa làm), không được có lỗi console:
   - Giám đốc: "Duyệt kiểm kê" (duyệt, từ chối).
   - Thủ kho: tab Lịch sử kiểm kê, tab Nhà cung cấp.
   - Kế toán: "Sửa vận đơn", cột Ghi chú. Admin: Sửa nhân viên. Khách hàng: cột Địa chỉ, Ngày tạo.
   - POS: "Lịch sử hóa đơn" (lọc ngày, hình thức thanh toán, bấm dòng, in; thử cả sau khi vừa bán một đơn để chắc hộp hóa đơn nằm trên ngăn lịch sử). Kiểm tra ngày giờ hiển thị đúng múi giờ.
3. **Chạy thử toàn bộ trên SQL Server** (`DB_TYPE=mssql`), nhất là các câu dùng `datetime('now')`, `date()`, `LIMIT` qua `adaptQueryForMSSQL`.
4. In thử K80 trên máy in thật; đóng gói `.exe` (electron-builder); kiểm tra màn hình dưới 1100px và 768px.
5. Ảnh sản phẩm: xóa/đổi ảnh chưa dọn file cũ; khi đóng gói `.exe` thư mục `public/uploads/products/` phải nằm ngoài file nén (ghi được).
6. Nếu dùng git: thêm `.gitignore` có `energy_pos.db`, `public/uploads/`.

## Cách tự dựng môi trường thử (SQLite không tự tạo bảng)
`database/energy_pos.db` KHÔNG tự sinh (README nói rõ) và `database.sql` là T-SQL nên không chạy được trên SQLite. Lượt này mình dựng DB SQLite tối giản bằng script riêng (chỉ các bảng cần cho API mới) để kiểm thử, không đưa vào zip. Muốn thử đầy đủ: dùng file `.db` thật của bạn, hoặc chạy với SQL Server theo `docs/HUONG_DAN_CAI_DAT.md`. Lưu ý: `seedDemoDashboardData` tự chạy khi bảng `HOA_DON` trống.

## Lưu ý đóng zip
Không kèm `node_modules`, file `.db` thử, `.env`, `public/uploads/`.
