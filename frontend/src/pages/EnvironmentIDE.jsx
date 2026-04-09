import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import Editor from '@monaco-editor/react';
import { GitBranch, FolderOpen, File as FileIcon, ExternalLink, ShieldAlert, CheckCircle2, Terminal as TerminalIcon, Plus, X, Loader2, CheckCircle, AlertTriangle, RefreshCw, Package } from 'lucide-react';
import { Terminal } from 'xterm';
import { FitAddon } from 'xterm-addon-fit';
import 'xterm/css/xterm.css';
import './EnvironmentIDE.css';

// ====== Setup Progress Banner ======
const SetupBanner = ({ envId }) => {
  const [setupData, setSetupData] = useState(null);
  const [expanded, setExpanded] = useState(true);

  useEffect(() => {
    let interval;
    const fetchStatus = () => {
      fetch(`/api/env/${envId}/setup-status`)
        .then(r => r.ok ? r.json() : null)
        .then(data => {
          if (data) setSetupData(data);
          if (data && (data.status === 'completed' || data.status === 'completed_with_errors')) {
            clearInterval(interval);
          }
        })
        .catch(() => {});
    };
    fetchStatus();
    interval = setInterval(fetchStatus, 1500);
    return () => clearInterval(interval);
  }, [envId]);

  if (!setupData || setupData.status === 'not_started') return null;

  const isRunning = setupData.status === 'running';
  const isComplete = setupData.status === 'completed';
  const hasErrors = setupData.status === 'completed_with_errors';

  const handleRetry = () => {
    fetch(`/api/env/${envId}/setup`, { method: 'POST' })
      .then(r => r.json())
      .then(() => setSetupData(prev => ({ ...prev, status: 'running' })))
      .catch(() => {});
  };

  return (
    <div className={`setup-banner ${isRunning ? 'running' : isComplete ? 'complete' : 'error'}`}>
      <div className="setup-banner-header" onClick={() => setExpanded(!expanded)}>
        <div className="setup-banner-title">
          {isRunning && <Loader2 size={15} className="spin-anim" />}
          {isComplete && <CheckCircle size={15} />}
          {hasErrors && <AlertTriangle size={15} />}
          <Package size={15} />
          <span>
            {isRunning && 'Auto-installing dependencies & configuring environment...'}
            {isComplete && 'Environment ready — all dependencies installed!'}
            {hasErrors && 'Setup completed with some errors — check logs'}
          </span>
        </div>
        <div className="setup-banner-actions">
          {hasErrors && (
            <button className="setup-retry-btn" onClick={(e) => { e.stopPropagation(); handleRetry(); }}>
              <RefreshCw size={11} /> Retry
            </button>
          )}
          <span className="setup-expand-toggle">{expanded ? '▼' : '▶'}</span>
        </div>
      </div>
      {expanded && (
        <div className="setup-banner-body">
          {setupData.logs && setupData.logs.length > 0 && (
            <div className="setup-logs">
              {setupData.logs.map((log, i) => (
                <div key={i} className={`setup-log-entry ${log.type}`}>
                  <span className="setup-log-time">{new Date(log.time).toLocaleTimeString()}</span>
                  <span className="setup-log-msg">{log.message}</span>
                </div>
              ))}
              {isRunning && (
                <div className="setup-log-entry info">
                  <Loader2 size={10} className="spin-anim" style={{ display: 'inline', marginRight: 4 }} />
                  <span className="setup-log-msg" style={{ color: 'var(--accent-cyan)' }}>Working...</span>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};


// ====== Multi-Terminal Panel ======
const MultiTerminalPanel = ({ envId }) => {
  const [tabs, setTabs] = useState([{ id: 'term-1', label: 'Terminal 1' }]);
  const [activeTab, setActiveTab] = useState('term-1');
  const terminalRefs = useRef({});
  const containerRefs = useRef({});
  const nextId = useRef(2);

  const mountTerminal = useCallback((tabId) => {
    const el = containerRefs.current[tabId];
    if (!el || terminalRefs.current[tabId]) return;

    if (el.offsetWidth < 10 || el.offsetHeight < 10) {
      setTimeout(() => mountTerminal(tabId), 200);
      return;
    }

    const term = new Terminal({
      theme: { 
        background: '#0a0a0a', 
        foreground: '#e0e0e0', 
        cursor: '#00e5ff', 
        selectionBackground: 'rgba(0,229,255,0.15)',
        black: '#1a1a2e',
        brightBlack: '#444466'
      },
      fontFamily: "'Fira Code', 'Cascadia Code', 'Consolas', monospace",
      fontSize: 13,
      cursorBlink: true,
      lineHeight: 1.3,
    });
    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(el);

    setTimeout(() => {
      try { fitAddon.fit(); } catch(e) {}
    }, 150);

    term.writeln('\x1b[36m● Ghost Protocol Terminal\x1b[0m');
    term.writeln('\x1b[90m───────────────────────────────\x1b[0m');

    let ws;
    const connectWs = () => {
      const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(`${wsProtocol}//${window.location.host}/terminal?envId=${envId}`);
      ws.onopen = () => {
        term.onData(data => {
          if (ws && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'input', data }));
          }
        });
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'resize', cols: term.cols, rows: term.rows }));
        }
      };
      ws.onmessage = (e) => { term.write(e.data); };
      ws.onerror = () => {
        term.writeln('\r\n\x1b[33m⚠ Terminal connection issue — retrying...\x1b[0m');
      };
      ws.onclose = (e) => {
        if (e.code !== 1000 && terminalRefs.current[tabId]) {
          term.writeln('\r\n\x1b[33m⚠ Connection lost. Reconnecting in 2s...\x1b[0m');
          setTimeout(() => {
            if (terminalRefs.current[tabId]) {
              connectWs();
              terminalRefs.current[tabId].ws = ws;
            }
          }, 2000);
        }
      };
    };
    connectWs();

    terminalRefs.current[tabId] = { term, fitAddon, ws };
  }, [envId]);

  const destroyTerminal = useCallback((tabId) => {
    const ref = terminalRefs.current[tabId];
    if (ref) {
      try { ref.ws.close(); } catch (e) {}
      try { ref.term.dispose(); } catch (e) {}
      delete terminalRefs.current[tabId];
    }
  }, []);

  useEffect(() => {
    mountTerminal(activeTab);
    const ref = terminalRefs.current[activeTab];
    if (ref) {
      setTimeout(() => {
        try { ref.fitAddon.fit(); } catch(e) {}
      }, 60);
    }
  }, [activeTab, mountTerminal]);

  useEffect(() => {
    const handleResize = () => {
      const ref = terminalRefs.current[activeTab];
      if (ref) {
        try {
          ref.fitAddon.fit();
          if (ref.ws && ref.ws.readyState === WebSocket.OPEN) {
            ref.ws.send(JSON.stringify({ type: 'resize', cols: ref.term.cols, rows: ref.term.rows }));
          }
        } catch(e) {}
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [activeTab]);

  useEffect(() => {
    return () => {
      Object.keys(terminalRefs.current).forEach(destroyTerminal);
    };
  }, [destroyTerminal]);

  const addTab = () => {
    const id = `term-${nextId.current++}`;
    setTabs(prev => [...prev, { id, label: `Terminal ${nextId.current - 1}` }]);
    setActiveTab(id);
  };

  const closeTab = (e, tabId) => {
    e.stopPropagation();
    destroyTerminal(tabId);
    setTabs(prev => {
      const next = prev.filter(t => t.id !== tabId);
      if (next.length === 0) {
        const newId = `term-${nextId.current++}`;
        setActiveTab(newId);
        return [{ id: newId, label: `Terminal ${nextId.current - 1}` }];
      }
      if (activeTab === tabId) {
        setActiveTab(next[next.length - 1].id);
      }
      return next;
    });
  };

  return (
    <div className="ide-terminal">
      <div className="terminal-header">
        {tabs.map((t) => (
          <div
            key={t.id}
            className={`term-tab ${t.id === activeTab ? 'active' : ''}`}
            onClick={() => setActiveTab(t.id)}
          >
            <TerminalIcon size={12} />
            <span>{t.label}</span>
            <X size={12} className="term-close-btn" onClick={(e) => closeTab(e, t.id)} />
          </div>
        ))}
        <button className="term-add-btn" onClick={addTab} title="New Terminal">
          <Plus size={14} />
        </button>
      </div>
      <div className="terminal-body">
        {tabs.map((t) => (
          <div
            key={t.id}
            ref={(el) => { containerRefs.current[t.id] = el; }}
            className={`terminal-pane ${t.id === activeTab ? 'visible' : 'hidden'}`}
          />
        ))}
      </div>
    </div>
  );
};


// ====== Main IDE Component ======
const EnvironmentIDE = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [files, setFiles] = useState([]);
  const [activeFile, setActiveFile] = useState(null);
  const [code, setCode] = useState('// Select a file from the explorer to start editing');
  const [timeLeft, setTimeLeft] = useState(7200);
  const [isPushing, setIsPushing] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => {
      setTimeLeft(prev => (prev > 0 ? prev - 1 : 0));
    }, 1000);

    let fileRefresh;
    const fetchFiles = () => {
      if (id && !id.includes('demo')) {
        fetch(`/api/env/${id}/files`)
          .then(res => {
            if (res.status === 404) {
              clearInterval(fileRefresh);
              return null;
            }
            return res.ok ? res.json() : null;
          })
          .then(data => {
            if (data && data.files) setFiles(data.files);
          })
          .catch(() => {});
      }
    };
    fetchFiles();
    fileRefresh = setInterval(fetchFiles, 8000);

    return () => { clearInterval(timer); clearInterval(fileRefresh); };
  }, [id]);

  const formatTime = (seconds) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    return `${h}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
  };

  const handlePanic = async () => {
    if (!confirm('⚠️ PANIC — This will permanently destroy this environment. Continue?')) return;
    try {
      const res = await fetch(`/api/env/${id}/panic`, { method: 'POST' });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        alert('Failed to destroy environment: ' + (errData.error || res.statusText));
        return;
      }
      // Navigate to dashboard — pass state so it knows to refresh
      navigate('/', { state: { envDestroyed: true } });
    } catch (e) {
      alert('Error destroying environment: ' + e.message);
    }
  };

  const handlePush = async () => {
    setIsPushing(true);
    try {
      const res = await fetch(`/api/env/${id}/push`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ commitMessage: 'Update from Ghost Protocol' })
      });
      const data = await res.json();
      if (data.mock) {
        // In mock mode, redirect to GitHub new repo page
        window.open('https://github.com/new', '_blank');
        alert('Code committed locally. Create a repository on GitHub to push remotely.');
      } else if (!res.ok) {
        throw new Error(data.error || 'Push failed');
      } else {
        alert(data.message || 'Pushed successfully!');
      }
    } catch (e) { 
      alert(e.message); 
    }
    finally { setIsPushing(false); }
  };

  const handleSave = async () => {
    if (!activeFile) return;
    try {
      await fetch(`/api/env/${id}/file?path=${activeFile.path}`, {
        method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: code
      });
    } catch { alert('Failed to save file'); }
  };

  const loadFile = async (node) => {
    setActiveFile(node);
    setCode('Loading...');
    try {
      const res = await fetch(`/api/env/${id}/file?path=${node.path}`);
      setCode(await res.text());
    } catch { setCode('// Error loading file'); }
  };

  // Detect language from file extension
  const getLanguage = (filename) => {
    if (!filename) return 'plaintext';
    const ext = filename.split('.').pop().toLowerCase();
    const map = {
      js: 'javascript', jsx: 'javascript', ts: 'typescript', tsx: 'typescript',
      py: 'python', json: 'json', css: 'css', scss: 'scss', html: 'html',
      md: 'markdown', yml: 'yaml', yaml: 'yaml', xml: 'xml', sql: 'sql',
      sh: 'shell', bash: 'shell', env: 'plaintext', gitignore: 'plaintext'
    };
    return map[ext] || 'plaintext';
  };

  const renderFileTree = (nodes, depth = 0) =>
    nodes.map((node, i) => (
      <div key={i}>
        <div
          className={`file-node ${node.type} ${activeFile && activeFile.path === node.path ? 'active' : ''}`}
          style={{ paddingLeft: `${depth * 14 + 16}px` }}
          onClick={() => node.type === 'file' && loadFile(node)}
        >
          {node.type === 'folder' 
            ? <FolderOpen size={15} color="var(--accent-cyan)" /> 
            : <FileIcon size={14} color="var(--text-muted)" />}
          <span>{node.name}</span>
        </div>
        {node.children && renderFileTree(node.children, depth + 1)}
      </div>
    ));

  return (
    <div className="ide-layout">
      <header className="ide-header">
        <div className="ide-title">
          <div className="env-status-indicator pulse" />
          <div>
            <h3>Ghost Environment</h3>
            <span className="env-id-badge">{id || 'demo'}</span>
          </div>
        </div>
        <div className="ide-actions">
          <div className="ttl-display">
            <span style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>TTL</span>
            <span style={{ 
              fontFamily: "'Courier New', monospace", 
              fontWeight: 700, 
              color: timeLeft < 300 ? 'var(--accent-magenta)' : timeLeft < 900 ? 'var(--accent-yellow)' : 'var(--accent-green)' 
            }}>
              {formatTime(timeLeft)}
            </span>
          </div>
          <button className="btn btn-secondary ide-btn" onClick={handleSave} disabled={!activeFile}>
            <FileIcon size={14} /> Save
          </button>
          <button className="btn btn-primary ide-btn" onClick={handlePush} disabled={isPushing}>
            {isPushing ? <Loader2 size={14} className="spin-anim" /> : <GitBranch size={14} />}
            {isPushing ? 'Pushing...' : 'Push to GitHub'}
          </button>
          <button className="btn btn-danger ide-btn panic-btn" onClick={handlePanic}>
            <ShieldAlert size={14} /> PANIC
          </button>
          <div className="divider" />
          <button className="btn-icon" title="Open in VS Code" onClick={() => {
            window.open(`vscode://file/${encodeURIComponent(`C:/Users/nitim/Desktop/last-ghost/backend/workspaces/${id}`)}`, '_self');
          }}>
            <ExternalLink size={16} />
          </button>
        </div>
      </header>

      <SetupBanner envId={id} />

      <div className="ide-body">
        <div className="ide-sidebar">
          <div className="sidebar-header">Explorer</div>
          <div className="file-tree">
            {files.length > 0 ? renderFileTree(files) : (
              <div style={{ padding: '20px', color: 'var(--text-muted)', fontSize: '12px', textAlign: 'center' }}>
                {id === 'demo' ? 'Upload a project to see files here' : 'Loading files...'}
              </div>
            )}
          </div>
        </div>

        <div className="ide-main-col">
          <div className="ide-editor">
            <div className="editor-tabs">
              <div className="editor-tab active">
                <FileIcon size={13} />
                {activeFile ? activeFile.name : 'Welcome'}
              </div>
            </div>
            <div className="editor-container">
              <Editor
                height="100%"
                theme="vs-dark"
                language={getLanguage(activeFile?.name)}
                path={activeFile ? activeFile.path : 'welcome.txt'}
                value={code}
                onChange={(value) => setCode(value)}
                options={{
                  minimap: { enabled: false },
                  fontSize: 14,
                  fontFamily: "'Fira Code', 'Cascadia Code', monospace",
                  scrollBeyondLastLine: false,
                  padding: { top: 16 },
                  lineNumbers: 'on',
                  roundedSelection: true,
                  smoothScrolling: true,
                  cursorBlinking: 'smooth',
                  renderLineHighlight: 'gutter',
                }}
              />
            </div>
          </div>

          <MultiTerminalPanel envId={id} />
        </div>
      </div>
    </div>
  );
};

export default EnvironmentIDE;
