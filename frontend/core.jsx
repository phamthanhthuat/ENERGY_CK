export const {
  useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback,
  useContext, createContext, Fragment
} = React;
import { Ic } from './icons';
export { Ic };

const Raw = window.antd;
const ALERT_ICONS = { info: Ic.Info, success: Ic.CircleCheck, warning: Ic.TriangleAlert, error: Ic.CircleX };
const SORT_ICON = ({ sortOrder }) => (sortOrder === 'ascend' ? <Ic.ChevronUp /> : sortOrder === 'descend' ? <Ic.ChevronDown /> : <Ic.ChevronsUpDown />);
const PAGE_ICON = (page, type, node) => (type === 'prev' ? <Ic.ChevronLeft /> : type === 'next' ? <Ic.ChevronRight /> : type === 'jump-prev' || type === 'jump-next' ? <Ic.Ellipsis /> : node);

const Select = React.forwardRef((p, ref) => <Raw.Select ref={ref} suffixIcon={<Ic.ChevronDown />} {...p} />);
Select.Option = Raw.Select.Option;
Select.OptGroup = Raw.Select.OptGroup;

const Alert = (p) => {
  const Glyph = ALERT_ICONS[p.type || 'info'];
  return <Raw.Alert {...p} icon={p.icon || (p.showIcon ? <Glyph /> : undefined)} />;
};

const Table = (p) => {
  const pg = p.pagination;
  const pagination = pg ? { itemRender: PAGE_ICON, ...pg } : pg;
  const columns = p.columns && p.columns.map((c) => (c.sorter && !c.sortIcon ? { ...c, sortIcon: SORT_ICON } : c));
  return <Raw.Table {...p} columns={columns} pagination={pagination} />;
};
Object.assign(Table, { Summary: Raw.Table.Summary, Column: Raw.Table.Column, ColumnGroup: Raw.Table.ColumnGroup, EXPAND_COLUMN: Raw.Table.EXPAND_COLUMN, SELECTION_COLUMN: Raw.Table.SELECTION_COLUMN, SELECTION_ALL: Raw.Table.SELECTION_ALL, SELECTION_INVERT: Raw.Table.SELECTION_INVERT, SELECTION_NONE: Raw.Table.SELECTION_NONE });

const Popconfirm = (p) => <Raw.Popconfirm icon={<Ic.CircleHelp style={{ color: '#faad14' }} />} {...p} />;

const DatePicker = (p) => <Raw.DatePicker suffixIcon={<Ic.Calendar />} {...p} />;
DatePicker.RangePicker = (p) => <Raw.DatePicker.RangePicker suffixIcon={<Ic.Calendar />} separator={<Ic.ArrowRight />} {...p} />;

const Tabs = (p) => <Raw.Tabs more={{ icon: <Ic.Ellipsis /> }} {...p} />;

export const A = { ...Raw, Select, Alert, Table, Popconfirm, DatePicker, Tabs };
export const dayjs = window.dayjs;

export const TOKEN_KEY = 'energy_token';
export const USER_KEY = 'energy_user';
export const PRINTER_KEY = 'energy_printer_settings';

export const NAV_ORDER = [
  'dashboard', 'pos', 'returns', 'products', 'inventory',
  'stock-check', 'cod', 'customers', 'reports', 'admin'
];

export const ROLE_NAVIGATION = {
  1: { dashboard: 'Dashboard điều hành', 'stock-check': 'Duyệt kiểm kê', admin: 'Phê duyệt & Chính sách' },
  2: { pos: 'Lập hóa đơn bán hàng', products: 'Tra cứu sản phẩm & giá', returns: 'Tiếp nhận đổi trả' },
  3: { products: 'Quản lý sản phẩm', inventory: 'Lập phiếu nhập kho', 'stock-check': 'Kiểm kê kho' },
  4: {
    dashboard: 'Tổng quan tài chính',
    cod: 'Đối soát COD / chuyển khoản',
    customers: 'Khách hàng & điểm thưởng',
    reports: 'Báo cáo doanh thu & lợi nhuận'
  },
  5: { admin: 'Quản trị người dùng & hệ thống' }
};

export const DEFAULT_VIEWS = { 1: 'dashboard', 2: 'pos', 3: 'products', 4: 'dashboard', 5: 'admin' };

export const VIEW_DESCRIPTIONS = {
  dashboard: 'Các chỉ số và thông tin vận hành được cập nhật theo dữ liệu cửa hàng.',
  pos: 'Tìm sản phẩm, tạo hóa đơn và hoàn tất thanh toán tại quầy.',
  returns: 'Tra cứu giao dịch và xử lý yêu cầu đổi trả theo chính sách.',
  products: 'Tra cứu giá, tồn kho hoặc cập nhật danh mục sản phẩm.',
  inventory: 'Lập và theo dõi phiếu nhập kho từ nhà cung cấp.',
  'stock-check': 'Đối chiếu số lượng thực tế và tồn kho trên hệ thống.',
  cod: 'Theo dõi trạng thái giao hàng và đối soát khoản thu.',
  customers: 'Tra cứu hồ sơ khách hàng và chương trình tích điểm.',
  reports: 'Phân tích doanh thu, giá vốn và lợi nhuận theo thời gian.',
  admin: 'Thiết lập tài khoản, chính sách và công cụ quản trị được cấp quyền.'
};

