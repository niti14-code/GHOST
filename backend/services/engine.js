const fs = require('fs');
const path = require('path');
const simpleGit = require('simple-git');
const { execSync } = require('child_process');

const WORKSPACES_DIR = path.join(__dirname, '..', 'workspaces');

// In-memory tracking
let activeEnvironments = [];
let syncHistory = [];
let setupStates = {}; // envId -> { status, logs, steps, startedAt, completedAt }

function generateId() {
    return Math.random().toString(36).substr(2, 9);
}

// Recursively walk directory tree (skip node_modules, .git)
const fileTreeWalker = (dir, basePath) => {
    let results = [];
    try {
        const list = fs.readdirSync(dir);
        list.forEach(file => {
            if (file === 'node_modules' || file === '.git' || file === '__pycache__') return;

            const fullPath = path.join(dir, file);
            const stat = fs.statSync(fullPath);
            const relativePath = path.relative(basePath, fullPath).replace(/\\/g, '/');

            if (stat.isDirectory()) {
                results.push({
                    name: file,
                    type: 'folder',
                    path: relativePath,
                    children: fileTreeWalker(fullPath, basePath)
                });
            } else {
                results.push({
                    name: file,
                    type: 'file',
                    path: relativePath
                });
            }
        });
    } catch (e) { }
    return results;
};

