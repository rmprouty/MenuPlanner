# Meal Planning App — Claude Code Specification

## Overview

A local web application that imports Paprika recipe files, generates weekly dinner menus, produces consolidated shopping lists, offers Instacart checkout, and saves approved meal plans with full recipe details for kitchen reference.

---

## 1. Data Source: Paprika Recipe Files

### 1.1 Project Directory

```
Project root: /Users/richardprouty/Desktop/Project Files/Menu Planner/
Recipe source: /Users/richardprouty/Desktop/Project Files/Menu Planner/My Recipes/
```

All project files (code, database, images, config) live under the `Menu Planner/` directory. The `My Recipes/` subdirectory contains the Paprika export files and serves as the default import source.

### 1.2 File Format

Paprika exports recipes in two formats that must both be supported:

- **`.paprikarecipes`** — A gzipped archive containing one or more `.paprikarecipe` files.
- **`.paprikarecipe`** — A single gzipped JSON file representing one recipe.

### 1.3 Import Pipeline

1. On first launch (or when the user clicks "Import"), scan `My Recipes/` for all `.paprikarecipes` and `.paprikarecipe` files and import them automatically. Also support drag-and-drop or file picker for importing from other locations.
2. Decompress (gzip) each file.
3. Parse the JSON payload and extract the following fields:

| Paprika Field | App Field | Required |
|---|---|---|
| `name` | Recipe title | Yes |
| `ingredients` | Ingredients (newline-delimited string) | Yes |
| `directions` | Preparation steps (newline-delimited string) | Yes |
| `photo_data` | Base64-encoded image | No |
| `photo_url` | Remote image URL (fallback) | No |
| `prep_time` | Prep time | No |
| `cook_time` | Cook time | No |
| `total_time` | Total time | No |
| `servings` | Servings yield | No |
| `categories` | Tags/categories (array of strings) | No |
| `source` | Source attribution | No |
| `source_url` | Source link | No |
| `notes` | Cook's notes | No |
| `rating` | Star rating (0–5) | No |
| `difficulty` | Difficulty level | No |
| `uid` | Unique identifier | Yes |

4. Decode `photo_data` (Base64) and store as image files on disk. If `photo_data` is absent, fall back to `photo_url`.
5. Persist all imported recipes to a local SQLite database.

### 1.4 Recipe Data Model (SQLite)

