const { all, get, run, isColumnWritable } = require('../../database/db');
const { logAudit } = require('../middleware/audit');

const createReceipt = async (req, res) => {
  try {
    const { MaNCC, items, GhiChu } = req.body; // items: array of { MaSanPham, SoLuongNhap, GiaNhap }
    if (!MaNCC || !items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: 'Vui lòng chọn nhà cung cấp và ít nhất 01 sản phẩm nhập.' });
    }

    let tongTienNhap = 0;
    for (const item of items) {
      const sl = Number(item.SoLuongNhap);
      const gia = Number(item.GiaNhap);
      if (sl <= 0 || gia < 0) {
        return res.status(400).json({ success: false, message: 'Số lượng và giá nhập phải hợp lệ.' });
      }
      tongTienNhap += sl * gia;
    }

    const trangThai = 'Đã duyệt';

    const insertReceipt = await run(
      `INSERT INTO NHAP_KHO (NgayNhap, MaNCC, MaNhanVien, TongTienNhap, TrangThaiDuyet, GhiChu)
       VALUES (datetime('now', 'localtime'), ?, ?, ?, ?, ?)`,
      [MaNCC, req.user.MaNhanVien, tongTienNhap, trangThai, GhiChu || null]
    );
    const maPhieuNhap = insertReceipt.lastID;

    for (const item of items) {
      await run(
        `INSERT INTO CHI_TIET_NHAP_KHO (MaPhieuNhap, MaSanPham, SoLuongNhap, GiaNhap)
         VALUES (?, ?, ?, ?)`,
        [maPhieuNhap, item.MaSanPham, item.SoLuongNhap, item.GiaNhap]
      );

      await run(
        `UPDATE SAN_PHAM 
         SET SoLuongTon = SoLuongTon + ?, GiaNhap = ?
         WHERE MaSanPham = ?`,
        [item.SoLuongNhap, item.GiaNhap, item.MaSanPham]
      );
    }

    // Ghi Audit Log
    await logAudit(req.user.MaNhanVien, 'LẬP PHIẾU NHẬP KHO', `Lập phiếu nhập #PN${maPhieuNhap} (${tongTienNhap.toLocaleString('vi-VN')} VNĐ) -> Đã cộng tồn kho`);

    res.status(201).json({
      success: true,
      message: 'Lập phiếu nhập kho thành công và đã cập nhật tồn kho!',
      receiptId: maPhieuNhap,
      trangThaiDuyet: trangThai,
      tongTienNhap
    });
  } catch (err) {
    console.error('Lỗi khi lập phiếu nhập kho:', err);
    res.status(500).json({ success: false, message: 'Lỗi máy chủ khi lập phiếu nhập kho.' });
  }
};

const getReceipts = async (req, res) => {
  try {
    const receipts = await all(
      `SELECT nk.*, ncc.TenNCC, nv.HoTen as TenNhanVien
       FROM NHAP_KHO nk
       JOIN NHA_CUNG_CAP ncc ON nk.MaNCC = ncc.MaNCC
       JOIN NHAN_VIEN nv ON nk.MaNhanVien = nv.MaNhanVien
       ORDER BY nk.MaPhieuNhap DESC`
    );
    res.json({ success: true, data: receipts });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi tải danh sách phiếu nhập kho.' });
  }
};

