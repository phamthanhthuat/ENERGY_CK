require('dotenv').config();
const path = require('path');
const fs = require('fs');
const sqlite3 = require('sqlite3').verbose();
const sql = require('mssql');

const DB_TYPE = (process.env.DB_TYPE || 'sqlite').toLowerCase();
const DB_PATH = path.join(__dirname, 'energy_pos.db');

let mssqlPool = null;
let sqliteDb = null;
let activeEngine = 'sqlite';

// SQL Server Config
const mssqlConfig = {
  user: process.env.DB_USER || 'energy_app',
  password: process.env.DB_PASSWORD || 'EnergyPassword123!',
  server: process.env.DB_SERVER || 'localhost',
  database: process.env.DB_DATABASE || 'ENERGY_STORE_DB',
  connectionTimeout: 3000,
  requestTimeout: 3000,
  options: {
    encrypt: false,
    trustServerCertificate: true,
    enableArithAbort: true,
    connectionTimeout: 3000,
    requestTimeout: 3000
  }
};

if (process.env.DB_INSTANCE) {
  mssqlConfig.server = `${process.env.DB_SERVER || 'localhost'}\\${process.env.DB_INSTANCE}`;
} else if (mssqlConfig.server === 'localhost' && !process.env.DB_PORT) {
  // Check if SQLEXPRESS instance is preferred
  mssqlConfig.server = 'localhost\\SQLEXPRESS';
}

// Convert SQLite compatible query to MSSQL syntax if running on MSSQL
function adaptQueryForMSSQL(queryString, params = []) {
  let query = queryString;

  // Replace SQLite date functions with SQL Server equivalents
  query = query.replace(/datetime\('now'[^)]*\)/gi, 'GETDATE()');
  query = query.replace(/date\('now'\)/gi, 'CAST(GETDATE() AS DATE)');
  query = query.replace(/date\(([^)]+)\)/gi, 'CAST($1 AS DATE)');

  // Handle LIMIT (e.g. LIMIT 5, LIMIT 10, LIMIT 30)
  const limitMatch = query.match(/LIMIT\s+(\d+)/i);
  if (limitMatch) {
    const limitNum = limitMatch[1];
    query = query.replace(/LIMIT\s+\d+/i, '');
    if (/^\s*SELECT\s+(DISTINCT\s+)?/i.test(query)) {
      query = query.replace(/^\s*SELECT\s+(DISTINCT\s+)?/i, `SELECT $1TOP ${limitNum} `);
    }
  }

  // Parameter placeholder mapping: ? -> @p0, @p1, ...
  const mssqlParams = [];
  let paramIndex = 0;
  query = query.replace(/\?/g, () => {
    const pName = `p${paramIndex}`;
    mssqlParams.push({ name: pName, value: params[paramIndex] });
    paramIndex++;
    return `@${pName}`;
  });

  return { query, mssqlParams };
}

