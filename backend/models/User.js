const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
    githubId: {
        type: String,
        unique: true,
        sparse: true // allows multiple null values
    },
    username: {
        type: String,
        required: true,
        trim: true
    },
    name: {
        type: String,
        default: ''
    },
    email: {
        type: String,
        default: '',
        trim: true,
        lowercase: true
    },
    password: {
        type: String,
        default: '' // empty for OAuth-only users
    },
    phone: {
        type: String,
        default: ''
    },
    avatarUrl: {
        type: String,
        default: ''
    }
}, {
    timestamps: true // adds createdAt, updatedAt
});

// Hash password before saving (only if modified)
userSchema.pre('save', async function(next) {
    if (!this.isModified('password') || !this.password) return next();
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
    next();
});

// Compare password method
userSchema.methods.comparePassword = async function(candidatePassword) {
    if (!this.password) return false;
    return bcrypt.compare(candidatePassword, this.password);
};

// Remove password from JSON output
userSchema.methods.toJSON = function() {
    const obj = this.toObject();
    delete obj.password;
    return obj;
};

module.exports = mongoose.model('User', userSchema);
