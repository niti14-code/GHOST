const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const envController = require('../controllers/envController');

// Multer config for file uploads
const upload = multer({
    dest: path.join(__dirname, '..', 'temp-uploads/'),
    limits: {
        fields: 100000,
        files: 100000
    }
});

// Analysis
router.post('/analyze/github', envController.analyzeGithub);
router.post('/analyze/upload', upload.array('files'), envController.analyzeUpload);

// Active environments list
router.get('/env/active', envController.listActive);

// Environment operations
router.get('/env/:id/files', envController.getFiles);
router.get('/env/:id/file', envController.getFileContent);
router.post('/env/:id/file', express.text(), envController.saveFileContent);
router.get('/env/:id/setup-status', envController.getSetupStatus);
router.post('/env/:id/setup', envController.triggerSetup);
router.post('/env/:id/push', envController.pushToGitHub);
router.post('/env/:id/panic', envController.panicDestroy);

module.exports = router;
