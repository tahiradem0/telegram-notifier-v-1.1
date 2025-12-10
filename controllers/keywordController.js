const Keyword = require('../models/Keyword');

exports.getKeywords = async (req, res) => {
    try {
        const keywords = await Keyword.find({ user: req.user.id }).sort({ createdAt: -1 });
        res.json(keywords);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server error');
    }
};

exports.addKeyword = async (req, res) => {
    const { keyword } = req.body;
    if (!keyword) {
        return res.status(400).json({ msg: 'Keyword is required' });
    }

    try {
        const newKeyword = new Keyword({
            keyword: keyword.toLowerCase(),
            user: req.user.id
        });

        const keywordObj = await newKeyword.save();
        res.json(keywordObj);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server error');
    }
};

exports.deleteKeyword = async (req, res) => {
    try {
        const keyword = await Keyword.findById(req.params.id);

        if (!keyword) {
            return res.status(404).json({ msg: 'Keyword not found' });
        }

        // Check user
        if (keyword.user.toString() !== req.user.id) {
            return res.status(401).json({ msg: 'User not authorized' });
        }

        await keyword.deleteOne();

        res.json({ msg: 'Keyword removed' });
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server error');
    }
};
