// src/ui/HomeScreen.tsx
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useStore } from '../state/useStore'
import { currentTaxYear, formatTaxYear } from '../domain/taxYear'
import { toCsv } from '../domain/csvExport'
import { currentFilingDeadline } from '../domain/taxDeadlines'
import { strings } from '../i18n/strings'
import { selectableTaxYears } from '../config/taxYears'
import { RatesNotice } from './RatesNotice'
import { BigButton } from './components/BigButton'
import { SummaryPanel } from './SummaryPanel'
import { EntryList } from './EntryList'
import { RecentlyDeleted } from './RecentlyDeleted'
import { Settings } from './Settings'
import { GotPaidForm } from './forms/GotPaidForm'
import { BoughtSomethingForm } from './forms/BoughtSomethingForm'
import { DroveToLessonForm } from './forms/DroveToLessonForm'
import { WorkedFromHomeForm } from './forms/WorkedFromHomeForm'
import { NudgesPanel } from './NudgesPanel'
import { FilingDeadlineReminder } from './FilingDeadlineReminder'
import { YearEndScreen } from './YearEndScreen'
import { GoodToKnow } from './GoodToKnow'
import { HowToUse } from './HowToUse'
import { PageHelp } from './components/PageHelp'
import { PAGE_HELP } from '../config/pageHelp'
import {
  IconPiano,
  IconHomeNav,
  IconEntries,
  IconYearEnd,
  IconGoodToKnow,
  IconHelp,
  IconTrash,
  IconSettings,
  IconPaid,
  IconBought,
  IconDrove,
  IconHome,
} from './components/icons'

type ActiveForm = 'gotPaid' | 'boughtSomething' | 'drove' | 'workedFromHome' | null
type ActiveView = 'home' | 'entries' | 'deleted' | 'settings' | 'yearEnd' | 'goodToKnow' | 'howToUse'

interface NavItem {
  view: ActiveView
  icon: ReactNode
  ko: string
  en: string
}

const NAV_ITEMS: NavItem[] = [
  { view: 'home',       icon: <IconHomeNav size={22} />,     ko: '홈',         en: 'Home' },
  { view: 'entries',    icon: <IconEntries size={22} />,     ko: '전체 내역',  en: 'All entries' },
  { view: 'yearEnd',    icon: <IconYearEnd size={22} />,     ko: '연말 정산',  en: 'Year-end & filing' },
  { view: 'goodToKnow', icon: <IconGoodToKnow size={22} />,  ko: '알아두기',   en: 'Good to know' },
  { view: 'howToUse',   icon: <IconHelp size={22} />,        ko: '사용법',     en: 'How to use' },
]

const FOOT_ITEMS: NavItem[] = [
  { view: 'deleted',  icon: <IconTrash size={22} />,    ko: '최근 삭제', en: 'Recently deleted' },
  { view: 'settings', icon: <IconSettings size={22} />, ko: '설정',      en: 'Settings' },
]

// ─── SidebarButton hoisted to module scope ────────────────────────────────────
interface SidebarButtonProps {
  item: NavItem
  activeView: ActiveView
  setActiveView: (v: ActiveView) => void
}

function SidebarButton({ item, activeView, setActiveView }: SidebarButtonProps) {
  const isActive = activeView === item.view
  return (
    <button
      className={`sidebar__item${isActive ? ' is-active' : ''}`}
      aria-current={isActive ? 'page' : undefined}
      onClick={() => setActiveView(item.view)}
    >
      <span className="sidebar__ico">{item.icon}</span>
      <span>
        <span className="lang-ko">{item.ko}</span>
        <span className="lang-en">{item.en}</span>
      </span>
    </button>
  )
}
// ─────────────────────────────────────────────────────────────────────────────

