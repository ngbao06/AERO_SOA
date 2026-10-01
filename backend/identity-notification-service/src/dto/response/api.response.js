/**
 * REST API Standard Response Envelope
 * Tuân thủ quy định chuẩn Response Envelope tại Section 7.1 trong AI_RULES.md
 */

export class ApiResponse {
  /**
   * Trả về HTTP Response thành công
   * @param {import('express').Response} res
   * @param {Object} options
   * @param {*} [options.data=null] - Dữ liệu trả về (đã qua format DTO Response)
   * @param {string} [options.message='Success'] - Thông báo thành công
   * @param {number} [options.statusCode=200] - Mã trạng thái HTTP (200, 201, 204)
   * @param {string|null} [options.requestId=null] - Correlation/Request ID
   */
  static success(res, { data = null, message = 'Success', statusCode = 200, requestId = null } = {}) {
    const correlationId = requestId || res.req?.headers?.['x-request-id'] || res.req?.id || null;

    if (statusCode === 204) {
      return res.status(204).send();
    }

    return res.status(statusCode).json({
      success: true,
      message,
      data,
      error: null,
      timestamp: new Date().toISOString(),
      requestId: correlationId
    });
  }

  /**
   * Trả về HTTP Response lỗi
   * @param {import('express').Response} res
   * @param {Object} options
   * @param {string} [options.message='Internal Server Error'] - Thông điệp lỗi
   * @param {number} [options.statusCode=500] - HTTP Status code (400, 401, 403, 404, 409, 500)
   * @param {string} [options.code='INTERNAL_SERVER_ERROR'] - Mã lỗi nghiệp vụ
   * @param {Array<Object>} [options.details=[]] - Chi tiết lỗi (field, issue)
   * @param {string|null} [options.requestId=null] - Correlation/Request ID
   */
  static error(res, {
    message = 'Internal Server Error',
    statusCode = 500,
    code = 'INTERNAL_SERVER_ERROR',
    details = [],
    requestId = null
  } = {}) {
    const correlationId = requestId || res.req?.headers?.['x-request-id'] || res.req?.id || null;

    return res.status(statusCode).json({
      success: false,
      message,
      data: null,
      error: {
        code,
        details
      },
      timestamp: new Date().toISOString(),
      requestId: correlationId
    });
  }
}
