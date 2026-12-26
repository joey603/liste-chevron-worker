import type { ShiftReport, ShiftReportTexts } from './shiftReport'
import {
  normalizeShiftReport,
  normalizeShiftReportTexts,
} from './shiftReport'
import type { ShiftReportsArchive } from './shiftReportArchive'
import type { CameraReport } from './cameraReport'
import { normalizeCameraReport } from './cameraReport'
import type { CameraReportsArchive } from './cameraReportArchive'
import { formatShiftDate } from './shiftReport'
import {
  isAuthorizedExpired,
  normalizeAuthorizedExpiresOn,
  rosterExpiresOnOf,
} from './authorizedExpiry'
import {
  normalizeRosterHistory,
  type RosterHistoryEntry,
} from './rosterHistory'

export type { RosterHistoryEntry } from './rosterHistory'

export type EntryKind = 'named' | 'visitor'

export type Worker = {
  id: string
  firstName: string
  lastName: string
  /** עובד זמני — הכרטיס נמחק בחצות */
  temporary: boolean
  /** תאריך/שעת תפוגה (חצות של אותו יום) */
  expiresAt: string | null
  /** YYYY-MM-DD — כמו באתר מורשים (ריק = ללא תפוגה) */
  expiresOn?: string
  /** HH:MM — שעת יציאה כללית: התראה אם עדיין באתר אחריה */
  exitTime?: string
  /** נוסף מ־Excel — סגול עד כניסה לאתר */
  newFromExcel?: boolean
  /** מנוהל ע״י רשימת מורשים (Sheet) — למחיקה בסנכרון בלי סגול מחדש */
  fromAuthorizedList?: boolean
}

/** ייחודי = נחסם ברשימה בזמן שהוא באתר · מרובה = ניתן לשייך לכמה ויזיטורים */
export type CardlessAssignment = 'unique' | 'multiple'

/**
 * מבקרים (employee) = שיוך לויזיטור פתוח (ירוק/כתום)
 * ספקים (supplier) = שיוך לויזיטור סגור (לבן)
 */
export type CardlessRole = 'employee' | 'supplier'

/** שם ללא כרטיס — ממתין לשיוך ויזיטור */
export type CardlessPerson = {
  id: string
  firstName: string
  lastName: string
  /** נמחק בחצות */
  temporary: boolean
  expiresAt: string | null
  /** YYYY-MM-DD — כמו באתר מורשים (ריק = ללא תפוגה) */
  expiresOn?: string
  /** HH:MM — שעת יציאה כללית: התראה אם עדיין באתר אחריה */
  exitTime?: string
  assignment: CardlessAssignment
  /** עובד (פתוח) או ספק (סגור) */
  role?: CardlessRole
  /** נוסף מ־Excel — סגול עד כניסה לאתר */
  newFromExcel?: boolean
  /** מנוהל ע״י רשימת מורשים (Sheet) — למחיקה בסנכרון בלי סגול מחדש */
  fromAuthorizedList?: boolean
}

const EXIT_TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/

export function normalizeExitTime(raw: unknown): string {
  return typeof raw === 'string' && EXIT_TIME_RE.test(raw.trim()) ? raw.trim() : ''
}

export function normalizeCardlessRole(raw: unknown): CardlessRole {
  return raw === 'supplier' ? 'supplier' : 'employee'
}

export function cardlessRoleOf(person: CardlessPerson): CardlessRole {
  return normalizeCardlessRole(person.role)
}

export type PersonEntry = {
  id: string
  kind: EntryKind
  workerId: string | null
  /** קישור לשם ללא כרטיס (למצב ייחודי) */
  cardlessPersonId: string | null
  firstName: string
  lastName: string
  visitorNumber: number | null
  enteredAt: string
  exitedAt: string | null
}

export type VisitorAccess = 'closed' | 'open_temp' | 'open_constant'

export type VisitorSlot = {
  access: VisitorAccess
  openUntil: string | null
}

/** איש קשר לשליחת WhatsApp (חירום ו/או שיתוף) */
export type ContactPhone = {
  id: string
  name: string
  phone: string
  /** נשלח בלחיצת «חירום» */
  emergency: boolean
}

export type AppSettings = {
  directorPhone: string
  /** מספרי WhatsApp (עם שם + דגל חירום) */
  emergencyPhones: ContactPhone[]
  siteName: string
  /** מצב לכל ויזיטור 1–30 */
  visitorSlots: Record<string, VisitorSlot>
  /** תיקייה לשמירה אוטומטית של דוחות משמרת */
  shiftReportSaveFolder?: string
  /** תיקייה לשמירה אוטומטית של דוחות מצלמות */
  cameraReportSaveFolder?: string
  /** נתיב קובץ Excel של רוסטר השומרים (רוסטר צרעה.xlsx) */
  guardRosterExcelPath?: string
  /** נתיב קובץ Excel רשימת מורשים לכניסה (Drive / Share) */
  authorizedListExcelPath?: string
  /** URL Apps Script …/exec — אותה API כמו אתר רשימת מורשים */
  authorizedListApiUrl?: string
  /** ACCESS_SECRET של סקריפט רשימת מורשים */
  authorizedListApiSecret?: string
  /** שעת סנכרון יומית של רשימת המורשים מה־Excel (HH:MM) */
  authorizedListSyncTime?: string
  /** תאריך/שעה של הסנכרון האחרון מה־Excel (ISO) */
  authorizedListLastSyncedAt?: string
  /** אימייל מנהל לקבלת 3 הדוחות היומיים */
  directorEmail?: string
  /** שעת שליחה יומית (HH:MM) */
  shiftReportEmailTime?: string
  /** אוטומטי או ידני — דוח משמרת */
  shiftReportEmailMode?: EmailSendMode
  /** שעת שליחה חודשית — 1 בחודש, קובץ החודש הקודם (HH:MM) */
  cameraReportEmailTime?: string
  /** אוטומטי או ידני — דוח מצלמות */
  cameraReportEmailMode?: EmailSendMode
  /** SMTP לשליחת דוחות */
  shiftReportSmtpHost?: string
  shiftReportSmtpPort?: number
  shiftReportSmtpUser?: string
  shiftReportSmtpPass?: string
  /** מזהה העובד למעקב נוכחות (לא שולחים עליו התראות) */
  absenceWatchWorkerId?: string
  /** Nom figé : retrouve la personne si la sync lui donne un nouvel id */
  absenceWatchFirstName?: string
  absenceWatchLastName?: string
  /** שליחה אוטומטית של כניסה/יציאה ב־Telegram */
  absenceWatchEnabled?: boolean
  /** Token BotFather (API officielle Telegram) */
  telegramBotToken?: string
  /** chat_id Telegram du groupe (alertes / partage) */
  telegramChatId?: string
  /** chat_id Telegram privé pour le bouton חירום */
  telegramEmergencyChatId?: string
  /** שליחה יומית אוטומטית של רשימת הנוכחים לקבוצה */
  telegramDailyListEnabled?: boolean
  /** שעת שליחה יומית לקבוצה (HH:MM) */
  telegramDailyListTime?: string
  /** URL du Worker Cloudflare (version navigateur) */
  cloudflareRelayUrl?: string
  /** Clé ACCESS_KEY du Worker */
  cloudflareRelayKey?: string
  /** OAuth Client ID Google (Gmail send, version navigateur) */
  googleClientId?: string
  /**
   * URL déploiement Apps Script (/exec) — envoi mail durable sans jeton 1 h
   * (recommandé si Cloudflare est bloqué).
   */
  gmailAppsScriptUrl?: string
  /** Clé secrète MAIL_SECRET du script Apps Script */
  gmailAppsScriptSecret?: string
  /**
   * הערות Excel שכבר נצפו: מפתח שם → תוכן ההערה שנצפה.
   * אם התוכן הנוכחי שונה — מוצג badge NEW על אייקון ההודעה.
   */
  seenExcelNotes?: Record<string, string>
  /** @deprecated ancien WhatsApp — conservé pour compat lecture */
  absenceWatchPhone?: string
}

