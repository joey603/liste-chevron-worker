import {
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
} from 'react'
import {
  createId,
  normalizeProcedures,
  type ProcedureItem,
  type ProcedureSection,
  type ProcedureTone,
} from './types'

const svgProps = {
  width: 26,
  height: 26,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
}

const TONE_ICONS: Record<ProcedureTone, ReactNode> = {
  morning: (
    <svg {...svgProps}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  ),
  afternoon: (
    <svg {...svgProps}>
      <path d="M17 18a5 5 0 0 0-10 0" />
      <path d="M12 9V2M4.2 10.2l1.4 1.4M1 18h2M21 18h2M18.4 11.6l1.4-1.4M23 22H1M16 5l-4 4-4-4" />
    </svg>
  ),
  night: (
    <svg {...svgProps}>
      <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
    </svg>
  ),
  supplier: (
    <svg {...svgProps}>
      <path d="M10 17h4V5H2v12h3" />
      <path d="M20 17h2v-3.3a1 1 0 0 0-.3-.7L18 9h-4v8h1" />
      <circle cx="7.5" cy="17.5" r="2.5" />
      <circle cx="17.5" cy="17.5" r="2.5" />
    </svg>
  ),
  people: (
    <svg {...svgProps}>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" />
    </svg>
  ),
  safety: (
    <svg {...svgProps}>
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  ),
}

const TONE_LABELS: Record<ProcedureTone, string> = {
  morning: 'בוקר (שמש)',
  afternoon: 'צהריים (שקיעה)',
  night: 'לילה (ירח)',
  supplier: 'ספקים (משאית)',
  people: 'אנשים (קבוצה)',
  safety: 'בטיחות (מגן)',
}

const TIME_SEPARATOR = ' | '

/** Une ligne par étape : « HH:MM | texte », et « - détail » sous l'étape. */
function itemsToText(items: ProcedureItem[]): string {
  return items
    .flatMap((item) => [
      item.time ? `${item.time}${TIME_SEPARATOR}${item.text}` : item.text,
      ...item.details.map((detail) => `- ${detail}`),
    ])
    .join('\n')
}

function textToItems(text: string): ProcedureItem[] {
  const items: ProcedureItem[] = []
  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim()
    if (!line) continue
    if (line.startsWith('-')) {
      const detail = line.replace(/^-+\s*/, '')
      if (detail && items.length > 0) items[items.length - 1].details.push(detail)
      continue
    }
    const sep = line.indexOf('|')
    if (sep > 0) {
      items.push({
        time: line.slice(0, sep).trim(),
        text: line.slice(sep + 1).trim(),
        details: [],
      })
    } else {
      items.push({ time: '', text: line, details: [] })
    }
  }
  return items.filter((item) => item.text)
}

const CLOCK_TIME = /^\d{1,2}:\d{2}/

/** Tâche récurrente : a une pastille, mais pas une heure précise (ex. une fréquence). */
function isOngoingItem(item: ProcedureItem): boolean {
  return item.time !== '' && !CLOCK_TIME.test(item.time)
}

