import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  TrendingUp,
  Calendar,
  BarChart3,
  Target,
  FileText,
  BookMarked,
  FlaskConical,
  Layers,
  Calculator,
  Landmark,
  Settings,
  LogOut,
  ArrowLeftRight,
  Dices,
  Sigma,
  Briefcase,
  Zap,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useView } from '../../context/ViewContext';
import { canViewPath } from '../../constants/coachSections';

const navItems = [
  { to: '/', icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/quick', icon: Zap, label: 'Quick Log' },
  { to: '/live-trading', icon: TrendingUp, label: 'Live Trading' },
  { to: '/backtesting', icon: FlaskConical, label: 'Backtesting' },
  { to: '/journal', icon: FileText, label: 'Journal' },
  { to: '/calendar', icon: Calendar, label: 'Calendar' },
  { to: '/analytics', icon: BarChart3, label: 'Analytics' },
  { to: '/mfe-mae', icon: Target, label: 'MFE / MAE' },
  { to: '/playbook', icon: BookMarked, label: 'Playbook' },
  { to: '/confluences', icon: Layers, label: 'Category Analytics' },
  { to: '/risk-calculator', icon: Calculator, label: 'Risk Calculator' },
  { to: '/apex-accounts', icon: Landmark, label: 'Funded Accounts' },
  { to: '/business', icon: Briefcase, label: 'Business' },
  { to: '/prop-ev', icon: Dices, label: 'Prop Firm EV' },
  { to: '/ror-sim', icon: Sigma, label: 'Risk of Ruin & EV' },
  { to: '/settings', icon: Settings, label: 'Settings' },
];

/** Always there on wide screens; on phones it slides in over the page while `open`. */
export default function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { signOut, user } = useAuth();
  const view = useView();
  const visibleItems = navItems.filter(item => canViewPath(item.to, view.mode, view.sharedSections));

  return (
    <>
    {open && <div onClick={onClose} className="fixed inset-0 bg-black/60 z-30 md:hidden" aria-hidden />}
    <aside className={`w-56 bg-slate-800 border-r border-slate-700 flex-col h-screen top-0 max-md:fixed max-md:left-0 max-md:h-dvh max-md:overflow-y-auto max-md:z-40 md:sticky md:flex ${open ? 'flex' : 'hidden'}`}>
      <div className="h-14 flex items-center px-4 border-b border-slate-700">
        <h1 className="text-lg font-bold text-slate-50 tracking-tight">Trading Journal</h1>
      </div>
      <nav className="flex-1 p-3 space-y-1">
        {visibleItems.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            onClick={onClose}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-slate-700 text-slate-50'
                  : 'text-slate-400 hover:text-slate-50 hover:bg-slate-700/50'
              }`
            }
          >
            <Icon size={18} />
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="p-3 border-t border-slate-700">
        <div className="px-3 py-1 mb-2 text-xs text-slate-500 truncate">{user?.email}</div>
        {view.otherJournalLabel && (
          <button
            onClick={view.switchJournal}
            className="flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-slate-400 hover:text-slate-50 hover:bg-slate-700/50 transition-colors w-full text-left"
          >
            <ArrowLeftRight size={18} className="shrink-0" />
            <span className="truncate">Switch to {view.otherJournalLabel}</span>
          </button>
        )}
        <button
          onClick={signOut}
          className="flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-slate-400 hover:text-slate-50 hover:bg-slate-700/50 transition-colors w-full"
        >
          <LogOut size={18} />
          Sign Out
        </button>
      </div>
    </aside>
    </>
  );
}
