const fs = require('fs');
const path = require('path');

exports.getHistory = async (req, res) => {
    try {
        const userId = req.user.id;
        const backupPath = path.join(__dirname, '../data/backups', `${userId}.json`);

        if (!fs.existsSync(backupPath)) {
            return res.json([]);
        }

        const data = fs.readFileSync(backupPath, 'utf8');
        const matches = JSON.parse(data);

        // Sort by date desc (newest first)
        matches.sort((a, b) => new Date(b.date) - new Date(a.date));

        res.json(matches);
    } catch (err) {
        console.error(err);
        res.status(500).json({ msg: 'Server Error' });
    }
};
