import { CSSProperties, FormEvent, ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  installUiInteractivityWatchdog,
  restoreUiInteractivity,
} from './captureDomToPng'
import ShiftReportPanel from './ShiftReportPanel'
import CameraReportPanel from './CameraReportPanel'
import CameraScanTimerPanel, {
  formatRemaining,
  useCameraScanTimer,
} from './CameraScanTimerPanel'
import GuardRosterPanel from './GuardRosterPanel'
import InfoCredentialsPanel from './InfoCredentialsPanel'
import FirstAidPanel from './FirstAidPanel'
import EmergencyScenariosPanel from './EmergencyScenariosPanel'
import ProceduresPanel from './ProceduresPanel'
import AuthorizedPeopleSyncBar from './AuthorizedPeopleSyncBar'
import {
  authorizedListFingerprint,
  fetchAuthorizedListFromApi,
  upsertAuthorizedPersonToApi,
} from './authorizedListApi'
import ExpiresOnPicker from './ExpiresOnPicker'
import {
  ExitTimeAlertModal,
  ExitTimeField,
  findOverdueExits,
} from './ExitTimeAlert'
import {
  applyRosterExpiresOn,
  formatAuthorizedExpiresOnHe,
  rosterExpiresOnOf,
} from './authorizedExpiry'
import {
  appendRosterHistory,
  formatHistoryWhen,
  historyActionLabel,
  historyEntriesFromSync,
  historyKindLabel,
  type RosterHistoryPerson,
} from './rosterHistory'
import type { ShiftKind, ShiftReport, ShiftReportTexts } from './shiftReport'
import type { CameraReport } from './cameraReport'
import {
  applyCameraGuardFromShift,
  getCameraFromArchive,
  getOperationalDayDate,
  upsertCameraInArchive,
} from './cameraReportArchive'
import {
  flushCameraReportAutoSave,
  scheduleCameraReportAutoSave,
} from './cameraReportAutoSave'
import {
  flushShiftReportAutoSave,
  scheduleShiftReportAutoSave,
} from './shiftReportAutoSave'
import {
  getShiftFromArchive,
  normalizeArchiveDateKey,
  upsertShiftInArchive,
} from './shiftReportArchive'
import { normalizeShiftReportTexts } from './shiftReport'
import {
  coalesceShiftSettings,
  extractShiftLocalPayload,
  mergeShiftIntoMain,
  SHIFT_REPORT_LOCAL_STORAGE_KEY,
  type ShiftReportLocalPayload,
  stripShiftFromMain,
} from './shiftReportLocalStore'
import {
  AppData,
  AuthorizedPerson,
  BannedPerson,
  CardlessAssignment,
  CardlessPerson,
  CardlessRole,
  cardlessRoleOf,
  PersonEntry,
  VISITOR_COUNT,
  VisitorAccess,
  Worker,
  bannedDisplayName,
  buildAbsenceWatchMessage,
  buildEmergencyMessage,
  buildPresenceListMessage,
  countFirstAidAlerts,
  localDateKey,
  cardlessDisplayName,
  comparePresentByName,
  createId,
  displayName,
  endOfTodayMidnight,
  formatDateTime,
  formatTime,
  isCardlessBlocked,
  isEnteredAfterSevenAm,
  getVisitorSlot,
  isPresent,
  isVisitorNumberOpen,
  isVisitorPresent,
  isWorkerPresent,
  normalizeData,
  hasTelegramWatch,
  hasTelegramEmergency,
  purgeExpiredWorkers,
  shouldNotifyAbsenceWatch,
  visitorAffiliatedName,
  workerDisplayName,
} from './types'
import {
  sendTelegramText as sendTelegramTextNow,
  testTelegram as testTelegramNow,
} from './webRelay'
import {
  clearStoredDataFolder,
  getStoredDataFolder,
  getStoredDataFolderName,
  isElectronApp,
  isWebFolderSupported,
  pickDataFolder,
  pickListeDataJsonFile,
  readAppFilesFromFolder,
  ensureAppSubfolders,
  withWebSaveFolders,
  writeAppFilesToFolder,
} from './webDataFolder'
import { installWebListeApi } from './webListeApi'
import { scrubObsoleteWebMailAppData } from './webMailSettings'
import { isAppsScriptMailConfigured } from './webRelay'
import { startWebAutoSend } from './webAutoSend'
import { isAuthorizedExpired } from './authorizedExpiry'
import chevronLogo from './assets/chevron-logo.png'

installWebListeApi()

let webDataDir: FileSystemDirectoryHandle | null = null

const HEBREW_ALPHABET = [
  'א',
  'ב',
  'ג',
  'ד',
  'ה',
  'ו',
  'ז',
  'ח',
  'ט',
  'י',
  'כ',
  'ל',
  'מ',
  'נ',
  'ס',
  'ע',
  'פ',
  'צ',
  'ק',
  'ר',
  'ש',
  'ת',
] as const

const HEBREW_FINAL_TO_REGULAR: Record<string, string> = {
  ך: 'כ',
  ם: 'מ',
  ן: 'נ',
  ף: 'פ',
  ץ: 'צ',
}

function workerAlphaLetter(worker: Worker): string {
  const raw = workerDisplayName(worker).trim().charAt(0)
  const letter = HEBREW_FINAL_TO_REGULAR[raw] ?? raw
  return (HEBREW_ALPHABET as readonly string[]).includes(letter) ? letter : '#'
}

function cardlessAlphaLetter(person: CardlessPerson): string {
  const raw = cardlessDisplayName(person).trim().charAt(0)
  const letter = HEBREW_FINAL_TO_REGULAR[raw] ?? raw
  return (HEBREW_ALPHABET as readonly string[]).includes(letter) ? letter : '#'
}

function Icon({
  children,
  className = '',
  size = 16,
}: {
  children: ReactNode
  className?: string
  size?: number
}) {
  return (
    <svg
      className={`ui-icon ${className}`.trim()}
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden="true"
    >
      {children}
    </svg>
  )
}

function IconSearch({ size = 16 }: { size?: number }) {
  return (
    <Icon size={size} className="icon-search">
      <circle
        cx="11"
        cy="11"
        r="6.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
      />
      <path
        d="M16.2 16.2 L20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </Icon>
  )
}

function IconEdit({ size = 16 }: { size?: number }) {
  return (
    <Icon size={size} className="icon-edit">
      <path
        d="M4 20 L8.2 18.9 L19.2 7.9 C19.9 7.2 19.9 6.1 19.2 5.4 L18.1 4.3 C17.4 3.6 16.3 3.6 15.6 4.3 L4.6 15.3 L3.5 19.5 Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M14.8 5.2 L18.3 8.7"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </Icon>
  )
}

function IconTrash({ size = 16 }: { size?: number }) {
  return (
    <Icon size={size} className="icon-trash">
      <path
        d="M5 7.5 H19"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M9 7.5 V5.8 C9 5.2 9.5 4.8 10.1 4.8 H13.9 C14.5 4.8 15 5.2 15 5.8 V7.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M7.2 7.5 L8 19 C8.1 19.6 8.5 20 9.1 20 H14.9 C15.5 20 15.9 19.6 16 19 L16.8 7.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M10.2 11 V16.5 M13.8 11 V16.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </Icon>
  )
}

function IconAlert({ size = 16 }: { size?: number }) {
  return (
    <Icon size={size} className="icon-alert">
      <path
        d="M12 3.5 L21 19.5 H3 Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M12 9.5 V13.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <circle cx="12" cy="16.4" r="1.05" fill="currentColor" />
    </Icon>
  )
}

function telegramErrorMessage(error?: string): string {
  switch (error) {
    case 'telegram_not_configured':
      return 'הגדירו Token ו-chat_id של Telegram בהגדרות'
    case 'offline':
      return 'אין אינטרנט — לא ניתן לשלוח כרגע'
    case 'relay_blocked':
      return 'הרשת חוסמת את Cloudflare. חירום אמור לעבור ישירות ל־Telegram — נסו שוב, או נקודת גישה בטלפון.'
    case 'failed':
      return 'שליחת Telegram נכשלה'
    case 'relay_not_configured':
      return 'מלאו את כתובת Cloudflare ואת מפתח הגישה בהגדרות'
    case 'unauthorized':
      return 'מפתח Cloudflare שגוי'
    default:
      return error ? `שגיאת Telegram: ${error}` : 'שליחת Telegram נכשלה'
  }
}

type Toast = { message: string } | null
type AppTab =
  | 'presence'
  | 'banned'
  | 'roster'
  | 'cameras'
  | 'shift'
  | 'info'
  | 'firstAid'
  | 'emergency'
  | 'procedures'
type ListSort = 'time_asc' | 'time_desc' | 'name'
type ListLayout = 'rows' | 'columns'
type ListKindFilter = 'all' | 'visitors' | 'workers_constant' | 'workers_temporary'
type ColumnChoice = number | 'max'

const COLUMN_CHOICE_MAX = 10

type FancySelectOption = { value: string; label: string }

