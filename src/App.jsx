import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  BarChart3,
  CalendarDays,
  Camera,
  Database,
  Download,
  FileDown,
  FileUp,
  LogIn,
  LogOut,
  NotebookPen,
  Save,
  Search,
  Trash2,
  Upload,
  Video,
  WifiOff,
  X,
} from 'lucide-react'
import './App.css'
import {
  ACTIVITY_SUGGESTIONS,
  CATEGORY_OPTIONS,
  getCategoryLabel,
  getItemsForCategory,
  getTypesForSelection,
} from './data/farmCatalog'
import {
  calculateTotal,
  downloadTextFile,
  entriesToCsv,
  entriesToJson,
  formatCurrency,
  formatNumber,
  mediaTypeFromFile,
  normalizeRemoteEntry,
  parseImportedText,
  safeFileName,
  todayInputValue,
} from './lib/dataTools'
import { FARM_MEDIA_BUCKET, isSupabaseConfigured, supabase } from './lib/supabaseClient'

const LOCAL_STORAGE_KEY = 'birunda-farm-entries-v1'

function createInitialForm() {
  const category = 'agricultural'
  const item = getItemsForCategory(category)[0] ?? ''
  const itemType = getTypesForSelection(category, item)[0] ?? ''

  return {
    entryDate: todayInputValue(),
    category,
    item,
    itemType,
    activity: '',
    quantity: '',
    rate: '',
    vendor: '',
    remarks: '',
    notes: '',
  }
}

