const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.join(__dirname, 'database', 'energy_pos.db');
const products = [
  ['Bóng Tennis Wilson Tour 1', 5, 7, 650000, 950000, 860000, 25, 'Quả'],
  ['Găng Tay Bóng Đá Adidas Predator', 3, 5, 420000, 580000, 520000, 18, 'Đôi'],
  ['Băng Quấn Cổ Tay Nike Pro', 6, 4, 120000, 220000, 185000, 32, 'Cái'],
  ['Áo Chạy Bộ Adidas Essentials', 4, 5, 280000, 420000, 360000, 40, 'Cái'],
  ['Quần Chạy Bộ Puma Velocity', 4, 6, 260000, 390000, 330000, 36, 'Cái'],
  ['Bóng Bàn Molten 38mm', 5, 8, 450000, 750000, 680000, 22, 'Quả'],
  ['Bình Nước 1L Adidas Sport', 6, 5, 150000, 260000, 220000, 27, 'Cái'],
  ['Thùng 6 Bóng Cầu Lông Yonex', 1, 1, 420000, 620000, 560000, 14, 'Thùng']
];

const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('DB open error:', err.message);
    process.exit(1);
  }

  db.get('SELECT MAX(MaSanPham) AS maxId, COUNT(*) AS total FROM SAN_PHAM', (err2, row) => {
    if (err2) {
      console.error('Read error:', err2.message);
      db.close();
      process.exit(1);
    }

    const nextId = Number(row.maxId || 0) + 1;
    if (row.total >= 20) {
      console.log('Database already has at least 20 products.');
      db.all('SELECT MaSanPham, TenSanPham FROM SAN_PHAM ORDER BY MaSanPham ASC', (err3, rows) => {
        if (err3) throw err3;
        console.log(rows.map(r => `${r.MaSanPham}: ${r.TenSanPham}`).join('\n'));
        db.close();
      });
      return;
    }

    const stmt = `INSERT INTO SAN_PHAM (TenSanPham, MaDanhMuc, MaThuongHieu, GiaNhap, GiaBanLe, GiaBanSi, SoLuongTon, DonViTinh) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`;
    db.serialize(() => {
      products.forEach((p, index) => {
        db.run(stmt, p, function (insertErr) {
          if (insertErr) {
            console.error('Insert error at item', index + 1, insertErr.message);
            db.close();
            process.exit(1);
          }
        });
      });

      db.all('SELECT MaSanPham, TenSanPham FROM SAN_PHAM ORDER BY MaSanPham ASC', (err3, rows) => {
        if (err3) {
          console.error('Query error:', err3.message);
          db.close();
          process.exit(1);
        }
        console.log('Inserted products 13-20:');
        console.log(rows.slice(-8).map(r => `${r.MaSanPham}: ${r.TenSanPham}`).join('\n'));
        db.close();
      });
    });
  });
});
