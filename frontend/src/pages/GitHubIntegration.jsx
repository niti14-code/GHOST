import React, { useState } from 'react';
import { GitBranch, GitCommit, Search, RefreshCw, CheckCircle, Clock, ExternalLink } from 'lucide-react';
import './GitHubIntegration.css';

const mockRepos = [
  { name: 'organization/payment-gateway', status: 'Connected', lastSync: '25 mins ago' },
  { name: 'organization/frontend-dashboard', status: 'Connected', lastSync: '1 day ago' },
  { name: 'organization/auth-service', status: 'Disconnected', lastSync: null }
];

const mockHistory = [
  { id: 'sync-1', repo: 'organization/payment-gateway', status: 'success', time: '25 mins ago', message: 'fix: resolving API key mismatch' },
  { id: 'sync-2', repo: 'organization/frontend-dashboard', status: 'success', time: '1 day ago', message: 'Automated push from Ghost Protocol — UI fixes' },
  { id: 'sync-3', repo: 'organization/payment-gateway', status: 'failed', time: '2 days ago', message: 'Merge conflict during automated push' },
];

const GitHubIntegration = () => {
  const [activeTab, setActiveTab] = useState('repos');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredRepos = mockRepos.filter(r => 
    r.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="github-page">
      <header className="page-header">
        <div>
          <h1>GitHub Integration</h1>
          <p>Manage repository connections and view sync history from Ghost environments.</p>
        </div>
        <button className="btn btn-primary" onClick={() => window.open('https://github.com/new', '_blank')}>
          <GitBranch size={16} /> New Repository
        </button>
      </header>

      <div className="github-content">
        <div className="github-tabs">
          <button 
            className={`tab-btn ${activeTab === 'repos' ? 'active' : ''}`}
            onClick={() => setActiveTab('repos')}
          >
            Connected Repos
          </button>
          <button 
            className={`tab-btn ${activeTab === 'history' ? 'active' : ''}`}
            onClick={() => setActiveTab('history')}
          >
            Sync History
          </button>
        </div>

        {activeTab === 'repos' && (
          <div className="glass-panel repo-list fade-in">
            <div className="list-header">
              <div className="search-box">
                <Search size={15} />
                <input 
                  type="text" 
                  placeholder="Search repositories..." 
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>
            <div className="table-header">
              <div style={{ flex: 2 }}>Repository</div>
              <div style={{ flex: 1 }}>Status</div>
              <div style={{ flex: 1 }}>Last Sync</div>
              <div style={{ width: '100px', textAlign: 'right' }}>Actions</div>
            </div>
            {filteredRepos.map((repo, i) => (
              <div className="table-row" key={i}>
                <div style={{ flex: 2, display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <GitBranch size={18} color="var(--text-secondary)" />
                  <span style={{ fontWeight: 600 }}>{repo.name}</span>
                </div>
                <div style={{ flex: 1 }}>
                  <span className={`status-pill ${repo.status.toLowerCase()}`}>
                    {repo.status === 'Connected' ? <CheckCircle size={12} /> : <div className="pill-dot" />}
                    {repo.status}
                  </span>
                </div>
                <div style={{ flex: 1, color: 'var(--text-secondary)', fontSize: '13px' }}>
                  {repo.lastSync ? (
                    <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Clock size={13} /> {repo.lastSync}
                    </span>
                  ) : 'Never'}
                </div>
                <div style={{ width: '100px', textAlign: 'right' }}>
                  {repo.status === 'Connected' ? (
                    <button className="icon-action-btn"><RefreshCw size={15} /></button>
                  ) : (
                    <button className="btn btn-secondary btn-sm">Connect</button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'history' && (
          <div className="glass-panel history-list fade-in">
            {mockHistory.map((item, i) => (
              <div className="history-item" key={i}>
                <div className="history-icon">
                  <GitCommit size={18} color={item.status === 'success' ? 'var(--accent-green)' : 'var(--accent-magenta)'} />
                </div>
                <div className="history-content">
                  <div className="history-header">
                    <span className="history-repo">{item.repo}</span>
                    <span className="history-time">{item.time}</span>
                  </div>
                  <div className="history-message">{item.message}</div>
                  <div className="history-meta">
                    Sync ID: <span style={{ fontFamily: 'monospace' }}>{item.id}</span>
                    <span className={`history-status ${item.status}`}>{item.status}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default GitHubIntegration;
