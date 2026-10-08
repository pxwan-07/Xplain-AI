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
        fixed inset-y-0 left-0 z-50 w-[272px] glass
        transform transition-transform duration-300 ease-in-out lg:relative lg:translate-x-0
        ${isOpen ? 'translate-x-0' : '-translate-x-full'}
      `}
      style={{ border: 'none' }}
    >
      <div className="h-16 lg:h-20 flex items-center justify-between px-6 mb-2">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-[var(--accent-gradient)] flex items-center justify-center text-white shadow-md">
            <Sparkles size={16} />
          </div>
          <span className="font-bold text-xl text-text tracking-tight">Xplain</span>
        </div>
        <button onClick={() => setIsOpen(false)} className="lg:hidden text-text hover:text-[var(--accent)] p-1 rounded-lg">
          <XIcon size={20} />
        </button>
      </div>

      <nav className="p-4 flex flex-col gap-1 overflow-y-auto h-[calc(100vh-80px)]">
        {navItems.map(item => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.path}
              to={item.path}
              onClick={() => setIsOpen(false)}
              className={({ isActive }) => 
                `relative px-4 h-[44px] flex items-center gap-3 rounded-full text-[14px] font-medium transition-all duration-300
                 ${isActive 
                   ? 'text-[var(--pill-active-text)] bg-[var(--pill-active-bg)] font-bold shadow-sm' 
                   : 'text-text-muted hover:text-text hover:bg-[var(--hover-tonal)] font-medium'}`
              }
            >
              <Icon size={18} />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
};

export default Sidebar;