export const VISITOR_COUNT = 30

export type EmailSendMode = 'auto' | 'manual'

export type EmailSendResult = {
  ok: boolean
  alreadySent?: boolean
  sentAt?: string
  messageId?: string
  to?: string
  error?: string
  via?: 'worker' | 'outlook' | 'gmail' | 'apps_script'
}

export type EmailSentStatus = {
  sent: boolean
  sentAt?: string
  messageId?: string
  to?: string
}

export type ShiftEmailSentLogItem = {
  date: string
  sentAt: string
  messageId?: string
  to: string
  /** Fichiers דוח joints réellement envoyés */
  attachmentNames?: string[]
}

export type CameraMonthlyEmailSentLogItem = {
  monthKey: string
  /** Affichage hébreu, ex. אוקטובר 2026 */
  label: string
  sentAt: string
  messageId?: string
  to: string
  attachmentNames?: string[]
}

export function normalizeEmailSendMode(raw: unknown): EmailSendMode {
  return raw === 'manual' ? 'manual' : 'auto'
}

export function defaultVisitorSlots(): Record<string, VisitorSlot> {
  const slots: Record<string, VisitorSlot> = {}
  for (let n = 1; n <= VISITOR_COUNT; n++) {
    slots[String(n)] = { access: 'closed', openUntil: null }
  }
  return slots
}

export function normalizeVisitorSlots(
  raw: Record<string, Partial<VisitorSlot>> | null | undefined,
  now = new Date(),
): Record<string, VisitorSlot> {
  const slots = defaultVisitorSlots()
  if (raw && typeof raw === 'object') {
    for (let n = 1; n <= VISITOR_COUNT; n++) {
      const key = String(n)
      const item = raw[key]
      if (!item) continue
      let access: VisitorAccess = 'closed'
      if (
        item.access === 'open_temp' ||
        item.access === 'open_constant' ||
        item.access === 'closed'
      ) {
        access = item.access
      }
      let openUntil = item.openUntil ?? null
      if (access === 'open_temp') {
        if (!openUntil || new Date(openUntil).getTime() <= now.getTime()) {
          access = 'closed'
          openUntil = null
        }
      } else {
        openUntil = null
      }
      slots[key] = { access, openUntil }
    }
  }
  return slots
}

export type BannedPerson = {
  id: string
  firstName: string
  lastName: string
  reason: string
  /** לוחית רישוי — אופציונלי */
  plateNumber: string
  /** תעודת זהות — אופציונלי */
  idNumber: string
  addedAt: string
}

/** קבוע = עובדים · וויזיטור = שמות לשיוך ויזיטור */
export type AuthorizedKind = 'permanent' | 'visitor'

/** אדם מורשה לכניסה (רשימה משותפת Excel / Drive) */
export type AuthorizedPerson = {
  id: string
  firstName: string
  lastName: string
  idNumber: string
  /** סוג מה־Excel: קבוע / וויזיטור */
  kind: AuthorizedKind
  notes: string
  /** YYYY-MM-DD — מורשה עד סוף היום (ריק = ללא תפוגה) */
  expiresOn?: string
  updatedAt: string
}

/** רשומת שומר/ת ברוסטר */
export type GuardRosterEntry = {
  id: string
  firstName: string
  lastName: string
  phone: string
  address: string
  emergencyContactName: string
  emergencyContactPhone: string
  /** Job (Excel) */
  job: string
  /** Company (Excel) */
  company: string
  /** Shift (Excel) */
  shift: string
  /** ID card # (Excel) */
  idCard: string
  addedAt: string
}

/** פרטי התחברות / מידע מקומי (סיסמאות, משתמשים, מייל…) */
export type InfoCredential = {
  id: string
  /** כותרת / מערכת (למשל מחשב מצלמות, Gmail) */
  title: string
  username: string
  password: string
  email: string
  /** הערות / פרטים נוספים */
  notes: string
  updatedAt: string
}

export function infoCredentialDisplayTitle(entry: InfoCredential): string {
  const title = entry.title.trim()
  if (title) return title
  const username = entry.username.trim()
  if (username) return username
  const notes = entry.notes.trim()
  if (notes) return notes.slice(0, 40)
  return 'ללא כותרת'
}

export function normalizeInfoCredentials(raw: unknown): InfoCredential[] {
  if (!Array.isArray(raw)) return []
  return raw.map((item) => {
    const obj = item && typeof item === 'object' ? (item as Partial<InfoCredential>) : {}
    return {
      id: typeof obj.id === 'string' && obj.id.trim() ? obj.id : createId(),
      title: typeof obj.title === 'string' ? obj.title : '',
      username: typeof obj.username === 'string' ? obj.username : '',
      password: typeof obj.password === 'string' ? obj.password : '',
      email: typeof obj.email === 'string' ? obj.email : '',
      notes: typeof obj.notes === 'string' ? obj.notes : '',
      updatedAt:
        typeof obj.updatedAt === 'string' && obj.updatedAt.trim()
          ? obj.updatedAt
          : new Date().toISOString(),
    }
  })
}

/** פריט בתיק עזרה ראשונה */
export type FirstAidItem = {
  id: string
  name: string
  /** כמות יחידות מהמוצר בתיק */
  quantity: number
  /** YYYY-MM-DD, ריק אם אין תאריך */
  expiresOn: string
  updatedAt: string
}