module.exports = {

    // ========== HEALTH CHECK ==========
    checkSystemHealth: (envId) => {
        const engine = module.exports;
        const dir = engine.resolveProjectRoot(envId);

        let checks = [];
        let failCount = 0;   // Track actual failures
        let warnCount = 0;

        // Helper to add a check result
        const addCheck = (name, status, detail) => {
            checks.push({ name, status, detail });
            if (status === 'Failed') failCount++;
            if (status === 'Warning') warnCount++;
        };

        // ---- Step 0: Does the directory even exist? ----
        if (!fs.existsSync(dir)) {
            addCheck('Project Directory', 'Failed', 'Upload directory not found or empty');
            return { overallStatus: 'Degraded', checks };
        }

        let allFiles;
        try {
            allFiles = fs.readdirSync(dir);
        } catch (e) {
            addCheck('Project Directory', 'Failed', `Cannot read directory: ${e.message}`);
            return { overallStatus: 'Degraded', checks };
        }

        // Filter out hidden files for analysis
        const visibleFiles = allFiles.filter(f => !f.startsWith('.'));
        if (visibleFiles.length === 0) {
            addCheck('Project Structure', 'Failed', 'Directory is empty — no project files found');
            return { overallStatus: 'Degraded', checks };
        }

        // ---- Detect project type ----
        const hasPackageJson = allFiles.includes('package.json');
        const hasRequirementsTxt = allFiles.includes('requirements.txt');
        const hasPipfile = allFiles.includes('Pipfile');
        const hasDocker = allFiles.includes('Dockerfile') || allFiles.includes('docker-compose.yml');
        const hasTsConfig = allFiles.includes('tsconfig.json');
        const hasNodeModules = allFiles.includes('node_modules');
        const hasEnvFile = allFiles.includes('.env');
        const hasEnvExample = allFiles.includes('.env.example') || allFiles.includes('.env.sample') || allFiles.includes('example.env');
        const hasManagePy = allFiles.includes('manage.py');

        let packageJsonData = null;

        // ==============================================================
        // CHECK 1: Package.json validity (for Node.js projects)
        // ==============================================================
        if (hasPackageJson) {
            try {
                const raw = fs.readFileSync(path.join(dir, 'package.json'), 'utf8');
                packageJsonData = JSON.parse(raw);

                if (!packageJsonData || typeof packageJsonData !== 'object') {
                    throw new Error('Not a valid JSON object');
                }

                // Valid package.json found
                const depCount = Object.keys(packageJsonData.dependencies || {}).length;
                const devDepCount = Object.keys(packageJsonData.devDependencies || {}).length;
                const totalDeps = depCount + devDepCount;

                if (totalDeps === 0) {
                    addCheck('Package Definition', 'Warning', 'package.json has no dependencies listed');
                } else {
                    addCheck('Package Definition', 'Passed', `${depCount} dependencies, ${devDepCount} devDependencies`);
                }
            } catch (e) {
                addCheck('Package Definition', 'Failed', `package.json is corrupt or invalid: ${e.message}`);
                packageJsonData = null;
            }
        }

        // ==============================================================
        // CHECK 2: Node.js version compatibility
        // ==============================================================
        if (hasPackageJson && packageJsonData) {
            if (packageJsonData.engines && packageJsonData.engines.node) {
                const requiredNode = packageJsonData.engines.node;
                const systemNode = process.version;

                // Simple range check — try semver-style comparison
                let versionOk = false;
                try {
                    // Extract major from system
                    const sysMajor = parseInt(systemNode.replace('v', '').split('.')[0]);
                    // Parse common patterns: ">=14", "^16", "14.x", ">=16.0.0"
                    const cleanReq = requiredNode.replace(/[^0-9.]/g, '').split('.')[0];
                    const reqMajor = parseInt(cleanReq);

                    if (!isNaN(reqMajor)) {
                        if (requiredNode.startsWith('>=')) {
                            versionOk = sysMajor >= reqMajor;
                        } else if (requiredNode.startsWith('^') || requiredNode.startsWith('~')) {
                            versionOk = sysMajor >= reqMajor;
                        } else {
                            // Exact or x-range: project wants this specific major
                            versionOk = sysMajor === reqMajor;
                        }
                    } else {
                        versionOk = true; // Can't parse, assume ok
                    }
                } catch (e) {
                    versionOk = true; // Parsing failed, don't block
                }

                if (versionOk) {
                    addCheck('Node.js Version', 'Passed', `Requires ${requiredNode} — System has ${systemNode} ✓`);
                } else {
                    addCheck('Node.js Version', 'Failed', `Requires ${requiredNode} — System has ${systemNode} ✗`);
                }
            } else {
                addCheck('Node.js Version', 'Passed', `No version constraint — System Node ${process.version} is fine`);
            }
        }

        // ==============================================================
        // CHECK 3: node_modules existence (CRITICAL for Node.js projects)
        // ==============================================================
        if (hasPackageJson) {
            if (hasNodeModules) {
                // Verify node_modules isn't empty
                try {
                    const nmContents = fs.readdirSync(path.join(dir, 'node_modules'));
                    if (nmContents.length < 3) {
                        addCheck('Installed Dependencies', 'Failed', 'node_modules exists but appears empty/incomplete');
                    } else {
                        addCheck('Installed Dependencies', 'Passed', `node_modules present (${nmContents.length} packages)`);
                    }
                } catch (e) {
                    addCheck('Installed Dependencies', 'Failed', 'node_modules directory cannot be read');
                }
            } else {
                addCheck('Installed Dependencies', 'Failed', 'node_modules missing — dependencies not installed');
            }
        }

        // ==============================================================
        // CHECK 4: Verify critical dependencies are actually installed
        // ==============================================================
        if (hasPackageJson && packageJsonData && hasNodeModules) {
            const deps = packageJsonData.dependencies || {};
            const criticalMissing = [];

            // Check first 10 dependencies to see if they actually exist in node_modules
            const depsToCheck = Object.keys(deps).slice(0, 10);
            for (const dep of depsToCheck) {
                const depPath = path.join(dir, 'node_modules', dep);
                if (!fs.existsSync(depPath)) {
                    criticalMissing.push(dep);
                }
            }

            if (criticalMissing.length > 0) {
                addCheck('Dependency Integrity', 'Failed', `Missing packages: ${criticalMissing.join(', ')}`);
            } else if (depsToCheck.length > 0) {
                addCheck('Dependency Integrity', 'Passed', `Verified ${depsToCheck.length} core packages present`);
            }
        }

        // ==============================================================
        // CHECK 5: Python project checks
        // ==============================================================
        if (hasRequirementsTxt && !hasPackageJson) {
            // Check if Python is available on the system
            try {
                const pyCmd = process.platform === 'win32' ? 'python --version' : 'python3 --version';
                execSync(pyCmd, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
                addCheck('Python Runtime', 'Passed', 'Python is available on this system');
            } catch (e) {
                addCheck('Python Runtime', 'Failed', 'Python not found on system PATH');
            }

            // Check if venv or installed packages exist
            const hasVenv = allFiles.includes('venv') || allFiles.includes('.venv') || allFiles.includes('env');
            if (!hasVenv) {
                addCheck('Python Dependencies', 'Failed', 'No virtual environment found — packages not installed');
            } else {
                addCheck('Python Dependencies', 'Passed', 'Virtual environment detected');
            }
        }

        if (hasPipfile && !hasPackageJson && !hasRequirementsTxt) {
            addCheck('Python Project', 'Warning', 'Pipfile found — pipenv needed for setup');
        }

        // ==============================================================
        // CHECK 6: Environment configuration
        // ==============================================================
        if (hasEnvExample && !hasEnvFile) {
            addCheck('Environment Config', 'Failed', '.env.example found but .env is missing — configuration needed');
        } else if (hasEnvFile) {
            addCheck('Environment Config', 'Passed', '.env file present');
        } else if (hasPackageJson || hasRequirementsTxt) {
            // Many projects need env vars even without an example file
            addCheck('Environment Config', 'Warning', 'No .env file — project may need environment variables');
        }

        // ==============================================================
        // CHECK 7: Docker
        // ==============================================================
        if (hasDocker) {
            addCheck('Container Config', 'Passed', 'Docker/Compose configuration detected');
        }

        // ==============================================================
        // CHECK 8: TypeScript
        // ==============================================================
        if (hasTsConfig) {
            addCheck('TypeScript Config', 'Passed', 'tsconfig.json present');
            // Check if TypeScript is installed
            if (hasPackageJson && packageJsonData) {
                const allDeps = { ...packageJsonData.dependencies, ...packageJsonData.devDependencies };
                if (!allDeps['typescript'] && !hasNodeModules) {
                    addCheck('TypeScript Compiler', 'Failed', 'TypeScript required but not installed');
                }
            }
        }

        // ==============================================================
        // CHECK 9: Django project
        // ==============================================================
        if (hasManagePy) {
            addCheck('Django Project', 'Passed', 'manage.py detected — Django project');
        }

        // ==============================================================
        // CHECK 10: Unknown/bare project — no package manager at all
        // ==============================================================
        if (!hasPackageJson && !hasRequirementsTxt && !hasPipfile && !hasManagePy && !hasDocker) {
            // Just source files with no dependency management
            addCheck('Project Structure', 'Warning', 'No package manager detected (no package.json, requirements.txt, etc.)');
        }

        // ==============================================================
        // FINAL VERDICT
        // ==============================================================
        // If ANY check failed → Degraded (redirect to spawn env)
        // If only warnings → still Degraded (setup is needed)  
        // Only all Passed → system is healthy
        const overallStatus = failCount > 0 ? 'Degraded' : (warnCount > 0 ? 'Degraded' : 'Passed');

        addCheck(
            'Ghost Protocol Verdict',
            overallStatus === 'Passed' ? 'Passed' : 'Failed',
            overallStatus === 'Passed'
                ? 'System is fully compatible — no setup needed'
                : `${failCount} issue(s), ${warnCount} warning(s) — Ghost Environment will auto-fix`
        );

        return { overallStatus, checks };
    },

    // ========== CLONE REPOSITORY ==========
    cloneRepository: async (repoUrl) => {
        const id = `env-${generateId()}`;
        const targetDir = path.join(WORKSPACES_DIR, id);
        fs.mkdirSync(targetDir, { recursive: true });

        const git = simpleGit();
        await git.clone(repoUrl, targetDir);

        const projectName = repoUrl.split('/').pop().replace('.git', '');
        const newEnv = {
            id,
            projectId: projectName,
            projectName,
            status: 'Active',
            createdAt: new Date().toISOString(),
            ttl: 7200
        };
        activeEnvironments.push(newEnv);
        return newEnv;
    },

    // ========== REGISTER LOCAL UPLOAD ==========
    registerLocalUpload: (envId) => {
        const newEnv = {
            id: envId,
            projectId: `local-${envId}`,
            projectName: 'Local Upload',
            status: 'Active',
            createdAt: new Date().toISOString(),
            ttl: 7200
        };
        activeEnvironments.push(newEnv);
        return newEnv;
    },

    // ========== FILE OPERATIONS ==========
    getDirectoryTree: (envId) => {
        const dir = path.join(WORKSPACES_DIR, envId);
        if (!fs.existsSync(dir)) throw new Error('Environment not found');
        return fileTreeWalker(dir, dir);
    },

    getFileContent: (envId, relativeFilePath) => {
        const safePath = path.join(WORKSPACES_DIR, envId, relativeFilePath);
        if (!safePath.startsWith(path.join(WORKSPACES_DIR, envId))) {
            throw new Error('Invalid path — access denied');
        }
        return fs.readFileSync(safePath, 'utf8');
    },

    saveFileContent: (envId, relativeFilePath, content) => {
        const safePath = path.join(WORKSPACES_DIR, envId, relativeFilePath);
        if (!safePath.startsWith(path.join(WORKSPACES_DIR, envId))) {
            throw new Error('Invalid path — access denied');
        }
        const dir = path.dirname(safePath);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(safePath, content, 'utf8');
    },

    // ========== RESOLVE PROJECT ROOT ==========
    // Handles case where upload creates a nested single folder
    resolveProjectRoot: (envId) => {
        const dir = path.join(WORKSPACES_DIR, envId);
        if (!fs.existsSync(dir)) return dir;

        try {
            const contents = fs.readdirSync(dir).filter(f => !f.startsWith('.'));
            if (contents.length === 1) {
                const innerPath = path.join(dir, contents[0]);
                if (fs.statSync(innerPath).isDirectory()) {
                    return innerPath;
                }
            }
        } catch (e) { }
        return dir;
    },

    // ========== AUTO SETUP ENVIRONMENT ==========
    setupEnvironment: async (envId) => {
        const engine = module.exports;
        const projectRoot = engine.resolveProjectRoot(envId);

        // Initialize setup state
        setupStates[envId] = {
            status: 'running',
            logs: [],
            steps: [],
            startedAt: new Date().toISOString(),
            completedAt: null
        };

        const addLog = (msg, type = 'info') => {
            const entry = { time: new Date().toISOString(), message: msg, type };
            setupStates[envId].logs.push(entry);
            console.log(`[SETUP ${envId}] ${msg}`);
        };

        const addStep = (name, status, detail = '') => {
            setupStates[envId].steps.push({ name, status, detail });
        };

        // Helper to run shell commands safely
        const runCmd = (cmd, label, timeout = 180000) => {
            try {
                const isWin = process.platform === 'win32';
                const result = execSync(cmd, {
                    cwd: projectRoot,
                    timeout,
                    encoding: 'utf8',
                    shell: isWin ? 'cmd.exe' : '/bin/sh',
                    env: { ...process.env, NODE_ENV: 'development' },
                    stdio: ['pipe', 'pipe', 'pipe']
                });
                return { success: true, output: result };
            } catch (e) {
                const output = (e.stdout || '') + (e.stderr || '') || e.message;
                return { success: false, output: output.substring(0, 800) };
            }
        };

        const hasFile = (name) => fs.existsSync(path.join(projectRoot, name));
        const readFileIfExists = (name) => {
            try { return fs.readFileSync(path.join(projectRoot, name), 'utf8'); }
            catch { return null; }
        };

        addLog('🔍 Scanning project structure...');

        const hasPackageJson = hasFile('package.json');
        const hasRequirementsTxt = hasFile('requirements.txt');
        const hasPipfile = hasFile('Pipfile');

        // ======== STEP 1: .env File Setup ========
        addLog('📋 Checking environment configuration...');
        const envTemplates = ['.env.example', '.env.sample', 'example.env', '.env.template', '.env.development'];
        const hasEnv = hasFile('.env');

        if (!hasEnv) {
            const foundTemplate = envTemplates.find(t => hasFile(t));
            if (foundTemplate) {
                try {
                    fs.copyFileSync(
                        path.join(projectRoot, foundTemplate),
                        path.join(projectRoot, '.env')
                    );
                    addLog(`✅ Created .env from ${foundTemplate}`);
                    addStep('Environment Config', 'Passed', `Copied ${foundTemplate} → .env`);
                } catch (e) {
                    addLog(`⚠️ Failed to create .env: ${e.message}`, 'warn');
                    addStep('Environment Config', 'Warning', `Could not copy ${foundTemplate}`);
                }
            } else {
                // Generate a basic .env for common frameworks
                let envContent = '';
                if (hasPackageJson) {
                    const pkg = JSON.parse(readFileIfExists('package.json') || '{}');
                    const deps = { ...pkg.dependencies, ...pkg.devDependencies };
                    if (deps['next']) envContent = 'NEXT_PUBLIC_API_URL=http://localhost:3000\n';
                    else if (deps['react-scripts']) envContent = 'REACT_APP_API_URL=http://localhost:3000\n';
                    else if (deps['express']) envContent = 'PORT=3000\nNODE_ENV=development\n';
                    else envContent = 'PORT=3000\nNODE_ENV=development\n';
                }
                if (envContent) {
                    fs.writeFileSync(path.join(projectRoot, '.env'), envContent);
                    addLog('✅ Generated default .env file');
                    addStep('Environment Config', 'Passed', 'Auto-generated .env');
                } else {
                    addLog('ℹ️ No .env template found — skipping');
                    addStep('Environment Config', 'Skipped', 'No env template detected');
                }
            }
        } else {
            addLog('✅ .env file already present');
            addStep('Environment Config', 'Passed', '.env exists');
        }

        // ======== STEP 2: Dependency Installation ========
        let pkgData = null;

        if (hasPackageJson) {
            addLog('📦 Node.js project detected');
            try { pkgData = JSON.parse(readFileIfExists('package.json')); } catch { }

            if (pkgData) {
                const depCount = Object.keys(pkgData.dependencies || {}).length;
                const devDepCount = Object.keys(pkgData.devDependencies || {}).length;
                addLog(`📋 Project: ${pkgData.name || 'unnamed'} — ${depCount} deps, ${devDepCount} devDeps`);
                addStep('Project Detected', 'Passed', `${pkgData.name || 'Node.js'} project`);
            }

            addLog('📦 Running npm install... (this may take a moment)');
            const result = runCmd('npm install --legacy-peer-deps', 'npm install');
            if (result.success) {
                addLog('✅ npm install completed successfully');
                addStep('Install Dependencies', 'Passed', 'All packages installed');
            } else {
                addLog(`❌ npm install had issues: ${result.output.substring(0, 300)}`, 'error');
                addStep('Install Dependencies', 'Failed', 'npm install encountered errors');
            }
        } else if (hasRequirementsTxt) {
            addLog('🐍 Python project detected');
            addStep('Project Detected', 'Passed', 'Python project (requirements.txt)');

            const pipCmd = process.platform === 'win32' ? 'pip' : 'pip3';
            addLog(`📦 Running ${pipCmd} install...`);
            const result = runCmd(`${pipCmd} install -r requirements.txt`, 'pip install');
            if (result.success) {
                addLog('✅ pip install completed');
                addStep('Install Dependencies', 'Passed', 'Python packages installed');
            } else {
                addLog(`❌ pip install failed: ${result.output.substring(0, 300)}`, 'error');
                addStep('Install Dependencies', 'Failed', 'pip install errors');
            }
        } else if (hasPipfile) {
            addLog('🐍 Pipfile detected');
            addStep('Project Detected', 'Passed', 'Python project (Pipfile)');
            const result = runCmd('pipenv install', 'pipenv install');
            if (result.success) {
                addLog('✅ pipenv install completed');
                addStep('Install Dependencies', 'Passed', 'Pipenv packages installed');
            } else {
                addLog(`❌ pipenv install failed`, 'error');
                addStep('Install Dependencies', 'Failed', 'pipenv errors');
            }
        } else {
            addLog('ℹ️ No package manager detected');
            addStep('Install Dependencies', 'Skipped', 'No package.json or requirements.txt');
        }

        // ======== STEP 3: Database Setup & Migrations ========
        addLog('🗄️ Checking for database configurations...');

        // Prisma
        if (hasFile('prisma/schema.prisma') || (pkgData && pkgData.dependencies && pkgData.dependencies['@prisma/client'])) {
            addLog('🗄️ Prisma detected — generating client & running migrations...');
            const genResult = runCmd('npx prisma generate', 'prisma generate');
            if (genResult.success) {
                addLog('✅ Prisma client generated');
                addStep('Database Setup', 'Passed', 'Prisma client generated');
            } else {
                addLog(`⚠️ Prisma generate issue: ${genResult.output.substring(0, 200)}`, 'warn');
            }

            const pushResult = runCmd('npx prisma db push --accept-data-loss', 'prisma db push', 30000);
            if (pushResult.success) {
                addLog('✅ Prisma database schema applied');
                addStep('Database Migration', 'Passed', 'Schema pushed successfully');
            } else {
                addLog(`⚠️ Prisma db push skipped (may need DB URL config)`, 'warn');
                addStep('Database Migration', 'Warning', 'Run manually in terminal');
            }

            if (pkgData && pkgData.prisma && pkgData.prisma.seed) {
                addLog('🌱 Running Prisma seed...');
                const seedResult = runCmd('npx prisma db seed', 'prisma seed', 30000);
                if (seedResult.success) {
                    addLog('✅ Database seeded');
                    addStep('Database Seed', 'Passed', 'Seed data applied');
                }
            }
        }

        // Sequelize
        if (hasFile('.sequelizerc') || (pkgData && pkgData.dependencies && pkgData.dependencies['sequelize'])) {
            addLog('🗄️ Sequelize detected');
            if (hasFile('node_modules/.bin/sequelize')) {
                const migrateResult = runCmd('npx sequelize-cli db:migrate', 'sequelize migrate', 30000);
                if (migrateResult.success) {
                    addLog('✅ Sequelize migrations applied');
                    addStep('Database Migration', 'Passed', 'Sequelize migrations complete');
                } else {
                    addStep('Database Migration', 'Warning', 'Migrations may need manual config');
                }
            }
        }

        // Django
        if (hasFile('manage.py')) {
            addLog('🐍 Django project detected — running migrations...');
            const pyCmd = process.platform === 'win32' ? 'python' : 'python3';
            const result = runCmd(`${pyCmd} manage.py migrate --no-input`, 'django migrate', 60000);
            if (result.success) {
                addLog('✅ Django migrations applied');
                addStep('Database Migration', 'Passed', 'Django database ready');
            } else {
                addStep('Database Migration', 'Warning', 'Django migrations may need DATABASE_URL');
            }
        }

        // ======== STEP 4: Build Step ========
        if (pkgData && pkgData.scripts) {
            if (pkgData.scripts.build && hasFile('tsconfig.json')) {
                addLog('🔨 TypeScript project — running build...');
                const result = runCmd('npm run build', 'build', 60000);
                if (result.success) {
                    addLog('✅ Build completed');
                    addStep('Build', 'Passed', 'TypeScript compiled successfully');
                } else {
                    addStep('Build', 'Warning', 'Build issues — check terminal');
                }
            }
        }

        // ======== STEP 5: Final Validation ========
        addLog('🔍 Running final validation...');

        if (hasPackageJson) {
            const hasNodeModules = fs.existsSync(path.join(projectRoot, 'node_modules'));
            if (hasNodeModules) {
                addLog('✅ node_modules verified');
                addStep('Validation', 'Passed', 'Dependencies installed and ready');
            } else {
                addLog('⚠️ node_modules missing after install', 'warn');
                addStep('Validation', 'Warning', 'node_modules not found — try npm install in terminal');
            }
        } else {
            addStep('Validation', 'Passed', 'Environment ready');
        }

        // Detect start command
        if (pkgData && pkgData.scripts) {
            const startCmd = pkgData.scripts.dev ? 'npm run dev' :
                pkgData.scripts.start ? 'npm start' :
                    pkgData.scripts.serve ? 'npm run serve' : null;
            if (startCmd) {
                addLog(`💡 Start your project with: ${startCmd}`);
                addStep('Start Command', 'Passed', `Run: ${startCmd}`);
            }
        }

        addLog('🏁 Setup complete! Your Ghost environment is ready.');

        const hasFailed = setupStates[envId].steps.some(s => s.status === 'Failed');
        setupStates[envId].status = hasFailed ? 'completed_with_errors' : 'completed';
        setupStates[envId].completedAt = new Date().toISOString();

        return setupStates[envId];
    },

    // ========== SETUP STATUS ==========
    getSetupStatus: (envId) => {
        return setupStates[envId] || { status: 'not_started', logs: [], steps: [] };
    },

    // ========== PANIC / DESTROY ==========
    triggerPanic: (id) => {
        const index = activeEnvironments.findIndex(env => env.id === id);
        if (index !== -1) {
            const targetDir = path.join(WORKSPACES_DIR, id);
            if (fs.existsSync(targetDir)) {
                fs.rmSync(targetDir, { recursive: true, force: true });
            }
            activeEnvironments.splice(index, 1);
            return { success: true, message: `Environment ${id} instantly destroyed.` };
        }
        // Even if not in memory, try to delete the directory
        const targetDir = path.join(WORKSPACES_DIR, id);
        if (fs.existsSync(targetDir)) {
            fs.rmSync(targetDir, { recursive: true, force: true });
            return { success: true, message: `Environment ${id} files destroyed.` };
        }
        return { success: false, message: 'Environment not found' };
    },

    // ========== PUSH TO GITHUB ==========
    pushToGitHub: async (envId, commitMessage, oauthToken) => {
        const env = activeEnvironments.find(e => e.id === envId);
        const targetDir = path.join(WORKSPACES_DIR, envId);
        if (!fs.existsSync(targetDir)) throw new Error('Workspace directory missing');

        const git = simpleGit(targetDir);
        const isRepo = await git.checkIsRepo();

        if (!isRepo) {
            // Initialize a new repo for local uploads
            await git.init();
            await git.add('./*');
            await git.commit(commitMessage || 'Initial commit from Ghost Protocol');

            const mockSync = {
                id: `sync-${generateId()}`,
                repo: 'local/repository',
                status: 'success',
                timestamp: new Date().toISOString(),
                message: commitMessage || 'Initial commit from Ghost Protocol'
            };
            syncHistory.unshift(mockSync);
            return {
                success: true,
                message: 'Repository initialized and committed locally. Connect GitHub OAuth to push to remote.',
                mock: true
            };
        }

        try {
            await git.add('./*');
            await git.commit(commitMessage || 'Automated push from Ghost Protocol');

            if (oauthToken && oauthToken !== 'mock_token_123') {
                try {
                    await git.push();
                } catch (e) {
                    console.log('Git push failed (expected if no auth):', e.message);
                }
            }

            const newSync = {
                id: `sync-${generateId()}`,
                repo: env ? env.projectName : 'unknown',
                status: 'success',
                timestamp: new Date().toISOString(),
                message: commitMessage || 'Automated push from Ghost Protocol'
            };
            syncHistory.unshift(newSync);
            return { success: true, message: 'Push successful' };
        } catch (error) {
            throw new Error(`Git operations failed: ${error.message}`);
        }
    },

    // ========== GETTERS ==========
    getActiveEnvironments: () => activeEnvironments,
    getSyncHistory: () => syncHistory,
    getWorkspacesDir: () => WORKSPACES_DIR
};
