import request from 'supertest';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import app from '../src/server.js';
import { userRepository } from '../src/repositories/user.repository.js';
import { tokenRepository } from '../src/repositories/token.repository.js';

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

  // 1. Khởi tạo môi trường in-memory độc lập cho Repositories
  userRepository.setUseMemory(true);
  tokenRepository.setUseMemory(true);
  userRepository.clearMemory();
  tokenRepository.clearMemory();

  try {
    // 2. Tạo dữ liệu mẫu trong In-Memory Store
    const passengerId = crypto.randomUUID();
    const passengerPassword = 'PassengerPassword!123';
    const passengerHash = await bcrypt.hash(passengerPassword, 10);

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
    const adminHash = await bcrypt.hash(adminPassword, 10);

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
    const targetHash = await bcrypt.hash(targetPassword, 10);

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
    const passengerAccessToken = loginPassenger.body.data.accessToken;
    const passengerRefreshToken = loginPassenger.body.data.refreshToken;

    const loginAdmin = await request(app).post('/api/v1/auth/login').send({
      email: 'admin@aero.vn',
      password: adminPassword
    });
    const adminAccessToken = loginAdmin.body.data.accessToken;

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

    // 3.1 Sai mật khẩu hiện tại -> 400 VALIDATION_ERROR
    const resChangePwWrong = await request(app)
      .post('/api/v1/users/me/change-password')
      .set('Authorization', `Bearer ${passengerAccessToken}`)
      .send({
        currentPassword: 'WrongPassword!999',
        newPassword: 'NewStrongPassword!456'
      });
    assert(
      resChangePwWrong.status === 400 && resChangePwWrong.body.error?.code === 'VALIDATION_ERROR',
      'POST /api/v1/users/me/change-password rejects wrong current password with 400',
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
      resLoginNewPw.status === 200 && resLoginNewPw.body.data.accessToken,
      'Login with new password succeeds with 200 OK',
      resLoginNewPw
    );
    const activePassengerToken = resLoginNewPw.body.data.accessToken;

    // 3.5 Phiên Refresh Token cũ đã bị thu hồi do đổi mật khẩu
    const resRefreshOldSession = await request(app).post('/api/v1/auth/refresh').send({
      refreshToken: passengerRefreshToken
    });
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

    // 4.1 Đổi email nhưng sai mật khẩu xác nhận -> 401
    const resChangeEmailWrongPw = await request(app)
      .post('/api/v1/users/me/change-email')
      .set('Authorization', `Bearer ${activePassengerToken}`)
      .send({
        newEmail: 'new_email@aero.vn',
        currentPassword: 'WrongPassword!000'
      });
    assert(
      resChangeEmailWrongPw.status === 401,
      'POST /api/v1/users/me/change-email rejects wrong password with 401',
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

    // 4.3 Yêu cầu đổi email thành công -> 202 ACCEPTED kèm maskedEmail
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
        resChangeEmailSuccess.body.data.expiresIn === 300,
      'POST /api/v1/users/me/change-email generates OTP and returns 202 ACCEPTED with masked email',
      resChangeEmailSuccess
    );

    // 4.4 Xác thực OTP sai -> 400 VALIDATION_ERROR
    const resVerifyEmailWrongOtp = await request(app)
      .post('/api/v1/users/me/verify-email-change')
      .set('Authorization', `Bearer ${activePassengerToken}`)
      .send({
        otp: '000000'
      });
    assert(
      resVerifyEmailWrongOtp.status === 400 &&
        resVerifyEmailWrongOtp.body.error?.code === 'VALIDATION_ERROR',
      'POST /api/v1/users/me/verify-email-change rejects invalid OTP with 400',
      resVerifyEmailWrongOtp
    );

    // 4.5 Lấy OTP thực tế đã lưu trong Redis/Memory Store để xác thực thành công
    const storedOtpRecord = await tokenRepository.getEmailVerificationToken(
      `email_change:${passengerId}`
    );
    const validOtp = storedOtpRecord.otp;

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

    // 4.6 Tái sử dụng OTP vừa dùng -> 400 (đã bị xóa)
    const resVerifyEmailReuse = await request(app)
      .post('/api/v1/users/me/verify-email-change')
      .set('Authorization', `Bearer ${activePassengerToken}`)
      .send({
        otp: validOtp
      });
    assert(
      resVerifyEmailReuse.status === 400,
      'Reusing consumed OTP fails with 400 VALIDATION_ERROR',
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
        Array.isArray(resGetUsersAdmin.body.data.users) &&
        resGetUsersAdmin.body.data.users.length >= 2 &&
        resGetUsersAdmin.body.data.pagination.page === 1,
      'GET /api/v1/users returns 200 with user list and pagination for Admin',
      resGetUsersAdmin
    );

    // 5.3 Lọc theo role PASSENGER
    const resGetUsersFiltered = await request(app)
      .get('/api/v1/users?role=PASSENGER')
      .set('Authorization', `Bearer ${adminAccessToken}`);
    assert(
      resGetUsersFiltered.status === 200 &&
        resGetUsersFiltered.body.data.users.every((u) => u.role === 'PASSENGER'),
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
      .send({ role: 'GATE_AGENT' });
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

    // 7.3 Admin phân quyền sang GATE_AGENT -> 200 OK
    const resPatchRoleSuccess = await request(app)
      .patch(`/api/v1/users/${targetUserId}/role`)
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .send({ role: 'GATE_AGENT' });
    assert(
      resPatchRoleSuccess.status === 200 &&
        resPatchRoleSuccess.body.data.role === 'GATE_AGENT',
      'PATCH /api/v1/users/:userId/role updates role to GATE_AGENT with 200 OK',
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
