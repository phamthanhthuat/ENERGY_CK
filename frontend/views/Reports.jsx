import { A, Ic, useState, useEffect, useCallback, useMemo, api, dayjs, formatVND, formatNumber, useNotify, TOKEN_KEY } from '../core';
import { TrendChart } from '../charts';

const { Card, DatePicker, Button, Table, Tag, Statistic, Empty } = A;

export default function ReportsView() {
  const notify = useNotify();
  const [range, setRange] = useState([dayjs().subtract(90, 'day'), dayjs()]);
  const [data, setData] = useState({ daily: [], topProducts: [], lowStockProducts: [] });
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async (r) => {
    const [from, to] = r || range;
    setLoading(true);
    try {
      const res = await api(`/reports/revenue?fromDate=${from.format('YYYY-MM-DD')}&toDate=${to.format('YYYY-MM-DD')}`);
      setData(res.data);
    } catch (err) {
      notify(`Lỗi tải báo cáo doanh thu: ${err.message}`, 'error');
    } finally {
      setLoading(false);
    }
  }, [range, notify]);

  useEffect(() => { load(); }, []);

  const exportExcel = async () => {
    const [from, to] = range;
    setExporting(true);
    try {
      const token = localStorage.getItem(TOKEN_KEY);
      const res = await fetch(`/api/reports/revenue/export?fromDate=${from.format('YYYY-MM-DD')}&toDate=${to.format('YYYY-MM-DD')}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (!res.ok) {
        let msg = 'Không xuất được file Excel.';
        try { msg = (await res.json()).message || msg; } catch (e) { }
        throw new Error(msg);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bao-cao-doanh-thu_${from.format('YYYY-MM-DD')}_${to.format('YYYY-MM-DD')}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify('Đã xuất file Excel doanh thu & lợi nhuận.', 'success');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setExporting(false);
    }
  };

  const totals = useMemo(() => data.daily.reduce((t, d) => ({
    revenue: t.revenue + d.DoanhThu, cost: t.cost + d.GiaVon, profit: t.profit + d.LoiNhuanGop, orders: t.orders + (d.SoDonHang || 0)
  }), { revenue: 0, cost: 0, profit: 0, orders: 0 }), [data]);

  const topColumns = [
    { title: '#', width: 44, render: (_, __, i) => <span className={`rank rank-${i + 1}`}>{i + 1}</span> },
    { title: 'Tên sản phẩm', dataIndex: 'TenSanPham', render: (v) => <strong>{v}</strong> },
    { title: 'ĐVT', dataIndex: 'DonViTinh', width: 70 },
    { title: 'SL bán', dataIndex: 'TongSoLuongBan', align: 'right', width: 90, render: (v) => <b className="text-primary">{v}</b> },
    { title: 'Doanh thu', dataIndex: 'TongDoanhThuSp', align: 'right', render: (v) => <b>{formatVND(v)}</b> }
  ];
  const lowColumns = [
    { title: 'Tên sản phẩm', dataIndex: 'TenSanPham', render: (v) => <strong>{v}</strong> },
    { title: 'Danh mục', dataIndex: 'TenDanhMuc', responsive: ['md'] },
    { title: 'Tồn kho', align: 'center', width: 110, render: (_, p) => <Tag color="error" bordered={false}>{p.SoLuongTon} {p.DonViTinh}</Tag> },
    { title: 'Trạng thái', width: 130, render: () => <span className="text-danger">Cần nhập bổ sung</span> }
  ];

  return (
    <div className="stack">
      <Card title="Báo cáo doanh thu, giá vốn & lợi nhuận gộp (BM06)"
        extra={(
          <div className="no-print" style={{ display: 'flex', gap: 8 }}>
            <Button icon={<Ic.Download />} loading={exporting} disabled={data.daily.length === 0} onClick={exportExcel}>Xuất Excel</Button>
            <Button icon={<Ic.Printer />} onClick={() => window.print()}>In báo cáo</Button>
          </div>
        )}>
        <div className="filter-bar no-print">
          <DatePicker.RangePicker value={range} allowClear={false} format="DD/MM/YYYY" onChange={(v) => v && setRange(v)} />
          <Button type="primary" icon={<Ic.Filter />} loading={loading} onClick={() => load()}>Lọc dữ liệu</Button>
        </div>
        <div className="mini-stats">
          <Statistic title="Doanh thu" value={totals.revenue} formatter={(v) => formatVND(v)} />
          <Statistic title="Giá vốn hàng bán" value={totals.cost} formatter={(v) => formatVND(v)} />
          <Statistic title="Lợi nhuận gộp" value={totals.profit} formatter={(v) => formatVND(v)} valueStyle={{ color: '#12a150' }} />
          <Statistic title="Số đơn hàng" value={totals.orders} formatter={(v) => formatNumber(v)} />
        </div>
        <TrendChart height={360}
          labels={data.daily.map((d) => d.Ngay)}
          series={[
            { name: 'Doanh thu', color: '#4263eb', data: data.daily.map((d) => d.DoanhThu) },
            { name: 'Giá vốn hàng bán', color: '#f79009', data: data.daily.map((d) => d.GiaVon) },
            { name: 'Lợi nhuận gộp', color: '#12a150', data: data.daily.map((d) => d.LoiNhuanGop) }
          ]} />
      </Card>

      <div className="two-col">
        <Card title="Top 5 sản phẩm bán chạy nhất">
          <Table size="middle" rowKey="TenSanPham" columns={topColumns} dataSource={data.topProducts} pagination={false}
            locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có dữ liệu bán hàng trong kỳ." /> }} />
        </Card>
        <Card title="Cảnh báo tồn kho thấp (≤5)">
          <Table size="middle" rowKey="TenSanPham" columns={lowColumns} dataSource={data.lowStockProducts} pagination={false}
            locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Tất cả sản phẩm đều có số lượng an toàn (>5)." /> }} />
        </Card>
      </div>
    </div>
  );
}
