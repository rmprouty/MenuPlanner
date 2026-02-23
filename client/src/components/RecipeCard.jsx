function StarRating({ rating }) {
  if (!rating) return null
  const stars = []
  for (let i = 1; i <= 5; i++) {
    stars.push(
      <span key={i} className={i <= rating ? 'text-amber-400' : 'text-gray-300'}>
        ★
      </span>
    )
  }
  return <div className="flex text-sm">{stars}</div>
}

function CategoryPills({ categories }) {
  if (!categories) return null
  try {
    const cats = typeof categories === 'string' ? JSON.parse(categories) : categories
    if (!Array.isArray(cats) || cats.length === 0) return null
    return (
      <div className="flex flex-wrap gap-1 mt-1">
        {cats.slice(0, 3).map(c => (
          <span key={c} className="text-xs bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full">
            {c}
          </span>
        ))}
      </div>
    )
  } catch {
    return null
  }
}

export default function RecipeCard({ recipe, onClick, compact = false }) {
  const imageUrl = recipe.image_path
    ? `/api/images/${recipe.image_path}`
    : null

  if (compact) {
    return (
      <button
        onClick={onClick}
        className="flex items-center gap-3 p-2 rounded-lg hover:bg-gray-50 transition-colors w-full text-left"
      >
        <div className="w-12 h-12 rounded-lg bg-gray-100 flex-shrink-0 overflow-hidden">
          {imageUrl ? (
            <img src={imageUrl} alt="" className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-gray-400 text-lg font-bold">
              {recipe.name?.[0] || '?'}
            </div>
          )}
        </div>
        <div className="min-w-0">
          <p className="text-sm font-medium text-gray-900 truncate">{recipe.name}</p>
          {recipe.total_time && (
            <p className="text-xs text-gray-500">{recipe.total_time}</p>
          )}
        </div>
      </button>
    )
  }

  return (
    <div
      onClick={onClick}
      className="card cursor-pointer hover:shadow-md transition-shadow group"
    >
      {/* Image */}
      <div className="aspect-[4/3] bg-gray-100 overflow-hidden">
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={recipe.name}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            loading="lazy"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-gray-300">
            <span className="text-5xl font-bold">{recipe.name?.[0] || '?'}</span>
          </div>
        )}
      </div>

      {/* Info */}
      <div className="p-3">
        <h3 className="font-medium text-gray-900 line-clamp-2 text-sm leading-snug">
          {recipe.name}
        </h3>
        <div className="flex items-center justify-between mt-2">
          {recipe.total_time && (
            <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">
              {recipe.total_time}
            </span>
          )}
          <StarRating rating={recipe.rating} />
        </div>
        <CategoryPills categories={recipe.categories} />
      </div>
    </div>
  )
}
