const express = require('express');
const db = require('../db/database');
const { auth } = require('../middleware/auth');
const router = express.Router();

function today() {
    return new Date().toISOString().slice(0, 10);
}

router.get('/today', auth, (req, res) => {
    const review = db.prepare('SELECT * FROM daily_reviews WHERE user_id = ? AND date = ?').get(req.user.id, today());
    res.json(review || null);
});

router.get('/history', auth, (req, res) => {
    const days = parseInt(req.query.days) || 30;
    const reviews = db.prepare(`
        SELECT * FROM daily_reviews WHERE user_id = ? AND date >= date('now', ?)
        ORDER BY date DESC
    `).all(req.user.id, `-${days} days`);
    res.json(reviews);
});

router.post('/', auth, (req, res) => {
    const { score, good_thing, learned, tomorrow_focus } = req.body;
    if (!score || score < 1 || score > 5) return res.status(400).json({ error: 'Score 1-5 required' });

    const d = today();
    const existing = db.prepare('SELECT id FROM daily_reviews WHERE user_id = ? AND date = ?').get(req.user.id, d);

    if (existing) {
        db.prepare('UPDATE daily_reviews SET score=?, good_thing=?, learned=?, tomorrow_focus=? WHERE id=?').run(score, good_thing || null, learned || null, tomorrow_focus || null, existing.id);
        res.json({ message: 'Updated' });
    } else {
        const result = db.prepare('INSERT INTO daily_reviews (user_id, date, score, good_thing, learned, tomorrow_focus) VALUES (?, ?, ?, ?, ?, ?)').run(req.user.id, d, score, good_thing || null, learned || null, tomorrow_focus || null);
        res.status(201).json({ id: result.lastInsertRowid });
    }
});

router.get('/stats', auth, (req, res) => {
    const streak = db.prepare('SELECT * FROM streaks WHERE user_id = ?').get(req.user.id);
    const avgScore = db.prepare("SELECT AVG(score) as avg FROM daily_reviews WHERE user_id = ? AND date >= date('now', '-30 days')").get(req.user.id);
    const totalMits = db.prepare('SELECT COUNT(*) as total, SUM(is_done) as done FROM mits WHERE user_id = ?').get(req.user.id);
    const categoryStats = db.prepare(`
        SELECT category, COUNT(*) as total, SUM(is_done) as done
        FROM mits WHERE user_id = ? GROUP BY category
    `).all(req.user.id);

    res.json({
        streak: streak || { current_streak: 0, longest_streak: 0 },
        avg_score: avgScore.avg ? Math.round(avgScore.avg * 10) / 10 : 0,
        total_mits: totalMits.total || 0,
        completed_mits: totalMits.done || 0,
        category_stats: categoryStats
    });
});

module.exports = router;
