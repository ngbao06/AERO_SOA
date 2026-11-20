import './helpers/test-env.js';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import app from '../src/server.js';
import { installTestRepositories } from './helpers/fake.repositories.js';

async function runNotificationTestSuite() {
  console.log('================================================================');
  console.log('🧪 RUNNING COMPREHENSIVE NOTIFICATION MODULE TEST SUITE');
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

  // 1. Khởi tạo In-Memory Repositories cho môi trường kiểm thử độc lập
  const { userRepository, notificationLogRepository } = installTestRepositories();

  try {
    // 2. Tạo dữ liệu người dùng mẫu
    const p1Id = crypto.randomUUID();
    const p1Password = 'Passenger1Password!123';
    const p1Hash = await bcrypt.hash(p1Password, 12);
    await userRepository.create({
      id: p1Id,
      email: 'p1@aero.vn',
      password_hash: p1Hash,
      full_name: 'Passenger One',
      role: 'PASSENGER',
      status: 'ACTIVE',
      email_verified_at: new Date().toISOString()
    });

    const p2Id = crypto.randomUUID();
    const p2Password = 'Passenger2Password!123';
    const p2Hash = await bcrypt.hash(p2Password, 12);
    await userRepository.create({
      id: p2Id,
      email: 'p2@aero.vn',
      password_hash: p2Hash,
      full_name: 'Passenger Two',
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
      full_name: 'Admin Notification',
      role: 'ADMIN',
      status: 'ACTIVE',
      email_verified_at: new Date().toISOString()
    });

    const cookieValue = (response, name) => {
      const entry = response.headers['set-cookie']?.find((value) => value.startsWith(`${name}=`));
      return entry ? entry.split(';', 1)[0].slice(name.length + 1) : null;
    };

    // 3. Đăng nhập để nhận token JWT thực tế
    const loginP1 = await request(app).post('/api/v1/auth/login').send({
      email: 'p1@aero.vn',
      password: p1Password
    });
    const p1Token = cookieValue(loginP1, 'aero_access_token');

    const loginP2 = await request(app).post('/api/v1/auth/login').send({
      email: 'p2@aero.vn',
      password: p2Password
    });
    const p2Token = cookieValue(loginP2, 'aero_access_token');

    const loginAdmin = await request(app).post('/api/v1/auth/login').send({
      email: 'admin@aero.vn',
      password: adminPassword
    });
    const adminToken = cookieValue(loginAdmin, 'aero_access_token');

    // 4. Seed dữ liệu Notification Logs mẫu
    const log1Id = crypto.randomUUID();
    await notificationLogRepository.create({
      id: log1Id,
      userId: p1Id,
      channel: 'EMAIL',
      template: 'TICKET_ISSUED',
      status: 'SENT',
      providerResponse: { messageId: 'smtp-p1-ticket-123', accepted: ['p1@aero.vn'] },
      timestamp: new Date('2026-09-20T10:00:00Z')
    });

    const log2Id = crypto.randomUUID();
    await notificationLogRepository.create({
      id: log2Id,
      userId: p1Id,
      channel: 'SMS',
      template: 'BOARDING_REMINDER',
      status: 'SENT',
      providerResponse: { sid: 'sms-p1-reminder-456' },
      timestamp: new Date('2026-09-21T10:00:00Z')
    });

    const log3Id = crypto.randomUUID();
    await notificationLogRepository.create({
      id: log3Id,
      userId: p2Id,
      channel: 'EMAIL',
      template: 'PAYMENT_SUCCESS',
      status: 'SENT',
      providerResponse: { messageId: 'smtp-p2-pay-789' },
      timestamp: new Date('2026-09-22T10:00:00Z')
    });

    // =========================================================================
    // SECTION 1: GET /api/v1/notifications (Lịch sử thông báo)
    // =========================================================================
    console.log('\n--- 1. Testing GET /api/v1/notifications ---');

    // 1.1 Không gửi token -> 401 AUTHENTICATION_REQUIRED
    const resGetNoAuth = await request(app).get('/api/v1/notifications');
    assert(
      resGetNoAuth.status === 401 && resGetNoAuth.body.error?.code === 'AUTHENTICATION_REQUIRED',
      'GET /notifications without token returns 401 AUTHENTICATION_REQUIRED',
      resGetNoAuth
    );

    // 1.2 Passenger 1 lấy danh sách thông báo của chính mình -> trả về đúng 2 logs của P1
    const resGetP1 = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${p1Token}`);
    assert(
      resGetP1.status === 200 &&
        resGetP1.body.success === true &&
        Array.isArray(resGetP1.body.data.items) &&
        resGetP1.body.data.items.length === 2 &&
        resGetP1.body.data.totalItems === 2 &&
        resGetP1.body.data.page === 1 &&
        resGetP1.body.data.pageSize === 20 &&
        resGetP1.body.data.totalPages === 1 &&
        resGetP1.body.data.items.every((n) => n.id === log1Id || n.id === log2Id),
      'GET /notifications returns only caller notifications with normalized pagination',
      resGetP1
    );

    // 1.3 Lọc theo kênh EMAIL cho Passenger 1 -> trả về đúng 1 log EMAIL
    const resGetP1EmailOnly = await request(app)
      .get('/api/v1/notifications?channel=EMAIL')
      .set('Authorization', `Bearer ${p1Token}`);
    assert(
      resGetP1EmailOnly.status === 200 &&
        resGetP1EmailOnly.body.data.items.length === 1 &&
        resGetP1EmailOnly.body.data.items[0].channel === 'EMAIL' &&
        resGetP1EmailOnly.body.data.items[0].id === log1Id,
      'GET /notifications?channel=EMAIL correctly filters by channel',
      resGetP1EmailOnly
    );

    // 1.4 Passenger 2 lấy danh sách của chính mình -> chỉ thấy 1 log của P2
    const resGetP2 = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${p2Token}`);
    assert(
      resGetP2.status === 200 &&
        resGetP2.body.data.items.length === 1 &&
        resGetP2.body.data.items[0].id === log3Id,
      'GET /notifications separates user data isolated per account',
      resGetP2
    );

    // =========================================================================
    // SECTION 2: GET /api/v1/notifications/:notificationId (Chi tiết thông báo)
    // =========================================================================
    console.log('\n--- 2. Testing GET /api/v1/notifications/:notificationId ---');

    // 2.1 ID không tồn tại -> 404 RESOURCE_NOT_FOUND
    const fakeLogId = crypto.randomUUID();
    const resGetNotFound = await request(app)
      .get(`/api/v1/notifications/${fakeLogId}`)
      .set('Authorization', `Bearer ${p1Token}`);
    assert(
      resGetNotFound.status === 404 && resGetNotFound.body.error?.code === 'RESOURCE_NOT_FOUND',
      'GET /notifications/:id with non-existent ID returns 404',
      resGetNotFound
    );

    // 2.2 Passenger 2 xem log của Passenger 1 -> 403 FORBIDDEN (Bảo vệ quyền sở hữu)
    const resGetForbidden = await request(app)
      .get(`/api/v1/notifications/${log1Id}`)
      .set('Authorization', `Bearer ${p2Token}`);
    assert(
      resGetForbidden.status === 403 && resGetForbidden.body.error?.code === 'FORBIDDEN',
      'GET /notifications/:id by non-owner returns 403 FORBIDDEN',
      resGetForbidden
    );

    // 2.3 Passenger 1 xem log của chính mình -> 200 OK và BẢO MẬT: providerResponse bị redact (undefined)
    const resGetOwner = await request(app)
      .get(`/api/v1/notifications/${log1Id}`)
      .set('Authorization', `Bearer ${p1Token}`);
    assert(
      resGetOwner.status === 200 &&
        resGetOwner.body.data.id === log1Id &&
        resGetOwner.body.data.channel === 'EMAIL' &&
        resGetOwner.body.data.providerResponse === undefined,
      'GET /notifications/:id by Owner returns 200 and redacts providerResponse',
      resGetOwner
    );

    // 2.4 Admin xem cùng log đó -> 200 OK và providerResponse được hiển thị đầy đủ (APIs.md line 2054)
    const resGetAdmin = await request(app)
      .get(`/api/v1/notifications/${log1Id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    assert(
      resGetAdmin.status === 200 &&
        resGetAdmin.body.data.id === log1Id &&
        resGetAdmin.body.data.providerResponse !== undefined &&
        resGetAdmin.body.data.providerResponse.messageId === 'smtp-p1-ticket-123',
      'GET /notifications/:id by Admin returns 200 with providerResponse details',
      resGetAdmin
    );

    // =========================================================================
    // SECTION 3: POST /api/v1/notifications/campaigns (Tạo chiến dịch)
    // =========================================================================
    console.log('\n--- 3. Testing POST /api/v1/notifications/campaigns ---');

    // 3.1 Passenger gọi -> 403 (ROLE_REQUIRED)
    const resCreateCampaignPassenger = await request(app)
      .post('/api/v1/notifications/campaigns')
      .set('Authorization', `Bearer ${p1Token}`)
      .send({
        template: 'SUMMER_PROMO_2026',
        channels: ['EMAIL']
      });
    assert(
      resCreateCampaignPassenger.status === 403,
      'POST /campaigns blocked for non-admin with 403',
      resCreateCampaignPassenger
    );

    // 3.2 Admin gọi với payload thiếu template -> 400 VALIDATION_ERROR
    const resCreateCampaignInvalid = await request(app)
      .post('/api/v1/notifications/campaigns')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        channels: ['EMAIL']
      });
    assert(
      resCreateCampaignInvalid.status === 400 &&
        resCreateCampaignInvalid.body.error?.code === 'VALIDATION_ERROR',
      'POST /campaigns rejects invalid payload with 400 VALIDATION_ERROR',
      resCreateCampaignInvalid
    );

    // 3.3 Admin gửi kênh SMS/PUSH chưa hỗ trợ -> 400 VALIDATION_ERROR
    const resCreateCampaignUnsupported = await request(app)
      .post('/api/v1/notifications/campaigns')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        template: 'YEAR_END_HOLIDAY_2026',
        channels: ['EMAIL', 'SMS'],
        audience: { tiers: ['GOLD'] }
      });
    assert(
      resCreateCampaignUnsupported.status === 400 &&
        resCreateCampaignUnsupported.body.error?.code === 'VALIDATION_ERROR',
      'POST /campaigns rejects unsupported SMS/PUSH channels with 400 VALIDATION_ERROR',
      resCreateCampaignUnsupported
    );

    // 3.4 Admin tạo chiến dịch EMAIL thành công -> 201 CREATED kèm campaignId và status SCHEDULED
    const resCreateCampaignSuccess = await request(app)
      .post('/api/v1/notifications/campaigns')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        template: 'YEAR_END_HOLIDAY_2026',
        channels: ['EMAIL'],
        audience: {
          tiers: ['GOLD', 'DIAMOND']
        },
        scheduledAt: '2026-12-20T08:00:00Z'
      });
    assert(
      resCreateCampaignSuccess.status === 201 &&
        resCreateCampaignSuccess.body.data.campaignId &&
        resCreateCampaignSuccess.body.data.status === 'SCHEDULED' &&
        resCreateCampaignSuccess.body.data.scheduledAt === '2026-12-20T08:00:00Z',
      'POST /campaigns creates EMAIL campaign with 201 CREATED and status SCHEDULED',
      resCreateCampaignSuccess
    );
    const createdCampaignId = resCreateCampaignSuccess.body.data.campaignId;

    // 3.5 Admin lấy danh sách campaigns có phân trang -> 200 OK
    const resListCampaigns = await request(app)
      .get('/api/v1/notifications/campaigns?page=1&pageSize=10')
      .set('Authorization', `Bearer ${adminToken}`);
    assert(
      resListCampaigns.status === 200 &&
        Array.isArray(resListCampaigns.body.data.items) &&
        resListCampaigns.body.data.items.some((c) => c.campaignId === createdCampaignId) &&
        resListCampaigns.body.data.totalItems >= 1,
      'GET /notifications/campaigns returns paginated campaigns for Admin',
      resListCampaigns
    );

    // =========================================================================
    // SECTION 4: POST /api/v1/notifications/campaigns/:campaignId/send (Gửi chiến dịch)
    // =========================================================================
    console.log('\n--- 4. Testing POST /api/v1/notifications/campaigns/:campaignId/send ---');

    // 4.1 Passenger gọi -> 403
    const resSendCampaignPassenger = await request(app)
      .post(`/api/v1/notifications/campaigns/${createdCampaignId}/send`)
      .set('Authorization', `Bearer ${p1Token}`);
    assert(
      resSendCampaignPassenger.status === 403,
      'POST /campaigns/:id/send blocked for non-admin with 403',
      resSendCampaignPassenger
    );

    // 4.2 Admin gọi với UUID không hợp lệ -> 400 VALIDATION_ERROR
    const resSendCampaignInvalidUuid = await request(app)
      .post('/api/v1/notifications/campaigns/not-a-valid-uuid/send')
      .set('Authorization', `Bearer ${adminToken}`);
    assert(
      resSendCampaignInvalidUuid.status === 400 &&
        resSendCampaignInvalidUuid.body.error?.code === 'VALIDATION_ERROR',
      'POST /campaigns/:id/send validates UUID format with 400',
      resSendCampaignInvalidUuid
    );

    // 4.3 Admin gọi với campaignId không tồn tại -> 404 RESOURCE_NOT_FOUND
    const nonExistentCampaignId = crypto.randomUUID();
    const resSendCampaignNotFound = await request(app)
      .post(`/api/v1/notifications/campaigns/${nonExistentCampaignId}/send`)
      .set('Authorization', `Bearer ${adminToken}`);
    assert(
      resSendCampaignNotFound.status === 404 &&
        resSendCampaignNotFound.body.error?.code === 'RESOURCE_NOT_FOUND',
      'POST /campaigns/:id/send returns 404 if campaign not found',
      resSendCampaignNotFound
    );

    // 4.4 Admin kích hoạt gửi chiến dịch thành công -> 202 ACCEPTED với status QUEUED
    const resSendCampaignSuccess = await request(app)
      .post(`/api/v1/notifications/campaigns/${createdCampaignId}/send`)
      .set('Authorization', `Bearer ${adminToken}`);
    assert(
      resSendCampaignSuccess.status === 202 &&
        resSendCampaignSuccess.body.data.campaignId === createdCampaignId &&
        resSendCampaignSuccess.body.data.status === 'QUEUED',
      'POST /campaigns/:id/send queues campaign with 202 ACCEPTED and status QUEUED',
      resSendCampaignSuccess
    );

    // =========================================================================
    // SUMMARY
    // =========================================================================
    console.log('\n================================================================');
    console.log(`🏁 NOTIFICATION TEST RESULTS: ${passed} PASSED | ${failed} FAILED`);
    console.log('================================================================');

    if (failed > 0) {
      process.exit(1);
    }
  } catch (err) {
    console.error('💥 Test suite crashed with unhandled error:', err);
    process.exit(1);
  }
}

runNotificationTestSuite();
