import {
  Printer, Plus, Search, UserPlus, Lock, LockOpen, Trash2, User, Users, Wrench, Zap,
  ShoppingCart, Save, CloudDownload, X, Check, CircleCheck, CircleX, Truck, TriangleAlert,
  Wallet, Tags, Tag, ArrowLeftRight, ShieldCheck, Undo2, TrendingUp, ChevronRight, ChevronDown,
  PanelLeftOpen, PanelLeftClose, LogOut, Inbox, PackagePlus, Filter, FileText, FileSearch,
  Eye, Pencil, Download, CircleDollarSign, Database, Clock, Lightbulb, ChartColumn,
  LayoutDashboard, LayoutGrid, ClipboardCheck, Settings, Crown, Calculator,
  Info, ChevronUp, ChevronsUpDown, Calendar, CircleHelp, ChevronLeft, Ellipsis, ArrowRight
} from 'lucide-react';

const LUCIDE = {
  Printer, Plus, Search, UserPlus, Lock, LockOpen, Trash2, User, Users, Wrench, Zap,
  ShoppingCart, Save, CloudDownload, X, Check, CircleCheck, CircleX, Truck, TriangleAlert,
  Wallet, Tags, Tag, ArrowLeftRight, ShieldCheck, Undo2, TrendingUp, ChevronRight, ChevronDown,
  PanelLeftOpen, PanelLeftClose, LogOut, Inbox, PackagePlus, Filter, FileText, FileSearch,
  Eye, Pencil, Download, CircleDollarSign, Database, Clock, Lightbulb, ChartColumn,
  LayoutDashboard, LayoutGrid, ClipboardCheck, Settings, Crown, Calculator,
  Info, ChevronUp, ChevronsUpDown, Calendar, CircleHelp, ChevronLeft, Ellipsis, ArrowRight
};

const FILLED = new Set(['Zap']);

function wrap(name, Glyph) {
  const filled = FILLED.has(name);
  const Icon = ({ className = '', style, onClick, spin, ...rest }) => (
    <span role="img" aria-label={name} className={`anticon lucide-icon ${className}`.trim()}
          style={style} onClick={onClick}>
      <Glyph size="1em" strokeWidth={1.75} absoluteStrokeWidth
             fill={filled ? 'currentColor' : 'none'} {...rest} />
    </span>
  );
  Icon.displayName = `Lucide(${name})`;
  return Icon;
}

export const Ic = Object.fromEntries(Object.entries(LUCIDE).map(([n, G]) => [n, wrap(n, G)]));
