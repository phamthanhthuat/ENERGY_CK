import { A, Ic, useState, useEffect, useApp, api, formatVND, formatNumber, useNotify } from '../core';
import { TrendChart } from '../charts';

const { Card, Alert, Button, Tag, Skeleton, Statistic } = A;

function Kpi({ icon, tone, label, value, hint, loading }) {
  return (
    <Card className="kpi-card" styles={{ body: { padding: 18 } }}>
      <div className="kpi-row">
        <div className={`kpi-icon tone-${tone}`}>{icon}</div>
        <div className="kpi-body">
          {loading ? <Skeleton active paragraph={false} title={{ width: '70%' }} /> : (
            <>
              <Statistic title={label} value={value} formatter={(v) => v} />
              {hint ? <div className="kpi-hint">{hint}</div> : null}
            </>
          )}
        </div>
      </div>
    </Card>
  );
}

export default function DashboardView() {
  const { user, setView } = useApp();
  const notify = useNotify();
  const roleId = Number(user.MaVaiTro);
  const [summary, setSummary] = useState(null);
  const [daily, setDaily] = useState([]);
  const [pendingPromos, setPendingPromos] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await api('/reports/summary');
        if (cancelled) return;
        setSummary(res.data);
        try {
          const chart = await api('/reports/revenue');
          if (!cancelled) setDaily(chart.data.daily || []);
        } catch (err) { console.error('Lỗi tải biểu đồ dashboard:', err); }
        if ([1, 5].includes(roleId)) {
          try {
            const promos = await api('/promotions/pending');
            if (!cancelled) setPendingPromos(promos.data.length);
          } catch (err) { console.error('Lỗi tải khuyến mãi chờ duyệt:', err); }
        }
      } catch (err) {
        if (!cancelled) notify(`Không tải được dữ liệu tổng quan: ${err.message}`, 'error');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const d = summary || {};
  const alerts = [];
  if (pendingPromos > 0) {
    alerts.push({
      key: 'promos', type: 'warning',
      title: `Có ${pendingPromos} chương trình khuyến mãi đang chờ phê duyệt`,
      desc: 'Đề xuất chỉ áp dụng tại POS sau khi được duyệt.',
      action: ['Xem và phê duyệt', () => setView('admin', { tab: 'promotions' })]
    });
  }
  if (roleId === 1) {
    alerts.push({
      key: 'policy', type: 'info',
      title: 'Chính sách giá',
      desc: 'Ngưỡng giá sỉ có thể cấu hình ngay trong phần quản trị.',
      action: ['Quản lý chính sách giá', () => setView('admin', { tab: 'policies' })]
    });
  }
  if (d.soDonCodChoDoiSoat > 0 && [4, 5].includes(roleId)) {
    alerts.push({
      key: 'cod', type: 'info',
      title: `Có ${d.soDonCodChoDoiSoat} đơn giao hàng COD thành công`,
      desc: 'Chờ Kế toán đối soát cuối ngày (QD04).',
      action: ['Tiến hành đối soát', () => setView('cod')]
    });
  }
  if (d.soSanPhamCanhBaoTon > 0 && [3, 5].includes(roleId)) {
    alerts.push({
      key: 'stock', type: 'error',
      title: `${d.soSanPhamCanhBaoTon} sản phẩm sắp hết hàng (tồn ≤ 5)`,
      desc: 'Thủ kho cần lập phiếu nhập bổ sung.',
      action: ['Xem danh sách tồn thấp', () => setView('products')]
    });
  }

  return (
    <div className="stack">
      <div className="kpi-grid">
        <Kpi loading={loading} tone="green" icon={<Ic.Wallet />} label="Doanh thu hôm nay" value={formatVND(d.doanhThuHomNay)} />
        <Kpi loading={loading} tone="blue" icon={<Ic.FileText />} label="Hóa đơn bán trong ngày" value={formatNumber(d.soDonHomNay)} />
        <Kpi loading={loading} tone="violet" icon={<Ic.TrendingUp />} label="Lợi nhuận gộp ước tính" value={formatVND(d.loiNhuanGop)} />
        <Kpi loading={loading} tone="amber" icon={<Ic.Truck />} label="Đơn COD chờ đối soát" value={`${formatNumber(d.soDonCodChoDoiSoat)} đơn`} hint={formatVND(d.tienCodChoDoiSoat)} />
        <Kpi loading={loading} tone="red" icon={<Ic.TriangleAlert />} label="Sản phẩm sắp hết (≤5)" value={formatNumber(d.soSanPhamCanhBaoTon)} />
      </div>

      <div className="dash-grid">
        <Card title="Doanh thu & lợi nhuận gộp" extra={<Tag bordered={false} color="blue">30 ngày gần nhất</Tag>}>
          <TrendChart height={340}
            labels={daily.map((x) => x.Ngay)}
            series={[
              { name: 'Doanh thu', color: '#4263eb', data: daily.map((x) => x.DoanhThu) },
              { name: 'Lợi nhuận gộp', color: '#12a150', data: daily.map((x) => x.LoiNhuanGop) }
            ]} />
        </Card>

        <Card title="Thông báo & phê duyệt">
          {loading ? <Skeleton active /> : alerts.length ? (
            <div className="alert-stack">
              {alerts.map((a) => (
                <Alert key={a.key} type={a.type} showIcon message={a.title}
                  description={<div>{a.desc}<div><Button size="small" type="link" style={{ padding: 0, height: 'auto', marginTop: 4 }} onClick={a.action[1]}>{a.action[0]} →</Button></div></div>} />
              ))}
            </div>
          ) : (
            <Alert type="success" showIcon message="Mọi nghiệp vụ đang ổn định"
              description="Không có tồn đọng phê duyệt hay cảnh báo cần xử lý." />
          )}
        </Card>
      </div>
    </div>
  );
}
