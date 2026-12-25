import {
  A, Ic, useState, useEffect, useMemo, useCallback, AppCtx, useApp, post,
  setUnauthorizedHandler, TOKEN_KEY, USER_KEY, NAV_ORDER, ROLE_NAVIGATION,
  DEFAULT_VIEWS, VIEW_DESCRIPTIONS, VIEW_ICONS, PrintProvider, useNotify
} from './core';
import DashboardView from './views/Dashboard';
import PosView from './views/Pos';
import ReturnsView from './views/Returns';
import ProductsView from './views/Products';
import InventoryView from './views/Inventory';
import StockCheckView from './views/StockCheck';
import CodView from './views/Cod';
import CustomersView from './views/Customers';
import ReportsView from './views/Reports';
import AdminView from './views/Admin';

const { Layout, Menu, Button, Avatar, Tag, Dropdown, Form, Input, Alert, Card, ConfigProvider, App: AntApp } = A;

const VIEW_COMPONENTS = {
  dashboard: DashboardView,
  pos: PosView,
  returns: ReturnsView,
  products: ProductsView,
  inventory: InventoryView,
  'stock-check': StockCheckView,
  cod: CodView,
  customers: CustomersView,
  reports: ReportsView,
  admin: AdminView
};

const DEMO_ACCOUNTS = [
  { username: 'giamdoc', role: 'Giám đốc', desc: 'Dashboard, phê duyệt, chính sách giá', icon: 'Crown' },
  { username: 'thungan', role: 'Thu ngân', desc: 'Bán hàng POS, đổi trả, tra cứu giá', icon: 'ShoppingCart' },
  { username: 'thukho', role: 'Thủ kho', desc: 'Sản phẩm, nhập kho, kiểm kê', icon: 'Inbox' },
  { username: 'ketoan', role: 'Kế toán', desc: 'Đối soát COD, báo cáo, khách hàng', icon: 'Calculator' },
  { username: 'admin', role: 'Quản trị viên', desc: 'Tài khoản, phân quyền, audit log', icon: 'ShieldCheck' }
];

const THEME = {
  token: {
    colorPrimary: '#4263eb',
    colorInfo: '#4263eb',
    colorSuccess: '#12a150',
    colorWarning: '#f79009',
    colorError: '#e5484d',
    colorText: '#1f2937',
    colorTextSecondary: '#667085',
    colorTextTertiary: '#98a2b3',
    colorBgLayout: '#f7f8fa',
    colorBgContainer: '#ffffff',
    colorBorder: '#dde1e8',
    colorBorderSecondary: '#eceef3',
    borderRadius: 8,
    fontSize: 14,
    controlHeight: 36,
    fontFamily: '"Segoe UI", "Inter", -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif'
  },
  components: {
    Layout: { siderBg: '#ffffff', headerBg: '#ffffff', bodyBg: '#f7f8fa', headerHeight: 64, headerPadding: '0 24px' },
    Menu: {
      itemBg: 'transparent', itemSelectedBg: '#edf2ff', itemSelectedColor: '#364fc7',
      itemHoverBg: '#f4f6fb', itemBorderRadius: 8, itemHeight: 42, iconSize: 17, itemColor: '#475467'
    },
    Table: {
      headerBg: '#fafbfc', headerColor: '#667085', headerSplitColor: 'transparent',
      rowHoverBg: '#f7f9ff', borderColor: '#eef0f4', cellPaddingBlock: 12
    },
    Card: { headerFontSize: 15, headerHeight: 52 },
    Button: { primaryShadow: 'none', defaultShadow: 'none', dangerShadow: 'none', fontWeight: 500 },
    Tabs: { titleFontSize: 14 },
    Modal: { titleFontSize: 16 }
  }
};

function Brand({ compact }) {
  return (
    <div className="brand">
      <div className="brand-mark"><Ic.Zap /></div>
      {!compact && (
        <div className="brand-copy">
          <strong>ENERGY</strong>
          <span>SPORTS · BÁN HÀNG</span>
        </div>
      )}
    </div>
  );
}

