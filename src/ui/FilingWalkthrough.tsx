// src/ui/FilingWalkthrough.tsx
import type { FilingFigures } from '../domain/filingFigures'
import { getBox, CATEGORY_BOX_NOTES } from '../config/sa103sBoxes'
import { MoneyDisplay } from './components/MoneyDisplay'
import { CATEGORIES } from '../config/categories'

interface Props {
  figures: FilingFigures
  /** Tax saved by claiming the flat trading allowance instead of expenses; 0 = use expenses. */
  allowanceSavingPence?: number
  tradingAllowancePence?: number
}

function categoryLabel(key: string): { labelKo: string; labelEn: string } {
  if (CATEGORY_BOX_NOTES[key]) return CATEGORY_BOX_NOTES[key]
  const cat = CATEGORIES.find(c => c.key === key)
  if (cat) return { labelKo: cat.labelKo, labelEn: cat.labelEn }
  return { labelKo: key, labelEn: key }
}

export function FilingWalkthrough({ figures, allowanceSavingPence = 0, tradingAllowancePence = 100_000 }: Props) {
  const turnoverBox = getBox('turnover')
  const allowanceBox = getBox('tradingAllowance')
  const expensesBox = getBox('expenses')
  const netProfitBox = getBox('netProfit')
  const netLossBox = getBox('netLoss')
  // When the flat allowance beats her real expenses, walk her through that
  // route instead (HMRC: claiming it means no expenses can be deducted).
  const useAllowance = allowanceSavingPence > 0 && figures.turnoverPence > tradingAllowancePence
  const allowanceProfitPence = figures.turnoverPence - tradingAllowancePence

  return (
    <>
    <ol className="filing-walkthrough">
      {/* Step 1: Register / log in */}
      <li className="filing-step filing-step--intro">
        <h3>1단계 / Step 1</h3>
        <p>
          GOV.UK에 로그인하거나 개인 세금 계정(Personal Tax Account)에 등록하세요.
          <br />
          Log in to GOV.UK or register for a Personal Tax Account.
        </p>
        <p>
          자영업(단기) 양식 SA103S를 선택하세요.
          <br />
          Select the Self-Employment (Short) form SA103S.
        </p>
      </li>

      {/* Step 2: Turnover */}
      <li className="filing-step filing-step--turnover">
        <h3>2단계 / Step 2 — <span className="filing-step__box">칸 {turnoverBox.number}</span></h3>
        <p>
          <strong>{turnoverBox.labelKo} / {turnoverBox.labelEn}</strong>
        </p>
        <p className="filing-step__amount">
          <MoneyDisplay pence={figures.turnoverPence} />
        </p>
      </li>

      {useAllowance ? (
        <>
          {/* Step 3 (allowance route): trading income allowance instead of expenses */}
          <li className="filing-step filing-step--expenses">
            <h3>3단계 / Step 3 — <span className="filing-step__box">칸 {allowanceBox.number}</span></h3>
            <p>
              <strong>{allowanceBox.labelKo} / {allowanceBox.labelEn}</strong>
            </p>
            <p className="filing-step__amount">
              <MoneyDisplay pence={tradingAllowancePence} />
            </p>
            <p className="filing-step__allowance-note">
              올해는 실제 경비(<MoneyDisplay pence={figures.expensesPence} />) 대신 £1,000 거래 소득 공제를 받으면 세금을 약 <MoneyDisplay pence={allowanceSavingPence} /> 덜 내요.
              이 공제를 받으면 경비는 함께 청구할 수 없으니, 칸 {expensesBox.number}(총 필요경비)는 비워 두세요.
              <br />
              This year, claiming the £1,000 trading income allowance instead of your actual expenses (<MoneyDisplay pence={figures.expensesPence} />) saves you about <MoneyDisplay pence={allowanceSavingPence} /> in tax.
              You can't claim expenses as well, so leave box {expensesBox.number} (total expenses) empty.
            </p>
          </li>

          {/* Step 4 (allowance route): net profit = turnover minus the allowance */}
          <li className="filing-step filing-step--profit">
            <h3>4단계 / Step 4 — <span className="filing-step__box">칸 {netProfitBox.number}</span></h3>
            <p>
              <strong>{netProfitBox.labelKo} / {netProfitBox.labelEn}</strong>
            </p>
            <p className="filing-step__amount">
              <MoneyDisplay pence={allowanceProfitPence} />
            </p>
          </li>
        </>
      ) : (<>
      {/* Step 3: Total allowable expenses */}
      <li className="filing-step filing-step--expenses">
        <h3>3단계 / Step 3 — <span className="filing-step__box">칸 {expensesBox.number}</span></h3>
        <p>
          <strong>{expensesBox.labelKo} / {expensesBox.labelEn}</strong>
        </p>
        <p className="filing-step__amount">
          <MoneyDisplay pence={figures.expensesPence} />
        </p>
        {figures.byCategory.length > 0 && (
          <details className="filing-step__breakdown">
            <summary>참고 / for your records</summary>
            <ul>
              {figures.byCategory.map(({ key, amountPence }) => {
                const lbl = categoryLabel(key)
                return (
                  <li key={key}>
                    {lbl.labelKo} / {lbl.labelEn}: <MoneyDisplay pence={amountPence} />
                  </li>
                )
              })}
            </ul>
          </details>
        )}
      </li>

      {/* Step 4: Net profit or loss */}
      {!figures.isLoss ? (
        <li className="filing-step filing-step--profit">
          <h3>4단계 / Step 4 — <span className="filing-step__box">칸 {netProfitBox.number}</span></h3>
          <p>
            <strong>{netProfitBox.labelKo} / {netProfitBox.labelEn}</strong>
          </p>
          <p className="filing-step__amount">
            <MoneyDisplay pence={figures.netPence} />
          </p>
        </li>
      ) : (
        <li className="filing-step filing-step--loss">
          <h3>4단계 / Step 4 — <span className="filing-step__box">칸 {netLossBox.number}</span></h3>
          <p>
            <strong>{netLossBox.labelKo} / {netLossBox.labelEn}</strong>
          </p>
          <p className="filing-step__amount">
            <MoneyDisplay pence={Math.abs(figures.netPence)} />
          </p>
          <p className="filing-step__loss-note">
            손실은 보통 다음 해 이익에서 공제할 수 있어요 / A loss can usually be carried forward against next year's profit.
          </p>
        </li>
      )}
      </>)}
    </ol>

    {/* Collapsed by default — this app only fills in 3 boxes; everything
        else on the return needs to come from elsewhere, but that's a lot
        to show by default, so it stays tucked away until asked for. */}
    <details className="filing-prep-note">
      <summary>그 외에 준비할 것 / What else you'll need</summary>
      <p className="filing-prep-note__intro">
        위 세 칸은 이 앱이 채워줬어요. 신고서의 나머지를 위해 직접 준비할 게 있어요:
        <br />
        This app filled in the three boxes above. You'll need to prepare a few more things yourself for the rest of the return:
      </p>
      <ul>
        <li>
          국세청 등록번호(UTR)와 개인 세금 계정 로그인 — GOV.UK에서 직접 확인하세요.
          <br />
          Your UTR and Personal Tax Account login — check these on GOV.UK directly.
        </li>
        <li>
          피아노 레슨 외 다른 수입(직장, 연금, 저축 이자 등)은 이 앱에 기록되지 않아요 — 신고서에 따로 입력하세요.
          <br />
          Any income besides piano lessons (a job, pension, savings interest, etc.) isn't recorded here — enter it separately on your return.
        </li>
        <li>
          국가연금 자발적 납부나 배우자 공제 이전은 이 앱이 알려만 드려요 — 신청은 GOV.UK에서 직접 하세요.
          <br />
          Voluntary State Pension payments or a Marriage Allowance transfer are only flagged here — you apply for them separately on GOV.UK.
        </li>
        <li>
          처음 신고한다면 사업을 시작한 날짜도 필요해요.
          <br />
          If this is your first return, you'll also need the date you started trading.
        </li>
      </ul>
    </details>
    </>
  )
}
