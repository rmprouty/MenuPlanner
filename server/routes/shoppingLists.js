const express = require('express');
const { db } = require('../db');
const { simplifyForSearch } = require('../services/ingredientParser');

const router = express.Router();

// GET /api/meal-plans/:id/shopping-list - Get consolidated shopping list
router.get('/:id/shopping-list', (req, res) => {
  try {
    const list = db.prepare(
      'SELECT * FROM shopping_lists WHERE meal_plan_id = ? ORDER BY created_at DESC LIMIT 1'
    ).get(req.params.id);

    if (!list) return res.status(404).json({ error: 'Shopping list not found' });

    res.json({
      ...list,
      items: JSON.parse(list.items),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/meal-plans/:id/shopping-list - Edit shopping list items
router.put('/:id/shopping-list', (req, res) => {
  try {
    const { items } = req.body;

    db.prepare('UPDATE shopping_lists SET items = ? WHERE meal_plan_id = ?').run(
      JSON.stringify(items),
      req.params.id
    );

    res.json({ success: true, items });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/meal-plans/:id/instacart-links - Get Instacart URLs
router.get('/:id/instacart-links', (req, res) => {
  try {
    const list = db.prepare(
      'SELECT items FROM shopping_lists WHERE meal_plan_id = ? ORDER BY created_at DESC LIMIT 1'
    ).get(req.params.id);

    if (!list) return res.status(404).json({ error: 'Shopping list not found' });

    const items = JSON.parse(list.items);
    const links = items.map(item => ({
      name: item.name,
      quantity: item.quantity,
      unit: item.unit,
      category: item.category,
      searchTerm: simplifyForSearch(item.name),
      url: `https://www.instacart.com/store/search/${encodeURIComponent(simplifyForSearch(item.name))}`,
      recipes: item.recipes,
    }));

    res.json(links);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
