import { formatDate, getPrinterSettings } from './core';

const money = (value) => Number(value || 0).toLocaleString('vi-VN');

export function Receipt({ invoice: inv }) {
  return (
    <div className="k80-receipt">
      <div className="header">
        <div className="brand-title">CÔNG TY TNHH THỂ THAO ENERGY</div>
        <div className="store-info">280 An Dương Vương, P.4, Q.5, TP.HCM</div>
        <div className="store-info">Hotline: 0901 888 999</div>
        <div className="doc-title">HÓA ĐƠN BÁN HÀNG</div>
        <div style={{ fontSize: 11 }}>Mã số HĐ: <strong>#HD{inv.MaHoaDon}</strong></div>
      </div>

      <table className="meta-table">
        <tbody>
          <tr><td>Ngày lập:</td><td className="text-right" style={{ textAlign: 'right' }}>{formatDate(inv.NgayLap)}</td></tr>
          <tr><td>Thu ngân:</td><td style={{ textAlign: 'right' }}>{inv.TenNhanVien}</td></tr>
          <tr><td>Khách hàng:</td><td style={{ textAlign: 'right' }}>{inv.TenKhachHang || 'Khách vãng lai'}</td></tr>
          {inv.SdtKhachHang ? <tr><td>SĐT:</td><td style={{ textAlign: 'right' }}>{inv.SdtKhachHang}</td></tr> : null}
          <tr><td>Hình thức:</td><td style={{ textAlign: 'right' }}>{inv.HinhThucThanhToan}</td></tr>
        </tbody>
      </table>

      <table className="items-table">
        <thead>
          <tr>
            <th>Tên hàng</th>
            <th className="text-center">SL</th>
            <th className="text-right">Đơn giá</th>
            <th className="text-right">T.Tiền</th>
          </tr>
        </thead>
        <tbody>
          {(inv.items || []).map((it, index) => (
            <tr key={index}>
              <td>
                {it.TenSanPham}
                <div style={{ fontSize: 9.5, color: '#555' }}>[{it.LoaiGia}]</div>
              </td>
              <td className="text-center">{it.SoLuong}</td>
              <td className="text-right">{money(it.DonGia)}</td>
              <td className="text-right">{money(it.ThanhTien)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="summary-section">
        <div className="summary-row"><span>Tổng tiền hàng:</span><span>{money(inv.TongTienHang)} đ</span></div>
        {inv.SoTienGiam > 0 && (
          <div className="summary-row"><span>Giảm giá{inv.TenKhuyenMai ? ` (${inv.TenKhuyenMai})` : ''}:</span><span>-{money(inv.SoTienGiam)} đ</span></div>
        )}
        <div className="summary-row total-row"><span>TỔNG CỘNG:</span><span>{money(inv.TongTien)} đ</span></div>
        <div className="summary-row"><span>Tiền khách đưa:</span><span>{money(inv.TienKhachDua)} đ</span></div>
        <div className="summary-row"><span>Tiền thối lại:</span><span>{money(inv.TienThoiLai)} đ</span></div>
        {inv.DiemCongThem > 0 && (
          <div className="summary-row" style={{ fontWeight: 'bold' }}>
            <span>Điểm tích lũy (+1% QD02):</span><span>+{inv.DiemCongThem} điểm</span>
          </div>
        )}
      </div>

      <div className="footer">
        <div className="barcode-sim">*HD{String(inv.MaHoaDon).padStart(6, '0')}*</div>
        <div>Cảm ơn Quý khách đã mua sắm tại ENERGY!</div>
        <div style={{ marginTop: 4, fontSize: 9.5, fontStyle: 'italic' }}>
          (Đổi trả sản phẩm trong vòng 07 ngày kèm hóa đơn còn nguyên tem theo QD02)
        </div>
      </div>
    </div>
  );
}

export function TestReceipt() {
  const settings = getPrinterSettings();
  return (
    <div className="k80-receipt">
      <div className="header">
        <div className="brand-title">ENERGY SPORTS</div>
        <div className="doc-title">KIỂM TRA MÁY IN</div>
        <div className="store-info">Đây là hóa đơn in thử</div>
      </div>
      <div className="summary-section">
        <div className="summary-row"><span>Khổ giấy:</span><strong>K{settings.paperWidth}</strong></div>
        <div className="summary-row"><span>Cỡ chữ:</span><strong>{settings.fontSize}px</strong></div>
        <div className="summary-row"><span>Lề:</span><strong>{settings.margin}mm</strong></div>
      </div>
      <div className="footer">Nếu nội dung vừa giấy và rõ nét, máy in đã sẵn sàng.</div>
    </div>
  );
}