```sql
CREATE TABLE recipes (
  id TEXT PRIMARY KEY,          -- Paprika uid
  name TEXT NOT NULL,
  ingredients TEXT NOT NULL,     -- original newline-delimited string
  directions TEXT NOT NULL,      -- original newline-delimited string
  image_path TEXT,               -- local path to decoded image
  prep_time TEXT,
  cook_time TEXT,
  total_time TEXT,
  servings TEXT,
  categories TEXT,               -- JSON array
  source TEXT,
  source_url TEXT,
  notes TEXT,
  rating REAL,
  difficulty TEXT,
  imported_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE meal_plans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  week_label TEXT NOT NULL,      -- e.g. "2026-02-09"
  status TEXT DEFAULT 'draft',   -- draft | approved
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  approved_at DATETIME
);

CREATE TABLE meal_plan_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  meal_plan_id INTEGER NOT NULL REFERENCES meal_plans(id),
  day_of_week TEXT NOT NULL,     -- Monday, Tuesday, etc.
  recipe_id TEXT NOT NULL REFERENCES recipes(id)
);

CREATE TABLE shopping_lists (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  meal_plan_id INTEGER NOT NULL REFERENCES meal_plans(id),
  items TEXT NOT NULL,            -- JSON array of parsed ingredient objects
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

---

## 2. Core Features

### 2.1 Recipe Library

- **Browse view**: Scrollable grid/list of all imported recipes showing image thumbnail, title, total time, and rating.
- **Search & filter**: Filter by name, category, rating, difficulty, cook time.
- **Detail view**: Full recipe display with:
  - Hero image (decoded from Paprika `photo_data`)
  - Title, times, servings, difficulty, rating
  - Complete ingredients list (parsed and formatted)
  - Full step-by-step directions
  - Source attribution and notes
- **Re-import**: Allow importing additional `.paprikarecipes` files; update existing recipes by `uid`, add new ones.

### 2.2 Meal Plan Builder

#### 2.2.1 Day Selection

- Present a day-of-week selector (Monday–Sunday) with checkboxes.
- User selects which days require dinner planning. Unselected days are excluded from the plan and shopping list.
- Default: Monday–Friday selected.
- Persist the user's day preferences for future sessions.

#### 2.2.2 Menu Generation

- When the user requests a menu, randomly select one recipe per selected day from the recipe library.
- Display the proposed menu as a card layout:
  - One card per day showing: day name, recipe image (thumbnail), recipe title, total time.
- Avoid repeating recipes within the same week unless the library is too small.

#### 2.2.3 Menu Modification

Users must be able to request changes before approving. Support the following interactions:

| Action | Behavior |
|---|---|
| **Swap one day** | Click a "swap" button on a day card → replace that day's recipe with a different random recipe (or let the user pick from the library). |
| **Swap all** | "Regenerate entire menu" button → new random selections for all selected days. |
| **Pick specific recipe** | Click a day card → open a recipe picker modal/drawer to browse and choose a specific recipe for that day. |
| **Remove a day** | Uncheck a day → that day is removed from the plan. |
| **Add a day** | Check a previously unchecked day → auto-assign or let user pick a recipe. |

#### 2.2.4 Menu Approval

- "Approve Menu" button locks the plan.
- On approval:
  - Set `meal_plans.status = 'approved'` and record `approved_at`.
  - Generate and persist the shopping list (see §2.3).
  - Save all assigned recipes for kitchen reference (see §2.4).

### 2.3 Shopping List

#### 2.3.1 Ingredient Parsing

Parse each recipe's `ingredients` string (newline-delimited) into structured objects:

```json
{
  "raw": "1 1/2 cups all-purpose flour",
  "quantity": 1.5,
  "unit": "cups",
  "name": "all-purpose flour",
  "recipe_name": "Chicken Parmesan"
}
```

Use a parsing approach that handles:
- Fractions (½, 1/2, 1 1/2)
- Ranges (2-3 cloves → use the higher number)
- Qualifiers and prep notes (e.g., "finely chopped" moves to a `notes` field, not the ingredient name)
- Section headers in ingredient lists (e.g., "For the sauce:") — treat as group labels, not ingredients

#### 2.3.2 Consolidation

- Combine identical ingredients across recipes (e.g., two recipes calling for olive oil → single line with summed quantity).
- Matching should be case-insensitive and handle common synonyms/abbreviations (e.g., "tbsp" = "tablespoon").
- Group the shopping list by category (Produce, Dairy, Meat & Seafood, Pantry, Spices, etc.) using a keyword-based classifier.
- Each line item shows: quantity, unit, ingredient name, and which recipe(s) need it.

#### 2.3.3 Shopping List Display

- Checkable list with category groupings.
- Allow manual edits: add items, remove items, change quantities.
- Print-friendly view / export to plain text or PDF.

### 2.4 Instacart Integration

#### 2.4.1 Approach

Since Instacart does not offer a public API for adding items to a cart, use a URL-based approach:

- Generate an Instacart search URL for each ingredient: `https://www.instacart.com/store/search/{encoded_ingredient_name}`
- Present a "Shop on Instacart" button that either:
  - **Option A (preferred)**: Opens a single page with clickable links for each ingredient, grouped by category, so the user can add items to their Instacart cart one by one.
  - **Option B**: Opens the Instacart homepage with the full ingredient list copied to the clipboard for easy pasting.

#### 2.4.2 Smart Ingredient Naming for Search

When generating Instacart search terms, simplify ingredient names for better search results:
- Strip preparation instructions ("diced", "minced", "room temperature")
- Strip quantity/unit (Instacart handles its own quantities)
- Keep brand names if specified
- Example: "1 1/2 cups all-purpose flour, sifted" → search term: "all-purpose flour"

### 2.5 Approved Meal Plan View (Kitchen Reference)

Once a meal plan is approved, provide a dedicated "This Week's Dinners" view:

- **Weekly overview**: Day-by-day cards showing what's for dinner each night.
- **Recipe detail access**: Tap/click any day to see the full recipe:
  - Large image
  - Complete ingredients list with quantities
  - Full step-by-step directions
  - Prep/cook/total time, servings
  - Notes from the original recipe
- **History**: Access past approved meal plans from a "Previous Weeks" section.
- This view should be optimized for tablet/phone use in the kitchen (large fonts, clear layout, minimal scrolling for ingredients and current step).

---

## 3. Technical Architecture

### 3.1 Stack

| Layer | Technology | Rationale |
|---|---|---|
| Frontend | React + Vite | Fast dev, component model fits card-based UI |
| Styling | Tailwind CSS | Rapid, utility-first, responsive |
| Backend | Node.js + Express | Lightweight API server |
| Database | SQLite (via `better-sqlite3`) | Zero-config, file-based, ideal for local app |
| File handling | Node.js `zlib` + `fs` | Decompress Paprika gzip files |
| Image storage | Local `./data/images/` directory | Decoded Base64 images stored as files |

### 3.2 Project Structure

