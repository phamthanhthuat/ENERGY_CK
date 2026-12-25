import { A, Ic, useState, useEffect, useCallback, useApp, api, post, put, formatVND, formatDate, moneyInput, useNotify } from '../core';

const { Card, Button, Table, Tag, Alert, Modal, Form, Select, InputNumber, Input, Popconfirm, Descriptions, Space, Empty, Tabs } = A;

function ReceiptsView() {
  const notify = useNotify();

  const [receipts, setReceipts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [detail, setDetail] = useState(null);
  const [form] = Form.useForm();
  const watchedItems = Form.useWatch('items', form);

  const loadReceipts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api('/inventory/receipts');
      setReceipts(res.data);
    } catch (err) {
      console.error('Lỗi tải phiếu nhập kho:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReceipts();
    api('/suppliers').then((r) => setSuppliers(r.data)).catch((e) => console.error(e));
    api('/products').then((r) => setProducts(r.data)).catch((e) => console.error(e));
  }, [loadReceipts]);

  const total = (watchedItems || []).reduce((s, it) => s + (Number(it && it.SoLuongNhap) || 0) * (Number(it && it.GiaNhap) || 0), 0);

  const openCreate = () => {
    form.resetFields();
    const first = products[0];
    form.setFieldsValue({
      MaNCC: suppliers[0] ? suppliers[0].MaNCC : undefined,
      items: [{ MaSanPham: first ? first.MaSanPham : undefined, SoLuongNhap: 10, GiaNhap: first ? first.GiaNhap : 0 }]
    });
    setCreateOpen(true);
  };

  const onProductChange = (index, id) => {
    const p = products.find((x) => x.MaSanPham === id);
    if (!p) return;
    const items = form.getFieldValue('items');
    items[index] = { ...items[index], MaSanPham: id, GiaNhap: p.GiaNhap };
    form.setFieldsValue({ items: [...items] });
  };

  const submit = async (values) => {
    setSaving(true);
    try {
      const res = await post('/inventory/receipts', {
        MaNCC: Number(values.MaNCC),
        items: values.items.map((i) => ({ MaSanPham: Number(i.MaSanPham), SoLuongNhap: Number(i.SoLuongNhap), GiaNhap: Number(i.GiaNhap) })),
        GhiChu: values.GhiChu || ''
      });
      notify(res.message, 'success');
      setCreateOpen(false);
      loadReceipts();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const viewDetail = async (id) => {
    try {
      const res = await api(`/inventory/receipts/${id}`);
      setDetail(res.data);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const columns = [
    { title: 'Mã phiếu', dataIndex: 'MaPhieuNhap', width: 100, render: (v) => <strong>#PN{v}</strong>, sorter: (a, b) => a.MaPhieuNhap - b.MaPhieuNhap, defaultSortOrder: 'descend' },
    { title: 'Ngày nhập', dataIndex: 'NgayNhap', width: 150, render: (v) => formatDate(v) },
    { title: 'Nhà cung cấp', dataIndex: 'TenNCC' },
    { title: 'Thủ kho lập', dataIndex: 'TenNhanVien', responsive: ['lg'] },
    { title: 'Tổng tiền nhập', dataIndex: 'TongTienNhap', align: 'right', render: (v) => <b className="text-primary">{formatVND(v)}</b> },
    { title: 'Ghi chú', dataIndex: 'GhiChu', ellipsis: true, render: (v) => v || '-' },
    {
      title: 'Thao tác', fixed: 'right', width: 130,
      render: (_, r) => <Button size="small" icon={<Ic.Eye />} onClick={() => viewDetail(r.MaPhieuNhap)}>Chi tiết</Button>
    }
  ];

  return (
    <Card title="Phiếu nhập kho từ nhà cung cấp"
      extra={<Button type="primary" icon={<Ic.Plus />} onClick={openCreate}>Lập phiếu nhập kho</Button>}>
      <Table size="middle" rowKey="MaPhieuNhap" columns={columns} dataSource={receipts} loading={loading}
        pagination={{ pageSize: 10, hideOnSinglePage: true, showSizeChanger: false }} scroll={{ x: 960 }}
        locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có phiếu nhập kho nào." /> }} />

      <Modal open={createOpen} width={760} destroyOnHidden title="Lập phiếu nhập kho (BM02)" onCancel={() => setCreateOpen(false)}
        okText="Xác nhận lập phiếu nhập" cancelText="Hủy" confirmLoading={saving} onOk={() => form.submit()}>
        <Form form={form} layout="vertical" onFinish={submit} requiredMark="optional" style={{ marginTop: 16 }}>
          <Form.Item name="MaNCC" label="Nhà cung cấp" rules={[{ required: true, message: 'Chọn nhà cung cấp' }]}>
            <Select options={suppliers.map((s) => ({ value: s.MaNCC, label: s.TenNCC }))} placeholder="Chọn nhà cung cấp" />
          </Form.Item>

          <div className="receipt-items">
            <div className="receipt-items-head"><span>Sản phẩm</span><span>SL nhập</span><span>Giá nhập</span><span /></div>
            <Form.List name="items">
              {(fields, { add, remove }) => (
                <>
                  {fields.map((field) => (
                    <div className="receipt-row" key={field.key}>
                      <Form.Item name={[field.name, 'MaSanPham']} rules={[{ required: true, message: 'Chọn sản phẩm' }]}>
                        <Select showSearch optionFilterProp="label" placeholder="Chọn sản phẩm"
                          onChange={(id) => onProductChange(field.name, id)}
                          options={products.map((p) => ({ value: p.MaSanPham, label: `${p.TenSanPham} (Tồn: ${p.SoLuongTon})` }))} />
                      </Form.Item>
                      <Form.Item name={[field.name, 'SoLuongNhap']} rules={[{ required: true, message: 'Nhập SL' }]}>
                        <InputNumber min={1} style={{ width: '100%' }} />
                      </Form.Item>
                      <Form.Item name={[field.name, 'GiaNhap']} rules={[{ required: true, message: 'Nhập giá' }]}>
                        <InputNumber {...moneyInput} min={0} addonAfter="đ" style={{ width: '100%' }} />
                      </Form.Item>
                      <Button type="text" danger icon={<Ic.Trash2 />} disabled={fields.length === 1} onClick={() => remove(field.name)} />
                    </div>
                  ))}
                  <Button type="dashed" block icon={<Ic.Plus />} onClick={() => add({ SoLuongNhap: 10, GiaNhap: 0 })}>Thêm dòng sản phẩm</Button>
                </>
              )}
            </Form.List>
          </div>

          <div className="receipt-total">
            <span>Tổng giá trị phiếu nhập</span>
            <strong>{formatVND(total)}</strong>
          </div>

          <Form.Item name="GhiChu" label="Ghi chú" style={{ marginBottom: 0 }}>
            <Input placeholder="Ghi chú đợt hàng..." />
          </Form.Item>
        </Form>
      </Modal>

      <Modal open={!!detail} width={860} title={detail ? `Chi tiết phiếu nhập kho #PN${detail.MaPhieuNhap}` : ''} onCancel={() => setDetail(null)} footer={<Button onClick={() => setDetail(null)}>Đóng</Button>}>
        {detail && (
          <>
            <Descriptions size="small" bordered column={2} style={{ margin: '12px 0' }}
              items={[
                { key: 'm', label: 'Mã phiếu', children: <b>#PN{detail.MaPhieuNhap}</b> },
                { key: 'd', label: 'Ngày nhập', children: formatDate(detail.NgayNhap) },
                { key: 'a', label: 'Nhà cung cấp', children: detail.TenNCC },
                { key: 'c', label: 'Thủ kho lập', children: detail.TenNhanVien },
                { key: 'p', label: 'SĐT nhà cung cấp', children: detail.SdtNCC || '-' },
                { key: 'e', label: 'Email nhà cung cấp', children: detail.EmailNCC || '-' },
                { key: 'l', label: 'Địa chỉ nhà cung cấp', span: 2, children: detail.DiaChiNCC || '-' },
                { key: 's', label: 'Số loại sản phẩm', children: (detail.items || []).length },
                { key: 'q', label: 'Tổng số lượng nhập', children: (detail.items || []).reduce((s, i) => s + Number(i.SoLuongNhap || 0), 0) },
                { key: 'g', label: 'Ghi chú', span: 2, children: detail.GhiChu || '-' }
              ]} />
            <Table size="small" rowKey="MaSanPham" pagination={false} dataSource={detail.items} scroll={{ x: 760 }}
              columns={[
                { title: '#', width: 48, render: (_, __, idx) => idx + 1 },
                { title: 'Mã SP', dataIndex: 'MaSanPham', width: 80, render: (v) => <span className="muted-code">#{v}</span> },
                { title: 'Sản phẩm', dataIndex: 'TenSanPham' },
                { title: 'SL nhập', align: 'right', render: (_, i) => `${i.SoLuongNhap} ${i.DonViTinh}` },
                { title: 'Giá nhập', align: 'right', render: (_, i) => formatVND(i.GiaNhap) },
                { title: 'Giá bán lẻ', align: 'right', render: (_, i) => formatVND(i.GiaBanLe) },
                { title: 'Tồn hiện tại', align: 'right', dataIndex: 'TonHienTai' },
                { title: 'Thành tiền', align: 'right', render: (_, i) => <b>{formatVND(i.SoLuongNhap * i.GiaNhap)}</b> }
              ]}
              summary={() => (
                <Table.Summary.Row>
                  <Table.Summary.Cell index={0} colSpan={7}><b>Tổng giá trị</b></Table.Summary.Cell>
                  <Table.Summary.Cell index={1} align="right"><b className="text-primary">{formatVND(detail.TongTienNhap)}</b></Table.Summary.Cell>
                </Table.Summary.Row>
              )} />
          </>
        )}
      </Modal>
    </Card>
  );
}

function SupplierManager() {
  const notify = useNotify();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(undefined);
  const [saving, setSaving] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [form] = Form.useForm();

  const load = useCallback(async () => {
    setLoading(true);
    try { setRows((await api('/suppliers')).data); } catch (err) { notify(err.message, 'error'); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const openForm = (record) => {
    setEditing(record || null);
    setTimeout(() => form.setFieldsValue({
      TenNCC: record ? record.TenNCC : '', SoDienThoai: record ? record.SoDienThoai : '',
      Email: record ? record.Email : '', DiaChi: record ? record.DiaChi : ''
    }), 0);
  };

  const submit = async (values) => {
    setSaving(true);
    try {
      const res = editing ? await put(`/suppliers/${editing.MaNCC}`, values) : await post('/suppliers', values);
      notify(res.message, 'success');
      setEditing(undefined);
      load();
    } catch (err) { notify(err.message, 'error'); } finally { setSaving(false); }
  };

  const remove = async (id) => {
    try { notify((await api(`/suppliers/${id}`, { method: 'DELETE' })).message, 'success'); load(); }
    catch (err) { notify(err.message, 'error'); }
  };

  const kw = keyword.trim().toLowerCase();
  const data = kw ? rows.filter((r) => [r.TenNCC, r.SoDienThoai, r.Email, r.DiaChi].some((v) => (v || '').toLowerCase().includes(kw))) : rows;

  const columns = [
    { title: 'Mã', dataIndex: 'MaNCC', width: 80, render: (v) => <span className="muted-code">#{v}</span> },
    { title: 'Nhà cung cấp', dataIndex: 'TenNCC', render: (v) => <strong>{v}</strong> },
    { title: 'Số điện thoại', dataIndex: 'SoDienThoai', width: 140, render: (v) => v || '-' },
    { title: 'Email', dataIndex: 'Email', responsive: ['lg'], render: (v) => v || '-' },
    { title: 'Địa chỉ', dataIndex: 'DiaChi', ellipsis: true, render: (v) => v || '-' },
    {
      title: 'Thao tác', width: 150, fixed: 'right',
      render: (_, r) => (
        <Space size={4}>
          <Button size="small" icon={<Ic.Pencil />} onClick={() => openForm(r)}>Sửa</Button>
          <Popconfirm title="Xóa nhà cung cấp này?" description="Không xóa được nếu đã có phiếu nhập kho." okText="Xóa" cancelText="Hủy" okButtonProps={{ danger: true }} onConfirm={() => remove(r.MaNCC)}>
            <Button size="small" danger icon={<Ic.Trash2 />} aria-label="Xóa nhà cung cấp" />
          </Popconfirm>
        </Space>
      )
    }
  ];

  return (
    <Card title="Nhà cung cấp (NHA_CUNG_CAP)" extra={<Button type="primary" icon={<Ic.Plus />} onClick={() => openForm(null)}>Thêm nhà cung cấp</Button>}>
      <div className="filter-bar">
        <Input allowClear={{ clearIcon: <Ic.CircleX /> }} prefix={<Ic.Search />} placeholder="Tìm theo tên, SĐT, email, địa chỉ..." value={keyword} onChange={(e) => setKeyword(e.target.value)} style={{ width: 320 }} />
      </div>
      <Table size="middle" rowKey="MaNCC" columns={columns} dataSource={data} loading={loading} scroll={{ x: 720 }}
        pagination={{ pageSize: 10, hideOnSinglePage: true, showSizeChanger: false }}
        locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có nhà cung cấp." /> }} />
      <Modal open={editing !== undefined} width={520} destroyOnHidden title={editing ? `Sửa nhà cung cấp #${editing.MaNCC}` : 'Thêm nhà cung cấp'}
        okText="Lưu" cancelText="Hủy" confirmLoading={saving} onCancel={() => setEditing(undefined)} onOk={() => form.submit()}>
        <Form form={form} layout="vertical" onFinish={submit} requiredMark="optional" style={{ marginTop: 16 }}>
          <Form.Item name="TenNCC" label="Tên nhà cung cấp" rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập tên nhà cung cấp' }]}><Input maxLength={150} /></Form.Item>
          <Form.Item name="SoDienThoai" label="Số điện thoại" rules={[{ pattern: /^[0-9+\s.-]{8,15}$/, message: 'Số điện thoại không hợp lệ' }]}><Input maxLength={15} /></Form.Item>
          <Form.Item name="Email" label="Email" rules={[{ type: 'email', message: 'Email không hợp lệ' }]}><Input maxLength={100} /></Form.Item>
          <Form.Item name="DiaChi" label="Địa chỉ" style={{ marginBottom: 0 }}><Input maxLength={255} /></Form.Item>
        </Form>
      </Modal>
    </Card>
  );
}

export default function InventoryView() {
  return (
    <Tabs className="inventory-tabs" destroyInactiveTabPane items={[
      { key: 'receipts', label: 'Phiếu nhập kho', children: <ReceiptsView /> },
      { key: 'suppliers', label: 'Nhà cung cấp', children: <SupplierManager /> }
    ]} />
  );
}
