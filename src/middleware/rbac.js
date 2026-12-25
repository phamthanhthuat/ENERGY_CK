const { all } = require('../../database/db');

const rolePermissionLimits = new Map([
  [1, new Set([
    'BAO_CAO_DOANH_THU',
    'DUYET_NHAP_KHO',
    'DUYET_KHUYEN_MAI',
    'QUAN_LY_CHINH_SACH_GIA'
  ])],
  [2, new Set(['BAN_HANG', 'DOI_TRA', 'TRA_CUU_SP'])],
  [3, new Set(['QUAN_LY_KHO', 'NHAP_KHO', 'KIEM_KE', 'TRA_CUU_SP', 'BAO_CAO_TON_KHO'])],
  [4, new Set(['DOI_SOAT_COD', 'BAO_CAO_DOANH_THU', 'KHACH_HANG'])],
  [5, new Set(['QUAN_TRI_HE_THONG', 'AUDIT_LOG', 'BACKUP_RESTORE'])]
]);

const getEffectivePermissions = async (roleId) => {
  const allowed = rolePermissionLimits.get(Number(roleId));
  if (!allowed) return new Set();

  const assigned = await all(
    'SELECT MaChucNang FROM PHAN_QUYEN WHERE MaVaiTro = ?',
    [roleId]
  );
  return new Set(assigned.map(permission => permission.MaChucNang).filter(permission => allowed.has(permission)));
};

const authorize = (requiredPermission) => {
  return async (req, res, next) => {
    try {
      if (!req.user) {
        return res.status(401).json({ success: false, message: 'Chưa xác thực người dùng.' });
      }

      const permissions = await getEffectivePermissions(req.user.MaVaiTro);
      if (!permissions.has(requiredPermission)) {
        return res.status(403).json({
          success: false,
          message: `Bạn không có quyền thực hiện chức năng: [${requiredPermission}].`
        });
      }

      next();
    } catch (err) {
      console.error('Lỗi kiểm tra quyền RBAC:', err);
      res.status(500).json({ success: false, message: 'Lỗi kiểm tra quyền hệ thống.' });
    }
  };
};

const authorizeAny = (...requiredPermissions) => async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Chưa xác thực người dùng.' });
    }

    const permissions = await getEffectivePermissions(req.user.MaVaiTro);

    if (requiredPermissions.some(permission => permissions.has(permission))) return next();
    return res.status(403).json({
      success: false,
      message: `Bạn không có quyền thực hiện chức năng: [${requiredPermissions.join(' hoặc ')}].`
    });
  } catch (err) {
    console.error('Lỗi kiểm tra quyền RBAC:', err);
    return res.status(500).json({ success: false, message: 'Lỗi kiểm tra quyền hệ thống.' });
  }
};

module.exports = { authorize, authorizeAny, rolePermissionLimits };
