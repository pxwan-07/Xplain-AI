import React, { useContext, useEffect, useState } from 'react';
import Sidebar from './Sidebar';
import { AuditContext } from '../../context/AuditContext';
import { Moon, Sun, Menu } from 'lucide-react';
import { useLocation } from 'react-router-dom';

const getPageTitle = (pathname) => {
  const routes = {
    '/': 'Dashboard',
    '/text-bias-audit': 'Text Bias Audit',
    '/upload': 'Upload Dataset',
    '/dataset': 'Dataset Overview',
    '/data-health': 'Data Health',
    '/preprocessing': 'Preprocessing',
    '/fairness-audit': 'Fairness Audit',
    '/model-performance': 'Model Performance',
    '/shap': 'SHAP Analysis',
    '/shap-analysis': 'SHAP Analysis',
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
        <span className="text-text font-semibold hidden sm:inline mr-2 truncate max-w-[180px] lg:max-w-[260px]" title={auditState.name}>
          {auditState.name}
        </span>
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
    <div className="flex flex-row h-screen min-h-[100dvh] w-full overflow-hidden relative lg:p-6 lg:gap-6">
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
      <div className="flex-1 flex flex-col min-w-0 w-full h-full overflow-hidden relative z-10">
        {/* Header */}
        <header className="h-16 flex items-center justify-between px-3 sm:px-4 lg:px-6 glass-subtle z-30 shrink-0 sticky top-0 lg:rounded-[24px] lg:mb-6 lg:h-[72px] gap-2">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
            <button 
              className="lg:hidden p-2 text-text hover:bg-[var(--hover-tonal)] rounded-lg shrink-0 transition-colors"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open sidebar"
            >
              <Menu size={22} />
            </button>
            <div className="font-bold text-lg sm:text-xl lg:text-2xl tracking-tight text-text lg:ml-2 truncate">
              {pageTitle}
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <AuditHeaderInfo />
            <button 
              onClick={toggleTheme}
              className="p-2 w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-full btn-tonal transition-colors hover:scale-105 active:scale-95 shrink-0"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
            </button>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 overflow-y-auto px-3 py-4 sm:p-4 lg:p-0 relative min-w-0 w-full" style={{ scrollBehavior: 'smooth' }}>
          <div className="w-full max-w-[1440px] mx-auto animate-fade-in relative z-10 pb-16 min-w-0">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
};

export default AppLayout;
