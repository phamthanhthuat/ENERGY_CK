import {
  A, Ic, useState, useEffect, useMemo, useRef, useCallback, api, post, formatVND, moneyInput,
  useNotify, usePrint, useDebounced
} from '../core';
import { Receipt } from '../Receipt';
import { CustomerFormModal } from './Customers';
import InvoiceHistory from './InvoiceHistory';

const { Card, Input, Select, InputNumber, Button, Tag, Alert, Empty, Spin, Modal, Divider, Result } = A;

const THUMB_TONES = ['blue', 'green', 'violet', 'amber', 'red', 'teal'];

const PAYMENT_OPTIONS = [
  { value: 'Tiền mặt', label: 'Tiền mặt tại quầy' },
  { value: 'Chuyển khoản', label: 'Chuyển khoản ngân hàng tại quầy (QR)' },
  { value: 'Chuyển khoản online', label: 'Chuyển khoản online (QR/Banking)' },
  { value: 'COD', label: 'Giao hàng COD thu hộ' }
];

const CARRIERS = [
  { value: 'Giao Hàng Nhanh', label: 'Giao Hàng Nhanh (GHN)' },
  { value: 'Viettel Post', label: 'Viettel Post' },
  { value: 'Giao Hàng Tiết Kiệm', label: 'Giao Hàng Tiết Kiệm (GHTK)' }
];

function ProductTile({ product, threshold, onAdd }) {
  const out = product.SoLuongTon <= 0;
  const low = product.SoLuongTon <= 5;
  const tone = THUMB_TONES[(product.MaDanhMuc || 0) % THUMB_TONES.length];
  return (
    <button type="button" className={`pos-product ${out ? 'is-out' : ''}`} disabled={out} onClick={() => onAdd(product)}>
      <div className="pos-product-head">
        {product.HinhAnh ? <img className="pos-thumb pos-thumb-img" src={product.HinhAnh} alt="" /> : <span className={`pos-thumb tone-${tone}`}>{(product.TenThuongHieu || '?').charAt(0).toUpperCase()}</span>}
        <span className="pos-product-meta">
          <b>{product.TenThuongHieu}</b>
          <small>{product.TenDanhMuc}</small>
        </span>
      </div>
      <div className="pos-product-name">{product.TenSanPham}</div>
      <div className="pos-product-prices">
        <div className="pos-price">{formatVND(product.GiaBanLe)} <small>/lẻ</small></div>
        <div className="pos-wholesale">Sỉ (≥{threshold}): {formatVND(product.GiaBanSi)}</div>
      </div>
      <div className="pos-product-foot">
        {out ? <Tag color="error" bordered={false}>Hết hàng</Tag> : (
          <Tag color={low ? 'warning' : 'success'} bordered={false}>Tồn {product.SoLuongTon} {product.DonViTinh}</Tag>
        )}
        {!out && <span className="pos-add"><Ic.Plus /></span>}
      </div>
    </button>
  );
}

