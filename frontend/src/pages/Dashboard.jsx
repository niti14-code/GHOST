import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Activity, Server, AlertTriangle, CheckCircle, Clock, UploadCloud, GitBranch, Loader2, Shield, Zap, Box } from 'lucide-react';
import { AreaChart, Area, XAxis, Tooltip, ResponsiveContainer } from 'recharts';
import './Dashboard.css';

const performanceData = [
  { time: '10:00', cpu: 32, memory: 45 },
  { time: '10:15', cpu: 48, memory: 42 },
  { time: '10:30', cpu: 22, memory: 38 },
  { time: '10:45', cpu: 75, memory: 58 },
  { time: '11:00', cpu: 55, memory: 52 },
  { time: '11:15', cpu: 85, memory: 68 },
  { time: '11:30', cpu: 38, memory: 46 }
];

const Dashboard = () => {
  const navigate = useNavigate();
  const [uploadType, setUploadType] = useState('github');
  const [projectUrl, setProjectUrl] = useState('');
  const [localFolderStatus, setLocalFolderStatus] = useState(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [healthReport, setHealthReport] = useState(null);
  const [lastEnvId, setLastEnvId] = useState(null);
  const [activeEnvs, setActiveEnvs] = useState([]);
  const [user, setUser] = useState(null);

  // Fetch active environments and user — with auto-refresh
  useEffect(() => {
    const fetchEnvs = () => {
      fetch('/api/env/active')
        .then(r => r.ok ? r.json() : [])
        .then(data => { if (Array.isArray(data)) setActiveEnvs(data); })
        .catch(() => {});
    };

    fetchEnvs();
    const interval = setInterval(fetchEnvs, 3000);

    fetch('/api/auth/me')
      .then(r => r.ok ? r.json() : null)
      .then(data => { if (data && !data.error) setUser(data); })
      .catch(() => {});

    return () => clearInterval(interval);
  }, []);

  const handleAnalyze = async () => {
    if (uploadType === 'github' && !projectUrl) return;

    setIsAnalyzing(true);
    setHealthReport(null);

    try {
      let res;
      if (uploadType === 'github') {
        res = await fetch('/api/analyze/github', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ repoUrl: projectUrl })
        });
      } else {
        const formData = new FormData();
        const input = document.getElementById('folder-upload');
        if (input && input.files.length > 0) {
          for (let file of input.files) {
            if (file.webkitRelativePath.includes('/node_modules/') ||
              file.webkitRelativePath.includes('/.git/')) {
              continue;
            }
            formData.append('files', file);
            formData.append('paths', file.webkitRelativePath || file.name);
          }
        } else {
          throw new Error('No files selected');
        }
        res = await fetch('/api/analyze/upload', {
          method: 'POST',
          body: formData
        });
      }

      const raw = await res.json();
      if (!res.ok) throw new Error(raw.error || 'Analysis failed');
      setHealthReport(raw.health);
      setLastEnvId(raw.env.id);

      // Refresh active environments count
      fetch('/api/env/active')
        .then(r => r.ok ? r.json() : [])
        .then(data => { if (Array.isArray(data)) setActiveEnvs(data); })
        .catch(() => { });

      // Redirect to spawn env for degraded health
      if (raw.health && raw.health.overallStatus !== 'Passed') {
        setTimeout(() => navigate(`/env/${raw.env.id}`), 4000);
      }
    } catch (e) {
      console.error(e);
      alert(e.message || 'Analysis failed');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const formatTTL = (seconds) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m`;
  };

  const timeSince = (dateStr) => {
    const seconds = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
    if (seconds < 60) return 'just now';
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
    return `${Math.floor(seconds / 86400)}d ago`;
  };

  return (
    <div className="dashboard">
      <header className="page-header">
        <div>
          <h1>Hello,Developer </h1>
          <p>
            <Activity size={14} color="var(--accent-green)" />
            System health monitoring active
          </p>
        </div>
      </header>

      <div className="dashboard-grid">

        {/* Quick Stats */}
        <div className="stats-row">
          <div className="glass-panel stat-mini-card">
            <div className="stat-icon purple"><Shield size={22} color="var(--accent-purple)" /></div>
            <div>
              <div className="stat-value">{activeEnvs.length}</div>
              <div className="stat-label">Active Envs</div>
            </div>
          </div>
          <div className="glass-panel stat-mini-card">
            <div className="stat-icon cyan"><Zap size={22} color="var(--accent-cyan)" /></div>
            <div>
              <div className="stat-value" style={{ color: 'var(--accent-green)' }}>●</div>
              <div className="stat-label">System Status</div>
            </div>
          </div>
          <div className="glass-panel stat-mini-card">
            <div className="stat-icon green"><Box size={22} color="var(--accent-green)" /></div>
            <div>
              <div className="stat-value">2h</div>
              <div className="stat-label">Default TTL</div>
            </div>
          </div>
          <div className="glass-panel stat-mini-card">
            <div className="stat-icon magenta"><GitBranch size={22} color="var(--accent-magenta)" /></div>
            <div>
              <div className="stat-value">Mock</div>
              <div className="stat-label">GitHub Mode</div>
            </div>
          </div>
        </div>

        {/* Project Analysis Upload Section */}
        <div className="glass-panel analysis-card col-span-3 fade-in-up">
          <div className="card-header border-bottom">
            <div>
              <h3>Analyze Project Environment</h3>
              <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                Upload your project to check system compatibility. Mismatches will trigger a Ghost Spawn Environment.
              </p>
            </div>
          </div>

          <div className="upload-controls">
            <div className="upload-tabs">
              <button
                className={`tab-btn-small ${uploadType === 'github' ? 'active' : ''}`}
                onClick={() => setUploadType('github')}
              >
                <GitBranch size={15} /> GitHub Repository
              </button>
              <button
                className={`tab-btn-small ${uploadType === 'local' ? 'active' : ''}`}
                onClick={() => setUploadType('local')}
              >
                <UploadCloud size={15} /> Local Files
              </button>
            </div>

            <div className="upload-input-group">
              {uploadType === 'github' ? (
                <input
                  type="text"
                  placeholder="https://github.com/username/repository"
                  value={projectUrl}
                  onChange={(e) => setProjectUrl(e.target.value)}
                  className="project-input"
                  onKeyDown={(e) => e.key === 'Enter' && handleAnalyze()}
                />
              ) : (
                <div className={`file-drop-zone ${localFolderStatus ? 'active' : ''}`}>
                  <UploadCloud size={22} color={localFolderStatus ? 'var(--accent-cyan)' : 'var(--text-muted)'} />
                  <span style={{ color: localFolderStatus ? 'var(--text-primary)' : 'var(--text-secondary)' }}>
                    {localFolderStatus || 'Click to select project folder'}
                  </span>
                  <input
                    type="file"
                    id="folder-upload"
                    webkitdirectory="true"
                    directory="true"
                    multiple
                    onChange={(e) => {
                      if (e.target.files.length > 0) {
                        setLocalFolderStatus(`${e.target.files.length} files selected`);
                      } else {
                        setLocalFolderStatus(null);
                      }
                    }}
                    style={{ position: 'absolute', opacity: 0, width: '100%', height: '100%', left: 0, top: 0, cursor: 'pointer' }}
                  />
                </div>
              )}

              <button
                className="btn btn-primary"
                onClick={handleAnalyze}
                disabled={isAnalyzing || (uploadType === 'github' && !projectUrl)}
              >
                {isAnalyzing ? <><Loader2 size={16} className="spin-anim" /> Scanning...</> : 'Analyze Setup'}
              </button>
            </div>
          </div>

          {/* Health Report */}
          {healthReport && (
            <div className={`health-report-container ${healthReport.overallStatus.toLowerCase()}-report fade-in`}>
              <h4>Environment Health Report</h4>

              {healthReport.overallStatus === 'Passed' ? (
                <div className="healthy-message">
                  <CheckCircle size={24} color="var(--accent-green)" />
                  <div>
                    <strong>Environment is healthy!</strong>
                    <p>Your system has all required dependencies. The Ghost IDE will auto-install and configure everything.</p>
                  </div>
                  {lastEnvId && (
                    <button className="btn btn-primary" style={{ marginLeft: 'auto' }} onClick={() => navigate(`/env/${lastEnvId}`)}>
                      Launch Ghost IDE →
                    </button>
                  )}
                </div>
              ) : (
                <div className="degraded-message">
                  <div className="degraded-header">
                    <AlertTriangle size={24} color="var(--accent-magenta)" />
                    <div>
                      <strong>Health Risks Detected</strong>
                      <p>System incompatibilities found. Redirecting to Ghost Spawn Environment for auto-setup...</p>
                    </div>
                  </div>
                  <div className="redirect-countdown">
                    <span>Spawning Ghost Environment — auto-installing dependencies...</span>
                    <div className="loader-line"></div>
                  </div>
                </div>
              )}

              <div className="health-checks report-checks">
                {healthReport.checks.map((check, idx) => (
                  <div key={idx} className="check-item inline-check">
                    <div className="check-icon">
                      {check.status === 'Passed' && <CheckCircle size={14} color="var(--accent-green)" />}
                      {check.status === 'Failed' && <AlertTriangle size={14} color="var(--accent-magenta)" />}
                      {check.status === 'Warning' && <AlertTriangle size={14} color="var(--accent-yellow)" />}
                    </div>
                    <span className="check-name">{check.name}</span>
                    <span className="check-detail">— {check.detail}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Resource Usage Chart */}
        <div className="glass-panel chart-card col-span-2">
          <div className="card-header">
            <h3>Machine Resource Usage</h3>
            <div className="chart-legend">
              <span className="legend-item"><span className="dot magenta"></span> CPU Load</span>
              <span className="legend-item"><span className="dot cyan"></span> Memory</span>
            </div>
          </div>
          <div className="chart-container">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={performanceData} margin={{ top: 10, right: 0, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorCpu" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#ff0066" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#ff0066" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="colorMem" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#00e5ff" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#00e5ff" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="time" hide />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'rgba(18, 14, 32, 0.95)',
                    borderColor: 'rgba(139, 92, 246, 0.3)',
                    borderRadius: '10px',
                    fontSize: '12px',
                    boxShadow: '0 8px 32px rgba(0,0,0,0.4)'
                  }}
                />
                <Area type="monotone" dataKey="cpu" stroke="#ff0066" strokeWidth={2} fillOpacity={1} fill="url(#colorCpu)" />
                <Area type="monotone" dataKey="memory" stroke="#00e5ff" strokeWidth={2} fillOpacity={1} fill="url(#colorMem)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Active Environments */}
        <div className="glass-panel envs-card col-span-1">
          <div className="card-header border-bottom">
            <h3>Active Environments</h3>
          </div>
          <div className="envs-list" style={{ marginTop: '12px' }}>
            {activeEnvs.length > 0 ? activeEnvs.slice(0, 5).map((env, i) => (
              <div key={i} className="env-row">
                <div className="env-details">
                  <div className="env-icon animate-pulse-glow">
                    <Server size={16} color="var(--accent-cyan)" />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="env-name truncate">{env.projectName}</div>
                    <div className="env-id">{env.id}</div>
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                  <div className="env-ttl">
                    <Clock size={12} /> {formatTTL(env.ttlSeconds || 7200)}
                  </div>
                  <button className="btn-text" onClick={() => navigate(`/env/${env.id}`)}>Open →</button>
                </div>
              </div>
            )) : (
              <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
                No active environments yet.<br />Upload a project to get started.
              </div>
            )}
          </div>
        </div>

      </div>
    </div>
  );
};

export default Dashboard;
