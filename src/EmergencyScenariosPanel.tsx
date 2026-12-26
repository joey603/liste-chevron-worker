import type { CSSProperties, ReactNode } from 'react'
import { EMERGENCY_SCENARIOS, type EmergencyTone } from './emergencyScenarios'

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

export default function EmergencyScenariosPanel() {
  const columns = Math.max(
    1,
    EMERGENCY_SCENARIOS.filter((scenario) => !scenario.fullWidth).length,
  )
  return (
    <main className="main-panel emergency-panel">
      <header className="main-header">
        <div className="brand">
          <h1>מקרי חריג</h1>
          <p>סדר הפעולות בכל תרחיש</p>
        </div>
      </header>

      <div
        className="emergency-list"
        style={{ '--emergency-columns': columns } as CSSProperties}
      >
        {EMERGENCY_SCENARIOS.map((scenario, index) => (
          <section
            key={scenario.id}
            className={`scenario-card tone-${scenario.tone}${scenario.fullWidth ? ' is-full' : ''}`}
          >
            <header className="scenario-head">
              <span className="scenario-icon">{TONE_ICONS[scenario.tone]}</span>
              <div className="scenario-head-text">
                <span className="scenario-kicker">תרחיש {index + 1}</span>
                <h2 className="scenario-title">{scenario.title}</h2>
              </div>
              <span className="scenario-count">
                {scenario.steps.length} שלבים
              </span>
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

              {scenario.finally && scenario.finally.length > 0 ? (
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
    </main>
  )
}
