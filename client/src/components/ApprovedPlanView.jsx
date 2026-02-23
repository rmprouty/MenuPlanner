import { useState, useEffect } from 'react'
import RecipeDetail from './RecipeDetail'

const DAY_ORDER = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

export default function ApprovedPlanView({ onSelectRecipe }) {
  const [plans, setPlans] = useState([])
  const [selectedPlan, setSelectedPlan] = useState(null)
  const [plan, setPlan] = useState(null)
  const [viewingRecipe, setViewingRecipe] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/meal-plans?status=approved')
      .then(r => r.json())
      .then(data => {
        setPlans(data)
        if (data.length > 0) {
          setSelectedPlan(data[0].id)
        }
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [])

  useEffect(() => {
    if (!selectedPlan) return
    fetch(`/api/meal-plans/${selectedPlan}`)
      .then(r => r.json())
      .then(setPlan)
      .catch(() => {})
  }, [selectedPlan])

  if (viewingRecipe) {
    return (
      <RecipeDetail
        recipeId={viewingRecipe}
        onBack={() => setViewingRecipe(null)}
        kitchenMode
      />
    )
  }

  if (loading) return <div className="text-center py-12 text-gray-500">Loading...</div>

  if (plans.length === 0) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-500 mb-2">No approved meal plans yet.</p>
        <p className="text-gray-400 text-sm">Create and approve a meal plan first.</p>
      </div>
    )
  }

  const sortedItems = plan?.items
    ? [...plan.items].sort((a, b) => DAY_ORDER.indexOf(a.day_of_week) - DAY_ORDER.indexOf(b.day_of_week))
    : []

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-bold text-gray-900">This Week's Dinners</h2>
        {plans.length > 1 && (
          <select
            value={selectedPlan || ''}
            onChange={(e) => setSelectedPlan(parseInt(e.target.value))}
            className="text-sm border border-gray-300 rounded-lg px-3 py-2"
          >
            {plans.map(p => (
              <option key={p.id} value={p.id}>Week of {p.week_label}</option>
            ))}
          </select>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {sortedItems.map((item) => {
          const imageUrl = item.image_path ? `/api/images/${item.image_path}` : null
          return (
            <div
              key={item.day_of_week}
              onClick={() => setViewingRecipe(item.recipe_id)}
              className="card cursor-pointer hover:shadow-md transition-shadow group"
            >
              <div className="aspect-[4/3] bg-gray-100 overflow-hidden relative">
                {imageUrl ? (
                  <img
                    src={imageUrl}
                    alt={item.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    loading="lazy"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-gray-300">
                    <span className="text-4xl font-bold">{item.name?.[0] || '?'}</span>
                  </div>
                )}
                <div className="absolute top-2 left-2 bg-white/90 backdrop-blur-sm px-3 py-1 rounded-md font-bold text-gray-900">
                  {item.day_of_week}
                </div>
              </div>
              <div className="p-4">
                <h3 className="font-medium text-gray-900 group-hover:text-emerald-600 transition-colors">
                  {item.name}
                </h3>
                <div className="flex gap-3 mt-2 text-xs text-gray-500">
                  {item.total_time && <span>{item.total_time}</span>}
                  {item.servings && <span>Serves {item.servings}</span>}
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {/* Previous weeks */}
      {plans.length > 1 && (
        <div className="mt-10">
          <h3 className="text-lg font-bold text-gray-900 mb-3">Previous Weeks</h3>
          <div className="space-y-2">
            {plans.slice(1).map(p => (
              <button
                key={p.id}
                onClick={() => setSelectedPlan(p.id)}
                className={`block w-full text-left px-4 py-3 rounded-lg border transition-colors ${
                  selectedPlan === p.id
                    ? 'border-emerald-300 bg-emerald-50'
                    : 'border-gray-200 hover:bg-gray-50'
                }`}
              >
                <span className="font-medium">Week of {p.week_label}</span>
                <span className="text-sm text-gray-500 ml-2">
                  Approved {new Date(p.approved_at).toLocaleDateString()}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