function App() {
  const importInputRef = useRef(null)
  const mediaInputRef = useRef(null)

  const [entries, setEntries] = useState(() => sortEntries(readStoredEntries()))
  const [form, setForm] = useState(createInitialForm)
  const [pendingFiles, setPendingFiles] = useState([])
  const [searchTerm, setSearchTerm] = useState('')
  const [session, setSession] = useState(null)
  const [authForm, setAuthForm] = useState({ email: '', password: '' })
  const [message, setMessage] = useState({
    type: 'info',
    text: isSupabaseConfigured
      ? 'Sign in to save records, pictures, and videos to Supabase.'
      : 'Local mode is ready. Add Supabase details in .env to save online.',
  })
  const [isLoading, setIsLoading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [isAuthLoading, setIsAuthLoading] = useState(false)

  const totalCost = calculateTotal(form.quantity, form.rate)
  const itemOptions = getItemsForCategory(form.category)
  const typeOptions = getTypesForSelection(form.category, form.item)
  const isRemoteMode = Boolean(isSupabaseConfigured && session)

  const loadLocalEntries = useCallback(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEY) ?? '[]')
      setEntries(sortEntries(stored))
    } catch {
      setEntries([])
      setMessage({
        type: 'warning',
        text: 'Local records could not be read, so a fresh list has been opened.',
      })
    }
  }, [])

  const loadRemoteEntries = useCallback(async () => {
    if (!supabase) return
    setIsLoading(true)

    const { data, error } = await supabase
      .from('farm_entries')
      .select('*, farm_entry_media(*)')
      .order('entry_date', { ascending: false })
      .order('created_at', { ascending: false })

    if (error) {
      setMessage({
        type: 'warning',
        text: `Supabase records could not be loaded: ${error.message}`,
      })
      setIsLoading(false)
      return
    }

    const hydrated = await Promise.all(
      (data ?? []).map(async (row) => {
        const media = await Promise.all(
          (row.farm_entry_media ?? []).map(async (file) => {
            const { data: signed } = await supabase.storage
              .from(FARM_MEDIA_BUCKET)
              .createSignedUrl(file.storage_path, 60 * 60)

            return {
              ...file,
              signedUrl: signed?.signedUrl ?? '',
            }
          }),
        )

        return normalizeRemoteEntry({ ...row, farm_entry_media: media })
      }),
    )

    setEntries(sortEntries(hydrated))
    setIsLoading(false)
  }, [])

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      return undefined
    }

    let isMounted = true

    supabase.auth.getSession().then(({ data }) => {
      if (isMounted) setSession(data.session)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
    })

    return () => {
      isMounted = false
      subscription.unsubscribe()
    }
  }, [loadLocalEntries])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (isRemoteMode) {
        loadRemoteEntries()
      } else {
        loadLocalEntries()
      }
    }, 0)

    return () => window.clearTimeout(timer)
  }, [isRemoteMode, loadLocalEntries, loadRemoteEntries])

  const filteredEntries = useMemo(() => {
    const query = searchTerm.trim().toLowerCase()
    if (!query) return entries

    return entries.filter((entry) =>
      [
        getCategoryLabel(entry.category),
        entry.item,
        entry.itemType,
        entry.activity,
        entry.vendor,
        entry.remarks,
        entry.notes,
      ]
        .join(' ')
        .toLowerCase()
        .includes(query),
    )
  }, [entries, searchTerm])

  const analytics = useMemo(() => {
    const categoryTotals = CATEGORY_OPTIONS.map((category) => {
      const total = entries
        .filter((entry) => entry.category === category.value)
        .reduce((sum, entry) => sum + Number(entry.totalCost ?? 0), 0)
      return { ...category, total }
    })

    const grandTotal = categoryTotals.reduce((sum, category) => sum + category.total, 0)
    const topCategory =
      categoryTotals.reduce(
        (top, category) => (category.total > top.total ? category : top),
        categoryTotals[0],
      ) ?? categoryTotals[0]

    return {
      categoryTotals,
      grandTotal,
      entryCount: entries.length,
      mediaCount: entries.reduce((count, entry) => count + (entry.media?.length ?? 0), 0),
      topCategory,
    }
  }, [entries])

  function updateFormField(name, value) {
    setForm((current) => {
      const next = { ...current, [name]: value }

      if (name === 'category') {
        const firstItem = getItemsForCategory(value)[0] ?? ''
        next.item = firstItem
        next.itemType = getTypesForSelection(value, firstItem)[0] ?? ''
      }

      if (name === 'item') {
        next.itemType = getTypesForSelection(next.category, value)[0] ?? ''
      }

      return next
    })
  }

  function saveEntriesLocally(nextEntries) {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(nextEntries))
    setEntries(sortEntries(nextEntries))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setIsSaving(true)

    const entry = {
      id: crypto.randomUUID(),
      entryDate: form.entryDate,
      category: form.category,
      item: form.item,
      itemType: form.itemType,
      activity: form.activity.trim(),
      quantity: Number(form.quantity) || 0,
      rate: Number(form.rate) || 0,
      totalCost,
      vendor: form.vendor.trim(),
      remarks: form.remarks.trim(),
      notes: form.notes.trim(),
      createdAt: new Date().toISOString(),
      media: pendingFiles.map((file) => ({
        id: file.id,
        file_name: file.name,
        media_type: file.mediaType,
        mime_type: file.mimeType,
        size_bytes: file.size,
        signedUrl: file.previewUrl,
      })),
    }

    if (isRemoteMode) {
      const { data, error } = await supabase
        .from('farm_entries')
        .insert(toDatabasePayload(entry))
        .select()
        .single()

      if (error) {
        setMessage({ type: 'warning', text: `Record was not saved: ${error.message}` })
        setIsSaving(false)
        return
      }

      let mediaWarning = null
      try {
        await uploadEntryMedia(data.id, pendingFiles, session.user.id)
      } catch (error) {
        mediaWarning = {
          type: 'warning',
          text: `The record was saved, but a media upload failed: ${error.message}`,
        }
      }

      await loadRemoteEntries()
      setMessage(mediaWarning ?? { type: 'success', text: 'Record saved to Supabase.' })
    } else {
      saveEntriesLocally([entry, ...entries])
      setMessage({ type: 'success', text: 'Record saved on this computer.' })
    }

    clearPendingFiles()
    setForm(createInitialForm())
    setIsSaving(false)
  }

  async function uploadEntryMedia(entryId, files, userId) {
    for (const file of files) {
      const path = buildStoragePath(userId, entryId, file.file.name)
      const { error: uploadError } = await supabase.storage
        .from(FARM_MEDIA_BUCKET)
        .upload(path, file.file, {
          cacheControl: '3600',
          contentType: file.mimeType,
          upsert: false,
        })

      if (uploadError) throw uploadError

      const { error: mediaError } = await supabase.from('farm_entry_media').insert({
        entry_id: entryId,
        storage_path: path,
        file_name: file.name,
        media_type: file.mediaType,
        mime_type: file.mimeType,
        size_bytes: file.size,
      })

      if (mediaError) throw mediaError
    }
  }

  function handleMediaSelection(event) {
    const selected = Array.from(event.target.files ?? [])
      .filter((file) => file.type.startsWith('image/') || file.type.startsWith('video/'))
      .map((file) => ({
        id: crypto.randomUUID(),
        file,
        name: file.name,
        mediaType: mediaTypeFromFile(file),
        mimeType: file.type,
        size: file.size,
        previewUrl: URL.createObjectURL(file),
      }))

    setPendingFiles((current) => [...current, ...selected])
    event.target.value = ''
  }

  function removePendingFile(fileId) {
    setPendingFiles((current) => {
      const file = current.find((item) => item.id === fileId)
      if (file?.previewUrl) URL.revokeObjectURL(file.previewUrl)
      return current.filter((item) => item.id !== fileId)
    })
  }

  function clearPendingFiles() {
    pendingFiles.forEach((file) => {
      if (file.previewUrl) URL.revokeObjectURL(file.previewUrl)
    })
    setPendingFiles([])
  }

  async function handleDeleteEntry(entryId) {
    const entry = entries.find((record) => record.id === entryId)
    if (!entry) return

    const confirmed = window.confirm('Delete this farm record? This cannot be undone.')
    if (!confirmed) return

    if (isRemoteMode) {
      const storagePaths = (entry.media ?? [])
        .map((file) => file.storage_path)
        .filter(Boolean)

      if (storagePaths.length > 0) {
        await supabase.storage.from(FARM_MEDIA_BUCKET).remove(storagePaths)
      }

      const { error } = await supabase.from('farm_entries').delete().eq('id', entryId)
      if (error) {
        setMessage({ type: 'warning', text: `Record could not be deleted: ${error.message}` })
        return
      }

      await loadRemoteEntries()
      setMessage({ type: 'success', text: 'Record deleted.' })
      return
    }

    saveEntriesLocally(entries.filter((record) => record.id !== entryId))
    setMessage({ type: 'success', text: 'Record deleted.' })
  }

  async function handleImport(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    try {
      const text = await file.text()
      const imported = parseImportedText(text, file.name)

      if (isRemoteMode) {
        const { error } = await supabase
          .from('farm_entries')
          .insert(imported.map((entry) => toDatabasePayload(entry)))

        if (error) throw error
        await loadRemoteEntries()
      } else {
        const stamped = imported.map((entry) => ({
          ...entry,
          id: crypto.randomUUID(),
          createdAt: new Date().toISOString(),
          media: [],
        }))
        saveEntriesLocally([...stamped, ...entries])
      }

      setMessage({
        type: 'success',
        text: `${imported.length} record${imported.length === 1 ? '' : 's'} imported.`,
      })
    } catch (error) {
      setMessage({ type: 'warning', text: `Import failed: ${error.message}` })
    }
  }

  function handleExport(format) {
    const date = todayInputValue()

    if (format === 'json') {
      downloadTextFile(`birunda-farm-records-${date}.json`, entriesToJson(entries), 'application/json')
      return
    }

    downloadTextFile(`birunda-farm-records-${date}.csv`, entriesToCsv(entries), 'text/csv')
  }

  async function handleSignIn(event) {
    event.preventDefault()
    if (!supabase) return

    setIsAuthLoading(true)
    const { error } = await supabase.auth.signInWithPassword({
      email: authForm.email,
      password: authForm.password,
    })

    setIsAuthLoading(false)
    if (error) {
      setMessage({ type: 'warning', text: `Sign in failed: ${error.message}` })
    } else {
      setMessage({ type: 'success', text: 'Signed in. Supabase records are loading.' })
    }
  }

  async function handleSignUp() {
    if (!supabase) return

    setIsAuthLoading(true)
    const { error } = await supabase.auth.signUp({
      email: authForm.email,
      password: authForm.password,
    })

    setIsAuthLoading(false)
    if (error) {
      setMessage({ type: 'warning', text: `Account could not be created: ${error.message}` })
    } else {
      setMessage({
        type: 'success',
        text: 'Account created. Check email confirmation if your Supabase project requires it.',
      })
    }
  }

  async function handleSignOut() {
    if (!supabase) return
    await supabase.auth.signOut()
    setSession(null)
    loadLocalEntries()
    setMessage({ type: 'info', text: 'Signed out. Local records are shown.' })
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <div>
          <p className="farm-kicker">Kitale farm records</p>
          <h1>Birunda Farm</h1>
          <p className="header-copy">Simple input, clear costs, and useful farm analytics.</p>
        </div>
        <div className="status-stack" aria-live="polite">
          <span className={`sync-status ${isRemoteMode ? 'is-online' : 'is-local'}`}>
            {isRemoteMode ? <Database size={18} /> : <WifiOff size={18} />}
            {isRemoteMode ? 'Saving to Supabase' : 'Local computer mode'}
          </span>
          {isRemoteMode && (
            <button type="button" className="quiet-button" onClick={handleSignOut}>
              <LogOut size={18} />
              Sign out
            </button>
          )}
        </div>
      </header>

      {isSupabaseConfigured && !session && (
        <form className="auth-strip" onSubmit={handleSignIn}>
          <div>
            <strong>Supabase sign in</strong>
            <span>Use this when you want records and media saved online.</span>
          </div>
          <label>
            Email
            <input
              type="email"
              value={authForm.email}
              onChange={(event) => setAuthForm({ ...authForm, email: event.target.value })}
              placeholder="manager@example.com"
            />
          </label>
          <label>
            Password
            <input
              type="password"
              value={authForm.password}
              onChange={(event) => setAuthForm({ ...authForm, password: event.target.value })}
              placeholder="Password"
            />
          </label>
          <button type="submit" className="primary-button" disabled={isAuthLoading}>
            <LogIn size={18} />
            Sign in
          </button>
          <button type="button" className="secondary-button" onClick={handleSignUp} disabled={isAuthLoading}>
            Create account
          </button>
        </form>
      )}

      <section className={`message-line ${message.type}`}>
        <NotebookPen size={18} />
        <span>{message.text}</span>
      </section>

      <main className="workspace">
        <section className="entry-panel" aria-labelledby="entry-title">
          <div className="section-heading">
            <div>
              <p className="section-label">New record</p>
              <h2 id="entry-title">Data input</h2>
            </div>
            <span className="total-pill">{formatCurrency(totalCost)}</span>
          </div>

          <form className="entry-form" onSubmit={handleSubmit}>
            <label>
              Date
              <span className="input-wrap">
                <CalendarDays size={18} />
                <input
                  type="date"
                  value={form.entryDate}
                  onChange={(event) => updateFormField('entryDate', event.target.value)}
                  required
                />
              </span>
            </label>

            <label>
              Category
              <select
                value={form.category}
                onChange={(event) => updateFormField('category', event.target.value)}
              >
                {CATEGORY_OPTIONS.map((category) => (
                  <option key={category.value} value={category.value}>
                    {category.label}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Item
              <select value={form.item} onChange={(event) => updateFormField('item', event.target.value)}>
                {itemOptions.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Type
              <select
                value={form.itemType}
                onChange={(event) => updateFormField('itemType', event.target.value)}
              >
                {typeOptions.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Activity
              <input
                list="activity-suggestions"
                value={form.activity}
                onChange={(event) => updateFormField('activity', event.target.value)}
                placeholder="e.g. Purchase, feeding, field work"
              />
              <datalist id="activity-suggestions">
                {ACTIVITY_SUGGESTIONS.map((activity) => (
                  <option key={activity} value={activity} />
                ))}
              </datalist>
            </label>

            <label>
              Quantity
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.quantity}
                onChange={(event) => updateFormField('quantity', event.target.value)}
                placeholder="0"
                required
              />
            </label>

            <label>
              Rate
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.rate}
                onChange={(event) => updateFormField('rate', event.target.value)}
                placeholder="0"
                required
              />
            </label>

            <label>
              Total cost
              <input type="text" value={formatCurrency(totalCost)} readOnly aria-live="polite" />
            </label>

            <label>
              Vendor
              <input
                value={form.vendor}
                onChange={(event) => updateFormField('vendor', event.target.value)}
                placeholder="Supplier or person paid"
              />
            </label>

            <label className="wide-field">
              Remarks
              <textarea
                value={form.remarks}
                onChange={(event) => updateFormField('remarks', event.target.value)}
                placeholder="Short remark for this entry"
                rows="3"
              />
            </label>

            <label className="wide-field">
              Notes
              <textarea
                value={form.notes}
                onChange={(event) => updateFormField('notes', event.target.value)}
                placeholder="Longer notes, observations, or follow-up work"
                rows="4"
              />
            </label>

            <div className="media-box wide-field">
              <div>
                <strong>Pictures and videos</strong>
                <span>Attach field photos, receipts, animal videos, or transport proof.</span>
              </div>
              <input
                ref={mediaInputRef}
                type="file"
                accept="image/*,video/*"
                multiple
                hidden
                onChange={handleMediaSelection}
              />
              <button type="button" className="secondary-button" onClick={() => mediaInputRef.current?.click()}>
                <Upload size={18} />
                Add media
              </button>
            </div>

            {pendingFiles.length > 0 && (
              <div className="media-preview wide-field">
                {pendingFiles.map((file) => (
                  <div className="media-thumb" key={file.id}>
                    {file.mediaType === 'image' ? (
                      <img src={file.previewUrl} alt={file.name} />
                    ) : (
                      <video src={file.previewUrl} aria-label={file.name} muted />
                    )}
                    <span>{file.name}</span>
                    <button type="button" aria-label={`Remove ${file.name}`} onClick={() => removePendingFile(file.id)}>
                      <X size={16} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <button className="save-button wide-field" type="submit" disabled={isSaving}>
              <Save size={20} />
              {isSaving ? 'Saving...' : 'Save farm record'}
            </button>
          </form>
        </section>

        <aside className="analytics-panel" aria-labelledby="analytics-title">
          <div className="section-heading">
            <div>
              <p className="section-label">Overview</p>
              <h2 id="analytics-title">Farm analytics</h2>
            </div>
            <BarChart3 size={26} />
          </div>

          <div className="metric-grid">
            <div>
              <span>Total cost</span>
              <strong>{formatCurrency(analytics.grandTotal)}</strong>
            </div>
            <div>
              <span>Records</span>
              <strong>{analytics.entryCount}</strong>
            </div>
            <div>
              <span>Media files</span>
              <strong>{analytics.mediaCount}</strong>
            </div>
            <div>
              <span>Largest category</span>
              <strong>{analytics.topCategory?.label ?? 'None'}</strong>
            </div>
          </div>

          <div className="category-bars">
            {analytics.categoryTotals.map((category) => {
              const width =
                analytics.grandTotal > 0 ? `${Math.max((category.total / analytics.grandTotal) * 100, 4)}%` : '4%'

              return (
                <div className="bar-row" key={category.value}>
                  <div>
                    <span>{category.label}</span>
                    <strong>{formatCurrency(category.total)}</strong>
                  </div>
                  <div className="bar-track" aria-hidden="true">
                    <span style={{ width }} />
                  </div>
                </div>
              )
            })}
          </div>
        </aside>
      </main>

      <section className="records-panel" aria-labelledby="records-title">
        <div className="records-toolbar">
          <div>
            <p className="section-label">Saved records</p>
            <h2 id="records-title">Entries</h2>
          </div>

          <div className="toolbar-actions">
            <label className="search-field">
              <Search size={18} />
              <input
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                placeholder="Search records"
              />
            </label>
            <input
              ref={importInputRef}
              type="file"
              accept=".csv,.json,text/csv,application/json"
              hidden
              onChange={handleImport}
            />
            <button type="button" className="secondary-button" onClick={() => importInputRef.current?.click()}>
              <FileUp size={18} />
              Import
            </button>
            <button type="button" className="secondary-button" onClick={() => handleExport('csv')}>
              <FileDown size={18} />
              CSV
            </button>
            <button type="button" className="secondary-button" onClick={() => handleExport('json')}>
              <Download size={18} />
              JSON
            </button>
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Category</th>
                <th scope="col">Item</th>
                <th scope="col">Type</th>
                <th scope="col">Activity</th>
                <th scope="col">Qty</th>
                <th scope="col">Rate</th>
                <th scope="col">Total</th>
                <th scope="col">Vendor</th>
                <th scope="col">Media</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredEntries.map((entry) => (
                <tr key={entry.id}>
                  <td>{entry.entryDate}</td>
                  <td>{getCategoryLabel(entry.category)}</td>
                  <td>{entry.item}</td>
                  <td>{entry.itemType || '-'}</td>
                  <td>{entry.activity || '-'}</td>
                  <td>{formatNumber(entry.quantity)}</td>
                  <td>{formatCurrency(entry.rate)}</td>
                  <td className="money-cell">{formatCurrency(entry.totalCost)}</td>
                  <td>{entry.vendor || '-'}</td>
                  <td>
                    <MediaSummary media={entry.media ?? []} />
                  </td>
                  <td>
                    <button type="button" className="icon-button" onClick={() => handleDeleteEntry(entry.id)}>
                      <Trash2 size={18} />
                      <span>Delete</span>
                    </button>
                  </td>
                </tr>
              ))}
              {!isLoading && filteredEntries.length === 0 && (
                <tr>
                  <td colSpan="11" className="empty-cell">
                    No records yet. Add the first farm record above.
                  </td>
                </tr>
              )}
              {isLoading && (
                <tr>
                  <td colSpan="11" className="empty-cell">
                    Loading farm records...
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}

function MediaSummary({ media }) {
  const imageCount = media.filter((file) => file.media_type === 'image' || file.mediaType === 'image').length
  const videoCount = media.filter((file) => file.media_type === 'video' || file.mediaType === 'video').length
  const firstPreview = media.find((file) => file.signedUrl)

  if (media.length === 0) return <span className="muted">None</span>

  return (
    <div className="media-summary">
      {firstPreview?.signedUrl && firstPreview.media_type !== 'video' && firstPreview.mediaType !== 'video' && (
        <img src={firstPreview.signedUrl} alt="" />
      )}
      <span>
        {imageCount > 0 && (
          <>
            <Camera size={15} /> {imageCount}
          </>
        )}
        {videoCount > 0 && (
          <>
            <Video size={15} /> {videoCount}
          </>
        )}
      </span>
    </div>
  )
}

function toDatabasePayload(entry) {
  return {
    entry_date: entry.entryDate,
    category: entry.category,
    item: entry.item,
    item_type: entry.itemType,
    activity: entry.activity,
    quantity: Number(entry.quantity) || 0,
    rate: Number(entry.rate) || 0,
    vendor: entry.vendor,
    remarks: entry.remarks,
    notes: entry.notes,
  }
}

function sortEntries(records) {
  return [...records].sort((first, second) => {
    const firstDate = `${first.entryDate ?? ''}T${first.createdAt ?? ''}`
    const secondDate = `${second.entryDate ?? ''}T${second.createdAt ?? ''}`
    return secondDate.localeCompare(firstDate)
  })
}

function readStoredEntries() {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEY) ?? '[]')
  } catch {
    return []
  }
}

function buildStoragePath(userId, entryId, fileName) {
  return `${userId}/${entryId}/${Date.now()}-${safeFileName(fileName)}`
}

export default App
