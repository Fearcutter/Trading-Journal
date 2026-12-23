import { Menu } from 'lucide-react';

interface TopBarProps {
  title: string;
  sessionId?: string;
  /** Opens the sidebar on phones. */
  onMenu: () => void;
}

export default function TopBar({ title, onMenu }: TopBarProps) {
  return (
    <header className="h-14 border-b border-slate-700 flex items-center gap-3 px-4 md:px-6">
      <button onClick={onMenu} aria-label="Open menu" className="md:hidden p-2 -ml-2 rounded-lg text-slate-300 hover:bg-slate-700"><Menu size={20} /></button>
      <h2 className="text-lg font-semibold text-slate-50">{title}</h2>
    </header>
  );
}
