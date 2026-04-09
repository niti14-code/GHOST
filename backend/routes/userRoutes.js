const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');

// GET /api/user — Get current user profile
router.get('/', userController.getProfile);

// POST /api/user/settings — Update profile
router.post('/settings', userController.updateProfile);

module.exports = router;
