const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { db } = require('../db');
const { scanAndImport, importPaprikaFile, importHtmlRecipe } = require('../services/paprikaImporter');

const router = express.Router();
const upload = multer({ dest: path.join(__dirname, '..', 'data', 'uploads') });

// POST /api/recipes/import/scan - Scan My Recipes directory and import
router.post('/import/scan', (req, res) => {
  try {
    const results = scanAndImport();
    res.json({ success: true, ...results });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/recipes/import - Upload and import files
router.post('/import', upload.array('files'), (req, res) => {
  try {
    let imported = 0;
    let errors = [];

    for (const file of req.files || []) {
      try {
        if (file.originalname.endsWith('.paprikarecipes') || file.originalname.endsWith('.paprikarecipe')) {
          imported += importPaprikaFile(file.path);
        } else if (file.originalname.endsWith('.html')) {
          const result = importHtmlRecipe(file.path);
          if (result) imported++;
        }
      } catch (err) {
        errors.push({ file: file.originalname, error: err.message });
      } finally {
        // Clean up uploaded file
        fs.unlinkSync(file.path);
      }
    }

    res.json({ success: true, imported, errors });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/recipes - List all recipes
router.get('/', (req, res) => {
  try {
    const { search, category, sort, rating, difficulty } = req.query;

    let sql = 'SELECT id, name, image_path, total_time, rating, categories, difficulty, servings, prep_time, cook_time FROM recipes WHERE 1=1';
    const params = [];

    if (search) {
      sql += ' AND name LIKE ?';
      params.push(`%${search}%`);
    }

    if (category) {
      sql += ' AND categories LIKE ?';
      params.push(`%${category}%`);
    }

    if (rating) {
      sql += ' AND rating >= ?';
      params.push(parseFloat(rating));
    }

    if (difficulty) {
      sql += ' AND difficulty = ?';
      params.push(difficulty);
    }

    switch (sort) {
      case 'name_asc': sql += ' ORDER BY name ASC'; break;
      case 'name_desc': sql += ' ORDER BY name DESC'; break;
      case 'rating': sql += ' ORDER BY rating DESC NULLS LAST'; break;
      case 'time': sql += ' ORDER BY total_time ASC NULLS LAST'; break;
      case 'recent': sql += ' ORDER BY imported_at DESC'; break;
      default: sql += ' ORDER BY name ASC';
    }

    const recipes = db.prepare(sql).all(...params);
    res.json(recipes);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/recipes/categories - Get all unique categories
router.get('/categories', (req, res) => {
  try {
    const rows = db.prepare('SELECT DISTINCT categories FROM recipes WHERE categories IS NOT NULL').all();
    const categories = new Set();
    for (const row of rows) {
      try {
        const cats = JSON.parse(row.categories);
        if (Array.isArray(cats)) cats.forEach(c => categories.add(c));
      } catch {}
    }
    res.json([...categories].sort());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/recipes/:id - Get full recipe detail
router.get('/:id', (req, res) => {
  try {
    const recipe = db.prepare('SELECT * FROM recipes WHERE id = ?').get(req.params.id);
    if (!recipe) return res.status(404).json({ error: 'Recipe not found' });
    res.json(recipe);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/recipes/:id - Delete a recipe
router.delete('/:id', (req, res) => {
  try {
    const result = db.prepare('DELETE FROM recipes WHERE id = ?').run(req.params.id);
    if (result.changes === 0) return res.status(404).json({ error: 'Recipe not found' });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