```
/Users/richardprouty/Desktop/Project Files/Menu Planner/
├── My Recipes/                # Paprika export files (pre-existing, import source)
├── client/                    # React frontend
│   ├── src/
│   │   ├── components/
│   │   │   ├── RecipeLibrary.jsx
│   │   │   ├── RecipeCard.jsx
│   │   │   ├── RecipeDetail.jsx
│   │   │   ├── MealPlanBuilder.jsx
│   │   │   ├── DaySelector.jsx
│   │   │   ├── MenuCard.jsx
│   │   │   ├── RecipePicker.jsx
│   │   │   ├── ShoppingList.jsx
│   │   │   ├── InstacartExport.jsx
│   │   │   ├── ApprovedPlanView.jsx
│   │   │   └── WeeklyOverview.jsx
│   │   ├── hooks/
│   │   │   ├── useRecipes.js
│   │   │   ├── useMealPlan.js
│   │   │   └── useShoppingList.js
│   │   ├── utils/
│   │   │   ├── ingredientParser.js
│   │   │   ├── ingredientConsolidator.js
│   │   │   └── instacartUrl.js
│   │   ├── App.jsx
│   │   └── main.jsx
│   └── index.html
├── server/
│   ├── index.js               # Express app entry
│   ├── db.js                  # SQLite setup and migrations
│   ├── routes/
│   │   ├── recipes.js         # CRUD + import
│   │   ├── mealPlans.js       # Plan CRUD + approve
│   │   └── shoppingLists.js   # Generate + edit
│   ├── services/
│   │   ├── paprikaImporter.js # File parsing pipeline
│   │   ├── ingredientParser.js # Server-side parsing
│   │   └── menuGenerator.js   # Random selection logic
│   └── data/
│       ├── recipes.db         # SQLite database
│       └── images/            # Decoded recipe photos
├── package.json
└── README.md
```

### 3.3 API Endpoints

#### Recipes

| Method | Path | Description |
|---|---|---|
| `POST` | `/api/recipes/import` | Upload and import `.paprikarecipes` file(s) |
| `POST` | `/api/recipes/import/scan` | Scan `My Recipes/` directory and import all Paprika files found |
| `GET` | `/api/recipes` | List all recipes (supports `?search=`, `?category=`, `?sort=`) |
| `GET` | `/api/recipes/:id` | Get full recipe detail |
| `DELETE` | `/api/recipes/:id` | Delete a recipe |

#### Meal Plans

| Method | Path | Description |
|---|---|---|
| `POST` | `/api/meal-plans` | Create a new draft meal plan with selected days |
| `GET` | `/api/meal-plans/:id` | Get meal plan with assigned recipes |
| `POST` | `/api/meal-plans/:id/generate` | Auto-assign random recipes to selected days |
| `PUT` | `/api/meal-plans/:id/days/:day` | Assign a specific recipe to a day |
| `POST` | `/api/meal-plans/:id/swap/:day` | Swap a day's recipe for a random alternative |
| `PUT` | `/api/meal-plans/:id/approve` | Approve the meal plan and trigger shopping list generation |
| `GET` | `/api/meal-plans?status=approved` | List past approved plans |

#### Shopping Lists

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/meal-plans/:id/shopping-list` | Get consolidated shopping list |
| `PUT` | `/api/meal-plans/:id/shopping-list` | Edit shopping list items |
| `GET` | `/api/meal-plans/:id/instacart-links` | Get Instacart search URLs for all items |

#### Images

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/images/:filename` | Serve recipe images from `data/images/` |

### 3.4 Ingredient Parsing Logic

```
Input:  "1 1/2 cups all-purpose flour, sifted"
         ↓
Step 1: Extract quantity   → 1.5
Step 2: Extract unit       → "cups"
Step 3: Extract name       → "all-purpose flour"
Step 4: Extract prep notes → "sifted"
Step 5: Normalize name     → lowercase, trim, singularize
```

**Supported unit normalizations:**

| Input variants | Normalized form |
|---|---|
| tbsp, Tbsp, tablespoon, tablespoons | tablespoon |
| tsp, Tsp, teaspoon, teaspoons | teaspoon |
| c, C, cup, cups | cup |
| oz, ounce, ounces | ounce |
| lb, lbs, pound, pounds | pound |
| clove, cloves | clove |
| can, cans | can |
| pkg, package, packages | package |

### 3.5 Grocery Category Classifier

Assign each ingredient to a shopping aisle using keyword matching:

| Category | Example keywords |
|---|---|
| Produce | lettuce, tomato, onion, garlic, lemon, herbs, basil, cilantro, avocado |
| Meat & Seafood | chicken, beef, pork, salmon, shrimp, ground, steak, sausage |
| Dairy & Eggs | milk, cheese, butter, cream, yogurt, egg, sour cream |
| Bakery & Bread | bread, rolls, tortillas, pita, baguette |
| Pantry & Dry Goods | flour, sugar, rice, pasta, beans, lentils, oats, cereal |
| Canned & Jarred | canned, tomato sauce, broth, stock, salsa, coconut milk |
| Oils & Condiments | olive oil, vinegar, soy sauce, mustard, ketchup, mayo |
| Spices & Seasonings | salt, pepper, cumin, paprika, oregano, cinnamon, chili powder |
| Frozen | frozen peas, frozen corn, ice cream |
| Beverages | wine, beer, juice (when used as an ingredient) |
| Other | anything that doesn't match above |

