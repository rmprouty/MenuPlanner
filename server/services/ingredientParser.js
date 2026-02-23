/**
 * Ingredient parsing and consolidation for shopping lists.
 */

const UNIT_MAP = {
  'tbsp': 'tablespoon', 'tbsps': 'tablespoon', 'tablespoons': 'tablespoon', 'tablespoon': 'tablespoon',
  'tsp': 'teaspoon', 'tsps': 'teaspoon', 'teaspoons': 'teaspoon', 'teaspoon': 'teaspoon',
  'c': 'cup', 'cups': 'cup', 'cup': 'cup',
  'oz': 'ounce', 'ounces': 'ounce', 'ounce': 'ounce',
  'lb': 'pound', 'lbs': 'pound', 'pounds': 'pound', 'pound': 'pound',
  'cloves': 'clove', 'clove': 'clove',
  'cans': 'can', 'can': 'can',
  'pkg': 'package', 'pkgs': 'package', 'packages': 'package', 'package': 'package',
  'pt': 'pint', 'pint': 'pint', 'pints': 'pint',
  'qt': 'quart', 'quart': 'quart', 'quarts': 'quart',
  'gal': 'gallon', 'gallon': 'gallon', 'gallons': 'gallon',
  'ml': 'ml', 'milliliter': 'ml', 'milliliters': 'ml',
  'l': 'liter', 'liter': 'liter', 'liters': 'liter',
  'g': 'gram', 'gram': 'gram', 'grams': 'gram',
  'kg': 'kilogram', 'kilogram': 'kilogram', 'kilograms': 'kilogram',
  'pinch': 'pinch', 'pinches': 'pinch',
  'dash': 'dash', 'dashes': 'dash',
  'bunch': 'bunch', 'bunches': 'bunch',
  'head': 'head', 'heads': 'head',
  'slice': 'slice', 'slices': 'slice',
  'piece': 'piece', 'pieces': 'piece',
  'stick': 'stick', 'sticks': 'stick',
  'sprig': 'sprig', 'sprigs': 'sprig',
  'large': 'large', 'medium': 'medium', 'small': 'small',
};

const UNICODE_FRACTIONS = {
  '½': 0.5, '⅓': 1/3, '⅔': 2/3, '¼': 0.25, '¾': 0.75,
  '⅛': 0.125, '⅜': 0.375, '⅝': 0.625, '⅞': 0.875,
  '⅕': 0.2, '⅖': 0.4, '⅗': 0.6, '⅘': 0.8, '⅙': 1/6, '⅚': 5/6,
};

const PREP_WORDS = new Set([
  'chopped', 'diced', 'minced', 'sliced', 'crushed', 'grated', 'shredded',
  'julienned', 'cubed', 'halved', 'quartered', 'peeled', 'seeded', 'deveined',
  'trimmed', 'torn', 'crumbled', 'melted', 'softened', 'room temperature',
  'divided', 'packed', 'sifted', 'drained', 'rinsed', 'thawed', 'frozen',
  'cooked', 'uncooked', 'raw', 'fresh', 'dried', 'ground', 'whole',
  'thinly sliced', 'finely chopped', 'finely diced', 'finely minced',
  'roughly chopped', 'coarsely chopped', 'cut into', 'beaten', 'whisked',
]);

