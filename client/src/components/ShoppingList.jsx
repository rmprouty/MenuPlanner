import { useState, useEffect } from 'react'

export default function ShoppingList({ currentPlanId }) {
  const [items, setItems] = useState([])
  const [checked, setChecked] = useState(new Set())
  const [loading, setLoading] = useState(true)
  const [planId, setPlanId] = useState(currentPlanId)
  const [plans, setPlans] = useState([])
  const [editingItem, setEditingItem] = useState(null)
  const [newItemName, setNewItemName] = useState('')
  const [showInstacart, setShowInstacart] = useState(false)
  const [instacartLinks, setInstacartLinks] = useState([])

  // Load approved plans to pick from
  useEffect(() => {
    fetch('/api/meal-plans?status=approved')
      .then(r => r.json())
      .then(data => {
        setPlans(data)
        if (!planId && data.length > 0) {
          setPlanId(data[0].id)
        }
      })
      .catch(() => {})
  }, [])

  // Load shopping list when plan changes
  useEffect(() => {
    if (!planId) {
      setLoading(false)
      return
    }
    setLoading(true)
    fetch(`/api/meal-plans/${planId}/shopping-list`)
      .then(r => r.json())
      .then(data => {
        if (data.items) {
          setItems(data.items)
        }
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [planId])

  const toggleCheck = (index) => {
    setChecked(prev => {
      const next = new Set(prev)
      if (next.has(index)) next.delete(index)
      else next.add(index)
      return next
    })
  }

  const removeItem = (index) => {
    const newItems = items.filter((_, i) => i !== index)
    setItems(newItems)
    saveItems(newItems)
  }

  const addItem = () => {
    if (!newItemName.trim()) return
    const newItems = [...items, {
      name: newItemName.trim(),
      quantity: null,
      unit: null,
      category: 'Other',
      recipes: ['Manual'],
    }]
    setItems(newItems)
    saveItems(newItems)
    setNewItemName('')
  }

  const updateQuantity = (index, quantity) => {
    const newItems = [...items]
    newItems[index] = { ...newItems[index], quantity: parseFloat(quantity) || null }
    setItems(newItems)
    saveItems(newItems)
    setEditingItem(null)
  }

  const saveItems = (itemsToSave) => {
    if (!planId) return
    fetch(`/api/meal-plans/${planId}/shopping-list`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: itemsToSave }),
    }).catch(() => {})
  }

  const loadInstacartLinks = async () => {
    if (!planId) return
    try {
      const res = await fetch(`/api/meal-plans/${planId}/instacart-links`)
      const data = await res.json()
      setInstacartLinks(data)
      setShowInstacart(true)
    } catch {}
  }

  const copyListToClipboard = () => {
    const text = groupedItems.map(([category, catItems]) =>
      `${category}\n${catItems.map(item =>
        `  ${item.quantity ? item.quantity : ''} ${item.unit || ''} ${item.name}`.trim()
      ).join('\n')}`
    ).join('\n\n')
    navigator.clipboard.writeText(text)
  }

  // Group items by category
  const groupedItems = Object.entries(
    items.reduce((groups, item, index) => {
      const cat = item.category || 'Other'
      if (!groups[cat]) groups[cat] = []
      groups[cat].push({ ...item, _index: index })
      return groups
    }, {})
  ).sort(([a], [b]) => a.localeCompare(b))

  if (loading) return <div className="text-center py-12 text-gray-500">Loading shopping list...</div>

  if (!planId) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-500 mb-2">No approved meal plan found.</p>
        <p className="text-gray-400 text-sm">Create and approve a meal plan first.</p>
      </div>
    )
  }

  if (showInstacart) {
    return (
      <div>
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-bold text-gray-900">Shop on Instacart</h2>
          <button onClick={() => setShowInstacart(false)} className="btn-secondary text-sm">
            ← Back to List
          </button>
        </div>
        <p className="text-sm text-gray-500 mb-4">
          Click each ingredient to search for it on Instacart and add it to your cart.
        </p>
        {Object.entries(
          instacartLinks.reduce((groups, link) => {
            const cat = link.category || 'Other'
            if (!groups[cat]) groups[cat] = []
            groups[cat].push(link)
            return groups
          }, {})
        ).sort(([a], [b]) => a.localeCompare(b)).map(([category, links]) => (
          <div key={category} className="mb-6">
            <h3 className="font-bold text-gray-700 mb-2 text-sm uppercase tracking-wide">{category}</h3>
            <div className="space-y-1">
              {links.map((link, i) => (
                <a
                  key={i}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between p-2 rounded-lg hover:bg-emerald-50 transition-colors group"
                >
                  <span className="text-gray-900 group-hover:text-emerald-700">
                    {link.quantity && `${link.quantity} `}
                    {link.unit && `${link.unit} `}
                    {link.name}
                  </span>
                  <span className="text-emerald-600 text-sm opacity-0 group-hover:opacity-100 transition-opacity">
                    Search →
                  </span>
                </a>
              ))}
            </div>
          </div>
        ))}
      </div>
    )
  }

  return (
    <div>
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-6">
        <div>
          <h2 className="text-lg font-bold text-gray-900">Shopping List</h2>
          {plans.length > 1 && (
            <select
              value={planId}
              onChange={(e) => setPlanId(parseInt(e.target.value))}
              className="mt-1 text-sm border border-gray-300 rounded-lg px-2 py-1"
            >
              {plans.map(p => (
                <option key={p.id} value={p.id}>Week of {p.week_label}</option>
              ))}
            </select>
          )}
        </div>
        <div className="flex gap-2 no-print">
          <button onClick={copyListToClipboard} className="btn-secondary text-sm">
            Copy List
          </button>
          <button onClick={() => window.print()} className="btn-secondary text-sm">
            Print
          </button>
          <button onClick={loadInstacartLinks} className="btn-primary text-sm">
            Shop on Instacart
          </button>
        </div>
      </div>

      {/* Add item */}
      <div className="flex gap-2 mb-6 no-print">
        <input
          type="text"
          placeholder="Add an item..."
          value={newItemName}
          onChange={(e) => setNewItemName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && addItem()}
          className="flex-1 px-3 py-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none text-sm"
        />
        <button onClick={addItem} className="btn-primary text-sm">Add</button>
      </div>

      {/* Grouped items */}
      {items.length === 0 ? (
        <p className="text-gray-500 text-center py-8">Shopping list is empty.</p>
      ) : (
        groupedItems.map(([category, catItems]) => (
          <div key={category} className="mb-6">
            <h3 className="font-bold text-gray-700 mb-2 text-sm uppercase tracking-wide border-b border-gray-200 pb-1">
              {category}
            </h3>
            <ul className="space-y-1">
              {catItems.map((item) => (
                <li
                  key={item._index}
                  className={`flex items-center gap-3 py-2 px-2 rounded-lg hover:bg-gray-50 group ${
                    checked.has(item._index) ? 'opacity-50' : ''
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked.has(item._index)}
                    onChange={() => toggleCheck(item._index)}
                    className="w-5 h-5 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <div className="flex-1 min-w-0">
                    <span className={`text-sm ${checked.has(item._index) ? 'line-through text-gray-400' : 'text-gray-900'}`}>
                      {editingItem === item._index ? (
                        <input
                          type="number"
                          defaultValue={item.quantity || ''}
                          onBlur={(e) => updateQuantity(item._index, e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && updateQuantity(item._index, e.target.value)}
                          className="w-16 px-1 py-0.5 border rounded mr-1 text-sm"
                          autoFocus
                        />
                      ) : (
                        <span
                          onClick={() => setEditingItem(item._index)}
                          className="cursor-pointer"
                        >
                          {item.quantity != null && <strong>{formatQuantity(item.quantity)} </strong>}
                          {item.unit && <span>{item.unit} </span>}
                        </span>
                      )}
                      {item.name}
                    </span>
                    {item.recipes && item.recipes.length > 0 && (
                      <p className="text-xs text-gray-400 mt-0.5">
                        {item.recipes.join(', ')}
                      </p>
                    )}
                  </div>
                  <button
                    onClick={() => removeItem(item._index)}
                    className="text-gray-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity no-print"
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))
      )}
    </div>
  )
}

function formatQuantity(q) {
  if (q == null) return ''
  if (q === Math.floor(q)) return q.toString()
  // Try common fractions
  const frac = q - Math.floor(q)
  const base = Math.floor(q)
  const fracs = { 0.25: '¼', 0.33: '⅓', 0.5: '½', 0.67: '⅔', 0.75: '¾', 0.125: '⅛' }
  for (const [val, sym] of Object.entries(fracs)) {
    if (Math.abs(frac - parseFloat(val)) < 0.05) {
      return base > 0 ? `${base} ${sym}` : sym
    }
  }
  return q.toFixed(1)
}
