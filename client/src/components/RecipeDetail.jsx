import { useState, useEffect } from 'react'

export default function RecipeDetail({ recipeId, onBack, kitchenMode = false }) {
  const [recipe, setRecipe] = useState(null)
  const [loading, setLoading] = useState(true)
  const [wakeLock, setWakeLock] = useState(null)

  useEffect(() => {
    fetch(`/api/recipes/${recipeId}`)
      .then(r => r.json())
      .then(data => {
        setRecipe(data)
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [recipeId])

  // Wake Lock for kitchen mode
  const toggleWakeLock = async () => {
    if (wakeLock) {
      await wakeLock.release()
      setWakeLock(null)
    } else if ('wakeLock' in navigator) {
      try {
        const lock = await navigator.wakeLock.request('screen')
        setWakeLock(lock)
        lock.addEventListener('release', () => setWakeLock(null))
      } catch {}
    }
  }

  useEffect(() => {
    return () => {
      if (wakeLock) wakeLock.release()
    }
  }, [wakeLock])

  if (loading) return <div className="text-center py-12 text-gray-500">Loading recipe...</div>
  if (!recipe) return <div className="text-center py-12 text-gray-500">Recipe not found</div>

  const imageUrl = recipe.image_path ? `/api/images/${recipe.image_path}` : null
  const ingredients = recipe.ingredients?.split('\n').filter(Boolean) || []
  const directions = recipe.directions?.split('\n').filter(Boolean) || []
  let categories = []
  try { categories = JSON.parse(recipe.categories || '[]') } catch {}

  if (kitchenMode) {
    return (
      <div className="min-h-screen bg-white">
        {/* Kitchen mode header */}
        <div className="sticky top-0 bg-white border-b border-gray-200 px-4 py-3 flex items-center justify-between z-10 no-print">
          <button onClick={onBack} className="text-emerald-600 font-medium">
            ← Back
          </button>
          <h1 className="font-bold text-lg truncate mx-4">{recipe.name}</h1>
          <button
            onClick={toggleWakeLock}
            className={`text-sm px-3 py-1 rounded-full ${wakeLock ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-600'}`}
          >
            {wakeLock ? 'Screen On' : 'Keep Awake'}
          </button>
        </div>

        <div className="lg:flex lg:h-[calc(100vh-56px)]">
          {/* Ingredients panel */}
          <div className="lg:w-1/3 lg:border-r border-gray-200 lg:overflow-y-auto p-6">
            <h2 className="text-lg font-bold mb-4 text-emerald-700">Ingredients</h2>
            {recipe.servings && (
              <p className="text-sm text-gray-500 mb-3">Serves: {recipe.servings}</p>
            )}
            <ul className="space-y-2">
              {ingredients.map((ing, i) => (
                <li key={i} className="text-base leading-relaxed py-1 border-b border-gray-100">
                  {ing}
                </li>
              ))}
            </ul>
          </div>

          {/* Directions panel */}
          <div className="lg:flex-1 lg:overflow-y-auto p-6">
            <h2 className="text-lg font-bold mb-4 text-emerald-700">Directions</h2>
            <ol className="space-y-6">
              {directions.map((step, i) => (
                <li key={i} className="text-base leading-relaxed">
                  <span className="inline-block w-8 h-8 bg-emerald-100 text-emerald-700 rounded-full text-center leading-8 font-bold mr-3 flex-shrink-0">
                    {i + 1}
                  </span>
                  <span>{step.replace(/^\d+\.\s*/, '')}</span>
                </li>
              ))}
            </ol>
            {recipe.notes && (
              <div className="mt-8 p-4 bg-amber-50 rounded-lg">
                <h3 className="font-bold text-amber-800 mb-2">Notes</h3>
                <p className="text-amber-900">{recipe.notes}</p>
              </div>
            )}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-6">
      {/* Back button */}
      <button onClick={onBack} className="text-emerald-600 font-medium mb-4 no-print">
        ← Back to recipes
      </button>

      {/* Hero image */}
      {imageUrl && (
        <div className="rounded-xl overflow-hidden mb-6 max-h-96">
          <img src={imageUrl} alt={recipe.name} className="w-full h-full object-cover" />
        </div>
      )}

      {/* Title and metadata */}
      <h1 className="text-3xl font-bold text-gray-900 mb-2">{recipe.name}</h1>

      <div className="flex flex-wrap gap-3 mb-6 text-sm text-gray-600">
        {recipe.prep_time && (
          <span className="bg-gray-100 px-3 py-1 rounded-full">Prep: {recipe.prep_time}</span>
        )}
        {recipe.cook_time && (
          <span className="bg-gray-100 px-3 py-1 rounded-full">Cook: {recipe.cook_time}</span>
        )}
        {recipe.total_time && (
          <span className="bg-emerald-50 text-emerald-700 px-3 py-1 rounded-full">Total: {recipe.total_time}</span>
        )}
        {recipe.servings && (
          <span className="bg-gray-100 px-3 py-1 rounded-full">Serves: {recipe.servings}</span>
        )}
        {recipe.difficulty && (
          <span className="bg-gray-100 px-3 py-1 rounded-full">{recipe.difficulty}</span>
        )}
        {recipe.rating > 0 && (
          <span className="bg-amber-50 text-amber-700 px-3 py-1 rounded-full">
            {'★'.repeat(Math.round(recipe.rating))} {recipe.rating}
          </span>
        )}
      </div>

      {categories.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-6">
          {categories.map(c => (
            <span key={c} className="text-sm bg-emerald-50 text-emerald-700 px-3 py-1 rounded-full">
              {c}
            </span>
          ))}
        </div>
      )}

      {/* Ingredients */}
      <div className="mb-8">
        <h2 className="text-xl font-bold text-gray-900 mb-3">Ingredients</h2>
        <ul className="space-y-1.5">
          {ingredients.map((ing, i) => (
            <li key={i} className="text-gray-700 py-1 border-b border-gray-100 last:border-0">
              {ing}
            </li>
          ))}
        </ul>
      </div>

      {/* Directions */}
      <div className="mb-8">
        <h2 className="text-xl font-bold text-gray-900 mb-3">Directions</h2>
        <ol className="space-y-4">
          {directions.map((step, i) => (
            <li key={i} className="flex gap-3">
              <span className="flex-shrink-0 w-7 h-7 bg-emerald-100 text-emerald-700 rounded-full text-center text-sm leading-7 font-bold">
                {i + 1}
              </span>
              <p className="text-gray-700 leading-relaxed pt-0.5">{step.replace(/^\d+\.\s*/, '')}</p>
            </li>
          ))}
        </ol>
      </div>

      {/* Notes */}
      {recipe.notes && (
        <div className="mb-8 p-4 bg-amber-50 rounded-lg">
          <h2 className="text-lg font-bold text-amber-800 mb-2">Notes</h2>
          <p className="text-amber-900 whitespace-pre-wrap">{recipe.notes}</p>
        </div>
      )}

      {/* Source */}
      {recipe.source && (
        <div className="text-sm text-gray-500">
          Source: {recipe.source_url ? (
            <a href={recipe.source_url} target="_blank" rel="noopener noreferrer" className="text-emerald-600 hover:underline">
              {recipe.source}
            </a>
          ) : recipe.source}
        </div>
      )}
    </div>
  )
}
