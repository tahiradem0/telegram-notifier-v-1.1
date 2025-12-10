const fs = require('fs');
const path = require('path');

const logFile = path.join(__dirname, '../logs/app.log');

// Ensure log directory exists
if (!fs.existsSync(path.dirname(logFile))) {
    fs.mkdirSync(path.dirname(logFile), { recursive: true });
}

const log = (message, level = 'INFO') => {
    const timestamp = new Date().toISOString();
    const logMsg = `[${timestamp}] [${level}] ${message}`;
    console.log(logMsg);
    fs.appendFileSync(logFile, logMsg + '\n');
};

const error = (message, err) => {
    const timestamp = new Date().toISOString();
    const logMsg = `[${timestamp}] [ERROR] ${message} ${err ? err.message : ''}`;
    // Filter out timeout noise from console
    if (err && (err.message === 'TIMEOUT' || (typeof err === 'string' && err.includes('TIMEOUT')))) {
        // Just log a short warning instead of full stack
        console.warn(`[${timestamp}] [WARN] Suppressed TIMEOUT error`);
    } else {
        console.error(logMsg);
        if (err && err.stack) console.error(err.stack);
    }
    fs.appendFileSync(logFile, logMsg + '\n');
};

module.exports = { log, error };
