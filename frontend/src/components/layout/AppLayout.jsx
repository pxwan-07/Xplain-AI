import React, { useContext, useEffect, useState } from 'react';
import Sidebar from './Sidebar';
import { AuditContext } from '../../context/AuditContext';
import { Moon, Sun, Menu } from 'lucide-react';
import { useLocation } from 'react-router-dom';

const getPageTitle = (pathname) => {
  const routes = {
    '/': 'Dashboard',
    '/upload': 'Upload Dataset',
    '/dataset': 'Dataset Overview',
    '/data-health': 'Data Health',
    '/preprocessing': 'Preprocessing',
    '/fairness-audit': 'Fairness Audit',
    '/model-performance': 'Model Performance',
    '/shap': 'SHAP Analysis',
    '/lime': 'LIME Analysis',
    '/insights': 'Insights',
    '/report': 'Report'
  };
  return routes[pathname] || 'Dashboard';
};

const AuditHeaderInfo = () => {
  const { auditState, persistence } = useContext(AuditContext);

  if (!auditState) return null;

  return (
    <div className="flex items-center gap-4">
      {persistence?.isSaving && (
        <span className="text-text-muted text-xs font-semibold tracking-wider uppercase">Saving...</span>
      )}
      {persistence?.saveError && (
        <span className="text-danger text-xs font-semibold tracking-wider uppercase">Save Error</span>
      )}
      <div className="flex items-center gap-2 text-sm bg-[var(--hover-tonal)] px-3 sm:px-4 py-1.5 rounded-full border border-[var(--glass-border)] shadow-sm backdrop-blur-md">
        <span className="text-text-muted font-medium hidden sm:inline">Audit:</span>
        <span className="text-text font-semibold hidden sm:inline mr-2 truncate max-w-[120px]">{auditState.name}</span>
        <div className={`badge ${
          auditState.status === 'completed' ? 'badge-pass' :
          auditState.status === 'in_progress' ? 'badge-warning' :
          'badge-neutral'
        }`}>
          {auditState.status.replace('_', ' ')}
        </div>
      </div>
    </div>
  );
};

const AppLayout = ({ children }) => {
  const [theme, setTheme] = useState(() => {
    return localStorage.getItem('theme') || 
      (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  });
  
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();
  const pageTitle = getPageTitle(location.pathname);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme(prev => prev === 'dark' ? 'light' : 'dark');
  };

  return (
    <div className="lg:grid lg:grid-cols-[272px_minmax(0,1fr)] lg:gap-6 lg:p-6 flex h-screen w-full overflow-hidden relative">
      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div 
          className="fixed inset-0 bg-black/40 backdrop-blur-sm z-40 lg:hidden transition-all duration-300"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <Sidebar isOpen={sidebarOpen} setIsOpen={setSidebarOpen} />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden relative z-10">
        {/* Header */}
        <header className="h-16 flex items-center justify-between px-4 lg:px-6 glass-subtle z-30 shrink-0 sticky top-0 lg:rounded-[24px] lg:mb-6 lg:h-[72px]">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <button 
              className="lg:hidden p-2 text-text hover:bg-[var(--hover-tonal)] rounded-lg shrink-0 transition-colors"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu size={24} />
            </button>
            <div className="font-bold text-xl lg:text-2xl tracking-tight text-text lg:ml-2 truncate">
              {pageTitle}
            </div>
          </div>

          <div className="flex items-center gap-4">
            <AuditHeaderInfo />
            <button 
              onClick={toggleTheme}
              className="p-2 w-10 h-10 flex items-center justify-center rounded-full btn-tonal transition-colors hover:scale-105 active:scale-95"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 overflow-y-auto p-4 lg:p-0 relative min-w-0 w-full" style={{ scrollBehavior: 'smooth' }}>
          <div className="w-full max-w-[1440px] mx-auto animate-fade-in relative z-10 pb-16">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
};

export default AppLayout;