function LoginPage() {
  const { login } = useApp();
  const notify = useNotify();
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const submit = async (username, password) => {
    setLoading(true);
    setError('');
    try {
      const user = await login(username.trim(), password);
      notify(`Chào mừng ${user.HoTen} (${user.TenVaiTro})!`, 'success');
    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-main">
        <Card className="login-card" styles={{ body: { padding: 32 } }}>
          <Brand />
          <h1 className="login-title">Đăng nhập hệ thống</h1>
          <p className="login-sub">Phần mềm quản lý bán hàng dụng cụ thể thao ENERGY SPORTS</p>

          {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 16 }} />}

          <Form form={form} layout="vertical" size="large" requiredMark={false}
                initialValues={{ username: 'giamdoc', password: '123456' }}
                onFinish={(v) => submit(v.username, v.password)}>
            <Form.Item name="username" label="Tên đăng nhập" rules={[{ required: true, message: 'Vui lòng nhập tên đăng nhập' }]}>
              <Input prefix={<Ic.User />} placeholder="Nhập tên đăng nhập" autoComplete="username" />
            </Form.Item>
            <Form.Item name="password" label="Mật khẩu" rules={[{ required: true, message: 'Vui lòng nhập mật khẩu' }]}>
              <Input.Password prefix={<Ic.Lock />} placeholder="Nhập mật khẩu" autoComplete="current-password" />
            </Form.Item>
            <Button type="primary" htmlType="submit" block loading={loading} className="login-submit">
              Đăng nhập
            </Button>
          </Form>

          <div className="login-divider"><span>Đăng nhập nhanh bằng tài khoản mẫu (mật khẩu 123456)</span></div>
          <div className="demo-grid">
            {DEMO_ACCOUNTS.map((acc) => {
              const Icon = Ic[acc.icon];
              return (
                <button key={acc.username} type="button" className="demo-item" disabled={loading}
                        onClick={() => { form.setFieldsValue({ username: acc.username, password: '123456' }); submit(acc.username, '123456'); }}>
                  <span className="demo-icon"><Icon /></span>
                  <span className="demo-text"><strong>{acc.role}</strong><small>{acc.desc}</small></span>
                </button>
              );
            })}
          </div>
        </Card>
      </div>
    </div>
  );
}

