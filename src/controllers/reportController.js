const { all, get } = require('../../database/db');
const { logAudit } = require('../middleware/audit');
const { buildRevenueWorkbook } = require('../utils/revenueExcel');

const getDashboardSummary = async (req, res) => {
  try {
    const todayRevenue = await get(`
      SELECT 
        COUNT(MaHoaDon) as SoDonHomNay,
        COALESCE(SUM(TongTien), 0) as DoanhThuHomNay
      FROM HOA_DON
      WHERE date(NgayLap) = date('now')
    `);

    const totalRev = await get(`
      SELECT 
        COUNT(MaHoaDon) as TongSoDon,
        COALESCE(SUM(TongTien), 0) as TongDoanhThu
      FROM HOA_DON
    `);

    const totalCost = await get(`
      SELECT COALESCE(SUM(cthd.SoLuong * sp.GiaNhap), 0) as TongGiaVon
      FROM CHI_TIET_HOA_DON cthd
      JOIN SAN_PHAM sp ON cthd.MaSanPham = sp.MaSanPham
    `);

    const tongDoanhThu = totalRev ? totalRev.TongDoanhThu : 0;
    const tongGiaVon = totalCost ? totalCost.TongGiaVon : 0;
    const loiNhuanGop = tongDoanhThu - tongGiaVon;

    const lowStockCount = await get(`SELECT COUNT(*) as count FROM SAN_PHAM WHERE SoLuongTon <= 5`);

    const codPending = await get(`SELECT COUNT(*) as count, COALESCE(SUM(TienThuHo), 0) as total FROM GIAO_HANG_COD WHERE TrangThai = 'Thành công'`);


    res.json({
      success: true,
      data: {
        doanhThuHomNay: todayRevenue ? todayRevenue.DoanhThuHomNay : 0,
        soDonHomNay: todayRevenue ? todayRevenue.SoDonHomNay : 0,
        tongDoanhThu,
        tongGiaVon,
        loiNhuanGop,
        tongSoDon: totalRev ? totalRev.TongSoDon : 0,
        soSanPhamCanhBaoTon: lowStockCount ? lowStockCount.count : 0,
        soDonCodChoDoiSoat: codPending ? codPending.count : 0,
        tienCodChoDoiSoat: codPending ? codPending.total : 0
      }
    });
  } catch (err) {
    console.error('Lỗi tải báo cáo tổng quan:', err);
    res.status(500).json({ success: false, message: 'Lỗi tải thống kê báo cáo.' });
  }
};

const queryDailyRevenue = async (fromDate, toDate, limit) => {
  const params = [];
  let dateFilter = '';
  if (fromDate) {
    dateFilter += ` AND date(hd.NgayLap) >= date(?)`;
    params.push(fromDate);
  }
  if (toDate) {
    dateFilter += ` AND date(hd.NgayLap) <= date(?)`;
    params.push(toDate);
  }

  const dailyQuery = `
    SELECT d.Ngay, d.SoDonHang, d.DoanhThu, COALESCE(c.GiaVon, 0) as GiaVon
    FROM (
      SELECT date(hd.NgayLap) as Ngay,
             COUNT(hd.MaHoaDon) as SoDonHang,
             COALESCE(SUM(hd.TongTien), 0) as DoanhThu
      FROM HOA_DON hd
      WHERE 1=1 ${dateFilter}
      GROUP BY date(hd.NgayLap)
    ) d
    LEFT JOIN (
      SELECT date(hd.NgayLap) as Ngay,
             SUM(cthd.SoLuong * sp.GiaNhap) as GiaVon
      FROM HOA_DON hd
      JOIN CHI_TIET_HOA_DON cthd ON hd.MaHoaDon = cthd.MaHoaDon
      JOIN SAN_PHAM sp ON cthd.MaSanPham = sp.MaSanPham
      WHERE 1=1 ${dateFilter}
      GROUP BY date(hd.NgayLap)
    ) c ON d.Ngay = c.Ngay
    ORDER BY d.Ngay ASC
    ${limit ? 'LIMIT ' + Number(limit) : ''}
  `;
  const rows = await all(dailyQuery, [...params, ...params]);
  return rows.map(d => ({ ...d, LoiNhuanGop: Math.max(0, d.DoanhThu - d.GiaVon) }));
};

