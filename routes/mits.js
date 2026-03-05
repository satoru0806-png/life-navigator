const express = require('express');
const db = require('../db/database');
const { auth } = require('../middleware/auth');
const router = express.Router();

function today() {
    return new Date().toISOString().slice(0, 10);
}

router.get('/', auth, (req, res) => {
    const date = req.query.date || today();
    const mits = db.prepare('SELECT * FROM mits WHERE user_id = ? AND date = ? ORDER BY sort_order').all(req.user.id, date);
    res.json(mits);
});

router.get('/history', auth, (req, res) => {
    const days = parseInt(req.query.days) || 7;
    const rows = db.prepare(`
        SELECT date, COUNT(*) as total, SUM(is_done) as done
        FROM mits WHERE user_id = ? AND date >= date('now', ?)
        GROUP BY date ORDER BY date DESC
    `).all(req.user.id, `-${days} days`);
    res.json(rows);
});

router.post('/', auth, (req, res) => {
    const { task, category, date } = req.body;
    const d = date || today();
    if (!task || !category) return res.status(400).json({ error: 'Task and category required' });

    const count = db.prepare('SELECT COUNT(*) as c FROM mits WHERE user_id = ? AND date = ?').get(req.user.id, d).c;
    if (count >= 3) return res.status(400).json({ error: 'Maximum 3 MITs per day' });

    const result = db.prepare('INSERT INTO mits (user_id, date, task, category, sort_order) VALUES (?, ?, ?, ?, ?)').run(req.user.id, d, task, category, count);
    res.status(201).json({ id: result.lastInsertRowid });
});

router.put('/:id/toggle', auth, (req, res) => {
    const mit = db.prepare('SELECT * FROM mits WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
    if (!mit) return res.status(404).json({ error: 'Not found' });

    db.prepare('UPDATE mits SET is_done = ? WHERE id = ?').run(mit.is_done ? 0 : 1, req.params.id);

    // Update streak
    const d = today();
    const allDone = db.prepare('SELECT COUNT(*) as total, SUM(is_done) as done FROM mits WHERE user_id = ? AND date = ?').get(req.user.id, d);
    if (allDone.total > 0 && allDone.total === allDone.done) {
        const streak = db.prepare('SELECT * FROM streaks WHERE user_id = ?').get(req.user.id);
        if (streak) {
            const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
            let newStreak = 1;
            if (streak.last_active_date === yesterday) newStreak = streak.current_streak + 1;
            else if (streak.last_active_date === d) newStreak = streak.current_streak;
            const longest = Math.max(newStreak, streak.longest_streak);
            db.prepare('UPDATE streaks SET current_streak=?, longest_streak=?, last_active_date=? WHERE user_id=?').run(newStreak, longest, d, req.user.id);
        }
    }

    res.json({ is_done: mit.is_done ? 0 : 1 });
});

router.delete('/:id', auth, (req, res) => {
    db.prepare('DELETE FROM mits WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
    res.json({ message: 'Deleted' });
});

module.exports = router;
