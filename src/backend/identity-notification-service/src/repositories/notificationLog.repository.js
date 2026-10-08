import mongoose from 'mongoose';
import crypto from 'crypto';
import { NotificationLog } from '../models/notificationLog.model.js';

/**
 * NotificationLogRepository
 * Tầng Data Access tương tác với collection `notification_logs` trong MongoDB.
 * Hỗ trợ fallback in-memory tự động khi MongoDB offline hoặc khi chạy unit test.
 * Tuân thủ Database_Design.md Section 5.5 và AI_RULES.md
 */
export class NotificationLogRepository {
  constructor(model = NotificationLog) {
    this.model = model;
    this._memoryStore = new Map();
    this._campaignStore = new Map();
    this._useMemory = false;
  }

  setUseMemory(useMemory = true) {
    this._useMemory = useMemory;
  }

  clearMemory() {
    this._memoryStore.clear();
    this._campaignStore.clear();
  }

  _isConnectionError(err) {
    if (!err) return false;
    return (
      err.name === 'MongooseServerSelectionError' ||
      err.name === 'MongoNetworkError' ||
      err.name === 'MongoTimeoutError' ||
      err.code === 'ECONNREFUSED' ||
      err.message?.includes('ECONNREFUSED') ||
      err.message?.includes('buffering timed out')
    );
  }

  /**
   * Helper thực thi thao tác MongoDB với fallback in-memory duy nhất
   */
  async _exec(mongoOp, memoryOp) {
    if (this._useMemory || mongoose.connection.readyState !== 1) {
      return memoryOp();
    }
    try {
      return await mongoOp();
    } catch (err) {
      if (this._isConnectionError(err)) {
        this._useMemory = true;
        return memoryOp();
      }
      throw err;
    }
  }

  /**
   * Tạo bản ghi Notification Log mới
   * @param {Object} logData
   * @returns {Promise<Object>}
   */
  async create(logData) {
    const id = logData.id || logData._id || crypto.randomUUID();
    const timestamp = logData.timestamp ? new Date(logData.timestamp) : new Date();

    const record = {
      _id: id,
      id,
      user_id: logData.user_id || logData.userId,
      channel: logData.channel,
      template: logData.template,
      status: logData.status || 'SENT',
      provider_response: logData.provider_response || logData.providerResponse || null,
      timestamp
    };

    return this._exec(
      async () => {
        const created = await this.model.create({
          ...record,
          _id: id.length === 24 && /^[0-9a-fA-F]+$/.test(id) ? new mongoose.Types.ObjectId(id) : undefined
        });
        this._memoryStore.set(id, record);
        return created;
      },
      () => {
        this._memoryStore.set(id, record);
        return record;
      }
    );
  }

  /**
   * Tìm Notification Log theo ID
   * @param {string} id
   * @returns {Promise<Object|null>}
   */
  async findById(id) {
    if (!id) return null;

    return this._exec(
      async () => {
        let doc = null;
        if (id.length === 24 && /^[0-9a-fA-F]+$/.test(id)) {
          doc = await this.model.findById(id).lean();
        }
        if (!doc) {
          doc = await this.model.findOne({ _id: id }).lean();
        }
        return doc;
      },
      () => {
        const found = this._memoryStore.get(id);
        return found ? { ...found } : null;
      }
    );
  }

  /**
   * Lấy danh sách thông báo của người dùng kèm phân trang và bộ lọc
   * @param {string} userId
   * @param {Object} queryOptions
   * @returns {Promise<{ rows: Array<Object>, count: number }>}
   */
  async findByUserId(userId, { page = 1, limit = 20, channel, status } = {}) {
    const offset = (Number(page) - 1) * Number(limit);

    const findMemory = () => {
      let items = Array.from(this._memoryStore.values()).filter(
        (log) => String(log.user_id) === String(userId)
      );

      if (channel) items = items.filter((log) => log.channel === channel);
      if (status) items = items.filter((log) => log.status === status);

      items.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

      const total = items.length;
      return {
        rows: items.slice(offset, offset + Number(limit)),
        count: total
      };
    };

    return this._exec(
      async () => {
        const query = { user_id: userId };
        if (channel) query.channel = channel;
        if (status) query.status = status;

        const [rows, count] = await Promise.all([
          this.model
            .find(query)
            .sort({ timestamp: -1 })
            .skip(offset)
            .limit(Number(limit))
            .lean(),
          this.model.countDocuments(query)
        ]);

        return { rows, count };
      },
      findMemory
    );
  }

  /**
   * Quản trị: Lưu trữ Campaign mới
   * @param {Object} campaignData
   * @returns {Promise<Object>}
   */
  async saveCampaign(campaignData) {
    const campaignId = campaignData.campaignId || crypto.randomUUID();
    const record = {
      campaignId,
      template: campaignData.template,
      channels: campaignData.channels || [campaignData.channel].filter(Boolean),
      audience: campaignData.audience || {},
      status: campaignData.status || 'SCHEDULED',
      scheduledAt: campaignData.scheduledAt || new Date().toISOString(),
      createdAt: new Date().toISOString()
    };

    this._campaignStore.set(campaignId, record);
    return record;
  }

  /**
   * Quản trị: Tìm Campaign theo ID
   * @param {string} campaignId
   * @returns {Promise<Object|null>}
   */
  async findCampaignById(campaignId) {
    if (!campaignId) return null;
    const found = this._campaignStore.get(campaignId);
    return found ? { ...found } : null;
  }

  /**
   * Quản trị: Cập nhật trạng thái Campaign
   * @param {string} campaignId
   * @param {string} status
   * @returns {Promise<Object|null>}
   */
  async updateCampaignStatus(campaignId, status) {
    const existing = this._campaignStore.get(campaignId);
    if (!existing) return null;
    existing.status = status;
    existing.updatedAt = new Date().toISOString();
    this._campaignStore.set(campaignId, existing);
    return existing;
  }
}

export const notificationLogRepository = new NotificationLogRepository();
export default notificationLogRepository;
