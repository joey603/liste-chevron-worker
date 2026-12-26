import {
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
} from 'react'
import {
  createId,
  normalizeEmergencyScenarios,
  type EmergencyScenario,
  type EmergencyTone,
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

const TONE_ICONS: Record<EmergencyTone, ReactNode> = {
  fire: (
    <svg {...svgProps}>
      <path d="M12 2.5c.6 2.7 2.4 4.3 3.9 6 .4-1 .4-2 .1-3.1 2.2 1.6 4 4.4 4 7.6a8 8 0 0 1-16 0c0-2.4 1-4.6 2.7-6.2.1 1.3.6 2.4 1.5 3.1C8 7 9.3 4.4 12 2.5z" />
      <path d="M12 21.5a3.2 3.2 0 0 1-3.2-3.2c0-1.9 1.6-3 2.4-4.8.9 1 1.5 1.6 2 2.3.3-.4.5-.9.6-1.5 1 .9 1.4 2.4 1.4 4a3.2 3.2 0 0 1-3.2 3.2z" />
    </svg>
  ),
  missile: (
    <svg {...svgProps}>
      <path d="M7 18v-6a5 5 0 0 1 10 0v6" />
      <path d="M5 21h14v-3H5z" />
      <path d="M12 2v2M4.2 5.2l1.4 1.4M19.8 5.2l-1.4 1.4M2 12h2M20 12h2" />
    </svg>
  ),
  suspicious: (
    <svg {...svgProps}>
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  ),
}

const TONE_LABELS: Record<EmergencyTone, string> = {
  fire: 'שריפה (כתום)',
  missile: 'אזעקה (אדום)',
  suspicious: 'חשוד (כחול)',
}

type Draft = {
  id: string | null
  title: string
  tone: EmergencyTone
  fullWidth: boolean
  steps: string
  finally: string
}

const emptyDraft: Draft = {
  id: null,
  title: '',
  tone: 'fire',
  fullWidth: false,
  steps: '',
  finally: '',
}

function toLines(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
}

type Props = {
  scenarios: EmergencyScenario[]
  onChange: (next: EmergencyScenario[], message?: string) => void | Promise<void>
  toastMessage?: string | null
}

export default function EmergencyScenariosPanel({
  scenarios,
  onChange,
  toastMessage,
}: Props) {
  const [editMode, setEditMode] = useState(false)
  const [draft, setDraft] = useState<Draft | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const columns = Math.max(
    1,
    scenarios.filter((scenario) => !scenario.fullWidth).length,
  )

  function openEdit(scenario: EmergencyScenario) {
    setDraft({
      id: scenario.id,
      title: scenario.title,
      tone: scenario.tone,
      fullWidth: scenario.fullWidth,
      steps: scenario.steps.join('\n'),
      finally: scenario.finally.join('\n'),
    })
  }

  function submitDraft(e: FormEvent) {
    e.preventDefault()
    if (!draft) return
    const title = draft.title.trim()
    const steps = toLines(draft.steps)
    if (!title || steps.length === 0) return
    const next: EmergencyScenario = {
      id: draft.id ?? createId(),
      title,
      tone: draft.tone,
      fullWidth: draft.fullWidth,
      steps,
      finally: toLines(draft.finally),
    }
    if (draft.id) {
      void onChange(
        scenarios.map((s) => (s.id === draft.id ? next : s)),
        'התרחיש עודכן',
      )
    } else {
      void onChange([...scenarios, next], 'התרחיש נוסף')
    }
    setDraft(null)
  }

  function removeScenario(scenario: EmergencyScenario) {
    if (!window.confirm(`למחוק את התרחיש «${scenario.title}»?`)) return
    void onChange(
      scenarios.filter((s) => s.id !== scenario.id),
      'התרחיש נמחק',
    )
  }

  function moveScenario(index: number, delta: -1 | 1) {
    const target = index + delta
    if (target < 0 || target >= scenarios.length) return
    const next = [...scenarios]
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
          ? (parsed as { emergencyScenarios?: unknown }).emergencyScenarios
          : parsed
      const imported = normalizeEmergencyScenarios(raw).filter(
        (s) => s.title && s.steps.length > 0,
      )
      if (imported.length === 0) {
        window.alert('לא נמצאו תרחישים בקובץ.')
        return
      }
      if (
        scenarios.length > 0 &&
        !window.confirm(
          `להחליף את ${scenarios.length} התרחישים הקיימים ב־${imported.length} תרחישים מהקובץ?`,
        )
      ) {
        return
      }
      void onChange(imported, `יובאו ${imported.length} תרחישים`)
    } catch {
      window.alert('הקובץ אינו קובץ JSON תקין.')
    }
  }

  return (
    <main className="main-panel emergency-panel">
      <header className="main-header">
        <div className="brand">
          <h1>מקרי חריג</h1>
          <p>סדר הפעולות בכל תרחיש</p>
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
                + תרחיש חדש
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

      {scenarios.length === 0 ? (
        <div className="first-aid-empty">
          אין תרחישים עדיין. לחצו על «עריכה» כדי להוסיף תרחיש או לייבא קובץ.
        </div>
      ) : (
        <div
          className="emergency-list"
          style={{ '--emergency-columns': columns } as CSSProperties}
        >
          {scenarios.map((scenario, index) => (
            <section
              key={scenario.id}
              className={`scenario-card tone-${scenario.tone}${scenario.fullWidth ? ' is-full' : ''}`}
            >
              <header className="scenario-head">
                <span className="scenario-icon">
                  {TONE_ICONS[scenario.tone]}
                </span>
                <div className="scenario-head-text">
                  <span className="scenario-kicker">תרחיש {index + 1}</span>
                  <h2 className="scenario-title">{scenario.title}</h2>
                </div>
                {editMode ? (
                  <div className="scenario-edit-actions">
                    <button
                      type="button"
                      className="btn btn-ghost"
                      disabled={index === 0}
                      onClick={() => moveScenario(index, -1)}
                      title="הזז קודם"
                    >
                      →
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      disabled={index === scenarios.length - 1}
                      onClick={() => moveScenario(index, 1)}
                      title="הזז אחר כך"
                    >
                      ←
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => openEdit(scenario)}
                    >
                      עריכה
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger"
                      onClick={() => removeScenario(scenario)}
                    >
                      מחיקה
                    </button>
                  </div>
                ) : (
                  <span className="scenario-count">
                    {scenario.steps.length} שלבים
                  </span>
                )}
              </header>

              <div className="scenario-body">
                <ol className="scenario-steps">
                  {scenario.steps.map((step, stepIndex) => (
                    <li key={stepIndex} className="scenario-step">
                      <span className="scenario-step-num">{stepIndex + 1}</span>
                      <span className="scenario-step-text" dir="rtl">
                        {step}
                      </span>
                    </li>
                  ))}
                </ol>

                {scenario.finally.length > 0 ? (
                  <div className="scenario-finally">
                    <span className="scenario-finally-label">בסיום</span>
                    <ul>
                      {scenario.finally.map((item, itemIndex) => (
                        <li key={itemIndex}>
                          <svg
                            {...svgProps}
                            width={16}
                            height={16}
                            strokeWidth={3}
                          >
                            <path d="M20 6 9 17l-5-5" />
                          </svg>
                          {item}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            </section>
          ))}
        </div>
      )}

      {toastMessage ? <div className="toast">{toastMessage}</div> : null}

      {draft ? (
        <div className="modal-backdrop" onClick={() => setDraft(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>{draft.id ? 'עריכת תרחיש' : 'תרחיש חדש'}</h3>
            <form onSubmit={submitDraft}>
              <div className="field">
                <label htmlFor="scenario-title">שם התרחיש</label>
                <input
                  id="scenario-title"
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  placeholder="שם התרחיש"
                  autoFocus
                  autoComplete="off"
                />
              </div>
              <div className="field">
                <label htmlFor="scenario-tone">סמל וצבע</label>
                <select
                  id="scenario-tone"
                  value={draft.tone}
                  onChange={(e) =>
                    setDraft({ ...draft, tone: e.target.value as EmergencyTone })
                  }
                >
                  {(Object.keys(TONE_LABELS) as EmergencyTone[]).map((tone) => (
                    <option key={tone} value={tone}>
                      {TONE_LABELS[tone]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="scenario-steps">שלבים (שלב אחד בכל שורה)</label>
                <textarea
                  id="scenario-steps"
                  rows={7}
                  value={draft.steps}
                  onChange={(e) => setDraft({ ...draft, steps: e.target.value })}
                  dir="rtl"
                />
              </div>
              <div className="field">
                <label htmlFor="scenario-finally">
                  בסיום (שורה לכל פעולה, אפשר להשאיר ריק)
                </label>
                <textarea
                  id="scenario-finally"
                  rows={3}
                  value={draft.finally}
                  onChange={(e) =>
                    setDraft({ ...draft, finally: e.target.value })
                  }
                  dir="rtl"
                />
              </div>
              <label className="scenario-full-toggle">
                <input
                  type="checkbox"
                  checked={draft.fullWidth}
                  onChange={(e) =>
                    setDraft({ ...draft, fullWidth: e.target.checked })
                  }
                />
                לרוחב כל הדף
              </label>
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
                  disabled={!draft.title.trim() || toLines(draft.steps).length === 0}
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
