import {
  A, Ic, useState, useEffect, useCallback, useApp, api, post, put, formatDate, formatDay, formatVND,
  getPrinterSettings, PRINTER_KEY, usePrint, useNotify
} from '../core';
import { TestReceipt } from '../Receipt';

const { Card, Tabs, Table, Tag, Button, Modal, Form, Input, Select, InputNumber, Checkbox, Popconfirm, Alert, Space, Empty } = A;

const PERMISSION_LIMITS = {
  1: ['BAO_CAO_DOANH_THU', 'DUYET_NHAP_KHO', 'DUYET_KHUYEN_MAI', 'QUAN_LY_CHINH_SACH_GIA'],
  2: ['BAN_HANG', 'DOI_TRA', 'TRA_CUU_SP'],
  3: ['QUAN_LY_KHO', 'NHAP_KHO', 'KIEM_KE', 'TRA_CUU_SP', 'BAO_CAO_TON_KHO'],
  4: ['DOI_SOAT_COD', 'BAO_CAO_DOANH_THU', 'KHACH_HANG'],
  5: ['QUAN_TRI_HE_THONG', 'AUDIT_LOG', 'BACKUP_RESTORE']
};

const ROLE_OPTIONS = [
  { value: 1, label: 'Giám đốc' }, { value: 2, label: 'Thu ngân' }, { value: 3, label: 'Thủ kho' },
  { value: 4, label: 'Kế toán' }, { value: 5, label: 'Quản trị viên' }
];

const Empty0 = <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Không có dữ liệu." />;

