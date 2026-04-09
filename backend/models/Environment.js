const mongoose = require('mongoose');

const environmentSchema = new mongoose.Schema({
    envId: {
        type: String,
        required: true,
        unique: true,
        index: true
    },
    type: {
        type: String,
        enum: ['github', 'local'],
        required: true
    },
    projectName: {
        type: String,
        default: 'Unnamed Project'
    },
    sourceUrl: {
        type: String,
        default: ''
    },
    status: {
        type: String,
        enum: ['initialized', 'healthy', 'degraded', 'destroyed'],
        default: 'initialized'
    },
    ttlSeconds: {
        type: Number,
        default: 7200 // 2 hours
    },
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        default: null
    }
}, {
    timestamps: true
});

module.exports = mongoose.model('Environment', environmentSchema);
