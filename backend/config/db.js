const mongoose = require('mongoose');

const connectDB = async () => {
    const uri = process.env.MONGODB_URI;
    
    if (!uri || uri.includes('<username>') || uri.includes('<password>')) {
        console.warn('⚠️  MONGODB_URI not configured — running without database');
        console.warn('   Edit backend/.env with your MongoDB Atlas connection string');
        console.warn('   The app will work but data will not persist across restarts\n');
        return false;
    }

    try {
        const conn = await mongoose.connect(uri, {
            serverSelectionTimeoutMS: 10000,
            socketTimeoutMS: 45000,
        });
        console.log(`✅ MongoDB Connected: ${conn.connection.host}`);
        return true;
    } catch (error) {
        console.warn(`⚠️  MongoDB Connection Failed: ${error.message}`);
        console.warn('   The app will continue but database features may not work');
        console.warn('   Check your MONGODB_URI in .env\n');
        return false;
    }
};

module.exports = connectDB;
