# Bàn giao v6 (13/12/2026)

React 18 + Ant Design 5 + Lucide (`frontend/`, build: `npm run build:ui`). Backend Express `src/`, DB SQLite (thử) hoặc SQL Server (`DB_TYPE=mssql`). Tài khoản: giamdoc, thungan, thukho, ketoan, admin / 123456.

## Dựng môi trường thử
`node database/dev_make_sqlite.js --force` tạo `database/energy_pos.db` đầy đủ bảng + dữ liệu mẫu từ `database.sql`, rồi `npm start`. Playwright (python) chạy được Chromium. Khi viết script thử dùng `pkill -f "[n]ode server.js"` (không dùng `pkill -f "node server.js"` vì tự giết shell).

## Đã làm
1. Cột tính toán trên SQL Server: `database.sql` tạo `CHI_TIET_KIEM_KE.ChenhLech` và `CHI_TIET_HOA_DON.ThanhTien` là cột tính toán, `seed_mssql_utf8.js` tạo cột thường. Thêm `isColumnWritable(bảng, cột)` trong `database/db.js`; `processStockCheck` (kiểm kê) và `createInvoice` (bán hàng) ghi/bỏ cột theo kết quả. Kiểm kê có kiểm tra đầu vào và dọn phiếu dở; bán hàng có hoàn tác (trả tồn kho, trừ điểm, xóa hóa đơn dở) khi lỗi giữa chừng.
2. Kiểm thử SQLite (cột thường và generated): kiểm kê 18/18, bán hàng + hoàn tác 10/10. CHƯA thử trên SQL Server thật.
3. Playwright: 5 vai trò, mọi menu, 0 lỗi console/HTTP; thao tác qua: kiểm kê, duyệt, lịch sử, NCC thêm/sửa/xóa, sửa vận đơn, cột khách hàng, sửa nhân viên, bán hàng rồi lịch sử hóa đơn.
4. Sửa giao diện: bảng lịch sử kiểm kê (độ rộng cột, nhãn "Chờ duyệt (> 2%)" trong bảng), `precision={0}` ô số lượng thực tế, aria-label nút xóa NCC, hóa đơn hết dòng "Giảm giá ():", seed demo dùng giờ địa phương (không UTC), `.gitignore` thêm `energy_pos.db`, `public/uploads/`.

## Việc còn lại
1. Chạy thử toàn bộ trên SQL Server (`DB_TYPE=mssql`) với cả hai schema; chú ý `datetime('now')`, `date()`, `LIMIT` qua `adaptQueryForMSSQL`.
2. In thử K80 thật; đóng gói `.exe` (electron-builder); kiểm tra màn hình dưới 1100px và 768px.
3. Ảnh sản phẩm (chưa sửa, `productController.js`): `updateProduct` xóa file cũ khi đổi ảnh, `deleteProduct` xóa ảnh; chỉ xóa đường dẫn `/uploads/products/...`, dùng `path.basename`. Khi đóng `.exe`, `public/uploads/products/` phải nằm ngoài file nén.

Không đưa vào zip: `node_modules`, `.db`, `.env`, `public/uploads/`.
