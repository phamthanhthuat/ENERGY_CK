const { all, get, run } = require('../../database/db');
const { logAudit } = require('../middleware/audit');

const getCustomers = async (req, res) => {
  try {
    const { keyword } = req.query;
    let query = 'SELECT * FROM KHACH_HANG WHERE 1=1';
    const params = [];

    if (keyword) {
      query += ' AND (HoTen LIKE ? OR SoDienThoai LIKE ? OR Email LIKE ?)';
      params.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`);
    }

    query += ' ORDER BY MaKhachHang DESC';
    const customers = await all(query, params);
    res.json({ success: true, data: customers });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi tải danh sách khách hàng.' });
  }
};

const getCustomerByPhone = async (req, res) => {
  try {
    const { phone } = req.params;
    const customer = await get('SELECT * FROM KHACH_HANG WHERE SoDienThoai = ?', [phone]);
    if (!customer) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy khách hàng.' });
    }

    const isCashier = Number(req.user.MaVaiTro) === 2;
    const orders = isCashier ? [] : await all(
      'SELECT MaHoaDon, NgayLap, TongTien, HinhThucThanhToan FROM HOA_DON WHERE MaKhachHang = ? ORDER BY MaHoaDon DESC LIMIT 10',
      [customer.MaKhachHang]
    );

    const data = isCashier
      ? {
          MaKhachHang: customer.MaKhachHang,
          HoTen: customer.HoTen,
          SoDienThoai: customer.SoDienThoai
        }
      : { ...customer, orders };

    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi tìm khách hàng.' });
  }
};

const createCustomer = async (req, res) => {
  try {
    const { HoTen, SoDienThoai, Email, DiaChi } = req.body;
    if (!HoTen || !SoDienThoai) {
      return res.status(400).json({ success: false, message: 'Họ tên và Số điện thoại là bắt buộc.' });
    }

    const existing = await get('SELECT MaKhachHang FROM KHACH_HANG WHERE SoDienThoai = ?', [SoDienThoai.trim()]);
    if (existing) {
      return res.status(400).json({ success: false, message: 'Số điện thoại này đã được đăng ký trong hệ thống.' });
    }

    const result = await run(
      'INSERT INTO KHACH_HANG (HoTen, SoDienThoai, Email, DiaChi, DiemTichLuy) VALUES (?, ?, ?, ?, 0)',
      [HoTen.trim(), SoDienThoai.trim(), Email || null, DiaChi || null]
    );

    await logAudit(
      req.user.MaNhanVien,
      'THÊM KHÁCH HÀNG',
      `Đăng ký khách hàng mới [${HoTen}] - SĐT: ${SoDienThoai}`
    );

    res.status(201).json({
      success: true,
      message: 'Thêm khách hàng thành công!',
      customerId: result.lastID,
      data: {
        MaKhachHang: result.lastID,
        HoTen,
        SoDienThoai,
        Email,
        DiaChi,
        ...(Number(req.user.MaVaiTro) === 2 ? {} : { DiemTichLuy: 0 })
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi khi thêm khách hàng.' });
  }
};

const getPromotions = async (req, res) => {
  try {
    const rows = await all('SELECT * FROM KHUYEN_MAI ORDER BY MaKhuyenMai DESC');
    const toDay = (v) => (v instanceof Date ? v.toISOString() : String(v || '')).slice(0, 10);
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const promotions = rows.map((p) => {
      if (p.TrangThai !== 'Đang hoạt động') return p;
      if (toDay(p.NgayKetThuc) && toDay(p.NgayKetThuc) < today) return { ...p, TrangThai: 'Hết hạn' };
      if (toDay(p.NgayBatDau) && toDay(p.NgayBatDau) > today) return { ...p, TrangThai: 'Chưa áp dụng' };
      return p;
    });
    res.json({ success: true, data: promotions });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi tải danh sách khuyến mãi.' });
  }
};

const createPromotion = async (req, res) => {
  try {
    const { MaCode, TenKhuyenMai, PhanTramGiam, NgayBatDau, NgayKetThuc } = req.body;
    if (!MaCode || !String(MaCode).trim() || !TenKhuyenMai || !String(TenKhuyenMai).trim() ||
        PhanTramGiam === undefined || !NgayBatDau || !NgayKetThuc) {
      return res.status(400).json({ success: false, message: 'Vui lòng điền đầy đủ thông tin chương trình khuyến mãi.' });
    }
    if (typeof MaCode !== 'string' || typeof TenKhuyenMai !== 'string') {
      return res.status(400).json({ success: false, message: 'Mã và tên chương trình khuyến mãi không hợp lệ.' });
    }
    const promotionCode = MaCode.trim().toUpperCase();
    const promotionName = TenKhuyenMai.trim();

    const pct = Number(PhanTramGiam);
    if (pct < 1 || pct > 100) {
      return res.status(400).json({ success: false, message: 'Phần trăm giảm phải từ 1 đến 100%.' });
    }
    if (!Number.isInteger(pct)) {
      return res.status(400).json({ success: false, message: 'Phần trăm giảm phải là số nguyên.' });
    }

    const startDate = new Date(NgayBatDau);
    const endDate = new Date(NgayKetThuc);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || endDate <= startDate) {
      return res.status(400).json({ success: false, message: 'Thời gian khuyến mãi không hợp lệ.' });
    }

    const existing = await get('SELECT MaKhuyenMai FROM KHUYEN_MAI WHERE MaCode = ?', [promotionCode]);
    if (existing) {
      return res.status(400).json({ success: false, message: 'Mã khuyến mãi này đã tồn tại.' });
    }

    const result = await run(
      `INSERT INTO KHUYEN_MAI (MaCode, TenKhuyenMai, PhanTramGiam, NgayBatDau, NgayKetThuc, TrangThai)
       VALUES (?, ?, ?, ?, ?, 'Chờ duyệt')`,
      [promotionCode, promotionName, pct, NgayBatDau, NgayKetThuc]
    );

    await logAudit(
      req.user.MaNhanVien,
      'ĐỀ XUẤT KHUYẾN MÃI',
      `Gửi đề xuất mã khuyến mãi [${promotionCode}] - Giảm ${pct}% - Chờ Giám đốc phê duyệt.`
    );

    res.status(201).json({
      success: true,
      message: 'Đã gửi đề xuất khuyến mãi, chờ Giám đốc phê duyệt.',
      promotionId: result.lastID
    });
  } catch (err) {
    console.error('Lỗi tạo đề xuất khuyến mãi:', err.message);
    res.status(500).json({ success: false, message: 'Lỗi tạo khuyến mãi.' });
  }
};

const getPendingPromotions = async (req, res) => {
  try {
    const promotions = await all(
      `SELECT * FROM KHUYEN_MAI WHERE TrangThai = 'Chờ duyệt' ORDER BY MaKhuyenMai ASC`
    );
    res.json({ success: true, data: promotions });
  } catch (err) {
    console.error('Lỗi tải khuyến mãi chờ duyệt:', err.message);
    res.status(500).json({ success: false, message: 'Lỗi tải danh sách khuyến mãi chờ duyệt.' });
  }
};

const reviewPromotion = async (req, res) => {
  try {
    const { id } = req.params;
    const { action } = req.body;
    if (!['approve', 'reject'].includes(action)) {
      return res.status(400).json({ success: false, message: 'Thao tác phê duyệt không hợp lệ.' });
    }

    const promotion = await get('SELECT * FROM KHUYEN_MAI WHERE MaKhuyenMai = ?', [id]);
    if (!promotion) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy chương trình khuyến mãi.' });
    }
    if (promotion.TrangThai !== 'Chờ duyệt') {
      return res.status(400).json({ success: false, message: 'Chương trình này không còn ở trạng thái chờ duyệt.' });
    }

    const newStatus = action === 'approve' ? 'Đang hoạt động' : 'Bị từ chối';
    const update = await run(
      `UPDATE KHUYEN_MAI SET TrangThai = ?
       WHERE MaKhuyenMai = ? AND TrangThai = 'Chờ duyệt'`,
      [newStatus, id]
    );
    if (!update.changes) {
      return res.status(409).json({ success: false, message: 'Chương trình đã được xét duyệt bởi người khác.' });
    }
    await logAudit(
      req.user.MaNhanVien,
      action === 'approve' ? 'DUYỆT KHUYẾN MÃI' : 'TỪ CHỐI KHUYẾN MÃI',
      `${action === 'approve' ? 'Phê duyệt' : 'Từ chối'} chương trình [${promotion.MaCode}] theo QD05.`
    );

    res.json({
      success: true,
      message: action === 'approve' ? 'Đã phê duyệt chương trình khuyến mãi.' : 'Đã từ chối chương trình khuyến mãi.'
    });
  } catch (err) {
    console.error('Lỗi xét duyệt chương trình khuyến mãi:', err.message);
    res.status(500).json({ success: false, message: 'Lỗi xét duyệt chương trình khuyến mãi.' });
  }
};

const checkPromotionCode = async (req, res) => {
  try {
    const { code } = req.params;
    const km = await get(
      `SELECT * FROM KHUYEN_MAI 
       WHERE MaCode = ? AND TrangThai = 'Đang hoạt động' 
       AND date(NgayBatDau) <= date('now') AND date(NgayKetThuc) >= date('now')`,
      [code.trim().toUpperCase()]
    );

    if (!km) {
      return res.status(404).json({ success: false, message: 'Mã khuyến mãi không hợp lệ hoặc đã hết hạn.' });
    }

    res.json({ success: true, data: km });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi kiểm tra mã khuyến mãi.' });
  }
};

module.exports = {
  getCustomers,
  getCustomerByPhone,
  createCustomer,
  getPromotions,
  createPromotion,
  getPendingPromotions,
  reviewPromotion,
  checkPromotionCode
};
