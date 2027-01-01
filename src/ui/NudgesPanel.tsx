import { useStore } from '../state/useStore'
import { figuresFor } from '../domain/filingFigures'
import { computeNudges } from '../domain/nudges'
import { getRates } from '../config/taxYears'
import { IconTip } from './components/icons'

export function NudgesPanel({ taxYear, showYear = false }: { taxYear: string; showYear?: boolean }) {
  const { state } = useStore()
  const figures = figuresFor(state.entries, taxYear)
  const nudges = computeNudges(figures, state.settings, getRates(taxYear))
  if (nudges.length === 0) return null
  return (
    <section className="nudges" aria-label="놓치기 쉬운 것 / Easy to miss">
      {showYear && (
        <p className="nudges__year">
          <span className="lang-ko">{taxYear} 세금 연도 기준이에요</span>
          <span className="lang-en">For the {taxYear} tax year</span>
        </p>
      )}
      {nudges.map(n => (
        <div key={n.id} className="nudge-card">
          <h3>
            <IconTip size={18} className="nudge-tip-icon" />{' '}
            <span className="lang-ko">{n.titleKo}</span>
            <span className="lang-en">{n.titleEn}</span>
          </h3>
          <p className="lang-ko">{n.bodyKo}</p>
          <p className="lang-en">{n.bodyEn}</p>
          <a href={n.govUkUrl} target="_blank" rel="noreferrer">자세히 / Learn more</a>
        </div>
      ))}
    </section>
  )
}
