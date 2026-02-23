import { useState, useEffect } from 'react'
import RecipeLibrary from './components/RecipeLibrary'
import RecipeDetail from './components/RecipeDetail'
import MealPlanBuilder from './components/MealPlanBuilder'
import ShoppingList from './components/ShoppingList'
import ApprovedPlanView from './components/ApprovedPlanView'

const TABS = [
  { id: 'recipes', label: 'Recipes', icon: '📖' },
  { id: 'plan', label: 'Plan', icon: '📅' },
  { id: 'shopping', label: 'Shopping List', icon: '🛒' },
  { id: 'thisweek', label: 'This Week', icon: '🍽️' },
]

export default function App() {
  const [activeTab, setActiveTab] = useState('recipes')
  const [selectedRecipeId, setSelectedRecipeId] = useState(null)
  const [currentPlanId, setCurrentPlanId] = useState(null)
  const [stats, setStats] = useState({ recipeCount: 0, planCount: 0 })

  useEffect(() => {
    fetch('/api/stats')
      .then(r => r.json())
      .then(setStats)
      .catch(() => {})
  }, [activeTab])

  // If viewing a recipe detail, show that
  if (selectedRecipeId) {
    return (
      <RecipeDetail
        recipeId={selectedRecipeId}
        onBack={() => setSelectedRecipeId(null)}
      />
    )
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <h1 className="text-xl font-bold text-emerald-700">Meal Planner</h1>
            <span className="text-sm text-gray-500">{stats.recipeCount} recipes</span>
          </div>
          {/* Tab navigation */}
          <nav className="flex space-x-1 -mb-px">
            {TABS.map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
                  activeTab === tab.id
                    ? 'border-emerald-600 text-emerald-700'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                <span className="mr-1.5">{tab.icon}</span>
                {tab.label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      {/* Main content */}
      <main className="flex-1">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {activeTab === 'recipes' && (
            <RecipeLibrary onSelectRecipe={setSelectedRecipeId} />
          )}
          {activeTab === 'plan' && (
            <MealPlanBuilder
              currentPlanId={currentPlanId}
              setCurrentPlanId={setCurrentPlanId}
              onSelectRecipe={setSelectedRecipeId}
              onGoToShopping={() => setActiveTab('shopping')}
            />
          )}
          {activeTab === 'shopping' && (
            <ShoppingList currentPlanId={currentPlanId} />
          )}
          {activeTab === 'thisweek' && (
            <ApprovedPlanView onSelectRecipe={setSelectedRecipeId} />
          )}
        </div>
      </main>
    </div>
  )
}