const getReceiptById = async (req, res) => {
  try {
    const { id } = req.params;
    const receipt = await get(
      `SELECT nk.*, ncc.TenNCC, ncc.SoDienThoai as SdtNCC, ncc.Email as EmailNCC, ncc.DiaChi as DiaChiNCC, nv.HoTen as TenNhanVien
       FROM NHAP_KHO nk
       JOIN NHA_CUNG_CAP ncc ON nk.MaNCC = ncc.MaNCC
       JOIN NHAN_VIEN nv ON nk.MaNhanVien = nv.MaNhanVien
       WHERE nk.MaPhieuNhap = ?`,
      [id]
    );

    if (!receipt) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy phiếu nhập.' });
    }

    const items = await all(
      `SELECT ctnk.*, sp.TenSanPham, sp.DonViTinh, sp.GiaBanLe, sp.SoLuongTon as TonHienTai
       FROM CHI_TIET_NHAP_KHO ctnk
       JOIN SAN_PHAM sp ON ctnk.MaSanPham = sp.MaSanPham
       WHERE ctnk.MaPhieuNhap = ?`,
      [id]
    );

    res.json({ success: true, data: { ...receipt, items } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi tải chi tiết phiếu nhập kho.' });
  }
};

const processStockCheck = async (req, res) => {
  try {
    const { items, GhiChu } = req.body; // items: array of { MaSanPham, SoLuongThucTe }
    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: 'Vui lòng cung cấp danh sách sản phẩm kiểm kê.' });
    }

    let tongChenhLech = 0;
    let tongHeThong = 0;
    const validatedChecks = [];

    const seenProducts = new Set();
    for (const item of items) {
      const sp = await get('SELECT * FROM SAN_PHAM WHERE MaSanPham = ?', [item.MaSanPham]);
      if (!sp) continue;

      if (seenProducts.has(Number(sp.MaSanPham))) {
        return res.status(400).json({ success: false, message: `Sản phẩm "${sp.TenSanPham}" bị nhập trùng trong phiếu kiểm kê.` });
      }
      seenProducts.add(Number(sp.MaSanPham));

      const slThucTe = Number(item.SoLuongThucTe);
      if (!Number.isInteger(slThucTe) || slThucTe < 0) {
        return res.status(400).json({ success: false, message: `Số lượng thực tế của "${sp.TenSanPham}" phải là số nguyên không âm.` });
      }
      const slHeThong = sp.SoLuongTon;
      const chenhLech = slThucTe - slHeThong;

      tongChenhLech += Math.abs(chenhLech);
      tongHeThong += slHeThong;

      validatedChecks.push({
        MaSanPham: sp.MaSanPham,
        TenSanPham: sp.TenSanPham,
        SoLuongHeThong: slHeThong,
        SoLuongThucTe: slThucTe,
        ChenhLech: chenhLech
      });
    }

    const paramLech = await get("SELECT GiaTri FROM THAM_SO WHERE MaThamSo = 'TI_LE_LECH_KHO_DUYET'");
    const maxRatio = paramLech ? parseFloat(paramLech.GiaTri) : 0.02;

    const tyLeLech = tongHeThong > 0 ? (tongChenhLech / tongHeThong) : 0;
    const vuotTiLe = tyLeLech > maxRatio;
    const trangThai = vuotTiLe ? 'Chờ Giám đốc duyệt lệch > 2%' : 'Hoàn tất';

    if (validatedChecks.length === 0) {
      return res.status(400).json({ success: false, message: 'Không có sản phẩm hợp lệ để kiểm kê.' });
    }

    const writeChenhLech = await isColumnWritable('CHI_TIET_KIEM_KE', 'ChenhLech');

    const insertCheck = await run(
      `INSERT INTO KIEM_KE (NgayKiemKe, MaNhanVien, TongChenhLechSL, GhiChu, TrangThai)
       VALUES (datetime('now', 'localtime'), ?, ?, ?, ?)`,
      [req.user.MaNhanVien, tongChenhLech, GhiChu || null, trangThai]
    );
    const maKiemKe = insertCheck.lastID;

    try {
      for (const chk of validatedChecks) {
        if (writeChenhLech) {
          await run(
            `INSERT INTO CHI_TIET_KIEM_KE (MaKiemKe, MaSanPham, SoLuongHeThong, SoLuongThucTe, ChenhLech)
             VALUES (?, ?, ?, ?, ?)`,
            [maKiemKe, chk.MaSanPham, chk.SoLuongHeThong, chk.SoLuongThucTe, chk.ChenhLech]
          );
        } else {
          await run(
            `INSERT INTO CHI_TIET_KIEM_KE (MaKiemKe, MaSanPham, SoLuongHeThong, SoLuongThucTe)
             VALUES (?, ?, ?, ?)`,
            [maKiemKe, chk.MaSanPham, chk.SoLuongHeThong, chk.SoLuongThucTe]
          );
        }
      }

      if (!vuotTiLe) {
        for (const chk of validatedChecks) {
          await run('UPDATE SAN_PHAM SET SoLuongTon = ? WHERE MaSanPham = ?', [chk.SoLuongThucTe, chk.MaSanPham]);
        }
      }
    } catch (detailErr) {
      try { await run('DELETE FROM CHI_TIET_KIEM_KE WHERE MaKiemKe = ?', [maKiemKe]); } catch (e) { }
      try { await run('DELETE FROM KIEM_KE WHERE MaKiemKe = ?', [maKiemKe]); } catch (e) { }
      throw detailErr;
    }

    await logAudit(
      req.user.MaNhanVien,
      'KIỂM KÊ KHO',
      `Phiếu kiểm kê #KK${maKiemKe} - Tổng lệch: ${tongChenhLech} (${(tyLeLech * 100).toFixed(1)}%) - Trạng thái: ${trangThai}`
    );

    res.status(201).json({
      success: true,
      message: vuotTiLe 
        ? `Lệch kho ${(tyLeLech * 100).toFixed(1)}% vượt mức 2% quy định (QD03) -> Đã chuyển phiếu sang Chờ Giám đốc phê duyệt.`
        : 'Kiểm kê kho hoàn tất và đã cập nhật số lượng thực tế vào hệ thống!',
      checkId: maKiemKe,
      trangThai,
      tongChenhLech,
      tyLeLech: (tyLeLech * 100).toFixed(2)
    });
  } catch (err) {
    console.error('Lỗi kiểm kê kho:', err);
    res.status(500).json({ success: false, message: 'Lỗi máy chủ khi xử lý kiểm kê.' });
  }
};

