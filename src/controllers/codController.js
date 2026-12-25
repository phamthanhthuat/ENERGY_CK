const { all, get, run } = require('../../database/db');
const { logAudit } = require('../middleware/audit');

const getDeliveries = async (req, res) => {
  try {
    const { status, fromDate, toDate } = req.query;
    let query = `
      SELECT gh.*, hd.TongTien, hd.NgayLap, kh.HoTen as TenKhachHang, kh.SoDienThoai as SdtKhachHang,
             hd.HinhThucThanhToan, nv.HoTen as TenThuNgan
      FROM GIAO_HANG_COD gh
      JOIN HOA_DON hd ON gh.MaHoaDon = hd.MaHoaDon
      LEFT JOIN KHACH_HANG kh ON hd.MaKhachHang = kh.MaKhachHang
      JOIN NHAN_VIEN nv ON hd.MaNhanVien = nv.MaNhanVien
      WHERE 1=1
    `;
    const params = [];

    if (status) {
      query += ` AND gh.TrangThai = ?`;
      params.push(status);
    }
    if (fromDate) {
      query += ` AND date(hd.NgayLap) >= date(?)`;
      params.push(fromDate);
    }
    if (toDate) {
      query += ` AND date(hd.NgayLap) <= date(?)`;
      params.push(toDate);
    }

    query += ` ORDER BY gh.MaGiaoHang DESC`;
    const list = await all(query, params);

    // Summary statistics
    const stats = await get(`
      SELECT 
        SUM(CASE WHEN TrangThai = 'Đang giao' THEN TienThuHo ELSE 0 END) as TongTienDangGiao,
        SUM(CASE WHEN gh.TrangThaiThanhToan = 'Chờ đối soát' AND hd.HinhThucThanhToan = 'COD' THEN gh.TienThuHo ELSE 0 END) as TongTienCODChoDoiSoat,
        SUM(CASE WHEN gh.TrangThaiThanhToan = 'Chờ đối soát' AND hd.HinhThucThanhToan = 'Chuyển khoản online' THEN gh.TienThuHo ELSE 0 END) as TongTienChuyenKhoanChoDoiSoat,
        SUM(CASE WHEN gh.TrangThaiThanhToan = 'Đã đối soát' THEN gh.TienThuHo ELSE 0 END) as TongTienDaDoiSoat,
        COUNT(CASE WHEN gh.TrangThaiThanhToan = 'Chờ đối soát' THEN 1 END) as SoDonChoDoiSoat
      FROM GIAO_HANG_COD gh
      JOIN HOA_DON hd ON gh.MaHoaDon = hd.MaHoaDon
    `);
    stats.TongTienChoDoiSoat =
      Number(stats.TongTienCODChoDoiSoat || 0) + Number(stats.TongTienChuyenKhoanChoDoiSoat || 0);

    res.json({ success: true, data: list, summary: stats });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi tải danh sách vận đơn COD.' });
  }
};

