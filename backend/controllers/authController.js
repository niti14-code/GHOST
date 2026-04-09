const User = require('../models/User');

// ========== GitHub OAuth ==========

// GET /api/auth/github — Start OAuth flow (or mock)
exports.githubRedirect = async (req, res) => {
    const clientId = process.env.GITHUB_CLIENT_ID;

    // MOCK MODE: If no real client ID, use mock authentication
    if (!clientId || clientId === 'your_client_id_here') {
        // Create or find mock user
        let user = await User.findOne({ githubId: 'mock-github-123' });
        if (!user) {
            user = await User.create({
                githubId: 'mock-github-123',
                username: 'ghost_dev',
                name: 'Ghost Developer',
                email: 'dev@ghostprotocol.io',
                avatarUrl: ''
            });
        }
        req.session.userId = user._id;
        req.session.githubToken = 'mock_token_123';
        return res.redirect(`${process.env.FRONTEND_URL || 'http://localhost:5173'}/settings`);
    }

    // REAL MODE: Redirect to GitHub
    const redirectUri = `http://localhost:${process.env.PORT || 5000}/api/auth/github/callback`;
    res.redirect(`https://github.com/login/oauth/authorize?client_id=${clientId}&redirect_uri=${redirectUri}&scope=repo`);
};

// GET /api/auth/github/callback — OAuth callback
exports.githubCallback = async (req, res) => {
    const { code } = req.query;
    const axios = require('axios');

    try {
        // Exchange code for access token
        const response = await axios.post('https://github.com/login/oauth/access_token', {
            client_id: process.env.GITHUB_CLIENT_ID,
            client_secret: process.env.GITHUB_CLIENT_SECRET,
            code
        }, { headers: { accept: 'application/json' } });

        req.session.githubToken = response.data.access_token;

        // Fetch user profile from GitHub
        const userRes = await axios.get('https://api.github.com/user', {
            headers: { Authorization: `token ${response.data.access_token}` }
        });

        let user = await User.findOne({ githubId: String(userRes.data.id) });
        if (!user) {
            user = await User.create({
                githubId: String(userRes.data.id),
                username: userRes.data.login,
                name: userRes.data.name || userRes.data.login,
                avatarUrl: userRes.data.avatar_url
            });
        }

        req.session.userId = user._id;
        res.redirect(`${process.env.FRONTEND_URL || 'http://localhost:5173'}/settings`);
    } catch (err) {
        console.error('GitHub OAuth error:', err.message);
        res.redirect(`${process.env.FRONTEND_URL || 'http://localhost:5173'}/settings?error=oauth_failed`);
    }
};

// ========== Local Register / Login ==========

// POST /api/auth/register
exports.register = async (req, res) => {
    try {
        const { username, name, email, password } = req.body;

        if (!username || !email || !password) {
            return res.status(400).json({ error: 'Username, email, and password are required' });
        }

        // Check if user already exists
        const existing = await User.findOne({ $or: [{ email }, { username }] });
        if (existing) {
            return res.status(409).json({ error: 'User with this email or username already exists' });
        }

        const user = await User.create({ username, name: name || username, email, password });
        req.session.userId = user._id;

        res.status(201).json({ success: true, user });
    } catch (err) {
        console.error('Registration error:', err);
        res.status(500).json({ error: 'Registration failed' });
    }
};

// POST /api/auth/login
exports.login = async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({ error: 'Email and password are required' });
        }

        const user = await User.findOne({ email });
        if (!user) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        const isMatch = await user.comparePassword(password);
        if (!isMatch) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        req.session.userId = user._id;
        res.json({ success: true, user });
    } catch (err) {
        console.error('Login error:', err);
        res.status(500).json({ error: 'Login failed' });
    }
};

// POST /api/auth/logout
exports.logout = (req, res) => {
    req.session.destroy();
    res.json({ success: true, message: 'Logged out' });
};

// GET /api/auth/me — Get current session user
exports.getCurrentUser = async (req, res) => {
    if (!req.session.userId) {
        return res.status(401).json({ error: 'Not authenticated' });
    }
    try {
        const user = await User.findById(req.session.userId);
        if (!user) return res.status(404).json({ error: 'User not found' });
        res.json(user);
    } catch (err) {
        res.status(500).json({ error: 'Server error' });
    }
};

// POST /api/auth/mock — Quick mock login for development
exports.mockLogin = async (req, res) => {
    try {
        let user = await User.findOne({ githubId: 'mock-github-123' });
        if (!user) {
            user = await User.create({
                githubId: 'mock-github-123',
                username: 'ghost_dev',
                name: 'Ghost Developer',
                email: 'dev@ghostprotocol.io',
                avatarUrl: ''
            });
        }
        req.session.userId = user._id;
        req.session.githubToken = 'mock_token_123';
        res.json({ success: true, user, message: 'Logged in with mock account' });
    } catch (err) {
        res.status(500).json({ error: 'Mock login failed' });
    }
};