const STOCK_CHECK_PENDING = 'Chờ Giám đốc duyệt lệch > 2%';

const getStockChecks = async (req, res) => {
  try {
    const checks = await all(
      `SELECT kk.*, nv.HoTen as TenNhanVien,
              (SELECT SUM(ct.SoLuongHeThong) FROM CHI_TIET_KIEM_KE ct WHERE ct.MaKiemKe = kk.MaKiemKe) AS TongHeThong,
              (SELECT COUNT(*) FROM CHI_TIET_KIEM_KE ct WHERE ct.MaKiemKe = kk.MaKiemKe AND ct.SoLuongThucTe <> ct.SoLuongHeThong) AS SoSanPhamLech
       FROM KIEM_KE kk
       JOIN NHAN_VIEN nv ON kk.MaNhanVien = nv.MaNhanVien
       ORDER BY kk.MaKiemKe DESC`
    );
    res.json({ success: true, data: checks });
  } catch (err) {
    console.error('Lỗi tải lịch sử kiểm kê:', err);
    res.status(500).json({ success: false, message: 'Lỗi tải lịch sử kiểm kê.' });
  }
};

const getStockCheckById = async (req, res) => {
  try {
    const { id } = req.params;
    const check = await get(
      `SELECT kk.*, nv.HoTen as TenNhanVien
       FROM KIEM_KE kk
       JOIN NHAN_VIEN nv ON kk.MaNhanVien = nv.MaNhanVien
       WHERE kk.MaKiemKe = ?`,
      [id]
    );
    if (!check) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy phiếu kiểm kê.' });
    }

    const items = await all(
      `SELECT ct.MaSanPham, sp.TenSanPham, sp.DonViTinh, sp.SoLuongTon AS TonHienTai,
              ct.SoLuongHeThong, ct.SoLuongThucTe,
              (ct.SoLuongThucTe - ct.SoLuongHeThong) AS ChenhLech
       FROM CHI_TIET_KIEM_KE ct
       JOIN SAN_PHAM sp ON ct.MaSanPham = sp.MaSanPham
       WHERE ct.MaKiemKe = ?
       ORDER BY ct.MaSanPham ASC`,
      [id]
    );

    const tongHeThong = items.reduce((s, i) => s + Number(i.SoLuongHeThong), 0);
    const tongLech = items.reduce((s, i) => s + Math.abs(Number(i.ChenhLech)), 0);
    res.json({
      success: true,
      data: {
        ...check,
        items,
        tongHeThong,
        tyLeLech: tongHeThong > 0 ? Number(((tongLech / tongHeThong) * 100).toFixed(2)) : 0
      }
    });
  } catch (err) {
    console.error('Lỗi tải chi tiết kiểm kê:', err);
    res.status(500).json({ success: false, message: 'Lỗi tải chi tiết phiếu kiểm kê.' });
  }
};

