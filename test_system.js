const { initDatabase, all, get, run } = require('./database/db');
const bcrypt = require('bcryptjs');

async function testAll() {
  console.log('--- BẮT ĐẦU KIỂM THỬ HỆ THỐNG ENERGY STORE ---');
  await initDatabase();

  const users = await all('SELECT nv.TenDangNhap, vt.TenVaiTro FROM NHAN_VIEN nv JOIN VAI_TRO vt ON nv.MaVaiTro = vt.MaVaiTro');
  console.log('✓ 1. Số lượng nhân viên hệ thống:', users.length);
  users.forEach(u => console.log(`   - ${u.TenDangNhap}: ${u.TenVaiTro}`));

  const prods = await all('SELECT TenSanPham, GiaNhap, GiaBanLe, GiaBanSi, SoLuongTon FROM SAN_PHAM LIMIT 3');
  console.log('✓ 2. Mẫu sản phẩm áp dụng QD01:');
  prods.forEach(p => console.log(`   - ${p.TenSanPham} | Giá lẻ: ${p.GiaBanLe} | Giá sỉ: ${p.GiaBanSi} | Tồn: ${p.SoLuongTon}`));

  const params = await all('SELECT MaThamSo, GiaTri FROM THAM_SO');
  console.log('✓ 3. Tham số cấu hình hệ thống:');
  params.forEach(p => console.log(`   - ${p.MaThamSo} = ${p.GiaTri}`));

  const wholesalePolicy = await get(
    "SELECT GiaTri FROM THAM_SO WHERE MaThamSo = 'SO_LUONG_AP_DUNG_GIA_SI'"
  );
  const wholesaleThreshold = Number(wholesalePolicy && wholesalePolicy.GiaTri);
  if (!Number.isSafeInteger(wholesaleThreshold) || wholesaleThreshold < 2) {
    throw new Error('Cấu hình ngưỡng áp dụng giá sỉ không hợp lệ.');
  }
  console.log(`✓ 4. Ngưỡng giá sỉ QD01: từ ${wholesaleThreshold} sản phẩm`);

  const pendingReceipts = await all("SELECT MaPhieuNhap, TongTienNhap, TrangThaiDuyet FROM NHAP_KHO WHERE TrangThaiDuyet = 'Chờ Giám đốc duyệt'");
  console.log('✓ 5. Phiếu nhập kho chờ Giám đốc duyệt (QD05):', pendingReceipts.length);
  pendingReceipts.forEach(r => console.log(`   - #PN${r.MaPhieuNhap}: ${r.TongTienNhap.toLocaleString()} VNĐ -> ${r.TrangThaiDuyet}`));

  const pendingPromotions = await all("SELECT MaCode, TrangThai FROM KHUYEN_MAI WHERE TrangThai = 'Chờ duyệt'");
  console.log('✓ 6. Chương trình khuyến mãi chờ Giám đốc phê duyệt:', pendingPromotions.length);
  pendingPromotions.forEach(p => console.log(`   - ${p.MaCode} -> ${p.TrangThai}`));

  const onlineOrders = await all(
    `SELECT gh.MaGiaoHang, gh.TienThuHo, gh.TrangThai, gh.TrangThaiThanhToan, hd.HinhThucThanhToan
     FROM GIAO_HANG_COD gh JOIN HOA_DON hd ON gh.MaHoaDon = hd.MaHoaDon`
  );
  console.log('✓ 7. Đơn giao hàng online và trạng thái thanh toán:', onlineOrders.length);
  onlineOrders.forEach(order => {
    console.log(`   - #${order.HinhThucThanhToan === 'Chuyển khoản online' ? 'ONLINE' : 'COD'}${order.MaGiaoHang}: ${order.TienThuHo.toLocaleString()} VNĐ -> giao hàng: ${order.TrangThai}, thanh toán: ${order.TrangThaiThanhToan}`);
  });

  console.log('--- TOÀN BỘ KIỂM THỬ THÀNH CÔNG TỐT ĐẸP! ---');
  process.exit(0);
}

testAll().catch(e => {
  console.error('Lỗi kiểm thử:', e);
  process.exit(1);
});
