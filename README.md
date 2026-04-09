# 👻 Ghost Protocol

**Developer Environment Health & Recovery System**

> "We detect environment issues and instantly provide a clean, temporary environment so developers can keep working without interruption."

## Quick Start

### 1. Setup MongoDB Atlas
1. Go to [https://cloud.mongodb.com](https://cloud.mongodb.com)
2. Create a free cluster
3. Create a database user
4. Whitelist your IP (or use `0.0.0.0/0` for development)
5. Get your connection string

### 2. Configure Backend
```bash
cd backend
# Edit .env with your MongoDB Atlas connection string
# Replace the MONGODB_URI value
npm install
npm run dev
```

### 3. Configure Frontend
```bash
cd frontend
npm install
npm run dev
```

### 4. Access the App
- Frontend: http://localhost:5173
- Backend API: http://localhost:5000

## Features
- 🔍 **Health Check** — Scans uploaded projects for version mismatches and missing dependencies
- 🔧 **Auto Setup** — Automatically installs dependencies, creates .env files, runs migrations
- 💻 **Ghost IDE** — VS Code-like editor with Monaco editor and multi-terminal (xterm.js)
- ⏱️ **TTL Control** — 2-hour auto-expiry with countdown timer
- 🚨 **Panic Button** — Instantly destroy environment and all data
- 📤 **GitHub Push** — Push code to GitHub (mock mode or real OAuth)
- 👤 **User Auth** — Local register/login + GitHub OAuth + mock login

## Mock Mode
If you don't have GitHub OAuth credentials, the app works in **mock mode**:
- Click "Quick Mock Login" on the Settings page to get a demo account
- Push to GitHub will redirect you to create a new repo manually
- All features work locally without real OAuth

## Tech Stack
- **Frontend**: React 18, Vite 5, Monaco Editor, xterm.js, Recharts, Lucide Icons
- **Backend**: Node.js, Express 4, MongoDB (Mongoose), node-pty, simple-git
- **Auth**: express-session + bcryptjs + GitHub OAuth
