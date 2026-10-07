import React from 'react';
import Sidebar from './Sidebar';

const AppLayout = ({ children }) => {
  return (
    <div style={{ display: 'flex', minHeight: '100vh', backgroundColor: 'var(--background-light)' }}>
      {/* Header */}
      <header style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        height: '60px',
        backgroundColor: 'var(--surface-color)',
        backdropFilter: 'blur(20px)',
        WebkitBackdropFilter: 'blur(20px)',
        borderBottom: '1px solid var(--glass-border)',
        zIndex: 100,
        display: 'flex',
        alignItems: 'center',
        padding: '0 var(--spacing-lg)'
      }}>
        <div style={{ fontWeight: 'bold', fontSize: '20px', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '10px' }}>
          Explain AI
          <span style={{ fontSize: '12px', fontWeight: 'normal', color: 'var(--text-secondary)', backgroundColor: 'rgba(0,0,0,0.05)', padding: '4px 8px', borderRadius: '12px' }}>
            AI Audit Platform
          </span>
        </div>
      </header>

      {/* Sidebar */}
      <Sidebar />

      {/* Main Content Area */}
      <main style={{
        marginLeft: '250px',
        marginTop: '60px',
        padding: 'var(--spacing-xl)',
        flex: 1,
        width: 'calc(100% - 250px)'
      }}>
        {children}
      </main>
    </div>
  );
};

export default AppLayout;