const getRevenueReport = async (req, res) => {
  try {
    const { fromDate, toDate } = req.query;

    const formattedDaily = await queryDailyRevenue(fromDate, toDate, 60);

    if (Number(req.user.MaVaiTro) === 1) {
      return res.json({
        success: true,
        data: { daily: formattedDaily, topProducts: [], lowStockProducts: [] }
      });
    }

    let topQuery = `
      SELECT 
        sp.MaSanPham,
        sp.TenSanPham,
        sp.DonViTinh,
        SUM(cthd.SoLuong) as TongSoLuongBan,
        SUM(cthd.SoLuong * cthd.DonGia) as TongDoanhThuSp
      FROM CHI_TIET_HOA_DON cthd
      JOIN SAN_PHAM sp ON cthd.MaSanPham = sp.MaSanPham
      JOIN HOA_DON hd ON cthd.MaHoaDon = hd.MaHoaDon
      WHERE 1=1
    `;
    const topParams = [];
    if (fromDate) {
      topQuery += ` AND date(hd.NgayLap) >= date(?)`;
      topParams.push(fromDate);
    }
    if (toDate) {
      topQuery += ` AND date(hd.NgayLap) <= date(?)`;
      topParams.push(toDate);
    }
    topQuery += ` GROUP BY sp.MaSanPham, sp.TenSanPham, sp.DonViTinh ORDER BY TongSoLuongBan DESC LIMIT 5`;

    const topProducts = await all(topQuery, topParams);

    const lowStockProducts = await all(`
      SELECT sp.*, dm.TenDanhMuc, th.TenThuongHieu
      FROM SAN_PHAM sp
      JOIN DANH_MUC dm ON sp.MaDanhMuc = dm.MaDanhMuc
      JOIN THUONG_HIEU th ON sp.MaThuongHieu = th.MaThuongHieu
      WHERE sp.SoLuongTon <= 5
      ORDER BY sp.SoLuongTon ASC
    `);

    res.json({
      success: true,
      data: {
        daily: formattedDaily,
        topProducts,
        lowStockProducts
      }
    });
  } catch (err) {
    console.error('Lỗi tạo báo cáo:', err);
    res.status(500).json({ success: false, message: 'Lỗi tải báo cáo doanh thu.' });
  }
};

const exportRevenueExcel = async (req, res) => {
  try {
    const { fromDate, toDate } = req.query;
    const daily = (await queryDailyRevenue(fromDate, toDate)).filter(d => Number(d.DoanhThu) > 0 || Number(d.SoDonHang) > 0);
    if (daily.length === 0) {
      return res.status(404).json({ success: false, message: 'Không có dữ liệu doanh thu trong khoảng thời gian đã chọn để xuất Excel.' });
    }

    const wb = await buildRevenueWorkbook(daily, { fromDate, toDate, nguoiXuat: req.user.HoTen });
    const tenFile = `bao-cao-doanh-thu_${fromDate || 'tat-ca'}_${toDate || 'tat-ca'}.xlsx`;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${tenFile}"; filename*=UTF-8''${encodeURIComponent(tenFile)}`);
    await wb.xlsx.write(res);
    res.end();

    await logAudit(req.user.MaNhanVien, 'XUẤT BÁO CÁO EXCEL', `Xuất Excel doanh thu - lợi nhuận ${fromDate || '...'} đến ${toDate || '...'} (${daily.length} ngày)`);
  } catch (err) {
    console.error('Lỗi xuất Excel báo cáo:', err);
    if (!res.headersSent) res.status(500).json({ success: false, message: 'Lỗi xuất file Excel báo cáo doanh thu.' });
  }
};

module.exports = {
  getDashboardSummary,
  getRevenueReport,
  exportRevenueExcel
};