function Shell() {
  const base = useApp();
  const { user, logout, login } = base;
  const notify = useNotify();
  const roleId = Number(user.MaVaiTro);
  const nav = ROLE_NAVIGATION[roleId] || {};
  const allowed = useMemo(() => NAV_ORDER.filter((key) => nav[key]), [roleId]);
  const defaultView = DEFAULT_VIEWS[roleId] || allowed[0] || 'dashboard';

  const [view, setViewState] = useState(() => {
    const fromHash = window.location.hash.replace(/^#\/?/, '');
    return allowed.includes(fromHash) ? fromHash : defaultView;
  });
  const [viewParams, setViewParams] = useState({});
  const [collapsed, setCollapsed] = useState(window.innerWidth < 992);
  const [narrow, setNarrow] = useState(window.innerWidth < 768);

  const setView = useCallback((target, params = {}) => {
    const next = allowed.includes(target) ? target : defaultView;
    setViewParams(params);
    setViewState(next);
    window.history.replaceState(null, '', `#/${next}`);
    window.scrollTo(0, 0);
  }, [allowed, defaultView]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      notify('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.', 'error');
      logout();
    });
  }, [logout, notify]);

  useEffect(() => {
    window.App = { switchView: setView, logout, user, currentView: view };
    return () => { delete window.App; };
  }, [setView, logout, user, view]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'F2' && allowed.includes('pos')) {
        e.preventDefault();
        setView('pos');
        setTimeout(() => {
          const input = document.getElementById('pos-search-input');
          if (input) input.focus();
        }, 120);
      } else if (e.key === 'F4' && view === 'pos') {
        e.preventDefault();
        window.dispatchEvent(new Event('energy:checkout'));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [view, allowed, setView]);

  useEffect(() => {
    const onResize = () => {
      setNarrow(window.innerWidth < 768);
      if (window.innerWidth < 992) setCollapsed(true);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const menuItems = allowed.map((key) => {
    const Icon = Ic[VIEW_ICONS[key]];
    return { key, icon: <Icon />, label: nav[key] };
  });

  const View = VIEW_COMPONENTS[view] || DashboardView;
  const initial = (user.HoTen || '?').trim().split(' ').pop().charAt(0).toUpperCase();

  const userMenu = {
    items: [
      { key: 'info', disabled: true, label: <div className="user-menu-head"><strong>{user.HoTen}</strong><small>{user.TenVaiTro} · {user.TenDangNhap}</small></div> },
      { type: 'divider' },
      { key: 'logout', icon: <Ic.LogOut />, label: 'Đăng xuất', danger: true }
    ],
    onClick: ({ key }) => { if (key === 'logout') logout(); }
  };

  const switchMenu = {
    items: DEMO_ACCOUNTS.map((acc) => {
      const Icon = Ic[acc.icon];
      return { key: acc.username, icon: <Icon />, label: acc.role };
    }),
    onClick: async ({ key }) => {
      try {
        const next = await login(key, '123456');
        notify(`Đã chuyển sang vai trò: ${next.TenVaiTro}`, 'success');
      } catch (err) {
        notify(err.message, 'error');
      }
    }
  };

  const siderWidth = 300;
  const shellCtx = useMemo(() => ({ ...base, view, setView, viewParams }), [base, view, setView, viewParams]);

  return (
    <AppCtx.Provider value={shellCtx}>
    <Layout className="app-layout" hasSider>
      <Layout.Sider className="app-sider no-print" theme="light" width={siderWidth}
                    collapsedWidth={narrow ? 0 : 72} collapsed={collapsed} trigger={null}>
        <div className="sider-inner">
          <div className="sider-brand"><Brand compact={collapsed} /></div>
          <Menu mode="inline" selectedKeys={[view]} items={menuItems} className="app-menu"
                onClick={({ key }) => { setView(key); if (narrow) setCollapsed(true); }} />
          {!collapsed && (
            <div className="sider-footer">
              <span className="status-dot" /> Hệ thống đang hoạt động
            </div>
          )}
        </div>
      </Layout.Sider>

      <Layout className="app-main">
        <Layout.Header className="app-header no-print">
          <div className="header-left">
            <Button type="text" className="collapse-btn" aria-label="Đóng hoặc mở thanh điều hướng"
                    icon={collapsed ? <Ic.PanelLeftOpen /> : <Ic.PanelLeftClose />}
                    onClick={() => setCollapsed((v) => !v)} />
            <div className="header-title">
              <h1>{nav[view] || 'Tổng quan'}</h1>
              <p>{VIEW_DESCRIPTIONS[view]}</p>
            </div>
          </div>
          <div className="header-right">
            {roleId === 5 && (
              <Dropdown menu={switchMenu} trigger={['click']} placement="bottomRight">
                <Button icon={<Ic.ArrowLeftRight />}>Đổi vai trò nhanh</Button>
              </Dropdown>
            )}
            <Dropdown menu={userMenu} trigger={['click']} placement="bottomRight">
              <button type="button" className="user-chip">
                <Avatar size={34} className="user-avatar">{initial}</Avatar>
                <span className="user-copy">
                  <strong>{user.HoTen}</strong>
                  <Tag bordered={false} color="blue">{user.TenVaiTro}</Tag>
                </span>
                <Ic.ChevronDown className="user-caret" />
              </button>
            </Dropdown>
          </div>
        </Layout.Header>

        <Layout.Content className="app-content">
          <div className="page" key={view}>
            <View params={viewParams} />
          </div>
        </Layout.Content>
      </Layout>
    </Layout>
    </AppCtx.Provider>
  );
}

function Root() {
  const [user, setUser] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(USER_KEY) || 'null');
      return saved && localStorage.getItem(TOKEN_KEY) ? saved : null;
    } catch (err) {
      return null;
    }
  });

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    window.history.replaceState(null, '', window.location.pathname);
    setUser(null);
  }, []);

  const login = useCallback(async (username, password) => {
    const res = await post('/auth/login', { username, password });
    localStorage.setItem(TOKEN_KEY, res.token);
    localStorage.setItem(USER_KEY, JSON.stringify(res.user));
    setUser(res.user);
    return res.user;
  }, []);

  const ctx = useMemo(() => ({ user, login, logout }), [user, login, logout]);

  return (
    <AppCtx.Provider value={ctx}>
      {user ? <Shell key={user.MaNhanVien} /> : <LoginPage />}
    </AppCtx.Provider>
  );
}

export default function Application() {
  const locale = A.locales && A.locales.vi_VN;
  return (
    <ConfigProvider theme={THEME} locale={locale} modal={{ closeIcon: <Ic.X /> }} drawer={{ closeIcon: <Ic.X /> }}
                    notification={{ closeIcon: <Ic.X /> }} alert={{ closeIcon: <Ic.X /> }}>
      <AntApp className="app-root" message={{ maxCount: 3, top: 20 }}>
        <PrintProvider>
          <Root />
        </PrintProvider>
      </AntApp>
    </ConfigProvider>
  );
}
