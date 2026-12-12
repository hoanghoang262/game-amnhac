import { ApiCallError, type ApiErrorCode } from '@vonhac/contracts'
import { NETWORK_ERROR_MESSAGE } from './http'

export const isNetworkError = (e: unknown): boolean =>
  e instanceof ApiCallError && e.code === 'internal' && e.message === NETWORK_ERROR_MESSAGE

export const errorCode = (e: unknown): ApiErrorCode =>
  e instanceof ApiCallError ? e.code : 'internal'

/** Friendly Vietnamese sentence for the teacher screens (the API message is for developers). */
export function teacherMessage(e: unknown, about: 'class' | 'student' | 'other' = 'other'): string {
  if (isNetworkError(e)) return 'Chưa kết nối được mạng. Cô kiểm tra mạng rồi thử lại nhé.'
  switch (errorCode(e)) {
    case 'invalid-request':
      return 'Thông tin chưa hợp lệ. Cô kiểm tra lại giúp em.'
    case 'conflict':
      if (about === 'class') return 'Cô đã có quá nhiều lớp. Cô xoá bớt lớp cũ rồi thêm lại nhé.'
      if (about === 'student') return 'Tên này đã có trong lớp. Cô chọn tên khác nhé.'
      return 'Việc này đang bị trùng hoặc vướng. Cô tải lại trang rồi thử lại nhé.'
    case 'not-found':
      return 'Không tìm thấy. Có thể đã bị xoá ở nơi khác.'
    case 'unauthenticated':
    case 'forbidden':
      return 'Phiên đăng nhập hết hạn. Cô tải lại trang để đăng nhập lại.'
    case 'class-full':
      return 'Lớp đã đủ 42 học sinh.'
    case 'rate-limited':
      return 'Thao tác nhanh quá, cô đợi một chút rồi thử lại.'
    default:
      return 'Có lỗi xảy ra. Cô thử lại sau nhé.'
  }
}
