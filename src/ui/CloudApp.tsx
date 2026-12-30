// src/ui/CloudApp.tsx
// P4: auth gate — checks session on mount; shows SignIn or the main App.
// P4-R2: CloudApp does NOT call store.init() — App owns that (via its useEffect).
import { useEffect, useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createStore } from '../state/store'
import { createSupabaseStorage } from '../storage/supabaseStorage'
import { getSessionUserId, onAuthChange } from '../auth/session'
import { SignIn } from './SignIn'
import { App } from '../App'

type State = 'loading' | 'signedOut' | 'ready' | 'error'

export function CloudApp({ client }: { client: SupabaseClient }) {
  const [state, setState] = useState<State>('loading')
  const [store, setStore] = useState<ReturnType<typeof createStore> | null>(null)
  const bootId = useRef(0)
  // undefined while booting; the signed-in user id (or null) once known
  const bootedUser = useRef<string | null | undefined>(undefined)

  async function boot() {
    const id = ++bootId.current
    bootedUser.current = undefined
    try {
      const uid = await getSessionUserId(client)
      if (id !== bootId.current) return
      if (!uid) { bootedUser.current = null; setState('signedOut'); return }
      if (id !== bootId.current) return
      const s = createStore(createSupabaseStorage(client))
      if (id !== bootId.current) return
      // P4-R2: do NOT call s.init() here — App's useEffect does it
      bootedUser.current = uid
      setStore(s)
      setState('ready')
    } catch {
      if (id !== bootId.current) return
      setState('error')
    }
  }

  useEffect(() => {
    boot()
    // Token refreshes fire auth events too; only restart (and reload data) when the user changes.
    const unsub = onAuthChange(client, uid => {
      if (bootedUser.current !== undefined && uid !== bootedUser.current) boot()
    })
    return () => { bootId.current++; unsub() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (state === 'loading') return <div className="app-shell" aria-busy="true" />
  if (state === 'error') return (
    <div className="app-shell signin">
      <p className="signin__note">인터넷 연결이 필요해요 / You need to be online to use this.</p>
      <button className="btn-primary" onClick={() => { setState('loading'); boot() }}>다시 시도 / Try again</button>
    </div>
  )
  if (state === 'signedOut' || !store) return <SignIn client={client} onSignedIn={boot} />
  return <App store={store} cloud />
}