export function normalizeFirstAidQuantity(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n)) return 1
  return Math.min(9999, Math.max(0, Math.round(n)))
}

const FIRST_AID_DATE_RE = /^\d{4}-\d{2}-\d{2}$/

export function normalizeFirstAidItems(raw: unknown): FirstAidItem[] {
  if (!Array.isArray(raw)) return []
  return raw.map((item) => {
    const obj =
      item && typeof item === 'object' ? (item as Partial<FirstAidItem>) : {}
    return {
      id: typeof obj.id === 'string' && obj.id.trim() ? obj.id : createId(),
      name: typeof obj.name === 'string' ? obj.name : '',
      quantity:
        obj.quantity === undefined ? 1 : normalizeFirstAidQuantity(obj.quantity),
      expiresOn:
        typeof obj.expiresOn === 'string' && FIRST_AID_DATE_RE.test(obj.expiresOn)
          ? obj.expiresOn
          : '',
      updatedAt:
        typeof obj.updatedAt === 'string' && obj.updatedAt.trim()
          ? obj.updatedAt
          : new Date().toISOString(),
    }
  })
}

export function localDateKey(date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** פג תוקף = תאריך התפוגה כבר עבר (היום עצמו עדיין בתוקף). */
export function isFirstAidExpired(
  item: FirstAidItem,
  todayKey = localDateKey(),
): boolean {
  return Boolean(item.expiresOn) && item.expiresOn < todayKey
}

export function isFirstAidMissing(item: FirstAidItem): boolean {
  return item.quantity <= 0
}

export function isFirstAidAlert(
  item: FirstAidItem,
  todayKey = localDateKey(),
): boolean {
  return isFirstAidExpired(item, todayKey) || isFirstAidMissing(item)
}

export function countExpiredFirstAid(
  items: FirstAidItem[] | undefined,
  todayKey = localDateKey(),
): number {
  return (items ?? []).filter((item) => isFirstAidExpired(item, todayKey))
    .length
}

/** Produits périmés ou manquants (chaque produit compté une seule fois). */
export function countFirstAidAlerts(
  items: FirstAidItem[] | undefined,
  todayKey = localDateKey(),
): number {
  return (items ?? []).filter((item) => isFirstAidAlert(item, todayKey))
    .length
}

export function formatFirstAidDate(value: string): string {
  if (!FIRST_AID_DATE_RE.test(value)) return '—'
  const [y, m, d] = value.split('-')
  return `${d}.${m}.${y}`
}

export type EmergencyTone = 'fire' | 'missile' | 'suspicious'

export const EMERGENCY_TONES: EmergencyTone[] = ['fire', 'missile', 'suspicious']

export type EmergencyScenario = {
  id: string
  title: string
  tone: EmergencyTone
  steps: string[]
  finally: string[]
  fullWidth: boolean
}

function normalizeTextLines(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((line): line is string => typeof line === 'string')
    .map((line) => line.trim())
    .filter(Boolean)
}

export function normalizeEmergencyScenarios(raw: unknown): EmergencyScenario[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((item) => item && typeof item === 'object')
    .map((item) => {
      const obj = item as Partial<EmergencyScenario>
      return {
        id: typeof obj.id === 'string' && obj.id.trim() ? obj.id : createId(),
        title: typeof obj.title === 'string' ? obj.title.trim() : '',
        tone: EMERGENCY_TONES.includes(obj.tone as EmergencyTone)
          ? (obj.tone as EmergencyTone)
          : 'suspicious',
        steps: normalizeTextLines(obj.steps),
        finally: normalizeTextLines(obj.finally),
        fullWidth: obj.fullWidth === true,
      }
    })
}

export type ProcedureTone =
  | 'morning'
  | 'afternoon'
  | 'night'
  | 'supplier'
  | 'people'
  | 'safety'

export const PROCEDURE_TONES: ProcedureTone[] = [
  'morning',
  'afternoon',
  'night',
  'supplier',
  'people',
  'safety',
]

export type ProcedureItem = {
  /** Heure ou plage horaire, ex. 06:30–07:00 (vide si pas d'heure) */
  time: string
  text: string
  details: string[]
}

export type ProcedureSection = {
  id: string
  title: string
  subtitle: string
  tone: ProcedureTone
  /** Affiché en rouge en haut de la carte. */
  warning: string
  items: ProcedureItem[]
}

export function normalizeProcedures(raw: unknown): ProcedureSection[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((item) => item && typeof item === 'object')
    .map((item) => {
      const obj = item as Partial<ProcedureSection>
      const items = Array.isArray(obj.items) ? obj.items : []
      return {
        id: typeof obj.id === 'string' && obj.id.trim() ? obj.id : createId(),
        title: typeof obj.title === 'string' ? obj.title.trim() : '',
        subtitle: typeof obj.subtitle === 'string' ? obj.subtitle.trim() : '',
        tone: PROCEDURE_TONES.includes(obj.tone as ProcedureTone)
          ? (obj.tone as ProcedureTone)
          : 'supplier',
        warning: typeof obj.warning === 'string' ? obj.warning.trim() : '',
        items: items
          .filter((entry) => entry && typeof entry === 'object')
          .map((entry) => {
            const e = entry as Partial<ProcedureItem>
            return {
              time: typeof e.time === 'string' ? e.time.trim() : '',
              text: typeof e.text === 'string' ? e.text.trim() : '',
              details: normalizeTextLines(e.details),
            }
          })
          .filter((entry) => entry.text),
      }
    })
}

export type AppData = {
  settings: AppSettings
  workers: Worker[]
  /** שמות ללא כרטיס (שיוך ויזיטור) */
  cardlessPeople: CardlessPerson[]
  people: PersonEntry[]
  banned: BannedPerson[]
  /** רשימת מורשים לכניסה (מסונכרן עם Excel) */
  authorizedPeople: AuthorizedPerson[]
  /** היסטוריית הוספות/מחיקות ברשימת נוכחות (ידני + סנכרון) */
  rosterHistory: RosterHistoryEntry[]
  /** רוסטר שומרים */
  guards: GuardRosterEntry[]
  /** מידע מקומי: משתמשים, סיסמאות, מיילים */
  infoCredentials: InfoCredential[]
  /** תיק עזרה ראשונה: מוצרים ותאריכי תפוגה */
  firstAidItems: FirstAidItem[]
  /** מקרי חריג: תרחישים וסדר הפעולות (נשמר רק בקובץ הנתונים, לא בקוד) */
  emergencyScenarios: EmergencyScenario[]
  /** נוהלים: סדר העבודה במשמרות (נשמר רק בקובץ הנתונים, לא בקוד) */
  procedures: ProcedureSection[]
  /** טיוטת דוח משמרת נוכחית */
  shiftReport?: ShiftReport
  /** טקסטים קבועים לדוח משמרת (תזכורות / תקלות / הערות) */
  shiftReportTexts?: ShiftReportTexts
  /** ארכיון דוחות לפי תאריך → משמרת */
  shiftReportsArchive?: ShiftReportsArchive
  /** טיוטת דוח מצלמות נוכחית */
  cameraReport?: CameraReport
  /** ארכיון דוחות מצלמות לפי תאריך → משמרת */
  cameraReportsArchive?: CameraReportsArchive
}

export type TelegramSendResult = { ok: boolean; error?: string }

export type ListeApi = {
  getData: () => Promise<AppData>
  saveData: (data: AppData) => Promise<boolean>
  getShiftReportLocalPath?: () => Promise<{ ok: boolean; path?: string }>
  saveBytes?: (payload: {
    defaultName: string
    bytes: number[]
    filters?: { name: string; extensions: string[] }[]
  }) => Promise<{ ok: boolean; canceled?: boolean; path?: string }>
  copyImage: (dataUrl: string) => Promise<boolean>
  sendTelegramText: (
    text: string,
    chatId?: string,
  ) => Promise<TelegramSendResult>
  sendTelegramPhoto: (
    imageDataUrl: string,
    caption?: string,
    chatId?: string,
  ) => Promise<TelegramSendResult>
  testTelegram: () => Promise<TelegramSendResult & { chatId?: string }>
  getAppVersion: () => Promise<string>
  checkForUpdates: () => Promise<{
    status: 'available' | 'up-to-date' | 'error'
    version?: string
    currentVersion?: string
    message?: string
  }>
  getPendingUpdate: () => Promise<{
    version: string
    currentVersion: string
  } | null>
  downloadUpdate: () => Promise<boolean>
  installUpdate: () => Promise<boolean>
  pickFolder?: (
    kind?: 'shift' | 'camera',
  ) => Promise<{ ok: boolean; canceled?: boolean; path?: string }>
  pickGuardRosterExcel?: () => Promise<{
    ok: boolean
    canceled?: boolean
    path?: string
  }>
  readGuardRosterExcel?: (
    filePath: string,
  ) => Promise<
    | { ok: true; guards: GuardRosterEntry[] }
    | { ok: false; error?: string }
  >
  writeGuardRosterExcel?: (payload: {
    filePath: string
    guards: GuardRosterEntry[]
  }) => Promise<{ ok: boolean; error?: string }>
  pickAuthorizedListExcel?: () => Promise<{
    ok: boolean
    canceled?: boolean
    path?: string
  }>
  createAuthorizedListExcel?: (payload?: {
    defaultName?: string
  }) => Promise<{
    ok: boolean
    canceled?: boolean
    path?: string
    error?: string
  }>
  readAuthorizedListExcel?: (
    filePath: string,
  ) => Promise<
    | { ok: true; people: AuthorizedPerson[] }
    | { ok: false; error?: string }
  >
  writeAuthorizedListExcel?: (payload: {
    filePath: string
    people: AuthorizedPerson[]
  }) => Promise<{ ok: boolean; error?: string }>
  purgeExpiredAuthorizedListExcel?: (
    filePath: string,
  ) => Promise<
    | {
        ok: true
        people: AuthorizedPerson[]
        removed: number
        wrote: boolean
      }
    | { ok: false; error?: string }
  >
  getAuthorizedListExcelMtime?: (
    filePath: string,
  ) => Promise<number | null>
  saveShiftReportFiles?: (payload: {
    folder: string
    relativeDir: string
    docxFileName: string
    jsonFileName: string
    json: string
    docxBytes: number[]
  }) => Promise<{ ok: boolean; error?: string }>
  deleteShiftReportFiles?: (payload: {
    folder: string
    relativeDir: string
    docxFileName: string
    jsonFileName: string
  }) => Promise<{ ok: boolean; error?: string }>
  saveCameraReportWorkbook?: (payload: {
    folder: string
    relativeDir: string
    fileName: string
    year: number
    month: number
    archive: Record<string, unknown>
    currentReport: Record<string, unknown>
  }) => Promise<{ ok: boolean; error?: string }>
  sendShiftReportTestEmail?: (payload: {
    directorEmail: string
    smtpHost: string
    smtpPort: number
    smtpUser: string
    smtpPass: string
  }) => Promise<{ ok: boolean; error?: string }>
  sendShiftReportsEmail?: (payload: {
    date: string
    directorEmail: string
    smtpHost: string
    smtpPort: number
    smtpUser: string
    smtpPass: string
    attachments: Array<{ name: string; bytes: number[] }>
  }) => Promise<{ ok: boolean; messageId?: string; error?: string }>
  getShiftReportEmailStatus?: (payload: {
    date: string
  }) => Promise<EmailSentStatus>
  getShiftReportEmailSentLog?: () => Promise<ShiftEmailSentLogItem[]>
  sendShiftReportEmail?: (payload: {
    date: string
    force?: boolean
  }) => Promise<EmailSendResult>
  getCameraMonthlyEmailStatus?: (payload: {
    year: number
    month: number
  }) => Promise<EmailSentStatus>
  getCameraMonthlyEmailSentLog?: () => Promise<CameraMonthlyEmailSentLogItem[]>
  sendCameraMonthlyEmail?: (payload: {
    year: number
    month: number
    force?: boolean
  }) => Promise<EmailSendResult>
  onUpdateAvailable: (
    cb: (info: { version: string; currentVersion: string }) => void,
  ) => () => void
  onUpdateProgress: (
    cb: (info: { percent: number; transferred: number; total: number }) => void,
  ) => () => void
  onUpdateDownloaded: (cb: (info: { version: string }) => void) => () => void
  onUpdateError: (cb: (info: { message: string }) => void) => () => void
}

declare global {
  interface Window {
    listeApi: ListeApi
  }
}

export function workerDisplayName(w: Worker): string {
  return `${w.firstName} ${w.lastName}`.trim()
}

export function bannedDisplayName(b: BannedPerson): string {
  return `${b.firstName} ${b.lastName}`.trim()
}

export function guardDisplayName(g: GuardRosterEntry): string {
  return `${g.firstName} ${g.lastName}`.trim()
}

export function cardlessDisplayName(c: CardlessPerson): string {
  return `${c.firstName} ${c.lastName}`.trim()
}

export function visitorAffiliatedName(p: PersonEntry): string {
  if (p.kind !== 'visitor') return ''
  return `${p.firstName} ${p.lastName}`.trim()
}

export function displayName(p: PersonEntry): string {
  if (p.kind === 'visitor' && p.visitorNumber != null) {
    const name = visitorAffiliatedName(p)
    return name ? `${name} · ויזיטור ${p.visitorNumber}` : `ויזיטור ${p.visitorNumber}`
  }
  return `${p.firstName} ${p.lastName}`.trim()
}

export function comparePresentByName(a: PersonEntry, b: PersonEntry): number {
  const aVisitor = a.kind === 'visitor' && a.visitorNumber != null
  const bVisitor = b.kind === 'visitor' && b.visitorNumber != null
  // Employés d'abord (alpha), visiteurs à la fin (ordre numérique croissant).
  if (aVisitor !== bVisitor) {
    return aVisitor ? 1 : -1
  }
  if (aVisitor && bVisitor) {
    return a.visitorNumber! - b.visitorNumber!
  }
  return displayName(a).localeCompare(displayName(b), 'he')
}

export function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('he-IL', {
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return iso
  }
}

/** Heure d'entrée après 07:00 (strictement). */
export function isEnteredAfterSevenAm(iso: string): boolean {
  try {
    const d = new Date(iso)
    return d.getHours() * 60 + d.getMinutes() > 7 * 60
  } catch {
    return false
  }
}

export function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('he-IL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return iso
  }
}

