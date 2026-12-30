// src/App.tsx
import { useEffect, useState } from 'react'
import { StoreProvider, useStore } from './state/useStore'
import type { createStore } from './state/store'
import { FirstRun } from './ui/FirstRun'
import { HomeScreen } from './ui/HomeScreen'

type Store = ReturnType<typeof createStore>

interface AppProps {
  store: Store
  dirHandle?: FileSystemDirectoryHandle | null
  /** R13: injected by main.tsx to persist the chosen handle to IDB */
  onFolderPicked?: (handle: FileSystemDirectoryHandle) => void
  /** P4: when true, skip the folder-pick gate (cloud storage, no local folder needed) */
  cloud?: boolean
}

/** Inner shell — must be mounted inside StoreProvider */
function AppShell({
  dirHandle,
  onFolderPicked,
  cloud,
}: {
  dirHandle?: FileSystemDirectoryHandle | null
  onFolderPicked?: (handle: FileSystemDirectoryHandle) => void
  cloud?: boolean
}) {
  const { state, setSettings } = useStore()

  // Apply text size to <html> reactively whenever it changes
  useEffect(() => {
    document.documentElement.dataset.textSize = state.settings.textSize
  }, [state.settings.textSize])
  const [backupDone, setBackupDone] = useState(false)

  // R9: run weekly backup once on first mount, only in real browsers with a dirHandle
  useEffect(() => {
    if (backupDone) return
    setBackupDone(true)
    if (!dirHandle) return
    if (typeof window.showDirectoryPicker !== 'function') return

    async function runBackup() {
      try {
        const { maybeWeeklyBackup } = await import('./storage/backup')
        const json = JSON.stringify(state, null, 2)
        const newIso = await maybeWeeklyBackup(
          dirHandle!,
          json,
          state.settings.lastBackupAt ?? null,
        )
        if (newIso !== (state.settings.lastBackupAt ?? null)) {
          await setSettings({ lastBackupAt: newIso })
        }
      } catch {
        // Backup failure is non-fatal — do not crash the app
      }
    }

    runBackup()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // P4: in cloud mode there is no local folder — skip the FirstRun gate entirely
  if (!cloud && !state.settings.folderChosen) {
    return (
      <FirstRun
        onComplete={() => { /* folderChosen=true set by FirstRun; store subscription re-renders */ }}
        onFolderPicked={onFolderPicked}
      />
    )
  }

  return <HomeScreen />
}

/**
 * App — accepts a store (prop-injected for tests; main.tsx builds the real one).
 * Wraps in StoreProvider, runs store.init(), then shows FirstRun or HomeScreen.
 * P4: when cloud=true, skips the folder-pick FirstRun gate.
 * Exported as both default and named so CloudApp can import as { App }.
 */
export function App({ store, dirHandle, onFolderPicked, cloud }: AppProps) {
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)

  // Never show the app on a failed load: saving over an empty state would wipe her records.
  useEffect(() => {
    let live = true
    setStatus('loading')
    store.init().then(
      () => { if (live) setStatus('ready') },
      () => { if (live) setStatus('error') },
    )
    return () => { live = false }
  }, [store, attempt])

  // Pick up changes made on another device when she returns to this tab.
  useEffect(() => {
    if (status !== 'ready') return
    const onVisible = () => { if (document.visibilityState === 'visible') store.refresh() }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [store, status])

  if (status === 'loading') return null
  if (status === 'error') return (
    <div className="app-shell signin">
      <p className="signin__note">인터넷 연결이 필요해요 / You need to be online to use this.</p>
      <button className="btn-primary" onClick={() => setAttempt(a => a + 1)}>다시 시도 / Try again</button>
    </div>
  )

  return (
    <StoreProvider store={store}>
      <AppShell dirHandle={dirHandle} onFolderPicked={onFolderPicked} cloud={cloud} />
    </StoreProvider>
  )
}

export default App

