const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');

// GitHub OAuth
router.get('/github', authController.githubRedirect);
router.get('/github/callback', authController.githubCallback);

// Local auth
router.post('/register', authController.register);
router.post('/login', authController.login);
router.post('/logout', authController.logout);

// Session
router.get('/me', authController.getCurrentUser);

// Mock login (for development without GitHub OAuth)
router.post('/mock', authController.mockLogin);

module.exports = router;