function UsersTab() {
  const notify = useNotify();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const { user } = useApp();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm();

  const load = useCallback(async () => {
    setLoading(true);
    try { setRows((await api('/system/employees')).data); }
    catch (err) { console.error('Lỗi tải nhân viên:', err); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const toggle = async (id) => {
    try { notify((await put(`/system/employees/${id}/toggle-status`)).message, 'success'); load(); }
    catch (err) { notify(err.message, 'error'); }
  };

  const submit = async (v) => {
    setSaving(true);
    try {
      const body = { ...v, MaVaiTro: Number(v.MaVaiTro) };
      const res = editing ? await put(`/system/employees/${editing.MaNhanVien}`, body) : await post('/system/employees', body);
      notify(res.message, 'success');
      setOpen(false);
      load();
    } catch (err) { notify(err.message, 'error'); }
    finally { setSaving(false); }
  };

  const openForm = (record) => {
    setEditing(record || null);
    form.resetFields();
    form.setFieldsValue(record
      ? { HoTen: record.HoTen, SoDienThoai: record.SoDienThoai, TenDangNhap: record.TenDangNhap, MaVaiTro: record.MaVaiTro, MatKhau: '' }
      : { MatKhau: '123456', MaVaiTro: 2 });
    setOpen(true);
  };

  const columns = [
    { title: 'Mã', dataIndex: 'MaNhanVien', width: 70, render: (v) => <span className="muted-code">#{v}</span> },
    { title: 'Họ tên', dataIndex: 'HoTen', render: (v) => <strong>{v}</strong> },
    { title: 'Tên đăng nhập', dataIndex: 'TenDangNhap', render: (v) => <Tag className="code-tag">{v}</Tag> },
    { title: 'Số điện thoại', dataIndex: 'SoDienThoai' },
    { title: 'Vai trò', dataIndex: 'TenVaiTro', render: (v) => <Tag color="blue" bordered={false}>{v}</Tag> },
    { title: 'Trạng thái', dataIndex: 'TrangThai', render: (v) => Number(v) === 1 ? <Tag color="success" bordered={false}>Hoạt động</Tag> : <Tag color="error" bordered={false}>Đã khóa</Tag> },
    {
      title: 'Thao tác', width: 210,
      render: (_, r) => {
        const active = Number(r.TrangThai) === 1;
        return (
          <Space size={6}>
            <Button size="small" icon={<Ic.Pencil />} onClick={() => openForm(r)}>Sửa</Button>
            <Popconfirm title={active ? 'Khóa tài khoản này?' : 'Mở khóa tài khoản này?'} okText="Đồng ý" cancelText="Hủy" onConfirm={() => toggle(r.MaNhanVien)}>
              <Button size="small" disabled={r.MaNhanVien === user.MaNhanVien} icon={active ? <Ic.Lock /> : <Ic.LockOpen />}>{active ? 'Khóa TK' : 'Mở khóa'}</Button>
            </Popconfirm>
          </Space>
        );
      }
    }
  ];

  return (
    <>
      <div className="tab-head">
        <h3>Danh sách nhân viên</h3>
        <Button type="primary" icon={<Ic.UserPlus />} onClick={() => openForm(null)}>Thêm nhân viên</Button>
      </div>
      <Table size="middle" rowKey="MaNhanVien" columns={columns} dataSource={rows} loading={loading} pagination={{ pageSize: 8, hideOnSinglePage: true }} scroll={{ x: 760 }} locale={{ emptyText: Empty0 }} />
      <Modal open={open} title={editing ? `Sửa nhân viên #${editing.MaNhanVien}` : 'Thêm tài khoản nhân viên'} width={460} destroyOnHidden onCancel={() => setOpen(false)} okText={editing ? 'Lưu thay đổi' : 'Tạo tài khoản'} cancelText="Hủy" confirmLoading={saving} onOk={() => form.submit()}>
        <Form form={form} layout="vertical" onFinish={submit} requiredMark="optional" style={{ marginTop: 16 }}>
          <Form.Item name="HoTen" label="Họ và tên" rules={[{ required: true, message: 'Nhập họ tên' }]}><Input /></Form.Item>
          <Form.Item name="SoDienThoai" label="Số điện thoại" rules={[{ required: true, message: 'Nhập số điện thoại' }]}><Input /></Form.Item>
          <Form.Item name="TenDangNhap" label="Tên đăng nhập" rules={[{ required: true, message: 'Nhập tên đăng nhập' }]}><Input autoComplete="off" disabled={!!editing} /></Form.Item>
          {editing ? (
            <Form.Item name="MatKhau" label="Đặt lại mật khẩu (bỏ trống nếu giữ nguyên)" rules={[{ min: 6, message: 'Mật khẩu từ 6 ký tự' }]}><Input.Password autoComplete="new-password" placeholder="Mật khẩu mới" /></Form.Item>
          ) : (
            <Form.Item name="MatKhau" label="Mật khẩu ban đầu" rules={[{ required: true, message: 'Nhập mật khẩu' }]}><Input.Password autoComplete="new-password" /></Form.Item>
          )}
          <Form.Item name="MaVaiTro" label="Vai trò chức vụ" rules={[{ required: true }]}><Select options={ROLE_OPTIONS} disabled={!!editing && editing.MaNhanVien === user.MaNhanVien} /></Form.Item>
        </Form>
      </Modal>
    </>
  );
}

// ---------- 2. RBAC ----------
function RbacTab() {
  const notify = useNotify();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try { setData((await api('/system/roles-permissions')).data); }
    catch (err) { console.error('Lỗi tải RBAC:', err); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const toggle = async (roleId, code, checked) => {
    let perms = data.rolePermissions.filter((p) => p.MaVaiTro === roleId).map((p) => p.MaChucNang);
    perms = checked ? Array.from(new Set([...perms, code])) : perms.filter((p) => p !== code);
    try {
      await post('/system/roles-permissions', { roleId, permissions: perms });
      notify('Cập nhật phân quyền chức năng thành công!', 'success');
      load();
    } catch (err) { notify(err.message, 'error'); }
  };

  if (!data) return <Table loading={loading} dataSource={[]} columns={[]} />;
  const columns = [
    { title: 'Chức năng hệ thống', fixed: 'left', width: 300, render: (_, f) => <div><Tag className="code-tag">{f.MaChucNang}</Tag><div className="cell-sub">{f.TenChucNang}</div></div> },
    ...data.roles.map((r) => ({
      title: r.TenVaiTro, align: 'center', width: 120,
      render: (_, f) => {
        const has = data.rolePermissions.some((p) => p.MaVaiTro === r.MaVaiTro && p.MaChucNang === f.MaChucNang);
        const allowed = (PERMISSION_LIMITS[r.MaVaiTro] || []).includes(f.MaChucNang);
        return <Checkbox checked={has} disabled={r.MaVaiTro === 1 || !allowed} onChange={(e) => toggle(r.MaVaiTro, f.MaChucNang, e.target.checked)} />;
      }
    }))
  ];
  return (
    <>
      <div className="tab-head"><div><h3>Ma trận phân quyền chức năng theo 5 vai trò</h3><p>Kiểm soát quyền truy cập chi tiết của Giám đốc, Thu ngân, Thủ kho, Kế toán và Admin.</p></div></div>
      <Table size="middle" rowKey="MaChucNang" columns={columns} dataSource={data.functions} loading={loading} pagination={false} scroll={{ x: 900 }} />
    </>
  );
}

function PolicyTab() {
  const notify = useNotify();
  const [value, setValue] = useState(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    api('/pricing-policy').then((r) => setValue(r.data.wholesaleThreshold)).catch((e) => notify(`Không tải được chính sách giá: ${e.message}`, 'error'));
  }, []);
  const save = async () => {
    setSaving(true);
    try { notify((await put('/system/parameters/SO_LUONG_AP_DUNG_GIA_SI', { GiaTri: String(value) })).message, 'success'); }
    catch (err) { notify(err.message, 'error'); }
    finally { setSaving(false); }
  };
  return (
    <>
      <div className="tab-head"><div><h3>Chính sách giá bán (QD01)</h3><p>Cấu hình số lượng tối thiểu để áp dụng giá sỉ. Giá lẻ và giá sỉ theo từng sản phẩm được quản lý tại mục Kho & Sản phẩm.</p></div></div>
      <Card className="inner-card">
        <div className="policy-row">
          <div><b>Ngưỡng giá bán sỉ</b><div className="cell-sub"><Tag className="code-tag">SO_LUONG_AP_DUNG_GIA_SI</Tag></div></div>
          <InputNumber min={2} step={1} value={value} onChange={setValue} addonAfter="sản phẩm" />
          <span className="muted">Đạt ngưỡng trở lên áp dụng giá sỉ; thấp hơn áp dụng giá lẻ.</span>
          <Button type="primary" loading={saving} disabled={value === null} onClick={save}>Lưu chính sách</Button>
        </div>
      </Card>
    </>
  );
}

function PromotionsTab() {
  const notify = useNotify();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const load = useCallback(async () => {
    setLoading(true);
    try { setRows((await api('/promotions/pending')).data); }
    catch (err) { notify(`Không tải được khuyến mãi chờ duyệt: ${err.message}`, 'error'); }
    finally { setLoading(false); }
  }, [notify]);
  useEffect(() => { load(); }, []);
  const review = async (id, action) => {
    try { notify((await api(`/promotions/${id}/approval`, { method: 'PUT', body: JSON.stringify({ action }) })).message, 'success'); load(); }
    catch (err) { notify(err.message, 'error'); }
  };
  const columns = [
    { title: 'Mã', dataIndex: 'MaCode', render: (v) => <Tag className="code-tag">{v}</Tag> },
    { title: 'Tên chương trình', dataIndex: 'TenKhuyenMai' },
    { title: 'Mức giảm', dataIndex: 'PhanTramGiam', render: (v) => <b>-{v}%</b> },
    { title: 'Hiệu lực', render: (_, p) => `${formatDay(p.NgayBatDau)} – ${formatDay(p.NgayKetThuc)}` },
    { title: 'Trạng thái', dataIndex: 'TrangThai', render: (v) => <Tag color="warning" bordered={false}>{v}</Tag> },
    {
      title: 'Thao tác', width: 190,
      render: (_, p) => (
        <Space>
          <Popconfirm title="Phê duyệt chương trình khuyến mãi này?" okText="Duyệt" cancelText="Hủy" onConfirm={() => review(p.MaKhuyenMai, 'approve')}><Button size="small" type="primary">Duyệt</Button></Popconfirm>
          <Popconfirm title="Từ chối chương trình khuyến mãi này?" okText="Từ chối" cancelText="Hủy" okButtonProps={{ danger: true }} onConfirm={() => review(p.MaKhuyenMai, 'reject')}><Button size="small" danger>Từ chối</Button></Popconfirm>
        </Space>
      )
    }
  ];
  return (
    <>
      <div className="tab-head"><div><h3>Chương trình khuyến mãi chờ phê duyệt (QD05)</h3><p>Đề xuất chỉ được áp dụng tại POS sau khi Giám đốc phê duyệt.</p></div></div>
      <Table size="middle" rowKey="MaKhuyenMai" columns={columns} dataSource={rows} loading={loading} pagination={false} scroll={{ x: 760 }}
        locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Không có chương trình khuyến mãi nào chờ duyệt." /> }} />
    </>
  );
}

function ParamsTab() {
  const notify = useNotify();
  const [rows, setRows] = useState([]);
  const [values, setValues] = useState({});
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    setLoading(true);
    api('/system/parameters').then((r) => { setRows(r.data); setValues(Object.fromEntries(r.data.map((p) => [p.MaThamSo, p.GiaTri]))); })
      .catch((e) => console.error('Lỗi tải tham số:', e)).finally(() => setLoading(false));
  }, []);
  const save = async (key) => {
    try { notify((await put(`/system/parameters/${key}`, { GiaTri: values[key] })).message, 'success'); }
    catch (err) { notify(err.message, 'error'); }
  };
  const columns = [
    { title: 'Mã tham số', dataIndex: 'MaThamSo', width: 260, render: (v) => <Tag className="code-tag">{v}</Tag> },
    { title: 'Giá trị', width: 240, render: (_, p) => <Input value={values[p.MaThamSo]} onChange={(e) => setValues((prev) => ({ ...prev, [p.MaThamSo]: e.target.value }))} onPressEnter={() => save(p.MaThamSo)} /> },
    { title: 'Mô tả quy định', dataIndex: 'MoTa', render: (v) => <span className="muted">{v || ''}</span> },
    { title: 'Thao tác', width: 100, render: (_, p) => <Button size="small" type="primary" onClick={() => save(p.MaThamSo)}>Lưu</Button> }
  ];
  return (
    <>
      <div className="tab-head"><h3>Cấu hình tham số hệ thống (bảng THAM_SO)</h3></div>
      <Table size="middle" rowKey="MaThamSo" columns={columns} dataSource={rows} loading={loading} pagination={false} scroll={{ x: 760 }} locale={{ emptyText: Empty0 }} />
    </>
  );
}

function PrinterTab() {
  const notify = useNotify();
  const print = usePrint();
  const [form] = Form.useForm();
  const [status, setStatus] = useState('');
  const describe = (s) => `K${s.paperWidth}, cỡ chữ ${s.fontSize}px, lề ${s.margin}mm`;
  useEffect(() => { const s = getPrinterSettings(); form.setFieldsValue(s); setStatus(`Cài đặt hiện tại: ${describe(s)}.`); }, []);
  const save = (s) => {
    localStorage.setItem(PRINTER_KEY, JSON.stringify(s));
    setStatus(`Đã lưu: ${describe(s)}.`);
    notify('Đã lưu cài đặt máy in nhiệt.', 'success');
  };
  return (
    <>
      <div className="tab-head"><div><h3>Cài đặt máy in nhiệt K80 (YCHT02, YCHT03)</h3><p>Chọn khổ cuộn, cỡ chữ và lề in. Khi in hóa đơn, hộp thoại in của hệ điều hành sẽ mở để chọn máy in đã cài đặt.</p></div></div>
      <Form form={form} layout="vertical" onFinish={save} style={{ maxWidth: 720 }}>
        <div className="form-grid-3">
          <Form.Item name="paperWidth" label="Khổ giấy"><Select options={[{ value: '80', label: 'K80 — cuộn 80 mm' }, { value: '58', label: 'K58 — cuộn 58 mm' }]} /></Form.Item>
          <Form.Item name="fontSize" label="Cỡ chữ hóa đơn"><Select options={[{ value: '11', label: 'Nhỏ — 11 px' }, { value: '12', label: 'Tiêu chuẩn — 12 px' }, { value: '14', label: 'Lớn — 14 px' }]} /></Form.Item>
          <Form.Item name="margin" label="Lề giấy"><Select options={[{ value: '0', label: 'Không lề' }, { value: '1', label: 'Hẹp — 1 mm' }, { value: '2', label: 'Tiêu chuẩn — 2 mm' }, { value: '3', label: 'Rộng — 3 mm' }]} /></Form.Item>
        </div>
        <Space>
          <Button type="primary" htmlType="submit" icon={<Ic.Save />}>Lưu cài đặt</Button>
          <Button icon={<Ic.Printer />} onClick={() => { const s = form.getFieldsValue(); localStorage.setItem(PRINTER_KEY, JSON.stringify(s)); print(<TestReceipt />); }}>In thử hóa đơn</Button>
        </Space>
        <p className="muted" style={{ marginTop: 12 }} aria-live="polite">{status}</p>
      </Form>
    </>
  );
}

// ---------- 7. Audit ----------
function AuditTab() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    setLoading(true);
    api('/system/audit-logs').then((r) => setRows(r.data)).catch((e) => console.error('Lỗi tải audit log:', e)).finally(() => setLoading(false));
  }, []);
  const columns = [
    { title: 'Thời gian', dataIndex: 'ThoiGian', width: 160, render: (v) => formatDate(v) },
    { title: 'Nhân viên', dataIndex: 'TenNhanVien', width: 200, render: (v) => <strong>{v || 'Hệ thống'}</strong> },
    { title: 'Hành động', dataIndex: 'HanhDong', width: 200, render: (v) => <Tag color="blue" bordered={false}>{v}</Tag> },
    { title: 'Chi tiết', dataIndex: 'ChiTiet', render: (v) => v || '-' }
  ];
  return (
    <>
      <div className="tab-head"><h3>Nhật ký hoạt động hệ thống (Audit Trail)</h3></div>
      <Table size="middle" rowKey={(r, i) => r.MaNhatKy || i} columns={columns} dataSource={rows} loading={loading}
        pagination={{ pageSize: 12, showSizeChanger: false }} scroll={{ x: 760 }} locale={{ emptyText: Empty0 }} />
    </>
  );
}