const updateDelivery = async (req, res) => {
  try {
    const { id } = req.params;
    const { TrangThai, MaTracking, DonViVanChuyen, GhiChu } = req.body;
    const delivery = await get(
      `SELECT gh.TrangThaiThanhToan, hd.HinhThucThanhToan
       FROM GIAO_HANG_COD gh JOIN HOA_DON hd ON gh.MaHoaDon = hd.MaHoaDon
       WHERE gh.MaGiaoHang = ?`,
      [id]
    );
    if (!delivery) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy vận đơn.' });
    }

    const VALID_STATUS = ['Đang giao', 'Thành công', 'Hủy/Hoàn trả'];
    if (TrangThai !== undefined && !VALID_STATUS.includes(TrangThai)) {
      return res.status(400).json({ success: false, message: 'Trạng thái giao hàng không hợp lệ.' });
    }
    if (delivery.TrangThaiThanhToan === 'Đã đối soát' &&
        (TrangThai !== undefined || MaTracking !== undefined || DonViVanChuyen !== undefined)) {
      return res.status(400).json({ success: false, message: 'Vận đơn đã đối soát (chốt sổ), chỉ được sửa ghi chú.' });
    }
    if (MaTracking && String(MaTracking).length > 50) {
      return res.status(400).json({ success: false, message: 'Mã vận đơn tối đa 50 ký tự.' });
    }
    if (GhiChu && String(GhiChu).length > 255) {
      return res.status(400).json({ success: false, message: 'Ghi chú tối đa 255 ký tự.' });
    }

    await run(
      `UPDATE GIAO_HANG_COD
       SET TrangThai = COALESCE(?, TrangThai),
           MaTracking = COALESCE(?, MaTracking),
           DonViVanChuyen = COALESCE(?, DonViVanChuyen),
           GhiChu = COALESCE(?, GhiChu)
       WHERE MaGiaoHang = ?`,
      [TrangThai, MaTracking, DonViVanChuyen, GhiChu, id]
    );

    if (
      TrangThai === 'Thành công' &&
      delivery.HinhThucThanhToan === 'COD' &&
      delivery.TrangThaiThanhToan === 'Chờ thu COD'
    ) {
      await run(
        `UPDATE GIAO_HANG_COD SET TrangThaiThanhToan = 'Chờ đối soát' WHERE MaGiaoHang = ?`,
        [id]
      );
    }

    await logAudit(
      req.user.MaNhanVien,
      'CẬP NHẬT VẬN ĐƠN COD',
      `Cập nhật vận đơn #COD${id}` +
        (TrangThai !== undefined ? ` - Trạng thái: ${TrangThai}` : '') +
        (MaTracking !== undefined ? ` - Mã vận đơn: ${MaTracking || '(xóa)'}` : '') +
        (GhiChu !== undefined ? ' - Cập nhật ghi chú' : '')
    );

    res.json({ success: true, message: 'Cập nhật vận đơn thành công!' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi cập nhật vận đơn.' });
  }
};

const reconcileDelivery = async (req, res) => {
  try {
    const { id } = req.params;
    const delivery = await get(
      `SELECT gh.*, hd.HinhThucThanhToan
       FROM GIAO_HANG_COD gh JOIN HOA_DON hd ON gh.MaHoaDon = hd.MaHoaDon
       WHERE gh.MaGiaoHang = ?`,
      [id]
    );
    if (!delivery) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy đơn vận chuyển.' });
    }

    if (delivery.TrangThaiThanhToan !== 'Chờ đối soát') {
      return res.status(400).json({ success: false, message: 'Đơn này chưa đến trạng thái chờ đối soát hoặc đã được chốt sổ.' });
    }
    if (delivery.HinhThucThanhToan === 'COD' && delivery.TrangThai !== 'Thành công') {
      return res.status(400).json({ success: false, message: 'Chỉ đối soát COD sau khi đơn vị vận chuyển giao hàng thành công.' });
    }

    await run(
      `UPDATE GIAO_HANG_COD
       SET TrangThaiThanhToan = 'Đã đối soát', NgayDoiSoatThanhToan = datetime('now', 'localtime')
       WHERE MaGiaoHang = ?`,
      [id]
    );

    const paymentLabel = delivery.HinhThucThanhToan === 'Chuyển khoản online'
      ? 'chuyển khoản ngân hàng/QR'
      : 'thu hộ COD';
    await logAudit(
      req.user.MaNhanVien,
      'ĐỐI SOÁT THANH TOÁN ĐƠN ONLINE',
      `Kế toán đối soát ${paymentLabel} đơn online #${id} (Hóa đơn #HD${delivery.MaHoaDon}) - Số tiền: ${Number(delivery.TienThuHo).toLocaleString('vi-VN')} VNĐ theo QD04.`
    );

    res.json({ success: true, message: `Đối soát ${paymentLabel} thành công theo QD04!` });
  } catch (err) {
    console.error('Lỗi đối soát thanh toán đơn online:', err.message);
    res.status(500).json({ success: false, message: 'Lỗi xử lý đối soát thanh toán đơn online.' });
  }
};

module.exports = {
  getDeliveries,
  updateDelivery,
  reconcileDelivery
};