export const VIEW_ICONS = {
  dashboard: 'LayoutDashboard',
  pos: 'ShoppingCart',
  returns: 'Undo2',
  products: 'LayoutGrid',
  inventory: 'PackagePlus',
  'stock-check': 'ClipboardCheck',
  cod: 'Truck',
  customers: 'Users',
  reports: 'ChartColumn',
  admin: 'Settings'
};

// ---------- API client ----------
let unauthorizedHandler = () => {};
export const setUnauthorizedHandler = (fn) => { unauthorizedHandler = fn; };

export async function api(endpoint, options = {}) {
  const token = localStorage.getItem(TOKEN_KEY);
  const response = await fetch(`/api${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {})
    }
  });

  let data = {};
  try { data = await response.json(); } catch (e) { }

  if (!response.ok) {
    if (response.status === 401 && endpoint !== '/auth/login') unauthorizedHandler();
    const error = new Error(data.message || 'Lỗi xử lý yêu cầu.');
    error.status = response.status;
    throw error;
  }
  return data;
}

export const post = (endpoint, body) => api(endpoint, { method: 'POST', body: JSON.stringify(body || {}) });
export const put = (endpoint, body) => api(endpoint, { method: 'PUT', body: JSON.stringify(body || {}) });

const vndFormatter = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });
const numberFormatter = new Intl.NumberFormat('vi-VN');
export const formatVND = (value) => vndFormatter.format(Number(value) || 0);
export const formatNumber = (value) => numberFormatter.format(Number(value) || 0);

export function parseDate(value) {
  if (value instanceof Date) return value;
  const text = String(value);
  return new Date(/^\d{4}-\d{2}-\d{2} \d/.test(text) ? text.replace(' ', 'T') : text);
}

export function formatDate(value) {
  if (!value) return '';
  return parseDate(value).toLocaleString('vi-VN', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
  });
}

export const formatDay = (value) => {
  if (!value) return '';
  const text = String(value).split('T')[0].split(' ')[0];
  const [y, m, d] = text.split('-');
  return y && m && d ? `${d}/${m}/${y}` : text;
};

export const moneyInput = {
  formatter: (value) => `${value ?? ''}`.replace(/\B(?=(\d{3})+(?!\d))/g, '.'),
  parser: (value) => (value || '').replace(/[^\d]/g, ''),
  controls: false
};

export const can = (user, permission) =>
  !!(user && Array.isArray(user.permissions) && user.permissions.includes(permission));

export const AppCtx = createContext(null);
export const useApp = () => useContext(AppCtx);

export function useNotify() {
  const { message } = A.App.useApp();
  return useCallback((text, type = 'info') => {
    const G = { success: Ic.CircleCheck, error: Ic.CircleX, warning: Ic.TriangleAlert, info: Ic.Info }[type] || Ic.Info;
    message.open({ type, icon: <G />, content: text, duration: type === 'error' ? 5 : 3 });
  }, [message]);
}

export function getPrinterSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(PRINTER_KEY) || '{}');
    return {
      paperWidth: ['58', '80'].includes(String(saved.paperWidth)) ? String(saved.paperWidth) : '80',
      fontSize: ['11', '12', '14'].includes(String(saved.fontSize)) ? String(saved.fontSize) : '12',
      margin: ['0', '1', '2', '3'].includes(String(saved.margin)) ? String(saved.margin) : '2'
    };
  } catch (err) {
    return { paperWidth: '80', fontSize: '12', margin: '2' };
  }
}

const PrintCtx = createContext(() => {});
export const usePrint = () => useContext(PrintCtx);

export function PrintProvider({ children }) {
  const [node, setNode] = useState(null);

  useEffect(() => {
    if (!node) return undefined;
    const area = document.getElementById('print-area');
    const settings = getPrinterSettings();
    area.style.setProperty('--receipt-page-width', settings.paperWidth === '58' ? '56mm' : '78mm');
    area.style.setProperty('--receipt-font-size', `${settings.fontSize}px`);
    area.style.setProperty('--receipt-margin', `${settings.margin}mm`);

    const release = () => {
      document.body.classList.remove('printing-receipt');
      window.removeEventListener('afterprint', onAfterPrint);
    };
    const onAfterPrint = () => {
      release();
      setNode(null);
    };
    window.addEventListener('afterprint', onAfterPrint);

    const timer = setTimeout(() => {
      document.body.classList.add('printing-receipt');
      window.print();
    }, 80);

    return () => {
      clearTimeout(timer);
      release();
    };
  }, [node]);

  const printNode = useCallback((element) => setNode(element), []);
  const area = typeof document !== 'undefined' ? document.getElementById('print-area') : null;

  return (
    <PrintCtx.Provider value={printNode}>
      {children}
      {node && area ? ReactDOM.createPortal(node, area) : null}
    </PrintCtx.Provider>
  );
}

export function useDebounced(value, delay = 250) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}
