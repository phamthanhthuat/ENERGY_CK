import { A, Ic, useState, useEffect, useMemo, useCallback, api, post, formatVND, formatDate, parseDate, useNotify } from '../core';

const { Card, Input, InputNumber, Button, Table, Tag, Alert, Descriptions, Statistic, Empty } = A;

export default function ReturnsView() {
  const notify = useNotify();
  const [invoiceId, setInvoiceId] = useState('');
  const [searching, setSearching] = useState(false);
  const [invoice, setInvoice] = useState(null);
  const [quantities, setQuantities] = useState({});
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [history, setHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const res = await api('/returns');
      setHistory(res.data);
    } catch (err) {
      console.error('Lỗi tải lịch sử đổi trả:', err);
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => { loadHistory(); }, [loadHistory]);

  const searchInvoice = async (value) => {
    const id = String(value || '').trim();
    if (!id) {
      notify('Vui lòng nhập mã hóa đơn cần đổi trả.', 'warning');
      return;
    }
    setSearching(true);
    try {
      const res = await api(`/invoices/${encodeURIComponent(id.replace(/^#?HD/i, ''))}`);
      setInvoice(res.data);
      setQuantities({});
      setReason('');
    } catch (err) {
      setInvoice(null);
      notify(`Không tìm thấy hóa đơn hoặc ${err.message}`, 'error');
    } finally {
      setSearching(false);
    }
  };

  const diffDays = invoice ? Math.ceil((Date.now() - parseDate(invoice.NgayLap).getTime()) / 86400000) : 0;
  const valid = diffDays <= 7;

  const totalRefund = useMemo(() => {
    if (!invoice) return 0;
    return invoice.items.reduce((sum, it) => sum + it.DonGia * (quantities[it.MaSanPham] || 0), 0);
  }, [invoice, quantities]);
  const pointsDeduct = Math.floor((totalRefund * 0.01) / 1000);

  const submitReturn = async () => {
    if (!totalRefund || totalRefund <= 0) {
      notify('Vui lòng nhập số lượng sản phẩm cần đổi trả lớn hơn 0.', 'warning');
      return;
    }
    const items = invoice.items
      .filter((it) => (quantities[it.MaSanPham] || 0) > 0)
      .map((it) => ({ MaSanPham: it.MaSanPham, SoLuongDoiTra: quantities[it.MaSanPham] }));

    setSubmitting(true);
    try {
      const res = await post('/returns', {
        MaHoaDon: invoice.MaHoaDon, items, LyDo: reason || 'Khách đổi trả theo quy định'
      });
      notify(res.message, 'success');
      setInvoice(null);
      setInvoiceId('');
      setQuantities({});
      loadHistory();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const itemColumns = [
    { title: 'Sản phẩm', dataIndex: 'TenSanPham', render: (v) => <strong>{v}</strong> },
    { title: 'SL đã mua', align: 'right', width: 120, render: (_, r) => `${r.SoLuong} ${r.DonViTinh}` },
    { title: 'Đơn giá mua', align: 'right', width: 140, render: (_, r) => formatVND(r.DonGia) },
    { title: 'Thành tiền', align: 'right', width: 140, render: (_, r) => formatVND(r.ThanhTien) },
    {
      title: 'SL đổi trả', align: 'right', width: 130,
      render: (_, r) => (
        <InputNumber min={0} max={r.SoLuong} value={quantities[r.MaSanPham] || 0} disabled={!valid}
          onChange={(v) => setQuantities((prev) => ({ ...prev, [r.MaSanPham]: v || 0 }))} />
      )
    }
  ];

  const historyColumns = [
    { title: 'Mã đổi trả', dataIndex: 'MaDoiTra', render: (v) => <strong>#DT{v}</strong> },
    { title: 'Mã hóa đơn', dataIndex: 'MaHoaDon', render: (v) => `#HD${v}` },
    { title: 'Nhân viên xử lý', dataIndex: 'TenNhanVien' },
    { title: 'Ngày đổi trả', dataIndex: 'NgayDoiTra', render: (v) => formatDate(v) },
    { title: 'Lý do', dataIndex: 'LyDo', ellipsis: true },
    { title: 'Tổng tiền hoàn', dataIndex: 'TongTienHoan', align: 'right', render: (v) => <b className="text-danger">{formatVND(v)}</b> },
    { title: 'Điểm bị trừ', dataIndex: 'DiemTru', align: 'right', render: (v) => <Tag color="warning" bordered={false}>-{v} điểm</Tag> }
  ];

  return (
    <div className="stack">
      <Card title="Xử lý đổi trả hàng hóa (QD02)">
        <Alert type="info" showIcon style={{ marginBottom: 18 }}
          message={<span><b>Chính sách đổi trả:</b> chấp nhận trong vòng <b>07 ngày</b> kể từ ngày mua. Sản phẩm được <b>tự động hoàn lại vào kho</b> và điểm tích lũy của đơn hàng bị <b>trừ lại tương ứng (1%)</b>.</span>} />

        <Input.Search size="large" allowClear={{ clearIcon: <Ic.CircleX /> }} enterButton="Tìm hóa đơn" loading={searching} style={{ maxWidth: 520 }}
          placeholder="Nhập mã hóa đơn cần đổi trả (VD: 1, 2)..." value={invoiceId}
          onChange={(e) => setInvoiceId(e.target.value)} onSearch={searchInvoice} />

        {invoice && (
          <div className="return-detail">
            <div className="return-head">
              <Descriptions size="small" column={{ xs: 1, sm: 3 }} colon={false}
                items={[
                  { key: 'id', label: 'Hóa đơn', children: <b>#HD{invoice.MaHoaDon}</b> },
                  { key: 'date', label: 'Ngày lập', children: formatDate(invoice.NgayLap) },
                  { key: 'cus', label: 'Khách hàng', children: invoice.TenKhachHang || 'Khách vãng lai' }
                ]} />
              {valid
                ? <Tag color="success" icon={<Ic.CircleCheck />}>Hợp lệ (mua cách đây {diffDays} ngày ≤ 7 ngày)</Tag>
                : <Tag color="error" icon={<Ic.CircleX />}>Quá hạn (mua cách đây {diffDays} ngày &gt; 7 ngày)</Tag>}
            </div>

            <Table size="middle" rowKey="MaSanPham" columns={itemColumns} dataSource={invoice.items} pagination={false} scroll={{ x: 640 }} />

            <div className="return-foot">
              <div className="return-reason">
                <div className="field-label">Lý do đổi trả hàng</div>
                <Input value={reason} onChange={(e) => setReason(e.target.value)} disabled={!valid}
                  placeholder="VD: Khách đổi size giày / lỗi tem nhà sản xuất..." />
              </div>
              <div className="return-total">
                <Statistic title="Tổng tiền hoàn" value={totalRefund} formatter={(v) => formatVND(v)} valueStyle={{ color: '#e5484d' }} />
                <small>Trừ lại {pointsDeduct} điểm thưởng</small>
              </div>
              <Button type="primary" danger size="large" icon={<Ic.Undo2 />} loading={submitting}
                disabled={!valid || !totalRefund} onClick={submitReturn}>
                Xác nhận đổi trả & hoàn kho
              </Button>
            </div>
          </div>
        )}
      </Card>

      <Card title="Lịch sử đổi trả gần đây">
        <Table size="middle" rowKey="MaDoiTra" columns={historyColumns} dataSource={history} loading={loadingHistory}
          pagination={{ pageSize: 8, hideOnSinglePage: true, showSizeChanger: false }} scroll={{ x: 820 }}
          locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có đơn đổi trả nào." /> }} />
      </Card>
    </div>
  );
}
