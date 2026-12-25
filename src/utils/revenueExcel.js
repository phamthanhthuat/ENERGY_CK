const ExcelJS = require('exceljs');

const fmtDMY = (iso) => {
  const [y, m, d] = String(iso).slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
};

async function buildRevenueWorkbook(daily, { fromDate, toDate, nguoiXuat } = {}) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'ENERGY Sports - Quản lý bán hàng';
  wb.created = new Date();

  const ws = wb.addWorksheet('Doanh thu & Lợi nhuận', { views: [{ state: 'frozen', ySplit: 5 }] });
  ws.columns = [
    { key: 'stt', width: 7 },
    { key: 'ngay', width: 14 },
    { key: 'donhang', width: 12 },
    { key: 'doanhthu', width: 20 },
    { key: 'giavon', width: 20 },
    { key: 'loinhuan', width: 20 },
    { key: 'bien', width: 16 }
  ];

  ws.mergeCells('A1:G1');
  ws.getCell('A1').value = 'BÁO CÁO DOANH THU, GIÁ VỐN & LỢI NHUẬN GỘP';
  ws.getCell('A1').font = { bold: true, size: 15, color: { argb: 'FF1F3A93' } };
  ws.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 26;

  const kyBaoCao = fromDate && toDate ? `Từ ${fmtDMY(fromDate)} đến ${fmtDMY(toDate)}` : 'Toàn bộ thời gian';
  ws.mergeCells('A2:G2');
  ws.getCell('A2').value = `Kỳ báo cáo: ${kyBaoCao} (chỉ gồm những ngày có phát sinh doanh thu)`;
  ws.getCell('A2').alignment = { horizontal: 'center' };
  ws.mergeCells('A3:G3');
  const now = new Date();
  ws.getCell('A3').value = `Ngày xuất: ${now.toLocaleString('vi-VN')}${nguoiXuat ? ` - Người xuất: ${nguoiXuat}` : ''}`;
  ws.getCell('A3').font = { italic: true, color: { argb: 'FF6B7280' } };
  ws.getCell('A3').alignment = { horizontal: 'center' };

  const headRow = ws.getRow(5);
  headRow.values = ['STT', 'Ngày', 'Số đơn hàng', 'Doanh thu (đ)', 'Giá vốn hàng bán (đ)', 'Lợi nhuận gộp (đ)', 'Biên lợi nhuận'];
  headRow.height = 24;
  headRow.eachCell((c) => {
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4263EB' } };
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  });

  const money = '#,##0';
  daily.forEach((d, i) => {
    const r = 6 + i;
    const [y, m, dd] = String(d.Ngay).slice(0, 10).split('-').map(Number);
    const row = ws.getRow(r);
    row.getCell(1).value = i + 1;
    row.getCell(2).value = new Date(Date.UTC(y, m - 1, dd));
    row.getCell(3).value = Number(d.SoDonHang) || 0;
    row.getCell(4).value = Number(d.DoanhThu) || 0;
    row.getCell(5).value = Number(d.GiaVon) || 0;
    row.getCell(6).value = Number(d.LoiNhuanGop) || 0;
    row.getCell(7).value = { formula: `IF(D${r}=0,0,F${r}/D${r})` };
    row.getCell(2).numFmt = 'dd/mm/yyyy';
    [4, 5, 6].forEach((c) => { row.getCell(c).numFmt = money; });
    row.getCell(3).numFmt = '#,##0';
    row.getCell(7).numFmt = '0.0%';
    row.getCell(1).alignment = { horizontal: 'center' };
    row.getCell(2).alignment = { horizontal: 'center' };
    row.getCell(3).alignment = { horizontal: 'center' };
  });

  const first = 6;
  const last = 5 + daily.length;
  const tr = last + 1;
  const total = ws.getRow(tr);
  ws.mergeCells(`A${tr}:B${tr}`);
  total.getCell(1).value = 'TỔNG CỘNG';
  total.getCell(3).value = { formula: `SUM(C${first}:C${last})` };
  total.getCell(4).value = { formula: `SUM(D${first}:D${last})` };
  total.getCell(5).value = { formula: `SUM(E${first}:E${last})` };
  total.getCell(6).value = { formula: `SUM(F${first}:F${last})` };
  total.getCell(7).value = { formula: `IF(D${tr}=0,0,F${tr}/D${tr})` };
  [3, 4, 5, 6].forEach((c) => { total.getCell(c).numFmt = money; });
  total.getCell(7).numFmt = '0.0%';
  total.getCell(1).alignment = { horizontal: 'center' };
  total.getCell(3).alignment = { horizontal: 'center' };
  for (let c = 1; c <= 7; c++) {
    const cell = total.getCell(c);
    cell.font = { bold: true };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8EEFF' } };
  }

  for (let r = 5; r <= tr; r++) {
    for (let c = 1; c <= 7; c++) {
      ws.getRow(r).getCell(c).border = {
        top: { style: 'thin', color: { argb: 'FFD1D5DB' } }, left: { style: 'thin', color: { argb: 'FFD1D5DB' } },
        bottom: { style: 'thin', color: { argb: 'FFD1D5DB' } }, right: { style: 'thin', color: { argb: 'FFD1D5DB' } }
      };
    }
  }
  ws.autoFilter = { from: 'A5', to: `G${last}` };
  ws.pageSetup = { orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 };

  return wb;
}

module.exports = { buildRevenueWorkbook };
