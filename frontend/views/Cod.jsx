import { A, Ic, useState, useEffect, useCallback, useApp, api, post, put, formatVND, formatDate, useNotify } from '../core';

const { Card, Table, Tag, Button, Alert, Popconfirm, Statistic, Empty, Space, Modal, Form, Input, Tooltip } = A;

function Stat({ tone, icon, title, value, hint }) {
  return (
    <Card className="kpi-card" styles={{ body: { padding: 18 } }}>
      <div className="kpi-row">
        <div className={`kpi-icon tone-${tone}`}>{icon}</div>
        <div className="kpi-body">
          <Statistic title={title} value={value} formatter={(v) => v} />
          {hint && <div className="kpi-hint">{hint}</div>}
        </div>
      </div>
    </Card>
  );
}

export default function CodView() {
  const { user } = useApp();
  const notify = useNotify();
  const roleId = Number(user.MaVaiTro);
  const canReconcile = [1, 4, 5].includes(roleId);
  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState({});
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api('/cod/deliveries');
      setRows(res.data);
      setSummary(res.summary || {});
    } catch (err) {
      console.error('Lỗi tải vận đơn COD:', err);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const updateStatus = async (id, status) => {
    try {
      await put(`/cod/deliveries/${id}`, { TrangThai: status });
      notify(`Cập nhật vận đơn sang trạng thái: ${status}`, 'success');
      load();
    } catch (err) { notify(err.message, 'error'); }
  };

  const openEdit = (d) => {
    setEditing(d);
    setTimeout(() => form.setFieldsValue({ DonViVanChuyen: d.DonViVanChuyen || '', MaTracking: d.MaTracking || '', GhiChu: d.GhiChu || '' }), 0);
  };

  const submitEdit = async (values) => {
    setSaving(true);
    try {
      const body = editing.TrangThaiThanhToan === 'Đã đối soát'
        ? { GhiChu: values.GhiChu || '' }
        : { DonViVanChuyen: values.DonViVanChuyen, MaTracking: values.MaTracking || '', GhiChu: values.GhiChu || '' };
      const res = await put(`/cod/deliveries/${editing.MaGiaoHang}`, body);
      notify(res.message, 'success');
      setEditing(null);
      load();
    } catch (err) { notify(err.message, 'error'); } finally { setSaving(false); }
  };

  const reconcile = async (id) => {
    try {
      const res = await post(`/cod/deliveries/${id}/reconcile`);
      notify(res.message, 'success');
      load();
    } catch (err) { notify(err.message, 'error'); }
  };

  const columns = [
    { title: 'Mã vận đơn', width: 130, render: (_, d) => <strong>#{d.HinhThucThanhToan === 'Chuyển khoản online' ? 'ONLINE' : 'COD'}{d.MaGiaoHang}</strong> },
    { title: 'Hóa đơn', dataIndex: 'MaHoaDon', width: 90, render: (v) => `#HD${v}` },
    { title: 'Đơn vị VC & tracking', width: 170, render: (_, d) => <div><b>{d.DonViVanChuyen}</b><div className="cell-sub">{d.MaTracking || 'Chưa có mã'}</div></div> },
    { title: 'Khách hàng', width: 150, render: (_, d) => <div>{d.TenKhachHang || 'Khách online'}<div className="cell-sub">{d.SdtKhachHang || ''}</div></div> },
    { title: 'Địa chỉ giao', dataIndex: 'DiaChiGiao', width: 200, ellipsis: true },
    { title: 'Hình thức TT', width: 130, render: (_, d) => d.HinhThucThanhToan === 'Chuyển khoản online' ? 'Chuyển khoản/QR' : 'COD' },
    { title: 'Số tiền', dataIndex: 'TienThuHo', align: 'right', width: 130, render: (v) => <b className="text-danger">{formatVND(v)}</b> },
    {
      title: 'Trạng thái giao hàng', dataIndex: 'TrangThai', width: 130,
      render: (v) => <Tag bordered={false} color={v === 'Thành công' ? 'warning' : v === 'Hủy/Hoàn trả' ? 'error' : 'processing'}>{v}</Tag>
    },
    {
      title: 'Trạng thái thanh toán', dataIndex: 'TrangThaiThanhToan', width: 130,
      render: (v) => <Tag bordered={false} color={v === 'Đã đối soát' ? 'success' : v === 'Chờ đối soát' ? 'warning' : 'default'}>{v}</Tag>
    },
    { title: 'Ngày đối soát', dataIndex: 'NgayDoiSoatThanhToan', width: 150, render: (v) => (v ? formatDate(v) : '-') },
    { title: 'Ghi chú', dataIndex: 'GhiChu', width: 180, ellipsis: true, render: (v) => (v ? <Tooltip title={v}>{v}</Tooltip> : '-') },
    {
      title: 'Thao tác kế toán', width: 260, fixed: 'right',
      render: (_, d) => {
        const bank = d.HinhThucThanhToan === 'Chuyển khoản online';
        return (
          <Space size={6} wrap>
            <Button size="small" icon={<Ic.Pencil />} onClick={() => openEdit(d)}>Sửa vận đơn</Button>
            {d.TrangThai === 'Đang giao' && <Button size="small" onClick={() => updateStatus(d.MaGiaoHang, 'Thành công')}>Đã giao thành công</Button>}
            {d.TrangThaiThanhToan === 'Chờ đối soát' && canReconcile && (
              <Popconfirm title={`Đối soát ${bank ? 'ngân hàng/QR' : 'COD'} cho đơn #${d.MaGiaoHang}?`} description="Thanh toán sẽ được chốt sổ theo QD04." okText="Đối soát" cancelText="Hủy" onConfirm={() => reconcile(d.MaGiaoHang)}>
                <Button size="small" type="primary" icon={<Ic.Check />}>Đối soát {bank ? 'NH/QR' : 'COD'}</Button>
              </Popconfirm>
            )}
            {d.TrangThaiThanhToan === 'Đã đối soát' && <Tag color="success" bordered={false} icon={<Ic.Lock />}>Đã chốt sổ</Tag>}
          </Space>
        );
      }
    }
  ];

  return (
    <div className="stack">
      <div className="kpi-grid kpi-grid-3">
        <Stat tone="blue" icon={<Ic.Inbox />} title="Đơn online đang giao" value={formatVND(summary.TongTienDangGiao)} />
        <Stat tone="amber" icon={<Ic.Clock />} title="Chờ đối soát" value={formatVND((summary.TongTienCODChoDoiSoat || 0) + (summary.TongTienChuyenKhoanChoDoiSoat || 0))}
          hint={`COD ${formatVND(summary.TongTienCODChoDoiSoat)} · Chuyển khoản ${formatVND(summary.TongTienChuyenKhoanChoDoiSoat)}`} />
        <Stat tone="green" icon={<Ic.CircleCheck />} title="Thanh toán đã đối soát" value={formatVND(summary.TongTienDaDoiSoat)} />
      </div>
      <Card title="Giao hàng & đối soát thanh toán đơn online (COD / QR-Banking)">
        <Alert type="info" showIcon style={{ marginBottom: 18 }}
          message={<span><b>Quy định QD04:</b> Kế toán đối chiếu tiền COD do đơn vị vận chuyển chuyển về và giao dịch chuyển khoản/QR của đơn online. Trạng thái giao hàng và đối soát thanh toán được theo dõi riêng.</span>} />
        <Table size="middle" rowKey="MaGiaoHang" columns={columns} dataSource={rows} loading={loading}
          pagination={{ pageSize: 8, hideOnSinglePage: true, showSizeChanger: false }} scroll={{ x: 1700 }}
          locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có đơn giao hàng online cần theo dõi." /> }} />
      </Card>

      <Modal open={!!editing} width={480} destroyOnHidden title={editing ? `Cập nhật vận đơn #${editing.MaGiaoHang}` : ''}
        okText="Lưu" cancelText="Hủy" confirmLoading={saving} onCancel={() => setEditing(null)} onOk={() => form.submit()}>
        {editing && editing.TrangThaiThanhToan === 'Đã đối soát' && (
          <Alert type="info" showIcon style={{ marginTop: 12 }} message="Đơn đã chốt sổ (QD04): chỉ được sửa ghi chú." />
        )}
        <Form form={form} layout="vertical" onFinish={submitEdit} style={{ marginTop: 16 }}>
          <Form.Item name="DonViVanChuyen" label="Đơn vị vận chuyển"><Input maxLength={100} disabled={editing && editing.TrangThaiThanhToan === 'Đã đối soát'} /></Form.Item>
          <Form.Item name="MaTracking" label="Mã vận đơn (tracking)"><Input maxLength={50} placeholder="VD: GHN123456789" disabled={editing && editing.TrangThaiThanhToan === 'Đã đối soát'} /></Form.Item>
          <Form.Item name="GhiChu" label="Ghi chú" style={{ marginBottom: 0 }}><Input.TextArea rows={3} maxLength={255} showCount /></Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
