import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  CAMERA_SCAN_SOUNDS,
  isCameraScanSoundId,
  playCameraScanSound,
  unlockCameraScanAudio,
  type CameraScanSoundId,
} from './cameraScanTimerSounds'

const STORAGE_KEY = 'liste-chevron-camera-scan-timer'

type StoredTimer = {
  hours: number
  minutes: number
  muted: boolean
  soundId: CameraScanSoundId
  active: boolean
  nextFireAt: number | null
}

export type CameraScanTimerState = {
  hours: number
  minutes: number
  muted: boolean
  soundId: CameraScanSoundId
  active: boolean
  remainingMs: number
  flashing: boolean
  intervalMs: number
  setHours: (value: number) => void
  setMinutes: (value: number) => void
  setMuted: (value: boolean) => void
  setSoundId: (value: CameraScanSoundId) => void
  toggleActive: () => void
  previewSound: (value?: CameraScanSoundId) => void
}

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  return Math.min(max, Math.max(min, Math.round(value)))
}

function intervalMsOf(hours: number, minutes: number): number {
  return (hours * 60 + minutes) * 60 * 1000
}

function readStored(): StoredTimer {
  const fallback: StoredTimer = {
    hours: 0,
    minutes: 30,
    muted: false,
    soundId: 'chime',
    active: false,
    nextFireAt: null,
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as Partial<StoredTimer>
    const hours = clampInt(Number(parsed.hours), 0, 23)
    const minutes = clampInt(Number(parsed.minutes), 0, 59)
    const soundId = isCameraScanSoundId(parsed.soundId)
      ? parsed.soundId
      : fallback.soundId
    const intervalMs = intervalMsOf(hours, minutes)
    const nextFireAt =
      typeof parsed.nextFireAt === 'number' && Number.isFinite(parsed.nextFireAt)
        ? parsed.nextFireAt
        : null
    const active = Boolean(parsed.active) && intervalMs > 0 && nextFireAt != null
    return {
      hours,
      minutes,
      muted: Boolean(parsed.muted),
      soundId,
      active,
      nextFireAt: active ? nextFireAt : null,
    }
  } catch {
    return fallback
  }
}

function writeStored(value: StoredTimer) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(value))
  } catch {
    /* ignore quota */
  }
}

export function formatRemaining(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000))
  const hours = Math.floor(totalSec / 3600)
  const minutes = Math.floor((totalSec % 3600) / 60)
  const seconds = totalSec % 60
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

export function useCameraScanTimer(): CameraScanTimerState {
  const initial = useMemo(() => readStored(), [])
  const [hours, setHoursState] = useState(initial.hours)
  const [minutes, setMinutesState] = useState(initial.minutes)
  const [muted, setMutedState] = useState(initial.muted)
  const [soundId, setSoundIdState] = useState<CameraScanSoundId>(initial.soundId)
  const [active, setActive] = useState(initial.active)
  const [nextFireAt, setNextFireAt] = useState<number | null>(initial.nextFireAt)
  const [now, setNow] = useState(() => Date.now())
  const [flashing, setFlashing] = useState(false)
  const mutedRef = useRef(muted)
  const soundIdRef = useRef(soundId)
  const intervalMsRef = useRef(intervalMsOf(hours, minutes))
  const flashTimer = useRef<number | null>(null)
  mutedRef.current = muted
  soundIdRef.current = soundId
  const intervalMs = intervalMsOf(hours, minutes)
  intervalMsRef.current = intervalMs

  const persist = useCallback(
    (patch: Partial<StoredTimer> = {}) => {
      writeStored({
        hours,
        minutes,
        muted,
        soundId,
        active,
        nextFireAt,
        ...patch,
      })
    },
    [hours, minutes, muted, soundId, active, nextFireAt],
  )

  useEffect(() => {
    persist()
  }, [persist])

  const fireAlarm = useCallback(() => {
    setFlashing(true)
    if (flashTimer.current != null) window.clearTimeout(flashTimer.current)
    flashTimer.current = window.setTimeout(() => setFlashing(false), 2200)
    if (!mutedRef.current) {
      void playCameraScanSound(soundIdRef.current)
    }
  }, [])

  useEffect(() => {
    return () => {
      if (flashTimer.current != null) window.clearTimeout(flashTimer.current)
    }
  }, [])

  useEffect(() => {
    if (!active) return
    const tick = () => {
      const current = Date.now()
      setNow(current)
      setNextFireAt((prev) => {
        if (prev == null) return prev
        if (current < prev) return prev
        fireAlarm()
        const span = intervalMsRef.current
        if (span <= 0) return prev
        let next = prev + span
        while (next <= current) next += span
        return next
      })
    }
    tick()
    const id = window.setInterval(tick, 250)
    return () => window.clearInterval(id)
  }, [active, fireAlarm])

  const remainingMs =
    active && nextFireAt != null ? Math.max(0, nextFireAt - now) : intervalMs

  const setHours = (value: number) => {
    const next = clampInt(value, 0, 23)
    setHoursState(next)
    if (active) {
      const span = intervalMsOf(next, minutes)
      if (span <= 0) {
        setActive(false)
        setNextFireAt(null)
      } else {
        setNextFireAt(Date.now() + span)
        setNow(Date.now())
      }
    }
  }

  const setMinutes = (value: number) => {
    const next = clampInt(value, 0, 59)
    setMinutesState(next)
    if (active) {
      const span = intervalMsOf(hours, next)
      if (span <= 0) {
        setActive(false)
        setNextFireAt(null)
      } else {
        setNextFireAt(Date.now() + span)
        setNow(Date.now())
      }
    }
  }

  const setMuted = (value: boolean) => {
    setMutedState(value)
  }

  const setSoundId = (value: CameraScanSoundId) => {
    setSoundIdState(value)
  }

  const toggleActive = () => {
    void unlockCameraScanAudio()
    if (active) {
      setActive(false)
      setNextFireAt(null)
      return
    }
    if (intervalMs <= 0) return
    const start = Date.now()
    setNow(start)
    setNextFireAt(start + intervalMs)
    setActive(true)
  }

  const previewSound = (value?: CameraScanSoundId) => {
    void playCameraScanSound(value ?? soundId)
  }

  return {
    hours,
    minutes,
    muted,
    soundId,
    active,
    remainingMs,
    flashing,
    intervalMs,
    setHours,
    setMinutes,
    setMuted,
    setSoundId,
    toggleActive,
    previewSound,
  }
}

