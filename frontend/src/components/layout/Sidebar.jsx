import React from 'react';
import { NavLink } from 'react-router-dom';
import '../../styles/design-system.css';

const Sidebar = () => {
  const navItems = [
    { label: 'Dashboard', path: '/' },
    { label: 'Upload Dataset', path: '/upload' },
    { label: 'Dataset Overview', path: '/dataset' },
    { label: 'Data Health', path: '/data-health' },
    { label: 'Preprocessing', path: '/preprocessing' },
    { label: 'Fairness Audit', path: '/fairness-audit' },
    { label: 'Model Performance', path: '/model-performance' },
    { label: 'SHAP Analysis', path: '/shap' },
    { label: 'LIME Analysis', path: '/lime' },
    { label: 'Insights', path: '/insights' },
    { label: 'Report', path: '/report' }
  ];

  return (
    <div style={{
      width: '250px',
      height: '100vh',
      position: 'fixed',
      left: 0,
      top: '60px',
      backgroundColor: 'var(--surface-color)',
      backdropFilter: 'blur(20px)',
      WebkitBackdropFilter: 'blur(20px)',
      borderRight: '1px solid var(--glass-border)',
      padding: 'var(--spacing-md)',
      overflowY: 'auto'
    }}>
      <nav style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {navItems.map(item => (
          <NavLink
            key={item.path}
            to={item.path}
            style={({ isActive }) => ({
              padding: '10px 16px',
              borderRadius: 'var(--border-radius-sm)',
              textDecoration: 'none',
              color: isActive ? 'white' : 'var(--text-primary)',
              backgroundColor: isActive ? 'var(--primary-color)' : 'transparent',
              fontWeight: isActive ? '600' : '400',
              transition: 'background-color 0.2s'
            })}
          >
            {item.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
};

export default Sidebar;
