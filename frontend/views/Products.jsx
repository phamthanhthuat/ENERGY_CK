import { A, Ic, useState, useEffect, useCallback, useApp, api, post, put, formatVND, moneyInput, useNotify, useDebounced } from '../core';

const { Card, Input, Select, Button, Table, Tag, Modal, Form, InputNumber, Popconfirm, Switch, Empty, Space, Upload, Tabs } = A;

const fileToBase64 = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = reject;
  reader.readAsDataURL(file);
});

function ImageField({ value, onChange }) {
  const notify = useNotify();
  const [busy, setBusy] = useState(false);
  const upload = async (file) => {
    if (file.size > 2 * 1024 * 1024) { notify('Ảnh lớn hơn 2MB, vui lòng chọn ảnh nhỏ hơn.', 'warning'); return false; }
    setBusy(true);
    try {
      const res = await post('/products-image', { filename: file.name, data: await fileToBase64(file) });
      onChange(res.url);
    } catch (err) { notify(err.message, 'error'); }
    finally { setBusy(false); }
    return false;
  };
  return (
    <div className="image-field">
      <div className="image-preview">{value ? <img src={value} alt="Ảnh sản phẩm" /> : <span>Chưa có ảnh</span>}</div>
      <Space direction="vertical" size={6}>
        <Upload accept="image/png,image/jpeg,image/webp,image/gif" showUploadList={false} beforeUpload={upload}>
          <Button loading={busy} icon={<Ic.Download />}>Chọn ảnh từ máy</Button>
        </Upload>
        {value && <Button type="text" danger size="small" icon={<Ic.Trash2 />} onClick={() => onChange(null)}>Bỏ ảnh</Button>}
        <small className="muted">PNG/JPG/WEBP/GIF, tối đa 2MB</small>
      </Space>
    </div>
  );
}