const approveStockCheck = async (req, res) => {
  try {
    const { id } = req.params;
    const { action } = req.body;

    if (Number(req.user.MaVaiTro) !== 1) {
      return res.status(403).json({ success: false, message: 'Chỉ Giám đốc mới có quyền phê duyệt phiếu kiểm kê lệch quá 2% (QD03)!' });
    }
    if (action !== 'approve' && action !== 'reject') {
      return res.status(400).json({ success: false, message: 'Hành động không hợp lệ (approve hoặc reject).' });
    }

    const check = await get('SELECT * FROM KIEM_KE WHERE MaKiemKe = ?', [id]);
    if (!check) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy phiếu kiểm kê.' });
    }
    if (check.TrangThai !== STOCK_CHECK_PENDING) {
      return res.status(400).json({ success: false, message: `Phiếu kiểm kê này đang ở trạng thái "${check.TrangThai}", không thể duyệt.` });
    }

    const newStatus = action === 'approve' ? 'Hoàn tất' : 'Bị từ chối';
    const claimed = await run(
      'UPDATE KIEM_KE SET TrangThai = ? WHERE MaKiemKe = ? AND TrangThai = ?',
      [newStatus, id, STOCK_CHECK_PENDING]
    );
    if (!claimed.changes) {
      return res.status(409).json({ success: false, message: 'Phiếu kiểm kê vừa được xử lý bởi người khác. Vui lòng tải lại danh sách.' });
    }

    if (action === 'reject') {
      await logAudit(req.user.MaNhanVien, 'TỪ CHỐI PHIẾU KIỂM KÊ', `Giám đốc từ chối phiếu kiểm kê #KK${id} - tồn kho giữ nguyên.`);
      return res.json({ success: true, message: 'Đã từ chối phiếu kiểm kê. Tồn kho giữ nguyên.' });
    }

    const details = await all(
      'SELECT MaSanPham, SoLuongHeThong, SoLuongThucTe FROM CHI_TIET_KIEM_KE WHERE MaKiemKe = ?',
      [id]
    );
    let adjusted = 0;
    for (const item of details) {
      const delta = Number(item.SoLuongThucTe) - Number(item.SoLuongHeThong);
      if (delta === 0) continue;
      await run(
        `UPDATE SAN_PHAM
         SET SoLuongTon = CASE WHEN SoLuongTon + ? < 0 THEN 0 ELSE SoLuongTon + ? END
         WHERE MaSanPham = ?`,
        [delta, delta, item.MaSanPham]
      );
      adjusted++;
    }

    await logAudit(
      req.user.MaNhanVien,
      'PHÊ DUYỆT PHIẾU KIỂM KÊ',
      `Giám đốc phê duyệt phiếu kiểm kê #KK${id} - đã cân chỉnh tồn kho ${adjusted} sản phẩm.`
    );
    res.json({ success: true, message: `Đã phê duyệt phiếu kiểm kê và cân chỉnh tồn kho ${adjusted} sản phẩm.`, adjusted });
  } catch (err) {
    console.error('Lỗi duyệt phiếu kiểm kê:', err);
    res.status(500).json({ success: false, message: 'Lỗi khi phê duyệt phiếu kiểm kê.' });
  }
};

