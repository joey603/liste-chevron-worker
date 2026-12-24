import { FormEvent, useMemo, useState } from 'react'
import { FIRST_AID_DEFAULT_ITEMS } from './firstAidDefaults'
import {
  createId,
  formatFirstAidDate,
  isFirstAidAlert,
  isFirstAidExpired,
  isFirstAidMissing,
  localDateKey,
  normalizeFirstAidQuantity,
  type FirstAidItem,
} from './types'

type Draft = { name: string; quantity: number; expiresOn: string }

const emptyDraft: Draft = { name: '', quantity: 1, expiresOn: '' }

type Props = {
  items: FirstAidItem[]
  todayKey?: string
  onChange: (next: FirstAidItem[], message?: string) => void | Promise<void>
  toastMessage?: string | null
}

function compareItems(a: FirstAidItem, b: FirstAidItem, todayKey: string) {
  const aAlert = isFirstAidAlert(a, todayKey)
  const bAlert = isFirstAidAlert(b, todayKey)
  if (aAlert !== bAlert) return aAlert ? -1 : 1
  if (a.expiresOn && b.expiresOn && a.expiresOn !== b.expiresOn) {
    return a.expiresOn < b.expiresOn ? -1 : 1
  }
  if (Boolean(a.expiresOn) !== Boolean(b.expiresOn)) {
    return a.expiresOn ? -1 : 1
  }
  return a.name.localeCompare(b.name, 'he')
}

