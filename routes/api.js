const express = require('express');
const router = express.Router();

// Placeholder routes
router.get('/', (req, res) => {
    res.send('API Running');
});

const authController = require('../controllers/authController');
const auth = require('../middleware/auth');

// Auth Routes
router.post('/signup', authController.signup);
router.post('/login', authController.login);

const telegramController = require('../controllers/telegramController');
const keywordController = require('../controllers/keywordController');

// Telegram Routes
router.post('/telegram/send-code', auth, telegramController.sendCode);
router.post('/telegram/verify-code', auth, telegramController.verifyCode);

// Keyword Routes
router.get('/keywords', auth, keywordController.getKeywords);
router.post('/keywords', auth, keywordController.addKeyword);
router.delete('/keywords/:id', auth, keywordController.deleteKeyword);

const pushController = require('../controllers/pushController');
router.post('/subscribe', auth, pushController.subscribe);

const matchController = require('../controllers/matchController');
router.get('/matches', auth, matchController.getHistory);




module.exports = router;