export function isPresent(p: PersonEntry): boolean {
  return !p.exitedAt
}

export function isWorkerPresent(data: AppData, workerId: string): boolean {
  return data.people.some(
    (p) => p.kind === 'named' && p.workerId === workerId && isPresent(p),
  )
}

/**
 * התראות כניסה/יציאה:
 * - מספר בלבד → שולחים על כולם (חוץ מויזיטור בלי שם)
 * - מספר + עובד למעקב → שולחים על כולם חוץ מהעובד הזה
 * - ויזיטור ללא שם משויך (מספר בלבד) → לא שולחים
 */
export function hasTelegramWatch(data: AppData): boolean {
  const token = data.settings.telegramBotToken?.trim() ?? ''
  const chatId = data.settings.telegramChatId?.trim() ?? ''
  return token.length > 20 && chatId.length > 0
}

/** Bouton חירום : token + chat_id privé d’urgence */
export function hasTelegramEmergency(data: AppData): boolean {
  const token = data.settings.telegramBotToken?.trim() ?? ''
  const chatId = data.settings.telegramEmergencyChatId?.trim() ?? ''
  return token.length > 20 && chatId.length > 0
}

/** ויזיטור שנלחץ מהרשת בלי שיוך שם — אין שליחת Telegram */
export function isAnonymousVisitor(person: PersonEntry): boolean {
  return (
    person.kind === 'visitor' && visitorAffiliatedName(person).length === 0
  )
}