function FancySelect({
  value,
  options,
  onChange,
  label,
  ariaLabel,
  className = '',
  triggerClassName = '',
}: {
  value: string
  options: FancySelectOption[]
  onChange: (value: string) => void
  label?: string
  ariaLabel: string
  className?: string
  triggerClassName?: string
}) {
  const [open, setOpen] = useState(false)
  const [menuStyle, setMenuStyle] = useState<CSSProperties>({
    position: 'fixed',
    top: 0,
    left: 0,
    width: 120,
    zIndex: 4000,
  })
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLUListElement>(null)
  const selected = options.find((o) => o.value === value)

  useEffect(() => {
    if (!open) return

    const placeMenu = () => {
      const el = triggerRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      const width = Math.max(rect.width, 88)
      let left = rect.left
      const maxLeft = window.innerWidth - width - 8
      if (left > maxLeft) left = Math.max(8, maxLeft)
      if (left < 8) left = 8
      setMenuStyle({
        position: 'fixed',
        top: Math.round(rect.bottom + 4),
        left: Math.round(left),
        width: Math.round(width),
        zIndex: 4000,
      })
    }

    const frame = window.requestAnimationFrame(placeMenu)
    const onDocDown = (e: MouseEvent) => {
      const target = e.target as Node
      if (rootRef.current?.contains(target)) return
      if (menuRef.current?.contains(target)) return
      setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('resize', placeMenu)
    window.addEventListener('scroll', placeMenu, true)
    document.addEventListener('mousedown', onDocDown)
    document.addEventListener('keydown', onKey)
    return () => {
      window.cancelAnimationFrame(frame)
      window.removeEventListener('resize', placeMenu)
      window.removeEventListener('scroll', placeMenu, true)
      document.removeEventListener('mousedown', onDocDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div className={`fancy-select ${className}`.trim()} ref={rootRef}>
      {label ? <span className="fancy-select-label">{label}</span> : null}
      <div className="fancy-select-dropdown">
        <button
          ref={triggerRef}
          type="button"
          className={`fancy-select-trigger ${triggerClassName} ${open ? 'open' : ''}`.trim()}
          onClick={() => setOpen((v) => !v)}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label={ariaLabel}
        >
          <span className="fancy-select-value">{selected?.label ?? value}</span>
          <svg
            className="fancy-select-caret"
            viewBox="0 0 12 12"
            width="12"
            height="12"
            aria-hidden="true"
          >
            <path
              d="M2.5 4.5 L6 8 L9.5 4.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
        {open &&
          createPortal(
            <ul
              ref={menuRef}
              className="fancy-select-menu"
              role="listbox"
              style={menuStyle}
            >
              {options.map((opt) => {
                const isActive = opt.value === value
                return (
                  <li
                    key={opt.value}
                    role="option"
                    aria-selected={isActive}
                  >
                    <button
                      type="button"
                      className={`fancy-select-option ${isActive ? 'active' : ''}`}
                      onClick={() => {
                        onChange(opt.value)
                        setOpen(false)
                      }}
                    >
                      {opt.label}
                    </button>
                  </li>
                )
              })}
            </ul>,
            document.body,
          )}
      </div>
    </div>
  )
}

function ColumnCountPicker({
  choice,
  onChange,
}: {
  choice: ColumnChoice
  onChange: (value: ColumnChoice) => void
}) {
  const options: FancySelectOption[] = [
    ...Array.from({ length: COLUMN_CHOICE_MAX }, (_, i) => ({
      value: String(i + 1),
      label: String(i + 1),
    })),
    { value: 'max', label: 'max' },
  ]

  return (
    <FancySelect
      className="column-count-picker"
      triggerClassName="column-count-trigger"
      label="עמודות"
      ariaLabel="מספר עמודות"
      value={choice === 'max' ? 'max' : String(choice)}
      options={options}
      onChange={(raw) => onChange(raw === 'max' ? 'max' : Number(raw))}
    />
  )
}

const emptyNamed = { firstName: '', lastName: '' }
const emptyBanned = {
  firstName: '',
  lastName: '',
  reason: '',
  plateNumber: '',
  idNumber: '',
}

function browserFallback(): AppData {
  const raw = localStorage.getItem('liste-chevron-data')
  if (raw) {
    try {
      return normalizeData(JSON.parse(raw) as Partial<AppData>)
    } catch {
      /* ignore */
    }
  }
  return normalizeData(null)
}

function buildLocalPayload(
  normalized: AppData,
  existingLocal: ShiftReportLocalPayload,
): ShiftReportLocalPayload {
  const incoming = extractShiftLocalPayload(normalized)
  return {
    ...incoming,
    settings: coalesceShiftSettings(existingLocal.settings, incoming.settings),
  }
}

function readLocalStorageParts(): {
  mainRaw: unknown | null
  localRaw: ShiftReportLocalPayload
} {
  let mainRaw: unknown | null = null
  let localRaw: ShiftReportLocalPayload = {}
  try {
    mainRaw = JSON.parse(localStorage.getItem('liste-chevron-data') ?? 'null')
  } catch {
    mainRaw = null
  }
  try {
    const raw = JSON.parse(
      localStorage.getItem(SHIFT_REPORT_LOCAL_STORAGE_KEY) ?? 'null',
    )
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      localRaw = raw as ShiftReportLocalPayload
    }
  } catch {
    /* ignore */
  }
  return { mainRaw, localRaw }
}

const LATE_ADDED_LIST_KEYS = [
  'firstAidItems',
  'emergencyScenarios',
  'procedures',
] as const

/**
 * Un liste-data.json existant (créé avant le תיק עזרה ראשונה / מקרי חריג)
 * n'a pas ces listes : on garde alors celles déjà présentes dans l'appli
 * au lieu de les perdre, puis elles seront écrites dans le même fichier.
 */
function keepLateAddedListsIfMissing(
  merged: object,
  fallback: Pick<AppData, (typeof LATE_ADDED_LIST_KEYS)[number]> | null | undefined,
): object {
  if (!fallback) return merged
  const out: Record<string, unknown> = { ...merged }
  for (const key of LATE_ADDED_LIST_KEYS) {
    if (!Array.isArray(out[key]) && fallback[key].length > 0) {
      out[key] = fallback[key]
    }
  }
  return out
}

function isMissingLateAddedList(mainRaw: unknown): boolean {
  if (!mainRaw || typeof mainRaw !== 'object') return true
  return LATE_ADDED_LIST_KEYS.some(
    (key) => !Array.isArray((mainRaw as Record<string, unknown>)[key]),
  )
}

const DISMISSED_EXIT_ALERTS_KEY = 'liste-chevron-dismissed-exit-alerts'
const HIDDEN_BANNERS_SESSION_KEY = 'liste-chevron-hidden-banners'

function BannerCloseButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      className="banner-close"
      onClick={onClick}
      aria-label="הסתר הודעה"
      title="הסתר עד הפתיחה הבאה"
    >
      ×
    </button>
  )
}

/** Données navigateur sans attendre IndexedDB / permission dossier. */
function bootWebData(): AppData {
  try {
    const { mainRaw, localRaw } = readLocalStorageParts()
    if (mainRaw != null) {
      return scrubObsoleteWebMailAppData(
        normalizeData(
          mergeShiftIntoMain((mainRaw as object) ?? {}, localRaw),
        ),
      )
    }
  } catch {
    /* stockage illisible */
  }
  return scrubObsoleteWebMailAppData(browserFallback())
}

async function loadData(): Promise<AppData> {
  if (isElectronApp()) return normalizeData(await window.listeApi.getData())

  // Afficher tout de suite. Le dossier est relu plus tard, en arrière-plan.
  const fromLocalStorage = bootWebData()

  webDataDir = await getStoredDataFolder(false)
  if (webDataDir) {
    try {
      await ensureAppSubfolders(webDataDir)
      const fromFolder = await readAppFilesFromFolder(webDataDir)
      if (fromFolder.mainRaw != null || fromFolder.localRaw != null) {
        const merged = keepLateAddedListsIfMissing(
          mergeShiftIntoMain(
            (fromFolder.mainRaw as object) ?? {},
            (fromFolder.localRaw as object) ?? {},
          ),
          fromLocalStorage,
        )
        const loaded = scrubObsoleteWebMailAppData(
          normalizeData(withWebSaveFolders(merged)),
        )
        // Écrit les listes dans le fichier existant si elles y manquaient
        if (
          isMissingLateAddedList(fromFolder.mainRaw) &&
          (loaded.firstAidItems.length > 0 ||
            loaded.emergencyScenarios.length > 0 ||
            loaded.procedures.length > 0)
        ) {
          await saveData(loaded)
        }
        return loaded
      }
      if (fromLocalStorage) {
        const normalized = withWebSaveFolders(fromLocalStorage)
        await saveData(normalized)
        return normalized
      }
      return scrubObsoleteWebMailAppData(withWebSaveFolders(normalizeData(null)))
    } catch {
      /* fallback localStorage / vide */
    }
  }

  if (fromLocalStorage) return fromLocalStorage
  return scrubObsoleteWebMailAppData(browserFallback())
}

async function saveData(data: AppData): Promise<void> {
  if (isElectronApp()) {
    await window.listeApi.saveData(data)
    return
  }
  const scrubbed = scrubObsoleteWebMailAppData(data)
  const normalized = webDataDir
    ? withWebSaveFolders(normalizeData(scrubbed))
    : normalizeData(scrubbed)
  const { localRaw: existingLocal } = readLocalStorageParts()
  const localPayload = buildLocalPayload(normalized, existingLocal)
  const mainJson = JSON.stringify(stripShiftFromMain(normalized))
  const localJson = JSON.stringify(localPayload)

  // Toujours garder une copie navigateur en secours
  localStorage.setItem(SHIFT_REPORT_LOCAL_STORAGE_KEY, localJson)
  localStorage.setItem('liste-chevron-data', mainJson)

  if (!webDataDir) {
    webDataDir = await Promise.race([
      getStoredDataFolder(false),
      new Promise<null>((resolve) => {
        window.setTimeout(() => resolve(null), 2000)
      }),
    ])
  }
  if (webDataDir) {
    try {
      await writeAppFilesToFolder(webDataDir, mainJson, localJson)
    } catch {
      /* localStorage déjà à jour */
    }
  }
}

export default function App() {
  const [data, setData] = useState<AppData | null>(() =>
    isElectronApp() ? null : bootWebData(),
  )
  const [showNewWorker, setShowNewWorker] = useState(false)
  const [newWorker, setNewWorker] = useState(emptyNamed)
  const [newWorkerExpiresOn, setNewWorkerExpiresOn] = useState('')
  const [newWorkerExitTime, setNewWorkerExitTime] = useState('')
  const [showNewCardless, setShowNewCardless] = useState(false)
  const [newCardless, setNewCardless] = useState(emptyNamed)
  const [newCardlessExpiresOn, setNewCardlessExpiresOn] = useState('')
  const [newCardlessExitTime, setNewCardlessExitTime] = useState('')
  const [newCardlessAssignment, setNewCardlessAssignment] =
    useState<CardlessAssignment>('unique')
  const [manageMode, setManageMode] = useState<'none' | 'edit' | 'delete'>('none')
  const [editingWorker, setEditingWorker] = useState<Worker | null>(null)
  const [editingCardless, setEditingCardless] = useState<CardlessPerson | null>(
    null,
  )
  /** Pendant l’édition : עובד (workers) ou ויזיטור (cardless מבקרים) */
  const [editingRosterKind, setEditingRosterKind] = useState<
    'worker' | 'visitor'
  >('worker')
  const [selectedCardlessId, setSelectedCardlessId] = useState<string | null>(
    null,
  )
  const [activeTab, setActiveTab] = useState<AppTab>('presence')
  const cameraScanTimer = useCameraScanTimer()
  const [todayKey, setTodayKey] = useState(() => localDateKey())
  useEffect(() => {
    const id = window.setInterval(() => setTodayKey(localDateKey()), 60_000)
    return () => window.clearInterval(id)
  }, [])
  const firstAidAlertCount = countFirstAidAlerts(
    data?.firstAidItems,
    todayKey,
  )
  const [exitAlertNow, setExitAlertNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setExitAlertNow(new Date()), 20_000)
    return () => window.clearInterval(id)
  }, [])
  const [dismissedExitAlerts, setDismissedExitAlerts] = useState<Set<string>>(
    () => {
      try {
        const raw = JSON.parse(
          localStorage.getItem(DISMISSED_EXIT_ALERTS_KEY) ?? '[]',
        )
        return new Set(
          Array.isArray(raw) ? raw.filter((v) => typeof v === 'string') : [],
        )
      } catch {
        return new Set()
      }
    },
  )
  const overdueExits = useMemo(
    () => (data ? findOverdueExits(data, exitAlertNow, dismissedExitAlerts) : []),
    [data, exitAlertNow, dismissedExitAlerts],
  )
  const dismissExitAlert = (key: string) => {
    setDismissedExitAlerts((prev) => {
      const presentIds = new Set(
        (data?.people ?? []).filter(isPresent).map((p) => p.id),
      )
      const next = new Set(
        [...prev, key].filter((k) => presentIds.has(k.split('@')[0])),
      )
      try {
        localStorage.setItem(DISMISSED_EXIT_ALERTS_KEY, JSON.stringify([...next]))
      } catch {
        /* ignore */
      }
      return next
    })
  }
  const [pendingAuth, setPendingAuth] = useState<{
    firstName: string
    lastName: string
    proceed: () => Promise<void>
  } | null>(null)
  const authorizedExcelMtimeRef = useRef<number | null>(null)
  const authorizedApiFingerprintRef = useRef<string | null>(null)
  const [showPresenceSettings, setShowPresenceSettings] = useState(false)
  const [showRosterHistory, setShowRosterHistory] = useState(false)
  const [dataFolderName, setDataFolderName] = useState<string | null>(null)
  const [pickingDataFolder, setPickingDataFolder] = useState(false)
  const [hiddenBanners, setHiddenBanners] = useState<string[]>(() => {
    try {
      const raw = JSON.parse(
        sessionStorage.getItem(HIDDEN_BANNERS_SESSION_KEY) ?? '[]',
      )
      return Array.isArray(raw) ? raw.filter((v) => typeof v === 'string') : []
    } catch {
      return []
    }
  })
  const hideBanner = (id: string) => {
    setHiddenBanners((prev) => {
      const next = prev.includes(id) ? prev : [...prev, id]
      try {
        sessionStorage.setItem(HIDDEN_BANNERS_SESSION_KEY, JSON.stringify(next))
      } catch {
        /* ignore */
      }
      return next
    })
  }
  const [gmailConnectFocusToken, setGmailConnectFocusToken] = useState(0)
  const [excelNotePopup, setExcelNotePopup] = useState<{
    name: string
    notes: string
  } | null>(null)
  const [showBannedModal, setShowBannedModal] = useState(false)
  const [newBanned, setNewBanned] = useState(emptyBanned)
  const [editingBanned, setEditingBanned] = useState<BannedPerson | null>(null)
  const [toast, setToast] = useState<Toast>(null)
  const [busy, setBusy] = useState(false)
  const [testingTelegram, setTestingTelegram] = useState(false)
  const [showListPreview, setShowListPreview] = useState(false)
  const [updateState, setUpdateState] = useState<
    | null
    | { phase: 'available'; version: string }
    | { phase: 'downloading'; version: string; percent: number }
    | { phase: 'installing'; version: string }
    | { phase: 'error'; message: string }
  >(null)
  const [updateChecking, setUpdateChecking] = useState(false)
  const [listSearch, setListSearch] = useState('')
  const [listSort, setListSort] = useState<ListSort>('time_asc')
  const [listLayout, setListLayout] = useState<ListLayout>('rows')
  const [previewLayout, setPreviewLayout] = useState<ListLayout>('columns')
  const [listColumnChoice, setListColumnChoice] = useState<ColumnChoice>('max')
  const [previewColumnChoice, setPreviewColumnChoice] =
    useState<ColumnChoice>('max')
  const [listKindFilter, setListKindFilter] = useState<ListKindFilter>('all')

  const [viewportTick, setViewportTick] = useState(0)

  useEffect(() => {
    const onResize = () => setViewportTick((n) => n + 1)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  function computeMaxColumns(count: number, forDocument: boolean): number {
    if (count <= 1) return 1
    const rowHeight = forDocument ? 38 : 52
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800
    const available = forDocument
      ? Math.max(280, Math.min(vh * 0.55, 620))
      : Math.max(260, Math.min(vh * 0.48, 680))
    const maxRows = Math.max(1, Math.floor(available / rowHeight))
    const needed = Math.ceil(count / maxRows)
    return Math.min(COLUMN_CHOICE_MAX, Math.max(1, needed))
  }

  function resolveColumnCount(
    choice: ColumnChoice,
    fitMax: number,
  ): number {
    if (choice === 'max') return fitMax
    return Math.min(COLUMN_CHOICE_MAX, Math.max(1, choice))
  }
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [sidebarRoster, setSidebarRoster] = useState<'workers' | 'visitors'>(
    'workers',
  )
  /** Dans ויזיטורים : מבקרים (ouvert) / ספקים (fermé) */
  const [cardlessAffiliateTab, setCardlessAffiliateTab] = useState<
    CardlessRole
  >('employee')
  /** Badge « חדשים » masqué après clic sur l’onglet (le violet reste jusqu’à entrée). */
  const [hideWorkersNewBadge, setHideWorkersNewBadge] = useState(false)
  const [hideVisitorsNewBadge, setHideVisitorsNewBadge] = useState(false)
  const prevNewExcelWorkersRef = useRef(0)
  const prevNewExcelVisitorsRef = useRef(0)
  const [workerSearch, setWorkerSearch] = useState('')
  const [activeWorkerLetter, setActiveWorkerLetter] = useState<string>('א')
  const [activeCardlessLetter, setActiveCardlessLetter] = useState<string>('א')
  const [showVisitorManage, setShowVisitorManage] = useState(false)
  const [visitorManageMode, setVisitorManageMode] =
    useState<VisitorAccess>('closed')
  const listRef = useRef<HTMLDivElement>(null)
  const workersScrollRef = useRef<HTMLDivElement>(null)
  const workersAlphaLettersRef = useRef<HTMLDivElement>(null)
  const cardlessScrollRef = useRef<HTMLDivElement>(null)
  const cardlessAlphaLettersRef = useRef<HTMLDivElement>(null)
  const dataRef = useRef(data)
  dataRef.current = data

  useEffect(() => {
    let cancelled = false
    void loadData()
      .then((loaded) => {
        if (cancelled) return
        const next = normalizeData(loaded)
        setData(next)
        // Réécrit le JSON sans les champs SMTP / Cloudflare / OAuth obsolètes
        if (!isElectronApp()) void saveData(next)
      })
      .catch(() => {
        if (cancelled) return
        setData(scrubObsoleteWebMailAppData(browserFallback()))
      })
    if (isWebFolderSupported()) {
      void getStoredDataFolderName().then((name) => {
        if (!cancelled) setDataFolderName(name)
      })
    }
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (isElectronApp()) return
    return startWebAutoSend({
      getData: () => dataRef.current,
      onToast: (message) => setToast({ message }),
      onNeedGmail: () => {
        setActiveTab('shift')
        setGmailConnectFocusToken((n) => n + 1)
      },
    })
  }, [])

  // Filet de sécurité : calques de capture orphelins / focus après dialogues
  useEffect(() => {
    const onResume = () => restoreUiInteractivity()
    const onVisibility = () => {
      if (document.visibilityState === 'visible') onResume()
    }
    window.addEventListener('focus', onResume)
    document.addEventListener('visibilitychange', onVisibility)
    restoreUiInteractivity()
    const stopWatchdog = installUiInteractivityWatchdog()
    return () => {
      window.removeEventListener('focus', onResume)
      document.removeEventListener('visibilitychange', onVisibility)
      stopWatchdog()
    }
  }, [])

  useEffect(() => {
    if (!data) return
    const slots = data.settings?.visitorSlots
    if (slots && Object.keys(slots).length >= VISITOR_COUNT) return
    const fixed = normalizeData(data)
    setData(fixed)
    void saveData(fixed)
  }, [data])

  useEffect(() => {
    if (!data) return

    const clean = () => {
      setData((prev) => {
        if (!prev) return prev
        const purged = purgeExpiredWorkers(prev)
        if (
          purged.workers === prev.workers &&
          purged.cardlessPeople === prev.cardlessPeople
        ) {
          return prev
        }
        const next = normalizeData(purged)
        void saveData(next)
        return next
      })
    }

    clean()
    const timer = window.setInterval(clean, 60_000)
    const onFocus = () => clean()
    window.addEventListener('focus', onFocus)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', onFocus)
    }
  }, [data === null])

  useEffect(() => {
    if (!toast) return
    const t = window.setTimeout(() => setToast(null), 2600)
    return () => window.clearTimeout(t)
  }, [toast])

  // Sync רשימת מורשים : API Sheet (prioritaire) ou Excel local
  useEffect(() => {
    const apiUrl = data?.settings.authorizedListApiUrl?.trim() ?? ''
    const apiSecret = data?.settings.authorizedListApiSecret?.trim() ?? ''
    const useApi = Boolean(apiUrl && apiSecret)
    const filePath = data?.settings.authorizedListExcelPath?.trim() ?? ''
    if (!useApi && (!filePath || !window.listeApi?.readAuthorizedListExcel)) {
      return
    }

    let cancelled = false
    let missingWarned = false
    let apiErrorWarned = false

    const applyPeople = (
      people: NonNullable<typeof data>['authorizedPeople'],
    ): {
      addedWorkers: number
      addedVisitors: number
      removedWorkers: number
      removedVisitors: number
    } => {
      let counts = {
        addedWorkers: 0,
        addedVisitors: 0,
        removedWorkers: 0,
        removedVisitors: 0,
      }
      const syncedAt = new Date().toISOString()
      setData((prev) => {
        if (!prev) return prev
        const merged = mergeAuthorizedIntoSidebar(
          prev.workers,
          prev.cardlessPeople,
          people,
        )
        counts = {
          addedWorkers: merged.addedWorkers,
          addedVisitors: merged.addedVisitors,
          removedWorkers: merged.removedWorkers,
          removedVisitors: merged.removedVisitors,
        }
        const next = normalizeData({
          ...prev,
          authorizedPeople: people,
          workers: merged.workers,
          cardlessPeople: merged.cardlessPeople,
          people: prunePresentAfterAuthorizedSync(prev.people, merged),
          rosterHistory: appendRosterHistory(
            prev.rosterHistory,
            historyEntriesFromSync({
              added: merged.addedPeople,
              removed: merged.removedPeople,
            }),
            syncedAt,
          ),
          settings: {
            ...prev.settings,
            authorizedListLastSyncedAt: syncedAt,
          },
        })
        void saveData(next)
        return next
      })
      return counts
    }

    const runApiSync = async () => {
      const result = await fetchAuthorizedListFromApi(apiUrl, apiSecret)
      if (cancelled) return
      if (!result.ok) {
        if (!apiErrorWarned) {
          apiErrorWarned = true
          setToast({
            message:
              result.error === 'unauthorized'
                ? 'סוד רשימת מורשים שגוי — בדקו בהגדרות'
                : 'סנכרון רשימת מורשים מהענן נכשל',
          })
        }
        return
      }
      apiErrorWarned = false
      const expiredRemoved = result.expiredRemoved ?? 0
      const fp = authorizedListFingerprint(result.people, result.updatedAt)
      const firstLoad = authorizedApiFingerprintRef.current == null
      const changed = authorizedApiFingerprintRef.current !== fp
      if (!firstLoad && !changed && expiredRemoved === 0) return

      authorizedApiFingerprintRef.current = fp
      const counts = applyPeople(result.people)
      if (
        firstLoad &&
        expiredRemoved === 0 &&
        counts.addedWorkers +
          counts.addedVisitors +
          counts.removedWorkers +
          counts.removedVisitors ===
          0
      ) {
        return
      }
      const base =
        expiredRemoved > 0
          ? `פג תוקף — הוסרו ${expiredRemoved} מהרשימה`
          : undefined
      setToast({
        message: formatAuthorizedSyncMessage(base, counts, result.people.length),
      })
    }

    const runExcelSync = async () => {
      const api = window.listeApi
      if (!api?.readAuthorizedListExcel) return

      let expiredRemoved = 0
      let people: NonNullable<typeof data>['authorizedPeople'] | null = null

      if (api.purgeExpiredAuthorizedListExcel) {
        const purged = await api.purgeExpiredAuthorizedListExcel(filePath)
        if (cancelled) return
        if (purged?.ok) {
          expiredRemoved = purged.removed
          people = purged.people
          if (purged.wrote) {
            const mt = await api.getAuthorizedListExcelMtime?.(filePath)
            if (typeof mt === 'number') authorizedExcelMtimeRef.current = mt
          }
        } else if (purged && !purged.ok && purged.error === 'not_found') {
          if (!missingWarned) {
            missingWarned = true
            setToast({
              message: 'קובץ ה־Excel לא נמצא — פתחו הגדרות ובחרו קובץ',
            })
          }
          return
        }
      }

      const mtime = await api.getAuthorizedListExcelMtime?.(filePath)
      if (cancelled) return
      if (typeof mtime !== 'number') {
        if (!missingWarned) {
          missingWarned = true
          setToast({
            message: 'קובץ ה־Excel לא נמצא — פתחו הגדרות ובחרו קובץ',
          })
        }
        return
      }

      const prevMtime = authorizedExcelMtimeRef.current
      const firstLoad = prevMtime == null
      const fileChanged = prevMtime != null && mtime > prevMtime
      if (!firstLoad && !fileChanged && expiredRemoved === 0) return

      if (!people || fileChanged) {
        const result = await api.readAuthorizedListExcel(filePath)
        if (!result?.ok || cancelled) return
        people = result.people
      }

      authorizedExcelMtimeRef.current = mtime
      const counts = applyPeople(people)
      if (firstLoad && expiredRemoved === 0 && counts.addedWorkers + counts.addedVisitors + counts.removedWorkers + counts.removedVisitors === 0) {
        return
      }
      const base =
        expiredRemoved > 0
          ? `פג תוקף — הוסרו ${expiredRemoved} מה־Excel`
          : undefined
      setToast({
        message: formatAuthorizedSyncMessage(base, counts, people.length),
      })
    }

    const runSync = () => (useApi ? runApiSync() : runExcelSync())

    void runSync()
    const pollId = window.setInterval(() => void runSync(), 4000)
    return () => {
      cancelled = true
      window.clearInterval(pollId)
    }
  }, [
    data?.settings.authorizedListApiUrl,
    data?.settings.authorizedListApiSecret,
    data?.settings.authorizedListExcelPath,
  ])

  useEffect(() => {
    const api = window.listeApi
    if (!api?.onUpdateAvailable) return

    const offAvailable = api.onUpdateAvailable((info) => {
      setUpdateState({ phase: 'available', version: info.version })
    })
    const offProgress = api.onUpdateProgress((info) => {
      setUpdateState((prev) => {
        const version =
          prev && 'version' in prev ? prev.version : __APP_VERSION__
        return {
          phase: 'downloading',
          version,
          percent: Math.max(0, Math.min(100, info.percent || 0)),
        }
      })
    })
    const offDownloaded = api.onUpdateDownloaded((info) => {
      setUpdateState({ phase: 'installing', version: info.version })
      void api.installUpdate()
    })
    const offError = api.onUpdateError((info) => {
      setUpdateState({ phase: 'error', message: info.message })
    })

    void (async () => {
      // Au démarrage : seulement récupérer une MAJ déjà trouvée par le main
      // (check réseau fait une fois au lancement côté Electron, ou via le badge version)
      const pending = await api.getPendingUpdate?.()
      if (pending?.version) {
        setUpdateState({ phase: 'available', version: pending.version })
      }
    })()

    return () => {
      offAvailable()
      offProgress()
      offDownloaded()
      offError()
    }
  }, [])

  async function startUpdateDownload() {
    if (!window.listeApi?.downloadUpdate || !updateState) return
    if (updateState.phase !== 'available') return
    setUpdateState({
      phase: 'downloading',
      version: updateState.version,
      percent: 0,
    })
    try {
      await window.listeApi.downloadUpdate()
    } catch {
      setUpdateState({
        phase: 'error',
        message: 'הורדת העדכון נכשלה',
      })
    }
  }

  async function checkUpdatesFromBadge() {
    if (
      updateState?.phase === 'downloading' ||
      updateState?.phase === 'installing' ||
      updateChecking
    ) {
      return
    }
    if (!window.listeApi?.checkForUpdates) {
      setToast({ message: 'בדיקת עדכונים זמינה רק באפליקציה המותקנת' })
      return
    }

    setUpdateChecking(true)
    try {
      const pending = await window.listeApi.getPendingUpdate?.()
      if (pending?.version) {
        setUpdateState({ phase: 'available', version: pending.version })
        return
      }

      const result = await window.listeApi.checkForUpdates()
      if (result.status === 'available' && result.version) {
        setUpdateState({ phase: 'available', version: result.version })
        return
      }
      if (result.status === 'error') {
        setUpdateState({
          phase: 'error',
          message: result.message || 'בדיקת העדכון נכשלה',
        })
        return
      }
      setToast({
        message: `אתם בגרסה העדכנית ביותר (v${result.version || __APP_VERSION__})`,
      })
    } catch {
      setToast({ message: 'בדיקת העדכון נכשלה' })
    } finally {
      setUpdateChecking(false)
    }
  }

  const presentCount = data?.people.filter(isPresent).length ?? 0

  const newExcelWorkersCount = useMemo(
    () => (data?.workers ?? []).filter((w) => w.newFromExcel).length,
    [data?.workers],
  )
  const newExcelVisitorsCount = useMemo(
    () => (data?.cardlessPeople ?? []).filter((c) => c.newFromExcel).length,
    [data?.cardlessPeople],
  )

  useEffect(() => {
    if (newExcelWorkersCount > prevNewExcelWorkersRef.current) {
      setHideWorkersNewBadge(false)
    }
    prevNewExcelWorkersRef.current = newExcelWorkersCount
  }, [newExcelWorkersCount])

  useEffect(() => {
    if (newExcelVisitorsCount > prevNewExcelVisitorsRef.current) {
      setHideVisitorsNewBadge(false)
      // Les ajouts sync ויזיטור vont dans מבקרים (pas ספקים)
      setCardlessAffiliateTab('employee')
    }
    prevNewExcelVisitorsRef.current = newExcelVisitorsCount
  }, [newExcelVisitorsCount])

  const sortedWorkers = useMemo(() => {
    if (!data) return []
    return [...data.workers].sort((a, b) =>
      workerDisplayName(a).localeCompare(workerDisplayName(b), 'he'),
    )
  }, [data])

  const filteredWorkers = useMemo(() => {
    const query = workerSearch.trim().toLowerCase()
    if (!query) return sortedWorkers
    return sortedWorkers.filter((w) =>
      workerDisplayName(w).toLowerCase().includes(query),
    )
  }, [sortedWorkers, workerSearch])

  const workerLettersPresent = useMemo(() => {
    const set = new Set<string>()
    for (const worker of filteredWorkers) {
      set.add(workerAlphaLetter(worker))
    }
    return set
  }, [filteredWorkers])

  const workerAlphaLetters = useMemo(() => [...HEBREW_ALPHABET], [])

  const sortedCardlessPeople = useMemo(() => {
    if (!data) return []
    return [...data.cardlessPeople]
      .filter((c) => cardlessRoleOf(c) === cardlessAffiliateTab)
      .sort((a, b) =>
        cardlessDisplayName(a).localeCompare(cardlessDisplayName(b), 'he'),
      )
  }, [data, cardlessAffiliateTab])

  const cardlessLettersPresent = useMemo(() => {
    const set = new Set<string>()
    for (const person of sortedCardlessPeople) {
      set.add(cardlessAlphaLetter(person))
    }
    return set
  }, [sortedCardlessPeople])

  /** Barre compacte : seulement les lettres présentes dans la liste */
  const cardlessAlphaLetters = useMemo((): string[] => {
    const letters: string[] = HEBREW_ALPHABET.filter((letter) =>
      cardlessLettersPresent.has(letter),
    )
    if (cardlessLettersPresent.has('#')) letters.push('#')
    return letters
  }, [cardlessLettersPresent])

  useEffect(() => {
    if (sortedWorkers.length === 0 && manageMode !== 'none') {
      setManageMode('none')
      setEditingWorker(null)
    }
  }, [sortedWorkers.length, manageMode])

  useEffect(() => {
    if (
      sidebarRoster === 'visitors' &&
      (data?.cardlessPeople.length ?? 0) === 0 &&
      manageMode !== 'none'
    ) {
      setManageMode('none')
      setEditingCardless(null)
    }
  }, [data?.cardlessPeople.length, manageMode, sidebarRoster])

  useEffect(() => {
    if (!selectedCardlessId || !data) return
    if (!data.cardlessPeople.some((c) => c.id === selectedCardlessId)) {
      setSelectedCardlessId(null)
    }
  }, [data, selectedCardlessId])

  useEffect(() => {
    if (cardlessAlphaLetters.length === 0) return
    if (!cardlessAlphaLetters.includes(activeCardlessLetter)) {
      setActiveCardlessLetter(cardlessAlphaLetters[0])
    }
  }, [cardlessAlphaLetters, activeCardlessLetter])

  useEffect(() => {
    const root = workersScrollRef.current
    if (!root || filteredWorkers.length === 0 || sidebarRoster !== 'workers') {
      return
    }

    const updateActiveLetter = () => {
      const wraps = root.querySelectorAll<HTMLElement>('[data-alpha-letter]')
      if (wraps.length === 0) return
      const rootTop = root.getBoundingClientRect().top
      let current = wraps[0].dataset.alphaLetter || 'א'
      for (const wrap of wraps) {
        const top = wrap.getBoundingClientRect().top - rootTop
        if (top <= 12) {
          current = wrap.dataset.alphaLetter || current
        } else {
          break
        }
      }
      setActiveWorkerLetter(current)
    }

    updateActiveLetter()
    root.addEventListener('scroll', updateActiveLetter, { passive: true })
    return () => root.removeEventListener('scroll', updateActiveLetter)
  }, [filteredWorkers, sidebarRoster])

  useEffect(() => {
    const root = cardlessScrollRef.current
    if (
      !root ||
      sortedCardlessPeople.length === 0 ||
      sidebarRoster !== 'visitors'
    ) {
      return
    }

    const updateActiveLetter = () => {
      const wraps = root.querySelectorAll<HTMLElement>('[data-alpha-letter]')
      if (wraps.length === 0) return
      const rootTop = root.getBoundingClientRect().top
      let current = wraps[0].dataset.alphaLetter || 'א'
      for (const wrap of wraps) {
        const top = wrap.getBoundingClientRect().top - rootTop
        if (top <= 12) {
          current = wrap.dataset.alphaLetter || current
        } else {
          break
        }
      }
      setActiveCardlessLetter(current)
    }

    updateActiveLetter()
    root.addEventListener('scroll', updateActiveLetter, { passive: true })
    return () => root.removeEventListener('scroll', updateActiveLetter)
  }, [sortedCardlessPeople, sidebarRoster])

  useEffect(() => {
    const rail = workersAlphaLettersRef.current
    if (!rail || sidebarRoster !== 'workers') return
    const activeBtn = rail.querySelector<HTMLElement>(
      '.workers-alpha-letter.is-active',
    )
    if (!activeBtn) return
    activeBtn.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [activeWorkerLetter, sidebarRoster, workerAlphaLetters])

  useEffect(() => {
    const rail = cardlessAlphaLettersRef.current
    if (!rail || sidebarRoster !== 'visitors') return
    const activeBtn = rail.querySelector<HTMLElement>(
      '.workers-alpha-letter.is-active',
    )
    if (!activeBtn) return
    activeBtn.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [activeCardlessLetter, sidebarRoster, cardlessAlphaLetters])

  function scrollWorkersToLetter(letter: string) {
    const root = workersScrollRef.current
    if (!root) return
    const target = root.querySelector<HTMLElement>(
      `[data-alpha-letter="${letter}"]`,
    )
    if (!target) return
    const rootRect = root.getBoundingClientRect()
    const targetRect = target.getBoundingClientRect()
    root.scrollTo({
      top: Math.max(0, root.scrollTop + (targetRect.top - rootRect.top) - 8),
      behavior: 'smooth',
    })
    setActiveWorkerLetter(letter)
  }

  function scrollCardlessToLetter(letter: string) {
    const root = cardlessScrollRef.current
    if (!root) return
    const target = root.querySelector<HTMLElement>(
      `[data-alpha-letter="${letter}"]`,
    )
    if (!target) return
    const rootRect = root.getBoundingClientRect()
    const targetRect = target.getBoundingClientRect()
    root.scrollTo({
      top: Math.max(0, root.scrollTop + (targetRect.top - rootRect.top) - 8),
      behavior: 'smooth',
    })
    setActiveCardlessLetter(letter)
  }

  const presentPeople = useMemo(() => {
    if (!data) return []
    return [...data.people]
      .filter(isPresent)
      .sort((a, b) => new Date(a.enteredAt).getTime() - new Date(b.enteredAt).getTime())
  }, [data])

  const filteredPresentPeople = useMemo(() => {
    if (!data) return []
    const query = listSearch.trim().toLowerCase()
    let list = [...presentPeople]

    if (listKindFilter === 'visitors') {
      list = list.filter((p) => p.kind === 'visitor')
    } else if (listKindFilter === 'workers_constant') {
      list = list.filter((p) => {
        if (p.kind !== 'named' || !p.workerId) return false
        const worker = data.workers.find((w) => w.id === p.workerId)
        return Boolean(worker && !worker.temporary)
      })
    } else if (listKindFilter === 'workers_temporary') {
      list = list.filter((p) => {
        if (p.kind !== 'named' || !p.workerId) return false
        const worker = data.workers.find((w) => w.id === p.workerId)
        return Boolean(worker?.temporary)
      })
    }

    if (query) {
      list = list.filter((p) => displayName(p).toLowerCase().includes(query))
    }
    if (listSort === 'name') {
      list.sort(comparePresentByName)
    } else if (listSort === 'time_desc') {
      list.sort(
        (a, b) =>
          new Date(b.enteredAt).getTime() - new Date(a.enteredAt).getTime(),
      )
    } else {
      list.sort(
        (a, b) =>
          new Date(a.enteredAt).getTime() - new Date(b.enteredAt).getTime(),
      )
    }
    return list
  }, [data, presentPeople, listSearch, listSort, listKindFilter])

  const listMaxColumns = useMemo(
    () => computeMaxColumns(filteredPresentPeople.length, false),
    [filteredPresentPeople.length, viewportTick],
  )

  const previewMaxColumns = useMemo(
    () => computeMaxColumns(filteredPresentPeople.length, true),
    [filteredPresentPeople.length, viewportTick],
  )

  const listColumnCount = resolveColumnCount(listColumnChoice, listMaxColumns)
  const previewColumnCount = resolveColumnCount(
    previewColumnChoice,
    previewMaxColumns,
  )

  const sortedBanned = useMemo(() => {
    if (!data) return []
    return [...data.banned].sort((a, b) =>
      bannedDisplayName(a).localeCompare(bannedDisplayName(b), 'he'),
    )
  }, [data])

  async function persist(next: AppData, message?: string) {
    setData(next)
    dataRef.current = next
    await saveData(next)
    if (message) setToast({ message })
  }

  /** Patch settings depuis dataRef — évite d’écraser עובד למעקב si on bascule כבוי/פעיל trop vite. */
  async function patchSettings(
    patch: Partial<AppData['settings']>,
    message?: string,
  ) {
    const prev = dataRef.current
    if (!prev) return
    await persist(
      {
        ...prev,
        settings: { ...prev.settings, ...patch },
      },
      message,
    )
  }

  function notifyAbsenceWatch(
    snapshot: AppData,
    person: PersonEntry,
    kind: 'enter' | 'exit',
  ) {
    if (!shouldNotifyAbsenceWatch(snapshot, person)) return
    if (!hasTelegramWatch(snapshot)) return
    const text = buildAbsenceWatchMessage(person, kind)
    void sendTelegramTextNow(text, undefined, snapshot.settings).catch(() => {
      /* ignore */
    })
  }

  const onShiftReportChange = useCallback((next: ShiftReport) => {
    setData((prev) => {
      if (!prev) return prev
      const dayKey =
        normalizeArchiveDateKey(next.date) ?? next.date.trim()
      const shiftReportsArchive = upsertShiftInArchive(
        prev.shiftReportsArchive,
        next,
        prev.shiftReportTexts,
      )
      const guardSync = applyCameraGuardFromShift(
        prev.cameraReportsArchive,
        prev.cameraReport,
        dayKey,
        next.shift,
        next.guardIn,
      )
      const updated = {
        ...prev,
        shiftReport: next,
        shiftReportsArchive,
        cameraReportsArchive: guardSync.cameraReportsArchive,
        cameraReport: guardSync.cameraReport ?? prev.cameraReport,
      }
      void saveData(updated)

      if (next.guardIn.trim()) {
        const camReport =
          guardSync.cameraReport ??
          getCameraFromArchive(
            guardSync.cameraReportsArchive,
            dayKey,
            next.shift,
            shiftReportsArchive,
          )
        void scheduleCameraReportAutoSave(
          updated.settings,
          camReport,
          guardSync.cameraReportsArchive,
        )
      }

      return updated
    })
  }, [])

  const onShiftContextChange = useCallback(
    (date: string, shift: ShiftKind, currentReport?: ShiftReport) => {
      setData((prev) => {
        if (!prev) return prev
        let shiftReportsArchive = prev.shiftReportsArchive
        const reportToSave = currentReport ?? prev.shiftReport
        if (reportToSave) {
          void flushShiftReportAutoSave(
            prev.settings,
            reportToSave,
            prev.shiftReportTexts,
          )
          shiftReportsArchive = upsertShiftInArchive(
            shiftReportsArchive,
            reportToSave,
            prev.shiftReportTexts,
          )
        }
        const shiftReport = getShiftFromArchive(
          shiftReportsArchive,
          date,
          shift,
          prev.shiftReportTexts,
        )
        const updated = { ...prev, shiftReportsArchive, shiftReport }
        void saveData(updated)
        return updated
      })
    },
    [],
  )

  const onShiftReportSettingsChange = useCallback(
    (partial: Partial<AppData['settings']>) => {
      setData((prev) => {
        if (!prev) return prev
        const updated = {
          ...prev,
          settings: { ...prev.settings, ...partial },
        }
        void saveData(updated)
        return updated
      })
    },
    [],
  )

  const onShiftReportTextsChange = useCallback((next: ShiftReportTexts) => {
    setData((prev) => {
      if (!prev) return prev
      const updated = {
        ...prev,
        shiftReportTexts: normalizeShiftReportTexts(next),
      }
      void saveData(updated)
      if (updated.shiftReport) {
        void scheduleShiftReportAutoSave(
          updated.settings,
          updated.shiftReport,
          updated.shiftReportTexts,
        )
      }
      return updated
    })
  }, [])

  const onCameraReportChange = useCallback((next: CameraReport) => {
    setData((prev) => {
      if (!prev) return prev
      const cameraReportsArchive = upsertCameraInArchive(
        prev.cameraReportsArchive,
        next,
      )
      const updated = { ...prev, cameraReport: next, cameraReportsArchive }
      void saveData(updated)
      void scheduleCameraReportAutoSave(
        updated.settings,
        next,
        cameraReportsArchive,
      )
      return updated
    })
  }, [])

  const onCameraContextChange = useCallback(
    (date: string, shift: ShiftKind, currentReport?: CameraReport) => {
      setData((prev) => {
        if (!prev) return prev
        let cameraReportsArchive = prev.cameraReportsArchive
        const reportToSave = currentReport ?? prev.cameraReport
        if (reportToSave) {
          cameraReportsArchive = upsertCameraInArchive(
            cameraReportsArchive,
            reportToSave,
          )
          void flushCameraReportAutoSave(
            prev.settings,
            reportToSave,
            cameraReportsArchive,
          )
        }
        const cameraReport = getCameraFromArchive(
          cameraReportsArchive,
          date,
          shift,
          prev.shiftReportsArchive,
        )
        const updated = { ...prev, cameraReportsArchive, cameraReport }
        void saveData(updated)
        return updated
      })
    },
    [],
  )

  const onCameraReportSettingsChange = useCallback(
    (partial: Partial<AppData['settings']>) => {
      setData((prev) => {
        if (!prev) return prev
        const updated = {
          ...prev,
          settings: { ...prev.settings, ...partial },
        }
        void saveData(updated)
        return updated
      })
    },
    [],
  )

  function clearManageMode() {
    setManageMode('none')
    setEditingWorker(null)
    setEditingCardless(null)
  }

  function clearCardlessSelection() {
    setSelectedCardlessId(null)
  }

  function onEditModeClick() {
    setManageMode((m) => (m === 'edit' ? 'none' : 'edit'))
    setEditingWorker(null)
    setEditingCardless(null)
    clearCardlessSelection()
  }

  function onDeleteModeClick() {
    setManageMode((m) => (m === 'delete' ? 'none' : 'delete'))
    setEditingWorker(null)
    setEditingCardless(null)
    clearCardlessSelection()
  }

  function normalizeAuthName(s: string): string {
    return s.trim().toLowerCase().replace(/\s+/g, ' ')
  }

  function authNameKey(firstName: string, lastName: string): string {
    return `${normalizeAuthName(firstName)}|${normalizeAuthName(lastName)}`
  }

  /**
   * Excel/Sheet סוג=קבוע → עובדים · סוג=ויזיטור → שמות לשיוך.
   * Ajoute les nouveaux et déplace si le סוג a changé.
   * Ne retire que les entrées gérées par la Sheet (fromAuthorizedList)
   * disparues / expirées — jamais les personnes locales seules.
   * Le violet (newFromExcel) ne s’applique qu’aux VRAIS nouveaux noms.
   */
  function mergeAuthorizedIntoSidebar(
    workers: Worker[],
    cardlessPeople: CardlessPerson[],
    authorized: AuthorizedPerson[],
  ): {
    workers: Worker[]
    cardlessPeople: CardlessPerson[]
    addedWorkers: number
    addedVisitors: number
    removedWorkers: number
    removedVisitors: number
    removedWorkerIds: string[]
    removedCardlessIds: string[]
    authorizedKeys: Set<string>
    addedPeople: RosterHistoryPerson[]
    removedPeople: RosterHistoryPerson[]
  } {
    let nextWorkers = [...workers]
    let nextCardless = [...cardlessPeople]
    let addedWorkers = 0
    let addedVisitors = 0
    const addedPeople: RosterHistoryPerson[] = []
    const removedPeople: RosterHistoryPerson[] = []

    const authorizedKeys = new Set<string>()
    for (const person of authorized) {
      if (isAuthorizedExpired(person.expiresOn)) continue
      const firstName = person.firstName.trim()
      const lastName = person.lastName.trim()
      if (!firstName && !lastName) continue
      const key = authNameKey(firstName, lastName)
      authorizedKeys.add(key)
      const inWorkers = nextWorkers.some(
        (w) => authNameKey(w.firstName, w.lastName) === key,
      )
      const inCardless = nextCardless.some(
        (c) => authNameKey(c.firstName, c.lastName) === key,
      )

      if (person.kind === 'visitor') {
        // Doit être dans ויזיטורים (מבקרים), pas עובדים
        const movedExitTime = nextWorkers.find(
          (w) => authNameKey(w.firstName, w.lastName) === key,
        )?.exitTime
        if (inWorkers) {
          nextWorkers = nextWorkers.filter(
            (w) => authNameKey(w.firstName, w.lastName) !== key,
          )
        }
        const expiry = applyRosterExpiresOn(person.expiresOn)
        if (!inCardless) {
          // Nouveau sur l’onglet ויזיטורים → violet + badge compteur
          nextCardless.push({
            id: createId(),
            firstName,
            lastName,
            ...expiry,
            exitTime: movedExitTime ?? '',
            assignment: 'unique',
            role: 'employee',
            newFromExcel: true,
            fromAuthorizedList: true,
          })
          addedVisitors += 1
          addedPeople.push({ firstName, lastName, kind: 'visitor' })
        } else {
          // Déjà dans ויזיטורים : lié à la Sheet, sans remettre le violet
          nextCardless = nextCardless.map((c) =>
            authNameKey(c.firstName, c.lastName) === key
              ? {
                  ...c,
                  ...expiry,
                  fromAuthorizedList: true,
                  newFromExcel: false,
                }
              : c,
          )
        }
      } else {
        // Doit être dans עובדים, pas ויזיטורים
        const expiry = applyRosterExpiresOn(person.expiresOn)
        const movedExitTime = nextCardless.find(
          (c) => authNameKey(c.firstName, c.lastName) === key,
        )?.exitTime
        if (inCardless) {
          nextCardless = nextCardless.filter(
            (c) => authNameKey(c.firstName, c.lastName) !== key,
          )
        }
        if (!inWorkers) {
          nextWorkers.push({
            id: createId(),
            firstName,
            lastName,
            ...expiry,
            exitTime: movedExitTime ?? '',
            newFromExcel: true,
            fromAuthorizedList: true,
          })
          addedWorkers += 1
          addedPeople.push({ firstName, lastName, kind: 'permanent' })
        } else {
          nextWorkers = nextWorkers.map((w) =>
            authNameKey(w.firstName, w.lastName) === key
              ? {
                  ...w,
                  ...expiry,
                  fromAuthorizedList: true,
                  newFromExcel: false,
                }
              : w,
          )
        }
      }
    }

    // Dédupliquer + préférer la fiche sans violet (déjà connue)
    const dedupeRoster = <
      T extends {
        firstName: string
        lastName: string
        newFromExcel?: boolean
      },
    >(
      list: T[],
    ): T[] => {
      const map = new Map<string, T>()
      const passthrough: T[] = []
      for (const item of list) {
        const key = authNameKey(item.firstName, item.lastName)
        if (key === '|') {
          passthrough.push(item)
          continue
        }
        const prev = map.get(key)
        if (!prev) {
          map.set(key, item)
          continue
        }
        // Garder la fiche « nouveau » (violet) si l’une des deux l’est
        if (!prev.newFromExcel && item.newFromExcel) map.set(key, item)
      }
      return [...map.values(), ...passthrough]
    }
    nextWorkers = dedupeRoster(nextWorkers)
    nextCardless = dedupeRoster(nextCardless)

    // Violet uniquement pour les ajouts de CETTE sync — pas les noms déjà connus
    const newlyAddedKeys = new Set(
      addedPeople.map((p) => authNameKey(p.firstName, p.lastName)),
    )
    nextWorkers = nextWorkers.map((w) => {
      const key = authNameKey(w.firstName, w.lastName)
      if (w.newFromExcel && authorizedKeys.has(key) && !newlyAddedKeys.has(key)) {
        return { ...w, newFromExcel: false }
      }
      return w
    })
    nextCardless = nextCardless.map((c) => {
      const key = authNameKey(c.firstName, c.lastName)
      if (c.newFromExcel && authorizedKeys.has(key) && !newlyAddedKeys.has(key)) {
        return { ...c, newFromExcel: false }
      }
      return c
    })

    // Retirer seulement les noms gérés par la Sheet, pas les locaux seuls.
    const workersToRemove = nextWorkers.filter(
      (w) =>
        (w.fromAuthorizedList === true || w.newFromExcel === true) &&
        !authorizedKeys.has(authNameKey(w.firstName, w.lastName)),
    )
    const cardlessToRemove = nextCardless.filter(
      (c) =>
        (c.fromAuthorizedList === true || c.newFromExcel === true) &&
        !authorizedKeys.has(authNameKey(c.firstName, c.lastName)),
    )
    const removedWorkerIds = workersToRemove.map((w) => w.id)
    const removedCardlessIds = cardlessToRemove.map((c) => c.id)
    for (const w of workersToRemove) {
      removedPeople.push({
        firstName: w.firstName,
        lastName: w.lastName,
        kind: 'permanent',
      })
    }
    for (const c of cardlessToRemove) {
      removedPeople.push({
        firstName: c.firstName,
        lastName: c.lastName,
        kind: 'visitor',
      })
    }
    const removedWorkers = removedWorkerIds.length
    const removedVisitors = removedCardlessIds.length

    if (removedWorkers > 0) {
      const drop = new Set(removedWorkerIds)
      nextWorkers = nextWorkers.filter((w) => !drop.has(w.id))
    }
    if (removedVisitors > 0) {
      const drop = new Set(removedCardlessIds)
      nextCardless = nextCardless.filter((c) => !drop.has(c.id))
    }

    return {
      workers: nextWorkers,
      cardlessPeople: nextCardless,
      addedWorkers,
      addedVisitors,
      removedWorkers,
      removedVisitors,
      removedWorkerIds,
      removedCardlessIds,
      authorizedKeys,
      addedPeople,
      removedPeople,
    }
  }

  /** Retire de נוכחים seulement les ids retirés par la sync (pas toute la liste locale). */
  function prunePresentAfterAuthorizedSync(
    people: PersonEntry[],
    merged: {
      removedWorkerIds: string[]
      removedCardlessIds: string[]
      authorizedKeys: Set<string>
    },
  ): PersonEntry[] {
    const dropWorkers = new Set(merged.removedWorkerIds)
    const dropCardless = new Set(merged.removedCardlessIds)
    if (dropWorkers.size === 0 && dropCardless.size === 0) return people
    return people.filter((p) => {
      if (p.workerId && dropWorkers.has(p.workerId)) return false
      if (p.cardlessPersonId && dropCardless.has(p.cardlessPersonId)) {
        return false
      }
      return true
    })
  }

  function formatAuthorizedSyncMessage(
    base: string | undefined,
    merged: {
      addedWorkers: number
      addedVisitors: number
      removedWorkers: number
      removedVisitors: number
    },
    peopleCount: number,
  ): string {
    const added = merged.addedWorkers + merged.addedVisitors
    const removed = merged.removedWorkers + merged.removedVisitors
    const parts: string[] = []
    if (added > 0) parts.push(`נוספו ${added}`)
    if (removed > 0) parts.push(`הוסרו ${removed}`)
    if (parts.length === 0) {
      return base?.trim() || `עודכן מה־Excel (${peopleCount})`
    }
    const tip = parts.join(' · ')
    return base?.trim() ? `${base} · ${tip}` : `עודכן מה־Excel · ${tip}`
  }

  function isAuthorizedOnSharedList(
    firstName: string,
    lastName: string,
  ): boolean {
    const f = normalizeAuthName(firstName)
    const l = normalizeAuthName(lastName)
    if (!f && !l) return true
    return (data?.authorizedPeople ?? []).some(
      (p) =>
        normalizeAuthName(p.firstName) === f &&
        normalizeAuthName(p.lastName) === l,
    )
  }

  /** הערות מה־Excel (עמודה הערות) עבור עובד לפי שם. */
  function getAuthorizedExcelNotes(
    firstName: string,
    lastName: string,
  ): string {
    const f = normalizeAuthName(firstName)
    const l = normalizeAuthName(lastName)
    if (!f && !l) return ''
    const match = (data?.authorizedPeople ?? []).find(
      (p) =>
        normalizeAuthName(p.firstName) === f &&
        normalizeAuthName(p.lastName) === l,
    )
    return match?.notes?.trim() ?? ''
  }

  function isExcelNoteNew(firstName: string, lastName: string, notes: string): boolean {
    const trimmed = notes.trim()
    if (!trimmed) return false
    const key = authNameKey(firstName, lastName)
    const seen = data?.settings.seenExcelNotes?.[key]
    return seen !== trimmed
  }

  function markExcelNoteSeen(
    firstName: string,
    lastName: string,
    notes: string,
  ) {
    if (!data) return
    const trimmed = notes.trim()
    if (!trimmed) return
    const key = authNameKey(firstName, lastName)
    if (data.settings.seenExcelNotes?.[key] === trimmed) return
    void persist({
      ...data,
      settings: {
        ...data.settings,
        seenExcelNotes: {
          ...(data.settings.seenExcelNotes ?? {}),
          [key]: trimmed,
        },
      },
    })
  }

  async function withEntryAuthorization(
    firstName: string,
    lastName: string,
    proceed: () => Promise<void>,
  ) {
    if (isAuthorizedOnSharedList(firstName, lastName)) {
      await proceed()
      return
    }
    // Remplacer la popup «עובד חדש» par «נדרש אישור»
    setShowNewWorker(false)
    resetNewWorkerForm()
    setPendingAuth({ firstName, lastName, proceed })
  }

  async function addWorkerToSite(worker: Worker) {
    if (!data) return
    clearManageMode()
    if (isWorkerPresent(data, worker.id)) {
      setToast({ message: `${workerDisplayName(worker)} כבר באתר` })
      return
    }
    await withEntryAuthorization(worker.firstName, worker.lastName, async () => {
      const entry: PersonEntry = {
        id: createId(),
        kind: 'named',
        workerId: worker.id,
        cardlessPersonId: null,
        firstName: worker.firstName,
        lastName: worker.lastName,
        visitorNumber: null,
        enteredAt: new Date().toISOString(),
        exitedAt: null,
      }
      const nextWorkers = worker.newFromExcel
        ? data.workers.map((w) =>
            w.id === worker.id ? { ...w, newFromExcel: false } : w,
          )
        : data.workers
      await persist(
        { ...data, workers: nextWorkers, people: [entry, ...data.people] },
        `${workerDisplayName(worker)} נוסף/ה`,
      )
      notifyAbsenceWatch(data, entry, 'enter')
    })
  }

  async function addVisitorToSite(
    visitorNumber: number,
    names?: { firstName: string; lastName: string },
  ) {
    if (!data) return
    if (isVisitorPresent(data, visitorNumber)) {
      setToast({ message: `ויזיטור ${visitorNumber} כבר באתר` })
      return
    }
    const firstName = names?.firstName.trim() ?? ''
    const lastName = names?.lastName.trim() ?? ''
    const doAdd = async () => {
      const entry: PersonEntry = {
        id: createId(),
        kind: 'visitor',
        workerId: null,
        cardlessPersonId: null,
        firstName,
        lastName,
        visitorNumber,
        enteredAt: new Date().toISOString(),
        exitedAt: null,
      }
      const nameLabel = `${firstName} ${lastName}`.trim()
      await persist(
        { ...data, people: [entry, ...data.people] },
        nameLabel
          ? `ויזיטור ${visitorNumber} · ${nameLabel} נוסף`
          : `ויזיטור ${visitorNumber} נוסף`,
      )
      notifyAbsenceWatch(data, entry, 'enter')
    }
    if (firstName || lastName) {
      await withEntryAuthorization(firstName, lastName, doAdd)
    } else {
      await doAdd()
    }
  }

  function resetNewWorkerForm() {
    setNewWorker(emptyNamed)
    setNewWorkerExpiresOn('')
    setNewWorkerExitTime('')
  }

  function resetNewCardlessForm() {
    setNewCardless(emptyNamed)
    setNewCardlessExpiresOn('')
    setNewCardlessExitTime('')
    setNewCardlessAssignment('unique')
  }

  async function createNewCardless(e: FormEvent) {
    e.preventDefault()
    if (!data) return
    const firstName = newCardless.firstName.trim()
    const lastName = newCardless.lastName.trim()
    if (!firstName) {
      setToast({ message: 'שם פרטי חובה' })
      return
    }

    const exists = data.cardlessPeople.some(
      (c) =>
        c.firstName.toLowerCase() === firstName.toLowerCase() &&
        c.lastName.toLowerCase() === lastName.toLowerCase(),
    )
    if (exists) {
      setToast({ message: 'השם כבר קיים ברשימה' })
      return
    }

    const expiry = applyRosterExpiresOn(newCardlessExpiresOn)
    const person: CardlessPerson = {
      id: createId(),
      firstName,
      lastName,
      ...expiry,
      exitTime: newCardlessExitTime,
      assignment: newCardlessAssignment,
      role: cardlessAffiliateTab,
      fromAuthorizedList: Boolean(expiry.expiresOn),
    }
    const display = cardlessDisplayName(person)
    const assignLabel =
      newCardlessAssignment === 'unique' ? 'יחיד' : 'מרובה'
    const sheetPeople = expiry.expiresOn
      ? await syncAuthorizedPersonToSheet(
          firstName,
          lastName,
          'visitor',
          expiry.expiresOn,
        )
      : undefined
    await persist(
      {
        ...data,
        cardlessPeople: [person, ...data.cardlessPeople],
        ...(sheetPeople
          ? {
              authorizedPeople: sheetPeople,
              settings: {
                ...data.settings,
                authorizedListLastSyncedAt: new Date().toISOString(),
              },
            }
          : {}),
      },
      expiry.expiresOn
        ? `${display} נוסף (${assignLabel} · עד ${formatAuthorizedExpiresOnHe(expiry.expiresOn)})`
        : `${display} נוסף (${assignLabel})`,
    )
    setShowNewCardless(false)
    resetNewCardlessForm()
  }

  async function removeCardlessPerson(person: CardlessPerson) {
    if (!data) return
    await persist(
      {
        ...data,
        cardlessPeople: data.cardlessPeople.filter((c) => c.id !== person.id),
        rosterHistory: appendRosterHistory(data.rosterHistory, [
          {
            action: 'removed',
            source: 'manual',
            kind: 'visitor',
            firstName: person.firstName.trim(),
            lastName: person.lastName.trim(),
          },
        ]),
      },
      `${cardlessDisplayName(person)} הוסר מהרשימה`,
    )
  }

  async function onCardlessNameClick(person: CardlessPerson) {
    if (!data) return
    if (manageMode === 'edit') {
      setEditingRosterKind('visitor')
      setEditingCardless({ ...person })
      return
    }
    if (manageMode === 'delete') {
      await removeCardlessPerson(person)
      if (selectedCardlessId === person.id) clearCardlessSelection()
      return
    }
    if (isCardlessBlocked(data, person)) {
      setToast({ message: `${cardlessDisplayName(person)} כבר באתר (יחיד)` })
      return
    }
    setSelectedCardlessId((prev) => (prev === person.id ? null : person.id))
  }

  /** Écrit kind + expiresOn dans la Sheet pour que le sync ne remette pas l’ancien état. */
  async function syncAuthorizedPersonToSheet(
    firstName: string,
    lastName: string,
    kind: 'permanent' | 'visitor',
    expiresOn = '',
  ): Promise<AuthorizedPerson[] | undefined> {
    const apiUrl = data?.settings.authorizedListApiUrl?.trim() ?? ''
    const secret = data?.settings.authorizedListApiSecret?.trim() ?? ''
    if (!apiUrl || !secret) return undefined

    const existing = (data?.authorizedPeople ?? []).find(
      (p) => authNameKey(p.firstName, p.lastName) === authNameKey(firstName, lastName),
    )
    const result = await upsertAuthorizedPersonToApi(apiUrl, secret, {
      id: existing?.id,
      firstName,
      lastName,
      kind,
      notes: existing?.notes ?? '',
      expiresOn,
    })
    if (!result.ok) {
      setToast({
        message:
          result.error === 'offline'
            ? 'נשמר מקומית — אין חיבור לסנכרון Sheet'
            : 'נשמר מקומית — עדכון Sheet נכשל (הסנכרון עלול להחזיר)',
      })
      return undefined
    }
    return result.people
  }

  async function saveEditedCardless(e: FormEvent) {
    e.preventDefault()
    if (!data || !editingCardless) return
    const firstName = editingCardless.firstName.trim()
    const lastName = editingCardless.lastName.trim()
    if (!firstName) {
      setToast({ message: 'שם פרטי חובה' })
      return
    }

    const expiry = applyRosterExpiresOn(rosterExpiresOnOf(editingCardless))

    // Conversion ויזיטור → עובד
    if (editingRosterKind === 'worker') {
      const duplicateWorker = data.workers.some(
        (w) =>
          w.firstName.toLowerCase() === firstName.toLowerCase() &&
          w.lastName.toLowerCase() === lastName.toLowerCase(),
      )
      if (duplicateWorker) {
        setToast({ message: 'עובד עם שם זה כבר קיים' })
        return
      }
      const worker: Worker = {
        id: createId(),
        firstName,
        lastName,
        ...expiry,
        exitTime: editingCardless.exitTime ?? '',
        newFromExcel: false,
        fromAuthorizedList: true,
      }
      const nextPeople = data.people.map((p) =>
        p.cardlessPersonId === editingCardless.id
          ? {
              ...p,
              firstName,
              lastName,
              workerId: worker.id,
              cardlessPersonId: null,
              kind: 'named' as const,
            }
          : p,
      )
      const sheetPeople = await syncAuthorizedPersonToSheet(
        firstName,
        lastName,
        'permanent',
        expiry.expiresOn,
      )
      await persist(
        {
          ...data,
          workers: [...data.workers, worker],
          cardlessPeople: data.cardlessPeople.filter(
            (c) => c.id !== editingCardless.id,
          ),
          people: nextPeople,
          ...(sheetPeople
            ? {
                authorizedPeople: sheetPeople,
                settings: {
                  ...data.settings,
                  authorizedListLastSyncedAt: new Date().toISOString(),
                },
              }
            : {}),
          rosterHistory: appendRosterHistory(data.rosterHistory, [
            {
              action: 'added',
              source: 'manual',
              kind: 'permanent',
              firstName,
              lastName,
            },
            {
              action: 'removed',
              source: 'manual',
              kind: 'visitor',
              firstName: editingCardless.firstName.trim(),
              lastName: editingCardless.lastName.trim(),
            },
          ]),
        },
        'הועבר לרשימת עובדים',
      )
      setEditingCardless(null)
      clearCardlessSelection()
      return
    }

    const duplicate = data.cardlessPeople.some(
      (c) =>
        c.id !== editingCardless.id &&
        c.firstName.toLowerCase() === firstName.toLowerCase() &&
        c.lastName.toLowerCase() === lastName.toLowerCase(),
    )
    if (duplicate) {
      setToast({ message: 'שם זה כבר קיים ברשימה' })
      return
    }

    const assignment: CardlessAssignment =
      editingCardless.assignment === 'unique' ||
      editingCardless.assignment === 'multiple'
        ? editingCardless.assignment
        : 'multiple'
    const updated: CardlessPerson = {
      ...editingCardless,
      firstName,
      lastName,
      assignment,
      role: cardlessRoleOf(editingCardless),
      ...expiry,
      fromAuthorizedList:
        Boolean(editingCardless.fromAuthorizedList) || Boolean(expiry.expiresOn),
    }
    const nextCardless = data.cardlessPeople.map((c) =>
      c.id === editingCardless.id ? updated : c,
    )
    const shouldSyncSheet =
      Boolean(updated.fromAuthorizedList) || Boolean(expiry.expiresOn)
    const sheetPeople = shouldSyncSheet
      ? await syncAuthorizedPersonToSheet(
          firstName,
          lastName,
          'visitor',
          expiry.expiresOn,
        )
      : undefined
    await persist(
      {
        ...data,
        cardlessPeople: nextCardless,
        ...(sheetPeople
          ? {
              authorizedPeople: sheetPeople,
              settings: {
                ...data.settings,
                authorizedListLastSyncedAt: new Date().toISOString(),
              },
            }
          : {}),
      },
      'השם עודכן',
    )
    setEditingCardless(null)
    if (assignment === 'unique' && isCardlessBlocked(data, updated)) {
      clearCardlessSelection()
    }
  }

  async function affiliateCardlessToVisitor(
    person: CardlessPerson,
    visitorNumber: number,
  ) {
    if (!data) return
    if (isCardlessBlocked(data, person)) {
      setToast({ message: `${cardlessDisplayName(person)} כבר באתר (יחיד)` })
      clearCardlessSelection()
      return
    }
    const role = cardlessRoleOf(person)
    const open = isVisitorNumberOpen(data, visitorNumber)
    if (role === 'employee' && !open) {
      setToast({ message: `ויזיטור ${visitorNumber} סגור — למבקרים בחרו ויזיטור פתוח` })
      return
    }
    if (role === 'supplier' && open) {
      setToast({
        message: `ויזיטור ${visitorNumber} פתוח — לספקים בחרו ויזיטור סגור (לבן)`,
      })
      return
    }
    if (isVisitorPresent(data, visitorNumber)) {
      setToast({ message: `ויזיטור ${visitorNumber} כבר באתר` })
      return
    }
    const firstName = person.firstName.trim()
    const lastName = person.lastName.trim()
    const display = cardlessDisplayName(person)
    await withEntryAuthorization(firstName, lastName, async () => {
      const entry: PersonEntry = {
        id: createId(),
        kind: 'visitor',
        workerId: null,
        cardlessPersonId: person.id,
        firstName,
        lastName,
        visitorNumber,
        enteredAt: new Date().toISOString(),
        exitedAt: null,
      }
      const nextCardless = person.newFromExcel
        ? data.cardlessPeople.map((c) =>
            c.id === person.id ? { ...c, newFromExcel: false } : c,
          )
        : data.cardlessPeople
      await persist(
        {
          ...data,
          cardlessPeople: nextCardless,
          people: [entry, ...data.people],
        },
        `ויזיטור ${visitorNumber} · ${display} נוסף`,
      )
      notifyAbsenceWatch(data, entry, 'enter')
      clearCardlessSelection()
    })
  }

  async function createNewWorker(e: FormEvent) {
    e.preventDefault()
    if (!data) return
    const firstName = newWorker.firstName.trim()
    const lastName = newWorker.lastName.trim()
    if (!firstName) {
      setToast({ message: 'שם פרטי חובה' })
      return
    }

    const exists = data.workers.some(
      (w) =>
        w.firstName.toLowerCase() === firstName.toLowerCase() &&
        w.lastName.toLowerCase() === lastName.toLowerCase(),
    )
    if (exists) {
      setToast({ message: 'העובד כבר קיים ברשימה' })
      return
    }

    const expiry = applyRosterExpiresOn(newWorkerExpiresOn)
    const display = `${firstName} ${lastName}`.trim()
    await withEntryAuthorization(firstName, lastName, async () => {
      const worker: Worker = {
        id: createId(),
        firstName,
        lastName,
        ...expiry,
        exitTime: newWorkerExitTime,
        fromAuthorizedList: Boolean(expiry.expiresOn),
      }
      const entry: PersonEntry = {
        id: createId(),
        kind: 'named',
        workerId: worker.id,
        cardlessPersonId: null,
        firstName,
        lastName,
        visitorNumber: null,
        enteredAt: new Date().toISOString(),
        exitedAt: null,
      }
      const sheetPeople = expiry.expiresOn
        ? await syncAuthorizedPersonToSheet(
            firstName,
            lastName,
            'permanent',
            expiry.expiresOn,
          )
        : undefined
      await persist(
        {
          ...data,
          workers: [...data.workers, worker],
          people: [entry, ...data.people],
          ...(sheetPeople
            ? {
                authorizedPeople: sheetPeople,
                settings: {
                  ...data.settings,
                  authorizedListLastSyncedAt: new Date().toISOString(),
                },
              }
            : {}),
        },
        expiry.expiresOn
          ? `${display} נוסף (עד ${formatAuthorizedExpiresOnHe(expiry.expiresOn)})`
          : `${display} נוסף (קבוע)`,
      )
      notifyAbsenceWatch(data, entry, 'enter')
      setShowNewWorker(false)
      resetNewWorkerForm()
    })
  }

  async function onWorkerCardClick(worker: Worker) {
    if (manageMode === 'edit') {
      setEditingRosterKind('worker')
      setEditingWorker({ ...worker })
      return
    }
    if (manageMode === 'delete') {
      await removeWorkerFromRoster(worker)
      return
    }
    await addWorkerToSite(worker)
  }

  async function saveEditedWorker(e: FormEvent) {
    e.preventDefault()
    if (!data || !editingWorker) return
    const firstName = editingWorker.firstName.trim()
    const lastName = editingWorker.lastName.trim()
    if (!firstName) {
      setToast({ message: 'שם פרטי חובה' })
      return
    }

    const expiry = applyRosterExpiresOn(rosterExpiresOnOf(editingWorker))

    // Conversion עובד → ויזיטור (מבקרים)
    if (editingRosterKind === 'visitor') {
      const duplicateCardless = data.cardlessPeople.some(
        (c) =>
          c.firstName.toLowerCase() === firstName.toLowerCase() &&
          c.lastName.toLowerCase() === lastName.toLowerCase(),
      )
      if (duplicateCardless) {
        setToast({ message: 'שם זה כבר קיים ברשימת הויזיטורים' })
        return
      }
      const cardless: CardlessPerson = {
        id: createId(),
        firstName,
        lastName,
        ...expiry,
        exitTime: editingWorker.exitTime ?? '',
        assignment: 'unique',
        role: 'employee',
        newFromExcel: false,
        fromAuthorizedList: true,
      }
      const nextPeople = data.people.map((p) =>
        p.workerId === editingWorker.id
          ? {
              ...p,
              firstName,
              lastName,
              workerId: null,
              cardlessPersonId: cardless.id,
            }
          : p,
      )
      const sheetPeople = await syncAuthorizedPersonToSheet(
        firstName,
        lastName,
        'visitor',
        expiry.expiresOn,
      )
      await persist(
        {
          ...data,
          workers: data.workers.filter((w) => w.id !== editingWorker.id),
          cardlessPeople: [...data.cardlessPeople, cardless],
          people: nextPeople,
          ...(sheetPeople
            ? {
                authorizedPeople: sheetPeople,
                settings: {
                  ...data.settings,
                  authorizedListLastSyncedAt: new Date().toISOString(),
                },
              }
            : {}),
          rosterHistory: appendRosterHistory(data.rosterHistory, [
            {
              action: 'added',
              source: 'manual',
              kind: 'visitor',
              firstName,
              lastName,
            },
            {
              action: 'removed',
              source: 'manual',
              kind: 'permanent',
              firstName: editingWorker.firstName.trim(),
              lastName: editingWorker.lastName.trim(),
            },
          ]),
        },
        'הועבר לרשימת ויזיטורים',
      )
      setEditingWorker(null)
      return
    }

    const duplicate = data.workers.some(
      (w) =>
        w.id !== editingWorker.id &&
        w.firstName.toLowerCase() === firstName.toLowerCase() &&
        w.lastName.toLowerCase() === lastName.toLowerCase(),
    )
    if (duplicate) {
      setToast({ message: 'עובד עם שם זה כבר קיים' })
      return
    }

    const updated: Worker = {
      ...editingWorker,
      firstName,
      lastName,
      ...expiry,
      fromAuthorizedList:
        Boolean(editingWorker.fromAuthorizedList) || Boolean(expiry.expiresOn),
    }
    const nextWorkers = data.workers.map((w) =>
      w.id === editingWorker.id ? updated : w,
    )
    const nextPeople = data.people.map((p) =>
      p.workerId === editingWorker.id ? { ...p, firstName, lastName } : p,
    )
    const shouldSyncSheet =
      Boolean(updated.fromAuthorizedList) || Boolean(expiry.expiresOn)
    const sheetPeople = shouldSyncSheet
      ? await syncAuthorizedPersonToSheet(
          firstName,
          lastName,
          'permanent',
          expiry.expiresOn,
        )
      : undefined
    await persist(
      {
        ...data,
        workers: nextWorkers,
        people: nextPeople,
        ...(sheetPeople
          ? {
              authorizedPeople: sheetPeople,
              settings: {
                ...data.settings,
                authorizedListLastSyncedAt: new Date().toISOString(),
              },
            }
          : {}),
      },
      'העובד עודכן',
    )
    setEditingWorker(null)
  }

  async function removeWorkerFromRoster(worker: Worker) {
    if (!data) return
    if (
      !window.confirm(
        `למחוק את ${workerDisplayName(worker)} מהרשימה?\n(אם הוא באתר, הוא יוסר גם משם.)`,
      )
    ) {
      return
    }
    const removed = data.people.filter(
      (p) => p.workerId === worker.id && isPresent(p),
    )
    await persist(
      {
        ...data,
        workers: data.workers.filter((w) => w.id !== worker.id),
        people: data.people.filter((p) => p.workerId !== worker.id),
        rosterHistory: appendRosterHistory(data.rosterHistory, [
          {
            action: 'removed',
            source: 'manual',
            kind: 'permanent',
            firstName: worker.firstName.trim(),
            lastName: worker.lastName.trim(),
          },
        ]),
      },
      'העובד נמחק',
    )
    for (const person of removed) {
      notifyAbsenceWatch(data, person, 'exit')
    }
  }

  async function markExit(id: string) {
    if (!data) return
    const person = data.people.find((p) => p.id === id)
    if (!person) return
    await persist(
      { ...data, people: data.people.filter((p) => p.id !== id) },
      `${displayName(person)} הוסר מהאתר`,
    )
    notifyAbsenceWatch(data, person, 'exit')
  }

  async function setVisitorSlotAccess(
    visitorNumber: number,
    mode: VisitorAccess,
  ) {
    if (!data) return
    const key = String(visitorNumber)
    const visitorSlots = {
      ...normalizeData(data).settings.visitorSlots,
      [key]: {
        access: mode,
        openUntil: mode === 'open_temp' ? endOfTodayMidnight() : null,
      },
    }
    await persist({
      ...data,
      settings: { ...data.settings, visitorSlots },
    })
  }

  async function applyVisitorModeToAll(mode: VisitorAccess) {
    if (!data) return
    const visitorSlots = { ...normalizeData(data).settings.visitorSlots }
    const openUntil = mode === 'open_temp' ? endOfTodayMidnight() : null
    for (let n = 1; n <= VISITOR_COUNT; n++) {
      visitorSlots[String(n)] = { access: mode, openUntil }
    }
    const labels: Record<VisitorAccess, string> = {
      closed: 'כל הויזיטורים נסגרו',
      open_temp: 'כל הויזיטורים פתוחים עד חצות',
      open_constant: 'כל הויזיטורים פתוחים קבוע',
    }
    await persist(
      { ...data, settings: { ...data.settings, visitorSlots } },
      labels[mode],
    )
  }

  function resetBannedForm() {
    setNewBanned(emptyBanned)
  }

  async function createBannedPerson(e: FormEvent) {
    e.preventDefault()
    if (!data) return
    const firstName = newBanned.firstName.trim()
    const lastName = newBanned.lastName.trim()
    const reason = newBanned.reason.trim()
    const plateNumber = newBanned.plateNumber.trim()
    const idNumber = newBanned.idNumber.trim()
    if (!firstName || !lastName) {
      setToast({ message: 'שם פרטי ושם משפחה חובה' })
      return
    }

    const exists = data.banned.some(
      (b) =>
        b.firstName.toLowerCase() === firstName.toLowerCase() &&
        b.lastName.toLowerCase() === lastName.toLowerCase(),
    )
    if (exists) {
      setToast({ message: 'האדם כבר ברשימת האסורים' })
      return
    }

    const person: BannedPerson = {
      id: createId(),
      firstName,
      lastName,
      reason,
      plateNumber,
      idNumber,
      addedAt: new Date().toISOString(),
    }
    await persist(
      { ...data, banned: [...data.banned, person] },
      `${bannedDisplayName(person)} נוסף לרשימת האסורים`,
    )
    setShowBannedModal(false)
    resetBannedForm()
  }

  async function saveEditedBanned(e: FormEvent) {
    e.preventDefault()
    if (!data || !editingBanned) return
    const firstName = editingBanned.firstName.trim()
    const lastName = editingBanned.lastName.trim()
    const reason = editingBanned.reason.trim()
    const plateNumber = editingBanned.plateNumber.trim()
    const idNumber = editingBanned.idNumber.trim()
    if (!firstName || !lastName) {
      setToast({ message: 'שם פרטי ושם משפחה חובה' })
      return
    }

    const duplicate = data.banned.some(
      (b) =>
        b.id !== editingBanned.id &&
        b.firstName.toLowerCase() === firstName.toLowerCase() &&
        b.lastName.toLowerCase() === lastName.toLowerCase(),
    )
    if (duplicate) {
      setToast({ message: 'אדם עם שם זה כבר קיים ברשימה' })
      return
    }

    const nextBanned = data.banned.map((b) =>
      b.id === editingBanned.id
        ? {
            ...editingBanned,
            firstName,
            lastName,
            reason,
            plateNumber,
            idNumber,
          }
        : b,
    )
    await persist({ ...data, banned: nextBanned }, 'הרשומה עודכנה')
    setEditingBanned(null)
  }

  async function removeBannedPerson(person: BannedPerson) {
    if (!data) return
    if (
      !window.confirm(
        `להסיר את ${bannedDisplayName(person)} מרשימת האסורים?`,
      )
    ) {
      return
    }
    await persist(
      { ...data, banned: data.banned.filter((b) => b.id !== person.id) },
      'הרשומה הוסרה',
    )
  }

  async function sendEmergencyList() {
    if (!data) return
    if (!hasTelegramEmergency(data)) {
      setToast({ message: telegramErrorMessage('telegram_not_configured') })
      return
    }
    setBusy(true)
    try {
      const present = data.people.filter(isPresent)
      const text = buildEmergencyMessage(data, present)
      const emergencyChatId = data.settings.telegramEmergencyChatId!.trim()
      const result = await sendTelegramTextNow(
        text,
        emergencyChatId,
        data.settings,
      )
      if (!result.ok) {
        setToast({ message: telegramErrorMessage(result.error) })
        return
      }
      setToast({ message: 'רשימת החירום נשלחה ב־Telegram' })
    } catch {
      setToast({ message: telegramErrorMessage('failed') })
    } finally {
      setBusy(false)
      restoreUiInteractivity()
    }
  }

  async function sendPreviewListTextToTelegram() {
    if (!data) return
    if (!hasTelegramWatch(data)) {
      setToast({ message: telegramErrorMessage('telegram_not_configured') })
      return
    }
    setBusy(true)
    try {
      const text = buildPresenceListMessage(data, filteredPresentPeople)
      const result = await sendTelegramTextNow(text, undefined, data.settings)
      if (!result.ok) {
        setToast({ message: telegramErrorMessage(result.error) })
        return
      }
      setToast({ message: 'הרשימה נשלחה ב־Telegram' })
    } catch {
      setToast({ message: telegramErrorMessage('failed') })
    } finally {
      setBusy(false)
      restoreUiInteractivity()
    }
  }

  if (!data) {
    return (
      <div className="app-root">
        <div className="app-shell app-loading">
          <p className="empty">טוען…</p>
        </div>
      </div>
    )
  }

  const renderPresenceListBody = (
    people: typeof presentPeople,
    options?: {
      showActions?: boolean
      showFilters?: boolean
      layout?: ListLayout
      columnCount?: number
      columnChoice?: ColumnChoice
      onColumnChoiceChange?: (value: ColumnChoice) => void
    },
  ) => {
    const showActions = options?.showActions !== false
    const showFilters = options?.showFilters === true
    const layout = options?.layout ?? 'rows'
    const isDocument = !showActions
    const preferColumns = layout === 'columns'
    const columnCount = Math.min(
      COLUMN_CHOICE_MAX,
      Math.max(1, options?.columnCount ?? 1),
    )
    const docColsClass = preferColumns
      ? isDocument
        ? 'doc-columns'
        : 'layout-columns'
      : isDocument
        ? 'doc-cols-1 doc-scroll-list'
        : 'layout-rows'
    const docCompact =
      (isDocument || preferColumns) && people.length > 12 ? 'doc-compact' : ''
    const columnsStyle = preferColumns
      ? ({
          gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))`,
        } as const)
      : undefined

    return (
    <>
      <div className="list-capture-header">
        <h2>רשימת נוכחים</h2>
        {showFilters && (
          <div className="list-toolbar">
            <div className="search-field list-search-field">
              <IconSearch />
              <input
                type="search"
                className="list-search"
                value={listSearch}
                onChange={(e) => setListSearch(e.target.value)}
                placeholder="חיפוש לפי שם…"
                aria-label="חיפוש לפי שם"
              />
            </div>
            <FancySelect
              className="list-sort-picker"
              triggerClassName="list-sort-trigger"
              ariaLabel="מיון הרשימה"
              value={listSort}
              options={[
                { value: 'time_asc', label: 'שעה · מוקדם תחילה' },
                { value: 'time_desc', label: 'שעה · מאוחר תחילה' },
                { value: 'name', label: 'סדר אלפביתי' },
              ]}
              onChange={(v) => setListSort(v as ListSort)}
            />
            <FancySelect
              className="list-kind-picker"
              triggerClassName="list-kind-trigger"
              ariaLabel="סינון לפי סוג"
              value={listKindFilter}
              options={[
                { value: 'all', label: 'הכל' },
                { value: 'visitors', label: 'ויזיטורים' },
                { value: 'workers_constant', label: 'עובדים קבועים' },
                { value: 'workers_temporary', label: 'עובדים זמניים' },
              ]}
              onChange={(v) => setListKindFilter(v as ListKindFilter)}
            />
            <div className="list-layout-controls">
              <div className="list-layout-toggle" role="group" aria-label="תצוגת רשימה">
                <button
                  type="button"
                  className={`layout-icon-btn ${layout === 'rows' ? 'active' : ''}`}
                  onClick={() => setListLayout('rows')}
                  title="רשימה גלילה"
                  aria-label="רשימה גלילה"
                >
                  <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
                    <rect x="2" y="3" width="16" height="3" rx="1" fill="currentColor" />
                    <rect x="2" y="8.5" width="16" height="3" rx="1" fill="currentColor" />
                    <rect x="2" y="14" width="16" height="3" rx="1" fill="currentColor" />
                  </svg>
                </button>
                <button
                  type="button"
                  className={`layout-icon-btn ${layout === 'columns' ? 'active' : ''}`}
                  onClick={() => setListLayout('columns')}
                  title="תצוגה בעמודות"
                  aria-label="תצוגה בעמודות"
                >
                  <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
                    <rect x="2" y="2" width="7" height="16" rx="1.5" fill="currentColor" />
                    <rect x="11" y="2" width="7" height="16" rx="1.5" fill="currentColor" />
                  </svg>
                </button>
              </div>
              {options?.onColumnChoiceChange && (
                <div
                  className={`column-count-slot ${preferColumns ? 'is-visible' : 'is-hidden'}`}
                  aria-hidden={!preferColumns}
                >
                  <ColumnCountPicker
                    choice={options.columnChoice ?? 'max'}
                    onChange={options.onColumnChoiceChange}
                  />
                </div>
              )}
            </div>
          </div>
        )}
        <div className="list-datetime">
          <span>
            {new Date().toLocaleDateString('he-IL', {
              day: '2-digit',
              month: '2-digit',
              year: 'numeric',
            })}
          </span>
          <span>
            {new Date().toLocaleTimeString('he-IL', {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </span>
        </div>
      </div>

      {people.length === 0 ? (
        <div className="empty main-people">
          {showFilters &&
          listKindFilter !== 'all' &&
          presentPeople.length > 0 &&
          people.length === 0
            ? 'אין תוצאות לסינון שנבחר.'
            : showFilters && listSearch.trim() && presentPeople.length > 0
            ? 'לא נמצאו תוצאות לחיפוש.'
            : 'אין אף אחד באתר כרגע.'}
        </div>
      ) : (
        <div
          className={`people main-people ${docColsClass} ${docCompact}`.trim()}
          style={columnsStyle}
          data-cols={preferColumns ? columnCount : undefined}
        >
          {people.map((person, index) => {
            let accentClass = ''
            let isFixedWorker = false
            if (person.kind === 'visitor' && person.visitorNumber != null && data) {
              const slot = getVisitorSlot(data, person.visitorNumber)
              const open = isVisitorNumberOpen(data, person.visitorNumber)
              if (open && slot.access === 'open_constant') {
                accentClass = 'is-visitor-open'
              } else if (open && slot.access === 'open_temp') {
                accentClass = 'is-visitor-temp'
              }
            }
            let rosterExpiresOn = ''
            if (person.kind === 'named' && person.workerId && data) {
              const worker = data.workers.find((w) => w.id === person.workerId)
              if (worker?.temporary) {
                accentClass = 'is-temporary'
                rosterExpiresOn = rosterExpiresOnOf(worker)
              } else if (worker) {
                isFixedWorker = true
              }
            } else if (person.cardlessPersonId && data) {
              const cardless = data.cardlessPeople.find(
                (c) => c.id === person.cardlessPersonId,
              )
              if (cardless?.temporary) {
                accentClass = accentClass || 'is-temporary'
                rosterExpiresOn = rosterExpiresOnOf(cardless)
              }
            }
            const lateFixed =
              isFixedWorker && isEnteredAfterSevenAm(person.enteredAt)
            const timeText = isDocument
              ? formatTime(person.enteredAt)
              : formatDateTime(person.enteredAt)

            const affiliated =
              person.kind === 'visitor' ? visitorAffiliatedName(person) : ''
            const visitorLabel =
              person.kind === 'visitor' && person.visitorNumber != null
                ? `ויזיטור ${person.visitorNumber}`
                : ''
            const primaryLabel = affiliated
              ? affiliated
              : visitorLabel || displayName(person)
            const subLabel = affiliated ? visitorLabel : ''

            return (
            <article key={person.id} className={`person ${accentClass}`.trim()}>
              <div className="person-main">
                <div className="person-name">
                  <span className="person-index">{index + 1}.</span>
                  {primaryLabel}
                </div>
                {subLabel ? (
                  <div className="person-subname">{subLabel}</div>
                ) : null}
                <div className="person-meta">
                  כניסה{' '}
                  <span className={lateFixed ? 'time-late' : undefined}>
                    {timeText}
                  </span>
                  {rosterExpiresOn ? (
                    <span className="expires-badge timed">
                      עד {formatAuthorizedExpiresOnHe(rosterExpiresOn)}
                    </span>
                  ) : accentClass === 'is-temporary' ? (
                    ' · זמני'
                  ) : null}
                  {accentClass === 'is-visitor-temp' ? ' · הרשאה זמנית' : ''}
                  {accentClass === 'is-visitor-open' ? ' · הרשאה קבועה' : ''}
                </div>
              </div>
              {showActions && (
                <div className="person-actions">
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={() => markExit(person.id)}
                  >
                    הסרה
                  </button>
                </div>
              )}
            </article>
            )
          })}
        </div>
      )}

      <div className="list-capture-footer">
        <div className="list-bar" aria-hidden="true" />
        <div className="list-total">
          סה״כ באתר: {presentCount}
          {showFilters &&
          people.length !== presentCount &&
          (listSearch.trim() || listKindFilter !== 'all')
            ? ` · מוצגים: ${people.length}`
            : ''}
        </div>
      </div>
    </>
    )
  }

  const renderPdfDocument = () => (
    <div className="preview-pdf-page">
      <div className="preview-pdf-brand" dir="ltr">
        <img
          src={chevronLogo}
          alt="Chevron"
          className="preview-pdf-logo"
        />
        <div className="preview-pdf-brand-text">
          <strong>Chevron</strong>
          <span>רשימת נוכחים באתר</span>
        </div>
      </div>
      <div className="preview-pdf-rule" aria-hidden="true" />
      <div className="list-capture capturing list-capture-expanded list-capture-document">
        {renderPresenceListBody(filteredPresentPeople, {
          showActions: false,
          layout: previewLayout,
          columnCount: previewColumnCount,
        })}
      </div>
      <div className="preview-pdf-footer-note">
        מסמך זה נוצר אוטומטית ממערכת רשימת הנוכחים
      </div>
    </div>
  )

  return (
    <div className="app-root">
      <header className="top-brand" dir="ltr">
        <img
          src={chevronLogo}
          alt="Chevron"
          className="brand-logo"
        />
        <div className="brand-divider" />
        <div className="brand-text">
          <strong>Chevron</strong>
          <span>רשימת נוכחים באתר</span>
        </div>
        <button
          type="button"
          className={`app-version ${updateChecking ? 'checking' : ''}`}
          onClick={() => void checkUpdatesFromBadge()}
          title="לחצו לבדיקת עדכונים"
          disabled={updateChecking}
        >
          {updateChecking ? 'בודק…' : `v${__APP_VERSION__}`}
        </button>
        {cameraScanTimer.active ? (
          <button
            type="button"
            className={`app-scan-countdown${
              cameraScanTimer.flashing ? ' is-flashing' : ''
            }${cameraScanTimer.muted ? ' is-muted' : ''}`}
            onClick={() => {
              clearManageMode()
              setActiveTab('cameras')
            }}
            title="התראה הבאה — תזכורת סריקה"
          >
            <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
              <circle
                cx="12"
                cy="13"
                r="7.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
              />
              <path
                d="M12 9v4l2.5 1.5M9.5 3h5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
            <span className="app-scan-countdown-label">סריקה הבאה</span>
            <strong dir="ltr">{formatRemaining(cameraScanTimer.remainingMs)}</strong>
          </button>
        ) : null}
        <nav className="app-tabs" aria-label="ניווט ראשי">
          <button
            type="button"
            className={`app-tab ${activeTab === 'procedures' ? 'active' : ''}`}
            onClick={() => {
              clearManageMode()
              setActiveTab('procedures')
            }}
          >
            נוהלים
          </button>
          <button
            type="button"
            className={`app-tab ${activeTab === 'emergency' ? 'active' : ''}`}
            onClick={() => {
              clearManageMode()
              setActiveTab('emergency')
            }}
          >
            מקרי חריג
          </button>
          <button
            type="button"
            className={`app-tab app-tab-first-aid ${activeTab === 'firstAid' ? 'active' : ''}`}
            onClick={() => {
              clearManageMode()
              setActiveTab('firstAid')
            }}
            title={
              firstAidAlertCount > 0
                ? `${firstAidAlertCount} מוצרים פגי תוקף או חסרים`
                : undefined
            }
          >
            תיק עזרה ראשונה
            {firstAidAlertCount > 0 ? (
              <span
                className="app-tab-badge"
                aria-label="מוצרים פגי תוקף או חסרים"
              >
                {firstAidAlertCount}
              </span>
            ) : null}
          </button>
          <button
            type="button"
            className={`app-tab ${activeTab === 'info' ? 'active' : ''}`}
            onClick={() => {
              clearManageMode()
              setActiveTab('info')
            }}
          >
            מידע
          </button>
          <button
            type="button"
            className={`app-tab ${activeTab === 'roster' ? 'active' : ''}`}
            onClick={() => {
              clearManageMode()
              setActiveTab('roster')
            }}
          >
            רוסטר
          </button>
          <button
            type="button"
            className={`app-tab app-tab-banned ${activeTab === 'banned' ? 'active' : ''}`}
            onClick={() => {
              clearManageMode()
              setActiveTab('banned')
            }}
          >
            רשימת אסורים
          </button>
          <button
            type="button"
            className={`app-tab ${activeTab === 'presence' ? 'active' : ''}`}
            onClick={() => {
              clearManageMode()
              setActiveTab('presence')
            }}
          >
            רשימת נוכחים
          </button>
          <button
            type="button"
            className={`app-tab ${activeTab === 'cameras' ? 'active' : ''}`}
            onClick={() => {
              clearManageMode()
              setActiveTab('cameras')
            }}
          >
            דוח מצלמות
          </button>
          <button
            type="button"
            className={`app-tab ${activeTab === 'shift' ? 'active' : ''}`}
            onClick={() => {
              clearManageMode()
              setActiveTab('shift')
            }}
          >
            דוח משמרת
          </button>
        </nav>
      </header>

      {isWebFolderSupported() &&
      !dataFolderName &&
      !hiddenBanners.includes('dataFolder') ? (
        <div className="web-data-folder-banner" role="status">
          <span>
            לשמירה קבועה: צרו תיקייה בשולחן העבודה (לא AppData), העתיקו לשם
            את liste-data.json, ואז בחרו את התיקייה.
          </span>
          <div className="banner-actions">
            <button
              type="button"
              className="btn btn-primary"
              disabled={pickingDataFolder}
              onClick={() => {
                setShowPresenceSettings(true)
                setActiveTab('presence')
                void (async () => {
                  setPickingDataFolder(true)
                  try {
                    const picked = await pickDataFolder()
                    if (!picked.ok) return
                    webDataDir = picked.handle
                    setDataFolderName(picked.name)
                    const fromFolder = await readAppFilesFromFolder(
                      picked.handle,
                    )
                    if (
                      fromFolder.mainRaw != null ||
                      fromFolder.localRaw != null
                    ) {
                      const merged = keepLateAddedListsIfMissing(
                        mergeShiftIntoMain(
                          (fromFolder.mainRaw as object) ?? {},
                          (fromFolder.localRaw as object) ?? {},
                        ),
                        data,
                      )
                      const next = withWebSaveFolders(normalizeData(merged))
                      setData(next)
                      await saveData(next)
                    } else if (data) {
                      const next = withWebSaveFolders(data)
                      setData(next)
                      await saveData(next)
                    }
                    setToast({
                      message: `שמירה קבועה בתיקייה: ${picked.name}`,
                    })
                  } finally {
                    setPickingDataFolder(false)
                    restoreUiInteractivity()
                  }
                })()
              }}
            >
              {pickingDataFolder ? 'פותח…' : 'בחר תיקייה עכשיו'}
            </button>
            <BannerCloseButton onClick={() => hideBanner('dataFolder')} />
          </div>
        </div>
      ) : null}

      {!isElectronApp() &&
      data &&
      !isAppsScriptMailConfigured(data.settings) &&
      !hiddenBanners.includes('appsScript') ? (
        <div className="web-gmail-disconnect-banner" role="alert">
          <span>
            חסר Apps Script — מלאו URL וסוד בהגדרות דוח משמרת כדי שהמייל יישלח.
          </span>
          <div className="banner-actions">
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                clearManageMode()
                setActiveTab('shift')
                setGmailConnectFocusToken((n) => n + 1)
              }}
            >
              פתח הגדרות דוא״ל
            </button>
            <BannerCloseButton onClick={() => hideBanner('appsScript')} />
          </div>
        </div>
      ) : null}

      <div className={`app-shell ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
      {activeTab === 'presence' && (
        <>
      <aside className="sidebar" aria-hidden={sidebarCollapsed}>
        <div className="sidebar-header">
          <h2>הוספת כניסה</h2>
          <div className="header-actions">
            {sidebarRoster === 'workers' ? (
              <>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ width: 'auto' }}
                  onClick={() => {
                    clearManageMode()
                    setShowNewWorker(true)
                  }}
                >
                  + עובד חדש
                </button>
                <button
                  type="button"
                  className={`btn btn-edit ${manageMode === 'edit' ? 'mode-active' : ''}`}
                  onClick={onEditModeClick}
                  disabled={sortedWorkers.length === 0}
                >
                  <IconEdit />
                  <span>עריכה</span>
                </button>
                <button
                  type="button"
                  className={`btn btn-danger ${manageMode === 'delete' ? 'mode-active' : ''}`}
                  onClick={onDeleteModeClick}
                  disabled={sortedWorkers.length === 0}
                >
                  <IconTrash />
                  <span>מחיקה</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ width: 'auto' }}
                  onClick={() => {
                    clearManageMode()
                    setShowNewCardless(true)
                  }}
                >
                  + שם חדש
                </button>
                <button
                  type="button"
                  className={`btn btn-edit ${manageMode === 'edit' ? 'mode-active' : ''}`}
                  onClick={onEditModeClick}
                  disabled={sortedCardlessPeople.length === 0}
                >
                  <IconEdit />
                  <span>עריכה</span>
                </button>
                <button
                  type="button"
                  className={`btn btn-danger ${manageMode === 'delete' ? 'mode-active' : ''}`}
                  onClick={onDeleteModeClick}
                  disabled={sortedCardlessPeople.length === 0}
                >
                  <IconTrash />
                  <span>מחיקה</span>
                </button>
              </>
            )}
          </div>
        </div>

        <div className="sidebar-roster-badges" role="tablist" aria-label="בחירת רשימה צדדית">
          <button
            type="button"
            role="tab"
            aria-selected={sidebarRoster === 'workers'}
            className={`sidebar-roster-badge ${
              sidebarRoster === 'workers' ? 'active' : ''
            }`}
            onClick={() => {
              clearManageMode()
              clearCardlessSelection()
              setSidebarRoster('workers')
              setHideWorkersNewBadge(true)
            }}
          >
            עובדים
            {newExcelWorkersCount > 0 && !hideWorkersNewBadge ? (
              <span className="sidebar-roster-new-count" aria-label={`${newExcelWorkersCount} חדשים`}>
                {newExcelWorkersCount > 99 ? '99+' : newExcelWorkersCount}
              </span>
            ) : null}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={sidebarRoster === 'visitors'}
            className={`sidebar-roster-badge ${
              sidebarRoster === 'visitors' ? 'active' : ''
            }`}
            onClick={() => {
              clearManageMode()
              clearCardlessSelection()
              setSidebarRoster('visitors')
              setHideVisitorsNewBadge(true)
            }}
          >
            ויזיטורים
            {newExcelVisitorsCount > 0 && !hideVisitorsNewBadge ? (
              <span className="sidebar-roster-new-count" aria-label={`${newExcelVisitorsCount} חדשים`}>
                {newExcelVisitorsCount > 99 ? '99+' : newExcelVisitorsCount}
              </span>
            ) : null}
          </button>
        </div>

        {manageMode !== 'none' && (
          <p
            className={`manage-hint ${
              manageMode === 'edit' ? 'mode-edit' : 'mode-delete'
            }`}
          >
            {sidebarRoster === 'workers'
              ? manageMode === 'edit'
                ? 'מצב עריכה: לחצו על עובד כדי לשנות את שמו'
                : 'מצב מחיקה: לחצו על עובד כדי למחוק אותו'
              : manageMode === 'edit'
                ? 'מצב עריכה: לחצו על שם כדי לשנות אותו'
                : 'מצב מחיקה: לחצו על שם כדי למחוק אותו'}
          </p>
        )}

        {sidebarRoster === 'workers' && (
        <div
          className={`roster-block workers-block ${
            manageMode === 'edit'
              ? 'mode-edit'
              : manageMode === 'delete'
                ? 'mode-delete'
                : ''
          }`}
        >
          <h3 className="roster-title">עובדים</h3>
          {sortedWorkers.length > 0 && (
            <div className="search-field workers-search-field">
              <IconSearch />
              <input
                type="search"
                className="workers-search"
                value={workerSearch}
                onChange={(e) => setWorkerSearch(e.target.value)}
                placeholder="חיפוש לפי שם…"
                aria-label="חיפוש עובדים לפי שם"
              />
            </div>
          )}
          {sortedWorkers.length === 0 ? (
            <div className="roster-scroll sidebar-workers-scroll roster-empty">
              אין עובדים ברשימה.
              <br />
              לחצו על «עובד חדש» כדי ליצור.
            </div>
          ) : filteredWorkers.length === 0 ? (
            <div className="roster-scroll sidebar-workers-scroll roster-empty">
              לא נמצאו עובדים לחיפוש.
            </div>
          ) : (
            <div className="workers-list-with-alpha">
              <div
                ref={workersScrollRef}
                className="roster-scroll sidebar-workers-scroll"
              >
                <div className="pick-grid workers">
                  {filteredWorkers.map((worker) => {
                    const present = isWorkerPresent(data, worker.id)
                    const managing = manageMode !== 'none'
                    const letter = workerAlphaLetter(worker)
                    const excelAuthorized = isAuthorizedOnSharedList(
                      worker.firstName,
                      worker.lastName,
                    )
                    const excelNotes = getAuthorizedExcelNotes(
                      worker.firstName,
                      worker.lastName,
                    )
                    return (
                      <div
                        key={worker.id}
                        className={`pick-wrap ${present && !managing ? 'is-present' : ''} ${excelNotes ? 'has-excel-note' : ''}`}
                        data-alpha-letter={letter}
                      >
                        <button
                          type="button"
                          className={`pick-btn worker ${present && !managing ? 'present' : ''} ${worker.temporary ? 'temporary' : ''} ${worker.newFromExcel && !present ? 'is-new-excel' : ''} ${manageMode === 'edit' ? 'mode-edit' : ''} ${manageMode === 'delete' ? 'mode-delete' : ''}`}
                          onClick={() => void onWorkerCardClick(worker)}
                          disabled={!managing && present}
                          title={
                            manageMode === 'edit'
                              ? 'עריכת עובד'
                              : manageMode === 'delete'
                                ? 'מחיקת עובד'
                                : present
                                  ? 'כבר באתר'
                                  : worker.newFromExcel
                                    ? 'חדש מ־Excel · הוסף לרשימה'
                                    : 'הוסף לרשימה'
                          }
                        >
                          <span className="pick-label">{workerDisplayName(worker)}</span>
                          {excelAuthorized ? (
                            <span className="auth-badge auth-ok">מאושר</span>
                          ) : null}
                          {rosterExpiresOnOf(worker) ? (
                            <span className="expires-badge timed">
                              עד {formatAuthorizedExpiresOnHe(rosterExpiresOnOf(worker))}
                            </span>
                          ) : null}
                          <span className="pick-hint">
                            {manageMode === 'edit'
                              ? 'עריכה'
                              : manageMode === 'delete'
                                ? 'מחיקה'
                                : present
                                  ? 'באתר'
                                  : worker.newFromExcel
                                    ? 'חדש מ־Excel'
                                    : 'לחצו'}
                          </span>
                        </button>
                        {excelNotes ? (
                          <button
                            type="button"
                            className={`excel-note-badge ${
                              isExcelNoteNew(
                                worker.firstName,
                                worker.lastName,
                                excelNotes,
                              )
                                ? 'is-new'
                                : ''
                            }`}
                            title="הצג הערה מה־Excel"
                            aria-label={`הערה עבור ${workerDisplayName(worker)}`}
                            onClick={(e) => {
                              e.preventDefault()
                              e.stopPropagation()
                              setExcelNotePopup({
                                name: workerDisplayName(worker),
                                notes: excelNotes,
                              })
                              markExcelNoteSeen(
                                worker.firstName,
                                worker.lastName,
                                excelNotes,
                              )
                            }}
                          >
                            💬
                            {isExcelNoteNew(
                              worker.firstName,
                              worker.lastName,
                              excelNotes,
                            ) ? (
                              <span className="excel-note-new-dot">NEW</span>
                            ) : null}
                          </button>
                        ) : null}
                      </div>
                    )
                  })}
                </div>
              </div>
              <nav
                className="workers-alpha-rail is-expanded"
                aria-label="ניווט אלפביתי לעובדים"
              >
                <div
                  className="workers-alpha-indicator"
                  aria-live="polite"
                  title={`מיקום נוכחי: ${activeWorkerLetter}`}
                >
                  {activeWorkerLetter === '#' ? '•' : activeWorkerLetter}
                </div>
                <div
                  ref={workersAlphaLettersRef}
                  className="workers-alpha-letters"
                >
                  {workerAlphaLetters.map((letter) => {
                    const available = workerLettersPresent.has(letter)
                    const active = activeWorkerLetter === letter
                    return (
                      <button
                        key={letter}
                        type="button"
                        className={`workers-alpha-letter ${active ? 'is-active' : ''} ${available ? 'is-available' : 'is-empty'}`}
                        disabled={!available}
                        onClick={() => scrollWorkersToLetter(letter)}
                        aria-label={`עבור ל־${letter}`}
                        aria-current={active ? 'true' : undefined}
                      >
                        {letter}
                      </button>
                    )
                  })}
                </div>
              </nav>
            </div>
          )}
        </div>
        )}

        {sidebarRoster === 'visitors' && data && (
        <div
          className={`roster-block visitors-block ${
            manageMode === 'edit'
              ? 'mode-edit'
              : manageMode === 'delete'
                ? 'mode-delete'
                : ''
          } ${selectedCardlessId ? 'is-affiliating' : ''}`}
        >
          <div className="roster-title-row">
            <h3 className="roster-title">ויזיטורים 1–30</h3>
            <button
              type="button"
              className="btn btn-ghost btn-visitor-manage"
              onClick={() => {
                clearManageMode()
                clearCardlessSelection()
                setVisitorManageMode('closed')
                setShowVisitorManage(true)
              }}
            >
              ניהול
            </button>
          </div>
          <div className="roster-scroll visitors-scroll sidebar-visitors-scroll">
            <div className="pick-grid visitors">
              {Array.from({ length: VISITOR_COUNT }, (_, i) => i + 1).map((n) => {
                const present = isVisitorPresent(data, n)
                const open = isVisitorNumberOpen(data, n)
                const slot = getVisitorSlot(data, n)
                const modeClass =
                  open && slot.access === 'open_constant'
                    ? 'visitor-open'
                    : open && slot.access === 'open_temp'
                      ? 'visitor-open-temp'
                      : ''
                const affiliating = selectedCardlessId != null
                const selectedPerson = affiliating
                  ? data.cardlessPeople.find((c) => c.id === selectedCardlessId)
                  : null
                const affiliateRole = selectedPerson
                  ? cardlessRoleOf(selectedPerson)
                  : cardlessAffiliateTab
                const selectableForAffiliate =
                  affiliating &&
                  !present &&
                  (affiliateRole === 'supplier' ? !open : open)
                const dimmedVisitor =
                  affiliating && !selectableForAffiliate
                return (
                  <button
                    key={n}
                    type="button"
                    className={`pick-btn visitor ${present ? 'present' : ''} ${modeClass} ${
                      selectableForAffiliate ? 'is-selectable' : ''
                    } ${dimmedVisitor ? 'is-dimmed' : ''}`}
                    onClick={() => {
                      clearManageMode()
                      if (affiliating) {
                        if (!selectedPerson) {
                          clearCardlessSelection()
                          return
                        }
                        if (present || !selectableForAffiliate) {
                          setToast({
                            message: present
                              ? `ויזיטור ${n} כבר באתר`
                              : affiliateRole === 'supplier'
                                ? `ויזיטור ${n} — לספקים בחרו ויזיטור סגור (לבן)`
                                : `ויזיטור ${n} סגור — בחרו ויזיטור פתוח`,
                          })
                          return
                        }
                        void affiliateCardlessToVisitor(selectedPerson, n)
                        return
                      }
                      // Sans nom sélectionné : pas d'affiliation depuis la grille
                      // (entrée anonyme uniquement)
                      void addVisitorToSite(n)
                    }}
                    disabled={present || dimmedVisitor}
                    title={
                      affiliating
                        ? selectableForAffiliate
                          ? `שייך ל־${selectedPerson ? cardlessDisplayName(selectedPerson) : 'השם שנבחר'}`
                          : present
                            ? 'כבר באתר'
                            : affiliateRole === 'supplier'
                              ? 'לא ניתן — לספקים בחרו ויזיטור סגור (לבן)'
                              : 'לא ניתן לבחור — בחרו ויזיטור פתוח פנוי'
                        : present
                          ? 'כבר באתר'
                          : open && slot.access === 'open_temp'
                            ? `ויזיטור ${n} · פתוח עד חצות`
                            : open
                              ? `הוסף ויזיטור ${n}`
                              : `ויזיטור ${n} · אין הרשאה`
                    }
                  >
                    <span className="pick-label">{n}</span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="cardless-section">
            <div
              className="sidebar-roster-badges cardless-role-badges"
              role="tablist"
              aria-label="מבקרים או ספקים"
            >
              <button
                type="button"
                role="tab"
                aria-selected={cardlessAffiliateTab === 'employee'}
                className={`sidebar-roster-badge ${
                  cardlessAffiliateTab === 'employee' ? 'active' : ''
                }`}
                onClick={() => {
                  clearManageMode()
                  clearCardlessSelection()
                  setCardlessAffiliateTab('employee')
                }}
              >
                מבקרים
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={cardlessAffiliateTab === 'supplier'}
                className={`sidebar-roster-badge ${
                  cardlessAffiliateTab === 'supplier' ? 'active' : ''
                }`}
                onClick={() => {
                  clearManageMode()
                  clearCardlessSelection()
                  setCardlessAffiliateTab('supplier')
                }}
              >
                ספקים
              </button>
            </div>
            {sortedCardlessPeople.length > 0 ? (
              <p className="cardless-empty">
                {selectedCardlessId
                  ? cardlessAffiliateTab === 'supplier'
                    ? 'בחרו עכשיו ויזיטור סגור (לבן) מהרשת למעלה'
                    : 'בחרו עכשיו ויזיטור פתוח מהרשת למעלה'
                  : cardlessAffiliateTab === 'supplier'
                    ? 'בחרו שם, ואז ויזיטור סגור (לבן) מהרשת'
                    : 'בחרו שם, ואז ויזיטור פתוח מהרשת'}
              </p>
            ) : null}
            {sortedCardlessPeople.length === 0 ? (
              <div className="roster-scroll cardless-scroll">
                <p className="cardless-empty">
                  {cardlessAffiliateTab === 'supplier'
                    ? 'אין ספקים. לחצו על «+ שם חדש», בחרו את השם ואז ויזיטור סגור (לבן).'
                    : 'אין שמות. לחצו על «+ שם חדש», בחרו את השם ואז ויזיטור פתוח מהרשת.'}
                </p>
              </div>
            ) : (
              <div className="workers-list-with-alpha cardless-list-with-alpha">
                <div
                  ref={cardlessScrollRef}
                  className="roster-scroll cardless-scroll"
                >
                  <div className="pick-grid workers cardless-pick-grid">
                    {sortedCardlessPeople.map((person) => {
                      const managing = manageMode !== 'none'
                      const present = isCardlessBlocked(data, person)
                      const isSelected = selectedCardlessId === person.id
                      const isDimmed =
                        !managing && selectedCardlessId != null && !isSelected
                      const letter = cardlessAlphaLetter(person)
                      const excelAuthorized = isAuthorizedOnSharedList(
                        person.firstName,
                        person.lastName,
                      )
                      return (
                        <div
                          key={person.id}
                          className={`pick-wrap ${present && !managing ? 'is-present' : ''} ${
                            isSelected ? 'is-selected' : ''
                          } ${isDimmed ? 'is-dimmed' : ''}`}
                          data-alpha-letter={letter}
                        >
                          <button
                            type="button"
                            className={`pick-btn worker ${present && !managing ? 'present' : ''} ${
                              person.temporary ? 'temporary' : ''
                            } ${person.newFromExcel && !present ? 'is-new-excel' : ''} ${manageMode === 'edit' ? 'mode-edit' : ''} ${
                              manageMode === 'delete' ? 'mode-delete' : ''
                            } ${isSelected ? 'is-selected' : ''}`}
                            onClick={() => void onCardlessNameClick(person)}
                            disabled={(!managing && present) || isDimmed}
                            title={
                              manageMode === 'edit'
                                ? 'עריכת שם'
                                : manageMode === 'delete'
                                  ? 'מחיקת שם'
                                  : present
                                    ? 'כבר באתר'
                                    : isSelected
                                      ? 'בטל בחירה'
                                      : person.newFromExcel
                                        ? 'חדש מ־Excel · בחרו שם ואז ויזיטור'
                                        : 'בחרו שם ואז ויזיטור מהרשת'
                            }
                          >
                            <span className="pick-label">
                              {cardlessDisplayName(person)}
                              <span
                                className={`cardless-assign-hint ${
                                  person.assignment === 'multiple' ? 'multiple' : ''
                                }`}
                              >
                                {person.assignment === 'unique' ? 'יחיד' : 'מרובה'}
                              </span>
                            </span>
                            {excelAuthorized ? (
                              <span className="auth-badge auth-ok">מאושר</span>
                            ) : null}
                            {rosterExpiresOnOf(person) ? (
                              <span className="expires-badge timed">
                                עד{' '}
                                {formatAuthorizedExpiresOnHe(
                                  rosterExpiresOnOf(person),
                                )}
                              </span>
                            ) : null}
                            <span className="pick-hint">
                              {manageMode === 'edit'
                                ? 'עריכה'
                                : manageMode === 'delete'
                                  ? 'מחיקה'
                                  : present
                                    ? 'באתר'
                                    : isSelected
                                      ? 'נבחר'
                                      : person.newFromExcel
                                        ? 'חדש מ־Excel'
                                        : 'לחצו'}
                            </span>
                          </button>
                        </div>
                      )
                    })}
                  </div>
                </div>
                {cardlessAlphaLetters.length > 0 ? (
                  <nav
                    className="workers-alpha-rail is-compact"
                    aria-label="ניווט אלפביתי לשמות ויזיטור"
                  >
                    <div
                      className="workers-alpha-indicator"
                      aria-live="polite"
                      title={`מיקום נוכחי: ${activeCardlessLetter}`}
                    >
                      {activeCardlessLetter === '#'
                        ? '•'
                        : activeCardlessLetter}
                    </div>
                    <div
                      ref={cardlessAlphaLettersRef}
                      className="workers-alpha-letters"
                    >
                      {cardlessAlphaLetters.map((letter) => {
                        const active = activeCardlessLetter === letter
                        return (
                          <button
                            key={letter}
                            type="button"
                            className={`workers-alpha-letter is-available ${
                              active ? 'is-active' : ''
                            }`}
                            onClick={() => scrollCardlessToLetter(letter)}
                            aria-label={`עבור ל־${letter}`}
                            aria-current={active ? 'true' : undefined}
                          >
                            {letter}
                          </button>
                        )
                      })}
                    </div>
                  </nav>
                ) : null}
              </div>
            )}
          </div>
        </div>
        )}
      </aside>

      <button
        type="button"
        className="sidebar-toggle"
        onClick={() => setSidebarCollapsed((v) => !v)}
        title={sidebarCollapsed ? 'הצג עובדים וויזיטורים' : 'הסתר עובדים וויזיטורים'}
        aria-label={sidebarCollapsed ? 'הצג עובדים וויזיטורים' : 'הסתר עובדים וויזיטורים'}
        aria-expanded={!sidebarCollapsed}
      >
        <svg
          viewBox="0 0 20 20"
          width="18"
          height="18"
          aria-hidden="true"
          className="sidebar-toggle-icon"
        >
          <path
            d="M7.5 4.5 L12.5 10 L7.5 15.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      <main
        className={`main-panel${showPresenceSettings ? ' is-presence-settings' : ''}`}
      >
        <header className="main-header">
          <div className="brand">
            <h1>באתר עכשיו</h1>
          </div>
          <div className="main-header-actions">
            <button
              type="button"
              className={`btn btn-ghost${showRosterHistory ? ' active' : ''}`}
              style={{ width: 'auto' }}
              onClick={() => {
                setShowPresenceSettings(false)
                setShowRosterHistory((v) => !v)
              }}
            >
              היסטוריה
            </button>
            <button
              type="button"
              className={`btn btn-ghost${showPresenceSettings ? ' active' : ''}`}
              style={{ width: 'auto' }}
              onClick={() => {
                setShowRosterHistory(false)
                setShowPresenceSettings((v) => !v)
              }}
            >
              הגדרות
            </button>
          </div>
        </header>

        {showRosterHistory && data ? (
          <section className="shift-section shift-settings-card presence-settings-card roster-history-card">
            <div className="presence-settings-block">
              <h3>היסטוריית רשימה</h3>
              <p className="shift-settings-note">
                שמות שנמחקו (ידנית או מסנכרון) ושמות שנוספו מסנכרון — עם תאריך
                ושעה.
              </p>
              {(data.rosterHistory ?? []).length === 0 ? (
                <p className="shift-settings-note">עדיין אין רשומות בהיסטוריה.</p>
              ) : (
                <ul className="roster-history-list">
                  {(data.rosterHistory ?? []).map((entry) => (
                    <li
                      key={entry.id}
                      className={`roster-history-item is-${entry.action}`}
                    >
                      <div className="roster-history-main">
                        <strong dir="auto">
                          {`${entry.firstName} ${entry.lastName}`.trim()}
                        </strong>
                        <span
                          className={`roster-history-badge ${entry.action}`}
                        >
                          {historyActionLabel(entry)}
                        </span>
                        <span className="roster-history-kind">
                          {historyKindLabel(entry.kind)}
                        </span>
                      </div>
                      <time
                        className="roster-history-when"
                        dateTime={entry.at}
                      >
                        {formatHistoryWhen(entry.at)}
                      </time>
                    </li>
                  ))}
                </ul>
              )}
              {(data.rosterHistory ?? []).length > 0 ? (
                <div className="presence-settings-actions">
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ width: 'auto' }}
                    onClick={() => {
                      if (
                        !window.confirm('לנקות את כל היסטוריית הרשימה?')
                      ) {
                        return
                      }
                      void persist(
                        { ...data, rosterHistory: [] },
                        'ההיסטוריה נוקתה',
                      )
                    }}
                  >
                    נקה היסטוריה
                  </button>
                </div>
              ) : null}
            </div>
          </section>
        ) : null}

        {showPresenceSettings && data ? (
          <section className="shift-section shift-settings-card presence-settings-card">
            {isWebFolderSupported() ? (
              <div className="presence-settings-block">
                <h3>נתונים קבועים</h3>
                <p className="shift-settings-note">
                  בחרו תיקייה רגילה (Desktop / Documents) עם liste-data.json —
                  השמירה נשארת אחרי סגירת הדפדפן.
                </p>
                <div className="roster-excel-bar authorized-excel-bar presence-data-folder-bar">
                  <input
                    className="roster-excel-path-input"
                    value={dataFolderName ?? ''}
                    readOnly
                    placeholder="אין תיקייה — בחרו תיקייה רגילה (לא AppData)"
                    aria-label="תיקיית נתונים קבועה"
                    dir="ltr"
                    title={
                      dataFolderName
                        ? `תיקייה פעילה: ${dataFolderName}`
                        : 'אין תיקייה נבחרת'
                    }
                  />
                  <div className="roster-excel-actions">
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ width: 'auto' }}
                      disabled={pickingDataFolder}
                      onClick={() => {
                        void (async () => {
                          setPickingDataFolder(true)
                          try {
                            const picked = await pickDataFolder()
                            if (!picked.ok) {
                              if (!picked.canceled) {
                                setToast({
                                  message:
                                    picked.error === 'unsupported'
                                      ? 'בחירת תיקייה לא נתמכת בדפדפן זה — השתמשו ב־Edge או Chrome'
                                      : 'בחירת התיקייה נכשלה',
                                })
                              }
                              return
                            }
                            webDataDir = picked.handle
                            setDataFolderName(picked.name)
                            const fromFolder = await readAppFilesFromFolder(
                              picked.handle,
                            )
                            if (
                              fromFolder.mainRaw != null ||
                              fromFolder.localRaw != null
                            ) {
                              const merged = keepLateAddedListsIfMissing(
                                mergeShiftIntoMain(
                                  (fromFolder.mainRaw as object) ?? {},
                                  (fromFolder.localRaw as object) ?? {},
                                ),
                                data,
                              )
                              const next = withWebSaveFolders(
                                normalizeData(merged),
                              )
                              setData(next)
                              await saveData(next)
                              setToast({
                                message: `הכל נטען מ־${picked.name} (קבוע בדיסק)`,
                              })
                            } else if (data) {
                              const next = withWebSaveFolders(data)
                              setData(next)
                              await saveData(next)
                              setToast({
                                message: `התיקייה נבחרה — כל הנתונים נשמרים עכשיו בדיסק`,
                              })
                            } else {
                              setToast({
                                message: `התיקייה נבחרה: ${picked.name}`,
                              })
                            }
                          } finally {
                            setPickingDataFolder(false)
                            restoreUiInteractivity()
                          }
                        })()
                      }}
                    >
                      {pickingDataFolder
                        ? 'פותח…'
                        : dataFolderName
                          ? 'החלף תיקייה'
                          : 'בחר תיקייה'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      disabled={pickingDataFolder}
                      onClick={() => {
                        void (async () => {
                          setPickingDataFolder(true)
                          try {
                            const imported = await pickListeDataJsonFile()
                            if (!imported.ok) {
                              if (!imported.canceled) {
                                setToast({
                                  message:
                                    imported.error === 'invalid_json'
                                      ? 'קובץ JSON לא תקין'
                                      : 'טעינת הקובץ נכשלה',
                                })
                              }
                              return
                            }
                            const base = data ?? normalizeData(null)
                            const merged = mergeShiftIntoMain(
                              imported.localRaw
                                ? stripShiftFromMain(base)
                                : ((imported.mainRaw as object) ??
                                    stripShiftFromMain(base)),
                              imported.localRaw
                                ? (imported.localRaw as object)
                                : extractShiftLocalPayload(base),
                            )
                            const mergedKeepReports =
                              imported.mainRaw && !imported.localRaw
                                ? mergeShiftIntoMain(
                                    imported.mainRaw as object,
                                    extractShiftLocalPayload(base),
                                  )
                                : merged
                            const next = withWebSaveFolders(
                              normalizeData(mergedKeepReports),
                            )
                            setData(next)
                            await saveData(next)
                            setToast({
                              message: imported.localRaw
                                ? dataFolderName
                                  ? 'דוח משמרת / מצלמות נטען ונשמר בתיקייה'
                                  : 'דוח משמרת נטען — בחרו גם תיקייה לשמירה קבועה'
                                : dataFolderName
                                  ? 'liste-data.json נטען ונשמר בתיקייה שנבחרה'
                                  : 'liste-data.json נטען — עכשיו בחרו תיקייה רגילה לשמירה קבועה',
                            })
                          } finally {
                            setPickingDataFolder(false)
                            restoreUiInteractivity()
                          }
                        })()
                      }}
                    >
                      ייבוא JSON
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      disabled={!dataFolderName}
                      onClick={() => {
                        void (async () => {
                          await clearStoredDataFolder()
                          webDataDir = null
                          setDataFolderName(null)
                          setToast({
                            message:
                              'הקישור לתיקייה בוטל — השמירה ממשיכה בדפדפן בלבד',
                          })
                        })()
                      }}
                    >
                      בטל תיקייה
                    </button>
                  </div>
                </div>
              </div>
            ) : null}

            <div className="presence-settings-block">
              <h3>סנכרון רשימת מורשים</h3>
              <p className="shift-settings-note">
                מומלץ: אותו Apps Script כמו אתר רשימת מורשים (Google Sheet).
                אם ה־URL והסוד מוגדרים — הסנכרון מהענן עדיף על קובץ Excel
                מקומי. שמות שנמחקו או שפג תוקפם מוסרים גם מהסרגל ומרשימת
                הנוכחים.
              </p>
              <div className="shift-settings-grid">
                <label className="shift-field shift-settings-path">
                  <span>Apps Script — URL (רשימת מורשים)</span>
                  <input
                    type="url"
                    dir="ltr"
                    autoComplete="off"
                    spellCheck={false}
                    value={data.settings.authorizedListApiUrl ?? ''}
                    placeholder="https://script.google.com/macros/s/…/exec"
                    onChange={(e) =>
                      void persist({
                        ...data,
                        settings: {
                          ...data.settings,
                          authorizedListApiUrl: e.target.value.trim(),
                        },
                      })
                    }
                  />
                </label>
                <label className="shift-field">
                  <span>Apps Script — סוד (ACCESS_SECRET)</span>
                  <input
                    type="password"
                    dir="ltr"
                    autoComplete="off"
                    spellCheck={false}
                    value={data.settings.authorizedListApiSecret ?? ''}
                    placeholder="אותו סוד כמו בקישור האתר"
                    onChange={(e) =>
                      void persist({
                        ...data,
                        settings: {
                          ...data.settings,
                          authorizedListApiSecret: e.target.value.trim(),
                        },
                      })
                    }
                  />
                </label>
              </div>
              <p className="shift-settings-note">
                גיבוי אופציונלי: קובץ Excel מקומי / Drive Desktop (רק אם אין
                API).
              </p>
              <AuthorizedPeopleSyncBar
                excelPath={data.settings.authorizedListExcelPath ?? ''}
                peopleCount={(data.authorizedPeople ?? []).length}
                workers={data.workers ?? []}
                visitors={data.cardlessPeople ?? []}
                onSynced={({ path, people, message }) => {
                  const merged = mergeAuthorizedIntoSidebar(
                    data.workers,
                    data.cardlessPeople,
                    people,
                  )
                  const tip = formatAuthorizedSyncMessage(
                    message,
                    merged,
                    people.length,
                  )
                  const syncedAt = new Date().toISOString()
                  void persist(
                    {
                      ...data,
                      authorizedPeople: people,
                      workers: merged.workers,
                      cardlessPeople: merged.cardlessPeople,
                      people: prunePresentAfterAuthorizedSync(
                        data.people,
                        merged,
                      ),
                      rosterHistory: appendRosterHistory(
                        data.rosterHistory,
                        historyEntriesFromSync({
                          added: merged.addedPeople,
                          removed: merged.removedPeople,
                        }),
                        syncedAt,
                      ),
                      settings: {
                        ...data.settings,
                        authorizedListExcelPath: path,
                        authorizedListLastSyncedAt: syncedAt,
                      },
                    },
                    tip,
                  )
                }}
                onToast={(message) => setToast({ message })}
              />
              <div className="shift-settings-grid presence-sync-time-grid">
                <div className="shift-field presence-last-sync">
                  <span>סנכרון אחרון</span>
                  <strong>
                    {data.settings.authorizedListLastSyncedAt
                      ? formatDateTime(data.settings.authorizedListLastSyncedAt)
                      : 'עדיין לא סונכרן'}
                  </strong>
                </div>
              </div>
            </div>

            <div className="presence-settings-block">
              <h3>Telegram</h3>
              <p className="shift-settings-note">
                Token ו-chat_id נדרשים לחירום, להתראות כניסה/יציאה ולשליחה
                יומית.
              </p>
              <div className="shift-settings-grid presence-watch-grid">
                <label className="shift-field">
                  <span>Token (BotFather)</span>
                  <input
                    type="text"
                    dir="ltr"
                    autoComplete="off"
                    spellCheck={false}
                    value={data.settings.telegramBotToken ?? ''}
                    placeholder="123456:ABC…"
                    onChange={(e) =>
                      void persist({
                        ...data,
                        settings: {
                          ...data.settings,
                          telegramBotToken: e.target.value,
                        },
                      })
                    }
                  />
                </label>
                <label className="shift-field">
                  <span>chat_id קבוצה</span>
                  <input
                    type="text"
                    dir="ltr"
                    inputMode="numeric"
                    value={data.settings.telegramChatId ?? ''}
                    placeholder="-5323849196"
                    onChange={(e) =>
                      void persist({
                        ...data,
                        settings: {
                          ...data.settings,
                          telegramChatId: e.target.value.trim(),
                        },
                      })
                    }
                  />
                </label>
                <label className="shift-field">
                  <span>chat_id חירום</span>
                  <input
                    type="text"
                    dir="ltr"
                    inputMode="numeric"
                    value={data.settings.telegramEmergencyChatId ?? ''}
                    placeholder="8622612663"
                    onChange={(e) =>
                      void persist({
                        ...data,
                        settings: {
                          ...data.settings,
                          telegramEmergencyChatId: e.target.value.trim(),
                        },
                      })
                    }
                  />
                </label>
              </div>
              <div className="shift-settings-test-row presence-settings-actions">
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ width: 'auto' }}
                  disabled={
                    testingTelegram ||
                    !(data.settings.telegramBotToken ?? '').trim() ||
                    !(data.settings.telegramChatId ?? '').trim()
                  }
                  onClick={() => {
                    void (async () => {
                      setTestingTelegram(true)
                      try {
                        const result = await testTelegramNow(data.settings)
                        if (result?.ok) {
                          setToast({ message: 'הודעת בדיקה נשלחה ב־Telegram' })
                        } else {
                          setToast({
                            message: telegramErrorMessage(result?.error),
                          })
                        }
                      } finally {
                        setTestingTelegram(false)
                        restoreUiInteractivity()
                      }
                    })()
                  }}
                >
                  {testingTelegram ? 'שולח…' : 'בדיקת Telegram'}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ width: 'auto' }}
                  disabled={testingTelegram || !hasTelegramEmergency(data)}
                  onClick={() => {
                    void (async () => {
                      setTestingTelegram(true)
                      try {
                        const target =
                          data.settings.telegramEmergencyChatId!.trim()
                        const result = await sendTelegramTextNow(
                          'בדיקת חירום — Liste Chevron',
                          target,
                          data.settings,
                        )
                        if (result?.ok) {
                          setToast({
                            message: 'בדיקת חירום נשלחה ב־Telegram',
                          })
                        } else {
                          setToast({
                            message: telegramErrorMessage(result?.error),
                          })
                        }
                      } finally {
                        setTestingTelegram(false)
                        restoreUiInteractivity()
                      }
                    })()
                  }}
                >
                  {testingTelegram ? 'שולח…' : 'בדיקת חירום'}
                </button>
              </div>
              {!hasTelegramEmergency(data) ? (
                <p className="shift-settings-test-hint">
                  חסר Token או chat_id חירום — חירום לא ישלח.
                </p>
              ) : null}
            </div>

            <div className="presence-settings-block">
              <h3>התראות כניסה / יציאה</h3>
              <p className="shift-settings-note">
                כשפעיל — כניסה ויציאה נשלחות לקבוצת Telegram. העובד למעקב נשמר
                גם כשהמצב כבוי, עד שתבחרו אחר.
              </p>
              <label className="shift-field presence-watch-enable">
                <span>שליחה אוטומטית</span>
                <div className="type-toggle presence-watch-toggle" role="group">
                  <button
                    type="button"
                    className={`type-toggle-btn ${
                      data.settings.absenceWatchEnabled ? '' : 'active'
                    }`}
                    onClick={() =>
                      void patchSettings({ absenceWatchEnabled: false })
                    }
                  >
                    כבוי
                  </button>
                  <button
                    type="button"
                    className={`type-toggle-btn ${
                      data.settings.absenceWatchEnabled ? 'active' : ''
                    }`}
                    onClick={() =>
                      void patchSettings({ absenceWatchEnabled: true })
                    }
                  >
                    פעיל
                  </button>
                </div>
              </label>
              <div className="shift-settings-grid presence-watch-grid">
                <label className="shift-field">
                  <span>עובד למעקב (ללא התראה)</span>
                  <select
                    value={data.settings.absenceWatchWorkerId ?? ''}
                    onChange={(e) => {
                      const absenceWatchWorkerId = e.target.value
                      const worker = data.workers.find(
                        (w) => w.id === absenceWatchWorkerId,
                      )
                      void patchSettings({
                        absenceWatchWorkerId,
                        absenceWatchFirstName: worker?.firstName ?? '',
                        absenceWatchLastName: worker?.lastName ?? '',
                      })
                    }}
                  >
                    <option value="">— ללא עובד —</option>
                    {data.settings.absenceWatchWorkerId &&
                    !data.workers.some(
                      (w) => w.id === data.settings.absenceWatchWorkerId,
                    ) ? (
                      <option value={data.settings.absenceWatchWorkerId}>
                        עובד שנמחק
                      </option>
                    ) : null}
                    {[...data.workers]
                      .sort((a, b) =>
                        workerDisplayName(a).localeCompare(
                          workerDisplayName(b),
                          'he',
                        ),
                      )
                      .map((worker) => (
                        <option key={worker.id} value={worker.id}>
                          {workerDisplayName(worker)}
                        </option>
                      ))}
                  </select>
                </label>
              </div>
              {!data.settings.absenceWatchEnabled ? (
                <p className="shift-settings-test-hint">
                  השליחה האוטומטית כבויה — אין הודעה בכניסה או ביציאה.
                  {(data.settings.absenceWatchWorkerId ?? '').trim()
                    ? ' העובד למעקב נשמר לבפעילה הבאה.'
                    : ''}
                </p>
              ) : !hasTelegramWatch(data) ? (
                <p className="shift-settings-test-hint">
                  מלאו Token ו-chat_id קבוצה בסעיף Telegram.
                </p>
              ) : !(data.settings.absenceWatchWorkerId ?? '').trim() ? (
                <p className="shift-settings-test-hint">
                  ללא עובד — כל הכניסות והיציאות יישלחו.
                </p>
              ) : (
                <p className="shift-settings-test-hint">
                  כניסה ויציאה של העובד למעקב לא יישלחו.
                </p>
              )}
            </div>

            <div className="presence-settings-block">
              <h3>שליחה יומית לקבוצה</h3>
              <p className="shift-settings-note">
                רשימת הנוכחים נשלחת לקבוצה כל יום בשעה שנבחרה (הדף חייב להיות
                פתוח).
              </p>
              <label className="shift-field presence-watch-enable">
                <span>שליחה יומית</span>
                <div className="type-toggle presence-watch-toggle" role="group">
                  <button
                    type="button"
                    className={`type-toggle-btn ${
                      data.settings.telegramDailyListEnabled ? '' : 'active'
                    }`}
                    onClick={() =>
                      void persist({
                        ...data,
                        settings: {
                          ...data.settings,
                          telegramDailyListEnabled: false,
                        },
                      })
                    }
                  >
                    כבוי
                  </button>
                  <button
                    type="button"
                    className={`type-toggle-btn ${
                      data.settings.telegramDailyListEnabled ? 'active' : ''
                    }`}
                    onClick={() =>
                      void persist({
                        ...data,
                        settings: {
                          ...data.settings,
                          telegramDailyListEnabled: true,
                        },
                      })
                    }
                  >
                    פעיל
                  </button>
                </div>
              </label>
              <div className="shift-settings-grid presence-watch-grid">
                <label className="shift-field">
                  <span>שעת שליחה</span>
                  <input
                    type="time"
                    value={data.settings.telegramDailyListTime ?? '07:00'}
                    onChange={(e) =>
                      void persist({
                        ...data,
                        settings: {
                          ...data.settings,
                          telegramDailyListTime: e.target.value || '07:00',
                        },
                      })
                    }
                  />
                </label>
              </div>
              {!data.settings.telegramDailyListEnabled ? (
                <p className="shift-settings-test-hint">
                  השליחה היומית כבויה.
                </p>
              ) : !hasTelegramWatch(data) ? (
                <p className="shift-settings-test-hint">
                  מלאו Token ו-chat_id קבוצה בסעיף Telegram.
                </p>
              ) : (
                <p className="shift-settings-test-hint">
                  הרשימה תישלח לקבוצה כל יום ב־
                  {data.settings.telegramDailyListTime ?? '07:00'}
                  {!isElectronApp() ? ' (הדף חייב להישאר פתוח)' : ''}.
                </p>
              )}
            </div>

          </section>
        ) : null}

        <div ref={listRef} className="list-capture panel">
          {renderPresenceListBody(filteredPresentPeople, {
            showActions: true,
            showFilters: true,
            layout: listLayout,
            columnCount: listColumnCount,
            columnChoice: listColumnChoice,
            onColumnChoiceChange: setListColumnChoice,
          })}
        </div>

        <div className="telegram-bar">
          <div className="emergency-actions">
            <button
              type="button"
              className="btn btn-emergency"
              disabled={busy}
              onClick={() => void sendEmergencyList()}
              title="שליחת רשימת נוכחים ל־chat_id חירום (שיחה פרטית)"
            >
              <IconAlert />
              <span>חירום</span>
            </button>
          </div>
          {toast && <div className="toast">{toast.message}</div>}
          <button
            type="button"
            className="btn btn-preview"
            onClick={() => setShowListPreview(true)}
          >
            <svg
              className="btn-preview-icon"
              viewBox="0 0 24 24"
              width="18"
              height="18"
              aria-hidden="true"
            >
              <path
                d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
              <circle
                cx="12"
                cy="12"
                r="2.6"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
              />
            </svg>
            <span>תצוגה מקדימה</span>
          </button>
        </div>
      </main>
        </>
      )}

      {activeTab === 'banned' && (
        <main className="main-panel banned-panel">
          <header className="main-header">
            <div className="brand">
              <h1>רשימת אסורים</h1>
              <p>אנשים שאסור להכניס לאתר</p>
            </div>
            <button
              type="button"
              className="btn btn-primary"
              style={{ width: 'auto' }}
              onClick={() => {
                resetBannedForm()
                setShowBannedModal(true)
              }}
            >
              + הוספת אדם אסור
            </button>
          </header>

          <div className="panel banned-list-panel">
            {sortedBanned.length === 0 ? (
              <div className="banned-empty">
                אין אנשים ברשימת האסורים.
                <br />
                לחצו על «הוספת אדם אסור» כדי להוסיף.
              </div>
            ) : (
              <div className="banned-list">
                {sortedBanned.map((person, index) => (
                  <article key={person.id} className="banned-row">
                    <div className="banned-main">
                      <div className="banned-name">
                        <span className="person-index">{index + 1}.</span>
                        {bannedDisplayName(person)}
                      </div>
                      {person.reason ? (
                        <div className="banned-reason">{person.reason}</div>
                      ) : (
                        <div className="banned-reason muted">ללא סיבה</div>
                      )}
                      {(person.plateNumber || person.idNumber) && (
                        <div className="banned-details">
                          {person.plateNumber && (
                            <span>לוחית רישוי: {person.plateNumber}</span>
                          )}
                          {person.idNumber && (
                            <span>תעודת זהות: {person.idNumber}</span>
                          )}
                        </div>
                      )}
                      <div className="banned-meta">
                        נוסף {formatDateTime(person.addedAt)}
                      </div>
                    </div>
                    <div className="banned-actions">
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => setEditingBanned({ ...person })}
                      >
                        עריכה
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger"
                        onClick={() => void removeBannedPerson(person)}
                      >
                        הסרה
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
            {toast && <div className="toast">{toast.message}</div>}
          </div>
        </main>
      )}

      {activeTab === 'roster' && data && (
        <GuardRosterPanel
          guards={data.guards ?? []}
          onChange={(guards, message) =>
            void persist({ ...data, guards }, message)
          }
          onToast={(message) => setToast({ message })}
          toastMessage={toast?.message ?? null}
          siteName={data.settings.siteName}
          excelPath={data.settings.guardRosterExcelPath ?? ''}
          onExcelPathChange={(path) =>
            void persist({
              ...data,
              settings: { ...data.settings, guardRosterExcelPath: path },
            })
          }
        />
      )}

      {activeTab === 'cameras' && (
        <main className="main-panel report-panel camera-report-with-timer">
            <CameraReportPanel
              value={
                data?.cameraReport
                  ? getCameraFromArchive(
                      data.cameraReportsArchive,
                      data.cameraReport.date,
                      data.cameraReport.shift,
                      data.shiftReportsArchive,
                    )
                  : undefined
              }
              onChange={onCameraReportChange}
              onToast={(message) => setToast({ message })}
              settings={data?.settings}
              onSettingsChange={onCameraReportSettingsChange}
              archive={data?.cameraReportsArchive}
              onShiftContextChange={onCameraContextChange}
              texts={data?.shiftReportTexts}
              onTextsChange={onShiftReportTextsChange}
            />
            <CameraScanTimerPanel timer={cameraScanTimer} />
        </main>
      )}

      {activeTab === 'shift' && (
        <main className="main-panel report-panel">
            <ShiftReportPanel
              value={
                data?.shiftReport
                  ? getShiftFromArchive(
                      data.shiftReportsArchive,
                      data.shiftReport.date,
                      data.shiftReport.shift,
                      data.shiftReportTexts,
                    )
                  : data?.shiftReport
              }
              onChange={onShiftReportChange}
              texts={data?.shiftReportTexts}
              onTextsChange={onShiftReportTextsChange}
              onToast={(message) => setToast({ message })}
              settings={data?.settings}
              onSettingsChange={onShiftReportSettingsChange}
              archive={data?.shiftReportsArchive}
              onShiftContextChange={onShiftContextChange}
              getOperationalDayDate={getOperationalDayDate}
              gmailConnectFocusToken={gmailConnectFocusToken}
            />
        </main>
      )}

      {activeTab === 'firstAid' && data && (
        <FirstAidPanel
          items={data.firstAidItems ?? []}
          todayKey={todayKey}
          onChange={(firstAidItems, message) =>
            void persist({ ...data, firstAidItems }, message)
          }
          toastMessage={toast?.message ?? null}
        />
      )}

      {activeTab === 'procedures' && data && (
        <ProceduresPanel
          sections={data.procedures ?? []}
          onChange={(procedures, message) =>
            void persist({ ...data, procedures }, message)
          }
          toastMessage={toast?.message ?? null}
        />
      )}

      {activeTab === 'emergency' && data && (
        <EmergencyScenariosPanel
          scenarios={data.emergencyScenarios ?? []}
          onChange={(emergencyScenarios, message) =>
            void persist({ ...data, emergencyScenarios }, message)
          }
          toastMessage={toast?.message ?? null}
        />
      )}

      {activeTab === 'info' && data && (
        <InfoCredentialsPanel
          entries={data.infoCredentials ?? []}
          onChange={(infoCredentials, message) =>
            void persist({ ...data, infoCredentials }, message)
          }
          onToast={(message) => setToast({ message })}
          toastMessage={toast?.message ?? null}
        />
      )}
      </div>

      {showListPreview && (
        <div
          className="modal-backdrop modal-backdrop-preview"
          onClick={() => setShowListPreview(false)}
        >
          <div
            className="preview-share-wrap"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="preview-layout-bar">
              <span className="preview-layout-label">תצוגת מסמך</span>
              <div className="preview-layout-controls">
                <div className="search-field list-search-field preview-search-field">
                  <IconSearch />
                  <input
                    type="search"
                    className="list-search preview-list-search"
                    value={listSearch}
                    onChange={(e) => setListSearch(e.target.value)}
                    placeholder="חיפוש לפי שם…"
                    aria-label="חיפוש לפי שם"
                  />
                </div>
                <FancySelect
                  className="list-sort-picker"
                  triggerClassName="list-sort-trigger"
                  ariaLabel="מיון הרשימה"
                  value={listSort}
                  options={[
                    { value: 'time_asc', label: 'שעה · מוקדם תחילה' },
                    { value: 'time_desc', label: 'שעה · מאוחר תחילה' },
                    { value: 'name', label: 'סדר אלפביתי' },
                  ]}
                  onChange={(v) => setListSort(v as ListSort)}
                />
                <FancySelect
                  className="list-kind-picker"
                  triggerClassName="list-kind-trigger"
                  ariaLabel="סינון לפי סוג"
                  value={listKindFilter}
                  options={[
                    { value: 'all', label: 'הכל' },
                    { value: 'visitors', label: 'ויזיטורים' },
                    { value: 'workers_constant', label: 'עובדים קבועים' },
                    { value: 'workers_temporary', label: 'עובדים זמניים' },
                  ]}
                  onChange={(v) => setListKindFilter(v as ListKindFilter)}
                />
                <div className="list-layout-controls">
                  <div
                    className="list-layout-toggle"
                    role="group"
                    aria-label="תצוגת תצוגה מקדימה"
                  >
                    <button
                      type="button"
                      className={`layout-icon-btn ${previewLayout === 'rows' ? 'active' : ''}`}
                      onClick={() => setPreviewLayout('rows')}
                      title="רשימה גלילה"
                      aria-label="רשימה גלילה"
                    >
                      <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
                        <rect x="2" y="3" width="16" height="3" rx="1" fill="currentColor" />
                        <rect x="2" y="8.5" width="16" height="3" rx="1" fill="currentColor" />
                        <rect x="2" y="14" width="16" height="3" rx="1" fill="currentColor" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      className={`layout-icon-btn ${previewLayout === 'columns' ? 'active' : ''}`}
                      onClick={() => setPreviewLayout('columns')}
                      title="תצוגה בעמודות"
                      aria-label="תצוגה בעמודות"
                    >
                      <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
                        <rect x="2" y="2" width="7" height="16" rx="1.5" fill="currentColor" />
                        <rect x="11" y="2" width="7" height="16" rx="1.5" fill="currentColor" />
                      </svg>
                    </button>
                  </div>
                  <div
                    className={`column-count-slot ${previewLayout === 'columns' ? 'is-visible' : 'is-hidden'}`}
                    aria-hidden={previewLayout !== 'columns'}
                  >
                    <ColumnCountPicker
                      choice={previewColumnChoice}
                      onChange={setPreviewColumnChoice}
                    />
                  </div>
                </div>
              </div>
            </div>
            <div
              className={`preview-pdf-shell ${
                previewLayout === 'rows' ? 'is-scroll' : 'is-columns'
              }`}
            >
              {renderPdfDocument()}
            </div>
            <div className="preview-actions">
              <button
                type="button"
                className="btn btn-primary btn-preview-close"
                onClick={() => setShowListPreview(false)}
              >
                סגירה
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={() => void sendPreviewListTextToTelegram()}
              >
                שלח רשימה (טקסט)
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingAuth && (
        <div
          className="modal-backdrop"
          onClick={() => setPendingAuth(null)}
        >
          <div
            className="modal"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-labelledby="entry-auth-title"
          >
            <h3 id="entry-auth-title">נדרש אישור</h3>
            <p className="settings-note" style={{ marginBottom: 14 }}>
              שימו לב:{' '}
              <strong>
                {pendingAuth.firstName} {pendingAuth.lastName}
              </strong>{' '}
              אינו ברשימת המורשים.
              <br />
              יש לקבל אישור מ־<strong>Eli</strong> או מ־<strong>Arega</strong>{' '}
              לפני הכניסה.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setPendingAuth(null)
                  setToast({ message: 'הכניסה נדחתה — לא נוסף' })
                }}
              >
                לא קיבלתי אישור
              </button>
              <button
                type="button"
                className="btn btn-primary"
                style={{ width: 'auto' }}
                onClick={() => {
                  const action = pendingAuth.proceed
                  setPendingAuth(null)
                  void action()
                }}
              >
                קיבלתי אישור
              </button>
            </div>
          </div>
        </div>
      )}

      {showNewWorker && (
        <div
          className="modal-backdrop"
          onClick={() => {
            setShowNewWorker(false)
            resetNewWorkerForm()
          }}
        >
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>עובד חדש</h3>
            <form onSubmit={createNewWorker}>
              <div className="row-2">
                <div className="field">
                  <label htmlFor="newFirst">שם פרטי</label>
                  <input
                    id="newFirst"
                    value={newWorker.firstName}
                    onChange={(e) =>
                      setNewWorker((s) => ({ ...s, firstName: e.target.value }))
                    }
                    placeholder="יוסי"
                    autoFocus
                    autoComplete="off"
                  />
                </div>
                <div className="field">
                  <label htmlFor="newLast">שם משפחה (אופציונלי)</label>
                  <input
                    id="newLast"
                    value={newWorker.lastName}
                    onChange={(e) =>
                      setNewWorker((s) => ({ ...s, lastName: e.target.value }))
                    }
                    placeholder="כהן"
                    autoComplete="off"
                  />
                </div>
              </div>
              <ExpiresOnPicker
                id="newWorkerExpiresOn"
                label="תאריך סיום (אופציונלי)"
                hint="מורשה עד סוף היום הזה — אז יימחק מהרשימה ומה־Sheet. ריק = ללא תפוגה."
                value={newWorkerExpiresOn}
                onChange={setNewWorkerExpiresOn}
              />
              <ExitTimeField
                id="newWorkerExitTime"
                value={newWorkerExitTime}
                onChange={setNewWorkerExitTime}
              />
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => {
                    setShowNewWorker(false)
                    resetNewWorkerForm()
                  }}
                >
                  ביטול
                </button>
                <button type="submit" className="btn btn-primary" style={{ width: 'auto' }}>
                  יצירה והוספה
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showNewCardless && (
        <div
          className="modal-backdrop"
          onClick={() => {
            setShowNewCardless(false)
            resetNewCardlessForm()
          }}
        >
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>
              {cardlessAffiliateTab === 'supplier'
                ? 'ספק חדש לשיוך ויזיטור'
                : 'מבקר חדש לשיוך ויזיטור'}
            </h3>
            <form onSubmit={createNewCardless}>
              <div className="row-2">
                <div className="field">
                  <label htmlFor="newCardlessFirst">שם פרטי</label>
                  <input
                    id="newCardlessFirst"
                    value={newCardless.firstName}
                    onChange={(e) =>
                      setNewCardless((s) => ({
                        ...s,
                        firstName: e.target.value,
                      }))
                    }
                    placeholder="יוסי"
                    autoFocus
                    autoComplete="off"
                  />
                </div>
                <div className="field">
                  <label htmlFor="newCardlessLast">שם משפחה (אופציונלי)</label>
                  <input
                    id="newCardlessLast"
                    value={newCardless.lastName}
                    onChange={(e) =>
                      setNewCardless((s) => ({
                        ...s,
                        lastName: e.target.value,
                      }))
                    }
                    placeholder="כהן"
                    autoComplete="off"
                  />
                </div>
              </div>
              <div className="field">
                <label>סוג שיוך</label>
                <div className="type-toggle">
                  <button
                    type="button"
                    className={`type-toggle-btn ${newCardlessAssignment === 'unique' ? 'active' : ''}`}
                    onClick={() => setNewCardlessAssignment('unique')}
                  >
                    עובד יחיד
                  </button>
                  <button
                    type="button"
                    className={`type-toggle-btn ${newCardlessAssignment === 'multiple' ? 'active' : ''}`}
                    onClick={() => setNewCardlessAssignment('multiple')}
                  >
                    עובד מרובה
                  </button>
                </div>
                <p className="settings-note" style={{ marginTop: 6 }}>
                  {newCardlessAssignment === 'unique'
                    ? 'לאחר כניסה לאתר השם ייחסם עד ליציאה'
                    : 'ניתן לשייך את אותו שם לכמה ויזיטורים'}
                </p>
              </div>
              <ExpiresOnPicker
                id="newCardlessExpiresOn"
                label="תאריך סיום (אופציונלי)"
                hint="מורשה עד סוף היום הזה — אז יימחק מהרשימה ומה־Sheet. ריק = ללא תפוגה."
                value={newCardlessExpiresOn}
                onChange={setNewCardlessExpiresOn}
              />
              <ExitTimeField
                id="newCardlessExitTime"
                value={newCardlessExitTime}
                onChange={setNewCardlessExitTime}
              />
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => {
                    setShowNewCardless(false)
                    resetNewCardlessForm()
                  }}
                >
                  ביטול
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ width: 'auto' }}
                >
                  הוספת שם
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editingCardless && (
        <div
          className="modal-backdrop"
          onClick={() => setEditingCardless(null)}
        >
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>עריכת שם</h3>
            <form onSubmit={saveEditedCardless}>
              <div className="row-2">
                <div className="field">
                  <label htmlFor="editCardlessFirst">שם פרטי</label>
                  <input
                    id="editCardlessFirst"
                    value={editingCardless.firstName}
                    onChange={(e) =>
                      setEditingCardless({
                        ...editingCardless,
                        firstName: e.target.value,
                      })
                    }
                    autoFocus
                    autoComplete="off"
                  />
                </div>
                <div className="field">
                  <label htmlFor="editCardlessLast">שם משפחה (אופציונלי)</label>
                  <input
                    id="editCardlessLast"
                    value={editingCardless.lastName}
                    onChange={(e) =>
                      setEditingCardless({
                        ...editingCardless,
                        lastName: e.target.value,
                      })
                    }
                    autoComplete="off"
                  />
                </div>
              </div>
              <div className="field">
                <label>סוג ברשימה</label>
                <div className="type-toggle">
                  <button
                    type="button"
                    className={`type-toggle-btn ${
                      editingRosterKind === 'worker' ? 'active' : ''
                    }`}
                    onClick={() => setEditingRosterKind('worker')}
                  >
                    עובד
                  </button>
                  <button
                    type="button"
                    className={`type-toggle-btn ${
                      editingRosterKind === 'visitor' ? 'active' : ''
                    }`}
                    onClick={() => setEditingRosterKind('visitor')}
                  >
                    ויזיטור
                  </button>
                </div>
                <p className="settings-note" style={{ marginTop: 6 }}>
                  {editingRosterKind === 'worker'
                    ? 'יועבר לרשימת עובדים — גם בקובץ הסנכרון (Sheet)'
                    : 'נשאר ברשימת ויזיטורים / מבקרים'}
                </p>
              </div>
              {editingRosterKind === 'visitor' && (
              <div className="field">
                <label>רשימה</label>
                <div className="type-toggle">
                  <button
                    type="button"
                    className={`type-toggle-btn ${
                      cardlessRoleOf(editingCardless) === 'employee'
                        ? 'active'
                        : ''
                    }`}
                    onClick={() =>
                      setEditingCardless({
                        ...editingCardless,
                        role: 'employee',
                      })
                    }
                  >
                    מבקרים
                  </button>
                  <button
                    type="button"
                    className={`type-toggle-btn ${
                      cardlessRoleOf(editingCardless) === 'supplier'
                        ? 'active'
                        : ''
                    }`}
                    onClick={() =>
                      setEditingCardless({
                        ...editingCardless,
                        role: 'supplier',
                      })
                    }
                  >
                    ספקים
                  </button>
                </div>
                <p className="settings-note" style={{ marginTop: 6 }}>
                  {cardlessRoleOf(editingCardless) === 'supplier'
                    ? 'ספקים משויכים לויזיטור סגור (לבן)'
                    : 'מבקרים משויכים לויזיטור פתוח (ירוק / כתום)'}
                </p>
              </div>
              )}
              {editingRosterKind === 'visitor' && (
              <div className="field">
                <label>סוג שיוך</label>
                <div className="type-toggle">
                  <button
                    type="button"
                    className={`type-toggle-btn ${
                      editingCardless.assignment === 'unique' ? 'active' : ''
                    }`}
                    onClick={() =>
                      setEditingCardless({
                        ...editingCardless,
                        assignment: 'unique',
                      })
                    }
                  >
                    עובד יחיד
                  </button>
                  <button
                    type="button"
                    className={`type-toggle-btn ${
                      editingCardless.assignment === 'multiple' ? 'active' : ''
                    }`}
                    onClick={() =>
                      setEditingCardless({
                        ...editingCardless,
                        assignment: 'multiple',
                      })
                    }
                  >
                    עובד מרובה
                  </button>
                </div>
                <p className="settings-note" style={{ marginTop: 6 }}>
                  {editingCardless.assignment === 'unique'
                    ? 'לאחר כניסה לאתר השם ייחסם עד ליציאה'
                    : 'ניתן לשייך את אותו שם לכמה ויזיטורים'}
                </p>
              </div>
              )}
              <ExpiresOnPicker
                id="editCardlessExpiresOn"
                label="תאריך סיום (אופציונלי)"
                hint="מורשה עד סוף היום הזה — אז יימחק מהרשימה ומה־Sheet. ריק = ללא תפוגה."
                value={rosterExpiresOnOf(editingCardless)}
                onChange={(expiresOn) =>
                  setEditingCardless({
                    ...editingCardless,
                    ...applyRosterExpiresOn(expiresOn),
                  })
                }
              />
              <ExitTimeField
                id="editCardlessExitTime"
                value={editingCardless.exitTime ?? ''}
                onChange={(exitTime) =>
                  setEditingCardless({ ...editingCardless, exitTime })
                }
              />
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setEditingCardless(null)}
                >
                  ביטול
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ width: 'auto' }}
                >
                  שמירה
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editingWorker && (
        <div
          className="modal-backdrop"
          onClick={() => {
            setEditingWorker(null)
          }}
        >
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>עריכת עובד</h3>
            <form onSubmit={saveEditedWorker}>
              <div className="row-2">
                <div className="field">
                  <label htmlFor="editWorkerFirst">שם פרטי</label>
                  <input
                    id="editWorkerFirst"
                    value={editingWorker.firstName}
                    onChange={(e) =>
                      setEditingWorker({
                        ...editingWorker,
                        firstName: e.target.value,
                      })
                    }
                    autoFocus
                    autoComplete="off"
                  />
                </div>
                <div className="field">
                  <label htmlFor="editWorkerLast">שם משפחה (אופציונלי)</label>
                  <input
                    id="editWorkerLast"
                    value={editingWorker.lastName}
                    onChange={(e) =>
                      setEditingWorker({
                        ...editingWorker,
                        lastName: e.target.value,
                      })
                    }
                    autoComplete="off"
                  />
                </div>
              </div>
              <div className="field">
                <label>סוג ברשימה</label>
                <div className="type-toggle">
                  <button
                    type="button"
                    className={`type-toggle-btn ${
                      editingRosterKind === 'worker' ? 'active' : ''
                    }`}
                    onClick={() => setEditingRosterKind('worker')}
                  >
                    עובד
                  </button>
                  <button
                    type="button"
                    className={`type-toggle-btn ${
                      editingRosterKind === 'visitor' ? 'active' : ''
                    }`}
                    onClick={() => setEditingRosterKind('visitor')}
                  >
                    ויזיטור
                  </button>
                </div>
                <p className="settings-note" style={{ marginTop: 6 }}>
                  {editingRosterKind === 'visitor'
                    ? 'יועבר לרשימת ויזיטורים (מבקרים) — גם בקובץ הסנכרון (Sheet)'
                    : 'נשאר ברשימת העובדים'}
                </p>
              </div>
              <ExpiresOnPicker
                id="editWorkerExpiresOn"
                label="תאריך סיום (אופציונלי)"
                hint="מורשה עד סוף היום הזה — אז יימחק מהרשימה ומה־Sheet. ריק = ללא תפוגה."
                value={rosterExpiresOnOf(editingWorker)}
                onChange={(expiresOn) =>
                  setEditingWorker({
                    ...editingWorker,
                    ...applyRosterExpiresOn(expiresOn),
                  })
                }
              />
              <ExitTimeField
                id="editWorkerExitTime"
                value={editingWorker.exitTime ?? ''}
                onChange={(exitTime) =>
                  setEditingWorker({ ...editingWorker, exitTime })
                }
              />
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => {
                    setEditingWorker(null)
                  }}
                >
                  ביטול
                </button>
                <button type="submit" className="btn btn-primary" style={{ width: 'auto' }}>
                  שמירה
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ExitTimeAlertModal
        overdue={overdueExits}
        onExit={(entryId) => void markExit(entryId)}
        onDismiss={dismissExitAlert}
      />

      {excelNotePopup && (
        <div
          className="modal-backdrop"
          onClick={() => setExcelNotePopup(null)}
        >
          <div
            className="modal modal-excel-note"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="הערה מה־Excel"
          >
            <h3>הערה · {excelNotePopup.name}</h3>
            <p className="excel-note-body">{excelNotePopup.notes}</p>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setExcelNotePopup(null)}
              >
                סגירה
              </button>
            </div>
          </div>
        </div>
      )}

      {showVisitorManage && data && (
        <div
          className="modal-backdrop"
          onClick={() => setShowVisitorManage(false)}
        >
          <div
            className="modal modal-visitor-manage"
            onClick={(e) => e.stopPropagation()}
          >
            <h3>ניהול ויזיטורים</h3>
            <p className="settings-note" style={{ marginBottom: 10 }}>
              בחרו מצב, ואז לחצו על המספרים להחלה. כברירת מחדל כולם סגורים.
            </p>

            <div className="visitor-manage-modes">
              <button
                type="button"
                className={`visitor-mode-chip closed ${visitorManageMode === 'closed' ? 'active' : ''}`}
                onClick={() => setVisitorManageMode('closed')}
              >
                סגור
              </button>
              <button
                type="button"
                className={`visitor-mode-chip open-temp ${visitorManageMode === 'open_temp' ? 'active' : ''}`}
                onClick={() => setVisitorManageMode('open_temp')}
              >
                פתוח זמני
              </button>
              <button
                type="button"
                className={`visitor-mode-chip open-constant ${visitorManageMode === 'open_constant' ? 'active' : ''}`}
                onClick={() => setVisitorManageMode('open_constant')}
              >
                פתוח קבוע
              </button>
            </div>

            <div className="visitor-manage-bulk">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => void applyVisitorModeToAll(visitorManageMode)}
              >
                החל על כולם
              </button>
            </div>

            <div className="pick-grid visitors visitor-manage-grid">
              {Array.from({ length: VISITOR_COUNT }, (_, i) => i + 1).map((n) => {
                const slot = getVisitorSlot(data, n)
                const open = isVisitorNumberOpen(data, n)
                const modeClass =
                  open && slot.access === 'open_constant'
                    ? 'visitor-open'
                    : open && slot.access === 'open_temp'
                      ? 'visitor-open-temp'
                      : 'visitor-manage-closed'
                return (
                  <button
                    key={n}
                    type="button"
                    className={`pick-btn visitor ${modeClass}`}
                    onClick={() => void setVisitorSlotAccess(n, visitorManageMode)}
                    title={
                      slot.access === 'open_constant'
                        ? 'פתוח קבוע'
                        : slot.access === 'open_temp' && open
                          ? 'פתוח זמני עד חצות'
                          : 'סגור'
                    }
                  >
                    <span className="pick-label">{n}</span>
                  </button>
                )
              })}
            </div>

            <div className="visitor-manage-legend">
              <span className="legend closed">סגור</span>
              <span className="legend temp">זמני עד חצות</span>
              <span className="legend constant">קבוע</span>
            </div>

            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-primary"
                style={{ width: 'auto' }}
                onClick={() => setShowVisitorManage(false)}
              >
                סיום
              </button>
            </div>
          </div>
        </div>
      )}

      {showBannedModal && (
        <div
          className="modal-backdrop"
          onClick={() => {
            setShowBannedModal(false)
            resetBannedForm()
          }}
        >
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>הוספת אדם אסור</h3>
            <form onSubmit={createBannedPerson}>
              <div className="row-2">
                <div className="field">
                  <label htmlFor="bannedFirst">שם פרטי</label>
                  <input
                    id="bannedFirst"
                    value={newBanned.firstName}
                    onChange={(e) =>
                      setNewBanned((s) => ({ ...s, firstName: e.target.value }))
                    }
                    placeholder="יוסי"
                    autoFocus
                    autoComplete="off"
                  />
                </div>
                <div className="field">
                  <label htmlFor="bannedLast">שם משפחה</label>
                  <input
                    id="bannedLast"
                    value={newBanned.lastName}
                    onChange={(e) =>
                      setNewBanned((s) => ({ ...s, lastName: e.target.value }))
                    }
                    placeholder="כהן"
                    autoComplete="off"
                  />
                </div>
              </div>
              <div className="row-2">
                <div className="field">
                  <label htmlFor="bannedPlate">לוחית רישוי (אופציונלי)</label>
                  <input
                    id="bannedPlate"
                    value={newBanned.plateNumber}
                    onChange={(e) =>
                      setNewBanned((s) => ({
                        ...s,
                        plateNumber: e.target.value,
                      }))
                    }
                    placeholder="12-345-67"
                    autoComplete="off"
                  />
                </div>
                <div className="field">
                  <label htmlFor="bannedId">תעודת זהות (אופציונלי)</label>
                  <input
                    id="bannedId"
                    value={newBanned.idNumber}
                    onChange={(e) =>
                      setNewBanned((s) => ({
                        ...s,
                        idNumber: e.target.value,
                      }))
                    }
                    placeholder="000000000"
                    autoComplete="off"
                  />
                </div>
              </div>
              <div className="field">
                <label htmlFor="bannedReason">סיבה (אופציונלי)</label>
                <textarea
                  id="bannedReason"
                  rows={3}
                  value={newBanned.reason}
                  onChange={(e) =>
                    setNewBanned((s) => ({ ...s, reason: e.target.value }))
                  }
                  placeholder="למה אסור להכניס לאתר"
                />
              </div>
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => {
                    setShowBannedModal(false)
                    resetBannedForm()
                  }}
                >
                  ביטול
                </button>
                <button type="submit" className="btn btn-primary" style={{ width: 'auto' }}>
                  הוספה לרשימה
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editingBanned && (
        <div
          className="modal-backdrop"
          onClick={() => setEditingBanned(null)}
        >
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>עריכת אדם אסור</h3>
            <form onSubmit={saveEditedBanned}>
              <div className="row-2">
                <div className="field">
                  <label htmlFor="editBannedFirst">שם פרטי</label>
                  <input
                    id="editBannedFirst"
                    value={editingBanned.firstName}
                    onChange={(e) =>
                      setEditingBanned({
                        ...editingBanned,
                        firstName: e.target.value,
                      })
                    }
                    autoFocus
                    autoComplete="off"
                  />
                </div>
                <div className="field">
                  <label htmlFor="editBannedLast">שם משפחה</label>
                  <input
                    id="editBannedLast"
                    value={editingBanned.lastName}
                    onChange={(e) =>
                      setEditingBanned({
                        ...editingBanned,
                        lastName: e.target.value,
                      })
                    }
                    autoComplete="off"
                  />
                </div>
              </div>
              <div className="row-2">
                <div className="field">
                  <label htmlFor="editBannedPlate">לוחית רישוי (אופציונלי)</label>
                  <input
                    id="editBannedPlate"
                    value={editingBanned.plateNumber}
                    onChange={(e) =>
                      setEditingBanned({
                        ...editingBanned,
                        plateNumber: e.target.value,
                      })
                    }
                    placeholder="12-345-67"
                    autoComplete="off"
                  />
                </div>
                <div className="field">
                  <label htmlFor="editBannedId">תעודת זהות (אופציונלי)</label>
                  <input
                    id="editBannedId"
                    value={editingBanned.idNumber}
                    onChange={(e) =>
                      setEditingBanned({
                        ...editingBanned,
                        idNumber: e.target.value,
                      })
                    }
                    placeholder="000000000"
                    autoComplete="off"
                  />
                </div>
              </div>
              <div className="field">
                <label htmlFor="editBannedReason">סיבה (אופציונלי)</label>
                <textarea
                  id="editBannedReason"
                  rows={3}
                  value={editingBanned.reason}
                  onChange={(e) =>
                    setEditingBanned({
                      ...editingBanned,
                      reason: e.target.value,
                    })
                  }
                />
              </div>
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setEditingBanned(null)}
                >
                  ביטול
                </button>
                <button type="submit" className="btn btn-primary" style={{ width: 'auto' }}>
                  שמירה
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {updateState && (
        <div className="update-overlay" role="dialog" aria-modal="true">
          <div className="update-card">
            {updateState.phase === 'available' && (
              <>
                <h3>עדכון זמין</h3>
                <p>
                  גרסה חדשה מוכנה להתקנה: <strong>v{updateState.version}</strong>
                </p>
                <p className="update-note">
                  הנתונים שלך נשמרים. האפליקציה תיסגר ותיפתח מחדש אחרי העדכון.
                </p>
                <div className="update-actions">
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => setUpdateState(null)}
                  >
                    אחר כך
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => void startUpdateDownload()}
                  >
                    עדכן עכשיו
                  </button>
                </div>
              </>
            )}

            {updateState.phase === 'downloading' && (
              <>
                <h3>מוריד עדכון…</h3>
                <p>
                  גרסה <strong>v{updateState.version}</strong>
                </p>
                <div className="update-progress-track" aria-hidden="true">
                  <div
                    className="update-progress-bar"
                    style={{ width: `${updateState.percent}%` }}
                  />
                </div>
                <p className="update-percent">{Math.round(updateState.percent)}%</p>
                <div className="update-spinner" aria-hidden="true" />
              </>
            )}

            {updateState.phase === 'installing' && (
              <>
                <h3>מתקין ומפעיל מחדש…</h3>
                <p>
                  גרסה <strong>v{updateState.version}</strong>
                </p>
                <div className="update-spinner" aria-hidden="true" />
                <p className="update-note">אנא המתן, הנתונים נשמרים.</p>
              </>
            )}

            {updateState.phase === 'error' && (
              <>
                <h3>שגיאה בעדכון</h3>
                <p>{updateState.message}</p>
                <div className="update-actions">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => setUpdateState(null)}
                  >
                    סגירה
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

    </div>
  )
}
