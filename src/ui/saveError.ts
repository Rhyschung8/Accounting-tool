import { ConflictError } from '../storage/storage'

export function saveErrorMessage(e: unknown): string {
  if (e instanceof ConflictError) {
    return '다른 기기에서 내용이 바뀌어서 최신 내용을 다시 불러왔어요. 확인한 뒤 다시 저장해 주세요. / ' +
      'This was changed on another device, so we loaded the latest version. Please check and save again.'
  }
  return '저장되지 않았어요. 인터넷 연결을 확인하고 다시 시도해 주세요. / ' +
    'Not saved. Please check your internet connection and try again.'
}
