import { useEffect } from 'react'
import { playExitAlarmSound } from './cameraScanTimerSounds'
import {
  type AppData,
  type PersonEntry,
  displayName,
  formatTime,
  isPresent,
} from './types'

const ALARM_REPEAT_MS = 6000

export type OverdueExit = {
  /** Identifie cette alerte : une fois écartée, elle ne revient pas pour ce passage. */
  key: string
  entry: PersonEntry
  exitTime: string
}

/** Premier passage à l'heure HH:MM après l'entrée (le lendemain si l'entrée est plus tardive). */
export function exitMomentAfter(enteredAt: string, exitTime: string): Date | null {
  const entered = new Date(enteredAt)
  const [h, m] = exitTime.split(':').map(Number)
  if (Number.isNaN(entered.getTime()) || Number.isNaN(h) || Number.isNaN(m)) {
    return null
  }
  const moment = new Date(entered)
  moment.setHours(h, m, 0, 0)
  if (moment.getTime() <= entered.getTime()) {
    moment.setDate(moment.getDate() + 1)
  }
  return moment
}

function exitTimeOfEntry(data: AppData, entry: PersonEntry): string {
  if (entry.workerId) {
    return data.workers.find((w) => w.id === entry.workerId)?.exitTime ?? ''
  }
  if (entry.cardlessPersonId) {
    return (
      data.cardlessPeople.find((c) => c.id === entry.cardlessPersonId)
        ?.exitTime ?? ''
    )
  }
  return ''
}

export function findOverdueExits(
  data: AppData,
  now: Date,
  dismissed: ReadonlySet<string>,
): OverdueExit[] {
  const overdue: OverdueExit[] = []
  for (const entry of data.people) {
    if (!isPresent(entry)) continue
    const exitTime = exitTimeOfEntry(data, entry)
    if (!exitTime) continue
    const moment = exitMomentAfter(entry.enteredAt, exitTime)
    if (!moment || now.getTime() < moment.getTime()) continue
    const key = `${entry.id}@${moment.toISOString()}`
    if (dismissed.has(key)) continue
    overdue.push({ key, entry, exitTime })
  }
  return overdue
}

type FieldProps = {
  id: string
  value: string
  onChange: (value: string) => void
}

export function ExitTimeField({ id, value, onChange }: FieldProps) {
  return (
    <div className="field">
      <label htmlFor={id}>שעת יציאה כללית (אופציונלי)</label>
      <div className="exit-time-row">
        <input
          id={id}
          type="time"
          dir="ltr"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        {value ? (
          <button
            type="button"
            className="btn btn-ghost"
            style={{ width: 'auto' }}
            onClick={() => onChange('')}
          >
            ניקוי
          </button>
        ) : null}
      </div>
      <p className="settings-note" style={{ marginTop: 6 }}>
        אם האדם עדיין באתר אחרי השעה הזו, תופיע התראה עם צליל.
      </p>
    </div>
  )
}

type ModalProps = {
  overdue: OverdueExit[]
  onExit: (entryId: string) => void
  onDismiss: (key: string) => void
}

export function ExitTimeAlertModal({ overdue, onExit, onDismiss }: ModalProps) {
  const active = overdue.length > 0

  useEffect(() => {
    if (!active) return
    void playExitAlarmSound()
    const id = window.setInterval(
      () => void playExitAlarmSound(),
      ALARM_REPEAT_MS,
    )
    return () => window.clearInterval(id)
  }, [active])

  if (!active) return null

  const single = overdue.length === 1
  return (
    <div className="modal-backdrop exit-alert-backdrop">
      <div
        className="modal exit-alert-modal"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="exit-alert-title"
      >
        <div className="exit-alert-head">
          <span className="exit-alert-icon" aria-hidden>
            <svg
              width="30"
              height="30"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
              <path d="M12 9v4M12 17h.01" />
            </svg>
          </span>
          <div>
            <h3 id="exit-alert-title">שימו לב!</h3>
            <p>
              {single
                ? 'ייתכן ששכחתם להוציא את האדם הזה מהאתר?'
                : 'ייתכן ששכחתם להוציא את האנשים האלה מהאתר?'}
            </p>
          </div>
        </div>
        <ul className="exit-alert-list">
          {overdue.map(({ key, entry, exitTime }) => (
            <li key={key} className="exit-alert-item">
              <div className="exit-alert-person">
                <strong>{displayName(entry)}</strong>
                <span>
                  שעת יציאה כללית <bdi>{exitTime}</bdi> · נכנס/ה ב־
                  <bdi>{formatTime(entry.enteredAt)}</bdi>
                </span>
              </div>
              <div className="exit-alert-actions">
                <button
                  type="button"
                  className="btn btn-danger"
                  style={{ width: 'auto' }}
                  onClick={() => onExit(entry.id)}
                >
                  הוצאה מהאתר
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ width: 'auto' }}
                  onClick={() => onDismiss(key)}
                >
                  עדיין באתר
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
