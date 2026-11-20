import './helpers/test-env.js';
import request from 'supertest';
import app from '../src/server.js';
import { authService } from '../src/services/auth/auth.service.js';
import { GoogleOAuthService } from '../src/services/auth/google-oauth.service.js';
import { installTestRepositories } from './helpers/fake.repositories.js';

const cookieValue = (response, name) => {
  const entry = response.headers['set-cookie']?.find((value) => value.startsWith(`${name}=`));
  return entry ? entry.split(';', 1)[0].slice(name.length + 1) : null;
};

async function runAuthTestSuite() {
  console.log('================================================================');
  console.log('🧪 RUNNING COMPREHENSIVE AUTH ENDPOINTS TEST SUITE');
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

  // Cài đặt in-memory repositories cho test độc lập không phụ thuộc DB/Redis bên ngoài
  const { userRepository, tokenRepository } = installTestRepositories();

  try {
    // --------------------------------------------------------------------------
    // 1. TEST: POST /api/v1/auth/register
    // --------------------------------------------------------------------------
    console.log('\n--- 1. Testing Registration (/auth/register) ---');

    // 1.1 Validation error: Mật khẩu không đủ mạnh
    const resRegWeakPw = await request(app)
      .post('/api/v1/auth/register')
      .send({
        email: 'passenger1@aero.vn',
        password: 'weak',
        fullName: 'Nguyen Van A'
      });
    assert(
      resRegWeakPw.status === 400 && resRegWeakPw.body.error?.code === 'VALIDATION_ERROR',
      'POST /auth/register rejects weak password with 400 VALIDATION_ERROR',
      resRegWeakPw
    );

    // 1.2 Đăng ký thành công
    const resRegSuccess = await request(app)
      .post('/api/v1/auth/register')
      .send({
        email: 'passenger1@aero.vn',
        password: 'StrongPassword!123',
        fullName: 'Nguyen Van A',
        phone: '+84901234567',
        dateOfBirth: '2000-01-01'
      });
    assert(
      resRegSuccess.status === 201 &&
        resRegSuccess.body.success === true &&
        resRegSuccess.body.data.status === 'PENDING_VERIFICATION' &&
        resRegSuccess.body.data.email === 'passenger1@aero.vn',
      'POST /auth/register creates user with 201 and status PENDING_VERIFICATION',
      resRegSuccess
    );
    const createdUserId = resRegSuccess.body.data.userId;

    // 1.3 Trùng email -> 409 RESOURCE_CONFLICT
    const resRegDuplicate = await request(app)
      .post('/api/v1/auth/register')
      .send({
        email: 'passenger1@aero.vn',
        password: 'StrongPassword!123',
        fullName: 'Nguyen Van A Duplicate',
        phone: '+84901234567'
      });
    assert(
      resRegDuplicate.status === 409 && resRegDuplicate.body.error?.code === 'RESOURCE_CONFLICT',
      'POST /auth/register detects duplicate email with 409 RESOURCE_CONFLICT',
      resRegDuplicate
    );

    // --------------------------------------------------------------------------
    // 2. TEST: POST /api/v1/auth/verify-email
    // --------------------------------------------------------------------------
    console.log('\n--- 2. Testing Email Verification (/auth/verify-email) ---');

    await tokenRepository.saveEmailVerificationToken('mock-verify-token-for-auth', { userId: createdUserId, email: 'passenger1@aero.vn' }, 86400);

    const resVerifyEmail = await request(app)
      .post('/api/v1/auth/verify-email')
      .send({
        token: 'mock-verify-token-for-auth'
      });
    assert(
      resVerifyEmail.status === 200 &&
        resVerifyEmail.body.success === true &&
        resVerifyEmail.body.data.status === 'ACTIVE' &&
        resVerifyEmail.body.data.emailVerifiedAt,
      'POST /auth/verify-email activates user account with 200 ACTIVE',
      resVerifyEmail
    );

    // 2.2 Token giả không tồn tại -> 422 BUSINESS_RULE_VIOLATION (không được fake UUID)
    const resVerifyFakeToken = await request(app)
      .post('/api/v1/auth/verify-email')
      .send({
        token: 'fake-verification-token-longer-than-5-chars'
      });
    assert(
      resVerifyFakeToken.status === 422 &&
        resVerifyFakeToken.body.error?.code === 'BUSINESS_RULE_VIOLATION',
      'POST /auth/verify-email with fake token returns 422 BUSINESS_RULE_VIOLATION',
      resVerifyFakeToken
    );

    // --------------------------------------------------------------------------
    // 3. TEST: POST /api/v1/auth/login
    // --------------------------------------------------------------------------
    console.log('\n--- 3. Testing Login (/auth/login) ---');

    // 3.1 Sai mật khẩu -> 401
    const resLoginWrongPw = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: 'passenger1@aero.vn',
        password: 'WrongPassword!999'
      });
    assert(
      resLoginWrongPw.status === 401 && resLoginWrongPw.body.error?.code === 'AUTHENTICATION_REQUIRED',
      'POST /auth/login with wrong password returns 401 AUTHENTICATION_REQUIRED',
      resLoginWrongPw
    );

    // 3.2 Đăng nhập thành công -> trả về Access Token (15m) & Refresh Token (7d)
    const browserSession = request.agent(app);
    const resLoginSuccess = await browserSession
      .post('/api/v1/auth/login')
      .send({
        email: 'passenger1@aero.vn',
        password: 'StrongPassword!123'
      });
    assert(
      resLoginSuccess.status === 200 &&
        resLoginSuccess.body.success === true &&
        cookieValue(resLoginSuccess, 'aero_access_token') &&
        cookieValue(resLoginSuccess, 'aero_refresh_token') &&
        cookieValue(resLoginSuccess, 'aero_csrf_token') &&
        resLoginSuccess.body.data.accessToken === undefined &&
        resLoginSuccess.body.data.expiresIn === 900 &&
        resLoginSuccess.body.data.user?.email === 'passenger1@aero.vn' &&
        resLoginSuccess.body.data.userProfile === undefined,
      'POST /auth/login returns 200 with HttpOnly cookies and standard data.user profile',
      resLoginSuccess
    );

    const initialAccessToken = cookieValue(resLoginSuccess, 'aero_access_token');
    const initialRefreshToken = cookieValue(resLoginSuccess, 'aero_refresh_token');
    let csrfToken = cookieValue(resLoginSuccess, 'aero_csrf_token');

    // 3.3 Tài khoản bị SUSPENDED -> 403 FORBIDDEN
    await userRepository.update(createdUserId, { status: 'SUSPENDED' });
    const resLoginSuspended = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: 'passenger1@aero.vn',
        password: 'StrongPassword!123'
      });
    assert(
      resLoginSuspended.status === 403 && resLoginSuspended.body.error?.code === 'FORBIDDEN',
      'POST /auth/login on SUSPENDED account returns 403 FORBIDDEN',
      resLoginSuspended
    );
    // Khôi phục lại ACTIVE
    await userRepository.update(createdUserId, { status: 'ACTIVE' });

    // --------------------------------------------------------------------------
    // 4. TEST: POST /api/v1/auth/google
    // --------------------------------------------------------------------------
    console.log('\n--- 4. Testing Google OAuth2 (/auth/google) ---');

    // 4.1 Chưa cấu hình GOOGLE_CLIENT_ID -> trả 501 GOOGLE_AUTH_NOT_CONFIGURED (không dùng fake data)
    const originalGoogleService = authService.googleOAuthService;
    authService.googleOAuthService = new GoogleOAuthService({});
    const resGoogleNotConfigured = await request(app)
      .post('/api/v1/auth/google')
      .send({
        authorizationCode: 'mock-google-code-456'
      });
    assert(
      resGoogleNotConfigured.status === 501 &&
        resGoogleNotConfigured.body.error?.code === 'GOOGLE_AUTH_NOT_CONFIGURED',
      'POST /auth/google without GOOGLE_CLIENT_ID returns 501 GOOGLE_AUTH_NOT_CONFIGURED',
      resGoogleNotConfigured
    );

    // 4.2 Với GoogleOAuthService đã xác thực -> trả 200 và cấp token pair
    const configuredGoogleService = new GoogleOAuthService({
      CLIENT_ID: 'test.apps.googleusercontent.com', CLIENT_SECRET: 'test-secret',
      REDIRECT_URI: 'http://localhost/api/v1/auth/google/callback'
    });
    authService.googleOAuthService = {
      createAuthorizationRequest: () => configuredGoogleService.createAuthorizationRequest(),
      verifyIdToken: async (idToken) => {
        if (idToken === 'invalid-google-token') {
          const { AppError } = await import('../src/middlewares/error.middleware.js');
          throw new AppError('Google ID token verification failed: Invalid token', 401, 'GOOGLE_AUTH_FAILED');
        }
        return {
          googleId: 'google-sub-verified-123456',
          email: 'google.passenger@aero.vn',
          fullName: 'Google Passenger Verified',
          emailVerified: true
        };
      },
      exchangeCode: async (code) => {
        if (code !== 'valid-google-callback-code') {
          const { AppError } = await import('../src/middlewares/error.middleware.js');
          throw new AppError('Invalid Google authorization code', 401, 'GOOGLE_AUTH_FAILED');
        }
        return {
          googleId: 'google-sub-verified-123456',
          email: 'google.passenger@aero.vn',
          fullName: 'Google Passenger Verified',
          emailVerified: true
        };
      }
    };

    // 4.2a Token không hợp lệ -> 401 GOOGLE_AUTH_FAILED
    const resGoogleInvalid = await request(app)
      .post('/api/v1/auth/google')
      .send({
        idToken: 'invalid-google-token'
      });
    assert(
      resGoogleInvalid.status === 401 &&
        resGoogleInvalid.body.error?.code === 'GOOGLE_AUTH_FAILED',
      'POST /auth/google with invalid idToken returns 401 GOOGLE_AUTH_FAILED',
      resGoogleInvalid
    );

    // 4.2b Token hợp lệ -> 200 OK với token pair
    const resGoogle = await request(app)
      .post('/api/v1/auth/google')
      .send({
        idToken: 'valid-google-id-token-xyz'
      });
    assert(
      resGoogle.status === 200 &&
        resGoogle.body.success === true &&
        cookieValue(resGoogle, 'aero_access_token') &&
        cookieValue(resGoogle, 'aero_refresh_token') &&
        resGoogle.body.data.user?.email === 'google.passenger@aero.vn' &&
        resGoogle.body.data.userProfile === undefined,
      'POST /auth/google returns 200 with cookie session for verified Google user',
      resGoogle
    );

    for (const payload of [{}, { code: '' }, { code: '   ' }, { code: 123 }, { idToken: 'token' }]) {
      const res = await request(app).post('/api/v1/auth/callback/google').send(payload);
      assert(
        res.status === 400 && res.body.error?.code === 'VALIDATION_ERROR',
        `POST /auth/callback/google rejects invalid payload ${JSON.stringify(payload)}`,
        res
      );
    }

    const resCallbackInvalid = await request(app)
      .post('/api/v1/auth/callback/google')
      .send({ code: 'invalid-code', state: 'a'.repeat(43) });
    assert(
      resCallbackInvalid.status === 401 && resCallbackInvalid.body.error?.code === 'GOOGLE_AUTH_FAILED',
      'POST /auth/callback/google rejects missing browser session',
      resCallbackInvalid
    );

    for (const contentType of ['json', 'form']) {
      const browser = request.agent(app);
      const resStart = await browser.get('/api/v1/auth/google');
      assert(resStart.status === 302, 'GET /auth/google redirects to Google', resStart);
      const authUrl = new URL(resStart.headers.location);
      assert(
        authUrl.hostname === 'accounts.google.com' && authUrl.searchParams.get('code_challenge_method') === 'S256' &&
          authUrl.searchParams.get('scope') === 'openid email profile' && authUrl.searchParams.get('nonce') &&
          resStart.headers['set-cookie']?.[0].includes('HttpOnly'),
        'Google authorization request includes PKCE, nonce, scopes and browser cookie', resStart
      );
      const state = authUrl.searchParams.get('state');
      const resCallback = await browser
        .post('/api/v1/auth/callback/google')
        .type(contentType)
        .send({ code: 'valid-google-callback-code', state });
      assert(
        resCallback.status === 200 && resCallback.body.success === true &&
          cookieValue(resCallback, 'aero_access_token') && cookieValue(resCallback, 'aero_refresh_token') &&
          resCallback.body.data?.user?.id === resGoogle.body.data?.user?.id,
        `POST /auth/callback/google accepts ${contentType} code and sets cookies for existing Google user`,
        resCallback
      );
      const replay = await browser.post('/api/v1/auth/callback/google')
        .send({ code: 'valid-google-callback-code', state });
      assert(replay.status === 401, 'Google callback rejects replay', replay);
    }

    const redirectBrowser = request.agent(app);
    const redirectStart = await redirectBrowser.get('/api/v1/auth/google');
    const redirectState = new URL(redirectStart.headers.location).searchParams.get('state');
    const wrongBrowser = await request(app).get('/api/v1/auth/callback/google')
      .query({ code: 'valid-google-callback-code', state: redirectState });
    assert(
      wrongBrowser.status === 302 &&
        Boolean(new URL(wrongBrowser.headers.location, 'http://localhost').searchParams.get('authError')),
      'Google redirect rejects callback from another browser',
      wrongBrowser
    );
    const redirectCallback = await redirectBrowser.get('/api/v1/auth/google/callback')
      .query({ code: 'valid-google-callback-code', state: redirectState });
    const redirectTarget = new URL(redirectCallback.headers.location, 'http://localhost');
    assert(
      redirectCallback.status === 302 &&
        redirectTarget.searchParams.get('auth') === 'success' &&
        !redirectTarget.searchParams.has('accessToken') &&
        cookieValue(redirectCallback, 'aero_access_token') &&
        redirectCallback.headers['cache-control'] === 'no-store',
      'GET /auth/callback/google completes redirect flow without URL tokens',
      redirectCallback
    );

    const deniedBrowser = request.agent(app);
    const deniedStart = await deniedBrowser.get('/api/v1/auth/google');
    const deniedCallback = await deniedBrowser.get('/api/v1/auth/callback/google').query({
      error: 'access_denied', state: new URL(deniedStart.headers.location).searchParams.get('state')
    });
    assert(
      deniedCallback.status === 302 &&
        Boolean(new URL(deniedCallback.headers.location, 'http://localhost').searchParams.get('authError')),
      'Google access_denied redirects with authError',
      deniedCallback
    );

    const invalidCodeBrowser = request.agent(app);
    const invalidCodeStart = await invalidCodeBrowser.get('/api/v1/auth/google');
    const invalidCodeCallback = await invalidCodeBrowser.get('/api/v1/auth/callback/google').query({
      code: 'invalid-code', state: new URL(invalidCodeStart.headers.location).searchParams.get('state')
    });
    assert(
      invalidCodeCallback.status === 302 &&
        Boolean(new URL(invalidCodeCallback.headers.location, 'http://localhost').searchParams.get('authError')),
      'Google callback rejects invalid authorization code after validating state',
      invalidCodeCallback
    );

    // Restore original Google OAuth service
    authService.googleOAuthService = originalGoogleService;

    // --------------------------------------------------------------------------
    // 5. TEST: POST /api/v1/auth/refresh & /refresh-token (Token Rotation & Anti-theft)
    // --------------------------------------------------------------------------
    console.log('\n--- 5. Testing Token Refresh & Rotation (/auth/refresh & /auth/refresh-token) ---');

    // 5.1 Refresh qua /api/v1/auth/refresh thành công (Token Rotation)
    const resRefresh1 = await browserSession
      .post('/api/v1/auth/refresh')
      .set('X-CSRF-Token', csrfToken)
      .send({});
    assert(
      resRefresh1.status === 200 &&
        resRefresh1.body.success === true &&
        cookieValue(resRefresh1, 'aero_access_token') &&
        cookieValue(resRefresh1, 'aero_refresh_token') !== initialRefreshToken &&
        resRefresh1.body.data.accessToken === undefined,
      'POST /auth/refresh rotates the HttpOnly cookie session',
      resRefresh1
    );

    const rotatedRefreshToken = cookieValue(resRefresh1, 'aero_refresh_token');
    csrfToken = cookieValue(resRefresh1, 'aero_csrf_token');

    // 5.2 Test alias endpoint: /api/v1/auth/refresh-token thành công với token hợp lệ
    const resRefreshAlias = await browserSession
      .post('/api/v1/auth/refresh-token')
      .set('X-CSRF-Token', csrfToken)
      .send({});
    assert(
      resRefreshAlias.status === 200 &&
        resRefreshAlias.body.success === true &&
        cookieValue(resRefreshAlias, 'aero_access_token') &&
        cookieValue(resRefreshAlias, 'aero_refresh_token'),
      'POST /auth/refresh-token (alias) rotates token successfully',
      resRefreshAlias
    );
    const newestRefreshToken = cookieValue(resRefreshAlias, 'aero_refresh_token');

    // 5.3 Tái sử dụng Refresh Token cũ đã bị xoay vòng -> 401 TOKEN_REVOKED (Cơ chế chống đánh cắp token)
    const resReuseOldToken = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', [`aero_refresh_token=${initialRefreshToken}`, `aero_csrf_token=${csrfToken}`])
      .set('X-CSRF-Token', csrfToken)
      .send({});
    assert(
      resReuseOldToken.status === 401 &&
        (resReuseOldToken.body.error?.code === 'TOKEN_REVOKED' ||
          resReuseOldToken.body.error?.code === 'AUTHENTICATION_REQUIRED'),
      'POST /auth/refresh rejects revoked/reused refresh token with 401 TOKEN_REVOKED',
      resReuseOldToken
    );

    // --------------------------------------------------------------------------
    // 6. TEST: GET /api/v1/auth/verify (Nginx Gateway Sub-request)
    // --------------------------------------------------------------------------
    console.log('\n--- 6. Testing Gateway Token Verification (/auth/verify) ---');

    // Do cơ chế bảo mật khi phát hiện tái sử dụng token đã thu hồi toàn bộ phiên của user,
    // ta đăng nhập lại để nhận token mới nhất phục vụ test verify và logout
    const resLoginForVerify = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: 'passenger1@aero.vn',
        password: 'StrongPassword!123'
      });
    const freshAccessToken = cookieValue(resLoginForVerify, 'aero_access_token');

    const resVerifyToken = await request(app)
      .get('/api/v1/auth/verify')
      .set('Authorization', `Bearer ${freshAccessToken}`);
    assert(
      resVerifyToken.status === 200 &&
        resVerifyToken.headers['x-user-id'] &&
        resVerifyToken.headers['x-user-roles'] &&
        resVerifyToken.headers['x-token-jti'] &&
        resVerifyToken.body.data.userId === createdUserId,
      'GET /auth/verify validates JWT and sets X-User-Id / X-User-Roles / X-Token-Jti headers',
      resVerifyToken
    );

    // --------------------------------------------------------------------------
    // 7. TEST: POST /api/v1/auth/logout (Blacklist JTI)
    // --------------------------------------------------------------------------
    console.log('\n--- 7. Testing Logout & Token Blacklist (/auth/logout) ---');

    const resLogout = await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${freshAccessToken}`);
    assert(resLogout.status === 204, 'POST /auth/logout returns HTTP 204 No Content', resLogout);

    // Thử dùng lại access token vừa logout -> bị chặn 401 TOKEN_REVOKED
    const resVerifyAfterLogout = await request(app)
      .get('/api/v1/auth/verify')
      .set('Authorization', `Bearer ${freshAccessToken}`);
    assert(
      resVerifyAfterLogout.status === 401 &&
        resVerifyAfterLogout.body.error?.code === 'TOKEN_REVOKED',
      'GET /auth/verify with blacklisted token returns 401 TOKEN_REVOKED',
      resVerifyAfterLogout
    );

    // ==========================================================================
    // SUMMARY
    // ==========================================================================
    console.log('\n================================================================');
    console.log(`🏁 TEST RESULTS: ${passed} PASSED | ${failed} FAILED`);
    console.log('================================================================');

    if (failed > 0) {
      process.exit(1);
    }
  } catch (err) {
    console.error('💥 Test suite crashed with unhandled error:', err);
    process.exit(1);
  }
}

runAuthTestSuite();
