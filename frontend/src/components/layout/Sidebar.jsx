import React from 'react';
import { NavLink } from 'react-router-dom';
import { 
  LayoutDashboard, UploadCloud, Database, Activity, 
  Wrench, Scale, LineChart, Target, Search, 
  Lightbulb, FileText, X as XIcon, Sparkles
} from 'lucide-react';

const Sidebar = ({ isOpen, setIsOpen }) => {
  const navItems = [
    { label: 'Dashboard', path: '/', icon: LayoutDashboard },
    { label: 'Upload Dataset', path: '/upload', icon: UploadCloud },
    { label: 'Dataset Overview', path: '/dataset', icon: Database },
    { label: 'Data Health', path: '/data-health', icon: Activity },
    { label: 'Preprocessing', path: '/preprocessing', icon: Wrench },
    { label: 'Fairness Audit', path: '/fairness-audit', icon: Scale },
    { label: 'Model Performance', path: '/model-performance', icon: LineChart },
    { label: 'SHAP Analysis', path: '/shap', icon: Target },
    { label: 'LIME Analysis', path: '/lime', icon: Search },
    { label: 'Insights', path: '/insights', icon: Lightbulb },
    { label: 'Report', path: '/report', icon: FileText }
  ];

  return (
    <div 
      className={`
        fixed inset-y-0 left-0 z-50 w-[272px] shrink-0 glass-panel
        transform transition-transform duration-300 ease-in-out lg:relative lg:translate-x-0
        flex flex-col h-full
        ${isOpen ? 'translate-x-0' : '-translate-x-full'}
      `}
    >
      <div className="h-20 flex items-center justify-between px-6 shrink-0 border-b border-[var(--glass-border)]">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-[10px] bg-[var(--accent-gradient)] flex items-center justify-center text-white shadow-[0_4px_12px_rgba(99,102,241,0.4)]">
            <Sparkles size={18} />
          </div>
          <span className="font-bold text-xl text-text tracking-tight">Xplain AI</span>
        </div>
        <button 
          onClick={() => setIsOpen(false)} 
          className="lg:hidden text-text-muted hover:text-text p-2 rounded-full hover:bg-[var(--hover-tonal)] transition-colors"
        >
          <XIcon size={20} />
        </button>
      </div>

      <nav className="p-4 flex flex-col gap-1 overflow-y-auto flex-1 custom-scrollbar">
        {navItems.map(item => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.path}
              to={item.path}
              onClick={() => setIsOpen(false)}
              className={({ isActive }) => 
                `relative px-4 h-[44px] flex items-center gap-3 rounded-[12px] text-[14px] transition-all duration-200
                 ${isActive 
                   ? 'text-[var(--pill-active-text)] bg-[var(--pill-active-bg)] font-semibold shadow-[0_2px_8px_rgba(0,0,0,0.05)] border border-[rgba(255,255,255,0.05)]' 
                   : 'text-text-muted hover:text-text hover:bg-[var(--hover-tonal)] font-medium'}`
              }
            >
              <Icon size={18} strokeWidth={2} />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
      
      <div className="p-4 shrink-0 border-t border-[var(--glass-border)]">
        <div className="px-4 py-3 rounded-[12px] bg-[var(--hover-tonal)] border border-[var(--glass-border)] flex items-center justify-center">
            <span className="text-xs text-text-muted font-medium tracking-wide">v2.0 Beta</span>
        </div>
      </div>
    </div>
  );
};

export default Sidebar;