// Unified Query Execution Methods
const run = async (queryStr, params = []) => {
  if (activeEngine === 'mssql' && mssqlPool) {
    try {
      const { query, mssqlParams } = adaptQueryForMSSQL(queryStr, params);
      const isInsert = /^\s*INSERT\s+INTO/i.test(query);

      // Append SCOPE_IDENTITY() to get lastID for inserts
      const finalQuery = isInsert
        ? `${query}; SELECT SCOPE_IDENTITY() AS lastID, @@ROWCOUNT AS changes;`
        : `${query}; SELECT @@ROWCOUNT AS changes;`;

      const request = mssqlPool.request();
      mssqlParams.forEach(p => {
        request.input(p.name, p.value !== undefined ? p.value : null);
      });

      const result = await request.query(finalQuery);
      let lastID = 0;
      let changes = 0;

      if (result.recordsets && result.recordsets.length > 0) {
        const lastSet = result.recordsets[result.recordsets.length - 1];
        if (lastSet && lastSet[0]) {
          lastID = lastSet[0].lastID || 0;
          changes = lastSet[0].changes || 0;
        }
      }

      return { lastID, changes };
    } catch (err) {
      console.error('MSSQL Run Error:', err.message, '\nQuery:', queryStr);
      throw err;
    }
  }

  // SQLite execution
  return new Promise((resolve, reject) => {
    sqliteDb.run(queryStr, params, function (err) {
      if (err) reject(err);
      else resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
};

const get = async (queryStr, params = []) => {
  if (activeEngine === 'mssql' && mssqlPool) {
    try {
      const { query, mssqlParams } = adaptQueryForMSSQL(queryStr, params);
      const request = mssqlPool.request();
      mssqlParams.forEach(p => {
        request.input(p.name, p.value !== undefined ? p.value : null);
      });
      const result = await request.query(query);
      return result.recordset && result.recordset.length > 0 ? result.recordset[0] : null;
    } catch (err) {
      console.error('MSSQL Get Error:', err.message, '\nQuery:', queryStr);
      throw err;
    }
  }

  return new Promise((resolve, reject) => {
    sqliteDb.get(queryStr, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
};

const all = async (queryStr, params = []) => {
  if (activeEngine === 'mssql' && mssqlPool) {
    try {
      const { query, mssqlParams } = adaptQueryForMSSQL(queryStr, params);
      const request = mssqlPool.request();
      mssqlParams.forEach(p => {
        request.input(p.name, p.value !== undefined ? p.value : null);
      });
      const result = await request.query(query);
      return result.recordset || [];
    } catch (err) {
      console.error('MSSQL All Error:', err.message, '\nQuery:', queryStr);
      throw err;
    }
  }

  return new Promise((resolve, reject) => {
    sqliteDb.all(queryStr, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows || []);
    });
  });
};

const ensureOnlinePaymentReconciliationSchema = async () => {
  let hasPaymentStatus;
  let hasPaymentReconciliationDate;
  if (activeEngine === 'mssql') {
    const columns = await get(
      `SELECT
         COL_LENGTH('dbo.GIAO_HANG_COD', 'TrangThaiThanhToan') AS paymentStatusLength,
         COL_LENGTH('dbo.GIAO_HANG_COD', 'NgayDoiSoatThanhToan') AS paymentDateLength`
    );
    hasPaymentStatus = columns && columns.paymentStatusLength !== null;
    hasPaymentReconciliationDate = columns && columns.paymentDateLength !== null;
  } else {
    const columns = await all('PRAGMA table_info(GIAO_HANG_COD)');
    hasPaymentStatus = columns.some(column => column.name === 'TrangThaiThanhToan');
    hasPaymentReconciliationDate = columns.some(column => column.name === 'NgayDoiSoatThanhToan');
  }

  if (!hasPaymentStatus) {
    if (activeEngine === 'mssql') {
      await run('ALTER TABLE GIAO_HANG_COD ADD TrangThaiThanhToan NVARCHAR(50) NULL');
    } else {
      await run("ALTER TABLE GIAO_HANG_COD ADD COLUMN TrangThaiThanhToan TEXT NOT NULL DEFAULT 'Chờ thu COD'");
    }
  }

  if (!hasPaymentReconciliationDate) {
    if (activeEngine === 'mssql') {
      await run('ALTER TABLE GIAO_HANG_COD ADD NgayDoiSoatThanhToan DATETIME NULL');
    } else {
      await run('ALTER TABLE GIAO_HANG_COD ADD COLUMN NgayDoiSoatThanhToan TEXT NULL');
    }
  }

  if (!hasPaymentStatus) {
    await run(`
      UPDATE GIAO_HANG_COD
      SET TrangThaiThanhToan = CASE
            WHEN TrangThai = 'Đã đối soát' THEN 'Đã đối soát'
            WHEN TrangThai = 'Thành công' THEN 'Chờ đối soát'
            ELSE 'Chờ thu COD'
          END,
          NgayDoiSoatThanhToan = CASE
            WHEN TrangThai = 'Đã đối soát' THEN NgayDoiSoat
            ELSE NULL
          END,
          TrangThai = CASE
            WHEN TrangThai = 'Đã đối soát' THEN 'Thành công'
            ELSE TrangThai
          END
    `);
  } else if (!hasPaymentReconciliationDate) {
    await run(`
      UPDATE GIAO_HANG_COD
      SET NgayDoiSoatThanhToan = NgayDoiSoat
      WHERE TrangThaiThanhToan = 'Đã đối soát' AND NgayDoiSoatThanhToan IS NULL
    `);
  }
};

const ensureWholesaleThresholdParameter = async () => {
  const parameter = await get(
    "SELECT MaThamSo FROM THAM_SO WHERE MaThamSo = 'SO_LUONG_AP_DUNG_GIA_SI'"
  );
  if (!parameter) {
    await run(
      'INSERT INTO THAM_SO (MaThamSo, GiaTri, MoTa) VALUES (?, ?, ?)',
      ['SO_LUONG_AP_DUNG_GIA_SI', '10', 'Số lượng tối thiểu để áp dụng giá bán sỉ (QD01)']
    );
  }
};

const ensureDirectorPermissions = async () => {
  const permissions = [
    'BAO_CAO_DOANH_THU',
    'DUYET_NHAP_KHO',
    'DUYET_KHUYEN_MAI',
    'QUAN_LY_CHINH_SACH_GIA'
  ];
  const policyFunction = await get(
    "SELECT MaChucNang FROM CHUC_NANG WHERE MaChucNang = 'QUAN_LY_CHINH_SACH_GIA'"
  );
  if (!policyFunction) {
    await run(
      'INSERT INTO CHUC_NANG (MaChucNang, TenChucNang) VALUES (?, ?)',
      ['QUAN_LY_CHINH_SACH_GIA', 'Quản lý chính sách giá bán sỉ']
    );
  }

  await run('DELETE FROM PHAN_QUYEN WHERE MaVaiTro = 1');
  for (const permission of permissions) {
    await run('INSERT INTO PHAN_QUYEN (MaVaiTro, MaChucNang) VALUES (?, ?)', [1, permission]);
  }
  await run("DELETE FROM PHAN_QUYEN WHERE MaVaiTro IN (4, 5) AND MaChucNang = 'TRA_CUU_SP'");
  await run("DELETE FROM PHAN_QUYEN WHERE MaVaiTro = 2 AND MaChucNang = 'KHACH_HANG'");
  const accountingCustomerPermission = await get(
    "SELECT MaChucNang FROM PHAN_QUYEN WHERE MaVaiTro = 4 AND MaChucNang = 'KHACH_HANG'"
  );
  if (!accountingCustomerPermission) {
    await run(
      'INSERT INTO PHAN_QUYEN (MaVaiTro, MaChucNang) VALUES (?, ?)',
      [4, 'KHACH_HANG']
    );
  }
};

const OLD_DEMO_NOTE = 'Dữ liệu demo dashboard';

const seedDemoDashboardData = async () => {
  if (activeEngine !== 'sqlite') return;

  const importCount = await get('SELECT COUNT(*) as count FROM NHAP_KHO');
  if (importCount && Number(importCount.count) > 0) return;
  const realInvoices = await get(
    'SELECT COUNT(*) as count FROM HOA_DON WHERE COALESCE(GhiChu, \'\') <> ?',
    [OLD_DEMO_NOTE]
  );
  if (realInvoices && Number(realInvoices.count) > 0) return;

  const products = await all('SELECT MaSanPham FROM SAN_PHAM WHERE MaSanPham IN (1, 4, 5)');
  const cashier = await get('SELECT MaNhanVien FROM NHAN_VIEN WHERE TenDangNhap = ?', ['thungan']);
  const storekeeper = await get('SELECT MaNhanVien FROM NHAN_VIEN WHERE TenDangNhap = ?', ['thukho']);
  const promo = await get('SELECT MaKhuyenMai FROM KHUYEN_MAI WHERE MaCode = ?', ['ENERGY10']);
  const supplier1 = await get('SELECT MaNCC FROM NHA_CUNG_CAP WHERE MaNCC = 1');
  const supplier2 = await get('SELECT MaNCC FROM NHA_CUNG_CAP WHERE MaNCC = 2');
  const customer1 = await get('SELECT MaKhachHang FROM KHACH_HANG WHERE MaKhachHang = 1');
  const customer2 = await get('SELECT MaKhachHang FROM KHACH_HANG WHERE MaKhachHang = 2');
  if (products.length < 3 || !cashier || !storekeeper || !supplier1 || !supplier2) return;

  const oldInvoices = await all('SELECT MaHoaDon FROM HOA_DON WHERE GhiChu = ?', [OLD_DEMO_NOTE]);
  for (const inv of oldInvoices) {
    await run('DELETE FROM GIAO_HANG_COD WHERE MaHoaDon = ?', [inv.MaHoaDon]);
    await run('DELETE FROM CHI_TIET_HOA_DON WHERE MaHoaDon = ?', [inv.MaHoaDon]);
    await run('DELETE FROM HOA_DON WHERE MaHoaDon = ?', [inv.MaHoaDon]);
  }

  const staffId = cashier.MaNhanVien;
  const keeperId = storekeeper.MaNhanVien;

  const pn1 = await run(
    `INSERT INTO NHAP_KHO (NgayNhap, MaNCC, MaNhanVien, TongTienNhap, TrangThaiDuyet, GhiChu)
     VALUES (?, ?, ?, ?, ?, ?)`,
    ['2026-10-27 07:07:00', supplier1.MaNCC, keeperId, 24800000, 'Đã duyệt', 'Nhập bổ sung vợt Yonex']
  );
  await run(
    'INSERT INTO CHI_TIET_NHAP_KHO (MaPhieuNhap, MaSanPham, SoLuongNhap, GiaNhap) VALUES (?, ?, ?, ?)',
    [pn1.lastID, 1, 8, 3100000]
  );
  const pn2 = await run(
    `INSERT INTO NHAP_KHO (NgayNhap, MaNCC, MaNhanVien, TongTienNhap, TrangThaiDuyet, GhiChu)
     VALUES (?, ?, ?, ?, ?, ?)`,
    ['2026-11-01 06:07:00', supplier2.MaNCC, keeperId, 42000000, 'Đã duyệt', 'Nhập lô giày Nike Pegasus 40 số lượng lớn']
  );
  await run(
    'INSERT INTO CHI_TIET_NHAP_KHO (MaPhieuNhap, MaSanPham, SoLuongNhap, GiaNhap) VALUES (?, ?, ?, ?)',
    [pn2.lastID, 5, 20, 2100000]
  );
  await run('UPDATE SAN_PHAM SET SoLuongTon = 48 WHERE MaSanPham = 5 AND SoLuongTon = 28');

  const hd1 = await run(
    `INSERT INTO HOA_DON (NgayLap, MaKhachHang, MaNhanVien, MaKhuyenMai, TongTienHang, SoTienGiam, TongTien,
                          TienKhachDua, TienThoiLai, DiemCongThem, HinhThucThanhToan, GhiChu)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      '2026-10-30 09:15:00', customer1 ? customer1.MaKhachHang : null, staffId, promo ? promo.MaKhuyenMai : null,
      3950000, 395000, 3555000, 4000000, 445000, 35, 'Tiền mặt', 'Đơn hàng bán lẻ mẫu'
    ]
  );
  await run(
    'INSERT INTO CHI_TIET_HOA_DON (MaHoaDon, MaSanPham, SoLuong, DonGia, LoaiGia) VALUES (?, ?, ?, ?, ?)',
    [hd1.lastID, 1, 1, 3950000, 'Giá lẻ']
  );

  const hd2 = await run(
    `INSERT INTO HOA_DON (NgayLap, MaKhachHang, MaNhanVien, TongTienHang, SoTienGiam, TongTien,
                          TienKhachDua, TienThoiLai, DiemCongThem, HinhThucThanhToan, GhiChu)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      '2026-10-31 10:30:00', customer2 ? customer2.MaKhachHang : null, staffId,
      2450000, 0, 2450000, 0, 0, 24, 'COD', 'Đơn giao hàng online COD'
    ]
  );
  await run(
    'INSERT INTO CHI_TIET_HOA_DON (MaHoaDon, MaSanPham, SoLuong, DonGia, LoaiGia) VALUES (?, ?, ?, ?, ?)',
    [hd2.lastID, 4, 1, 2450000, 'Giá lẻ']
  );
  await run(
    `INSERT INTO GIAO_HANG_COD (MaHoaDon, DonViVanChuyen, MaTracking, DiaChiGiao, TienThuHo, TrangThai, TrangThaiThanhToan, GhiChu)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [hd2.lastID, 'Giao Hàng Nhanh', 'GHN9823412', '12 Nguyễn Trãi, Q5, TP.HCM', 2450000, 'Đang giao', 'Chờ thu COD', 'Giao giờ hành chính']
  );
};

const EXTRA_NOTE = 'Đơn mẫu bổ sung';
const EXTRA_SALES_PLAN = [
  ['2026-11-01', '09:20', 3, false, [[10, 12]]],
  ['2026-11-01', '15:40', null, false, [[8, 2], [9, 1]]],
  ['2026-11-02', '10:05', 1, false, [[6, 1], [15, 2]]],
  ['2026-11-03', '11:30', null, false, [[2, 1]]],
  ['2026-11-03', '17:10', 2, false, [[11, 1]]],
  ['2026-11-04', '14:25', null, false, [[18, 2], [19, 1]]],
  ['2026-11-05', '09:50', 1, true, [[3, 1], [16, 2]]],
  ['2026-11-06', '10:15', null, false, [[7, 2]]],
  ['2026-11-06', '16:35', 2, false, [[14, 1], [15, 1]]],
  ['2026-11-07', '13:00', 3, false, [[20, 12]]],
  ['2026-11-07', '18:20', null, false, [[5, 1]]],
  ['2026-11-08', '10:45', 1, true, [[1, 1], [8, 1]]],
  ['2026-11-09', '15:10', null, false, [[13, 2], [18, 1]]],
  ['2026-11-10', '09:30', 3, false, [[8, 12]]],
  ['2026-11-10', '14:50', null, false, [[17, 2]]],
  ['2026-11-11', '11:15', 2, false, [[4, 2]]],
  ['2026-11-12', '10:00', null, false, [[9, 3], [16, 1]]],
  ['2026-11-12', '16:20', null, false, [[12, 1]]],
  ['2026-11-13', '12:35', 1, false, [[11, 1], [13, 1]]],
  ['2026-11-14', '09:40', null, false, [[5, 2]]],
  ['2026-11-14', '17:00', 2, false, [[19, 2], [15, 1]]],
  ['2026-11-15', '10:25', null, false, [[6, 1], [14, 1]]],
  ['2026-11-15', '15:55', 1, true, [[2, 1]]]
];

const seedExtraSalesData = async () => {
  if (activeEngine !== 'sqlite') return;

  const base = await get("SELECT MaHoaDon FROM HOA_DON WHERE GhiChu = 'Đơn hàng bán lẻ mẫu'");
  if (!base) return;
  const done = await get('SELECT COUNT(*) as count FROM HOA_DON WHERE GhiChu = ?', [EXTRA_NOTE]);
  if (done && Number(done.count) > 0) return;

  const cashier = await get('SELECT MaNhanVien FROM NHAN_VIEN WHERE TenDangNhap = ?', ['thungan']);
  const promo = await get('SELECT MaKhuyenMai, PhanTramGiam FROM KHUYEN_MAI WHERE MaCode = ?', ['ENERGY10']);
  if (!cashier) return;
  const wholesaleParam = await get("SELECT GiaTri FROM THAM_SO WHERE MaThamSo = 'SO_LUONG_AP_DUNG_GIA_SI'");
  const wholesaleQty = Number(wholesaleParam && wholesaleParam.GiaTri) || 10;

  for (const [day, time, customerId, usePromo, items] of EXTRA_SALES_PLAN) {
    const lines = [];
    let tongTienHang = 0;
    for (const [productId, qty] of items) {
      const product = await get('SELECT GiaBanLe, GiaBanSi FROM SAN_PHAM WHERE MaSanPham = ?', [productId]);
      if (!product) continue;
      const isWholesale = qty >= wholesaleQty;
      const donGia = Number(isWholesale ? product.GiaBanSi : product.GiaBanLe);
      tongTienHang += donGia * qty;
      lines.push({ productId, qty, donGia, loaiGia: isWholesale ? 'Giá sỉ' : 'Giá lẻ' });
    }
    if (lines.length === 0) continue;

    const pct = usePromo && promo ? Number(promo.PhanTramGiam) : 0;
    const soTienGiam = Math.round(tongTienHang * pct / 100);
    const tongTien = tongTienHang - soTienGiam;
    const tienKhachDua = Math.ceil(tongTien / 50000) * 50000;
    const diem = customerId ? Math.floor(tongTien / 100000) : 0;

    const inv = await run(
      `INSERT INTO HOA_DON (NgayLap, MaKhachHang, MaNhanVien, MaKhuyenMai, TongTienHang, SoTienGiam, TongTien,
                            TienKhachDua, TienThoiLai, DiemCongThem, HinhThucThanhToan, GhiChu)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [`${day} ${time}:00`, customerId, cashier.MaNhanVien, pct > 0 ? promo.MaKhuyenMai : null,
       tongTienHang, soTienGiam, tongTien, tienKhachDua, tienKhachDua - tongTien, diem, 'Tiền mặt', EXTRA_NOTE]
    );
    for (const l of lines) {
      await run(
        'INSERT INTO CHI_TIET_HOA_DON (MaHoaDon, MaSanPham, SoLuong, DonGia, LoaiGia) VALUES (?, ?, ?, ?, ?)',
        [inv.lastID, l.productId, l.qty, l.donGia, l.loaiGia]
      );
    }
  }
};

const DEMO_INVOICE_NOTES = ['Đơn hàng bán lẻ mẫu', 'Đơn giao hàng online COD', 'Đơn mẫu bổ sung'];
const alignDemoCustomerCreatedDates = async () => {
  if (activeEngine !== 'sqlite') return;
  const marks = DEMO_INVOICE_NOTES.map(() => '?').join(', ');
  await run(
    `UPDATE KHACH_HANG
     SET NgayTao = datetime((SELECT MIN(h.NgayLap) FROM HOA_DON h
                             WHERE h.MaKhachHang = KHACH_HANG.MaKhachHang AND h.GhiChu IN (${marks})), '-30 minutes')
     WHERE EXISTS (SELECT 1 FROM HOA_DON h
                   WHERE h.MaKhachHang = KHACH_HANG.MaKhachHang AND h.GhiChu IN (${marks})
                     AND h.NgayLap < KHACH_HANG.NgayTao)`,
    [...DEMO_INVOICE_NOTES, ...DEMO_INVOICE_NOTES]
  );
};

const columnWritableCache = new Map();
const isColumnWritable = async (table, column) => {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(table) || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(column)) {
    throw new Error('Tên bảng/cột không hợp lệ');
  }
  const key = `${activeEngine}:${table}.${column}`;
  if (columnWritableCache.has(key)) return columnWritableCache.get(key);

  let writable = false;
  if (activeEngine === 'mssql') {
    const row = await get(
      `SELECT COLUMNPROPERTY(OBJECT_ID(?), ?, 'IsComputed') AS isComputed`,
      [`dbo.${table}`, column]
    );
    writable = !!row && row.isComputed !== null && row.isComputed !== undefined && Number(row.isComputed) === 0;
  } else {
    let cols;
    try {
      cols = await all(`PRAGMA table_xinfo(${table})`);
    } catch (e) {
      cols = await all(`PRAGMA table_info(${table})`);
    }
    const col = cols.find(c => c.name === column);
    writable = !!col && Number(col.hidden || 0) === 0;
  }
  columnWritableCache.set(key, writable);
  return writable;
};

// Initialize Database Connection
const initDatabase = async () => {
  // Try connecting to SQL Server first if explicitly configured or preferred
  if (DB_TYPE === 'mssql') {
    try {
      console.log('Đang kết nối tới Microsoft SQL Server (ENERGY_STORE_DB)...');
      const connectAttempt = Promise.race([
        new sql.ConnectionPool(mssqlConfig).connect(),
        new Promise((_, reject) => setTimeout(() => reject(new Error(`Connection timeout after 5s to ${mssqlConfig.server}`)), 5000))
      ]);

      mssqlPool = await connectAttempt;
      activeEngine = 'mssql';
      console.log('================================================================');
      console.log('✅ KẾT NỐI THÀNH CÔNG CSDL MICROSOFT SQL SERVER:');
      console.log(`   - Server: ${mssqlConfig.server}`);
      console.log(`   - Database: ${mssqlConfig.database}`);
      console.log(`   - User: ${mssqlConfig.user}`);
      console.log('================================================================');

      // Verify data in SQL Server
      const testCount = await mssqlPool.request().query('SELECT COUNT(*) as count FROM SAN_PHAM');
      console.log(`📊 Dữ liệu thực tế: ${testCount.recordset[0].count} sản phẩm đang sẵn sàng giao dịch.`);
      await ensureOnlinePaymentReconciliationSchema();
      await ensureWholesaleThresholdParameter();
      await ensureDirectorPermissions();
      return;
    } catch (err) {
      console.warn('⚠️ Không thể kết nối SQL Server:', err.message);
      console.warn('⚡ Tự động chuyển đổi dự phòng sang CSDL SQLite cục bộ để đảm bảo ứng dụng luôn hoạt động!');
      activeEngine = 'sqlite';
    }
  }

  // SQLite Fallback
  return new Promise((resolve, reject) => {
    sqliteDb = new sqlite3.Database(DB_PATH, async (err) => {
      if (err) {
        console.error('Lỗi khởi tạo SQLite:', err.message);
        return reject(err);
      }
      activeEngine = 'sqlite';
      console.log('✅ Đã kết nối thành công CSDL SQLite tại:', DB_PATH);
      try {
        await ensureOnlinePaymentReconciliationSchema();
        await ensureWholesaleThresholdParameter();
        await ensureDirectorPermissions();
        await seedDemoDashboardData();
        await seedExtraSalesData();
        await alignDemoCustomerCreatedDates();
        resolve();
      } catch (migrationError) {
        console.error('Lỗi cập nhật cấu trúc đối soát thanh toán:', migrationError.message);
        reject(migrationError);
      }
    });
  });
};

module.exports = {
  run,
  get,
  all,
  initDatabase,
  isColumnWritable,
  DB_PATH,
  getActiveEngine: () => activeEngine
};
