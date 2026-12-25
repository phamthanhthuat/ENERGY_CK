const fs = require('fs');
const path = require('path');
const { all, get, run } = require('../../database/db');
const { logAudit } = require('../middleware/audit');

const getProducts = async (req, res) => {
  try {
    const { keyword, categoryId, brandId, lowStock } = req.query;
    let query = `
      SELECT sp.*, dm.TenDanhMuc, th.TenThuongHieu
      FROM SAN_PHAM sp
      JOIN DANH_MUC dm ON sp.MaDanhMuc = dm.MaDanhMuc
      JOIN THUONG_HIEU th ON sp.MaThuongHieu = th.MaThuongHieu
      WHERE 1=1
    `;
    const params = [];

    if (keyword) {
      query += ` AND (sp.TenSanPham LIKE ? OR sp.MaSanPham = ?)`;
      params.push(`%${keyword}%`, keyword);
    }
    if (categoryId) {
      query += ` AND sp.MaDanhMuc = ?`;
      params.push(categoryId);
    }
    if (brandId) {
      query += ` AND sp.MaThuongHieu = ?`;
      params.push(brandId);
    }
    if (lowStock === 'true') {
      query += ` AND sp.SoLuongTon <= 5`;
    }

    query += ` ORDER BY sp.MaSanPham ASC`;
    const products = await all(query, params);
    const data = Number(req.user.MaVaiTro) === 2
      ? products.map(({ GiaNhap, ...product }) => product)
      : products;
    res.json({ success: true, data });
  } catch (err) {
    console.error('Lỗi lấy danh sách sản phẩm:', err);
    res.status(500).json({ success: false, message: 'Lỗi tải danh sách sản phẩm.' });
  }
};

const getProductById = async (req, res) => {
  try {
    const { id } = req.params;
    const product = await get(
      `SELECT sp.*, dm.TenDanhMuc, th.TenThuongHieu
       FROM SAN_PHAM sp
       JOIN DANH_MUC dm ON sp.MaDanhMuc = dm.MaDanhMuc
       JOIN THUONG_HIEU th ON sp.MaThuongHieu = th.MaThuongHieu
       WHERE sp.MaSanPham = ?`,
      [id]
    );

    if (!product) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy sản phẩm.' });
    }
    if (Number(req.user.MaVaiTro) === 2) delete product.GiaNhap;
    res.json({ success: true, data: product });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi lấy thông tin sản phẩm.' });
  }
};

