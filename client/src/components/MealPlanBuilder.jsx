import { useState, useEffect, useCallback } from 'react'
import RecipePicker from './RecipePicker'

const ALL_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

export default function MealPlanBuilder({ currentPlanId, setCurrentPlanId, onSelectRecipe, onGoToShopping }) {
  const [selectedDays, setSelectedDays] = useState(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'])
  const [plan, setPlan] = useState(null)
  const [loading, setLoading] = useState(false)
  const [showPicker, setShowPicker] = useState(null) // day string or null
  const [recipeCount, setRecipeCount] = useState(0)

  // Load saved day preferences
  useEffect(() => {
    fetch('/api/preferences/selected_days')
      .then(r => r.json())
      .then(data => {
        if (data.value) setSelectedDays(data.value)
      })
      .catch(() => {})

    fetch('/api/stats')
      .then(r => r.json())
      .then(data => setRecipeCount(data.recipeCount))
      .catch(() => {})
  }, [])

  // Load existing plan
  useEffect(() => {
    if (currentPlanId) {
      fetch(`/api/meal-plans/${currentPlanId}`)
        .then(r => r.json())
        .then(setPlan)
        .catch(() => {})
    }
  }, [currentPlanId])

  // Save day preferences when they change
  const saveDayPrefs = useCallback((days) => {
    fetch('/api/preferences/selected_days', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ value: days }),
    }).catch(() => {})
  }, [])

  const toggleDay = (day) => {
    setSelectedDays(prev => {
      const next = prev.includes(day)
        ? prev.filter(d => d !== day)
        : [...prev, day]
      saveDayPrefs(next)
      return next
    })
  }

  const generateMenu = async () => {
    if (recipeCount === 0) return alert('No recipes imported. Go to Recipes tab and import first.')
    setLoading(true)

    try {
      if (plan && plan.status === 'draft') {
        // Regenerate existing plan
        const res = await fetch(`/api/meal-plans/${plan.id}/generate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ days: selectedDays }),
        })
        const data = await res.json()
        setPlan(data)
        setCurrentPlanId(data.id)
      } else {
        // Create new plan
        const res = await fetch('/api/meal-plans', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            week_label: new Date().toISOString().split('T')[0],
            days: selectedDays,
          }),
        })
        const data = await res.json()
        setPlan(data)
        setCurrentPlanId(data.id)
      }
    } catch (err) {
      alert('Failed to generate menu: ' + err.message)
    }
    setLoading(false)
  }

  const swapDay = async (day) => {
    if (!plan) return
    try {
      const res = await fetch(`/api/meal-plans/${plan.id}/swap/${day}`, { method: 'POST' })
      const data = await res.json()
      setPlan(data)
    } catch {}
  }

  const assignRecipe = async (day, recipeId) => {
    if (!plan) return
    try {
      const res = await fetch(`/api/meal-plans/${plan.id}/days/${day}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recipe_id: recipeId }),
      })
      const data = await res.json()
      setPlan(data)
    } catch {}
    setShowPicker(null)
  }

  const removeDay = async (day) => {
    if (!plan) return
    try {
      const res = await fetch(`/api/meal-plans/${plan.id}/days/${day}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recipe_id: null }),
      })
      const data = await res.json()
      setPlan(data)
    } catch {}
  }

  const approveMenu = async () => {
    if (!plan) return
    try {
      const res = await fetch(`/api/meal-plans/${plan.id}/approve`, { method: 'PUT' })
      const data = await res.json()
      setPlan(data)
      setCurrentPlanId(data.id)
      onGoToShopping()
    } catch (err) {
      alert('Failed to approve: ' + err.message)
    }
  }

  const isApproved = plan?.status === 'approved'

  return (
    <div>
      {/* Day selector */}
      <div className="mb-6">
        <h2 className="text-lg font-bold text-gray-900 mb-3">Select Days for Dinner Planning</h2>
        <div className="flex flex-wrap gap-2">
          {ALL_DAYS.map(day => (
            <button
              key={day}
              onClick={() => toggleDay(day)}
              disabled={isApproved}
              className={`px-4 py-2 rounded-lg font-medium text-sm transition-colors ${
                selectedDays.includes(day)
                  ? 'bg-emerald-600 text-white'
                  : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
              } ${isApproved ? 'opacity-50 cursor-not-allowed' : ''}`}
            >
              {day}
            </button>
          ))}
        </div>
      </div>

      {/* Generate / Regenerate button */}
      {!isApproved && (
        <div className="flex gap-3 mb-6">
          <button
            onClick={generateMenu}
            disabled={loading || selectedDays.length === 0}
            className="btn-primary"
          >
            {loading ? 'Generating...' : plan ? 'Regenerate Entire Menu' : 'Generate Menu'}
          </button>
          {plan && (
            <button onClick={approveMenu} className="bg-amber-500 text-white px-4 py-2 rounded-lg font-medium hover:bg-amber-600 transition-colors">
              Approve Menu
            </button>
          )}
        </div>
      )}

      {isApproved && (
        <div className="mb-6 p-3 bg-emerald-50 text-emerald-700 rounded-lg text-sm">
          This menu has been approved! Shopping list is ready. <button onClick={onGoToShopping} className="underline font-medium">View Shopping List</button>
        </div>
      )}

      {/* Small library warning */}
      {recipeCount > 0 && recipeCount < selectedDays.length && (
        <div className="mb-4 p-3 bg-amber-50 text-amber-700 rounded-lg text-sm">
          You have {recipeCount} recipes but {selectedDays.length} days selected. Some recipes may repeat.
        </div>
      )}

      {/* Menu cards */}
      {plan && plan.items && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {ALL_DAYS.filter(d => plan.items.some(i => i.day_of_week === d) || selectedDays.includes(d)).map(day => {
            const item = plan.items.find(i => i.day_of_week === day)
            if (!item) {
              // Day is selected but has no recipe assigned
              if (!selectedDays.includes(day)) return null
              return (
                <div key={day} className="card p-4">
                  <p className="font-bold text-gray-900 mb-2">{day}</p>
                  <p className="text-gray-400 text-sm mb-3">No recipe assigned</p>
                  {!isApproved && (
                    <button
                      onClick={() => setShowPicker(day)}
                      className="btn-secondary text-sm w-full"
                    >
                      Pick Recipe
                    </button>
                  )}
                </div>
              )
            }

            const imageUrl = item.image_path ? `/api/images/${item.image_path}` : null

            return (
              <div key={day} className="card">
                <div className="aspect-[4/3] bg-gray-100 overflow-hidden relative">
                  {imageUrl ? (
                    <img
                      src={imageUrl}
                      alt={item.name}
                      className="w-full h-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-gray-300">
                      <span className="text-4xl font-bold">{item.name?.[0] || '?'}</span>
                    </div>
                  )}
                  <div className="absolute top-2 left-2 bg-white/90 backdrop-blur-sm px-2 py-1 rounded-md text-sm font-bold text-gray-900">
                    {day}
                  </div>
                </div>
                <div className="p-3">
                  <h3
                    className="font-medium text-gray-900 text-sm line-clamp-2 cursor-pointer hover:text-emerald-600"
                    onClick={() => onSelectRecipe(item.recipe_id)}
                  >
                    {item.name}
                  </h3>
                  {item.total_time && (
                    <p className="text-xs text-gray-500 mt-1">{item.total_time}</p>
                  )}
                  {!isApproved && (
                    <div className="flex gap-2 mt-3">
                      <button
                        onClick={() => swapDay(day)}
                        className="flex-1 text-xs py-1.5 px-2 rounded border border-gray-300 text-gray-600 hover:bg-gray-50"
                      >
                        Swap
                      </button>
                      <button
                        onClick={() => setShowPicker(day)}
                        className="flex-1 text-xs py-1.5 px-2 rounded border border-gray-300 text-gray-600 hover:bg-gray-50"
                      >
                        Pick
                      </button>
                      <button
                        onClick={() => removeDay(day)}
                        className="text-xs py-1.5 px-2 rounded border border-red-200 text-red-500 hover:bg-red-50"
                      >
                        ✕
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Recipe picker modal */}
      {showPicker && (
        <RecipePicker
          onSelect={(recipeId) => assignRecipe(showPicker, recipeId)}
          onClose={() => setShowPicker(null)}
        />
      )}
    </div>
  )
}
