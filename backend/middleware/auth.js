// Session-based authentication middleware
// For protected routes that require a logged-in user

const requireAuth = (req, res, next) => {
    if (req.session && req.session.userId) {
        return next();
    }
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
};

// Optional auth — attaches user info if available, but doesn't block
const optionalAuth = (req, res, next) => {
    // Just pass through — session.userId may or may not exist
    next();
};

module.exports = { requireAuth, optionalAuth };
