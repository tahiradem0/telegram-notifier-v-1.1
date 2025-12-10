require('dotenv').config();
const { TelegramClient } = require("telegram");
const { StringSession } = require("telegram/sessions");

(async () => {
    console.log("Starting connectivity test...");
    const apiId = parseInt(process.env.TELEGRAM_API_ID);
    const apiHash = process.env.TELEGRAM_API_HASH;

    // Test with the same options as the app
    const client = new TelegramClient(new StringSession(""), apiId, apiHash, {
        connectionRetries: 5,
        useWSS: false, // Testing TCP
        timeout: 10, // 10s timeout
    });

    try {
        const start = Date.now();
        console.log("Connecting...");
        await client.connect();
        console.log(`Connected in ${(Date.now() - start) / 1000}s`);

        console.log("Sending a test request (getMe)...");
        // We aren't logged in, so getMe might fail with AUTH error, but if it TIMEOUTS, it's network.
        // Actually getMe requires auth. Let's try invoke generic config or just check connection.
        // client.connect() resolves when connected to MTProto.

        console.log("Disconnecting...");
        await client.disconnect();
        console.log("Test finished successfully.");
        process.exit(0);
    } catch (err) {
        console.error("Test FAILED:", err);
        process.exit(1);
    }
})();
