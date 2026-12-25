const fs = require('fs');
const path = require('path');
const sqlite3 = require('sqlite3');

const SQL_FILE = path.join(__dirname, 'database.sql');
const DB_FILE = path.join(__dirname, 'energy_pos.db');

if (fs.existsSync(DB_FILE)) {
  if (!process.argv.includes('--force')) {
    console.error('energy_pos.db đã tồn tại. Thêm --force để tạo lại (sẽ xóa dữ liệu cũ).');
    process.exit(1);
  }
  fs.unlinkSync(DB_FILE);
}

let sql = fs.readFileSync(SQL_FILE, 'utf8');
sql = sql.slice(sql.indexOf('CREATE TABLE DANH_MUC'));
sql = sql
  .split(/\r?\n/)
  .filter(line => !/^\s*GO\s*$/i.test(line) && !/^\s*PRINT\b/i.test(line))
  .join('\n');

sql = sql
  .replace(/ThanhTien AS \(([^)]*)\)/g, 'ThanhTien REAL GENERATED ALWAYS AS ($1) VIRTUAL')
  .replace(/ChenhLech AS \(([^)]*)\)/g, 'ChenhLech INTEGER GENERATED ALWAYS AS ($1) VIRTUAL')
  .replace(/INT IDENTITY\(1,1\) PRIMARY KEY/g, 'INTEGER PRIMARY KEY AUTOINCREMENT')
  .replace(/FOREIGN KEY REFERENCES/g, 'REFERENCES')
  .replace(/DATETIME DEFAULT GETDATE\(\)/g, "TEXT DEFAULT (datetime('now','localtime'))")
  .replace(/\bDATETIME\b/g, 'TEXT')
  .replace(/\bN?VARCHAR\((?:MAX|\d+)\)/g, 'TEXT')
  .replace(/DECIMAL\(\d+,\s*\d+\)/g, 'REAL')
  .replace(/\bBIT\b/g, 'INTEGER')
  .replace(/\bN'/g, "'");

const db = new sqlite3.Database(DB_FILE);
db.exec('PRAGMA foreign_keys = ON;\n' + sql, err => {
  if (err) {
    console.error('Lỗi tạo CSDL SQLite:', err.message);
    db.close(() => { try { fs.unlinkSync(DB_FILE); } catch (e) {} process.exit(1); });
    return;
  }
  db.get('SELECT COUNT(*) AS c FROM SAN_PHAM', (e, row) => {
    console.log(`Đã tạo ${DB_FILE} (${row ? row.c : '?'} sản phẩm mẫu).`);
    db.close();
  });
});
