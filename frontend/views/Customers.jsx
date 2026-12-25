import { A, Ic, useState, useEffect, useCallback, useApp, api, post, can, formatVND, formatDate, formatDay, useNotify, useDebounced } from '../core';

const { Card, Input, Button, Table, Tag, Modal, Form, InputNumber, Descriptions, List, Empty, Alert, Statistic } = A;

export function CustomerFormModal({ open, onClose, onCreated }) {
  const notify = useNotify();
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);

  const submit = async (values) => {
    setSaving(true);
    try {
      await post('/customers', {
        HoTen: values.HoTen, SoDienThoai: values.SoDienThoai,
        Email: values.Email || '', DiaChi: values.DiaChi || ''
      });
      notify('Thêm khách hàng mới thành công!', 'success');
      form.resetFields();
      onClose();
      if (onCreated) onCreated({ HoTen: values.HoTen, SoDienThoai: values.SoDienThoai });
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} title="Thêm khách hàng mới" width={440} destroyOnHidden
      onCancel={onClose} okText="Lưu khách hàng" cancelText="Hủy" confirmLoading={saving}
      onOk={() => form.submit()}>
      <Form form={form} layout="vertical" onFinish={submit} requiredMark="optional" style={{ marginTop: 16 }}>
        <Form.Item name="HoTen" label="Họ và tên" rules={[{ required: true, message: 'Vui lòng nhập họ tên' }]}>
          <Input placeholder="Họ tên khách hàng..." />
        </Form.Item>
        <Form.Item name="SoDienThoai" label="Số điện thoại" rules={[{ required: true, message: 'Vui lòng nhập số điện thoại' }]}>
          <Input placeholder="090..." inputMode="tel" />
        </Form.Item>
        <Form.Item name="Email" label="Email" rules={[{ type: 'email', message: 'Email không hợp lệ' }]}>
          <Input placeholder="email@gmail.com" />
        </Form.Item>
        <Form.Item name="DiaChi" label="Địa chỉ">
          <Input placeholder="Quận / Huyện..." />
        </Form.Item>
      </Form>
    </Modal>
  );
}

function statusTag(status) {
  if (status === 'Đang hoạt động') return <Tag color="success" bordered={false}>{status}</Tag>;
  if (status === 'Chờ duyệt') return <Tag color="warning" bordered={false}>{status}</Tag>;
  if (status === 'Hết hạn') return <Tag bordered={false}>{status}</Tag>;
  if (status === 'Chưa áp dụng') return <Tag color="processing" bordered={false}>{status}</Tag>;
  return <Tag color="error" bordered={false}>{status}</Tag>;
}