export default function PosView() {
  const notify = useNotify();
  const print = usePrint();

  const [threshold, setThreshold] = useState(10);
  const [policyState, setPolicyState] = useState('loading'); // loading | ok | error
  const [policyError, setPolicyError] = useState('');
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [category, setCategory] = useState('');
  const debouncedKeyword = useDebounced(keyword, 250);

  const [cart, setCart] = useState([]);
  const [phone, setPhone] = useState('');
  const [customer, setCustomer] = useState(null);
  const [voucherCode, setVoucherCode] = useState('');
  const [voucher, setVoucher] = useState(null);
  const [method, setMethod] = useState('Tiền mặt');
  const [cashGiven, setCashGiven] = useState(null);
  const [address, setAddress] = useState('');
  const [carrier, setCarrier] = useState('Giao Hàng Nhanh');
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [customerModal, setCustomerModal] = useState(false);

  const loadPolicy = useCallback(async () => {
    setPolicyState('loading');
    try {
      const res = await api('/pricing-policy');
      setThreshold(res.data.wholesaleThreshold);
      setPolicyState('ok');
      try {
        const cats = await api('/categories');
        setCategories(cats.data);
      } catch (err) { console.error('Lỗi tải danh mục POS:', err); }
    } catch (err) {
      setPolicyError(err.message);
      setPolicyState('error');
    }
  }, []);

  useEffect(() => { loadPolicy(); }, [loadPolicy]);

  const requestRef = useRef(0);
  const loadProducts = useCallback(async () => {
    const id = ++requestRef.current;
    setLoadingProducts(true);
    try {
      let url = '/products?';
      if (debouncedKeyword) url += `keyword=${encodeURIComponent(debouncedKeyword)}&`;
      if (category) url += `categoryId=${category}&`;
      const res = await api(url);
      if (id === requestRef.current) setProducts(res.data);
    } catch (err) {
      console.error('Lỗi tải sản phẩm POS:', err);
    } finally {
      if (id === requestRef.current) setLoadingProducts(false);
    }
  }, [debouncedKeyword, category]);

  useEffect(() => { if (policyState === 'ok') loadProducts(); }, [policyState, loadProducts]);

  const addToCart = (product) => {
    if (product.SoLuongTon <= 0) {
      notify(`Sản phẩm [${product.TenSanPham}] đã hết hàng trong kho!`, 'error');
      return;
    }
    const existing = cart.find((item) => item.MaSanPham === product.MaSanPham);
    if (existing && existing.SoLuong + 1 > product.SoLuongTon) {
      notify(`Tồn kho chỉ còn ${product.SoLuongTon} ${product.DonViTinh}!`, 'warning');
      return;
    }
    setCart((prev) => existing
      ? prev.map((item) => item.MaSanPham === product.MaSanPham ? { ...item, SoLuong: item.SoLuong + 1 } : item)
      : [...prev, {
        MaSanPham: product.MaSanPham, TenSanPham: product.TenSanPham, GiaBanLe: product.GiaBanLe,
        GiaBanSi: product.GiaBanSi, SoLuongTon: product.SoLuongTon, DonViTinh: product.DonViTinh, SoLuong: 1
      }]);
  };

  const setQuantity = (id, value) => {
    setCart((prev) => prev.map((item) => {
      if (item.MaSanPham !== id) return item;
      let qty = Math.floor(Number(value)) || 1;
      if (qty < 1) qty = 1;
      if (qty > item.SoLuongTon) {
        notify(`Không đủ số lượng tồn kho (Tồn: ${item.SoLuongTon})!`, 'warning');
        qty = item.SoLuongTon;
      }
      return { ...item, SoLuong: qty };
    }));
  };

  const removeItem = (id) => setCart((prev) => prev.filter((item) => item.MaSanPham !== id));

  const clearCart = () => {
    setCart([]);
    setVoucher(null);
    setVoucherCode('');
  };

  const totals = useMemo(() => {
    let subtotal = 0;
    const lines = cart.map((item) => {
      const wholesale = item.SoLuong >= threshold;
      const unit = wholesale ? item.GiaBanSi : item.GiaBanLe;
      const line = unit * item.SoLuong;
      subtotal += line;
      return { ...item, wholesale, unit, line };
    });
    const discount = voucher ? (subtotal * voucher.PhanTramGiam) / 100 : 0;
    const total = Math.max(0, subtotal - discount);
    const points = Math.floor((total * 0.01) / 1000);
    return { lines, subtotal, discount, total, points };
  }, [cart, threshold, voucher]);

  const change = method === 'Tiền mặt' ? Math.max(0, (cashGiven || 0) - totals.total) : 0;
  const isOnline = method === 'COD' || method === 'Chuyển khoản online';

  // ----- Voucher -----
  const applyVoucher = async () => {
    const code = voucherCode.trim();
    if (!code) { setVoucher(null); return; }
    try {
      const res = await api(`/promotions/check/${encodeURIComponent(code)}`);
      setVoucher(res.data);
      notify(`Áp dụng mã ${res.data.MaCode} giảm ${res.data.PhanTramGiam}% thành công!`, 'success');
    } catch (err) {
      setVoucher(null);
      notify(err.message, 'error');
    }
  };

  const lookupCustomer = async (value) => {
    const p = (value || '').trim();
    if (!p) { setCustomer(null); return; }
    try {
      const res = await api(`/customers/phone/${encodeURIComponent(p)}`);
      setCustomer(res.data);
      notify(`Khách hàng: ${res.data.HoTen}`, 'info');
    } catch (err) {
      setCustomer(null);
      notify('Không tìm thấy khách hàng với SĐT này. Vui lòng bấm "Thêm KH".', 'warning');
    }
  };

  const checkout = async () => {
    if (!cart.length) {
      notify('Giỏ hàng trống! Vui lòng chọn sản phẩm trước khi thanh toán.', 'warning');
      return;
    }
    const given = cashGiven || totals.total;
    if (method === 'Tiền mặt' && given < totals.total) {
      notify(`Số tiền khách đưa (${formatVND(given)}) nhỏ hơn tổng tiền phải trả (${formatVND(totals.total)})!`, 'error');
      return;
    }
    if (isOnline && !address.trim()) {
      notify('Vui lòng nhập địa chỉ giao hàng cho đơn online.', 'warning');
      return;
    }

    const payload = {
      MaKhachHang: customer ? customer.MaKhachHang : null,
      items: cart.map((i) => ({ MaSanPham: i.MaSanPham, SoLuong: i.SoLuong })),
      MaCodeKhuyenMai: voucher ? voucher.MaCode : null,
      TienKhachDua: given,
      HinhThucThanhToan: method,
      DiaChiGiao: isOnline ? address.trim() : null,
      DonViVanChuyen: isOnline ? carrier : null,
      GhiChu: method === 'COD' ? 'Đơn giao hàng online COD'
        : method === 'Chuyển khoản online' ? 'Đơn online chờ đối soát chuyển khoản ngân hàng/QR'
          : 'Bán tại quầy'
    };

    setSubmitting(true);
    try {
      const res = await post('/invoices', payload);
      notify('Thanh toán thành công! Đang hiển thị hóa đơn...', 'success');
      try {
        const detail = await api(`/invoices/${res.invoiceId}`);
        setReceipt(detail.data);
      } catch (err) {
        notify(`Lỗi xem hóa đơn: ${err.message}`, 'error');
      }
      clearCart();
      setPhone('');
      setCustomer(null);
      setCashGiven(null);
      loadProducts();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const checkoutRef = useRef(checkout);
  checkoutRef.current = checkout;
  useEffect(() => {
    const handler = () => checkoutRef.current();
    window.addEventListener('energy:checkout', handler);
    return () => window.removeEventListener('energy:checkout', handler);
  }, []);

  if (policyState === 'loading') {
    return <div className="center-pad"><Spin size="large" /></div>;
  }
  if (policyState === 'error') {
    return (
      <Card>
        <Result status="warning" title="Tạm dừng POS để tránh tính sai giá"
          subTitle={`Không tải được chính sách giá. ${policyError}`}
          extra={<Button type="primary" onClick={loadPolicy}>Thử lại</Button>} />
      </Card>
    );
  }

  return (
    <div className="pos-layout">
      {}
      <section className="pos-catalog">
        <Card>
          <div className="pos-toolbar">
            <Input.Search id="pos-search-input" allowClear={{ clearIcon: <Ic.CircleX /> }} size="large" placeholder="Tìm tên sản phẩm, mã vạch (F2)..."
              value={keyword} onChange={(e) => setKeyword(e.target.value)} onSearch={(v) => setKeyword(v)} />
            <Select size="large" value={category} onChange={setCategory} style={{ minWidth: 220 }}
              options={[{ value: '', label: 'Tất cả danh mục' }, ...categories.map((c) => ({ value: c.MaDanhMuc, label: c.TenDanhMuc }))]} />
            <Button size="large" icon={<Ic.FileSearch />} onClick={() => setHistoryOpen(true)}>Lịch sử hóa đơn</Button>
          </div>
          <Alert className="pos-rule" type="info" showIcon icon={<Ic.Lightbulb />}
            message={<span><b>Quy định QD01 tự động:</b> mua dưới <b>{threshold}</b> cái áp dụng <b>giá bán lẻ</b>; đạt ngưỡng hệ thống tự động áp dụng <b>giá bán sỉ</b> ưu đãi.</span>} />
        </Card>

        <Spin spinning={loadingProducts}>
          {products.length ? (
            <div className="pos-product-grid">
              {products.map((p) => <ProductTile key={p.MaSanPham} product={p} threshold={threshold} onAdd={addToCart} />)}
            </div>
          ) : (
            <Card><Empty description="Không tìm thấy sản phẩm thể thao nào phù hợp." /></Card>
          )}
        </Spin>
      </section>

      {}
      <aside className="pos-cart">
        <Card className="pos-cart-card"
          title={<span><Ic.ShoppingCart /> Hóa đơn bán hàng</span>}
          extra={<Button size="small" type="text" danger icon={<Ic.Trash2 />} disabled={!cart.length} onClick={clearCart}>Xóa giỏ</Button>}>
          <div className="cart-scroll">
            <div className="cart-customer">
              <Input.Search placeholder="SĐT khách hàng..." value={phone} onChange={(e) => setPhone(e.target.value)}
                onSearch={lookupCustomer} onBlur={(e) => { if (e.target.value && !customer) lookupCustomer(e.target.value); }}
                enterButton={<Ic.Search />} />
              <Button icon={<Ic.UserPlus />} onClick={() => setCustomerModal(true)}>Thêm KH</Button>
            </div>
            {customer && (
              <div className="cart-customer-info"><Ic.CircleCheck /> Khách hàng: <b>{customer.HoTen}</b>
                <Button type="link" size="small" onClick={() => { setCustomer(null); setPhone(''); }}>Bỏ chọn</Button></div>
            )}

            {totals.lines.length ? (
              <div className="cart-lines">
                {totals.lines.map((line) => (
                  <div className="cart-row" key={line.MaSanPham}>
                    <div className="cart-row-main">
                      <div className="cart-name">{line.TenSanPham}</div>
                      <div className="cart-sub">
                        {line.wholesale
                          ? <Tag color="success" bordered={false}>Giá sỉ (≥{threshold})</Tag>
                          : <Tag bordered={false}>Giá lẻ</Tag>}
                        <span>{formatVND(line.unit)}</span>
                      </div>
                    </div>
                    <InputNumber size="small" min={1} max={line.SoLuongTon} value={line.SoLuong}
                      onChange={(v) => v !== null && setQuantity(line.MaSanPham, v)} className="cart-qty" />
                    <div className="cart-line-total">{formatVND(line.line)}</div>
                    <Button type="text" danger size="small" aria-label="Xóa dòng" icon={<Ic.X />} onClick={() => removeItem(line.MaSanPham)} />
                  </div>
                ))}
              </div>
            ) : (
              <Empty className="cart-empty" image={Empty.PRESENTED_IMAGE_SIMPLE} description="Giỏ hàng trống. Hãy chọn sản phẩm bên trái!" />
            )}
          </div>

          <div className="cart-footer">
            <div className="cart-voucher">
              <Input placeholder="Mã giảm giá (VD: ENERGY10)" value={voucherCode} allowClear={{ clearIcon: <Ic.CircleX /> }}
                onChange={(e) => setVoucherCode(e.target.value.toUpperCase())} onPressEnter={applyVoucher}
                prefix={<Ic.Tag />} />
              <Button onClick={applyVoucher}>Áp dụng</Button>
            </div>

            <div className="sum-lines">
              <div className="sum-line"><span>Tổng tiền hàng</span><span>{formatVND(totals.subtotal)}</span></div>
              <div className="sum-line is-discount">
                <span>Giảm giá khuyến mãi{voucher ? ` (${voucher.PhanTramGiam}%)` : ''}</span>
                <span>{totals.discount ? `-${formatVND(totals.discount)}` : formatVND(0)}</span>
              </div>
              <div className="sum-line is-points"><span>Điểm tích lũy (+1% QD02)</span><span>+{totals.points} điểm</span></div>
              <Divider style={{ margin: '10px 0' }} />
              <div className="sum-total"><span>Tổng thanh toán</span><strong>{formatVND(totals.total)}</strong></div>
            </div>

            <div className="field-label">Hình thức thanh toán</div>
            <Select value={method} onChange={setMethod} options={PAYMENT_OPTIONS} style={{ width: '100%' }} />

            {method === 'Tiền mặt' && (
              <div className="cash-block">
                <div className="field-label">Tiền khách đưa</div>
                <InputNumber {...moneyInput} min={0} value={cashGiven} onChange={setCashGiven} addonAfter="đ"
                  placeholder="Nhập số tiền khách đưa..." style={{ width: '100%' }} />
                <div className="quick-cash">
                  <Button size="small" onClick={() => setCashGiven(Math.round(totals.total))} disabled={!totals.total}>Vừa đủ</Button>
                  {[50000, 100000, 200000, 500000].map((v) => (
                    <Button size="small" key={v} onClick={() => setCashGiven(v)}>{v / 1000}k</Button>
                  ))}
                </div>
                <div className="sum-line is-change"><span>Tiền thối lại</span><strong>{formatVND(change)}</strong></div>
              </div>
            )}

            {isOnline && (
              <div className="online-block">
                <div className="field-label">Địa chỉ giao hàng online</div>
                <Input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Số nhà, đường, quận/huyện..." />
                <div className="field-label">Đơn vị vận chuyển</div>
                <Select value={carrier} onChange={setCarrier} options={CARRIERS} style={{ width: '100%' }} />
              </div>
            )}

            <Button type="primary" size="large" block className="checkout-btn" loading={submitting}
              icon={<Ic.Zap />} disabled={!cart.length} onClick={checkout}>
              Thanh toán & in hóa đơn K80 (F4)
            </Button>
          </div>
        </Card>
      </aside>

      <InvoiceHistory open={historyOpen} onClose={() => setHistoryOpen(false)}
        onSelect={setReceipt} paymentOptions={PAYMENT_OPTIONS} />

      {}
      <Modal open={!!receipt} onCancel={() => setReceipt(null)} title="Hóa đơn nhiệt K80 (BM01)" width={440} zIndex={1100} destroyOnHidden
        footer={[
          <Button key="close" onClick={() => setReceipt(null)}>Đóng</Button>,
          <Button key="print" type="primary" icon={<Ic.Printer />} onClick={() => print(<Receipt invoice={receipt} />)}>In hóa đơn K80</Button>
        ]}>
        <div className="receipt-preview">{receipt && <Receipt invoice={receipt} />}</div>
      </Modal>

      <CustomerFormModal open={customerModal} onClose={() => setCustomerModal(false)}
        onCreated={(created) => { setPhone(created.SoDienThoai); lookupCustomer(created.SoDienThoai); }} />
    </div>
  );
}