function LookupManager({ title, endpoint, idKey, nameKey, label }) {
  const notify = useNotify();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(undefined);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm();

  const load = useCallback(async () => {
    setLoading(true);
    try { setRows((await api(endpoint)).data); } catch (err) { notify(err.message, 'error'); } finally { setLoading(false); }
  }, [endpoint]);
  useEffect(() => { load(); }, [load]);

  const openForm = (record) => { setEditing(record || null); setTimeout(() => form.setFieldsValue({ name: record ? record[nameKey] : '' }), 0); };
  const submit = async ({ name }) => {
    setSaving(true);
    try {
      const res = editing ? await put(`${endpoint}/${editing[idKey]}`, { [nameKey]: name }) : await post(endpoint, { [nameKey]: name });
      notify(res.message, 'success');
      setEditing(undefined);
      load();
    } catch (err) { notify(err.message, 'error'); } finally { setSaving(false); }
  };
  const remove = async (id) => {
    try { notify((await api(`${endpoint}/${id}`, { method: 'DELETE' })).message, 'success'); load(); }
    catch (err) { notify(err.message, 'error'); }
  };

  const columns = [
    { title: 'Mã', dataIndex: idKey, width: 90, render: (v) => <span className="muted-code">#{v}</span> },
    { title: label, dataIndex: nameKey, render: (v) => <strong>{v}</strong> },
    { title: 'Thao tác', width: 160, render: (_, r) => (
      <Space size={4}>
        <Button size="small" icon={<Ic.Pencil />} onClick={() => openForm(r)}>Sửa</Button>
        <Popconfirm title={`Xóa ${label.toLowerCase()} này?`} okText="Xóa" cancelText="Hủy" okButtonProps={{ danger: true }} onConfirm={() => remove(r[idKey])}>
          <Button size="small" danger icon={<Ic.Trash2 />} />
        </Popconfirm>
      </Space>) }
  ];
  return (
    <Card title={title} extra={<Button type="primary" icon={<Ic.Plus />} onClick={() => openForm(null)}>Thêm {label.toLowerCase()}</Button>}>
      <Table size="middle" rowKey={idKey} columns={columns} dataSource={rows} loading={loading} pagination={{ pageSize: 10, hideOnSinglePage: true }}
        locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có dữ liệu." /> }} />
      <Modal open={editing !== undefined} width={420} destroyOnHidden title={editing ? `Sửa ${label.toLowerCase()} #${editing[idKey]}` : `Thêm ${label.toLowerCase()}`}
        okText="Lưu" cancelText="Hủy" confirmLoading={saving} onCancel={() => setEditing(undefined)} onOk={() => form.submit()}>
        <Form form={form} layout="vertical" onFinish={submit} style={{ marginTop: 16 }}>
          <Form.Item name="name" label={`Tên ${label.toLowerCase()}`} rules={[{ required: true, message: 'Vui lòng nhập tên' }]}><Input /></Form.Item>
        </Form>
      </Modal>
    </Card>
  );
}

function ProductList() {
  const { user } = useApp();
  const notify = useNotify();
  const canManage = Number(user.MaVaiTro) === 3;

  const [categories, setCategories] = useState([]);
  const [brands, setBrands] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [category, setCategory] = useState('');
  const [brand, setBrand] = useState('');
  const [lowOnly, setLowOnly] = useState(false);
  const debounced = useDebounced(keyword, 250);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm();

  useEffect(() => {
    (async () => {
      try {
        const [cats, brs] = await Promise.all([api('/categories'), api('/brands')]);
        setCategories(cats.data);
        setBrands(brs.data);
      } catch (err) { console.error('Lỗi tải danh mục/thương hiệu:', err); }
    })();
  }, []);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    try {
      let url = '/products?';
      if (debounced) url += `keyword=${encodeURIComponent(debounced)}&`;
      if (category) url += `categoryId=${category}&`;
      if (brand) url += `brandId=${brand}&`;
      if (lowOnly) url += 'lowStock=true&';
      const res = await api(url);
      setProducts(res.data);
    } catch (err) {
      console.error('Lỗi tải sản phẩm:', err);
    } finally {
      setLoading(false);
    }
  }, [debounced, category, brand, lowOnly]);

  useEffect(() => { loadProducts(); }, [loadProducts]);

  const openModal = (record) => {
    setEditing(record || null);
    setModalOpen(true);
    setTimeout(() => {
      form.resetFields();
      if (record) {
        form.setFieldsValue({
          TenSanPham: record.TenSanPham, MaDanhMuc: record.MaDanhMuc, MaThuongHieu: record.MaThuongHieu,
          GiaNhap: record.GiaNhap, GiaBanLe: record.GiaBanLe, GiaBanSi: record.GiaBanSi,
          SoLuongTon: record.SoLuongTon, DonViTinh: record.DonViTinh, HinhAnh: record.HinhAnh || null
        });
      } else {
        form.setFieldsValue({ SoLuongTon: 10, DonViTinh: 'Cái' });
      }
    }, 0);
  };

  const submit = async (values) => {
    if (!canManage) return;
    const payload = {
      TenSanPham: values.TenSanPham,
      MaDanhMuc: Number(values.MaDanhMuc), MaThuongHieu: Number(values.MaThuongHieu),
      GiaNhap: Number(values.GiaNhap), GiaBanLe: Number(values.GiaBanLe), GiaBanSi: Number(values.GiaBanSi),
      SoLuongTon: Number(values.SoLuongTon || 0), DonViTinh: values.DonViTinh, HinhAnh: values.HinhAnh || null
    };
    setSaving(true);
    try {
      if (editing) {
        await put(`/products/${editing.MaSanPham}`, payload);
        notify('Cập nhật sản phẩm thành công!', 'success');
      } else {
        await post('/products', payload);
        notify('Thêm sản phẩm mới thành công!', 'success');
      }
      setModalOpen(false);
      loadProducts();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id) => {
    try {
      await api(`/products/${id}`, { method: 'DELETE' });
      notify('Đã xóa sản phẩm thành công!', 'success');
      loadProducts();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const columns = [
    { title: 'Mã', dataIndex: 'MaSanPham', width: 80, sorter: (a, b) => a.MaSanPham - b.MaSanPham, render: (v) => <span className="muted-code">#{v}</span> },
    { title: 'Tên sản phẩm', dataIndex: 'TenSanPham', sorter: (a, b) => a.TenSanPham.localeCompare(b.TenSanPham, 'vi'), render: (v, r) => <div className="prod-cell">{r.HinhAnh ? <img className="prod-thumb" src={r.HinhAnh} alt="" /> : <span className="prod-thumb is-empty"><Ic.Tag /></span>}<div><strong>{v}</strong><div className="muted-code">{r.TenDanhMuc} · {r.TenThuongHieu}</div></div></div> },
    canManage && { title: 'Giá nhập (vốn)', dataIndex: 'GiaNhap', align: 'right', render: (v) => formatVND(v) },
    { title: 'Giá bán lẻ', dataIndex: 'GiaBanLe', align: 'right', sorter: (a, b) => a.GiaBanLe - b.GiaBanLe, render: (v) => <b className="text-primary">{formatVND(v)}</b> },
    { title: 'Giá bán sỉ', dataIndex: 'GiaBanSi', align: 'right', render: (v) => formatVND(v) },
    {
      title: 'Tồn kho', dataIndex: 'SoLuongTon', align: 'center', width: 130, sorter: (a, b) => a.SoLuongTon - b.SoLuongTon,
      render: (v) => v <= 5
        ? <Tag color="error" bordered={false}>{v} · Sắp hết</Tag>
        : <Tag color="success" bordered={false}>{v}</Tag>
    },
    canManage && {
      title: 'Thao tác', width: 150, fixed: 'right',
      render: (_, r) => (
        <Space size={4}>
          <Button size="small" icon={<Ic.Pencil />} onClick={() => openModal(r)}>Sửa</Button>
          <Popconfirm title="Xóa sản phẩm?" description="Bạn có chắc chắn muốn xóa sản phẩm này khỏi hệ thống?"
            okText="Xóa" cancelText="Hủy" okButtonProps={{ danger: true }} onConfirm={() => remove(r.MaSanPham)}>
            <Button size="small" danger icon={<Ic.Trash2 />} />
          </Popconfirm>
        </Space>
      )
    }
  ].filter(Boolean);

  return (
    <Card title={canManage ? 'Danh mục dụng cụ thể thao & giá bán (QD01)' : 'Tra cứu sản phẩm, giá bán & tồn kho'}
      extra={canManage && <Button type="primary" icon={<Ic.Plus />} onClick={() => openModal(null)}>Thêm sản phẩm mới</Button>}>
      <div className="filter-bar">
        <Input allowClear={{ clearIcon: <Ic.CircleX /> }} prefix={<Ic.Search />} placeholder="Tìm theo tên sản phẩm..." value={keyword}
          onChange={(e) => setKeyword(e.target.value)} style={{ width: 280 }} />
        <Select value={category} onChange={setCategory} style={{ width: 210 }}
          options={[{ value: '', label: 'Tất cả danh mục' }, ...categories.map((c) => ({ value: c.MaDanhMuc, label: c.TenDanhMuc }))]} />
        <Select value={brand} onChange={setBrand} style={{ width: 180 }}
          options={[{ value: '', label: 'Tất cả thương hiệu' }, ...brands.map((b) => ({ value: b.MaThuongHieu, label: b.TenThuongHieu }))]} />
        <label className="switch-label"><Switch size="small" checked={lowOnly} onChange={setLowOnly} /> Chỉ hiện hàng sắp hết (≤5)</label>
      </div>

      <Table size="middle" rowKey="MaSanPham" columns={columns} dataSource={products} loading={loading}
        pagination={{ pageSize: 10, showSizeChanger: true, pageSizeOptions: [10, 20, 50], showTotal: (t) => `${t} sản phẩm` }}
        scroll={{ x: canManage ? 940 : 640 }}
        locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Không tìm thấy sản phẩm nào." /> }} />

      <Modal open={modalOpen} width={640} destroyOnHidden onCancel={() => setModalOpen(false)}
        title={editing ? `Chỉnh sửa sản phẩm #${editing.MaSanPham}` : 'Thêm sản phẩm dụng cụ mới'}
        okText="Lưu sản phẩm" cancelText="Hủy" confirmLoading={saving} onOk={() => form.submit()}>
        <Form form={form} layout="vertical" onFinish={submit} requiredMark="optional" style={{ marginTop: 16 }}>
          <Form.Item name="TenSanPham" label="Tên sản phẩm dụng cụ thể thao" rules={[{ required: true, message: 'Vui lòng nhập tên sản phẩm' }]}>
            <Input placeholder="VD: Vợt cầu lông Yonex..." />
          </Form.Item>
          <div className="form-grid-2">
            <Form.Item name="MaDanhMuc" label="Danh mục" rules={[{ required: true, message: 'Chọn danh mục' }]}>
              <Select options={categories.map((c) => ({ value: c.MaDanhMuc, label: c.TenDanhMuc }))} placeholder="Chọn danh mục" />
            </Form.Item>
            <Form.Item name="MaThuongHieu" label="Thương hiệu" rules={[{ required: true, message: 'Chọn thương hiệu' }]}>
              <Select options={brands.map((b) => ({ value: b.MaThuongHieu, label: b.TenThuongHieu }))} placeholder="Chọn thương hiệu" />
            </Form.Item>
          </div>
          <div className="form-grid-3">
            <Form.Item name="GiaNhap" label="Giá nhập vốn" rules={[{ required: true, message: 'Nhập giá vốn' }]}>
              <InputNumber {...moneyInput} min={0} addonAfter="đ" style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="GiaBanLe" label="Giá bán lẻ (<10)" rules={[{ required: true, message: 'Nhập giá lẻ' }]}>
              <InputNumber {...moneyInput} min={0} addonAfter="đ" style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="GiaBanSi" label="Giá bán sỉ (≥10)" rules={[{ required: true, message: 'Nhập giá sỉ' }]}>
              <InputNumber {...moneyInput} min={0} addonAfter="đ" style={{ width: '100%' }} />
            </Form.Item>
          </div>
          <div className="form-grid-2">
            <Form.Item name="SoLuongTon" label="Số lượng tồn kho">
              <InputNumber min={0} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="DonViTinh" label="Đơn vị tính">
              <Input />
            </Form.Item>
          </div>
          <Form.Item name="HinhAnh" label="Hình ảnh sản phẩm"><ImageField /></Form.Item>
        </Form>
      </Modal>
    </Card>
  );
}

export default function ProductsView() {
  const { user } = useApp();
  if (Number(user.MaVaiTro) !== 3) return <ProductList />;
  return (
    <Tabs className="inventory-tabs" destroyInactiveTabPane items={[
      { key: 'products', label: 'Sản phẩm', children: <ProductList /> },
      { key: 'categories', label: 'Danh mục', children: <LookupManager title="Danh mục sản phẩm (DANH_MUC)" endpoint="/categories" idKey="MaDanhMuc" nameKey="TenDanhMuc" label="Danh mục" /> },
      { key: 'brands', label: 'Thương hiệu', children: <LookupManager title="Thương hiệu (THUONG_HIEU)" endpoint="/brands" idKey="MaThuongHieu" nameKey="TenThuongHieu" label="Thương hiệu" /> }
    ]} />
  );
}
