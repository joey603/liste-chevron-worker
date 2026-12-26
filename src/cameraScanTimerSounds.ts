export type CameraScanSoundId =
  | 'beep'
  | 'bell'
  | 'chime'
  | 'alert'
  | 'ping'

export type CameraScanSoundOption = {
  id: CameraScanSoundId
  label: string
  hint: string
}

export const CAMERA_SCAN_SOUNDS: CameraScanSoundOption[] = [
  { id: 'beep', label: 'ביפ קצר', hint: 'שני צפצופים קצרים וברורים' },
  { id: 'bell', label: 'פעמון', hint: 'צלצול פעמון קצר' },
  { id: 'chime', label: 'פעמונים רכים', hint: 'שלושה תווים עדינים' },
  { id: 'alert', label: 'התראה', hint: 'שלושה צפצופים מהירים' },
  { id: 'ping', label: 'פינג', hint: 'צליל חד וקצר אחד' },
]

const SOUND_IDS = new Set<CameraScanSoundId>(
  CAMERA_SCAN_SOUNDS.map((sound) => sound.id),
)

export function isCameraScanSoundId(value: unknown): value is CameraScanSoundId {
  return typeof value === 'string' && SOUND_IDS.has(value as CameraScanSoundId)
}

let audioCtx: AudioContext | null = null

function getAudioContext(): AudioContext | null {
  const Ctor =
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext
  if (!Ctor) return null
  if (!audioCtx) audioCtx = new Ctor()
  return audioCtx
}

export async function unlockCameraScanAudio(): Promise<void> {
  const ctx = getAudioContext()
  if (!ctx) return
  if (ctx.state === 'suspended') {
    try {
      await ctx.resume()
    } catch {
      /* autoplay policy */
    }
  }
}

function tone(
  ctx: AudioContext,
  {
    frequency,
    start,
    duration,
    type = 'sine',
    gain = 0.18,
    attack = 0.012,
  }: {
    frequency: number
    start: number
    duration: number
    type?: OscillatorType
    gain?: number
    attack?: number
  },
) {
  const osc = ctx.createOscillator()
  const amp = ctx.createGain()
  const t0 = ctx.currentTime + start
  osc.type = type
  osc.frequency.setValueAtTime(frequency, t0)
  amp.gain.setValueAtTime(0.0001, t0)
  amp.gain.exponentialRampToValueAtTime(gain, t0 + attack)
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration)
  osc.connect(amp)
  amp.connect(ctx.destination)
  osc.start(t0)
  osc.stop(t0 + duration + 0.03)
}

function playBeep(ctx: AudioContext) {
  tone(ctx, { frequency: 880, start: 0, duration: 0.11, type: 'square', gain: 0.09 })
  tone(ctx, { frequency: 880, start: 0.16, duration: 0.11, type: 'square', gain: 0.09 })
}

function playBell(ctx: AudioContext) {
  tone(ctx, { frequency: 784, start: 0, duration: 0.7, gain: 0.2, attack: 0.008 })
  tone(ctx, { frequency: 1175, start: 0, duration: 0.55, gain: 0.08, attack: 0.008 })
  tone(ctx, { frequency: 1568, start: 0.01, duration: 0.35, gain: 0.04, attack: 0.006 })
}

function playChime(ctx: AudioContext) {
  tone(ctx, { frequency: 523.25, start: 0, duration: 0.28, gain: 0.16 })
  tone(ctx, { frequency: 659.25, start: 0.16, duration: 0.28, gain: 0.15 })
  tone(ctx, { frequency: 783.99, start: 0.32, duration: 0.38, gain: 0.14 })
}

function playAlert(ctx: AudioContext) {
  tone(ctx, { frequency: 740, start: 0, duration: 0.09, type: 'triangle', gain: 0.2 })
  tone(ctx, { frequency: 740, start: 0.13, duration: 0.09, type: 'triangle', gain: 0.2 })
  tone(ctx, { frequency: 988, start: 0.26, duration: 0.14, type: 'triangle', gain: 0.22 })
}

function playPing(ctx: AudioContext) {
  tone(ctx, { frequency: 1318.5, start: 0, duration: 0.22, gain: 0.2, attack: 0.004 })
  tone(ctx, { frequency: 1760, start: 0.02, duration: 0.16, gain: 0.07, attack: 0.004 })
}

/** Double buzz grave et court, volontairement différent des sons du minuteur caméras. */
export async function playExitAlarmSound(): Promise<void> {
  const ctx = getAudioContext()
  if (!ctx) return
  await unlockCameraScanAudio()
  if (ctx.state !== 'running') return
  for (const start of [0, 0.22]) {
    tone(ctx, { frequency: 392, start, duration: 0.15, type: 'square', gain: 0.1, attack: 0.005 })
    tone(ctx, { frequency: 196, start, duration: 0.15, type: 'sawtooth', gain: 0.08, attack: 0.005 })
  }
}

export async function playCameraScanSound(
  soundId: CameraScanSoundId,
): Promise<void> {
  const ctx = getAudioContext()
  if (!ctx) return
  await unlockCameraScanAudio()
  if (ctx.state !== 'running') return
  switch (soundId) {
    case 'beep':
      playBeep(ctx)
      break
    case 'bell':
      playBell(ctx)
      break
    case 'chime':
      playChime(ctx)
      break
    case 'alert':
      playAlert(ctx)
      break
    case 'ping':
      playPing(ctx)
      break
  }
}