const getSuppliers = async (req, res) => {
  try {
    const suppliers = await all('SELECT * FROM NHA_CUNG_CAP ORDER BY MaNCC ASC');
    res.json({ success: true, data: suppliers });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi tải danh sách nhà cung cấp.' });
  }
};

const createSupplier = async (req, res) => {
  try {
    const { TenNCC, SoDienThoai, Email, DiaChi } = req.body;
    if (!TenNCC) return res.status(400).json({ success: false, message: 'Tên NCC không được trống.' });
    const result = await run(
      'INSERT INTO NHA_CUNG_CAP (TenNCC, SoDienThoai, Email, DiaChi) VALUES (?, ?, ?, ?)',
      [TenNCC, SoDienThoai, Email, DiaChi]
    );
    await logAudit(req.user.MaNhanVien, 'THÊM NHÀ CUNG CẤP', `Thêm nhà cung cấp "${TenNCC}" (#NCC${result.lastID})`);
    res.status(201).json({ success: true, message: 'Thêm nhà cung cấp thành công!', supplierId: result.lastID });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi thêm nhà cung cấp.' });
  }
};

const updateSupplier = async (req, res) => {
  try {
    const { id } = req.params;
    const TenNCC = (req.body.TenNCC || '').trim();
    const { SoDienThoai, Email, DiaChi } = req.body;
    if (!TenNCC) return res.status(400).json({ success: false, message: 'Tên NCC không được trống.' });

    const supplier = await get('SELECT MaNCC FROM NHA_CUNG_CAP WHERE MaNCC = ?', [id]);
    if (!supplier) return res.status(404).json({ success: false, message: 'Không tìm thấy nhà cung cấp.' });

    await run(
      'UPDATE NHA_CUNG_CAP SET TenNCC = ?, SoDienThoai = ?, Email = ?, DiaChi = ? WHERE MaNCC = ?',
      [TenNCC, SoDienThoai || null, Email || null, DiaChi || null, id]
    );
    await logAudit(req.user.MaNhanVien, 'SỬA NHÀ CUNG CẤP', `Cập nhật nhà cung cấp #NCC${id} - "${TenNCC}"`);
    res.json({ success: true, message: 'Cập nhật nhà cung cấp thành công!' });
  } catch (err) {
    console.error('Lỗi sửa nhà cung cấp:', err);
    res.status(500).json({ success: false, message: 'Lỗi cập nhật nhà cung cấp.' });
  }
};

const deleteSupplier = async (req, res) => {
  try {
    const { id } = req.params;
    const supplier = await get('SELECT MaNCC, TenNCC FROM NHA_CUNG_CAP WHERE MaNCC = ?', [id]);
    if (!supplier) return res.status(404).json({ success: false, message: 'Không tìm thấy nhà cung cấp.' });

    const used = await get('SELECT COUNT(*) AS soPhieu FROM NHAP_KHO WHERE MaNCC = ?', [id]);
    if (used && Number(used.soPhieu) > 0) {
      return res.status(400).json({
        success: false,
        message: `Không thể xóa: nhà cung cấp "${supplier.TenNCC}" đã có ${used.soPhieu} phiếu nhập kho.`
      });
    }

    await run('DELETE FROM NHA_CUNG_CAP WHERE MaNCC = ?', [id]);
    await logAudit(req.user.MaNhanVien, 'XÓA NHÀ CUNG CẤP', `Xóa nhà cung cấp #NCC${id} - "${supplier.TenNCC}"`);
    res.json({ success: true, message: 'Đã xóa nhà cung cấp.' });
  } catch (err) {
    console.error('Lỗi xóa nhà cung cấp:', err);
    res.status(500).json({ success: false, message: 'Lỗi xóa nhà cung cấp.' });
  }
};

module.exports = {
  createReceipt,
  getReceipts,
  getReceiptById,
  processStockCheck,
  getStockChecks,
  getStockCheckById,
  approveStockCheck,
  getSuppliers,
  createSupplier,
  updateSupplier,
  deleteSupplier
};
