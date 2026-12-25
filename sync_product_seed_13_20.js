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

  db.get('SELECT COUNT(*) AS cnt FROM SAN_PHAM', (err, row) => {
    if (err) {
      console.error('Count error:', err.message);
      db.close();
      process.exit(1);
    }

    const total = Number(row.cnt || 0);
    if (total >= 20) {
      db.all('SELECT MaSanPham, TenSanPham FROM SAN_PHAM ORDER BY MaSanPham ASC', (err2, rows) => {
        if (err2) {
          console.error('Query error:', err2.message);
          db.close();
          process.exit(1);
        }
        console.log('Current product count:', total);
        console.log(rows.map(r => `${r.MaSanPham}: ${r.TenSanPham}`).join('\n'));
        db.close();
      });
      return;
    }

    const stmt = `INSERT INTO SAN_PHAM (TenSanPham, MaDanhMuc, MaThuongHieu, GiaNhap, GiaBanLe, GiaBanSi, SoLuongTon, DonViTinh) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`;
    db.serialize(() => {
      products.forEach((p) => {
        db.run(stmt, p, function (insertErr) {
          if (insertErr) {
            console.error('Insert error:', insertErr.message);
            db.close();
            process.exit(1);
          }
        });
      });

      db.all('SELECT MaSanPham, TenSanPham FROM SAN_PHAM ORDER BY MaSanPham ASC', (err3, rows) => {
        if (err3) {
          console.error('Final query error:', err3.message);
          db.close();
          process.exit(1);
        }
        console.log('After sync:');
        console.log(rows.slice(0, 20).map(r => `${r.MaSanPham}: ${r.TenSanPham}`).join('\n'));
        db.close();
      });
    });
  });
});
