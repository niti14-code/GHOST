require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const http = require('http');
const WebSocket = require('ws');
const session = require('express-session');
const connectDB = require('./config/db');

// Import routes
const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const envRoutes = require('./routes/envRoutes');

const app = express();
const server = http.createServer(app);
const PORT = process.env.PORT || 5000;

// ========== Connect to MongoDB ==========
connectDB();

// ========== Middleware ==========
app.use(cors({
    origin: process.env.FRONTEND_URL || 'http://localhost:5173',
    credentials: true
}));
app.use(express.json());
app.use(session({
    secret: process.env.SESSION_SECRET || 'ghost_fallback_secret',
    resave: false,
    saveUninitialized: true,
    cookie: {
        maxAge: 24 * 60 * 60 * 1000 // 24 hours
    }
}));

// ========== Ensure directories exist ==========
const workspacesPath = path.join(__dirname, 'workspaces');
const tempUploadsPath = path.join(__dirname, 'temp-uploads');
if (!fs.existsSync(workspacesPath)) fs.mkdirSync(workspacesPath, { recursive: true });
if (!fs.existsSync(tempUploadsPath)) fs.mkdirSync(tempUploadsPath, { recursive: true });

// ========== API Routes ==========
app.use('/api/auth', authRoutes);
app.use('/api/user', userRoutes);
app.use('/api', envRoutes);

// ========== Health Check Endpoint ==========
app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', uptime: process.uptime() });
});

// ========== Terminal WebSocket ==========
let pty;
try {
    pty = require('node-pty');
} catch (e) {
    console.warn('⚠️  node-pty not available — terminal feature will be disabled');
    console.warn('   Install Visual Studio Build Tools and run: npm install node-pty');
}

const wss = new WebSocket.Server({ server });

wss.on('connection', (ws, req) => {
    if (!pty) {
        ws.send('Terminal not available — node-pty is not installed.\r\n');
        ws.send('Install it with: npm install node-pty\r\n');
        ws.close();
        return;
    }

    // Extract envId from URL: /terminal?envId=local-xyz
    const urlParams = new URLSearchParams(req.url.split('?')[1]);
    const envId = urlParams.get('envId');

    if (!envId) {
        ws.send('No environment ID provided.\r\n');
        ws.close();
        return;
    }

    const envDir = path.join(workspacesPath, envId);
    if (!fs.existsSync(envDir)) {
        ws.send('Environment directory not found.\r\n');
        ws.close();
        return;
    }

    // Auto-drill into single nested folder
    let targetCwd = envDir;
    try {
        const contents = fs.readdirSync(envDir);
        if (contents.length === 1) {
            const innerPath = path.join(envDir, contents[0]);
            if (fs.statSync(innerPath).isDirectory()) {
                targetCwd = innerPath;
            }
        }
    } catch (e) { }

    const shell = process.platform === 'win32' ? 'powershell.exe' : 'bash';

    // Assign a dynamic port to prevent recursive sandbox crashes
    const sandboxPort = Math.floor(Math.random() * (19999 - 10000) + 10000);
    const customEnv = Object.assign({}, process.env, {
        PORT: String(sandboxPort)
    });

    const ptyProcess = pty.spawn(shell, [], {
        name: 'xterm-color',
        cols: 80,
        rows: 24,
        cwd: targetCwd,
        env: customEnv
    });

    ptyProcess.onData((data) => {
        if (ws.readyState === WebSocket.OPEN) {
            ws.send(data);
        }
    });

    ws.on('message', (msg) => {
        try {
            const payload = JSON.parse(msg);
            if (payload.type === 'resize') {
                ptyProcess.resize(payload.cols, payload.rows);
            } else if (payload.type === 'input') {
                ptyProcess.write(payload.data);
            }
        } catch (e) {
            ptyProcess.write(String(msg)); // fallback for raw strings
        }
    });

    ws.on('close', () => {
        try { ptyProcess.kill(); } catch (e) { }
    });
});

// ========== Start Server ==========
server.listen(PORT, () => {
    console.log(`\n🔮 Ghost Protocol Backend running on http://localhost:${PORT}`);
    console.log(`   WebSocket terminal on ws://localhost:${PORT}/terminal`);
    console.log(`   Frontend expected at ${process.env.FRONTEND_URL || 'http://localhost:5173'}\n`);
});