function absenceWatchNameKey(firstName: string, lastName: string): string {
  const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ')
  return `${norm(firstName)}|${norm(lastName)}`
}

/** Si l’id a changé (sync), rattache le suivi à la personne du même nom. */
export function rebindAbsenceWatchWorker<
  T extends { id: string; firstName: string; lastName: string },
>(workers: T[], settings: AppSettings): AppSettings {
  const id = settings.absenceWatchWorkerId?.trim() ?? ''
  const byId = id ? workers.find((w) => w.id === id) : undefined
  if (byId) {
    return {
      ...settings,
      absenceWatchWorkerId: byId.id,
      absenceWatchFirstName: byId.firstName,
      absenceWatchLastName: byId.lastName,
    }
  }
  const first = settings.absenceWatchFirstName?.trim() ?? ''
  const last = settings.absenceWatchLastName?.trim() ?? ''
  if (!first && !last) return settings
  const key = absenceWatchNameKey(first, last)
  const byName = workers.find(
    (w) => absenceWatchNameKey(w.firstName, w.lastName) === key,
  )
  if (!byName) return settings
  return {
    ...settings,
    absenceWatchWorkerId: byName.id,
    absenceWatchFirstName: byName.firstName,
    absenceWatchLastName: byName.lastName,
  }
}

export function shouldNotifyAbsenceWatch(
  data: AppData,
  person?: PersonEntry,
): boolean {
  if (!data.settings.absenceWatchEnabled) return false
  if (!hasTelegramWatch(data)) return false
  if (person && isAnonymousVisitor(person)) return false
  const workerId = data.settings.absenceWatchWorkerId?.trim() ?? ''
  if (workerId && person?.workerId && person.workerId === workerId) return false
  const first = data.settings.absenceWatchFirstName?.trim() ?? ''
  const last = data.settings.absenceWatchLastName?.trim() ?? ''
  if (
    person &&
    (first || last) &&
    absenceWatchNameKey(person.firstName, person.lastName) ===
      absenceWatchNameKey(first, last)
  ) {
    return false
  }
  return true
}

export function buildAbsenceWatchMessage(
  person: PersonEntry,
  kind: 'enter' | 'exit',
): string {
  const name = displayName(person)
  return kind === 'enter' ? `${name} נכנס/ה לאתר` : `${name} יצא/ה מהאתר`
}

export function isVisitorPresent(data: AppData, visitorNumber: number): boolean {
  return data.people.some(
    (p) => p.kind === 'visitor' && p.visitorNumber === visitorNumber && isPresent(p),
  )
}

export function isCardlessPresent(data: AppData, cardlessPersonId: string): boolean {
  return data.people.some(
    (p) =>
      p.kind === 'visitor' &&
      p.cardlessPersonId === cardlessPersonId &&
      isPresent(p),
  )
}

/** שם ייחודי שכבר באתר — לא ניתן לבחור שוב */
export function isCardlessBlocked(data: AppData, person: CardlessPerson): boolean {
  return person.assignment === 'unique' && isCardlessPresent(data, person.id)
}

