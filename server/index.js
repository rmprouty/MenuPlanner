const express = require('express');
const cors = require('cors');
const path = require('path');
const { db, IMAGES_DIR } = require('./db');

const recipesRouter = require('./routes/recipes');
const mealPlansRouter = require('./routes/mealPlans');
const shoppingListsRouter = require('./routes/shoppingLists');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json({ limit: '50mb' }));

// Serve recipe images
app.use('/api/images', express.static(IMAGES_DIR));

// API Routes
app.use('/api/recipes', recipesRouter);
app.use('/api/meal-plans', mealPlansRouter);
app.use('/api/meal-plans', shoppingListsRouter);

// User preferences
app.get('/api/preferences/:key', (req, res) => {
  try {
    const pref = db.prepare('SELECT value FROM user_preferences WHERE key = ?').get(req.params.key);
    if (!pref) return res.status(404).json({ error: 'Preference not found' });
    res.json({ key: req.params.key, value: JSON.parse(pref.value) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/preferences/:key', (req, res) => {
  try {
    const { value } = req.body;
    db.prepare(
      'INSERT INTO user_preferences (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
    ).run(req.params.key, JSON.stringify(value));
    res.json({ key: req.params.key, value });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Recipe count endpoint (for quick checks)
app.get('/api/stats', (req, res) => {
  try {
    const recipeCount = db.prepare('SELECT COUNT(*) as count FROM recipes').get().count;
    const planCount = db.prepare("SELECT COUNT(*) as count FROM meal_plans WHERE status = 'approved'").get().count;
    res.json({ recipeCount, planCount });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`Meal Planner server running on http://localhost:${PORT}`);
});