const CATEGORY_KEYWORDS = {
  'Produce': [
    'lettuce', 'tomato', 'tomatoes', 'onion', 'onions', 'garlic', 'lemon', 'lemons',
    'lime', 'limes', 'orange', 'herbs', 'basil', 'cilantro', 'parsley', 'avocado',
    'avocados', 'potato', 'potatoes', 'carrot', 'carrots', 'celery', 'bell pepper',
    'peppers', 'mushroom', 'mushrooms', 'spinach', 'kale', 'arugula', 'cucumber',
    'zucchini', 'squash', 'broccoli', 'cauliflower', 'cabbage', 'corn', 'peas',
    'green beans', 'asparagus', 'eggplant', 'beet', 'beets', 'radish', 'turnip',
    'sweet potato', 'ginger', 'jalapeño', 'jalapeno', 'serrano', 'scallion',
    'scallions', 'green onion', 'shallot', 'shallots', 'chive', 'chives', 'dill',
    'mint', 'rosemary', 'thyme', 'sage', 'tarragon', 'apple', 'apples', 'banana',
    'berry', 'berries', 'blueberry', 'strawberry', 'raspberry', 'grape', 'grapes',
    'mango', 'pineapple', 'peach', 'pear', 'melon', 'watermelon', 'romaine',
    'lettuce', 'fennel', 'leek', 'leeks', 'bok choy', 'brussels sprout', 'artichoke',
  ],
  'Meat & Seafood': [
    'chicken', 'beef', 'pork', 'salmon', 'shrimp', 'ground', 'steak', 'sausage',
    'turkey', 'lamb', 'bacon', 'ham', 'prosciutto', 'pancetta', 'fish', 'cod',
    'halibut', 'tuna', 'tilapia', 'crab', 'lobster', 'scallop', 'scallops',
    'mussels', 'clams', 'anchovy', 'anchovies', 'flounder', 'mahi', 'catfish',
    'trout', 'brisket', 'ribs', 'tenderloin', 'chuck', 'sirloin', 'filet',
    'drumstick', 'thigh', 'breast', 'wing', 'chorizo', 'pepperoni', 'salami',
  ],
  'Dairy & Eggs': [
    'milk', 'cheese', 'butter', 'cream', 'yogurt', 'egg', 'eggs', 'sour cream',
    'cream cheese', 'mozzarella', 'parmesan', 'cheddar', 'ricotta', 'feta',
    'goat cheese', 'gruyere', 'brie', 'mascarpone', 'cottage cheese',
    'half-and-half', 'half and half', 'heavy cream', 'whipping cream',
    'buttermilk', 'ghee', 'crème', 'creme fraiche',
  ],
  'Bakery & Bread': [
    'bread', 'rolls', 'tortillas', 'pita', 'baguette', 'bun', 'buns', 'croissant',
    'naan', 'flatbread', 'english muffin', 'bagel', 'ciabatta', 'sourdough',
    'croutons', 'breadcrumbs', 'panko', 'pizza dough', 'pie crust', 'puff pastry',
    'phyllo', 'wonton wrappers',
  ],
  'Pantry & Dry Goods': [
    'flour', 'sugar', 'rice', 'pasta', 'beans', 'lentils', 'oats', 'cereal',
    'quinoa', 'couscous', 'noodles', 'spaghetti', 'penne', 'fettuccine',
    'macaroni', 'orzo', 'cornstarch', 'baking soda', 'baking powder',
    'yeast', 'brown sugar', 'powdered sugar', 'confectioners', 'honey',
    'maple syrup', 'molasses', 'corn syrup', 'vanilla extract', 'vanilla',
    'chocolate chips', 'cocoa', 'cornmeal', 'breadcrumb', 'panko',
    'almond flour', 'coconut flour', 'nuts', 'almonds', 'walnuts', 'pecans',
    'cashews', 'peanuts', 'pine nuts', 'sesame seeds', 'sunflower seeds',
    'raisins', 'dried cranberries', 'peanut butter', 'almond butter',
    'tahini', 'coconut', 'shredded coconut',
  ],
  'Canned & Jarred': [
    'canned', 'tomato sauce', 'tomato paste', 'broth', 'stock', 'salsa',
    'coconut milk', 'diced tomatoes', 'crushed tomatoes', 'whole tomatoes',
    'marinara', 'enchilada sauce', 'chipotle', 'adobo', 'artichoke hearts',
    'olives', 'capers', 'pickles', 'roasted peppers', 'sun-dried tomatoes',
    'beans', 'chickpeas', 'black beans', 'kidney beans', 'white beans',
    'pinto beans', 'refried beans', 'jam', 'jelly', 'preserves',
  ],
  'Oils & Condiments': [
    'olive oil', 'vegetable oil', 'canola oil', 'sesame oil', 'coconut oil',
    'avocado oil', 'vinegar', 'balsamic', 'red wine vinegar', 'apple cider vinegar',
    'rice vinegar', 'soy sauce', 'tamari', 'fish sauce', 'worcestershire',
    'mustard', 'ketchup', 'mayo', 'mayonnaise', 'hot sauce', 'sriracha',
    'tabasco', 'barbecue sauce', 'hoisin', 'teriyaki', 'oyster sauce',
    'mirin', 'cooking spray', 'nonstick spray',
  ],
  'Spices & Seasonings': [
    'salt', 'pepper', 'cumin', 'paprika', 'oregano', 'cinnamon', 'chili powder',
    'cayenne', 'nutmeg', 'cloves', 'allspice', 'turmeric', 'coriander',
    'cardamom', 'garam masala', 'curry powder', 'red pepper flakes',
    'crushed red pepper', 'black pepper', 'white pepper', 'garlic powder',
    'onion powder', 'smoked paprika', 'italian seasoning', 'bay leaf',
    'bay leaves', 'old bay', 'taco seasoning', 'ranch seasoning',
    'everything bagel seasoning', 'kosher salt', 'sea salt', 'seasoning',
  ],
  'Frozen': [
    'frozen peas', 'frozen corn', 'frozen spinach', 'frozen berries',
    'frozen fruit', 'ice cream', 'frozen', 'ice',
  ],
  'Beverages': [
    'wine', 'beer', 'juice', 'white wine', 'red wine', 'sherry', 'marsala',
    'bourbon', 'rum', 'vodka', 'brandy', 'sake', 'champagne', 'prosecco',
    'coffee', 'espresso',
  ],
};