function renderItem(item: ProcedureItem, itemIndex: number) {
  return (
    <li key={itemIndex} className="procedure-item">
      <div className="procedure-item-head">
        {item.time ? (
          <span className="procedure-time" dir="auto">
            {item.time}
          </span>
        ) : (
          <span className="scenario-step-num">{itemIndex + 1}</span>
        )}
        <span className="procedure-text" dir="rtl">
          {item.text}
        </span>
      </div>
      {item.details.length > 0 ? (
        <ul className="procedure-details">
          {item.details.map((detail, detailIndex) => (
            <li key={detailIndex} dir="rtl">
              {detail}
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  )
}

type ShiftTone = Extract<ProcedureTone, 'morning' | 'afternoon' | 'night'>

const SHIFTS: { tone: ShiftTone; label: string }[] = [
  { tone: 'morning', label: 'בוקר' },
  { tone: 'afternoon', label: 'צהריים' },
  { tone: 'night', label: 'לילה' },
]

function isShiftTone(tone: ProcedureTone): tone is ShiftTone {
  return SHIFTS.some((shift) => shift.tone === tone)
}

const HOURS_RANGE = /(\d{1,2}):\d{2}\s*[–—-]\s*(\d{1,2}):\d{2}/

/** Garde en cours, d'après les heures écrites en sous-titre de chaque carte (« HH:MM–HH:MM »). */
function currentShift(
  sections: ProcedureSection[],
  now = new Date(),
): ShiftTone | undefined {
  const hour = now.getHours()
  for (const section of sections) {
    if (!isShiftTone(section.tone)) continue
    const match = HOURS_RANGE.exec(section.subtitle)
    if (!match) continue
    const start = Number(match[1])
    const end = Number(match[2])
    const inRange =
      start <= end ? hour >= start && hour < end : hour >= start || hour < end
    if (inRange) return section.tone
  }
  return undefined
}

type Draft = {
  id: string | null
  title: string
  subtitle: string
  tone: ProcedureTone
  warning: string
  items: string
}

const emptyDraft: Draft = {
  id: null,
  title: '',
  subtitle: '',
  tone: 'morning',
  warning: '',
  items: '',
}

type Props = {
  sections: ProcedureSection[]
  onChange: (next: ProcedureSection[], message?: string) => void | Promise<void>
  toastMessage?: string | null
}

export default function ProceduresPanel({
  sections,
  onChange,
  toastMessage,
}: Props) {
  const [editMode, setEditMode] = useState(false)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [selectedShift, setSelectedShift] = useState<ShiftTone | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const availableShifts = SHIFTS.filter((shift) =>
    sections.some((s) => s.tone === shift.tone),
  )
  const activeShift = availableShifts.some((s) => s.tone === selectedShift)
    ? selectedShift
    : (currentShift(sections) ?? availableShifts[0]?.tone)
  const showShiftPicker = !editMode && availableShifts.length > 0

  function isVisible(section: ProcedureSection): boolean {
    if (!showShiftPicker || !isShiftTone(section.tone)) return true
    return section.tone === activeShift
  }

  function openEdit(section: ProcedureSection) {
    setDraft({
      id: section.id,
      title: section.title,
      subtitle: section.subtitle,
      tone: section.tone,
      warning: section.warning,
      items: itemsToText(section.items),
    })
  }

  function submitDraft(e: FormEvent) {
    e.preventDefault()
    if (!draft) return
    const title = draft.title.trim()
    const items = textToItems(draft.items)
    if (!title || items.length === 0) return
    const next: ProcedureSection = {
      id: draft.id ?? createId(),
      title,
      subtitle: draft.subtitle.trim(),
      tone: draft.tone,
      warning: draft.warning.trim(),
      items,
    }
    if (draft.id) {
      void onChange(
        sections.map((s) => (s.id === draft.id ? next : s)),
        'הנוהל עודכן',
      )
    } else {
      void onChange([...sections, next], 'הנוהל נוסף')
    }
    setDraft(null)
  }

  function removeSection(section: ProcedureSection) {
    if (!window.confirm(`למחוק את «${section.title}»?`)) return
    void onChange(
      sections.filter((s) => s.id !== section.id),
      'הנוהל נמחק',
    )
  }

  function moveSection(index: number, delta: -1 | 1) {
    const target = index + delta
    if (target < 0 || target >= sections.length) return
    const next = [...sections]
    const [moved] = next.splice(index, 1)
    next.splice(target, 0, moved)
    void onChange(next)
  }

  async function importFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const parsed: unknown = JSON.parse(await file.text())
      const raw =
        parsed && typeof parsed === 'object' && !Array.isArray(parsed)
          ? (parsed as { procedures?: unknown }).procedures
          : parsed
      const imported = normalizeProcedures(raw).filter(
        (s) => s.title && s.items.length > 0,
      )
      if (imported.length === 0) {
        window.alert('לא נמצאו נוהלים בקובץ.')
        return
      }
      if (
        sections.length > 0 &&
        !window.confirm(
          `להחליף את ${sections.length} הנוהלים הקיימים ב־${imported.length} נוהלים מהקובץ?`,
        )
      ) {
        return
      }
      void onChange(imported, `יובאו ${imported.length} נוהלים`)
    } catch {
      window.alert('הקובץ אינו קובץ JSON תקין.')
    }
  }

  return (
    <main className="main-panel emergency-panel">
      <header className="main-header">
        <div className="brand">
          <h1>נוהלים</h1>
          <p>סדר העבודה במשמרות</p>
        </div>
        <div className="main-header-actions">
          {editMode ? (
            <>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ width: 'auto' }}
                onClick={() => fileInputRef.current?.click()}
              >
                ייבוא מקובץ
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ width: 'auto' }}
                onClick={() => setDraft({ ...emptyDraft })}
              >
                + נוהל חדש
              </button>
            </>
          ) : null}
          <button
            type="button"
            className="btn btn-primary"
            style={{ width: 'auto' }}
            onClick={() => setEditMode((v) => !v)}
          >
            {editMode ? 'סיום עריכה' : 'עריכה'}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => void importFile(e)}
          />
        </div>
      </header>

      {showShiftPicker ? (
        <div className="shift-picker" role="tablist" aria-label="בחירת משמרת">
          {availableShifts.map((shift) => {
            const section = sections.find((s) => s.tone === shift.tone)
            const isActive = shift.tone === activeShift
            return (
              <button
                key={shift.tone}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`shift-btn tone-${shift.tone}${isActive ? ' is-active' : ''}`}
                onClick={() => setSelectedShift(shift.tone)}
              >
                <span className="shift-btn-icon">{TONE_ICONS[shift.tone]}</span>
                <span className="shift-btn-label">{shift.label}</span>
                {section?.subtitle ? (
                  <span className="shift-btn-hours">
                    <bdi>{section.subtitle}</bdi>
                  </span>
                ) : null}
              </button>
            )
          })}
        </div>
      ) : null}

      {sections.length === 0 ? (
        <div className="first-aid-empty">
          אין נוהלים עדיין. לחצו על «עריכה» כדי להוסיף נוהל או לייבא קובץ.
        </div>
      ) : (
        <div className="emergency-list procedure-list">
          {sections.map((section, index) => isVisible(section) && (
            <section
              key={section.id}
              className={`scenario-card is-full tone-${section.tone}`}
            >
              <header className="scenario-head">
                <span className="scenario-icon">{TONE_ICONS[section.tone]}</span>
                <div className="scenario-head-text">
                  {section.subtitle ? (
                    <span className="scenario-kicker">
                      <bdi>{section.subtitle}</bdi>
                    </span>
                  ) : null}
                  <h2 className="scenario-title">{section.title}</h2>
                </div>
                {editMode ? (
                  <div className="scenario-edit-actions">
                    <button
                      type="button"
                      className="btn btn-ghost"
                      disabled={index === 0}
                      onClick={() => moveSection(index, -1)}
                      title="הזז למעלה"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      disabled={index === sections.length - 1}
                      onClick={() => moveSection(index, 1)}
                      title="הזז למטה"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => openEdit(section)}
                    >
                      עריכה
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger"
                      onClick={() => removeSection(section)}
                    >
                      מחיקה
                    </button>
                  </div>
                ) : (
                  <span className="scenario-count">
                    {section.items.length} שלבים
                  </span>
                )}
              </header>

              <div className="scenario-body">
                {(() => {
                  const ongoing = section.items.filter(isOngoingItem)
                  const scheduled = section.items.filter(
                    (item) => !isOngoingItem(item),
                  )
                  return (
                    <>
                      {scheduled.length > 0 ? (
                        <ol className="procedure-items">
                          {scheduled.map((item, itemIndex) =>
                            renderItem(item, itemIndex),
                          )}
                        </ol>
                      ) : null}
                      {ongoing.length > 0 ? (
                        <ul className="procedure-items procedure-ongoing">
                          {ongoing.map((item, itemIndex) =>
                            renderItem(item, itemIndex),
                          )}
                        </ul>
                      ) : null}
                      {section.warning ? (
                        <div className="procedure-warning" role="alert">
                          <svg {...svgProps} width={22} height={22}>
                            <circle cx="12" cy="12" r="10" />
                            <path d="m4.9 4.9 14.2 14.2" />
                          </svg>
                          <span dir="rtl">{section.warning}</span>
                        </div>
                      ) : null}
                    </>
                  )
                })()}
              </div>
            </section>
          ))}
        </div>
      )}

      {toastMessage ? <div className="toast">{toastMessage}</div> : null}

      {draft ? (
        <div className="modal-backdrop" onClick={() => setDraft(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>{draft.id ? 'עריכת נוהל' : 'נוהל חדש'}</h3>
            <form onSubmit={submitDraft}>
              <div className="field">
                <label htmlFor="procedure-title">כותרת</label>
                <input
                  id="procedure-title"
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  placeholder="שם הנוהל"
                  autoFocus
                  autoComplete="off"
                />
              </div>
              <div className="field">
                <label htmlFor="procedure-subtitle">שורת משנה (שעות וכו׳)</label>
                <input
                  id="procedure-subtitle"
                  value={draft.subtitle}
                  onChange={(e) =>
                    setDraft({ ...draft, subtitle: e.target.value })
                  }
                  placeholder="HH:MM–HH:MM"
                  autoComplete="off"
                />
              </div>
              <div className="field">
                <label htmlFor="procedure-warning">אזהרה (מוצגת באדום, לא חובה)</label>
                <input
                  id="procedure-warning"
                  value={draft.warning}
                  onChange={(e) =>
                    setDraft({ ...draft, warning: e.target.value })
                  }
                  placeholder="טקסט האזהרה"
                  autoComplete="off"
                />
              </div>
              <div className="field">
                <label htmlFor="procedure-tone">סמל וצבע</label>
                <select
                  id="procedure-tone"
                  value={draft.tone}
                  onChange={(e) =>
                    setDraft({ ...draft, tone: e.target.value as ProcedureTone })
                  }
                >
                  {(Object.keys(TONE_LABELS) as ProcedureTone[]).map((tone) => (
                    <option key={tone} value={tone}>
                      {TONE_LABELS[tone]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="procedure-items">
                  שלבים: שורה לכל שלב. שעה: «HH:MM | טקסט». פירוט: שורה שמתחילה ב־«-»
                </label>
                <textarea
                  id="procedure-items"
                  rows={10}
                  value={draft.items}
                  onChange={(e) => setDraft({ ...draft, items: e.target.value })}
                  dir="rtl"
                />
              </div>
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setDraft(null)}
                >
                  ביטול
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ width: 'auto' }}
                  disabled={
                    !draft.title.trim() || textToItems(draft.items).length === 0
                  }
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
