import { A, useState, useEffect, useRef, api, formatVND, formatDate, useNotify } from '../core';

const { Drawer, DatePicker, Select, Table } = A;

const columns = [
  { title: 'Mã HĐ', dataIndex: 'MaHoaDon', render: (v) => `#HD${v}` },
  { title: 'Ngày lập', dataIndex: 'NgayLap', render: formatDate },
  { title: 'Khách hàng', dataIndex: 'TenKhachHang', render: (v) => v || 'Khách vãng lai' },
  { title: 'Thu ngân', dataIndex: 'TenNhanVien' },
  { title: 'Hình thức', dataIndex: 'HinhThucThanhToan' },
  { title: 'Tổng tiền', dataIndex: 'TongTien', align: 'right', render: formatVND }
];

export default function InvoiceHistory({ open, onClose, onSelect, paymentOptions }) {
  const notify = useNotify();
  const [range, setRange] = useState(null);
  const [method, setMethod] = useState('');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const listRequest = useRef(0);
  const detailRequest = useRef(0);

  useEffect(() => {
    if (!open) {
      detailRequest.current += 1;
      return;
    }
    const params = new URLSearchParams();
    if (range?.[0]) params.set('fromDate', range[0].format('YYYY-MM-DD'));
    if (range?.[1]) params.set('toDate', range[1].format('YYYY-MM-DD'));
    if (method) params.set('paymentMethod', method);
    const id = ++listRequest.current;
    setLoading(true);
    setRows([]);
    api(`/invoices?${params}`)
      .then((res) => { if (id === listRequest.current) setRows(res.data); })
      .catch((err) => { if (id === listRequest.current) notify(err.message, 'error'); })
      .finally(() => { if (id === listRequest.current) setLoading(false); });
  }, [open, range, method]);

  const view = async (invoiceId) => {
    const id = ++detailRequest.current;
    try {
      const res = await api(`/invoices/${invoiceId}`);
      if (id === detailRequest.current) onSelect(res.data);
    } catch (err) {
      notify(`Lỗi xem hóa đơn: ${err.message}`, 'error');
    }
  };

  return (
    <Drawer open={open} onClose={onClose} title="Lịch sử hóa đơn" width="min(820px, 100vw)">
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
        <DatePicker.RangePicker value={range} onChange={setRange} format="DD/MM/YYYY" />
        <Select value={method} onChange={setMethod} style={{ minWidth: 260 }}
          options={[{ value: '', label: 'Tất cả hình thức' }, ...paymentOptions]} />
      </div>
      <Table rowKey="MaHoaDon" size="small" loading={loading} columns={columns} dataSource={rows}
        scroll={{ x: 'max-content' }} locale={{ emptyText: 'Không có hóa đơn nào khớp bộ lọc.' }}
        pagination={{ pageSize: 15, showSizeChanger: false }}
        onRow={(row) => ({
          tabIndex: 0,
          style: { cursor: 'pointer' },
          onClick: () => view(row.MaHoaDon),
          onKeyDown: (e) => { if (e.key === 'Enter') view(row.MaHoaDon); }
        })} />
    </Drawer>
  );
}