/**
 * Parse a single ingredient line into structured data.
 */
function parseIngredient(line, recipeName) {
  line = line.trim();
  if (!line) return null;

  // Skip section headers like "For the sauce:"
  if (/^(for\s+the|for\s+a)\s+/i.test(line) && line.endsWith(':')) {
    return null;
  }
  // Also skip lines that are just headers (all bold, ending with colon)
  if (/^[A-Z][^a-z]*:$/.test(line)) {
    return null;
  }

  const original = line;
  let quantity = null;
  let unit = null;
  let name = line;
  let notes = null;

  // Extract parenthetical notes
  const parenMatch = name.match(/\(([^)]+)\)/);
  if (parenMatch) {
    const parenContent = parenMatch[1];
    if (!parenContent.match(/^\d/)) {
      notes = parenContent;
    }
    name = name.replace(/\s*\([^)]+\)/, '').trim();
  }

  // Extract comma-separated prep notes
  const commaIdx = name.indexOf(',');
  if (commaIdx > 0) {
    const afterComma = name.slice(commaIdx + 1).trim().toLowerCase();
    const isPrepNote = PREP_WORDS.has(afterComma) ||
      [...PREP_WORDS].some(w => afterComma.startsWith(w)) ||
      /^(plus|or|about|at|to\s)/.test(afterComma);
    if (isPrepNote) {
      notes = notes ? `${notes}; ${name.slice(commaIdx + 1).trim()}` : name.slice(commaIdx + 1).trim();
      name = name.slice(0, commaIdx).trim();
    }
  }

  // Replace unicode fractions
  for (const [frac, val] of Object.entries(UNICODE_FRACTIONS)) {
    if (name.includes(frac)) {
      // Check if preceded by a whole number
      const fracRegex = new RegExp(`(\\d+)\\s*${frac}`);
      const fracMatch = name.match(fracRegex);
      if (fracMatch) {
        quantity = parseInt(fracMatch[1]) + val;
        name = name.replace(fracRegex, '').trim();
      } else {
        quantity = val;
        name = name.replace(frac, '').trim();
      }
    }
  }

  // Parse quantity from start of string
  if (quantity === null) {
    // Match patterns like: "1 1/2", "1/2", "1.5", "1-2", "1 to 2", "1"
    const qtyMatch = name.match(/^(\d+)\s+(\d+)\/(\d+)/);
    if (qtyMatch) {
      quantity = parseInt(qtyMatch[1]) + parseInt(qtyMatch[2]) / parseInt(qtyMatch[3]);
      name = name.slice(qtyMatch[0].length).trim();
    } else {
      const fracMatch = name.match(/^(\d+)\/(\d+)/);
      if (fracMatch) {
        quantity = parseInt(fracMatch[1]) / parseInt(fracMatch[2]);
        name = name.slice(fracMatch[0].length).trim();
      } else {
        const rangeMatch = name.match(/^(\d+(?:\.\d+)?)\s*[-–to]+\s*(\d+(?:\.\d+)?)/);
        if (rangeMatch) {
          // Use higher number for ranges
          quantity = parseFloat(rangeMatch[2]);
          name = name.slice(rangeMatch[0].length).trim();
        } else {
          const numMatch = name.match(/^(\d+(?:\.\d+)?)/);
          if (numMatch) {
            quantity = parseFloat(numMatch[1]);
            name = name.slice(numMatch[0].length).trim();
          }
        }
      }
    }
  }

  // Parse unit
  if (quantity !== null) {
    const words = name.split(/\s+/);
    const firstWord = words[0]?.toLowerCase().replace(/[.,]$/, '');
    if (firstWord && UNIT_MAP[firstWord]) {
      unit = UNIT_MAP[firstWord];
      name = words.slice(1).join(' ').trim();
    }
  }

  // Clean up name
  name = name
    .replace(/^of\s+/i, '')
    .replace(/,\s*$/, '')
    .trim();

  // Strip leading prep words from name
  const nameLower = name.toLowerCase();
  for (const prep of PREP_WORDS) {
    if (nameLower.startsWith(prep + ' ')) {
      const prepPart = name.slice(0, prep.length);
      notes = notes ? `${prepPart}; ${notes}` : prepPart;
      name = name.slice(prep.length).trim();
      break;
    }
  }

  if (!name) return null;

  return {
    raw: original,
    quantity,
    unit,
    name: name.charAt(0).toLowerCase() + name.slice(1),
    notes,
    recipe_name: recipeName,
  };
}

