const express = require('express');
const cors = require('cors');
const path = require('path');
require('./db/database');
const authRoutes = require('./routes/auth');
const dreamsRoutes = require('./routes/dreams');
const mitsRoutes = require('./routes/mits');
const reviewsRoutes = require('./routes/reviews');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.use('/api/auth', authRoutes);
app.use('/api/dreams', dreamsRoutes);
app.use('/api/mits', mitsRoutes);
app.use('/api/reviews', reviewsRoutes);

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
    console.log(`Life Navigator running on http://localhost:${PORT}`);
});
