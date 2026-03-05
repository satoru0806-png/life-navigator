const express = require('express');
const db = require('../db/database');
const { auth } = require('../middleware/auth');
const router = express.Router();

router.get('/', auth, (req, res) => {
    const dreams = db.prepare('SELECT * FROM dreams WHERE user_id = ? AND is_active = 1 ORDER BY created_at DESC').all(req.user.id);
    res.json(dreams);
});

router.post('/', auth, (req, res) => {
    const { title, category, description, target_date } = req.body;
    if (!title || !category) return res.status(400).json({ error: 'Title and category required' });

    const count = db.prepare('SELECT COUNT(*) as c FROM dreams WHERE user_id = ? AND is_active = 1').get(req.user.id).c;
    if (count >= 3) return res.status(400).json({ error: 'Maximum 3 active dreams' });

    const result = db.prepare('INSERT INTO dreams (user_id, title, category, description, target_date) VALUES (?, ?, ?, ?, ?)').run(req.user.id, title, category, description || null, target_date || null);
    res.status(201).json({ id: result.lastInsertRowid });
});

router.put('/:id', auth, (req, res) => {
    const { title, category, description, target_date, is_active } = req.body;
    const dream = db.prepare('SELECT * FROM dreams WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
    if (!dream) return res.status(404).json({ error: 'Not found' });

    db.prepare('UPDATE dreams SET title=?, category=?, description=?, target_date=?, is_active=? WHERE id=?').run(
        title || dream.title, category || dream.category, description ?? dream.description,
        target_date ?? dream.target_date, is_active ?? dream.is_active, req.params.id
    );
    res.json({ message: 'Updated' });
});

router.delete('/:id', auth, (req, res) => {
    db.prepare('DELETE FROM dreams WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
    res.json({ message: 'Deleted' });
});

module.exports = router;