export default function CameraScanTimerPanel({
  timer,
}: {
  timer: CameraScanTimerState
}) {
  const canActivate = timer.intervalMs > 0

  return (
    <aside
      className={`camera-scan-timer-panel${timer.active ? ' is-active' : ''}${
        timer.flashing ? ' is-flashing' : ''
      }${timer.muted ? ' is-muted' : ''}`}
      aria-label="תזכורת סריקת מצלמות"
    >
      <div className="camera-scan-timer-head">
        <h2>תזכורת סריקה</h2>
        <button
          type="button"
          className={`camera-scan-timer-sound-btn${timer.muted ? ' is-muted' : ''}`}
          onClick={() => timer.setMuted(!timer.muted)}
          aria-pressed={timer.muted}
          title={timer.muted ? 'הפעלת צליל' : 'השתקת צליל'}
        >
          {timer.muted ? (
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path
                d="M4 9.5v5h3.2L12 19V5L7.2 9.5H4Z"
                fill="currentColor"
              />
              <path
                d="m16 9 5 5m0-5-5 5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path
                d="M4 9.5v5h3.2L12 19V5L7.2 9.5H4Z"
                fill="currentColor"
              />
              <path
                d="M16 8.2a4.2 4.2 0 0 1 0 7.6M18.4 6a7 7 0 0 1 0 12"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          )}
          <span>{timer.muted ? 'מושתק' : 'צליל'}</span>
        </button>
      </div>

      <p className="camera-scan-timer-note">
        כל פרק הזמן שנבחר תושמע התראה קצרה.
      </p>

      <div className="camera-scan-timer-fields">
        <label className="shift-field">
          <span>שעות</span>
          <input
            type="number"
            min={0}
            max={23}
            inputMode="numeric"
            value={timer.hours}
            onChange={(e) => timer.setHours(Number(e.target.value))}
          />
        </label>
        <label className="shift-field">
          <span>דקות</span>
          <input
            type="number"
            min={0}
            max={59}
            inputMode="numeric"
            value={timer.minutes}
            onChange={(e) => timer.setMinutes(Number(e.target.value))}
          />
        </label>
      </div>

      <div className="camera-scan-timer-remaining" dir="ltr">
        <span>{timer.active ? 'נותר' : 'מרווח'}</span>
        <strong>{formatRemaining(timer.remainingMs)}</strong>
      </div>

      <button
        type="button"
        className={`btn ${timer.active ? 'btn-ghost' : 'btn-primary'} camera-scan-timer-toggle`}
        onClick={timer.toggleActive}
        disabled={!timer.active && !canActivate}
      >
        {timer.active ? 'כבה' : 'הפעל'}
      </button>

      <div className="camera-scan-timer-sounds">
        <span className="camera-scan-timer-sounds-label">בחירת צליל</span>
        {CAMERA_SCAN_SOUNDS.map((sound) => (
          <div
            key={sound.id}
            className={`camera-scan-timer-sound-row${
              timer.soundId === sound.id ? ' is-selected' : ''
            }`}
          >
            <label>
              <input
                type="radio"
                name="camera-scan-sound"
                checked={timer.soundId === sound.id}
                onChange={() => timer.setSoundId(sound.id)}
              />
              <span>
                <strong>{sound.label}</strong>
                <small>{sound.hint}</small>
              </span>
            </label>
            <button
              type="button"
              className="btn btn-ghost camera-scan-timer-preview"
              onClick={() => timer.previewSound(sound.id)}
            >
              השמע
            </button>
          </div>
        ))}
      </div>
    </aside>
  )
}