export function HomeScreen() {
  const { state } = useStore()
  const [taxYear, setTaxYear] = useState<string>(currentTaxYear)
  const [activeForm, setActiveForm] = useState<ActiveForm>(null)
  const [activeView, setActiveView] = useState<ActiveView>('home')
  const [toast, setToast] = useState<string | null>(null)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const availableYears = selectableTaxYears()

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current)
    }
  }, [])

  function handleExportCsv() {
    const csv = toCsv(state.entries, taxYear)
    // Leading BOM so Excel opens the file as UTF-8 and the Korean text isn't garbled.
    const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `piano-accounts-${taxYear.replace('/', '-')}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  function closeForm() {
    setActiveForm(null)
  }

  function handleSaved() {
    setActiveForm(null)
    setToast('저장했어요 / Saved')
    if (toastTimer.current) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(null), 2500)
  }

  function renderMainContent() {
    switch (activeView) {
      case 'entries':
        return <EntryList taxYear={taxYear} />
      case 'deleted':
        return <RecentlyDeleted />
      case 'settings':
        return <Settings />
      case 'yearEnd':
        return <YearEndScreen />
      case 'goodToKnow':
        return <GoodToKnow />
      case 'howToUse':
        return <HowToUse />
      default:
        return renderHome()
    }
  }

  function renderHome() {
    return (
      <>
        <header className="page-head">
          <div>
            <h1>올해 요약 / Your year so far</h1>
            <p className="page-head__sub">세금 연도 {taxYear} · {formatTaxYear(taxYear)}</p>
          </div>
          <div className="page-head__actions">
            <select
              aria-label="Tax year"
              value={taxYear}
              onChange={e => setTaxYear(e.target.value)}
            >
              {availableYears.map(y => (
                <option key={y} value={y}>{formatTaxYear(y)}</option>
              ))}
            </select>
            <button className="btn-primary" onClick={handleExportCsv}>
              CSV 내보내기 / Export
            </button>
          </div>
        </header>

        <PageHelp content={PAGE_HELP.home} />

        <RatesNotice taxYear={taxYear} />

        <SummaryPanel taxYear={taxYear} />

        <h2 className="section-title">
          무엇을 할까요? <span className="lang-en">What would you like to do?</span>
        </h2>

        <div className="action-buttons">
          <BigButton
            icon={<IconPaid size={30} />}
            labelKo={strings.gotPaid.ko}
            labelEn={strings.gotPaid.en}
            onClick={() => setActiveForm('gotPaid')}
          />
          <BigButton
            icon={<IconBought size={30} />}
            labelKo={strings.boughtSomething.ko}
            labelEn={strings.boughtSomething.en}
            onClick={() => setActiveForm('boughtSomething')}
          />
          <BigButton
            icon={<IconDrove size={30} />}
            labelKo={strings.drove.ko}
            labelEn={strings.drove.en}
            onClick={() => setActiveForm('drove')}
          />
          <BigButton
            icon={<IconHome size={30} />}
            labelKo={strings.workedFromHome.ko}
            labelEn={strings.workedFromHome.en}
            onClick={() => setActiveForm('workedFromHome')}
          />
        </div>

        <FilingDeadlineReminder />

        {/* Tips follow the return she's filing now (e.g. 2025/26 until 31 Jan),
            falling back to the year in progress when no return is due. */}
        <NudgesPanel taxYear={currentFilingDeadline(state.entries)?.taxYear ?? currentTaxYear()} showYear />

        {/* M4: empty-state welcome hint */}
        {state.entries.filter(e => !e.deletedAt).length === 0 && (
          <div className="welcome-hint">
            <span className="lang-ko">아직 기록이 없어요. 아래에서 시작해 보세요</span>
            <span className="lang-en">No records yet — tap a button below to start.</span>
          </div>
        )}
      </>
    )
  }

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="sidebar__brand">
          <IconPiano size={24} />
          <span>피아노 회계</span>
        </div>
        <nav aria-label="메뉴 / Menu">
          <span className="sidebar__label">메뉴 / Menu</span>
          {NAV_ITEMS.map(item => (
            <SidebarButton key={item.view} item={item} activeView={activeView} setActiveView={setActiveView} />
          ))}
          <div className="sidebar__foot">
            {FOOT_ITEMS.map(item => (
              <SidebarButton key={item.view} item={item} activeView={activeView} setActiveView={setActiveView} />
            ))}
          </div>
        </nav>
      </aside>

      <main className="main">
        {renderMainContent()}
      </main>

      {/* Modal for active form */}
      {activeForm !== null && (
        <div className="modal-overlay" role="dialog" aria-modal="true">
          <div className="modal-content">
            <button className="modal-close" onClick={closeForm} aria-label="닫기 / Close">✕</button>
            {activeForm && <PageHelp content={PAGE_HELP[activeForm]} variant="modal" />}
            {activeForm === 'gotPaid' && <GotPaidForm onDone={handleSaved} />}
            {activeForm === 'boughtSomething' && <BoughtSomethingForm onDone={handleSaved} />}
            {activeForm === 'drove' && <DroveToLessonForm onDone={handleSaved} />}
            {activeForm === 'workedFromHome' && <WorkedFromHomeForm onDone={handleSaved} />}
          </div>
        </div>
      )}

      {toast && (
        <div className="save-toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  )
}