export default function FirstAidPanel({
  items,
  todayKey = localDateKey(),
  onChange,
  toastMessage,
}: Props) {
  const [showAdd, setShowAdd] = useState(false)
  const [draft, setDraft] = useState<Draft>(emptyDraft)
  const [editing, setEditing] = useState<FirstAidItem | null>(null)
  const [search, setSearch] = useState('')

  const expiredCount = useMemo(
    () => items.filter((item) => isFirstAidExpired(item, todayKey)).length,
    [items, todayKey],
  )
  const missingCount = useMemo(
    () => items.filter(isFirstAidMissing).length,
    [items],
  )
  const totalUnits = useMemo(
    () => items.reduce((sum, item) => sum + item.quantity, 0),
    [items],
  )

  const sorted = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = [...items].sort((a, b) => compareItems(a, b, todayKey))
    if (!q) return list
    return list.filter((item) => item.name.toLowerCase().includes(q))
  }, [items, search, todayKey])

  function closeAdd() {
    setShowAdd(false)
    setDraft(emptyDraft)
  }

  function submitAdd(e: FormEvent) {
    e.preventDefault()
    const name = draft.name.trim()
    if (!name) return
    const next: FirstAidItem = {
      id: createId(),
      name,
      quantity: normalizeFirstAidQuantity(draft.quantity),
      expiresOn: draft.expiresOn,
      updatedAt: new Date().toISOString(),
    }
    void onChange([...items, next], 'המוצר נוסף')
    closeAdd()
  }

  function submitEdit(e: FormEvent) {
    e.preventDefault()
    if (!editing) return
    const name = editing.name.trim()
    if (!name) return
    void onChange(
      items.map((item) =>
        item.id === editing.id
          ? {
              ...editing,
              name,
              quantity: normalizeFirstAidQuantity(editing.quantity),
              updatedAt: new Date().toISOString(),
            }
          : item,
      ),
      'המוצר עודכן',
    )
    setEditing(null)
  }

  function importDefaults() {
    const existing = new Set(
      items.map((item) => item.name.trim().toLowerCase()),
    )
    const now = new Date().toISOString()
    const toAdd: FirstAidItem[] = FIRST_AID_DEFAULT_ITEMS.filter(
      (entry) => !existing.has(entry.name.toLowerCase()),
    ).map((entry) => ({
      id: createId(),
      name: entry.name,
      quantity: entry.quantity,
      expiresOn: '',
      updatedAt: now,
    }))
    if (toAdd.length === 0) {
      window.alert('כל פריטי הרשימה כבר קיימים בתיק.')
      return
    }
    if (
      !window.confirm(
        `להוסיף ${toAdd.length} פריטים מרשימת הציוד הסטנדרטית? (ללא תאריכי תפוגה — ניתן להשלים בעריכה)`,
      )
    ) {
      return
    }
    void onChange([...items, ...toAdd], `נוספו ${toAdd.length} פריטים`)
  }

  function removeItem(item: FirstAidItem) {
    if (!window.confirm(`להסיר את «${item.name || 'ללא שם'}»?`)) return
    void onChange(
      items.filter((entry) => entry.id !== item.id),
      'המוצר הוסר',
    )
  }

  function renderFields(
    value: Draft,
    setValue: (next: Draft) => void,
    idPrefix: string,
  ) {
    return (
      <>
        <div className="field">
          <label htmlFor={`${idPrefix}-name`}>שם המוצר</label>
          <input
            id={`${idPrefix}-name`}
            value={value.name}
            onChange={(e) => setValue({ ...value, name: e.target.value })}
            placeholder="תחבושת אישית, חוסם עורקים…"
            autoFocus
            autoComplete="off"
            dir="auto"
          />
        </div>
        <div className="field">
          <label htmlFor={`${idPrefix}-qty`}>כמות</label>
          <input
            id={`${idPrefix}-qty`}
            type="number"
            min={0}
            max={9999}
            inputMode="numeric"
            value={value.quantity}
            onChange={(e) =>
              setValue({
                ...value,
                quantity: normalizeFirstAidQuantity(e.target.value),
              })
            }
          />
        </div>
        <div className="field">
          <label htmlFor={`${idPrefix}-date`}>פג תוקף</label>
          <input
            id={`${idPrefix}-date`}
            type="date"
            value={value.expiresOn}
            onChange={(e) => setValue({ ...value, expiresOn: e.target.value })}
          />
        </div>
      </>
    )
  }

  return (
    <main className="main-panel first-aid-panel">
      <header className="main-header">
        <div className="brand">
          <h1>תיק עזרה ראשונה</h1>
          <p>
            מעקב אחר מוצרי עזרה ראשונה ותאריכי התפוגה שלהם
            {items.length > 0 ? (
              <span>
                {' '}
                · {items.length} מוצרים · {totalUnits} יחידות
              </span>
            ) : null}
            {expiredCount > 0 ? (
              <span className="first-aid-header-alert">
                {' '}
                · {expiredCount} פגי תוקף
              </span>
            ) : null}
            {missingCount > 0 ? (
              <span className="first-aid-header-alert">
                {' '}
                · {missingCount} חסרים
              </span>
            ) : null}
          </p>
        </div>
        <div className="main-header-actions">
          <button
            type="button"
            className="btn btn-ghost"
            style={{ width: 'auto' }}
            onClick={importDefaults}
          >
            ייבוא רשימת ציוד
          </button>
          <button
            type="button"
            className="btn btn-primary"
            style={{ width: 'auto' }}
            onClick={() => {
              setDraft(emptyDraft)
              setShowAdd(true)
            }}
          >
            + הוספת מוצר
          </button>
        </div>
      </header>

      <div className="panel first-aid-list-panel">
        <div className="first-aid-toolbar">
          <label className="field">
            <span className="info-search-label">חיפוש</span>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="חיפוש לפי שם המוצר…"
              autoComplete="off"
            />
          </label>
        </div>

        {sorted.length === 0 ? (
          <div className="first-aid-empty">
            {items.length === 0
              ? 'אין מוצרים בתיק עדיין. לחצו על «הוספת מוצר».'
              : 'לא נמצאו תוצאות לחיפוש.'}
          </div>
        ) : (
          <div className="first-aid-table-wrap">
            <table className="first-aid-table">
              <thead>
                <tr>
                  <th className="col-num">מס׳</th>
                  <th>שם המוצר</th>
                  <th className="col-qty">כמות</th>
                  <th className="col-date">פג תוקף</th>
                  <th className="col-status">סטטוס</th>
                  <th className="col-actions"> </th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((item, index) => {
                  const expired = isFirstAidExpired(item, todayKey)
                  const missing = isFirstAidMissing(item)
                  return (
                    <tr
                      key={item.id}
                      className={
                        expired || missing ? 'is-expired' : undefined
                      }
                    >
                      <td className="col-num">{index + 1}</td>
                      <td className="first-aid-name" dir="rtl">
                        {item.name || 'ללא שם'}
                      </td>
                      <td className="col-qty">
                        <span className="first-aid-qty">
                          {item.quantity}
                          {missing ? (
                            <span className="first-aid-missing-badge">
                              חסר
                            </span>
                          ) : null}
                        </span>
                      </td>
                      <td className="col-date" dir="ltr">
                        {formatFirstAidDate(item.expiresOn)}
                      </td>
                      <td className="col-status">
                        {expired ? (
                          <span className="first-aid-status is-expired">
                            פג תוקף
                          </span>
                        ) : item.expiresOn ? (
                          <span className="first-aid-status is-valid">
                            בתוקף
                          </span>
                        ) : (
                          <span className="first-aid-status">ללא תאריך</span>
                        )}
                      </td>
                      <td className="col-actions">
                        <div className="first-aid-actions">
                          <button
                            type="button"
                            className="btn btn-ghost"
                            onClick={() => setEditing({ ...item })}
                          >
                            עריכה
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger"
                            onClick={() => removeItem(item)}
                          >
                            הסרה
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        {toastMessage ? <div className="toast">{toastMessage}</div> : null}
      </div>

      {showAdd ? (
        <div className="modal-backdrop" onClick={closeAdd}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>הוספת מוצר</h3>
            <form onSubmit={submitAdd}>
              {renderFields(draft, setDraft, 'first-aid-add')}
              <div className="modal-actions">
                <button type="button" className="btn btn-ghost" onClick={closeAdd}>
                  ביטול
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ width: 'auto' }}
                  disabled={!draft.name.trim()}
                >
                  שמירה
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {editing ? (
        <div className="modal-backdrop" onClick={() => setEditing(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>עריכת מוצר</h3>
            <form onSubmit={submitEdit}>
              {renderFields(
                editing,
                (next) => setEditing({ ...editing, ...next }),
                'first-aid-edit',
              )}
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setEditing(null)}
                >
                  ביטול
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ width: 'auto' }}
                  disabled={!editing.name.trim()}
                >
                  שמירה
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </main>
  )
}