const createProduct = async (req, res) => {
  try {
    const { TenSanPham, MaDanhMuc, MaThuongHieu, GiaNhap, GiaBanLe, GiaBanSi, SoLuongTon, DonViTinh, HinhAnh } = req.body;
    if (!TenSanPham || !MaDanhMuc || !MaThuongHieu) {
      return res.status(400).json({ success: false, message: 'Vui lòng cung cấp đủ thông tin sản phẩm bắt buộc.' });
    }

    const result = await run(
      `INSERT INTO SAN_PHAM (TenSanPham, MaDanhMuc, MaThuongHieu, GiaNhap, GiaBanLe, GiaBanSi, SoLuongTon, DonViTinh, HinhAnh)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        TenSanPham,
        MaDanhMuc,
        MaThuongHieu,
        Number(GiaNhap) || 0,
        Number(GiaBanLe) || 0,
        Number(GiaBanSi) || 0,
        Number(SoLuongTon) || 0,
        DonViTinh || 'Cái',
        HinhAnh || null
      ]
    );

    await logAudit(
      req.user.MaNhanVien,
      'THÊM SẢN PHẨM',
      `Thêm sản phẩm mới [${TenSanPham}] - Mã: ${result.lastID}`
    );

    res.status(201).json({
      success: true,
      message: 'Thêm sản phẩm mới thành công!',
      productId: result.lastID
    });
  } catch (err) {
    console.error('Lỗi thêm sản phẩm:', err);
    res.status(500).json({ success: false, message: 'Lỗi khi thêm sản phẩm mới.' });
  }
};

const updateProduct = async (req, res) => {
  try {
    const { id } = req.params;
    const { TenSanPham, MaDanhMuc, MaThuongHieu, GiaNhap, GiaBanLe, GiaBanSi, SoLuongTon, DonViTinh, HinhAnh } = req.body;

    await run(
      `UPDATE SAN_PHAM 
       SET TenSanPham = ?, MaDanhMuc = ?, MaThuongHieu = ?, GiaNhap = ?, GiaBanLe = ?, GiaBanSi = ?, SoLuongTon = ?, DonViTinh = ?, HinhAnh = ?
       WHERE MaSanPham = ?`,
      [
        TenSanPham,
        MaDanhMuc,
        MaThuongHieu,
        Number(GiaNhap) || 0,
        Number(GiaBanLe) || 0,
        Number(GiaBanSi) || 0,
        Number(SoLuongTon) || 0,
        DonViTinh || 'Cái',
        HinhAnh || null,
        id
      ]
    );

    await logAudit(
      req.user.MaNhanVien,
      'SỬA SẢN PHẨM',
      `Cập nhật thông tin sản phẩm [${TenSanPham}] - Mã: ${id}`
    );

    res.json({ success: true, message: 'Cập nhật sản phẩm thành công!' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi khi cập nhật sản phẩm.' });
  }
};

const deleteProduct = async (req, res) => {
  try {
    const { id } = req.params;
    const product = await get('SELECT TenSanPham FROM SAN_PHAM WHERE MaSanPham = ?', [id]);
    if (!product) {
      return res.status(404).json({ success: false, message: 'Sản phẩm không tồn tại.' });
    }

    // Check if product is referenced in invoice details
    const inInvoice = await get('SELECT COUNT(*) as cnt FROM CHI_TIET_HOA_DON WHERE MaSanPham = ?', [id]);
    if (inInvoice && inInvoice.cnt > 0) {
      return res.status(400).json({
        success: false,
        message: 'Không thể xóa sản phẩm đã có phát sinh hóa đơn bán hàng!'
      });
    }

    await run('DELETE FROM SAN_PHAM WHERE MaSanPham = ?', [id]);
    await logAudit(req.user.MaNhanVien, 'XÓA SẢN PHẨM', `Xóa sản phẩm [${product.TenSanPham}] - Mã: ${id}`);

    res.json({ success: true, message: 'Đã xóa sản phẩm thành công!' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi khi xóa sản phẩm.' });
  }
};

// Categories & Brands
const getCategories = async (req, res) => {
  try {
    const categories = await all('SELECT * FROM DANH_MUC ORDER BY MaDanhMuc ASC');
    res.json({ success: true, data: categories });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi tải danh mục.' });
  }
};

const createCategory = async (req, res) => {
  try {
    const { TenDanhMuc } = req.body;
    if (!TenDanhMuc) return res.status(400).json({ success: false, message: 'Tên danh mục không được trống.' });
    const result = await run('INSERT INTO DANH_MUC (TenDanhMuc) VALUES (?)', [TenDanhMuc]);
    res.status(201).json({ success: true, message: 'Thêm danh mục thành công!', categoryId: result.lastID });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi thêm danh mục.' });
  }
};

const getBrands = async (req, res) => {
  try {
    const brands = await all('SELECT * FROM THUONG_HIEU ORDER BY MaThuongHieu ASC');
    res.json({ success: true, data: brands });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi tải thương hiệu.' });
  }
};

const createBrand = async (req, res) => {
  try {
    const { TenThuongHieu } = req.body;
    if (!TenThuongHieu) return res.status(400).json({ success: false, message: 'Tên thương hiệu không được trống.' });
    const result = await run('INSERT INTO THUONG_HIEU (TenThuongHieu) VALUES (?)', [TenThuongHieu]);
    res.status(201).json({ success: true, message: 'Thêm thương hiệu thành công!', brandId: result.lastID });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lỗi thêm thương hiệu.' });
  }
};


const updateCategory = async (req, res) => {
  try {
    const { TenDanhMuc } = req.body;
    if (!TenDanhMuc || !TenDanhMuc.trim()) return res.status(400).json({ success: false, message: 'Tên danh mục không được trống.' });
    await run('UPDATE DANH_MUC SET TenDanhMuc = ? WHERE MaDanhMuc = ?', [TenDanhMuc.trim(), req.params.id]);
    await logAudit(req.user.MaNhanVien, 'SỬA DANH MỤC', `Đổi tên danh mục #${req.params.id} thành [${TenDanhMuc.trim()}]`);
    res.json({ success: true, message: 'Cập nhật danh mục thành công!' });
  } catch (err) { res.status(500).json({ success: false, message: 'Lỗi cập nhật danh mục.' }); }
};

const deleteCategory = async (req, res) => {
  try {
    const used = await get('SELECT COUNT(*) as cnt FROM SAN_PHAM WHERE MaDanhMuc = ?', [req.params.id]);
    if (used && used.cnt > 0) return res.status(400).json({ success: false, message: `Không thể xóa: còn ${used.cnt} sản phẩm thuộc danh mục này.` });
    await run('DELETE FROM DANH_MUC WHERE MaDanhMuc = ?', [req.params.id]);
    await logAudit(req.user.MaNhanVien, 'XÓA DANH MỤC', `Xóa danh mục #${req.params.id}`);
    res.json({ success: true, message: 'Đã xóa danh mục!' });
  } catch (err) { res.status(500).json({ success: false, message: 'Lỗi xóa danh mục.' }); }
};

const updateBrand = async (req, res) => {
  try {
    const { TenThuongHieu } = req.body;
    if (!TenThuongHieu || !TenThuongHieu.trim()) return res.status(400).json({ success: false, message: 'Tên thương hiệu không được trống.' });
    await run('UPDATE THUONG_HIEU SET TenThuongHieu = ? WHERE MaThuongHieu = ?', [TenThuongHieu.trim(), req.params.id]);
    await logAudit(req.user.MaNhanVien, 'SỬA THƯƠNG HIỆU', `Đổi tên thương hiệu #${req.params.id} thành [${TenThuongHieu.trim()}]`);
    res.json({ success: true, message: 'Cập nhật thương hiệu thành công!' });
  } catch (err) { res.status(500).json({ success: false, message: 'Lỗi cập nhật thương hiệu.' }); }
};

const deleteBrand = async (req, res) => {
  try {
    const used = await get('SELECT COUNT(*) as cnt FROM SAN_PHAM WHERE MaThuongHieu = ?', [req.params.id]);
    if (used && used.cnt > 0) return res.status(400).json({ success: false, message: `Không thể xóa: còn ${used.cnt} sản phẩm thuộc thương hiệu này.` });
    await run('DELETE FROM THUONG_HIEU WHERE MaThuongHieu = ?', [req.params.id]);
    await logAudit(req.user.MaNhanVien, 'XÓA THƯƠNG HIỆU', `Xóa thương hiệu #${req.params.id}`);
    res.json({ success: true, message: 'Đã xóa thương hiệu!' });
  } catch (err) { res.status(500).json({ success: false, message: 'Lỗi xóa thương hiệu.' }); }
};

const uploadProductImage = async (req, res) => {
  try {
    const { filename, data } = req.body;
    const ext = path.extname(String(filename || '')).toLowerCase();
    if (!['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(ext)) {
      return res.status(400).json({ success: false, message: 'Chỉ chấp nhận ảnh PNG, JPG, WEBP, GIF.' });
    }
    const base64 = String(data || '').replace(/^data:[^;]+;base64,/, '');
    const buffer = Buffer.from(base64, 'base64');
    if (!buffer.length || buffer.length > 2 * 1024 * 1024) {
      return res.status(400).json({ success: false, message: 'Ảnh trống hoặc lớn hơn 2MB.' });
    }
    const dir = path.join(__dirname, '..', '..', 'public', 'uploads', 'products');
    fs.mkdirSync(dir, { recursive: true });
    const name = `sp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`;
    fs.writeFileSync(path.join(dir, name), buffer);
    res.status(201).json({ success: true, url: `/uploads/products/${name}` });
  } catch (err) {
    console.error('Lỗi tải ảnh sản phẩm:', err);
    res.status(500).json({ success: false, message: 'Lỗi tải ảnh sản phẩm.' });
  }
};

module.exports = {
  updateCategory,
  deleteCategory,
  updateBrand,
  deleteBrand,
  uploadProductImage,
  getProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
  getCategories,
  createCategory,
  getBrands,
  createBrand
};
