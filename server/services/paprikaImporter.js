const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const cheerio = require('cheerio');
const { v4: uuidv4 } = require('uuid');
const { db, IMAGES_DIR } = require('../db');

const RECIPE_SOURCE_DIR = path.join(__dirname, '..', '..', 'My Recipes');

/**
 * Import all recipes from the My Recipes directory.
 * Supports both Paprika export formats (.paprikarecipes, .paprikarecipe)
 * and HTML exports from Paprika.
 */
function scanAndImport() {
  const recipesDir = path.join(RECIPE_SOURCE_DIR, 'Recipes');
  const results = { imported: 0, updated: 0, errors: [] };

  // Try Paprika binary formats first
  const paprikaFiles = findPaprikaFiles(RECIPE_SOURCE_DIR);
  for (const file of paprikaFiles) {
    try {
      const count = importPaprikaFile(file);
      results.imported += count;
    } catch (err) {
      results.errors.push({ file, error: err.message });
    }
  }

  // Import HTML exports
  if (fs.existsSync(recipesDir)) {
    const htmlFiles = fs.readdirSync(recipesDir).filter(f => f.endsWith('.html'));
    for (const htmlFile of htmlFiles) {
      try {
        const filePath = path.join(recipesDir, htmlFile);
        const result = importHtmlRecipe(filePath);
        if (result === 'updated') results.updated++;
        else if (result === 'imported') results.imported++;
      } catch (err) {
        results.errors.push({ file: htmlFile, error: err.message });
      }
    }
  }

  return results;
}

/**
 * Find all .paprikarecipes and .paprikarecipe files in a directory.
 */
function findPaprikaFiles(dir) {
  const files = [];
  if (!fs.existsSync(dir)) return files;
  for (const entry of fs.readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (entry.endsWith('.paprikarecipes') || entry.endsWith('.paprikarecipe')) {
      files.push(full);
    }
  }
  return files;
}

/**
 * Import a .paprikarecipes or .paprikarecipe file.
 */
function importPaprikaFile(filePath) {
  const raw = fs.readFileSync(filePath);
  const decompressed = zlib.gunzipSync(raw);

  if (filePath.endsWith('.paprikarecipes')) {
    // Archive containing multiple .paprikarecipe files
    // The archive is a zip-like format — each entry is gzipped JSON
    // For simplicity, try parsing as JSON array first
    try {
      const recipes = JSON.parse(decompressed.toString('utf-8'));
      if (Array.isArray(recipes)) {
        recipes.forEach(r => upsertRecipeFromJson(r));
        return recipes.length;
      }
    } catch {
      // Not a plain JSON array — might be multiple concatenated gzip streams
    }
    upsertRecipeFromJson(JSON.parse(decompressed.toString('utf-8')));
    return 1;
  } else {
    // Single .paprikarecipe
    const recipe = JSON.parse(decompressed.toString('utf-8'));
    upsertRecipeFromJson(recipe);
    return 1;
  }
}

/**
 * Upsert a recipe from Paprika JSON format.
 */
function upsertRecipeFromJson(data) {
  let imagePath = null;

  // Decode base64 photo if present
  if (data.photo_data) {
    const ext = 'jpg';
    const filename = `${data.uid || uuidv4()}.${ext}`;
    const imgPath = path.join(IMAGES_DIR, filename);
    fs.writeFileSync(imgPath, Buffer.from(data.photo_data, 'base64'));
    imagePath = filename;
  }

  const stmt = db.prepare(`
    INSERT INTO recipes (id, name, ingredients, directions, image_path, prep_time, cook_time, total_time, servings, categories, source, source_url, notes, rating, difficulty)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name=excluded.name, ingredients=excluded.ingredients, directions=excluded.directions,
      image_path=COALESCE(excluded.image_path, recipes.image_path),
      prep_time=excluded.prep_time, cook_time=excluded.cook_time, total_time=excluded.total_time,
      servings=excluded.servings, categories=excluded.categories, source=excluded.source,
      source_url=excluded.source_url, notes=excluded.notes, rating=excluded.rating,
      difficulty=excluded.difficulty, imported_at=CURRENT_TIMESTAMP
  `);

  stmt.run(
    data.uid || uuidv4(),
    data.name,
    data.ingredients || '',
    data.directions || '',
    imagePath,
    data.prep_time || null,
    data.cook_time || null,
    data.total_time || null,
    data.servings || null,
    data.categories ? JSON.stringify(data.categories) : null,
    data.source || null,
    data.source_url || null,
    data.notes || null,
    data.rating || null,
    data.difficulty || null
  );
}

