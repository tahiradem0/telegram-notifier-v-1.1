const webpush = require('web-push');
const Subscription = require('../models/Subscription');
const logger = require('../utils/logger');

webpush.setVapidDetails(
    'mailto:test@example.com',
    process.env.VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY
);

exports.subscribe = async (req, res) => {
    const subscription = req.body;
    const userId = req.user.id;

    try {
        // Upsert subscription
        await Subscription.findOneAndUpdate(
            { user: userId },
            {
                user: userId,
                endpoint: subscription.endpoint,
                keys: subscription.keys
            },
            { upsert: true, new: true }
        );
        res.status(201).json({});
    } catch (err) {
        console.error(err);
        res.status(500).json({ msg: 'Failed to subscribe' });
    }
};

exports.sendPushToUser = async (userId, payload) => {
    try {
        const sub = await Subscription.findOne({ user: userId });
        if (!sub) return;

        const pushSubscription = {
            endpoint: sub.endpoint,
            keys: sub.keys
        };

        await webpush.sendNotification(pushSubscription, JSON.stringify(payload));
    } catch (err) {
        if (err.statusCode === 410 || err.statusCode === 404) {
            // Subscription is invalid/expired, remove it
            logger.log(`Removing expired subscription for user ${userId}`);
            await Subscription.deleteOne({ user: userId });
        } else {
            logger.error(`Error sending push to ${userId}:`, err);
        }
    }
};
