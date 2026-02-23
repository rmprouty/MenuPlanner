import { useState, useEffect, useCallback } from 'react'
import RecipeCard from './RecipeCard'

export default function RecipeLibrary({ onSelectRecipe }) {
  const [recipes, setRecipes] = useState([])
  const [loading, setLoading] = useState(true)
  const [importing, setImporting] = useState(false)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [categories, setCategories] = useState([])
  const [sort, setSort] = useState('name_asc')
  const [importResult, setImportResult] = useState(null)

  const fetchRecipes = useCallback(() => {
    const params = new URLSearchParams()
    if (search) params.set('search', search)
    if (category) params.set('category', category)
    if (sort) params.set('sort', sort)

    fetch(`/api/recipes?${params}`)
      .then(r => r.json())
      .then(data => {
        setRecipes(data)
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [search, category, sort])

  useEffect(() => {
    fetchRecipes()
  }, [fetchRecipes])

  useEffect(() => {
    fetch('/api/recipes/categories')
      .then(r => r.json())
      .then(setCategories)
      .catch(() => {})
  }, [])

  const handleImport = async () => {
    setImporting(true)
    setImportResult(null)
    try {
      const res = await fetch('/api/recipes/import/scan', { method: 'POST' })
      const data = await res.json()
      setImportResult(data)
      fetchRecipes()
      // Refresh categories
      fetch('/api/recipes/categories').then(r => r.json()).then(setCategories).catch(() => {})
    } catch (err) {
      setImportResult({ error: err.message })
    }
    setImporting(false)
  }

  const handleFileImport = async (e) => {
    const files = e.target.files
    if (!files.length) return

    setImporting(true)
    setImportResult(null)

    const formData = new FormData()
    for (const file of files) {
      formData.append('files', file)
    }

    try {
      const res = await fetch('/api/recipes/import', {
        method: 'POST',
        body: formData,
      })
      const data = await res.json()
      setImportResult(data)
      fetchRecipes()
    } catch (err) {
      setImportResult({ error: err.message })
    }
    setImporting(false)
    e.target.value = ''
  }

  return (
    <div>
      {/* Controls */}
      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <div className="flex-1">
          <input
            type="text"
            placeholder="Search recipes..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full px-4 py-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
          />
        </div>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="px-3 py-2 rounded-lg border border-gray-300 bg-white text-sm"
        >
          <option value="">All Categories</option>
          {categories.map(c => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          className="px-3 py-2 rounded-lg border border-gray-300 bg-white text-sm"
        >
          <option value="name_asc">Name A-Z</option>
          <option value="name_desc">Name Z-A</option>
          <option value="rating">Highest Rated</option>
          <option value="recent">Recently Imported</option>
        </select>
        <button
          onClick={handleImport}
          disabled={importing}
          className="btn-primary whitespace-nowrap"
        >
          {importing ? 'Importing...' : 'Import Recipes'}
        </button>
        <label className="btn-secondary whitespace-nowrap cursor-pointer text-center">
          Upload Files
          <input
            type="file"
            multiple
            accept=".paprikarecipes,.paprikarecipe,.html"
            onChange={handleFileImport}
            className="hidden"
          />
        </label>
      </div>

      {/* Import result message */}
      {importResult && (
        <div className={`mb-4 p-3 rounded-lg text-sm ${importResult.error ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'}`}>
          {importResult.error
            ? `Error: ${importResult.error}`
            : `Imported ${importResult.imported} new recipes, updated ${importResult.updated}. ${importResult.errors?.length ? `${importResult.errors.length} errors.` : ''}`}
          <button onClick={() => setImportResult(null)} className="ml-2 underline">Dismiss</button>
        </div>
      )}

      {/* Recipe grid */}
      {loading ? (
        <div className="text-center py-12 text-gray-500">Loading recipes...</div>
      ) : recipes.length === 0 ? (
        <div className="text-center py-12">
          <p className="text-gray-500 mb-4">No recipes found. Import some recipes to get started!</p>
          <button onClick={handleImport} className="btn-primary">
            Scan & Import from My Recipes
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {recipes.map(recipe => (
            <RecipeCard
              key={recipe.id}
              recipe={recipe}
              onClick={() => onSelectRecipe(recipe.id)}
            />
          ))}
        </div>
      )}
    </div>
  )
}
