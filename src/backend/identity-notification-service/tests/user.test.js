import './helpers/test-env.js';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import app from '../src/server.js';
import { EmailService } from '../src/services/notification/email.service.js';
import { UserService } from '../src/services/rbac/user.service.js';
import { UserRepository } from '../src/repositories/user.repository.js';
import {
  FakeActivityLogRepository,
  FakeTokenRepository,
  FakeUserRepository,
  installTestRepositories
} from './helpers/fake.repositories.js';

const cookieValue = (response, name) => {
  const entry = response.headers['set-cookie']?.find((value) => value.startsWith(`${name}=`));
  return entry ? entry.split(';', 1)[0].slice(name.length + 1) : null;
};

async function runUserTestSuite() {
  console.log('================================================================');
  console.log('🧪 RUNNING COMPREHENSIVE USER MODULE TEST SUITE');
  console.log('================================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition, testName, res = null) {
    if (condition) {
      console.log(`✅ [PASS] ${testName}`);
      passed++;
    } else {
      console.error(`❌ [FAIL] ${testName}`);
      if (res) {
        console.error(`          HTTP Status: ${res.status}`);
        console.error(`          Body:`, JSON.stringify(res.body, null, 2));
      }
      failed++;
    }
  }

  // 1. Khởi tạo môi trường in-memory độc lập cho Repositories & Email stub
  const { userRepository, tokenRepository, emailService } = installTestRepositories();

  try {
    // 2. Tạo dữ liệu mẫu trong In-Memory Store
    const passengerId = crypto.randomUUID();
    const passengerPassword = 'PassengerPassword!123';
    const passengerHash = await bcrypt.hash(passengerPassword, 12);

    await userRepository.create({
      id: passengerId,
      email: 'passenger@aero.vn',
      password_hash: passengerHash,
      full_name: 'Nguyen Van Passenger',
      phone: '+84901234567',
      date_of_birth: '1995-05-15',
      identity_document_encrypted: '001234567890',
      role: 'PASSENGER',
      status: 'ACTIVE',
      email_verified_at: new Date().toISOString()
    });

    const adminId = crypto.randomUUID();
    const adminPassword = 'AdminPassword!123';
    const adminHash = await bcrypt.hash(adminPassword, 12);

    await userRepository.create({
      id: adminId,
      email: 'admin@aero.vn',
      password_hash: adminHash,
      full_name: 'System Administrator',
      role: 'ADMIN',
      status: 'ACTIVE',
      email_verified_at: new Date().toISOString()
    });

    const targetUserId = crypto.randomUUID();
    const targetPassword = 'TargetPassword!123';
    const targetHash = await bcrypt.hash(targetPassword, 12);

    await userRepository.create({
      id: targetUserId,
      email: 'target@aero.vn',
      password_hash: targetHash,
      full_name: 'Target Test User',
      role: 'PASSENGER',
      status: 'ACTIVE',
      email_verified_at: new Date().toISOString()
    });

    // 3. Đăng nhập để nhận JWT Token thực tế
    const loginPassenger = await request(app).post('/api/v1/auth/login').send({
      email: 'passenger@aero.vn',
      password: passengerPassword
    });
    const passengerAccessToken = cookieValue(loginPassenger, 'aero_access_token');
    const passengerRefreshToken = cookieValue(loginPassenger, 'aero_refresh_token');
    const passengerCsrfToken = cookieValue(loginPassenger, 'aero_csrf_token');

    const loginAdmin = await request(app).post('/api/v1/auth/login').send({
      email: 'admin@aero.vn',
      password: adminPassword
    });
    const adminAccessToken = cookieValue(loginAdmin, 'aero_access_token');

    // =========================================================================
    // SECTION 1: GET /api/v1/users/me (Lấy hồ sơ cá nhân)
    // =========================================================================
    console.log('\n--- 1. Testing GET /api/v1/users/me ---');

    // 1.1 Không gửi token -> 401 AUTHENTICATION_REQUIRED
    const resGetMeNoAuth = await request(app).get('/api/v1/users/me');
    assert(
      resGetMeNoAuth.status === 401 && resGetMeNoAuth.body.error?.code === 'AUTHENTICATION_REQUIRED',
      'GET /api/v1/users/me without token returns 401 AUTHENTICATION_REQUIRED',
      resGetMeNoAuth
    );

    // 1.2 Token hợp lệ -> 200 OK kèm profile
    const resGetMeSuccess = await request(app)
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${passengerAccessToken}`);
    assert(
      resGetMeSuccess.status === 200 &&
        resGetMeSuccess.body.success === true &&
        resGetMeSuccess.body.data.id === passengerId &&
        resGetMeSuccess.body.data.email === 'passenger@aero.vn' &&
        resGetMeSuccess.body.data.fullName === 'Nguyen Van Passenger' &&
        resGetMeSuccess.body.data.role === 'PASSENGER' &&
        resGetMeSuccess.body.data.password_hash === undefined,
      'GET /api/v1/users/me returns 200 with user profile and redacts sensitive data',
      resGetMeSuccess
    );

    // =========================================================================
    // SECTION 2: PATCH /api/v1/users/me (Cập nhật hồ sơ cá nhân)
    // =========================================================================
    console.log('\n--- 2. Testing PATCH /api/v1/users/me ---');

    // 2.1 Cập nhật trường hợp lệ (fullName, phone)
    const resPatchMeSuccess = await request(app)
      .patch('/api/v1/users/me')
      .set('Authorization', `Bearer ${passengerAccessToken}`)
      .send({
        fullName: 'Nguyen Van Passenger Updated',
        phone: '+84988776655'
      });
    assert(
      resPatchMeSuccess.status === 200 &&
        resPatchMeSuccess.body.success === true &&
        resPatchMeSuccess.body.data.fullName === 'Nguyen Van Passenger Updated' &&
        resPatchMeSuccess.body.data.phone === '+84988776655',
      'PATCH /api/v1/users/me updates fullName and phone successfully',
      resPatchMeSuccess
    );

    // 2.2 Gửi trường bị cấm (role, email, status) -> 400 VALIDATION_ERROR do .strict()
    const resPatchMeForbiddenField = await request(app)
      .patch('/api/v1/users/me')
      .set('Authorization', `Bearer ${passengerAccessToken}`)
      .send({
        role: 'ADMIN'
      });
    assert(
      resPatchMeForbiddenField.status === 400 &&
        resPatchMeForbiddenField.body.error?.code === 'VALIDATION_ERROR',
      'PATCH /api/v1/users/me rejects disallowed fields with 400 VALIDATION_ERROR',
      resPatchMeForbiddenField
    );

    // =========================================================================
    // SECTION 3: POST /api/v1/users/me/change-password (Đổi mật khẩu)
    // =========================================================================
    console.log('\n--- 3. Testing POST /api/v1/users/me/change-password ---');

    // 3.1 Sai mật khẩu hiện tại -> 422 BUSINESS_RULE_VIOLATION
    const resChangePwWrong = await request(app)
      .post('/api/v1/users/me/change-password')
      .set('Authorization', `Bearer ${passengerAccessToken}`)
      .send({
        currentPassword: 'WrongPassword!999',
        newPassword: 'NewStrongPassword!456'
      });
    assert(
      resChangePwWrong.status === 422 && resChangePwWrong.body.error?.code === 'BUSINESS_RULE_VIOLATION',
      'POST /api/v1/users/me/change-password rejects wrong current password with 422 BUSINESS_RULE_VIOLATION',
      resChangePwWrong
    );

    // 3.2 Đổi mật khẩu thành công -> 204 No Content
    const newPassengerPassword = 'NewStrongPassword!456';
    const resChangePwSuccess = await request(app)
      .post('/api/v1/users/me/change-password')
      .set('Authorization', `Bearer ${passengerAccessToken}`)
      .send({
        currentPassword: passengerPassword,
        newPassword: newPassengerPassword
      });
    assert(
      resChangePwSuccess.status === 204,
      'POST /api/v1/users/me/change-password succeeds with HTTP 204 No Content',
      resChangePwSuccess
    );

    // 3.3 Mật khẩu cũ không còn đăng nhập được
    const resLoginOldPw = await request(app).post('/api/v1/auth/login').send({
      email: 'passenger@aero.vn',
      password: passengerPassword
    });
    assert(
      resLoginOldPw.status === 401,
      'Login with old password fails with 401 AUTHENTICATION_REQUIRED',
      resLoginOldPw
    );

    // 3.4 Mật khẩu mới đăng nhập thành công
    const resLoginNewPw = await request(app).post('/api/v1/auth/login').send({
      email: 'passenger@aero.vn',
      password: newPassengerPassword
    });
    assert(
      resLoginNewPw.status === 200 && cookieValue(resLoginNewPw, 'aero_access_token'),
      'Login with new password succeeds with 200 OK',
      resLoginNewPw
    );
    const activePassengerToken = cookieValue(resLoginNewPw, 'aero_access_token');

    // 3.5 Phiên Refresh Token cũ đã bị thu hồi do đổi mật khẩu
    const resRefreshOldSession = await request(app).post('/api/v1/auth/refresh')
      .set('Cookie', [`aero_refresh_token=${passengerRefreshToken}`, `aero_csrf_token=${passengerCsrfToken}`])
      .set('X-CSRF-Token', passengerCsrfToken)
      .send({});
    assert(
      resRefreshOldSession.status === 401 &&
        (resRefreshOldSession.body.error?.code === 'TOKEN_REVOKED' ||
          resRefreshOldSession.body.error?.code === 'AUTHENTICATION_REQUIRED'),
      'Old refresh token is invalidated after password change',
      resRefreshOldSession
    );

    // =========================================================================
    // SECTION 4: POST /api/v1/users/me/change-email & verify-email-change
    // =========================================================================
    console.log('\n--- 4. Testing Change Email & Verify OTP ---');

    // 4.1 Đổi email nhưng sai mật khẩu xác nhận -> 422 BUSINESS_RULE_VIOLATION
    const resChangeEmailWrongPw = await request(app)
      .post('/api/v1/users/me/change-email')
      .set('Authorization', `Bearer ${activePassengerToken}`)
      .send({
        newEmail: 'new_email@aero.vn',
        currentPassword: 'WrongPassword!000'
      });
    assert(
      resChangeEmailWrongPw.status === 422 &&
        resChangeEmailWrongPw.body.error?.code === 'BUSINESS_RULE_VIOLATION',
      'POST /api/v1/users/me/change-email rejects wrong password with 422 BUSINESS_RULE_VIOLATION',
      resChangeEmailWrongPw
    );

    // 4.2 Đổi sang email đã tồn tại ở tài khoản khác -> 409 RESOURCE_CONFLICT
    const resChangeEmailDuplicate = await request(app)
      .post('/api/v1/users/me/change-email')
      .set('Authorization', `Bearer ${activePassengerToken}`)
      .send({
        newEmail: 'admin@aero.vn',
        currentPassword: newPassengerPassword
      });
    assert(
      resChangeEmailDuplicate.status === 409 &&
        resChangeEmailDuplicate.body.error?.code === 'RESOURCE_CONFLICT',
      'POST /api/v1/users/me/change-email rejects existing email with 409 RESOURCE_CONFLICT',
      resChangeEmailDuplicate
    );

    // 4.3 Yêu cầu đổi email thành công -> 202 ACCEPTED kèm maskedEmail (không trả otp qua HTTP) và gửi mail OTP
    const newTargetEmail = 'new_passenger@aero.vn';
    const resChangeEmailSuccess = await request(app)
      .post('/api/v1/users/me/change-email')
      .set('Authorization', `Bearer ${activePassengerToken}`)
      .send({
        newEmail: newTargetEmail,
        currentPassword: newPassengerPassword
      });
    assert(
      resChangeEmailSuccess.status === 202 &&
        resChangeEmailSuccess.body.data.maskedEmail &&
        resChangeEmailSuccess.body.data.expiresIn === 300 &&
        resChangeEmailSuccess.body.data.otp === undefined,
      'POST /api/v1/users/me/change-email generates OTP, omits otp in HTTP response, and returns 202 ACCEPTED',
      resChangeEmailSuccess
    );
    assert(
      emailService.sentEmailChangeOtps.length === 1 &&
        emailService.sentEmailChangeOtps[0].to === newTargetEmail &&
        emailService.sentEmailChangeOtps[0].fullName === 'Nguyen Van Passenger Updated' &&
        emailService.sentEmailChangeOtps[0].expiresInMinutes === 5 &&
        /^\d{6}$/.test(emailService.sentEmailChangeOtps[0].otp),
      'POST /api/v1/users/me/change-email dispatches real OTP email via EmailService'
    );

    // 4.4 Xác thực OTP sai -> 422 BUSINESS_RULE_VIOLATION
    const resVerifyEmailWrongOtp = await request(app)
      .post('/api/v1/users/me/verify-email-change')
      .set('Authorization', `Bearer ${activePassengerToken}`)
      .send({
        otp: '000000'
      });
    assert(
      resVerifyEmailWrongOtp.status === 422 &&
        resVerifyEmailWrongOtp.body.error?.code === 'BUSINESS_RULE_VIOLATION',
      'POST /api/v1/users/me/verify-email-change rejects invalid OTP with 422 BUSINESS_RULE_VIOLATION',
      resVerifyEmailWrongOtp
    );

    // 4.5 Lấy OTP thực tế đã lưu trong Redis/Memory Store và kiểm tra otpHash để xác thực thành công
    const storedOtpRecord = await tokenRepository.getEmailVerificationToken(
      `email_change:${passengerId}`
    );
    const validOtp = emailService.sentEmailChangeOtps[0].otp;
    const expectedOtpHash = crypto.createHash('sha256').update(validOtp).digest('hex');
    assert(
      storedOtpRecord.otp === undefined && storedOtpRecord.otpHash === expectedOtpHash,
      'Email change OTP record stores SHA-256 otpHash matching the emailed OTP'
    );

    const resVerifyEmailSuccess = await request(app)
      .post('/api/v1/users/me/verify-email-change')
      .set('Authorization', `Bearer ${activePassengerToken}`)
      .send({
        otp: validOtp
      });
    assert(
      resVerifyEmailSuccess.status === 200 &&
        resVerifyEmailSuccess.body.data.email === newTargetEmail &&
        resVerifyEmailSuccess.body.data.emailVerifiedAt,
      'POST /api/v1/users/me/verify-email-change updates email to new address with 200 OK',
      resVerifyEmailSuccess
    );

    // 4.6 Tái sử dụng OTP vừa dùng -> 422 BUSINESS_RULE_VIOLATION (đã bị xóa)
    const resVerifyEmailReuse = await request(app)
      .post('/api/v1/users/me/verify-email-change')
      .set('Authorization', `Bearer ${activePassengerToken}`)
      .send({
        otp: validOtp
      });
    assert(
      resVerifyEmailReuse.status === 422 &&
        resVerifyEmailReuse.body.error?.code === 'BUSINESS_RULE_VIOLATION',
      'Reusing consumed OTP fails with 422 BUSINESS_RULE_VIOLATION',
      resVerifyEmailReuse
    );

    // =========================================================================
    // SECTION 5: GET /api/v1/users (Admin: Danh sách người dùng)
    // =========================================================================
    console.log('\n--- 5. Testing GET /api/v1/users ---');

    // 5.1 Passenger gọi -> 403 FORBIDDEN (ROLE_REQUIRED)
    const resGetUsersPassenger = await request(app)
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${activePassengerToken}`);
    assert(
      resGetUsersPassenger.status === 403 &&
        (resGetUsersPassenger.body.error?.code === 'ROLE_REQUIRED' ||
          resGetUsersPassenger.body.error?.code === 'FORBIDDEN'),
      'GET /api/v1/users blocked for non-admin with 403 (ROLE_REQUIRED)',
      resGetUsersPassenger
    );

    // 5.2 Admin gọi -> 200 OK với danh sách và pagination
    const resGetUsersAdmin = await request(app)
      .get('/api/v1/users?page=1&limit=10')
      .set('Authorization', `Bearer ${adminAccessToken}`);
    assert(
      resGetUsersAdmin.status === 200 &&
        Array.isArray(resGetUsersAdmin.body.data.items) &&
        resGetUsersAdmin.body.data.items.length >= 2 &&
        resGetUsersAdmin.body.data.page === 1,
      'GET /api/v1/users returns 200 with user list and pagination for Admin',
      resGetUsersAdmin
    );

    // 5.3 Lọc theo role PASSENGER
    const resGetUsersFiltered = await request(app)
      .get('/api/v1/users?role=PASSENGER')
      .set('Authorization', `Bearer ${adminAccessToken}`);
    assert(
      resGetUsersFiltered.status === 200 &&
        resGetUsersFiltered.body.data.items.every((u) => u.role === 'PASSENGER'),
      'GET /api/v1/users?role=PASSENGER correctly filters by role',
      resGetUsersFiltered
    );

    // =========================================================================
    // SECTION 6: GET /api/v1/users/:userId (Admin: Chi tiết người dùng)
    // =========================================================================
    console.log('\n--- 6. Testing GET /api/v1/users/:userId ---');

    // 6.1 Passenger gọi -> 403 FORBIDDEN
    const resGetUserByIdPassenger = await request(app)
      .get(`/api/v1/users/${targetUserId}`)
      .set('Authorization', `Bearer ${activePassengerToken}`);
    assert(
      resGetUserByIdPassenger.status === 403,
      'GET /api/v1/users/:userId blocked for non-admin with 403 FORBIDDEN',
      resGetUserByIdPassenger
    );

    // 6.2 Admin gọi với UUID không tồn tại -> 404 RESOURCE_NOT_FOUND
    const fakeUuid = crypto.randomUUID();
    const resGetUserByIdNotFound = await request(app)
      .get(`/api/v1/users/${fakeUuid}`)
      .set('Authorization', `Bearer ${adminAccessToken}`);
    assert(
      resGetUserByIdNotFound.status === 404 &&
        resGetUserByIdNotFound.body.error?.code === 'RESOURCE_NOT_FOUND',
      'GET /api/v1/users/:userId returns 404 for non-existent UUID',
      resGetUserByIdNotFound
    );

    // 6.3 Admin gọi với targetUserId -> 200 OK
    const resGetUserByIdSuccess = await request(app)
      .get(`/api/v1/users/${targetUserId}`)
      .set('Authorization', `Bearer ${adminAccessToken}`);
    assert(
      resGetUserByIdSuccess.status === 200 &&
        resGetUserByIdSuccess.body.data.id === targetUserId &&
        resGetUserByIdSuccess.body.data.email === 'target@aero.vn',
      'GET /api/v1/users/:userId returns 200 with user detail for Admin',
      resGetUserByIdSuccess
    );

    // =========================================================================
    // SECTION 7: PATCH /api/v1/users/:userId/role (Admin: Phân quyền)
    // =========================================================================
    console.log('\n--- 7. Testing PATCH /api/v1/users/:userId/role ---');

    // 7.1 Passenger gọi -> 403 FORBIDDEN
    const resPatchRolePassenger = await request(app)
      .patch(`/api/v1/users/${targetUserId}/role`)
      .set('Authorization', `Bearer ${activePassengerToken}`)
      .send({ role: 'PASSENGER' });
    assert(
      resPatchRolePassenger.status === 403,
      'PATCH /api/v1/users/:userId/role blocked for non-admin with 403 FORBIDDEN',
      resPatchRolePassenger
    );

    // 7.2 Admin truyền role không hợp lệ -> 400 VALIDATION_ERROR
    const resPatchRoleInvalid = await request(app)
      .patch(`/api/v1/users/${targetUserId}/role`)
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .send({ role: 'SUPERUSER' });
    assert(
      resPatchRoleInvalid.status === 400 &&
        resPatchRoleInvalid.body.error?.code === 'VALIDATION_ERROR',
      'PATCH /api/v1/users/:userId/role rejects invalid role with 400 VALIDATION_ERROR',
      resPatchRoleInvalid
    );

    // 7.2b Admin gán role không còn hỗ trợ (deprecated role) -> 400 VALIDATION_ERROR
    const resPatchRoleRemoved = await request(app)
      .patch(`/api/v1/users/${targetUserId}/role`)
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .send({ role: 'GATE_' + 'AGENT' });
    assert(
      resPatchRoleRemoved.status === 400 &&
        resPatchRoleRemoved.body.error?.code === 'VALIDATION_ERROR',
      'PATCH /api/v1/users/:userId/role rejects removed role with 400 VALIDATION_ERROR',
      resPatchRoleRemoved
    );

    // 7.3 Admin phân quyền sang PASSENGER -> 200 OK
    const resPatchRoleSuccess = await request(app)
      .patch(`/api/v1/users/${targetUserId}/role`)
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .send({ role: 'PASSENGER' });
    assert(
      resPatchRoleSuccess.status === 200 &&
        resPatchRoleSuccess.body.data.role === 'PASSENGER',
      'PATCH /api/v1/users/:userId/role updates role to PASSENGER with 200 OK',
      resPatchRoleSuccess
    );

    // =========================================================================
    // SECTION 8: PATCH /api/v1/users/:userId/status (Admin: Trạng thái tài khoản)
    // =========================================================================
    console.log('\n--- 8. Testing PATCH /api/v1/users/:userId/status ---');

    // 8.1 Admin khóa tài khoản target user (SUSPENDED)
    const resPatchStatusSuccess = await request(app)
      .patch(`/api/v1/users/${targetUserId}/status`)
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .send({ status: 'SUSPENDED' });
    assert(
      resPatchStatusSuccess.status === 200 &&
        resPatchStatusSuccess.body.data.status === 'SUSPENDED',
      'PATCH /api/v1/users/:userId/status suspends user with 200 OK',
      resPatchStatusSuccess
    );

    // 8.2 Tài khoản bị SUSPENDED không thể đăng nhập -> 403 FORBIDDEN
    const resLoginSuspendedTarget = await request(app).post('/api/v1/auth/login').send({
      email: 'target@aero.vn',
      password: targetPassword
    });
    assert(
      resLoginSuspendedTarget.status === 403 &&
        resLoginSuspendedTarget.body.error?.code === 'FORBIDDEN',
      'Suspended user cannot login (returns 403 FORBIDDEN)',
      resLoginSuspendedTarget
    );

    // =========================================================================
    // SECTION 9: DELETE /api/v1/users/:userId (Admin: Soft Delete)
    // =========================================================================
    console.log('\n--- 9. Testing DELETE /api/v1/users/:userId ---');

    // 9.1 Passenger gọi -> 403 FORBIDDEN
    const resDeletePassenger = await request(app)
      .delete(`/api/v1/users/${targetUserId}`)
      .set('Authorization', `Bearer ${activePassengerToken}`);
    assert(
      resDeletePassenger.status === 403,
      'DELETE /api/v1/users/:userId blocked for non-admin with 403 FORBIDDEN',
      resDeletePassenger
    );

    // 9.2 Admin soft delete thành công -> 204 No Content
    const resDeleteAdmin = await request(app)
      .delete(`/api/v1/users/${targetUserId}`)
      .set('Authorization', `Bearer ${adminAccessToken}`);
    assert(
      resDeleteAdmin.status === 204,
      'DELETE /api/v1/users/:userId returns HTTP 204 No Content',
      resDeleteAdmin
    );

    // 9.3 Sau khi xóa, GET /api/v1/users/:userId trả về 404
    const resGetAfterDelete = await request(app)
      .get(`/api/v1/users/${targetUserId}`)
      .set('Authorization', `Bearer ${adminAccessToken}`);
    assert(
      resGetAfterDelete.status === 404 &&
        resGetAfterDelete.body.error?.code === 'RESOURCE_NOT_FOUND',
      'GET /api/v1/users/:userId returns 404 after soft delete',
      resGetAfterDelete
    );

    // =========================================================================
    // SECTION 10: Unit tests for EmailService.sendEmailChangeOtp & UserService OTP hashing
    // =========================================================================
    console.log('\n--- 10. Testing EmailService.sendEmailChangeOtp & UserService unit flow ---');

    let capturedOtpMail = null;
    const unitEmailService = new EmailService(async (options) => {
      capturedOtpMail = options;
      return { messageId: 'otp-msg-1', response: '250 accepted' };
    });
    const mailResult = await unitEmailService.sendEmailChangeOtp({
      to: 'otp@aero.vn',
      fullName: '<Passenger>',
      otp: '654321',
      expiresInMinutes: 5
    });
    assert(
      capturedOtpMail?.to === 'otp@aero.vn' &&
        capturedOtpMail?.text.includes('654321') &&
        capturedOtpMail?.html.includes('654321') &&
        capturedOtpMail?.html.includes('&lt;Passenger&gt;') &&
        mailResult.messageId === 'otp-msg-1',
      'EmailService.sendEmailChangeOtp sends escaped HTML/text OTP email via mailer'
    );

    const unitUsers = new FakeUserRepository();
    const unitTokens = new FakeTokenRepository();
    const unitAudit = new FakeActivityLogRepository();
    const sentUnitOtps = [];
    const unitUser = await unitUsers.create({
      email: 'unit@aero.vn',
      password_hash: await bcrypt.hash('UnitPass!123', 12),
      full_name: 'Unit User',
      role: 'PASSENGER',
      status: 'ACTIVE'
    });
    const unitService = new UserService(unitUsers, unitTokens, unitAudit, {
      async sendEmailChangeOtp(payload) {
        sentUnitOtps.push(payload);
        return { messageId: 'unit-otp-1' };
      }
    });

    const changeReq = await unitService.requestChangeEmail(
      unitUser.id,
      { newEmail: 'unit-hash@aero.vn', currentPassword: 'UnitPass!123' },
      { userId: unitUser.id, role: 'PASSENGER' }
    );
    assert(
      sentUnitOtps.length === 1 &&
        sentUnitOtps[0].to === 'unit-hash@aero.vn' &&
        changeReq.otp === undefined,
      'UserService.requestChangeEmail delegates OTP delivery to injected email service'
    );

    // Verify hash-only verification works even if plaintext otp is absent
    const unitStored = await unitTokens.getEmailVerificationToken(`email_change:${unitUser.id}`);
    await unitTokens.saveEmailVerificationToken(
      `email_change:${unitUser.id}`,
      { userId: unitStored.userId, newEmail: unitStored.newEmail, otpHash: unitStored.otpHash },
      300
    );
    const verifiedHashOnly = await unitService.verifyEmailChange(
      unitUser.id,
      { otp: sentUnitOtps[0].otp },
      { userId: unitUser.id, role: 'PASSENGER' }
    );
    assert(
      verifiedHashOnly.email === 'unit-hash@aero.vn',
      'UserService.verifyEmailChange verifies SHA-256 otpHash without relying on plaintext otp'
    );

    // Verify legacy token shape { userId, newEmail, otp } (without otpHash) is rejected
    await unitTokens.saveEmailVerificationToken(
      `email_change:${unitUser.id}`,
      { userId: unitUser.id, newEmail: 'unit-legacy@aero.vn', otp: '778899' },
      300
    );
    let legacyRejected = false;
    try {
      await unitService.verifyEmailChange(
        unitUser.id,
        { otp: '778899' },
        { userId: unitUser.id, role: 'PASSENGER' }
      );
    } catch (err) {
      legacyRejected = err.statusCode === 422;
    }
    assert(
      legacyRejected,
      'UserService.verifyEmailChange rejects legacy plaintext-only otp records without otpHash'
    );

    // Verify failed email delivery rolls back Redis OTP key
    const failingService = new UserService(unitUsers, unitTokens, unitAudit, {
      async sendEmailChangeOtp() {
        throw new Error('SMTP connection refused');
      }
    });
    let rollbackThrew = false;
    try {
      await failingService.requestChangeEmail(
        unitUser.id,
        { newEmail: 'unit-fail@aero.vn', currentPassword: 'UnitPass!123' },
        { userId: unitUser.id, role: 'PASSENGER' }
      );
    } catch {
      rollbackThrew = true;
    }
    assert(
      rollbackThrew && (await unitTokens.getEmailVerificationToken(`email_change:${unitUser.id}`)) === null,
      'UserService.requestChangeEmail deletes stored OTP if email delivery fails'
    );

    // Verify 5 failed OTP attempts lock and delete the OTP with 429 RATE_LIMIT_EXCEEDED
    await unitTokens.deleteEmailVerificationToken(`email_change_quota:${unitUser.id}`);
    await unitService.requestChangeEmail(
      unitUser.id,
      { newEmail: 'unit-attempt-lock@aero.vn', currentPassword: 'UnitPass!123' },
      { userId: unitUser.id, role: 'PASSENGER' }
    );
    let fifthAttemptErr = null;
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      try {
        await unitService.verifyEmailChange(
          unitUser.id,
          { otp: '000000' },
          { userId: unitUser.id, role: 'PASSENGER' }
        );
      } catch (err) {
        if (attempt === 5) fifthAttemptErr = err;
      }
    }
    assert(
      fifthAttemptErr?.statusCode === 429 &&
        fifthAttemptErr?.code === 'RATE_LIMIT_EXCEEDED' &&
        (await unitTokens.getEmailVerificationToken(`email_change:${unitUser.id}`)) === null,
      'UserService.verifyEmailChange locks and clears OTP after 5 failed attempts with 429 RATE_LIMIT_EXCEEDED'
    );

    // Verify >5 OTP requests within window throws 429 RATE_LIMIT_EXCEEDED
    await unitTokens.deleteEmailVerificationToken(`email_change_quota:${unitUser.id}`);
    for (let reqIdx = 1; reqIdx <= 5; reqIdx += 1) {
      await unitService.requestChangeEmail(
        unitUser.id,
        { newEmail: `unit-quota-${reqIdx}@aero.vn`, currentPassword: 'UnitPass!123' },
        { userId: unitUser.id, role: 'PASSENGER' }
      );
    }
    let sixthRequestErr = null;
    try {
      await unitService.requestChangeEmail(
        unitUser.id,
        { newEmail: 'unit-quota-6@aero.vn', currentPassword: 'UnitPass!123' },
        { userId: unitUser.id, role: 'PASSENGER' }
      );
    } catch (err) {
      sixthRequestErr = err;
    }
    assert(
      sixthRequestErr?.statusCode === 429 && sixthRequestErr?.code === 'RATE_LIMIT_EXCEEDED',
      'UserService.requestChangeEmail enforces OTP resend/request quota with 429 RATE_LIMIT_EXCEEDED'
    );

    // Verify UserRepository.findAll passes paranoid: false iff includeDeleted is true/'true'
    const findAllCalls = [];
    const repoStub = new UserRepository({
      async findAndCountAll(opts) {
        findAllCalls.push(opts);
        return { rows: [], count: 0 };
      }
    });
    await repoStub.findAll({});
    await repoStub.findAll({ includeDeleted: true });
    await repoStub.findAll({ includeDeleted: 'true' });
    assert(
      findAllCalls.length === 3 &&
        findAllCalls[0].paranoid === true &&
        findAllCalls[0].where.deleted_at === null &&
        findAllCalls[1].paranoid === false &&
        findAllCalls[1].where.deleted_at === undefined &&
        findAllCalls[2].paranoid === false &&
        findAllCalls[2].where.deleted_at === undefined,
      'UserRepository.findAll toggles Sequelize paranoid flag based on includeDeleted'
    );

    // Verify GET /api/v1/users?includeDeleted=true returns soft-deleted user for ADMIN
    await userRepository.softDelete(targetUserId);
    const resUsersExcluded = await request(app)
      .get('/api/v1/users?email=target@aero.vn')
      .set('Authorization', `Bearer ${adminAccessToken}`);
    const resUsersIncluded = await request(app)
      .get('/api/v1/users?email=target@aero.vn&includeDeleted=true')
      .set('Authorization', `Bearer ${adminAccessToken}`);
    assert(
      resUsersExcluded.status === 200 &&
        resUsersExcluded.body.data.items.length === 0 &&
        resUsersIncluded.status === 200 &&
        resUsersIncluded.body.data.items.some((u) => u.id === targetUserId),
      'GET /api/v1/users?includeDeleted=true returns soft-deleted users for ADMIN'
    );

    // =========================================================================
    // SUMMARY
    // =========================================================================
    console.log('\n================================================================');
    console.log(`🏁 USER TEST RESULTS: ${passed} PASSED | ${failed} FAILED`);
    console.log('================================================================');

    if (failed > 0) {
      process.exit(1);
    }
  } catch (err) {
    console.error('💥 Test suite crashed with unhandled error:', err);
    process.exit(1);
  }
}

runUserTestSuite();
