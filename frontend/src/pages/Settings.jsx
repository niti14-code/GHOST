import React, { useState, useEffect } from 'react';
import { User, Mail, GitBranch, Shield, Bell, Phone, CheckCircle, Edit3, Lock, LogIn } from 'lucide-react';
import './Settings.css';

const Settings = () => {
  const [isEditing, setIsEditing] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [showLogin, setShowLogin] = useState(false);
  const [loginForm, setLoginForm] = useState({ email: '', password: '' });
  const [registerForm, setRegisterForm] = useState({ username: '', name: '', email: '', password: '' });
  const [authMode, setAuthMode] = useState('login'); // 'login' or 'register'
  const [profile, setProfile] = useState({
    name: '',
    email: '',
    phone: '',
    username: '',
    password: ''
  });

  useEffect(() => {
    fetch('/api/auth/me')
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (data && !data.error) {
          setProfile({
            name: data.name || '',
            email: data.email || '',
            phone: data.phone || '',
            username: data.username || '',
            password: ''
          });
          setIsLoggedIn(true);
        }
      }).catch(() => {});
  }, []);

  const handleSave = async () => {
    setIsEditing(false);
    try {
      await fetch('/api/user/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(profile)
      });
    } catch (e) { console.error('Save failed:', e); }
  };

  const handleMockLogin = async () => {
    try {
      const res = await fetch('/api/auth/mock', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        setProfile({
          name: data.user.name || '',
          email: data.user.email || '',
          phone: data.user.phone || '',
          username: data.user.username || '',
          password: ''
        });
        setIsLoggedIn(true);
      }
    } catch (e) { alert('Mock login failed'); }
  };

  const handleLogin = async () => {
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(loginForm)
      });
      const data = await res.json();
      if (data.success) {
        setProfile({
          name: data.user.name || '',
          email: data.user.email || '',
          phone: data.user.phone || '',
          username: data.user.username || '',
          password: ''
        });
        setIsLoggedIn(true);
        setShowLogin(false);
      } else {
        alert(data.error || 'Login failed');
      }
    } catch { alert('Login failed'); }
  };

  const handleRegister = async () => {
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(registerForm)
      });
      const data = await res.json();
      if (data.success) {
        setProfile({
          name: data.user.name || '',
          email: data.user.email || '',
          phone: data.user.phone || '',
          username: data.user.username || '',
          password: ''
        });
        setIsLoggedIn(true);
        setShowLogin(false);
      } else {
        alert(data.error || 'Registration failed');
      }
    } catch { alert('Registration failed'); }
  };

  const handleGitHubLogin = () => {
    window.location.href = '/api/auth/github';
  };

  return (
    <div className="settings-page">
      <header className="page-header">
        <div>
          <h1>Settings</h1>
          <p>Manage your profile, security, and account preferences.</p>
        </div>
        {!isLoggedIn && (
          <div style={{ display: 'flex', gap: '8px' }}>
            <button className="btn btn-secondary" onClick={handleMockLogin}>
              <LogIn size={16} /> Quick Mock Login
            </button>
            <button className="btn btn-primary" onClick={() => setShowLogin(true)}>
              <User size={16} /> Sign In
            </button>
          </div>
        )}
      </header>

      {/* Login/Register Modal */}
      {showLogin && !isLoggedIn && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', zIndex: 100,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          backdropFilter: 'blur(8px)'
        }} onClick={() => setShowLogin(false)}>
          <div className="glass-panel" style={{ padding: '32px', width: '420px', maxWidth: '90vw' }} onClick={e => e.stopPropagation()}>
            <h3 style={{ marginBottom: '8px' }}>{authMode === 'login' ? 'Sign In' : 'Create Account'}</h3>
            <p style={{ color: 'var(--text-secondary)', fontSize: '13px', marginBottom: '24px' }}>
              {authMode === 'login' ? 'Sign in to your Ghost Protocol account' : 'Create a new account to get started'}
            </p>

            {authMode === 'login' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div className="input-with-icon active">
                  <Mail size={16} />
                  <input type="email" placeholder="Email" value={loginForm.email}
                    onChange={e => setLoginForm({...loginForm, email: e.target.value})} />
                </div>
                <div className="input-with-icon active">
                  <Lock size={16} />
                  <input type="password" placeholder="Password" value={loginForm.password}
                    onChange={e => setLoginForm({...loginForm, password: e.target.value})}
                    onKeyDown={e => e.key === 'Enter' && handleLogin()} />
                </div>
                <button className="btn btn-primary" style={{ width: '100%', marginTop: '8px' }} onClick={handleLogin}>
                  Sign In
                </button>
                <button className="btn btn-secondary" style={{ width: '100%' }} onClick={handleGitHubLogin}>
                  <GitBranch size={16} /> Sign in with GitHub
                </button>
                <p style={{ textAlign: 'center', fontSize: '13px', color: 'var(--text-secondary)' }}>
                  Don't have an account?{' '}
                  <span style={{ color: 'var(--accent-cyan)', cursor: 'pointer' }} onClick={() => setAuthMode('register')}>
                    Register
                  </span>
                </p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div className="input-with-icon active">
                  <User size={16} />
                  <input type="text" placeholder="Username" value={registerForm.username}
                    onChange={e => setRegisterForm({...registerForm, username: e.target.value})} />
                </div>
                <div className="input-with-icon active">
                  <User size={16} />
                  <input type="text" placeholder="Full Name" value={registerForm.name}
                    onChange={e => setRegisterForm({...registerForm, name: e.target.value})} />
                </div>
                <div className="input-with-icon active">
                  <Mail size={16} />
                  <input type="email" placeholder="Email" value={registerForm.email}
                    onChange={e => setRegisterForm({...registerForm, email: e.target.value})} />
                </div>
                <div className="input-with-icon active">
                  <Lock size={16} />
                  <input type="password" placeholder="Password" value={registerForm.password}
                    onChange={e => setRegisterForm({...registerForm, password: e.target.value})}
                    onKeyDown={e => e.key === 'Enter' && handleRegister()} />
                </div>
                <button className="btn btn-primary" style={{ width: '100%', marginTop: '8px' }} onClick={handleRegister}>
                  Create Account
                </button>
                <p style={{ textAlign: 'center', fontSize: '13px', color: 'var(--text-secondary)' }}>
                  Already have an account?{' '}
                  <span style={{ color: 'var(--accent-cyan)', cursor: 'pointer' }} onClick={() => setAuthMode('login')}>
                    Sign In
                  </span>
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="settings-content">
        <div className="settings-sidebar">
          <button className="settings-nav-item active"><User size={18} /> Profile</button>
          <button className="settings-nav-item"><Shield size={18} /> Security</button>
          <button className="settings-nav-item"><Bell size={18} /> Notifications</button>
        </div>
        
        <div className="settings-main">
          {/* Profile Card */}
          <div className="glass-panel settings-card fade-in-up">
            <h3 className="card-title">User Profile</h3>
            <div className="profile-header">
              <div className="profile-avatar">
                <User size={32} color="var(--accent-purple)" />
              </div>
              <div style={{ flex: 1 }}>
                <h2>{profile.name || 'Not signed in'}</h2>
                <p style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>{profile.email || 'Sign in to manage your profile'}</p>
              </div>
              {isLoggedIn && (
                !isEditing ? (
                  <button className="btn btn-secondary" onClick={() => setIsEditing(true)}>
                    <Edit3 size={15} /> Edit Profile
                  </button>
                ) : (
                  <button className="btn btn-primary" onClick={handleSave}>
                    <CheckCircle size={15} /> Save Changes
                  </button>
                )
              )}
            </div>
            
            <div className="profile-form">
              <div className="form-group">
                <label>Username</label>
                <div className={`input-with-icon ${isEditing ? 'active' : ''}`}>
                  <User size={15} />
                  <input type="text" value={profile.username} disabled={!isEditing}
                    onChange={(e) => setProfile({...profile, username: e.target.value})} placeholder="username" />
                </div>
              </div>
              <div className="form-group">
                <label>Full Name</label>
                <div className={`input-with-icon ${isEditing ? 'active' : ''}`}>
                  <User size={15} />
                  <input type="text" value={profile.name} disabled={!isEditing}
                    onChange={(e) => setProfile({...profile, name: e.target.value})} placeholder="Your name" />
                </div>
              </div>
              <div className="form-group">
                <label>Email Address</label>
                <div className={`input-with-icon ${isEditing ? 'active' : ''}`}>
                  <Mail size={15} />
                  <input type="email" value={profile.email} disabled={!isEditing}
                    onChange={(e) => setProfile({...profile, email: e.target.value})} placeholder="email@example.com" />
                </div>
              </div>
              <div className="form-group">
                <label>Phone Number</label>
                <div className={`input-with-icon ${isEditing ? 'active' : ''}`}>
                  <Phone size={15} />
                  <input type="text" value={profile.phone} disabled={!isEditing}
                    onChange={(e) => setProfile({...profile, phone: e.target.value})} placeholder="+1 234 567 8900" />
                </div>
              </div>
              {isEditing && (
                <div className="form-group" style={{ gridColumn: 'span 2' }}>
                  <label>New Password (leave blank to keep current)</label>
                  <div className="input-with-icon active">
                    <Lock size={15} />
                    <input type="password" value={profile.password}
                      onChange={(e) => setProfile({...profile, password: e.target.value})} placeholder="••••••••" />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Connected Accounts */}
          <div className="glass-panel settings-card fade-in-up" style={{ animationDelay: '0.1s' }}>
            <h3 className="card-title">Connected Accounts</h3>
            <p style={{ color: 'var(--text-secondary)', fontSize: '13px', marginBottom: '16px' }}>
              Link your GitHub account for repository sync and push features.
            </p>
            <div className="account-row connected">
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div className="account-icon"><GitBranch size={20} color="var(--text-primary)" /></div>
                <div>
                  <div style={{ fontWeight: 600, fontSize: '14px' }}>GitHub</div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                    {isLoggedIn ? `Connected as @${profile.username || 'ghost_dev'}` : 'Not connected'}
                  </div>
                </div>
              </div>
              <button className="btn btn-secondary btn-sm" onClick={handleGitHubLogin}>
                {isLoggedIn ? 'Reconnect' : 'Connect'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Settings;
