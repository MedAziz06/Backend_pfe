const mongoose = require('mongoose');

const dailyHadithSchema = new mongoose.Schema({
    date: { 
        type: String, 
        required: true, 
        unique: true 
    }, // Format YYYY-MM-DD
    hadith: { 
        type: mongoose.Schema.Types.Mixed, 
        required: true 
    },
    explication: { 
        type: String, 
        default: null 
    }
}, { timestamps: true });

module.exports = mongoose.model('DailyHadith', dailyHadithSchema);