/**
 * Import a recipe from an HTML file exported by Paprika.
 */
function importHtmlRecipe(filePath) {
  const html = fs.readFileSync(filePath, 'utf-8');
  const $ = cheerio.load(html);

  const name = $('h1[itemprop="name"]').text().trim();
  if (!name) return null;

  // Use filename (without extension) as a stable ID base, hashed to create a UUID-like ID
  const basename = path.basename(filePath, '.html');
  const id = generateIdFromName(basename);

  // Parse ingredients
  const ingredients = [];
  $('p[itemprop="recipeIngredient"]').each((_, el) => {
    ingredients.push($(el).text().trim());
  });

  // Parse directions
  const directions = [];
  $('div[itemprop="recipeInstructions"] p.line').each((_, el) => {
    directions.push($(el).text().trim());
  });

  // Parse metadata
  const categories = $('p[itemprop="recipeCategory"]').text().trim();
  const ratingStr = $('p[itemprop="aggregateRating"]').attr('value');
  const rating = ratingStr ? parseFloat(ratingStr) : null;
  const prepTime = $('span[itemprop="prepTime"]').text().trim() || null;
  const cookTime = $('span[itemprop="cookTime"]').text().trim() || null;
  const totalTime = $('span[itemprop="totalTime"]').text().trim() || null;
  const difficulty = $('span[itemprop="difficulty"]').text().trim() || null;
  const servings = $('span[itemprop="recipeYield"]').text().trim() || null;
  const source = $('span[itemprop="author"]').text().trim() || null;
  const sourceUrl = $('a[itemprop="url"]').attr('href') || null;
  const notes = $('div[itemprop="comment"]').text().trim() || null;

  // Handle image
  let imagePath = null;
  const imgSrc = $('img[itemprop="image"]').attr('src');
  if (imgSrc) {
    const recipesDir = path.dirname(filePath);
    const srcImagePath = path.join(recipesDir, imgSrc);
    if (fs.existsSync(srcImagePath)) {
      const ext = path.extname(srcImagePath) || '.jpg';
      const filename = `${id}${ext}`;
      const destPath = path.join(IMAGES_DIR, filename);
      if (!fs.existsSync(destPath)) {
        fs.copyFileSync(srcImagePath, destPath);
      }
      imagePath = filename;
    }
  }

  // Check if recipe exists
  const existing = db.prepare('SELECT id FROM recipes WHERE id = ?').get(id);

  const stmt = db.prepare(`
    INSERT INTO recipes (id, name, ingredients, directions, image_path, prep_time, cook_time, total_time, servings, categories, source, source_url, notes, rating, difficulty)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name=excluded.name, ingredients=excluded.ingredients, directions=excluded.directions,
      image_path=COALESCE(excluded.image_path, recipes.image_path),
      prep_time=excluded.prep_time, cook_time=excluded.cook_time, total_time=excluded.total_time,
      servings=excluded.servings, categories=excluded.categories, source=excluded.source,
      source_url=excluded.source_url, notes=excluded.notes, rating=excluded.rating,
      difficulty=excluded.difficulty, imported_at=CURRENT_TIMESTAMP
  `);

  const categoriesJson = categories ? JSON.stringify(categories.split(',').map(c => c.trim()).filter(Boolean)) : null;

  stmt.run(
    id,
    name,
    ingredients.join('\n'),
    directions.join('\n'),
    imagePath,
    prepTime,
    cookTime,
    totalTime,
    servings,
    categoriesJson,
    source,
    sourceUrl,
    notes,
    rating,
    difficulty
  );

  return existing ? 'updated' : 'imported';
}

/**
 * Generate a deterministic ID from a recipe name/filename.
 */
function generateIdFromName(name) {
  // Simple hash to create a stable identifier
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    const char = name.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32bit integer
  }
  // Convert to positive hex string and pad
  const hex = Math.abs(hash).toString(16).padStart(8, '0');
  return `html-${hex}-${name.length}`;
}

module.exports = { scanAndImport, importPaprikaFile, importHtmlRecipe, RECIPE_SOURCE_DIR };
