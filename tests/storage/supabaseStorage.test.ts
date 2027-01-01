import { describe, it, expect, vi } from 'vitest'
import { createSupabaseStorage } from '../../src/storage/supabaseStorage'
import { emptyAppData, ConflictError } from '../../src/storage/storage'

function mockClient(opts: {
  row?: any
  insertResult?: { data: any; error: any }
  updateRows?: any[]
} = {}) {
  const maybeSingle = vi.fn().mockResolvedValue({ data: opts.row ?? null, error: null })
  const selectEq = vi.fn(() => ({ maybeSingle }))
  const select = vi.fn(() => ({ eq: selectEq }))
  const insertSingle = vi.fn().mockResolvedValue(opts.insertResult ?? { data: { updated_at: 'v-new' }, error: null })
  const insert = vi.fn(() => ({ select: () => ({ single: insertSingle }) }))
  const updateSelect = vi.fn().mockResolvedValue({ data: opts.updateRows ?? [{ updated_at: 'v-new' }], error: null })
  const updateEq2 = vi.fn(() => ({ select: updateSelect }))
  const updateEq1 = vi.fn(() => ({ eq: updateEq2 }))
  const update = vi.fn(() => ({ eq: updateEq1 }))
  const from = vi.fn(() => ({ select, insert, update }))
  const upload = vi.fn().mockResolvedValue({ error: null })
  const createSignedUrl = vi.fn().mockResolvedValue({ data: { signedUrl: 'https://signed/x' }, error: null })
  const storageFrom = vi.fn(() => ({ upload, createSignedUrl }))
  const getUser = vi.fn().mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null })
  return {
    client: { from, storage: { from: storageFrom }, auth: { getUser } } as any,
    insert, update, updateEq1, updateEq2, upload, createSignedUrl, from, storageFrom,
  }
}

describe('SupabaseStorageAdapter', () => {
  it('load returns emptyAppData when the user has no row yet', async () => {
    const { client } = mockClient({ row: null })
    const a = createSupabaseStorage(client)
    expect(await a.load()).toEqual(emptyAppData())
  })
  it('load merges the stored blob over defaults', async () => {
    const { client } = mockClient({ row: { data: { entries: [{ id: '1' }], settings: { hoursPerWeekAtHome: 30 } } } })
    const a = createSupabaseStorage(client)
    const d = await a.load()
    expect(d.entries).toHaveLength(1)
    expect(d.settings.hoursPerWeekAtHome).toBe(30)
    expect(d.settings.textSize).toBe('large') // default preserved
  })
  it('refuses to save before anything has been loaded', async () => {
    const { client, insert, update } = mockClient()
    const a = createSupabaseStorage(client)
    await expect(a.save(emptyAppData())).rejects.toThrow(/before load/)
    expect(insert).not.toHaveBeenCalled()
    expect(update).not.toHaveBeenCalled()
  })
  it('inserts a first row when the user had none', async () => {
    const { client, insert } = mockClient({ row: null })
    const a = createSupabaseStorage(client)
    await a.load()
    await a.save({ ...emptyAppData(), entries: [{ id: 'x' } as any] })
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({ user_id: 'user-1', data: expect.objectContaining({ entries: [{ id: 'x' }] }) }),
    )
  })
  it('updates only if the row is unchanged since it was loaded', async () => {
    const { client, update, updateEq1, updateEq2 } = mockClient({ row: { data: {}, updated_at: 'v1' } })
    const a = createSupabaseStorage(client)
    await a.load()
    await a.save(emptyAppData())
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ data: emptyAppData() }))
    expect(updateEq1).toHaveBeenCalledWith('user_id', 'user-1')
    expect(updateEq2).toHaveBeenCalledWith('updated_at', 'v1')
  })
  it('uses the new version for the next save', async () => {
    const { client, updateEq2 } = mockClient({ row: { data: {}, updated_at: 'v1' } })
    const a = createSupabaseStorage(client)
    await a.load()
    await a.save(emptyAppData())
    await a.save(emptyAppData())
    expect(updateEq2).toHaveBeenLastCalledWith('updated_at', 'v-new')
  })
  it('throws ConflictError when another device saved in between', async () => {
    const { client } = mockClient({ row: { data: {}, updated_at: 'v1' }, updateRows: [] })
    const a = createSupabaseStorage(client)
    await a.load()
    await expect(a.save(emptyAppData())).rejects.toBeInstanceOf(ConflictError)
  })
  it('throws ConflictError when another device created the row first', async () => {
    const { client } = mockClient({ row: null, insertResult: { data: null, error: { code: '23505' } } })
    const a = createSupabaseStorage(client)
    await a.load()
    await expect(a.save(emptyAppData())).rejects.toBeInstanceOf(ConflictError)
  })
  it('saveReceipt uploads under the user folder and returns the path', async () => {
    const { client, upload } = mockClient()
    const a = createSupabaseStorage(client)
    const path = await a.saveReceipt(new File(['x'], 'r.jpg', { type: 'image/jpeg' }))
    expect(path).toMatch(/^user-1\/[a-z0-9-]+\.jpg$/)
    expect(upload).toHaveBeenCalledWith(path, expect.any(File))
  })
  it('saveReceipt never puts the phone file name (Korean, spaces) in the storage key, and types typeless files', async () => {
    const { client, upload } = mockClient()
    const a = createSupabaseStorage(client)
    const path = await a.saveReceipt(new File(['x'], '영수증 사진 (1).HEIC'))
    expect(path).toMatch(/^user-1\/[a-z0-9-]+\.heic$/)
    expect((upload.mock.calls[0] as unknown[])[1]).toHaveProperty('type', 'image/heic')
  })
  it('readReceiptUrl returns a signed url', async () => {
    const { client, createSignedUrl } = mockClient()
    const a = createSupabaseStorage(client)
    expect(await a.readReceiptUrl('user-1/r.jpg')).toBe('https://signed/x')
    expect(createSignedUrl).toHaveBeenCalledWith('user-1/r.jpg', 3600)
  })
})
