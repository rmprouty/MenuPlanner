const { db } = require('../db');

// ── Protein classification ──────────────────────────────────────────────────

const PROTEIN_TYPES = {
  chicken:  ['chicken', 'poultry'],
  beef:     ['beef', 'steak', 'brisket', 'short rib', 'chuck', 'sirloin', 'filet mignon', 'ground beef', 'meatball', 'meatloaf', 'burger'],
  pork:     ['pork', 'bacon', 'ham', 'prosciutto', 'pancetta', 'chorizo', 'sausage', 'bratwurst', 'pork chop', 'pork loin', 'pulled pork', 'carnitas'],
  lamb:     ['lamb'],
  turkey:   ['turkey'],
  fish:     ['fish', 'salmon', 'tuna', 'cod', 'halibut', 'tilapia', 'trout', 'catfish', 'flounder', 'mahi', 'swordfish', 'snapper', 'bass', 'anchov'],
  seafood:  ['shrimp', 'prawn', 'crab', 'lobster', 'scallop', 'mussel', 'clam', 'oyster', 'calamari', 'squid', 'octopus'],
  duck:     ['duck'],
};

// Category names that map directly to a protein type
const CATEGORY_TO_PROTEIN = {
  'chicken': 'chicken', 'beef': 'beef', 'pork': 'pork', 'lamb': 'lamb',
  'turkey': 'turkey', 'fish': 'fish', 'seafood': 'seafood', 'duck': 'duck',
  'sausages': 'pork', 'meat': 'beef',
};

/**
 * Detect the primary protein in a recipe.
 * Returns a protein type string (e.g. "chicken") or null if no protein found.
 */
function detectProtein(recipe) {
  // 1. Check categories first — most reliable signal
  if (recipe.categories) {
    try {
      const cats = typeof recipe.categories === 'string' ? JSON.parse(recipe.categories) : recipe.categories;
      if (Array.isArray(cats)) {
        for (const cat of cats) {
          const key = cat.toLowerCase().trim();
          if (CATEGORY_TO_PROTEIN[key]) return CATEGORY_TO_PROTEIN[key];
        }
      }
    } catch {}
  }

  // 2. Check recipe name
  const nameLower = (recipe.name || '').toLowerCase();
  for (const [proteinType, keywords] of Object.entries(PROTEIN_TYPES)) {
    for (const kw of keywords) {
      if (nameLower.includes(kw)) return proteinType;
    }
  }

  // 3. Check ingredients for prominent proteins (first few lines are usually the main ones)
  if (recipe.ingredients) {
    const ingredientLines = recipe.ingredients.split('\n').slice(0, 8);
    const ingredientText = ingredientLines.join(' ').toLowerCase();
    for (const [proteinType, keywords] of Object.entries(PROTEIN_TYPES)) {
      for (const kw of keywords) {
        if (ingredientText.includes(kw)) return proteinType;
      }
    }
  }

  return null;
}

// ── Pasta / Soup detection ──────────────────────────────────────────────────

const PASTA_KEYWORDS = ['pasta', 'spaghetti', 'penne', 'fettuccine', 'linguine', 'rigatoni',
  'lasagna', 'macaroni', 'mac and cheese', 'mac & cheese', 'noodle', 'ravioli', 'gnocchi',
  'orzo', 'tortellini', 'carbonara', 'bolognese', 'alfredo', 'cacio e pepe', 'lo mein', 'pad thai',
  'ramen', 'udon', 'pho'];

const SOUP_KEYWORDS = ['soup', 'stew', 'chili', 'chowder', 'bisque', 'gumbo', 'minestrone',
  'gazpacho', 'pozole', 'posole', 'congee', 'pho', 'broth', 'consomme'];

function isPasta(recipe) {
  const text = `${recipe.name || ''} ${recipe.categories || ''}`.toLowerCase();
  return PASTA_KEYWORDS.some(kw => text.includes(kw));
}

function isSoup(recipe) {
  const text = `${recipe.name || ''} ${recipe.categories || ''}`.toLowerCase();
  return SOUP_KEYWORDS.some(kw => text.includes(kw));
}

/**
 * Returns true if the recipe is exempt from the protein requirement
 * (i.e., it's a pasta dish or a soup/stew).
 */
function isProteinExempt(recipe) {
  return isPasta(recipe) || isSoup(recipe);
}

// ── Time parsing ────────────────────────────────────────────────────────────

/**
 * Parse a free-text time string into total minutes.
 * Handles: "30 minutes", "1 hr 15 min", "0:45", "45 mins", etc.
 * Returns null if unparseable.
 */