---

## 4. User Interface Specifications

### 4.1 Navigation

Top-level tabs or sidebar:
1. **Recipes** — Library view with import functionality
2. **Plan** — Meal plan builder
3. **Shopping List** — Generated list for the current/approved plan
4. **This Week** — Approved plan kitchen reference view

### 4.2 Responsive Design

- **Desktop (>1024px)**: Multi-column grid for recipe cards, side-by-side day cards in planner.
- **Tablet (768–1024px)**: Two-column grid, stacked day cards.
- **Mobile (<768px)**: Single column, swipeable day cards, large tap targets for kitchen use.

### 4.3 Key UI Components

#### Recipe Card (grid view)
- Recipe image (4:3 aspect ratio, placeholder if no image)
- Title (truncated to 2 lines)
- Total time badge
- Rating stars
- Category pills

#### Menu Day Card (planner view)
- Day of week label
- Recipe image thumbnail
- Recipe title
- Total time
- Action buttons: Swap (random), Pick (browse library), Remove

#### Shopping List Item Row
- Checkbox (for marking off items while shopping)
- Quantity + unit
- Ingredient name
- Source recipe(s) listed in small text
- Instacart link icon

### 4.4 Kitchen Mode (Approved Plan View)

When viewing an approved plan recipe:
- High-contrast, large text layout
- Ingredients displayed in a scrollable panel (left on desktop, top on mobile)
- Directions displayed as numbered steps with generous spacing
- "Keep screen awake" option (via Wake Lock API if available)
- No unnecessary chrome — just the recipe content and a back button

---

## 5. Implementation Sequence

Build in this order; each phase is independently functional:

### Phase 1: Foundation
1. Initialize project (Vite + React + Express + SQLite)
2. Implement Paprika file import pipeline (`paprikaImporter.js`)
3. Build recipe database schema and CRUD endpoints
4. Build Recipe Library UI (grid view, detail view, search)

### Phase 2: Meal Planning
5. Build day selector with persistence
6. Implement menu generation (random assignment)
7. Build Meal Plan Builder UI (day cards, swap/pick actions)
8. Implement meal plan approval flow

### Phase 3: Shopping & Reference
9. Implement ingredient parser and consolidator
10. Build Shopping List UI (categorized, checkable, editable)
11. Implement Instacart URL generation and export page
12. Build "This Week" approved plan view with kitchen-optimized recipe display

### Phase 4: Polish
13. Add meal plan history (browse past weeks)
14. Add print-friendly shopping list view
15. Responsive design refinements
16. Error handling, loading states, empty states

---

## 6. Key Behaviors & Edge Cases

- **Small recipe library**: If the user has fewer recipes than selected days, allow duplicates but warn. If the library has zero recipes, prompt to import before planning.
- **No image**: Show a styled placeholder with the recipe's first letter or a generic food icon. Never leave a broken image.
- **Ingredient parsing failures**: If a line can't be parsed (e.g., "a handful of fresh herbs"), keep the raw text as-is and place in "Other" category. Never silently drop ingredients.
- **Unicode in Paprika data**: Paprika files may contain Unicode characters (fractions like ½, accented characters in recipe names). Handle all UTF-8 correctly.
- **Re-importing recipes**: Match on Paprika `uid`. If a recipe already exists, update it (overwrite all fields). Do not create duplicates.
- **Concurrent meal plans**: Only one `draft` plan at a time. Creating a new draft discards the previous draft. Multiple `approved` plans can coexist (one per week).
- **Empty shopping list edits**: If the user removes all items from the shopping list, that's fine — it's their list.

---

## 7. Configuration & Defaults

```json
{
  "projectRoot": "/Users/richardprouty/Desktop/Project Files/Menu Planner",
  "recipeSourceDir": "/Users/richardprouty/Desktop/Project Files/Menu Planner/My Recipes",
  "defaultSelectedDays": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
  "databasePath": "./server/data/recipes.db",
  "imagePath": "./server/data/images/",
  "serverPort": 3001,
  "clientPort": 5173
}
```

---

## 8. Non-Goals (Out of Scope)

- User authentication or multi-user support (this is a single-user local app)
- Nutritional information or calorie tracking
- Breakfast/lunch planning (dinner only, per requirements)
- Direct Instacart API integration (no public API available; URL-based approach only)
- Cloud sync or remote hosting
- Paprika sync or live connection to Paprika Cloud
- Automatic recipe scraping from the web