function BackupTab({ result, onBackup, busy }) {
  return (
    <>
      <div className="tab-head"><div><h3>Sao lưu & phục hồi dữ liệu CSDL (YCHT02)</h3><p>Xuất dữ liệu toàn bộ các bảng trong CSDL ENERGY STORE ra file JSON để lưu trữ dự phòng.</p></div></div>
      <Button type="primary" size="large" icon={<Ic.CloudDownload />} loading={busy} onClick={onBackup}>Tiến hành sao lưu dữ liệu ngay</Button>
      {result && (
        <Alert style={{ marginTop: 18, maxWidth: 760 }} type="success" showIcon message="Sao lưu thành công!"
          description={<div>
            <div>File sao lưu: <Tag className="code-tag">{result.filename}</Tag></div>
            <div style={{ margin: '6px 0 10px' }}>Đường dẫn lưu trữ: <Tag className="code-tag">{result.filePath}</Tag></div>
            <Button size="small" type="primary" icon={<Ic.Download />} onClick={() => {
              const blob = new Blob([JSON.stringify(result.backupData, null, 2)], { type: 'application/json' });
              const a = document.createElement('a');
              a.href = URL.createObjectURL(blob); a.download = result.filename; a.click();
              setTimeout(() => URL.revokeObjectURL(a.href), 1000);
            }}>Tải file JSON sao lưu về máy</Button>
          </div>} />
      )}
    </>
  );
}

