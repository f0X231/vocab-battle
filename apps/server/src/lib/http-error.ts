/**
 * Error ที่ตั้งใจส่งกลับ client — ข้อความถูกเปิดเผยตามจริง
 * error อื่นที่ไม่ใช่ HttpError และเป็น 5xx จะถูกซ่อนข้อความใน error handler
 */
export class HttpError extends Error {
  constructor(
    readonly statusCode: number,
    /** รหัส error แบบ machine-readable เช่น UNAUTHORIZED, NOT_FOUND */
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export const unauthorized = (message = 'Authentication required') => new HttpError(401, 'UNAUTHORIZED', message);
export const notFound = (message = 'Not found') => new HttpError(404, 'NOT_FOUND', message);