/**
 * Categorize an ingredient name into a shopping aisle.
 */
function categorizeIngredient(ingredientName) {
  const lower = ingredientName.toLowerCase();
  for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    for (const keyword of keywords) {
      if (lower.includes(keyword)) {
        return category;
      }
    }
  }
  return 'Other';
}

/**
 * Consolidate a list of parsed ingredients: combine duplicates, categorize.
 */
function consolidateIngredients(parsedIngredients) {
  const groups = {};

  for (const item of parsedIngredients) {
    if (!item) continue;
    const key = `${(item.name || '').toLowerCase()}|${item.unit || ''}`;
    if (!groups[key]) {
      groups[key] = {
        name: item.name,
        quantity: item.quantity,
        unit: item.unit,
        recipes: [item.recipe_name],
        category: categorizeIngredient(item.name),
        raw: [item.raw],
      };
    } else {
      if (item.quantity && groups[key].quantity) {
        groups[key].quantity += item.quantity;
      } else if (item.quantity) {
        groups[key].quantity = item.quantity;
      }
      if (!groups[key].recipes.includes(item.recipe_name)) {
        groups[key].recipes.push(item.recipe_name);
      }
      groups[key].raw.push(item.raw);
    }
  }

  return Object.values(groups).sort((a, b) => {
    if (a.category !== b.category) return a.category.localeCompare(b.category);
    return a.name.localeCompare(b.name);
  });
}

/**
 * Strip prep instructions from ingredient name for Instacart search.
 */
function simplifyForSearch(ingredientName) {
  let name = ingredientName.toLowerCase();
  for (const prep of PREP_WORDS) {
    name = name.replace(new RegExp(`\\b${prep}\\b`, 'gi'), '');
  }
  return name.replace(/\s+/g, ' ').trim();
}

module.exports = {
  parseIngredient,
  consolidateIngredients,
  categorizeIngredient,
  simplifyForSearch,
  UNIT_MAP,
  CATEGORY_KEYWORDS,
};
