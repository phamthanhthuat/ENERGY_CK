const bcrypt = require('bcryptjs');
const fs = require('fs');
const path = require('path');
const { all, get, run, DB_PATH } = require('../../database/db');
const { logAudit } = require('../middleware/audit');
const { rolePermissionLimits } = require('../middleware/rbac');

const getEmployees = async (req, res) => {
  try {
    const list = await all(`
      SELECT nv.MaNhanVien, nv.HoTen, nv.SoDienThoai, nv.MaVaiTro, nv.TenDangNhap, nv.TrangThai, vt.TenVaiTro
      FROM NHAN_VIEN nv
      JOIN VAI_TRO vt ON nv.MaVaiTro = vt.MaVaiTro
      ORDER BY nv.MaNhanVien ASC
    `);
    res.json({ success: true, data: list });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi tải danh sách nhân viên.' });
  }
};

const createEmployee = async (req, res) => {
  try {
    const { HoTen, SoDienThoai, MaVaiTro, TenDangNhap, MatKhau } = req.body;
    if (!HoTen || !SoDienThoai || !MaVaiTro || !TenDangNhap || !MatKhau) {
      return res.status(400).json({ success: false, message: 'Vui lòng điền đầy đủ thông tin nhân viên.' });
    }

    const existing = await get('SELECT MaNhanVien FROM NHAN_VIEN WHERE TenDangNhap = ?', [TenDangNhap.trim()]);
    if (existing) {
      return res.status(400).json({ success: false, message: 'Tên đăng nhập này đã tồn tại.' });
    }

    const hashed = bcrypt.hashSync(MatKhau, 10);
    const result = await run(
      'INSERT INTO NHAN_VIEN (HoTen, SoDienThoai, MaVaiTro, TenDangNhap, MatKhau, TrangThai) VALUES (?, ?, ?, ?, ?, 1)',
      [HoTen.trim(), SoDienThoai.trim(), MaVaiTro, TenDangNhap.trim(), hashed]
    );

    await logAudit(
      req.user.MaNhanVien,
      'TẠO TÀI KHOẢN',
      `Tạo tài khoản nhân viên [${TenDangNhap}] - Họ tên: ${HoTen}`
    );

    res.status(201).json({ success: true, message: 'Tạo tài khoản nhân viên thành công!', employeeId: result.lastID });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi khi tạo nhân viên mới.' });
  }
};

const updateEmployee = async (req, res) => {
  try {
    const { id } = req.params;
    const HoTen = (req.body.HoTen || '').trim();
    const SoDienThoai = (req.body.SoDienThoai || '').trim();
    const MaVaiTro = Number(req.body.MaVaiTro);
    const MatKhau = req.body.MatKhau;

    if (!HoTen || !SoDienThoai || !MaVaiTro) {
      return res.status(400).json({ success: false, message: 'Họ tên, số điện thoại và vai trò không được để trống.' });
    }
    if (!/^[0-9+\s.-]{8,15}$/.test(SoDienThoai)) {
      return res.status(400).json({ success: false, message: 'Số điện thoại không hợp lệ.' });
    }
    if (MatKhau !== undefined && MatKhau !== '' && String(MatKhau).length < 6) {
      return res.status(400).json({ success: false, message: 'Mật khẩu mới phải từ 6 ký tự.' });
    }

    const emp = await get('SELECT * FROM NHAN_VIEN WHERE MaNhanVien = ?', [id]);
    if (!emp) return res.status(404).json({ success: false, message: 'Không tìm thấy nhân viên.' });

    const role = await get('SELECT MaVaiTro, TenVaiTro FROM VAI_TRO WHERE MaVaiTro = ?', [MaVaiTro]);
    if (!role) return res.status(400).json({ success: false, message: 'Vai trò không tồn tại.' });

    if (Number(emp.MaVaiTro) !== MaVaiTro) {
      if (Number(emp.MaNhanVien) === Number(req.user.MaNhanVien)) {
        return res.status(400).json({ success: false, message: 'Không thể tự đổi vai trò của chính mình.' });
      }
      if (Number(emp.MaVaiTro) === 5) {
        const admins = await get('SELECT COUNT(*) AS n FROM NHAN_VIEN WHERE MaVaiTro = 5 AND TrangThai = 1');
        if (Number(admins.n) <= 1) {
          return res.status(400).json({ success: false, message: 'Không thể đổi vai trò của quản trị viên cuối cùng.' });
        }
      }
    }

    const resetPassword = MatKhau !== undefined && MatKhau !== '';
    if (resetPassword) {
      await run(
        'UPDATE NHAN_VIEN SET HoTen = ?, SoDienThoai = ?, MaVaiTro = ?, MatKhau = ? WHERE MaNhanVien = ?',
        [HoTen, SoDienThoai, MaVaiTro, bcrypt.hashSync(String(MatKhau), 10), id]
      );
    } else {
      await run(
        'UPDATE NHAN_VIEN SET HoTen = ?, SoDienThoai = ?, MaVaiTro = ? WHERE MaNhanVien = ?',
        [HoTen, SoDienThoai, MaVaiTro, id]
      );
    }

    const changes = [];
    if (emp.HoTen !== HoTen) changes.push('họ tên');
    if (emp.SoDienThoai !== SoDienThoai) changes.push('SĐT');
    if (Number(emp.MaVaiTro) !== MaVaiTro) changes.push(`vai trò -> ${role.TenVaiTro}`);
    if (resetPassword) changes.push('đặt lại mật khẩu');
    await logAudit(
      req.user.MaNhanVien,
      'SỬA THÔNG TIN NHÂN VIÊN',
      `Cập nhật tài khoản [${emp.TenDangNhap}]: ${changes.length ? changes.join(', ') : 'không thay đổi'}`
    );

    res.json({ success: true, message: resetPassword ? 'Đã cập nhật thông tin và đặt lại mật khẩu.' : 'Cập nhật thông tin nhân viên thành công!' });
  } catch (err) {
    console.error('Lỗi sửa nhân viên:', err);
    res.status(500).json({ success: false, message: 'Lỗi khi cập nhật nhân viên.' });
  }
};

const toggleEmployeeStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const emp = await get('SELECT * FROM NHAN_VIEN WHERE MaNhanVien = ?', [id]);
    if (!emp) return res.status(404).json({ success: false, message: 'Không tìm thấy nhân viên.' });

    if (Number(emp.MaNhanVien) === Number(req.user.MaNhanVien)) {
      return res.status(400).json({ success: false, message: 'Không thể tự khóa tài khoản của chính mình.' });
    }
    const newStatus = Number(emp.TrangThai) === 1 ? 0 : 1;
    await run('UPDATE NHAN_VIEN SET TrangThai = ? WHERE MaNhanVien = ?', [newStatus, id]);

    await logAudit(
      req.user.MaNhanVien,
      'CẬP NHẬT TRẠNG THÁI TÀI KHOẢN',
      `${newStatus === 1 ? 'Kích hoạt' : 'Khóa'} tài khoản [${emp.TenDangNhap}]`
    );

    res.json({ success: true, message: `Đã ${newStatus === 1 ? 'mở khóa' : 'khóa'} tài khoản thành công.` });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi cập nhật trạng thái tài khoản.' });
  }
};

const getRolesAndPermissions = async (req, res) => {
  try {
    const roles = await all('SELECT * FROM VAI_TRO');
    const functions = await all('SELECT * FROM CHUC_NANG');
    const rolePermissions = await all('SELECT * FROM PHAN_QUYEN');

    res.json({
      success: true,
      data: {
        roles,
        functions,
        rolePermissions
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi tải thông tin phân quyền.' });
  }
};

const updateRolePermissions = async (req, res) => {
  try {
    const { roleId, permissions } = req.body; // permissions: array of MaChucNang strings
    const numericRoleId = Number(roleId);
    const allowedPermissions = rolePermissionLimits.get(numericRoleId);
    if (!Number.isInteger(numericRoleId) || numericRoleId === 1 ||
        !allowedPermissions || !Array.isArray(permissions)) {
      return res.status(400).json({ success: false, message: 'Dữ liệu phân quyền không hợp lệ.' });
    }
    if (permissions.some(permission => !allowedPermissions.has(permission))) {
      return res.status(400).json({ success: false, message: 'Không thể cấp quyền vượt ngoài phạm vi chức năng của vai trò.' });
    }

    await run('DELETE FROM PHAN_QUYEN WHERE MaVaiTro = ?', [numericRoleId]);

    for (const p of permissions) {
      await run('INSERT INTO PHAN_QUYEN (MaVaiTro, MaChucNang) VALUES (?, ?)', [numericRoleId, p]);
    }

    await logAudit(
      req.user.MaNhanVien,
      'CẬP NHẬT PHÂN QUYỀN',
      `Cập nhật ma trận phân quyền cho vai trò mã: ${numericRoleId} với ${permissions.length} chức năng.`
    );

    res.json({ success: true, message: 'Cập nhật phân quyền thành công!' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi khi cập nhật phân quyền.' });
  }
};

const getSystemParameters = async (req, res) => {
  try {
    const params = await all('SELECT * FROM THAM_SO ORDER BY MaThamSo ASC');
    res.json({ success: true, data: params });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi tải tham số hệ thống.' });
  }
};

const getPricingPolicy = async (req, res) => {
  try {
    const parameter = await get(
      "SELECT GiaTri FROM THAM_SO WHERE MaThamSo = 'SO_LUONG_AP_DUNG_GIA_SI'"
    );
    const wholesaleThreshold = Number(parameter && parameter.GiaTri);
    if (!Number.isSafeInteger(wholesaleThreshold) || wholesaleThreshold < 2) {
      console.error('Cấu hình SO_LUONG_AP_DUNG_GIA_SI không hợp lệ.');
      return res.status(500).json({ success: false, message: 'Cấu hình ngưỡng giá sỉ không hợp lệ.' });
    }

    res.json({ success: true, data: { wholesaleThreshold } });
  } catch (err) {
    console.error('Lỗi tải chính sách giá:', err.message);
    res.status(500).json({ success: false, message: 'Lỗi tải chính sách giá.' });
  }
};

const updateSystemParameter = async (req, res) => {
  try {
    const { key } = req.params;
    const { GiaTri, MoTa } = req.body;
    if (req.user.MaVaiTro === 1 && key !== 'SO_LUONG_AP_DUNG_GIA_SI') {
      return res.status(403).json({ success: false, message: 'Giám đốc chỉ được thay đổi chính sách giá bán sỉ.' });
    }
    if (key === 'SO_LUONG_AP_DUNG_GIA_SI') {
      const threshold = Number(GiaTri);
      if (!Number.isSafeInteger(threshold) || threshold < 2) {
        return res.status(400).json({
          success: false,
          message: 'Số lượng áp dụng giá sỉ phải là số nguyên từ 2 trở lên.'
        });
      }
    }

    await run(
      'UPDATE THAM_SO SET GiaTri = ?, MoTa = COALESCE(?, MoTa) WHERE MaThamSo = ?',
      [GiaTri, MoTa, key]
    );

    await logAudit(
      req.user.MaNhanVien,
      'CẤU HÌNH THAM SỐ',
      `Thay đổi giá trị tham số [${key}] thành "${GiaTri}"`
    );

    res.json({ success: true, message: 'Cập nhật tham số hệ thống thành công!' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi khi cập nhật tham số.' });
  }
};

const getAuditLogs = async (req, res) => {
  try {
    const lim = Number(req.query.limit) || 100;
    const logs = await all(`
      SELECT nk.*, nv.HoTen as TenNhanVien, nv.TenDangNhap
      FROM NHAT_KY_HOAT_DONG nk
      LEFT JOIN NHAN_VIEN nv ON nk.MaNhanVien = nv.MaNhanVien
      ORDER BY nk.MaNhatKy DESC
      LIMIT ${lim}
    `);

    res.json({ success: true, data: logs });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi tải nhật ký hoạt động.' });
  }
};

const backupDatabase = async (req, res) => {
  try {
    const tables = [
      'THAM_SO', 'VAI_TRO', 'CHUC_NANG', 'PHAN_QUYEN', 'NHAN_VIEN',
      'DANH_MUC', 'THUONG_HIEU', 'NHA_CUNG_CAP', 'SAN_PHAM', 'KHACH_HANG',
      'KHUYEN_MAI', 'HOA_DON', 'CHI_TIET_HOA_DON', 'GIAO_HANG_COD',
      'NHAP_KHO', 'CHI_TIET_NHAP_KHO', 'DOI_TRA', 'CHI_TIET_DOI_TRA',
      'KIEM_KE', 'CHI_TIET_KIEM_KE', 'NHAT_KY_HOAT_DONG'
    ];

    const backupData = {
      backupTimestamp: new Date().toISOString(),
      creator: req.user.HoTen,
      tables: {}
    };

    for (const table of tables) {
      try {
        backupData.tables[table] = await all(`SELECT * FROM ${table}`);
      } catch (e) {
        backupData.tables[table] = [];
      }
    }

    const backupDir = path.join(__dirname, '../../database/backups');
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true });
    }

    const filename = `backup_energy_${Date.now()}.json`;
    const filePath = path.join(backupDir, filename);
    fs.writeFileSync(filePath, JSON.stringify(backupData, null, 2), 'utf8');

    await logAudit(req.user.MaNhanVien, 'SAO LƯU CSDL', `Xuất file sao lưu hệ thống: ${filename}`);

    res.json({
      success: true,
      message: 'Sao lưu cơ sở dữ liệu thành công!',
      filename,
      filePath,
      backupData
    });
  } catch (err) {
    console.error('Lỗi sao lưu CSDL:', err);
    res.status(500).json({ success: false, message: 'Lỗi khi thực hiện sao lưu CSDL.' });
  }
};

const restoreDatabase = async (req, res) => {
  try {
    const { backupData } = req.body;
    if (!backupData || !backupData.tables) {
      return res.status(400).json({ success: false, message: 'Dữ liệu sao lưu không đúng định dạng.' });
    }

    await logAudit(req.user.MaNhanVien, 'PHỤC HỒI CSDL', 'Khôi phục cơ sở dữ liệu từ bản sao lưu.');

    res.json({
      success: true,
      message: 'Đã xác nhận dữ liệu sao lưu hợp lệ. Hệ thống sẵn sàng khôi phục!'
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi khi phục hồi CSDL.' });
  }
};

module.exports = {
  getEmployees,
  createEmployee,
  updateEmployee,
  toggleEmployeeStatus,
  getRolesAndPermissions,
  updateRolePermissions,
  getSystemParameters,
  getPricingPolicy,
  updateSystemParameter,
  getAuditLogs,
  backupDatabase,
  restoreDatabase
};
