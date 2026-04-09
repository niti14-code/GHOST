import React, { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { LayoutDashboard, TerminalSquare, GitBranch, Settings, LogOut, Zap } from 'lucide-react';

const Sidebar = () => {
  const location = useLocation();
  const [user, setUser] = useState(null);

  useEffect(() => {
    fetch('/api/auth/me')
      .then(r => r.ok ? r.json() : null)
      .then(data => { if (data && !data.error) setUser(data); })
      .catch(() => {});
  }, []);

  const isEnvPage = location.pathname.startsWith('/env/');

  return (
    <div className="sidebar">
      <div className="sidebar-logo">
        <div className="sidebar-logo-icon">
          <Zap size={20} color="white" />
        </div>
        <span className="sidebar-logo-text text-gradient">Ghost Protocol</span>
      </div>
      
      <div className="nav-links">
        <NavLink to="/" className={({isActive}) => `nav-item ${isActive ? 'active' : ''}`} end>
          <LayoutDashboard size={19} />
          Dashboard
        </NavLink>
        <NavLink 
          to={isEnvPage ? location.pathname : '/env/demo'} 
          className={`nav-item ${isEnvPage ? 'active' : ''}`}
        >
          <TerminalSquare size={19} />
          Spawn Environment
        </NavLink>
        <NavLink to="/github" className={({isActive}) => `nav-item ${isActive ? 'active' : ''}`}>
          <GitBranch size={19} />
          GitHub Sync
        </NavLink>
        
        <div style={{ flex: 1 }} />

        <div className="sidebar-footer">
          <NavLink to="/settings" className={({isActive}) => `nav-item ${isActive ? 'active' : ''}`}>
            <Settings size={19} />
            Settings
          </NavLink>
          <a href="/" className="nav-item" onClick={(e) => {
            e.preventDefault();
            fetch('/api/auth/logout', { method: 'POST' }).then(() => window.location.reload());
          }}>
            <LogOut size={19} />
            Sign Out
          </a>
        </div>
      </div>
    </div>
  );
};

export default Sidebar;