function parseTimeToMinutes(timeStr) {
  if (!timeStr || typeof timeStr !== 'string') return null;

  const s = timeStr.trim().toLowerCase();
  if (!s || s === '0') return null;

  // Pattern 1: H:MM or HH:MM
  const colonMatch = s.match(/^(\d+):(\d{2})$/);
  if (colonMatch) {
    return parseInt(colonMatch[1]) * 60 + parseInt(colonMatch[2]);
  }

  let totalMinutes = 0;
  let matched = false;

  // Pattern 2: hours
  const hrMatch = s.match(/(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)\b/);
  if (hrMatch) {
    totalMinutes += parseFloat(hrMatch[1]) * 60;
    matched = true;
  }

  // Pattern 3: minutes
  const minMatch = s.match(/(\d+(?:\.\d+)?)\s*(?:minutes?|mins?|m)\b/);
  if (minMatch) {
    totalMinutes += parseFloat(minMatch[1]);
    matched = true;
  }

  if (matched) return Math.round(totalMinutes);

  // Pattern 4: bare number — assume minutes if ≤ 300, otherwise ignore
  const bareMatch = s.match(/^(\d+)$/);
  if (bareMatch) {
    const n = parseInt(bareMatch[1]);
    if (n > 0 && n <= 300) return n;
  }

  return null;
}

/**
 * Get the effective prep/cook time in minutes for a recipe.
 * Uses prep_time first; falls back to total_time.
 */
function getEffectiveTimeMinutes(recipe) {
  // Try prep_time first
  let mins = parseTimeToMinutes(recipe.prep_time);
  if (mins !== null) return mins;

  // Fall back to total_time
  mins = parseTimeToMinutes(recipe.total_time);
  return mins;
}

// ── Weeknight / Weekend classification ──────────────────────────────────────

const WEEKEND_DAYS = new Set(['Saturday', 'Sunday']);

function isWeeknight(day) {
  return !WEEKEND_DAYS.has(day);
}

// ── Menu generation ─────────────────────────────────────────────────────────

const MAX_WEEKNIGHT_MINUTES = 60;

/**
 * Enrich a recipe row with computed metadata for menu planning.
 */
function enrichRecipe(recipe) {
  return {
    ...recipe,
    _protein: detectProtein(recipe),
    _proteinExempt: isProteinExempt(recipe),
    _timeMinutes: getEffectiveTimeMinutes(recipe),
  };
}

/**
 * Randomly select recipes for the given days, respecting:
 *   1. No repeated proteins within the same week.
 *   2. Every dinner has a protein UNLESS it's a pasta dish or a soup/stew.
 *   3. Weeknight meals (Mon–Fri) must have prep time under 1 hour
 *      (if time data is available).
 *   4. Weekend meals have no time restriction.
 *   5. No repeated recipes within the same week.
 */
function generateMenu(days, excludeIds = []) {
  const allRaw = db.prepare(
    'SELECT id, name, image_path, total_time, rating, categories, ingredients, prep_time, cook_time FROM recipes'
  ).all();

  if (allRaw.length === 0) {
    throw new Error('No recipes in library. Import recipes first.');
  }

  const allRecipes = allRaw
    .filter(r => !excludeIds.includes(r.id))
    .map(enrichRecipe);

  // Shuffle pool for randomness
  shuffleArray(allRecipes);

  // Separate weeknight and weekend days, preserving the original order
  const orderedDays = [...days];

  const assignments = {};
  const usedRecipeIds = new Set();
  const usedProteins = new Set();

  // Plan weeknights first (more constrained), then weekends
  const weeknightDays = orderedDays.filter(isWeeknight);
  const weekendDays = orderedDays.filter(d => !isWeeknight(d));

  // Plan weeknights
  for (const day of weeknightDays) {
    const recipe = pickRecipe(allRecipes, {
      usedRecipeIds,
      usedProteins,
      maxTimeMinutes: MAX_WEEKNIGHT_MINUTES,
      requireProtein: true,
    });
    if (recipe) {
      assignments[day] = recipe;
      usedRecipeIds.add(recipe.id);
      if (recipe._protein) usedProteins.add(recipe._protein);
    }
  }

  // Plan weekends (no time restriction, but still respect protein variety)
  for (const day of weekendDays) {
    const recipe = pickRecipe(allRecipes, {
      usedRecipeIds,
      usedProteins,
      maxTimeMinutes: null, // no limit
      requireProtein: true,
    });
    if (recipe) {
      assignments[day] = recipe;
      usedRecipeIds.add(recipe.id);
      if (recipe._protein) usedProteins.add(recipe._protein);
    }
  }

  return assignments;
}

/**
 * Pick a single recipe that satisfies the given constraints.
 *
 * Constraints:
 *   - Must not already be used (usedRecipeIds)
 *   - Must not repeat a protein already used (usedProteins) — unless protein-exempt
 *   - If requireProtein: must have a protein OR be protein-exempt (pasta/soup)
 *   - If maxTimeMinutes: recipe's effective time must be ≤ limit (recipes without
 *     parseable time data are allowed through, giving them the benefit of the doubt)
 *
 * Falls back through progressively looser constraints if nothing matches.
 */
