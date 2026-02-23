const express = require('express');
const { db } = require('../db');
const { generateMenu, getRandomAlternative } = require('../services/menuGenerator');
const { parseIngredient, consolidateIngredients } = require('../services/ingredientParser');

const router = express.Router();

// GET /api/meal-plans - List meal plans
router.get('/', (req, res) => {
  try {
    const { status } = req.query;
    let sql = 'SELECT * FROM meal_plans';
    const params = [];

    if (status) {
      sql += ' WHERE status = ?';
      params.push(status);
    }

    sql += ' ORDER BY created_at DESC';

    const plans = db.prepare(sql).all(...params);
    res.json(plans);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/meal-plans - Create a new draft meal plan
router.post('/', (req, res) => {
  try {
    const { week_label, days } = req.body;

    // Delete existing draft plans
    db.prepare("DELETE FROM meal_plans WHERE status = 'draft'").run();

    const result = db.prepare(
      'INSERT INTO meal_plans (week_label, status) VALUES (?, ?)'
    ).run(week_label || new Date().toISOString().split('T')[0], 'draft');

    const planId = result.lastInsertRowid;

    // Auto-generate menu if days provided
    if (days && days.length > 0) {
      const menu = generateMenu(days);
      const insertItem = db.prepare(
        'INSERT INTO meal_plan_items (meal_plan_id, day_of_week, recipe_id) VALUES (?, ?, ?)'
      );

      for (const [day, recipe] of Object.entries(menu)) {
        insertItem.run(planId, day, recipe.id);
      }
    }

    const plan = getPlanWithItems(planId);
    res.json(plan);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/meal-plans/:id - Get meal plan with recipes
router.get('/:id', (req, res) => {
  try {
    const plan = getPlanWithItems(req.params.id);
    if (!plan) return res.status(404).json({ error: 'Meal plan not found' });
    res.json(plan);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/meal-plans/:id/generate - Regenerate all recipes
router.post('/:id/generate', (req, res) => {
  try {
    const plan = db.prepare('SELECT * FROM meal_plans WHERE id = ?').get(req.params.id);
    if (!plan) return res.status(404).json({ error: 'Meal plan not found' });
    if (plan.status !== 'draft') return res.status(400).json({ error: 'Can only regenerate draft plans' });

    const { days } = req.body;
    if (!days || days.length === 0) return res.status(400).json({ error: 'No days specified' });

    // Remove old items
    db.prepare('DELETE FROM meal_plan_items WHERE meal_plan_id = ?').run(plan.id);

    // Generate new menu
    const menu = generateMenu(days);
    const insertItem = db.prepare(
      'INSERT INTO meal_plan_items (meal_plan_id, day_of_week, recipe_id) VALUES (?, ?, ?)'
    );

    for (const [day, recipe] of Object.entries(menu)) {
      insertItem.run(plan.id, day, recipe.id);
    }

    res.json(getPlanWithItems(plan.id));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/meal-plans/:id/days/:day - Assign a specific recipe to a day
router.put('/:id/days/:day', (req, res) => {
  try {
    const { recipe_id } = req.body;
    const { id, day } = req.params;

    const plan = db.prepare('SELECT * FROM meal_plans WHERE id = ?').get(id);
    if (!plan) return res.status(404).json({ error: 'Meal plan not found' });
    if (plan.status !== 'draft') return res.status(400).json({ error: 'Can only modify draft plans' });

    // Remove existing item for this day
    db.prepare('DELETE FROM meal_plan_items WHERE meal_plan_id = ? AND day_of_week = ?').run(id, day);

    if (recipe_id) {
      db.prepare('INSERT INTO meal_plan_items (meal_plan_id, day_of_week, recipe_id) VALUES (?, ?, ?)').run(id, day, recipe_id);
    }

    res.json(getPlanWithItems(id));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/meal-plans/:id/swap/:day - Swap a day's recipe for a random alternative
router.post('/:id/swap/:day', (req, res) => {
  try {
    const { id, day } = req.params;

    const plan = db.prepare('SELECT * FROM meal_plans WHERE id = ?').get(id);
    if (!plan) return res.status(404).json({ error: 'Meal plan not found' });
    if (plan.status !== 'draft') return res.status(400).json({ error: 'Can only modify draft plans' });

    const currentItem = db.prepare(
      'SELECT recipe_id FROM meal_plan_items WHERE meal_plan_id = ? AND day_of_week = ?'
    ).get(id, day);

    const usedIds = db.prepare(
      'SELECT recipe_id FROM meal_plan_items WHERE meal_plan_id = ?'
    ).all(id).map(r => r.recipe_id);

    const newRecipe = getRandomAlternative(currentItem?.recipe_id, usedIds, day, parseInt(id));

    db.prepare('DELETE FROM meal_plan_items WHERE meal_plan_id = ? AND day_of_week = ?').run(id, day);
    db.prepare('INSERT INTO meal_plan_items (meal_plan_id, day_of_week, recipe_id) VALUES (?, ?, ?)').run(id, day, newRecipe.id);

    res.json(getPlanWithItems(id));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/meal-plans/:id/approve - Approve the meal plan
router.put('/:id/approve', (req, res) => {
  try {
    const plan = db.prepare('SELECT * FROM meal_plans WHERE id = ?').get(req.params.id);
    if (!plan) return res.status(404).json({ error: 'Meal plan not found' });
    if (plan.status !== 'draft') return res.status(400).json({ error: 'Plan already approved' });

    db.prepare("UPDATE meal_plans SET status = 'approved', approved_at = CURRENT_TIMESTAMP WHERE id = ?").run(plan.id);

    // Generate shopping list
    generateShoppingList(plan.id);

    res.json(getPlanWithItems(plan.id));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/meal-plans/:id - Delete a meal plan
router.delete('/:id', (req, res) => {
  try {
    db.prepare('DELETE FROM meal_plans WHERE id = ?').run(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

function getPlanWithItems(planId) {
  const plan = db.prepare('SELECT * FROM meal_plans WHERE id = ?').get(planId);
  if (!plan) return null;

  const items = db.prepare(`
    SELECT mpi.day_of_week, mpi.recipe_id, r.name, r.image_path, r.total_time, r.rating, r.servings, r.prep_time, r.cook_time
    FROM meal_plan_items mpi
    JOIN recipes r ON r.id = mpi.recipe_id
    WHERE mpi.meal_plan_id = ?
  `).all(planId);

  return { ...plan, items };
}

function generateShoppingList(planId) {
  const items = db.prepare(`
    SELECT r.name as recipe_name, r.ingredients
    FROM meal_plan_items mpi
    JOIN recipes r ON r.id = mpi.recipe_id
    WHERE mpi.meal_plan_id = ?
  `).all(planId);

  const allParsed = [];
  for (const item of items) {
    const lines = item.ingredients.split('\n');
    for (const line of lines) {
      const parsed = parseIngredient(line, item.recipe_name);
      if (parsed) allParsed.push(parsed);
    }
  }

  const consolidated = consolidateIngredients(allParsed);

  // Delete existing shopping list for this plan
  db.prepare('DELETE FROM shopping_lists WHERE meal_plan_id = ?').run(planId);

  db.prepare('INSERT INTO shopping_lists (meal_plan_id, items) VALUES (?, ?)').run(
    planId,
    JSON.stringify(consolidated)
  );
}

module.exports = router;
