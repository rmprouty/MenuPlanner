import { useState, useEffect } from 'react'
import RecipeCard from './RecipeCard'

export default function RecipePicker({ onSelect, onClose }) {
  const [recipes, setRecipes] = useState([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const params = new URLSearchParams()
    if (search) params.set('search', search)
    params.set('sort', 'name_asc')

    fetch(`/api/recipes?${params}`)
      .then(r => r.json())
      .then(data => {
        setRecipes(data)
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [search])

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-start justify-center p-4 pt-16">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl max-h-[80vh] flex flex-col">
        {/* Header */}
        <div className="p-4 border-b border-gray-200 flex items-center gap-3">
          <input
            type="text"
            placeholder="Search recipes..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="flex-1 px-3 py-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none text-sm"
            autoFocus
          />
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl px-2">
            ✕
          </button>
        </div>

        {/* Recipe list */}
        <div className="flex-1 overflow-y-auto p-2">
          {loading ? (
            <p className="text-center text-gray-500 py-8">Loading...</p>
          ) : recipes.length === 0 ? (
            <p className="text-center text-gray-500 py-8">No recipes found</p>
          ) : (
            <div className="divide-y divide-gray-100">
              {recipes.map(recipe => (
                <RecipeCard
                  key={recipe.id}
                  recipe={recipe}
                  compact
                  onClick={() => onSelect(recipe.id)}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