function pickRecipe(pool, { usedRecipeIds, usedProteins, maxTimeMinutes, requireProtein }) {
  // Tier 1: All constraints satisfied
  let candidates = pool.filter(r => {
    if (usedRecipeIds.has(r.id)) return false;
    if (!meetsProteinRule(r, usedProteins, requireProtein)) return false;
    if (!meetsTimeRule(r, maxTimeMinutes)) return false;
    return true;
  });
  if (candidates.length > 0) return candidates[0];

  // Tier 2: Relax protein-variety rule (allow duplicate protein types)
  candidates = pool.filter(r => {
    if (usedRecipeIds.has(r.id)) return false;
    if (requireProtein && !r._protein && !r._proteinExempt) return false;
    if (!meetsTimeRule(r, maxTimeMinutes)) return false;
    return true;
  });
  if (candidates.length > 0) return candidates[0];

  // Tier 3: Relax time rule too
  candidates = pool.filter(r => {
    if (usedRecipeIds.has(r.id)) return false;
    return true;
  });
  if (candidates.length > 0) return candidates[0];

  // Tier 4: Allow repeats (very small library)
  return pool[0] || null;
}

function meetsProteinRule(recipe, usedProteins, requireProtein) {
  if (recipe._proteinExempt) return true; // pasta/soup always OK
  if (!requireProtein) return true;
  if (!recipe._protein) return false; // no protein detected and not exempt → fail
  if (usedProteins.has(recipe._protein)) return false; // protein already used this week
  return true;
}

function meetsTimeRule(recipe, maxTimeMinutes) {
  if (maxTimeMinutes == null) return true; // no limit
  if (recipe._timeMinutes == null) return true; // no time data → benefit of the doubt
  return recipe._timeMinutes <= maxTimeMinutes;
}

// ── Swap ────────────────────────────────────────────────────────────────────

/**
 * Get a random recipe that's different from the current one,
 * respecting the protein/time constraints of the plan.
 *
 * @param {string} currentRecipeId - The recipe being replaced
 * @param {string[]} usedIds - All recipe IDs currently in the plan
 * @param {string} day - The day of week (to determine weeknight vs weekend)
 * @param {number} planId - The meal plan ID (to look up sibling protein types)
 */
function getRandomAlternative(currentRecipeId, usedIds = [], day = null, planId = null) {
  const allRaw = db.prepare(
    'SELECT id, name, image_path, total_time, rating, categories, ingredients, prep_time, cook_time FROM recipes'
  ).all();

  const allRecipes = allRaw.map(enrichRecipe);
  shuffleArray(allRecipes);

  // Determine which proteins are already used by OTHER days in this plan
  const usedProteins = new Set();
  if (planId) {
    const siblingItems = db.prepare(`
      SELECT r.name, r.categories, r.ingredients
      FROM meal_plan_items mpi
      JOIN recipes r ON r.id = mpi.recipe_id
      WHERE mpi.meal_plan_id = ? AND mpi.recipe_id != ?
    `).all(planId, currentRecipeId || '');

    for (const item of siblingItems) {
      const protein = detectProtein(item);
      if (protein) usedProteins.add(protein);
    }
  }

  const weeknight = day ? isWeeknight(day) : false;
  const maxTime = weeknight ? MAX_WEEKNIGHT_MINUTES : null;

  const usedSet = new Set(usedIds);

  // Tier 1: All constraints
  let candidates = allRecipes.filter(r => {
    if (r.id === currentRecipeId) return false;
    if (usedSet.has(r.id)) return false;
    if (!meetsProteinRule(r, usedProteins, true)) return false;
    if (!meetsTimeRule(r, maxTime)) return false;
    return true;
  });
  if (candidates.length > 0) return candidates[0];

  // Tier 2: Relax protein variety
  candidates = allRecipes.filter(r => {
    if (r.id === currentRecipeId) return false;
    if (usedSet.has(r.id)) return false;
    if (!meetsTimeRule(r, maxTime)) return false;
    return true;
  });
  if (candidates.length > 0) return candidates[0];

  // Tier 3: Anything different
  candidates = allRecipes.filter(r => r.id !== currentRecipeId);
  if (candidates.length > 0) return candidates[0];

  return allRecipes[0];
}

// ── Helpers ─────────────────────────────────────────────────────────────────

function shuffleArray(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

module.exports = {
  generateMenu,
  getRandomAlternative,
  // Exported for testing / debugging
  detectProtein,
  isPasta,
  isSoup,
  isProteinExempt,
  parseTimeToMinutes,
  getEffectiveTimeMinutes,
  enrichRecipe,
};
