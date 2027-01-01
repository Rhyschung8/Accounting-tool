import type { SupabaseClient } from '@supabase/supabase-js'
import { emptyAppData, ConflictError, DEFAULT_SETTINGS, type AppData, type StorageAdapter } from './storage'

const TABLE = 'user_data'
const BUCKET = 'receipts'
const TYPE_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
  heic: 'image/heic', heif: 'image/heif', gif: 'image/gif', pdf: 'application/pdf',
}

export function createSupabaseStorage(client: SupabaseClient): StorageAdapter {
  async function uid(): Promise<string> {
    const { data, error } = await client.auth.getUser()
    if (error || !data.user) throw new Error('Not signed in')
    return data.user.id
  }

  // updated_at of the row as last loaded/saved; null = no row yet; undefined = never loaded.
  let version: string | null | undefined

  return {
    async load(): Promise<AppData> {
      const userId = await uid()
      const { data, error } = await client
        .from(TABLE).select('data, updated_at').eq('user_id', userId).maybeSingle()
      if (error) throw error
      version = data?.updated_at ?? null
      const blob = (data?.data ?? {}) as Partial<AppData>
      return {
        ...emptyAppData(),
        ...blob,
        settings: { ...DEFAULT_SETTINGS, ...(blob.settings ?? {}) },
        learnedMerchants: { ...(blob.learnedMerchants ?? {}) },
      }
    },

    // Compare-and-swap on updated_at so a stale device can't overwrite newer data.
    async save(data: AppData): Promise<void> {
      if (version === undefined) throw new Error('save() called before load()')
      const userId = await uid()
      const updated_at = new Date().toISOString()
      if (version === null) {
        const { data: row, error } = await client.from(TABLE)
          .insert({ user_id: userId, data, updated_at })
          .select('updated_at').single()
        if (error?.code === '23505') throw new ConflictError()
        if (error) throw error
        version = row.updated_at
        return
      }
      const { data: rows, error } = await client.from(TABLE)
        .update({ data, updated_at })
        .eq('user_id', userId).eq('updated_at', version)
        .select('updated_at')
      if (error) throw error
      if (!rows || rows.length === 0) throw new ConflictError()
      version = rows[0].updated_at
    },

    async saveReceipt(file: File): Promise<string> {
      const userId = await uid()
      // Storage keys reject many characters (Korean, spaces, some punctuation), so
      // never use the phone's file name — just a unique name plus a safe extension.
      const ext = (file.name.split('.').pop() ?? '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5)
      const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
      const path = `${userId}/${unique}${ext ? '.' + ext : ''}`
      // The stored type comes from the file itself, so give typeless files (some
      // browsers leave HEIC/PDF blank) one from the extension — otherwise the
      // "View receipt" link downloads the file instead of showing it.
      const body = file.type ? file : new Blob([file], { type: TYPE_BY_EXT[ext] ?? 'application/octet-stream' })
      const { error } = await client.storage.from(BUCKET).upload(path, body)
      if (error) throw error
      return path
    },

    async readReceiptUrl(name: string): Promise<string | null> {
      const { data, error } = await client.storage.from(BUCKET).createSignedUrl(name, 3600)
      if (error) return null
      return data?.signedUrl ?? null
    },
  }
}
