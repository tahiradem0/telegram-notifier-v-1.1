const { TelegramClientManager, saveSessionToFile, activeClients } = require('../utils/telegramClient');
const { Api } = require('telegram');
const { TelegramClient } = require("telegram");
const { StringSession } = require("telegram/sessions");
const User = require('../models/User');

exports.sendCode = async (req, res) => {
    const { phone } = req.body;
    const userId = req.user.id;

    if (!phone) {
        return res.status(400).json({ msg: 'Phone is required' });
    }

    try {
        console.log(`Requesting code for ${phone}`);

        // Check if there is an active client and if it's authorized
        if (activeClients.has(userId)) {
            const existingClient = activeClients.get(userId);
            if (existingClient.connected && await existingClient.checkAuthorization()) {
                return res.json({ msg: 'Already connected' });
            }
            // If exists but not authorized or disconnected, clean up
            await existingClient.disconnect();
            activeClients.delete(userId);
        }

        // Create a FRESH client for login
        // We do NOT use the saved session from file/db because we want to log in anew.
        const stringSession = new StringSession("");
        const client = new TelegramClient(stringSession, parseInt(process.env.TELEGRAM_API_ID), process.env.TELEGRAM_API_HASH, {
            connectionRetries: 20,
            useWSS: false,
            timeout: 300,
        });

        await client.connect();

        const { phoneCodeHash } = await client.sendCode(
            {
                apiId: parseInt(process.env.TELEGRAM_API_ID),
                apiHash: process.env.TELEGRAM_API_HASH,
            },
            phone
        );

        // Save the temporary session and hash to DB (persistent across restarts)
        const tempSession = client.session.save();

        await User.findByIdAndUpdate(userId, {
            tempLogin: {
                phone,
                phoneCodeHash,
                tempSession
            }
        });

        console.log(`Code requested for ${phone}. Hash: ${phoneCodeHash}`);
        res.json({ msg: 'Code sent', phoneCodeHash });

        // We disconnect this temporary client? 
        // No, ideally we keep it alive if the user verifies quickly. 
        // But since we persist the session, we can reconstruct it.
        // Disconnecting helps avoid "resource leak" if user never verifies,
        // and ensures verifyCode reconstructs it cleanly.
        await client.disconnect();

    } catch (err) {
        console.error('Send code error:', err);
        res.status(500).json({ msg: 'Failed to send code', error: err.message });
    }
};

exports.verifyCode = async (req, res) => {
    const { code, password } = req.body;
    const userId = req.user.id;

    if (!code) {
        return res.status(400).json({ msg: 'Code is required' });
    }

    try {
        // Retrieve pending login from DB
        const user = await User.findById(userId);
        if (!user || !user.tempLogin || !user.tempLogin.phoneCodeHash) {
            return res.status(400).json({ msg: 'No pending login found. Request code first.' });
        }

        const { phone, phoneCodeHash, tempSession } = user.tempLogin;

        // Reconstruct client using the temp session
        const stringSession = new StringSession(tempSession);
        const client = new TelegramClient(stringSession, parseInt(process.env.TELEGRAM_API_ID), process.env.TELEGRAM_API_HASH, {
            connectionRetries: 20,
            useWSS: false,
            timeout: 300,
        });

        await client.connect();

        await client.invoke(
            new Api.auth.SignIn({
                phoneNumber: phone,
                phoneCodeHash: phoneCodeHash,
                phoneCode: code,
            })
        ).catch(async (err) => {
            if (err.errorMessage === 'SESSION_PASSWORD_NEEDED') {
                if (!password) {
                    throw new Error('2FA Password needed');
                }
                await client.signIn({ password, phone, phoneCodeHash, phoneCode: code });
            } else {
                throw err;
            }
        });

        // Save session
        const sessionString = client.session.save();

        // 1. Save to file
        saveSessionToFile(userId, sessionString);

        // 2. Save to DB and CLEAR tempLogin
        await User.findByIdAndUpdate(userId, {
            sessionString,
            tempLogin: { phone: null, phoneCodeHash: null, tempSession: null }
        });

        // 3. Start watcher
        TelegramClientManager.startWatcher(userId, client);
        activeClients.set(userId, client);

        console.log(`User ${userId} connected to Telegram`);
        res.json({ msg: 'Connected successfully' });

    } catch (err) {
        console.error('Verify code error:', err);
        if (err.errorMessage === 'PHONE_CODE_EXPIRED') {
            const user = await User.findById(userId);
            // Optional: clear tempLogin
            return res.status(400).json({ msg: 'Code expired. Please request a new one.' });
        }
        if (err.errorMessage === 'PHONE_CODE_INVALID') {
            return res.status(400).json({ msg: 'Invalid code. Please try again.' });
        }
        res.status(500).json({ msg: 'Login failed', error: err.message });
    }
};
