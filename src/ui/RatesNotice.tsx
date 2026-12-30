// src/ui/RatesNotice.tsx
import { ratesAreConfirmed } from '../config/taxYears'

export function RatesNotice({ taxYear }: { taxYear: string }) {
  if (ratesAreConfirmed(taxYear)) return null
  return (
    <p className="rates-notice" role="note">
      <span className="lang-ko">
        {taxYear} 세금 연도의 세율이 아직 앱에 반영되지 않았어요. 지금 보이는 세금 금액은 작년 세율로 계산한 예상 금액이에요.
      </span>
      <span className="lang-en">
        The {taxYear} tax rates haven't been added to the app yet. Tax figures shown are estimates using last year's rates.
      </span>
    </p>
  )
}
