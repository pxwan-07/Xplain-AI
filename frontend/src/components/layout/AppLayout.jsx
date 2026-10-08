import React, { useContext, useEffect, useState } from 'react';
import Sidebar from './Sidebar';
import { AuditContext } from '../../context/AuditContext';
import { Moon, Sun, Menu, X } from 'lucide-react';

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
        <span className="text-text-muted text-xs">Saving...</span>
      )}
      {persistence?.saveError && (
        <span className="text-danger text-xs">Save Error</span>
      )}
      <div className="flex items-center gap-2 text-sm bg-[var(--hover-tonal)] px-3 sm:px-4 py-1.5 rounded-full border border-[var(--glass-border)]">
        <span className="text-text-muted font-medium hidden sm:inline">Audit:</span>
        <span className="text-text font-semibold hidden sm:inline mr-2 truncate max-w-[120px]">{auditState.name}</span>
        <div className={`badge ${
          auditState.status === 'completed' ? 'badge-completed' :
          auditState.status === 'in_progress' ? 'badge-active' :
          'badge-draft'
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
    <div className="lg:grid lg:grid-cols-[272px_minmax(0,1fr)] lg:gap-4 lg:p-4 flex h-screen w-full overflow-hidden relative bg-bg">
      <div className="bg-orbs" aria-hidden="true" style={{ position: 'absolute', inset: 0, zIndex: 0, pointerEvents: 'none', overflow: 'hidden' }}>
        <div style={{
          position: 'absolute', left: '-10%', bottom: '-10%', width: '60vw', height: '60vw', borderRadius: '50%',
          background: theme === 'dark' ? 'rgba(47, 123, 255, 0.55)' : 'rgba(122, 169, 255, 0.55)',
          filter: 'blur(80px)', animation: 'blob-drift 40s infinite alternate ease-in-out'
        }} />
        <div style={{
          position: 'absolute', right: '-10%', top: '-10%', width: '50vw', height: '50vw', borderRadius: '50%',
          background: theme === 'dark' ? 'rgba(31, 91, 255, 0.45)' : 'rgba(168, 212, 255, 0.55)',
          filter: 'blur(80px)', animation: 'blob-drift 40s infinite alternate-reverse ease-in-out'
        }} />
        <div style={{
          position: 'absolute', left: '40%', top: '30%', width: '40vw', height: '40vw', borderRadius: '50%',
          background: theme === 'dark' ? 'rgba(56, 189, 248, 0.25)' : 'rgba(191, 230, 255, 0.55)',
          filter: 'blur(80px)', animation: 'blob-drift 30s infinite alternate ease-in-out', animationDelay: '-10s'
        }} />
      </div>

      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div 
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <Sidebar isOpen={sidebarOpen} setIsOpen={setSidebarOpen} />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden relative z-10">
        {/* Header */}
        <header className="h-16 flex items-center justify-between px-4 lg:px-8 glass z-30 shrink-0 sticky top-0 lg:rounded-[28px] lg:mb-4 lg:h-[72px]">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <button 
              className="lg:hidden p-2 text-text hover:bg-[var(--hover-tonal)] rounded-lg shrink-0"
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
              className="p-2 w-10 h-10 flex items-center justify-center rounded-full btn-tonal transition-colors"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 overflow-y-auto p-4 lg:p-4 relative min-w-0 w-full" style={{ scrollBehavior: 'smooth' }}>
          <div className="w-full max-w-[1280px] mx-auto animate-fade-in relative z-10">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
};

export default AppLayout;
