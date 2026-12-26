export type EmergencyTone = 'fire' | 'missile' | 'suspicious'

export type EmergencyScenario = {
  id: string
  title: string
  tone: EmergencyTone
  steps: string[]
  finally?: string[]
  fullWidth?: boolean
}

export const EMERGENCY_SCENARIOS: EmergencyScenario[] = [
  {
    id: 'fire',
    title: 'שריפה',
    tone: 'fire',
    steps: [
      'פתיחת השער',
      'דיווח לקשר על מספר העובדים',
      'הודעה ל־OSC, לחדר בקרה ול־AREGA',
      'כל העובדים מתכנסים לנקודת הכינוס (Emergency Point)',
      'ספירה ווידוא מספר העובדים',
      'המתנה להגעת כוחות ההצלה',
    ],
    finally: ['בדיקת מצלמות', 'סיור במחסן'],
  },
  {
    id: 'missile',
    title: 'אזעקת טילים',
    tone: 'missile',
    steps: [
      'כניסה לממ״ד',
      'דיווח לקשר על מספר העובדים',
      'הודעה ל־OSC, לחדר בקרה ול־AREGA',
      'כל העובדים מתכנסים לנקודת הכינוס (Emergency Point)',
      'ספירה ווידוא מספר העובדים',
    ],
    finally: ['בדיקת מצלמות', 'סיור במחסן'],
  },
  {
    id: 'suspicious',
    title: 'אירוע חשוד',
    tone: 'suspicious',
    fullWidth: true,
    steps: [
      'אדם חשוד, רכב חשוד שעובר מספר פעמים או כל אירוע חשוד אחר',
      'צילום הרכב / האדם החשוד',
      'הודעה לחדר בקרה',
    ],
  },
]
