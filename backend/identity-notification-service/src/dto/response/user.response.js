/**
 * DTO Response cho User Module
 * Tuân thủ APIs.md lines 1216-1250 & 1495:
 * Tuyệt đối không trả password_hash, plaintext identity document hoặc deletedAt.
 */

/**
 * Format hồ sơ User (GET /api/v1/users/me, GET /api/v1/users/:userId)
 * @param {Object} user - User entity/model
 */
export const toUserProfileResponse = (user) => {
  if (!user) return null;

  // Che giấu số CCCD/Hộ chiếu: chỉ hiển thị trạng thái đã mã hóa hoặc 4 số cuối nếu cần
  const rawDoc = user.identity_document_encrypted || user.identityDocumentEncrypted || user.identityDocument;
  const maskedDoc = rawDoc
    ? (typeof rawDoc === 'string' && rawDoc.length > 4
        ? `******${rawDoc.slice(-4)}`
        : 'encrypted-at-service-boundary')
    : null;

  return {
    id: user.id,
    email: user.email,
    fullName: user.full_name || user.fullName,
    phone: user.phone || null,
    dateOfBirth: user.date_of_birth || user.dateOfBirth || null,
    identityDocument: maskedDoc,
    role: user.role,
    status: user.status,
    emailVerifiedAt: user.email_verified_at || user.emailVerifiedAt || null,
    createdAt: user.created_at || user.createdAt,
    updatedAt: user.updated_at || user.updatedAt
  };
};

/**
 * Format danh sách User kèm phân trang cho Admin (GET /api/v1/users)
 * @param {Object} params
 * @param {Array<Object>} params.users - Danh sách user entities
 * @param {number} params.total - Tổng số records
 * @param {number} params.page - Trang hiện tại
 * @param {number} params.limit - Số item trên một trang
 */
export const toUserListResponse = ({ users = [], total = 0, page = 1, limit = 20 }) => {
  return {
    users: users.map(toUserProfileResponse),
    pagination: {
      page: Number(page),
      limit: Number(limit),
      total: Number(total),
      totalPages: Math.ceil(total / limit) || 1
    }
  };
};