/** רשימת נוכחים לטקסט Telegram (בלי כותרת חירום). */
export function buildPresenceListMessage(
  data: AppData,
  people?: PersonEntry[],
): string {
  const present = people ?? data.people.filter(isPresent)
  const now = new Date().toLocaleString('he-IL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })

  const lines: string[] = [
    `📋 ${data.settings.siteName}`,
    `רשימה מ־${now}`,
    '',
    `✅ באתר (${present.length})`,
  ]

  if (present.length === 0) {
    lines.push('— אין אנשים —')
  } else {
    present.forEach((p, i) => {
      lines.push(`${i + 1}. ${displayName(p)} — כניסה ${formatTime(p.enteredAt)}`)
    })
  }

  return lines.join('\n')
}

/** @deprecated alias */
export const buildWhatsAppMessage = buildPresenceListMessage

/** Message urgence : noms seulement + total. */
export function buildEmergencyMessage(
  data: AppData,
  people?: PersonEntry[],
): string {
  const present = [...(people ?? data.people.filter(isPresent))].sort(
    comparePresentByName,
  )
  const lines: string[] = ['🚨 חירום — רשימת נוכחים', '']

  if (present.length === 0) {
    lines.push('— אין אנשים באתר —')
  } else {
    present.forEach((p, i) => {
      lines.push(`${i + 1}. ${displayName(p)}`)
    })
  }

  lines.push('', `סה״כ: ${present.length}`)
  return lines.join('\n')
}

/** הודעת WhatsApp לרוסטר שומרים בלבד (לא רשימת נוכחים). */
export function buildGuardRosterMessage(
  guards: GuardRosterEntry[],
  siteName = 'אתר Chevron',
): string {
  const sorted = [...guards].sort((a, b) =>
    guardDisplayName(a).localeCompare(guardDisplayName(b), 'he'),
  )
  const now = new Date().toLocaleString('he-IL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
  const lines: string[] = [
    `🛡️ רוסטר שומרים — ${siteName}`,
    `עודכן: ${now}`,
    '',
  ]

  if (sorted.length === 0) {
    lines.push('— אין שומרים ברוסטר —')
  } else {
    sorted.forEach((g, i) => {
      lines.push(`${i + 1}. ${guardDisplayName(g)}`)
      if (g.phone.trim()) lines.push(`   טלפון: ${g.phone.trim()}`)
      if (g.address.trim()) lines.push(`   כתובת: ${g.address.trim()}`)
      const emName = g.emergencyContactName.trim()
      const emPhone = g.emergencyContactPhone.trim()
      if (emName || emPhone) {
        lines.push(
          `   איש קשר לחירום: ${emName || '—'}${emPhone ? ` · ${emPhone}` : ''}`,
        )
      }
      lines.push('')
    })
  }

  lines.push(`סה״כ שומרים: ${sorted.length}`)
  return lines.join('\n').trimEnd()
}

/** Normalise un numéro IL vers format international (chiffres seuls). */
export function normalizeWhatsAppPhone(phone: string): string {
  let digits = phone.replace(/\D/g, '')
  if (!digits) return ''
  if (digits.startsWith('00')) digits = digits.slice(2)
  if (digits.startsWith('0')) digits = `972${digits.slice(1)}`
  return digits
}

export function createId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`
}

export function contactDisplayName(c: ContactPhone): string {
  return c.name.trim() || c.phone
}

/** מספרי חירום בלבד (לשליחת חירום) */
export function emergencyDialPhones(contacts: ContactPhone[]): string[] {
  return contacts.filter((c) => c.emergency).map((c) => c.phone)
}

export function normalizeEmergencyPhones(
  raw: unknown,
  directorPhone = '',
): ContactPhone[] {
  const list: ContactPhone[] = []
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string') {
        const trimmed = item.trim()
        if (!trimmed || !normalizeWhatsAppPhone(trimmed)) continue
        list.push({
          id: createId(),
          name: '',
          phone: trimmed,
          emergency: true,
        })
        continue
      }
      if (!item || typeof item !== 'object') continue
      const obj = item as Partial<ContactPhone>
      const phone = String(obj.phone ?? '').trim()
      if (!phone || !normalizeWhatsAppPhone(phone)) continue
      list.push({
        id: typeof obj.id === 'string' && obj.id ? obj.id : createId(),
        name: typeof obj.name === 'string' ? obj.name.trim() : '',
        phone,
        emergency: obj.emergency !== false,
      })
    }
  } else {
    const legacy = directorPhone.trim()
    if (legacy && normalizeWhatsAppPhone(legacy)) {
      list.push({
        id: createId(),
        name: '',
        phone: legacy,
        emergency: true,
      })
    }
  }
  const seen = new Set<string>()
  const unique: ContactPhone[] = []
  for (const contact of list) {
    const key = normalizeWhatsAppPhone(contact.phone)
    if (!key || seen.has(key)) continue
    seen.add(key)
    unique.push(contact)
  }
  return unique
}

/** חצות בסוף היום הנוכחי (מחיקת כרטיס זמני) */
export function endOfTodayMidnight(): string {
  const d = new Date()
  d.setHours(24, 0, 0, 0)
  return d.toISOString()
}

export function isWorkerExpired(w: Worker, now = new Date()): boolean {
  const day = rosterExpiresOnOf(w)
  if (day && isAuthorizedExpired(day, now)) return true
  if (!w.temporary || !w.expiresAt) return false
  return new Date(w.expiresAt).getTime() <= now.getTime()
}

export function isCardlessExpired(c: CardlessPerson, now = new Date()): boolean {
  const day = rosterExpiresOnOf(c)
  if (day && isAuthorizedExpired(day, now)) return true
  if (!c.temporary || !c.expiresAt) return false
  return new Date(c.expiresAt).getTime() <= now.getTime()
}

export function purgeExpiredWorkers(data: AppData, now = new Date()): AppData {
  const workers = data.workers.filter((w) => !isWorkerExpired(w, now))
  const cardlessPeople = (data.cardlessPeople ?? []).filter(
    (c) => !isCardlessExpired(c, now),
  )
  const visitorSlots = normalizeVisitorSlots(data.settings?.visitorSlots, now)
  const prevSlots = data.settings?.visitorSlots
  const slotsChanged =
    !prevSlots ||
    JSON.stringify(visitorSlots) !== JSON.stringify(prevSlots)

  if (
    workers.length === data.workers.length &&
    cardlessPeople.length === (data.cardlessPeople ?? []).length &&
    !slotsChanged
  ) {
    return data
  }
  return {
    ...data,
    workers,
    cardlessPeople,
    settings: {
      ...data.settings,
      directorPhone: data.settings?.directorPhone ?? '',
      emergencyPhones: normalizeEmergencyPhones(
        data.settings?.emergencyPhones,
        data.settings?.directorPhone ?? '',
      ),
      siteName: data.settings?.siteName ?? 'אתר Chevron',
      visitorSlots,
    },
  }
}

export function getVisitorSlot(data: AppData, visitorNumber: number): VisitorSlot {
  const slots = data.settings?.visitorSlots
  const slot = slots?.[String(visitorNumber)]
  if (slot) return slot
  return { access: 'closed', openUntil: null }
}

export function isVisitorNumberOpen(
  data: AppData,
  visitorNumber: number,
  now = new Date(),
): boolean {
  const slot = getVisitorSlot(data, visitorNumber)
  if (slot.access === 'open_constant') return true
  if (slot.access === 'open_temp') {
    if (!slot.openUntil) return false
    return new Date(slot.openUntil).getTime() > now.getTime()
  }
  return false
}

export function normalizeSeenExcelNotes(
  raw: unknown,
): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: Record<string, string> = {}
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const k = key.trim()
    if (!k || typeof value !== 'string') continue
    out[k] = value
  }
  return out
}

export function normalizeData(raw: Partial<AppData> | null | undefined): AppData {
  const rawSettings = raw?.settings
  const settings: AppSettings = {
    directorPhone: '',
    emergencyPhones: normalizeEmergencyPhones(
      rawSettings?.emergencyPhones,
      rawSettings?.directorPhone ?? '',
    ),
    siteName: rawSettings?.siteName ?? 'אתר Chevron',
    visitorSlots: normalizeVisitorSlots(rawSettings?.visitorSlots),
    shiftReportSaveFolder:
      typeof rawSettings?.shiftReportSaveFolder === 'string'
        ? rawSettings.shiftReportSaveFolder.trim()
        : '',
    cameraReportSaveFolder:
      typeof rawSettings?.cameraReportSaveFolder === 'string'
        ? rawSettings.cameraReportSaveFolder.trim()
        : '',
    guardRosterExcelPath:
      typeof rawSettings?.guardRosterExcelPath === 'string'
        ? rawSettings.guardRosterExcelPath.trim()
        : '',
    authorizedListExcelPath:
      typeof rawSettings?.authorizedListExcelPath === 'string'
        ? rawSettings.authorizedListExcelPath.trim()
        : '',
    authorizedListApiUrl:
      typeof rawSettings?.authorizedListApiUrl === 'string'
        ? rawSettings.authorizedListApiUrl.trim()
        : '',
    authorizedListApiSecret:
      typeof rawSettings?.authorizedListApiSecret === 'string'
        ? rawSettings.authorizedListApiSecret.trim()
        : '',
    authorizedListSyncTime:
      typeof rawSettings?.authorizedListSyncTime === 'string' &&
      rawSettings.authorizedListSyncTime.trim()
        ? rawSettings.authorizedListSyncTime.trim()
        : '07:00',
    authorizedListLastSyncedAt:
      typeof rawSettings?.authorizedListLastSyncedAt === 'string'
        ? rawSettings.authorizedListLastSyncedAt.trim()
        : '',
    directorEmail:
      typeof rawSettings?.directorEmail === 'string'
        ? rawSettings.directorEmail.trim()
        : '',
    shiftReportEmailTime:
      typeof rawSettings?.shiftReportEmailTime === 'string' &&
      rawSettings.shiftReportEmailTime.trim()
        ? rawSettings.shiftReportEmailTime.trim()
        : '07:00',
    cameraReportEmailTime:
      typeof rawSettings?.cameraReportEmailTime === 'string' &&
      rawSettings.cameraReportEmailTime.trim()
        ? rawSettings.cameraReportEmailTime.trim()
        : '07:00',
    shiftReportEmailMode: normalizeEmailSendMode(rawSettings?.shiftReportEmailMode),
    cameraReportEmailMode: normalizeEmailSendMode(
      rawSettings?.cameraReportEmailMode,
    ),
    shiftReportSmtpHost:
      typeof rawSettings?.shiftReportSmtpHost === 'string'
        ? rawSettings.shiftReportSmtpHost.trim()
        : '',
    shiftReportSmtpPort:
      typeof rawSettings?.shiftReportSmtpPort === 'number' &&
      Number.isFinite(rawSettings.shiftReportSmtpPort)
        ? rawSettings.shiftReportSmtpPort
        : 587,
    shiftReportSmtpUser:
      typeof rawSettings?.shiftReportSmtpUser === 'string'
        ? rawSettings.shiftReportSmtpUser.trim()
        : '',
    shiftReportSmtpPass:
      typeof rawSettings?.shiftReportSmtpPass === 'string'
        ? rawSettings.shiftReportSmtpPass
        : '',
    absenceWatchPhone:
      typeof rawSettings?.absenceWatchPhone === 'string'
        ? rawSettings.absenceWatchPhone.trim()
        : '',
    absenceWatchWorkerId:
      typeof rawSettings?.absenceWatchWorkerId === 'string'
        ? rawSettings.absenceWatchWorkerId.trim()
        : '',
    absenceWatchFirstName:
      typeof rawSettings?.absenceWatchFirstName === 'string'
        ? rawSettings.absenceWatchFirstName.trim()
        : '',
    absenceWatchLastName:
      typeof rawSettings?.absenceWatchLastName === 'string'
        ? rawSettings.absenceWatchLastName.trim()
        : '',
    absenceWatchEnabled: rawSettings?.absenceWatchEnabled === true,
    telegramBotToken:
      typeof rawSettings?.telegramBotToken === 'string'
        ? rawSettings.telegramBotToken.trim()
        : '',
    telegramChatId:
      typeof rawSettings?.telegramChatId === 'string'
        ? rawSettings.telegramChatId.trim()
        : '',
    telegramEmergencyChatId:
      typeof rawSettings?.telegramEmergencyChatId === 'string'
        ? rawSettings.telegramEmergencyChatId.trim()
        : '',
    telegramDailyListEnabled: rawSettings?.telegramDailyListEnabled === true,
    telegramDailyListTime:
      typeof rawSettings?.telegramDailyListTime === 'string' &&
      rawSettings.telegramDailyListTime.trim()
        ? rawSettings.telegramDailyListTime.trim()
        : '07:00',
    cloudflareRelayUrl:
      typeof rawSettings?.cloudflareRelayUrl === 'string' &&
      rawSettings.cloudflareRelayUrl.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim()
        ? rawSettings.cloudflareRelayUrl.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim()
        : 'https://weathered-cell-7a63.yoelibarthel603.workers.dev',
    cloudflareRelayKey:
      typeof rawSettings?.cloudflareRelayKey === 'string'
        ? rawSettings.cloudflareRelayKey.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim()
        : '',
    googleClientId:
      typeof rawSettings?.googleClientId === 'string'
        ? rawSettings.googleClientId.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim()
        : '',
    gmailAppsScriptUrl:
      typeof rawSettings?.gmailAppsScriptUrl === 'string'
        ? rawSettings.gmailAppsScriptUrl
            .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
            .trim()
        : '',
    gmailAppsScriptSecret:
      typeof rawSettings?.gmailAppsScriptSecret === 'string'
        ? rawSettings.gmailAppsScriptSecret
            .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
            .trim()
        : '',
    seenExcelNotes: normalizeSeenExcelNotes(rawSettings?.seenExcelNotes),
  }
  settings.directorPhone = settings.emergencyPhones[0]?.phone ?? ''
  const workers = (Array.isArray(raw?.workers) ? raw.workers : []).map((w) => {
    const expiresOn = rosterExpiresOnOf(w as Worker)
    return {
      id: w.id,
      firstName: w.firstName,
      lastName: w.lastName,
      temporary: Boolean(w.temporary) || Boolean(expiresOn),
      expiresAt: w.expiresAt ?? null,
      expiresOn,
      exitTime: normalizeExitTime(w.exitTime),
      newFromExcel: w.newFromExcel === true,
      fromAuthorizedList:
        w.fromAuthorizedList === true || w.newFromExcel === true,
    }
  })
  const cardlessPeople = (
    Array.isArray(raw?.cardlessPeople) ? raw.cardlessPeople : []
  ).map((c) => {
    const expiresOn = rosterExpiresOnOf(c as CardlessPerson)
    return {
      id: c.id,
      firstName: c.firstName,
      lastName: c.lastName,
      temporary: Boolean(c.temporary) || Boolean(expiresOn),
      expiresAt: c.expiresAt ?? null,
      expiresOn,
      exitTime: normalizeExitTime(c.exitTime),
      assignment:
        c.assignment === 'unique' || c.assignment === 'multiple'
          ? c.assignment
          : ('multiple' as const),
      role: normalizeCardlessRole(
        (c as CardlessPerson & { role?: unknown }).role,
      ),
      newFromExcel: c.newFromExcel === true,
      fromAuthorizedList:
        c.fromAuthorizedList === true || c.newFromExcel === true,
    }
  })
  const people = Array.isArray(raw?.people)
    ? raw.people
        .filter((p) => !p.exitedAt)
        .map((p) => ({
          ...p,
          workerId: p.workerId ?? null,
          cardlessPersonId: p.cardlessPersonId ?? null,
          exitedAt: null,
        }))
    : []
  const banned = (Array.isArray(raw?.banned) ? raw.banned : []).map((b) => ({
    id: b.id,
    firstName: b.firstName,
    lastName: b.lastName,
    reason: b.reason ?? '',
    plateNumber: b.plateNumber ?? '',
    idNumber: b.idNumber ?? '',
    addedAt: b.addedAt ?? new Date().toISOString(),
  }))
  const authorizedPeople = (
    Array.isArray(raw?.authorizedPeople) ? raw.authorizedPeople : []
  ).map((p) => {
    const notes = typeof p?.notes === 'string' ? p.notes : ''
    const rawKind: string =
      typeof p?.kind === 'string'
        ? p.kind
        : notes === 'ללא כרטיס' || notes === 'וויזיטור' || notes === 'ויזיטור'
          ? 'visitor'
          : 'permanent'
    const kind: AuthorizedKind =
      rawKind === 'visitor' ||
      rawKind === 'וויזיטור' ||
      rawKind === 'ויזיטור' ||
      rawKind === 'ללא כרטיס'
        ? 'visitor'
        : 'permanent'
    return {
      id: typeof p?.id === 'string' ? p.id : createId(),
      firstName: typeof p?.firstName === 'string' ? p.firstName : '',
      lastName: typeof p?.lastName === 'string' ? p.lastName : '',
      idNumber: typeof p?.idNumber === 'string' ? p.idNumber : '',
      kind,
      notes:
        notes === 'עובד' ||
        notes === 'ללא כרטיס' ||
        notes === 'קבוע' ||
        notes === 'וויזיטור' ||
        notes === 'ויזיטור'
          ? ''
          : notes,
      expiresOn: normalizeAuthorizedExpiresOn(
        (p as AuthorizedPerson & { expiresOn?: unknown }).expiresOn,
      ),
      updatedAt:
        typeof p?.updatedAt === 'string'
          ? p.updatedAt
          : new Date().toISOString(),
    }
  })
  const guards = (Array.isArray(raw?.guards) ? raw.guards : []).map((g) => ({
    id: typeof g?.id === 'string' ? g.id : createId(),
    firstName: typeof g?.firstName === 'string' ? g.firstName : '',
    lastName: typeof g?.lastName === 'string' ? g.lastName : '',
    phone: typeof g?.phone === 'string' ? g.phone : '',
    address: typeof g?.address === 'string' ? g.address : '',
    emergencyContactName:
      typeof g?.emergencyContactName === 'string' ? g.emergencyContactName : '',
    emergencyContactPhone:
      typeof g?.emergencyContactPhone === 'string'
        ? g.emergencyContactPhone
        : '',
    job: typeof g?.job === 'string' && g.job.trim() ? g.job : 'guard',
    company:
      typeof g?.company === 'string' && g.company.trim() ? g.company : 'G1',
    shift: typeof g?.shift === 'string' ? g.shift : '',
    idCard: typeof g?.idCard === 'string' ? g.idCard : '',
    addedAt:
      typeof g?.addedAt === 'string' ? g.addedAt : new Date().toISOString(),
  }))
  return purgeExpiredWorkers({
    settings: rebindAbsenceWatchWorker(workers, settings),
    workers,
    cardlessPeople,
    people,
    banned,
    authorizedPeople,
    rosterHistory: normalizeRosterHistory(
      (raw as Partial<AppData> | null | undefined)?.rosterHistory,
    ),
    guards,
    infoCredentials: normalizeInfoCredentials(
      (raw as Partial<AppData> | null | undefined)?.infoCredentials,
    ),
    firstAidItems: normalizeFirstAidItems(
      (raw as Partial<AppData> | null | undefined)?.firstAidItems,
    ),
    emergencyScenarios: normalizeEmergencyScenarios(
      (raw as Partial<AppData> | null | undefined)?.emergencyScenarios,
    ),
    procedures: normalizeProcedures(
      (raw as Partial<AppData> | null | undefined)?.procedures,
    ),
    shiftReport: normalizeShiftReport(
      raw?.shiftReport,
      normalizeShiftReportTexts(raw?.shiftReportTexts),
    ),
    shiftReportTexts: normalizeShiftReportTexts(raw?.shiftReportTexts),
    shiftReportsArchive:
      raw?.shiftReportsArchive &&
      typeof raw.shiftReportsArchive === 'object' &&
      !Array.isArray(raw.shiftReportsArchive)
        ? raw.shiftReportsArchive
        : {},
    cameraReport: normalizeCameraReport(
      raw?.cameraReport ?? {
        date: formatShiftDate(),
        shift: 'morning',
      },
    ),
    cameraReportsArchive:
      raw?.cameraReportsArchive &&
      typeof raw.cameraReportsArchive === 'object' &&
      !Array.isArray(raw.cameraReportsArchive)
        ? raw.cameraReportsArchive
        : {},
  })
}