export default function AdminView({ params }) {
  const { user } = useApp();
  const notify = useNotify();
  const isDirector = Number(user.MaVaiTro) === 1;
  const [backup, setBackup] = useState(null);
  const [busy, setBusy] = useState(false);

  const tabs = isDirector
    ? ['policies', 'promotions']
    : ['users', 'rbac', 'params', 'printer', 'audit', 'backup'];
  const initial = params && tabs.includes(params.tab) ? params.tab : tabs[0];
  const [active, setActive] = useState(initial);
  useEffect(() => { if (params && tabs.includes(params.tab)) setActive(params.tab); }, [params]);

  const createBackup = async () => {
    setBusy(true);
    try {
      const res = await post('/system/backup');
      notify(res.message, 'success');
      setBackup(res);
      setActive('backup');
    } catch (err) { notify(err.message, 'error'); }
    finally { setBusy(false); }
  };

  const defs = {
    users: { icon: <Ic.User />, label: 'Tài khoản nhân viên', children: <UsersTab /> },
    rbac: { icon: <Ic.ShieldCheck />, label: 'Ma trận phân quyền (RBAC)', children: <RbacTab /> },
    policies: { icon: <Ic.CircleDollarSign />, label: 'Chính sách giá', children: <PolicyTab /> },
    promotions: { icon: <Ic.Tags />, label: 'Phê duyệt khuyến mãi', children: <PromotionsTab /> },
    params: { icon: <Ic.Wrench />, label: 'Tham số hệ thống', children: <ParamsTab /> },
    printer: { icon: <Ic.Printer />, label: 'Máy in nhiệt K80', children: <PrinterTab /> },
    audit: { icon: <Ic.FileSearch />, label: 'Nhật ký hoạt động', children: <AuditTab /> },
    backup: { icon: <Ic.Database />, label: 'Sao lưu & phục hồi', children: <BackupTab result={backup} onBackup={createBackup} busy={busy} /> }
  };

  const quick = [
    { icon: <Ic.Wrench />, title: 'Cấu hình hệ thống', sub: 'Tham số & thiết lập cửa hàng', run: () => setActive('params') },
    { icon: <Ic.CloudDownload />, title: 'Sao lưu dữ liệu', sub: 'Tạo bản sao lưu ngay', run: createBackup },
    { icon: <Ic.Printer />, title: 'Máy in nhiệt K80', sub: 'Khổ giấy & thiết lập in', run: () => setActive('printer') }
  ];

  return (
    <div className="stack">
      {!isDirector && (
        <div className="quick-grid">
          {quick.map((q) => (
            <button key={q.title} type="button" className="quick-card" onClick={q.run}>
              <span className="quick-icon">{q.icon}</span>
              <span className="quick-text"><b>{q.title}</b><small>{q.sub}</small></span>
              <Ic.ChevronRight className="quick-arrow" />
            </button>
          ))}
        </div>
      )}
      <Card className="admin-card">
        <Tabs activeKey={active} onChange={setActive} destroyInactiveTabPane
          items={tabs.map((k) => ({ key: k, label: <span>{defs[k].icon} {defs[k].label}</span>, children: defs[k].children }))} />
      </Card>
    </div>
  );
}
