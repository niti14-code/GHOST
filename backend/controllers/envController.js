const path = require('path');
const fs = require('fs');
const engine = require('../services/engine');
const Environment = require('../models/Environment');

const WORKSPACES_DIR = engine.getWorkspacesDir();

// POST /api/analyze/github — Clone and analyze a GitHub repo
exports.analyzeGithub = async (req, res) => {
    const { repoUrl } = req.body;
    if (!repoUrl) return res.status(400).json({ error: 'repoUrl is required' });

    try {
        const envData = await engine.cloneRepository(repoUrl);
        const health = engine.checkSystemHealth(envData.id);

        // Save to database
        await Environment.create({
            envId: envData.id,
            type: 'github',
            projectName: envData.projectName,
            sourceUrl: repoUrl,
            status: health.overallStatus === 'Passed' ? 'healthy' : 'degraded',
            userId: req.session.userId || null
        });

        // Auto-setup in background
        engine.setupEnvironment(envData.id).catch(e => {
            console.error(`Auto-setup failed for ${envData.id}:`, e.message);
        });

        res.json({ env: envData, health });
    } catch (err) {
        console.error('GitHub clone error:', err);
        res.status(500).json({ error: `Failed to clone repository: ${err.message}` });
    }
};

// POST /api/analyze/upload — Upload files and analyze
exports.analyzeUpload = async (req, res) => {
    const envId = `local-${Math.random().toString(36).substr(2, 9)}`;
    const envDir = path.join(WORKSPACES_DIR, envId);

    if (req.files && req.files.length > 0) {
        let paths = req.body.paths;
        if (!Array.isArray(paths)) paths = [paths];

        req.files.forEach((file, index) => {
            const relPath = paths[index] || file.originalname;
            const safeRelPath = relPath.replace(/^(\.\.[\\/])+/g, '');
            const destPath = path.join(envDir, safeRelPath);
            const parentDir = path.dirname(destPath);

            if (!fs.existsSync(parentDir)) {
                fs.mkdirSync(parentDir, { recursive: true });
            }
            fs.renameSync(file.path, destPath);
        });
    }

    const envData = engine.registerLocalUpload(envId);
    const health = engine.checkSystemHealth(envId);

    // Save to database
    Environment.create({
        envId: envId,
        type: 'local',
        projectName: 'Local Upload',
        status: health.overallStatus === 'Passed' ? 'healthy' : 'degraded',
        userId: req.session.userId || null
    }).catch(e => console.error('DB Save Err:', e));

    // Auto-setup in background
    engine.setupEnvironment(envId).catch(e => {
        console.error(`Auto-setup failed for ${envId}:`, e.message);
    });

    res.json({ env: envData, health });
};

// GET /api/env/:id/files — Get file tree
exports.getFiles = (req, res) => {
    try {
        const files = engine.getDirectoryTree(req.params.id);
        res.json({ files });
    } catch (err) {
        res.status(404).json({ error: 'Environment not found' });
    }
};

// GET /api/env/:id/file — Read file content
exports.getFileContent = (req, res) => {
    try {
        const content = engine.getFileContent(req.params.id, req.query.path);
        res.send(content);
    } catch {
        res.status(404).send('File not found');
    }
};

// POST /api/env/:id/file — Save file content
exports.saveFileContent = (req, res) => {
    try {
        engine.saveFileContent(req.params.id, req.query.path, req.body);
        res.sendStatus(200);
    } catch {
        res.status(500).send('Save failed');
    }
};

// GET /api/env/:id/setup-status — Get setup progress
exports.getSetupStatus = (req, res) => {
    const status = engine.getSetupStatus(req.params.id);
    res.json(status);
};

// POST /api/env/:id/setup — Trigger/retry setup
exports.triggerSetup = async (req, res) => {
    const envId = req.params.id;
    const envDir = path.join(WORKSPACES_DIR, envId);
    if (!fs.existsSync(envDir)) {
        return res.status(404).json({ error: 'Environment not found' });
    }

    const current = engine.getSetupStatus(envId);
    if (current.status === 'running') {
        return res.json({ message: 'Setup already in progress', ...current });
    }

    engine.setupEnvironment(envId).catch(e => {
        console.error(`Manual setup failed for ${envId}:`, e.message);
    });

    res.json({ message: 'Setup started', status: 'running' });
};

// POST /api/env/:id/push — Push to GitHub
exports.pushToGitHub = async (req, res) => {
    const { id } = req.params;
    const { commitMessage } = req.body;

    try {
        const result = await engine.pushToGitHub(id, commitMessage, req.session.githubToken);
        res.json(result);
    } catch (err) {
        res.status(500).json({ error: err.message || 'Push failed' });
    }
};

// POST /api/env/:id/panic — Destroy environment
exports.panicDestroy = async (req, res) => {
    const envId = req.params.id;
    const envDir = path.join(WORKSPACES_DIR, envId);

    try {
        if (fs.existsSync(envDir)) {
            fs.rmSync(envDir, { recursive: true, force: true });
        }
        await Environment.deleteOne({ envId }).catch(() => { });
        engine.triggerPanic(envId);
        res.json({ message: 'Environment safely annihilated.' });
    } catch (err) {
        res.status(500).json({ error: 'Panic failed: ' + err.message });
    }
};

// GET /api/env/active — List active environments
exports.listActive = async (req, res) => {
    try {
        const dbEnvs = await Environment.find({ status: { $ne: 'destroyed' } })
            .sort({ createdAt: -1 })
            .limit(20);
        const memEnvs = engine.getActiveEnvironments();

        // Merge — prefer DB data but include in-memory status
        const merged = dbEnvs.map(dbEnv => {
            const memEnv = memEnvs.find(m => m.id === dbEnv.envId);
            return {
                id: dbEnv.envId,
                projectName: dbEnv.projectName || 'Unnamed',
                type: dbEnv.type,
                status: memEnv ? memEnv.status : dbEnv.status,
                sourceUrl: dbEnv.sourceUrl,
                ttlSeconds: dbEnv.ttlSeconds,
                createdAt: dbEnv.createdAt
            };
        });

        res.json(merged);
    } catch (err) {
        res.status(500).json({ error: 'Failed to fetch environments' });
    }
};