export default function CustomersView() {
  const { user } = useApp();
  const notify = useNotify();

  const [lookupPhone, setLookupPhone] = useState('');
  const [lookupResult, setLookupResult] = useState(null);
  const [lookupLoading, setLookupLoading] = useState(false);

  const [keyword, setKeyword] = useState('');
  const debounced = useDebounced(keyword, 250);
  const [customers, setCustomers] = useState([]);
  const [loadingCustomers, setLoadingCustomers] = useState(false);

  const [promotions, setPromotions] = useState([]);
  const [promoDenied, setPromoDenied] = useState(false);
  const [loadingPromos, setLoadingPromos] = useState(false);

  const [customerModal, setCustomerModal] = useState(false);
  const [promoModal, setPromoModal] = useState(false);
  const [promoSaving, setPromoSaving] = useState(false);
  const [promoForm] = Form.useForm();

  const loadCustomers = useCallback(async () => {
    setLoadingCustomers(true);
    try {
      const res = await api(`/customers?keyword=${encodeURIComponent(debounced)}`);
      setCustomers(res.data);
    } catch (err) {
      console.error('Lỗi tải khách hàng:', err);
    } finally {
      setLoadingCustomers(false);
    }
  }, [debounced]);

  const loadPromotions = useCallback(async () => {
    if (!['BAN_HANG', 'KHACH_HANG', 'DUYET_KHUYEN_MAI'].some((p) => can(user, p))) { setPromoDenied(true); return; }
    setLoadingPromos(true);
    try {
      const res = await api('/promotions');
      setPromotions(res.data);
      setPromoDenied(false);
    } catch (err) {
      if (err.status === 403) setPromoDenied(true);
      else console.error('Lỗi tải khuyến mãi:', err);
    } finally {
      setLoadingPromos(false);
    }
  }, [user]);

  useEffect(() => { loadCustomers(); }, [loadCustomers]);
  useEffect(() => { loadPromotions(); }, [loadPromotions]);

  const doLookup = async (value) => {
    const phone = (value || '').trim();
    if (!phone) {
      notify('Vui lòng nhập số điện thoại cần tra cứu.', 'warning');
      return;
    }
    setLookupLoading(true);
    setLookupResult(null);
    try {
      const res = await api(`/customers/phone/${encodeURIComponent(phone)}`);
      setLookupResult(res.data);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLookupLoading(false);
    }
  };

  const submitPromo = async (values) => {
    setPromoSaving(true);
    try {
      await post('/promotions', {
        MaCode: values.MaCode.trim().toUpperCase(),
        TenKhuyenMai: values.TenKhuyenMai,
        PhanTramGiam: Number(values.PhanTramGiam),
        NgayBatDau: new Date().toISOString(),
        NgayKetThuc: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
      });
      notify('Đã gửi đề xuất khuyến mãi, chờ Giám đốc phê duyệt.', 'success');
      promoForm.resetFields();
      setPromoModal(false);
      loadPromotions();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setPromoSaving(false);
    }
  };

  const customerColumns = [
    { title: 'Mã KH', dataIndex: 'MaKhachHang', width: 90, render: (v) => <span className="muted-code">#KH{v}</span>, sorter: (a, b) => a.MaKhachHang - b.MaKhachHang },
    { title: 'Họ tên', dataIndex: 'HoTen', render: (v) => <strong>{v}</strong> },
    { title: 'Số điện thoại', dataIndex: 'SoDienThoai' },
    { title: 'Email', dataIndex: 'Email', render: (v) => v || '-' },
    { title: 'Địa chỉ', dataIndex: 'DiaChi', ellipsis: true, width: 220, render: (v) => v || '-' },
    { title: 'Ngày tạo', dataIndex: 'NgayTao', width: 150, render: (v) => (v ? formatDate(v) : '-'), sorter: (a, b) => String(a.NgayTao || '').localeCompare(String(b.NgayTao || '')) },
    { title: 'Điểm tích lũy', dataIndex: 'DiemTichLuy', align: 'right', sorter: (a, b) => a.DiemTichLuy - b.DiemTichLuy,
      render: (v) => <Tag color="success" bordered={false}>{v} điểm</Tag> }
  ];

  const promoColumns = [
    { title: 'Mã code', dataIndex: 'MaCode', render: (v) => <Tag className="code-tag">{v}</Tag> },
    { title: 'Chương trình', dataIndex: 'TenKhuyenMai' },
    { title: 'Giảm', dataIndex: 'PhanTramGiam', width: 80, render: (v) => <b>-{v}%</b> },
    { title: 'Hạn dùng', dataIndex: 'NgayKetThuc', width: 110, render: (v) => formatDay(v) },
    { title: 'Trạng thái', dataIndex: 'TrangThai', width: 130, render: statusTag }
  ];

  return (
    <div className="stack">
      <Card title="Tra cứu nhanh khách hàng">
        <Input.Search size="large" allowClear={{ clearIcon: <Ic.CircleX /> }} enterButton="Tra cứu" loading={lookupLoading} style={{ maxWidth: 520 }}
          placeholder="Nhập số điện thoại khách hàng..." value={lookupPhone}
          onChange={(e) => setLookupPhone(e.target.value)} onSearch={doLookup} />
        {lookupResult && (
          <div className="lookup-result">
            <div className="lookup-head">
              <div>
                <h3>{lookupResult.HoTen}</h3>
                <Descriptions size="small" column={{ xs: 1, sm: 3 }} colon={false}
                  items={[
                    { key: 'p', label: 'SĐT', children: lookupResult.SoDienThoai },
                    { key: 'e', label: 'Email', children: lookupResult.Email || '-' },
                    { key: 'a', label: 'Địa chỉ', children: lookupResult.DiaChi || lookupResult.DiaChiKhach || '-' }
                  ]} />
              </div>
              <Statistic title="Điểm tích lũy" value={lookupResult.DiemTichLuy} suffix="điểm" valueStyle={{ color: '#12a150' }} />
            </div>
            <div className="lookup-orders-title">Đơn hàng gần đây</div>
            <List size="small" bordered
              locale={{ emptyText: 'Khách hàng chưa có đơn hàng.' }}
              dataSource={lookupResult.orders || []}
              renderItem={(o) => (
                <List.Item>
                  <span><b>#HD{o.MaHoaDon}</b> · {formatDate(o.NgayLap)}</span>
                  <b>{formatVND(o.TongTien)}</b>
                </List.Item>
              )} />
          </div>
        )}
      </Card>

      <div className="stack">
        <Card title="Quản lý khách hàng & điểm thưởng"
          extra={<Button type="primary" size="small" icon={<Ic.UserPlus />} onClick={() => setCustomerModal(true)}>Thêm khách</Button>}>
          <Input allowClear={{ clearIcon: <Ic.CircleX /> }} prefix={<Ic.Search />} placeholder="Tìm theo tên hoặc SĐT khách..." value={keyword}
            onChange={(e) => setKeyword(e.target.value)} style={{ marginBottom: 14, maxWidth: 360 }} />
          <Table size="middle" rowKey="MaKhachHang" columns={customerColumns} dataSource={customers} loading={loadingCustomers}
            pagination={{ pageSize: 8, hideOnSinglePage: true, showSizeChanger: false }} scroll={{ x: 960 }}
            locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Không có khách hàng nào." /> }} />
        </Card>

        <Card title="Chương trình khuyến mãi (QD05)"
          extra={(can(user, 'KHACH_HANG') || can(user, 'DUYET_KHUYEN_MAI')) && (
            <Button type="primary" size="small" icon={<Ic.Plus />} onClick={() => setPromoModal(true)}>Đề xuất mã</Button>
          )}>
          {promoDenied ? (
            <Alert type="info" showIcon message="Vai trò hiện tại không có quyền xem danh sách khuyến mãi."
              description="Danh sách này dành cho thu ngân (áp mã tại POS) và giám đốc (phê duyệt)." />
          ) : (
            <Table size="middle" rowKey="MaKhuyenMai" columns={promoColumns} dataSource={promotions} loading={loadingPromos}
              pagination={false} scroll={{ x: 520 }}
              locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có mã khuyến mãi nào." /> }} />
          )}
        </Card>
      </div>

      <CustomerFormModal open={customerModal} onClose={() => setCustomerModal(false)} onCreated={loadCustomers} />

      <Modal open={promoModal} title="Đề xuất mã khuyến mãi mới" width={440} destroyOnHidden
        onCancel={() => setPromoModal(false)} okText="Gửi đề xuất" cancelText="Hủy" confirmLoading={promoSaving}
        onOk={() => promoForm.submit()}>
        <Form form={promoForm} layout="vertical" onFinish={submitPromo} requiredMark="optional" style={{ marginTop: 16 }}>
          <Form.Item name="MaCode" label="Mã khuyến mãi" rules={[{ required: true, message: 'Vui lòng nhập mã' }]}>
            <Input placeholder="VD: ENERGY20" style={{ textTransform: 'uppercase' }} />
          </Form.Item>
          <Form.Item name="TenKhuyenMai" label="Tên chương trình" rules={[{ required: true, message: 'Vui lòng nhập tên chương trình' }]}>
            <Input placeholder="VD: Mừng khai trương" />
          </Form.Item>
          <Form.Item name="PhanTramGiam" label="Phần trăm giảm giá (1 - 100)" rules={[{ required: true, message: 'Vui lòng nhập mức giảm' }]}>
            <InputNumber min={1} max={100} addonAfter="%" style={{ width: '100%' }} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
