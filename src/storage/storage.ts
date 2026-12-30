import type { Entry } from '../domain/entry'

export interface Settings {
  hoursPerWeekAtHome: number
  otherIncomePence: number
  textSize: 'normal' | 'large' | 'xlarge'
  largePurchaseThresholdPence: number
  folderChosen: boolean
  lastBackupAt?: string | null
  spouseIsBasicRateTaxpayer: boolean
  /** Set once home-office entries have been rebuilt with weekly→monthly hours conversion. */
  homeOfficeMonthlyFix?: boolean
}

export const DEFAULT_SETTINGS: Settings = {
  hoursPerWeekAtHome: 0,
  otherIncomePence: 0,
  textSize: 'large',
  largePurchaseThresholdPence: 50_000,
  folderChosen: false,
  lastBackupAt: null,
  spouseIsBasicRateTaxpayer: false,
}

export interface AppData {
  entries: Entry[]
  settings: Settings
  learnedMerchants: Record<string, string>
}

export function emptyAppData(): AppData {
  return { entries: [], settings: { ...DEFAULT_SETTINGS }, learnedMerchants: {} }
}

/** Thrown by save() when the stored data was changed elsewhere (another device) since it was loaded. */
export class ConflictError extends Error {
  constructor() {
    super('Data was changed on another device')
    this.name = 'ConflictError'
  }
}

export interface StorageAdapter {
  load(): Promise<AppData>
  save(data: AppData): Promise<void>
  saveReceipt(file: File): Promise<string>
  readReceiptUrl(name: string): Promise<string | null>
}
