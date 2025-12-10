const mongoose = require('mongoose');

const UserSchema = new mongoose.Schema({
    email: {
        type: String,
        required: true,
        unique: true
    },
    password: {
        type: String,
        required: true
    },
    sessionString: {
        type: String, // Storing GramJS session string
        default: null
    },
    tempLogin: {
        phone: String,
        phoneCodeHash: String,
        tempSession: String
    },
    createdAt: {
        type: Date,
        default: Date.now
    }
});

module.exports = mongoose.model('User', UserSchema);
