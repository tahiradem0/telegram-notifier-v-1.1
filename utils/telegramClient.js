const { TelegramClient } = require("telegram");
const { StringSession } = require("telegram/sessions");
const fs = require('fs');
const path = require('path');
const { NewMessage } = require("telegram/events");
const Keyword = require('../models/Keyword');
const { sendPushToUser } = require('../controllers/pushController');
const logger = require('./logger');

// Global map to store active clients: userId -> client
const activeClients = new Map();

// Helper to get session file path
const getSessionFilePath = (userId) => {
    return path.join(__dirname, '../data/sessions', `${userId}.session`);
};

// Helper function to save session string to file
const saveSessionToFile = (userId, sessionString) => {
    const filePath = getSessionFilePath(userId);
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(filePath, sessionString, 'utf8');
};

// Helper function to load session string from file
const loadSessionFromFile = (userId) => {
    const filePath = getSessionFilePath(userId);
    if (fs.existsSync(filePath)) {
        return fs.readFileSync(filePath, 'utf8');
    }
    return ''; // Return empty if no session file
};

class TelegramClientManager {
    constructor() {
        this.apiId = parseInt(process.env.TELEGRAM_API_ID);
        this.apiHash = process.env.TELEGRAM_API_HASH;
    }

    async getClient(userId, sessionString = '') {
        if (activeClients.has(userId)) {
            return activeClients.get(userId);
        }

        // If no string passed, try loading from file
        if (!sessionString) {
            sessionString = loadSessionFromFile(userId);
        }

        const stringSession = new StringSession(sessionString);
        const client = new TelegramClient(stringSession, this.apiId, this.apiHash, {
            connectionRetries: 50,
            useWSS: true, // Use WebSockets for better stability on Render
            timeout: 300,
            autoReconnect: true,
        });

        // If we have a session, try to connect (but don't wait for it if just initializing empty)
        if (sessionString) {
            try {
                await client.connect();
                activeClients.set(userId, client);
                this.startWatcher(userId, client);
            } catch (e) {
                logger.error(`Failed to connect client for user ${userId}:`, e);
            }
        }

        return client;
    }

    async startWatcher(userId, client) {
        logger.log(`Starting watcher for user ${userId}`);

        client.addEventHandler(async (event) => {
            try {
                const message = event.message;
                if (!message || !message.text) return;

                const text = message.text.toLowerCase();
                const keywords = await Keyword.find({ user: userId });

                for (const k of keywords) {
                    if (text.includes(k.keyword)) {
                        logger.log(`Match found for user ${userId}: ${k.keyword}`);

                        // Generate Link
                        let link = '';
                        let chatIdStr = '';

                        try {
                            const chat = await message.getChat();
                            logger.log(`Chat details for match: ${chat ? (chat.username || chat.id) : 'null'}`); // DEBUG

                            if (chat) {
                                chatIdStr = chat.id ? chat.id.toString() : '';

                                if (chat.username) {
                                    link = `https://t.me/${chat.username}/${message.id}`;
                                } else if (chat.id) {
                                    // Private match or no username
                                    // For private chats/channels without username, structure is usually /c/ID/MSG_ID
                                    // The ID usually starts with -100 for channels which needs to be stripped for the link
                                    let cleanId = chat.id.toString();
                                    if (cleanId.startsWith('-100')) {
                                        cleanId = cleanId.substring(4);
                                    }
                                    link = `https://t.me/c/${cleanId}/${message.id}`;
                                }
                            }
                        } catch (chatErr) {
                            logger.error('Error fetching chat details:', chatErr);
                        }

                        // Fallback/Ensure link exists if possible
                        if (!link) {
                            chatIdStr = message.chatId ? message.chatId.toString() : (chatIdStr || '');
                            if (chatIdStr) {
                                let cleanId = chatIdStr.toString();
                                if (cleanId.startsWith('-100')) {
                                    cleanId = cleanId.substring(4);
                                }
                                link = `https://t.me/c/${cleanId}/${message.id}`;
                            }
                        }

                        // Prepare match object
                        const matchData = {
                            keyword: k.keyword,
                            text: message.text,
                            chatId: chatIdStr,
                            senderId: message.senderId ? message.senderId.toString() : 'unknown',
                            link: link,
                            date: new Date().toISOString()
                        };

                        // 1. Emit socket event
                        if (global.io) {
                            global.io.to(userId.toString()).emit('new_match', matchData);
                        }

                        // 2. Append to backup file
                        const backupPath = path.join(__dirname, '../data/backups', `${userId}.json`);
                        const backupDir = path.dirname(backupPath);
                        if (!fs.existsSync(backupDir)) {
                            fs.mkdirSync(backupDir, { recursive: true });
                        }
                        let currentBackups = [];
                        if (fs.existsSync(backupPath)) {
                            try {
                                currentBackups = JSON.parse(fs.readFileSync(backupPath));
                            } catch (e) { }
                        }
                        currentBackups.push(matchData);
                        fs.writeFileSync(backupPath, JSON.stringify(currentBackups, null, 2));

                        // 3. PWA Notification logic
                        sendPushToUser(userId, {
                            title: `Match: ${k.keyword}`,
                            body: `Found in ${chatIdStr}: ${text.substring(0, 50)}...`,
                            url: link
                        });
                    }
                }
            } catch (err) {
                logger.error('Error in watcher:', err);
            }
        }, new NewMessage({ incoming: true }));
    }
}

module.exports = {
    TelegramClientManager: new TelegramClientManager(),
    saveSessionToFile,
    loadSessionFromFile,
    activeClients
};
