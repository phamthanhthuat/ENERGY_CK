import { A, Ic, useState, useEffect, useMemo, useCallback, useApp, api, post, formatDate, useNotify } from '../core';

const { Card, Table, Button, InputNumber, Input, Alert, Switch, Statistic, Empty, Modal, Tag, Tabs, Space, Popconfirm, Descriptions } = A;

const PENDING = 'Chờ Giám đốc duyệt lệch > 2%';

function statusTag(status, short) {
  if (status === PENDING) return <Tag color="warning" bordered={false}>{short ? 'Chờ duyệt (> 2%)' : status}</Tag>;
  if (status === 'Bị từ chối') return <Tag color="error" bordered={false}>{status}</Tag>;
  return <Tag color="success" bordered={false}>{status}</Tag>;
}

const signed = (d) => (d > 0 ? `+${d}` : `${d}`);

function StockCheckForm({ onSaved }) {
  const notify = useNotify();
  const { modal } = A.App.useApp();
  const [products, setProducts] = useState([]);
  const [actual, setActual] = useState({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [onlyDiff, setOnlyDiff] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api('/products');
      setProducts(res.data);
      setActual({});
    } catch (err) {
      console.error('Lỗi tải danh sách kiểm kê:', err);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  const real = (p) => (actual[p.MaSanPham] === undefined ? p.SoLuongTon : actual[p.MaSanPham]);
  const diffCount = useMemo(() => products.filter((p) => real(p) !== p.SoLuongTon).length, [products, actual]);
  const diffTotal = useMemo(() => products.reduce((s, p) => s + (real(p) - p.SoLuongTon), 0), [products, actual]);

  const rows = products.filter((p) =>
    (!keyword || p.TenSanPham.toLowerCase().includes(keyword.toLowerCase())) &&
    (!onlyDiff || real(p) !== p.SoLuongTon));

  const save = () => {
    modal.confirm({
      title: 'Lưu kết quả kiểm kê?',
      content: `Có ${diffCount} sản phẩm chênh lệch. Nếu sai lệch vượt 2% hệ thống sẽ chuyển sang chờ Giám đốc duyệt.`,
      okText: 'Lưu kết quả', cancelText: 'Hủy',
      onOk: async () => {
        setSaving(true);
        try {
          const res = await post('/inventory/stock-check', {
            items: products.map((p) => ({ MaSanPham: p.MaSanPham, SoLuongThucTe: Number(real(p)) || 0 })),
            GhiChu: 'Kiểm kê kho hàng định kỳ'
          });
          notify(res.message, res.trangThai && res.trangThai.includes('Chờ') ? 'warning' : 'success');
          load();
          if (onSaved) onSaved();
        } catch (err) {
          notify(err.message, 'error');
        } finally {
          setSaving(false);
        }
      }
    });
  };

  const columns = [
    { title: 'Mã SP', dataIndex: 'MaSanPham', width: 90, render: (v) => <span className="muted-code">#{v}</span> },
    { title: 'Tên sản phẩm', dataIndex: 'TenSanPham', render: (v) => <strong>{v}</strong> },
    { title: 'Danh mục', dataIndex: 'TenDanhMuc', responsive: ['lg'] },
    { title: 'Số lượng hệ thống', dataIndex: 'SoLuongTon', align: 'right', width: 160 },
    {
      title: 'Số lượng thực tế', align: 'right', width: 170,
      render: (_, p) => <InputNumber min={0} precision={0} value={real(p)} onChange={(v) => setActual((prev) => ({ ...prev, [p.MaSanPham]: v === null ? 0 : v }))} />
    },
    {
      title: 'Chênh lệch', align: 'right', width: 130,
      render: (_, p) => {
        const d = real(p) - p.SoLuongTon;
        return <b className={d < 0 ? 'text-danger' : d > 0 ? 'text-primary' : 'text-muted'}>{d > 0 ? `+${d}` : d}</b>;
      }
    }
  ];

  return (
    <Card title="Kiểm kê kho hàng định kỳ & báo cáo lệch kho (QD03)"
      extra={<Button type="primary" icon={<Ic.Save />} loading={saving} onClick={save}>Lưu kết quả kiểm kê</Button>}>
      <Alert type="error" showIcon style={{ marginBottom: 18 }}
        message={<span><b>Quy định QD03:</b> kiểm kê ghi nhận số lượng thực tế. Nếu tỷ lệ sai lệch <b>vượt 2%</b> tổng kho, hệ thống chuyển sang <b>"Chờ Giám đốc duyệt lệch &gt; 2%"</b> trước khi cân chỉnh tồn kho.</span>} />
      <div className="mini-stats">
        <Statistic title="Tổng số sản phẩm" value={products.length} />
        <Statistic title="Sản phẩm chênh lệch" value={diffCount} valueStyle={{ color: diffCount ? '#e5484d' : undefined }} />
        <Statistic title="Tổng chênh lệch" value={diffTotal} prefix={diffTotal > 0 ? '+' : ''} />
      </div>
      <div className="filter-bar">
        <Input allowClear={{ clearIcon: <Ic.CircleX /> }} prefix={<Ic.Search />} placeholder="Tìm theo tên sản phẩm..." value={keyword} onChange={(e) => setKeyword(e.target.value)} style={{ width: 280 }} />
        <label className="switch-label"><Switch size="small" checked={onlyDiff} onChange={setOnlyDiff} /> Chỉ hiện sản phẩm chênh lệch</label>
      </div>
      <Table size="middle" rowKey="MaSanPham" columns={columns} dataSource={rows} loading={loading}
        pagination={{ pageSize: 10, hideOnSinglePage: true, showSizeChanger: false }} scroll={{ x: 760 }}
        locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Không có sản phẩm." /> }} />
    </Card>
  );
}

function StockCheckHistory({ canApprove, refreshKey }) {
  const notify = useNotify();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState(null);
  const [onlyDiff, setOnlyDiff] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try { setRows((await api('/inventory/stock-checks')).data); } catch (err) { notify(err.message, 'error'); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load, refreshKey]);

  const viewDetail = async (id) => {
    try { setOnlyDiff(true); setDetail((await api(`/inventory/stock-checks/${id}`)).data); } catch (err) { notify(err.message, 'error'); }
  };

  const decide = async (id, action) => {
    setBusy(true);
    try {
      const res = await post(`/inventory/stock-checks/${id}/approve`, { action });
      notify(res.message, 'success');
      setDetail(null);
      load();
    } catch (err) {
      notify(err.message, 'error');
      load();
    } finally { setBusy(false); }
  };

  const approveButtons = (r, size) => (
    <Space size={6}>
      <Popconfirm title={`Phê duyệt phiếu kiểm kê #KK${r.MaKiemKe}?`} description="Tồn kho sẽ được cân chỉnh theo chênh lệch đã ghi nhận." okText="Duyệt" cancelText="Hủy" onConfirm={() => decide(r.MaKiemKe, 'approve')}>
        <Button size={size} type="primary" icon={<Ic.Check />} loading={busy}>Duyệt</Button>
      </Popconfirm>
      <Popconfirm title={`Từ chối phiếu kiểm kê #KK${r.MaKiemKe}?`} description="Tồn kho giữ nguyên." okText="Từ chối" cancelText="Hủy" okButtonProps={{ danger: true }} onConfirm={() => decide(r.MaKiemKe, 'reject')}>
        <Button size={size} danger icon={<Ic.X />} loading={busy}>Từ chối</Button>
      </Popconfirm>
    </Space>
  );

  const columns = [
    { title: 'Mã phiếu', dataIndex: 'MaKiemKe', width: 95, render: (v) => <strong>#KK{v}</strong>, sorter: (a, b) => a.MaKiemKe - b.MaKiemKe, defaultSortOrder: 'descend' },
    { title: 'Ngày kiểm kê', dataIndex: 'NgayKiemKe', width: 140, render: (v) => <span style={{ whiteSpace: 'nowrap' }}>{formatDate(v)}</span> },
    { title: 'Người kiểm kê', dataIndex: 'TenNhanVien', width: 140, ellipsis: true },
    { title: 'SP lệch', dataIndex: 'SoSanPhamLech', align: 'right', width: 80 },
    { title: 'Tổng lệch', dataIndex: 'TongChenhLechSL', align: 'right', width: 95 },
    {
      title: 'Tỷ lệ lệch', align: 'right', width: 95,
      render: (_, r) => (Number(r.TongHeThong) > 0 ? `${((Number(r.TongChenhLechSL) / Number(r.TongHeThong)) * 100).toFixed(2)}%` : '0%')
    },
    { title: 'Trạng thái', dataIndex: 'TrangThai', width: 140, render: (v) => <span style={{ whiteSpace: 'nowrap' }}>{statusTag(v, true)}</span> },
    {
      title: 'Thao tác', fixed: 'right', width: canApprove ? 280 : 110,
      render: (_, r) => (
        <Space size={6}>
          <Button size="small" icon={<Ic.Eye />} onClick={() => viewDetail(r.MaKiemKe)}>Chi tiết</Button>
          {canApprove && r.TrangThai === PENDING && approveButtons(r, 'small')}
        </Space>
      )
    }
  ];

  const detailRows = detail ? detail.items.filter((i) => !onlyDiff || Number(i.ChenhLech) !== 0) : [];
  const pending = detail && detail.TrangThai === PENDING;

  return (
    <Card title={canApprove ? 'Duyệt phiếu kiểm kê & lịch sử (QD03)' : 'Lịch sử kiểm kê'}>
      {canApprove && (
        <Alert type="error" showIcon style={{ marginBottom: 18 }}
          message={<span><b>Quy định QD03:</b> phiếu có tỷ lệ lệch <b>vượt 2%</b> tổng kho chỉ được cân chỉnh tồn kho sau khi Giám đốc <b>phê duyệt</b>. Từ chối thì tồn kho giữ nguyên.</span>} />
      )}
      <Table size="middle" rowKey="MaKiemKe" columns={columns} dataSource={rows} loading={loading} scroll={{ x: canApprove ? 1000 : 830 }}
        pagination={{ pageSize: 10, hideOnSinglePage: true, showSizeChanger: false }}
        locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có phiếu kiểm kê nào." /> }} />

      <Modal open={!!detail} width={760} destroyOnHidden title={detail ? `Chi tiết phiếu kiểm kê #KK${detail.MaKiemKe}` : ''} onCancel={() => setDetail(null)}
        footer={detail && (
          <Space>
            {canApprove && pending && approveButtons(detail, 'middle')}
            <Button onClick={() => setDetail(null)}>Đóng</Button>
          </Space>
        )}>
        {detail && (
          <>
            <Descriptions size="small" column={2} style={{ margin: '12px 0' }}
              items={[
                { key: 'a', label: 'Người kiểm kê', children: detail.TenNhanVien },
                { key: 'b', label: 'Trạng thái', children: statusTag(detail.TrangThai) },
                { key: 'c', label: 'Ngày kiểm kê', children: formatDate(detail.NgayKiemKe) },
                { key: 'd', label: 'Tỷ lệ lệch', children: <b>{detail.tyLeLech}%</b> },
                { key: 'e', label: 'Ghi chú', span: 2, children: detail.GhiChu || '-' }
              ]} />
            <div className="filter-bar">
              <label className="switch-label"><Switch size="small" checked={onlyDiff} onChange={setOnlyDiff} /> Chỉ hiện sản phẩm chênh lệch</label>
            </div>
            <Table size="small" rowKey="MaSanPham" dataSource={detailRows} pagination={{ pageSize: 8, hideOnSinglePage: true, showSizeChanger: false }}
              locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Không có sản phẩm chênh lệch." /> }}
              columns={[
                { title: 'Sản phẩm', dataIndex: 'TenSanPham' },
                { title: 'Hệ thống', dataIndex: 'SoLuongHeThong', align: 'right', width: 90 },
                { title: 'Thực tế', dataIndex: 'SoLuongThucTe', align: 'right', width: 90 },
                {
                  title: 'Chênh lệch', dataIndex: 'ChenhLech', align: 'right', width: 110,
                  render: (v) => <b className={v < 0 ? 'text-danger' : v > 0 ? 'text-primary' : 'text-muted'}>{signed(Number(v))}</b>
                },
                ...(pending ? [{ title: 'Tồn hiện tại', dataIndex: 'TonHienTai', align: 'right', width: 110 }] : [])
              ]} />
          </>
        )}
      </Modal>
    </Card>
  );
}

export default function StockCheckView() {
  const { user } = useApp();
  const [refreshKey, setRefreshKey] = useState(0);
  if (Number(user.MaVaiTro) === 1) return <StockCheckHistory canApprove />;
  return (
    <Tabs className="inventory-tabs" destroyInactiveTabPane items={[
      { key: 'new', label: 'Kiểm kê mới', children: <StockCheckForm onSaved={() => setRefreshKey((k) => k + 1)} /> },
      { key: 'history', label: 'Lịch sử kiểm kê', children: <StockCheckHistory canApprove={false} refreshKey={refreshKey} /> }
    ]} />
  );
}
