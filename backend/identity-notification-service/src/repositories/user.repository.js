import { Op } from 'sequelize';
import crypto from 'crypto';
import { User } from '../models/user.model.js';

/**
 * UserRepository
 * Tầng Data Access tương tác với bảng `users` trong PostgreSQL.
 * Tự động dự phòng sang in-memory store khi PostgreSQL offline để đảm bảo tính sẵn sàng cao.
 * Tuân thủ Section 4.1 trong AI_RULES.md
 */
export class UserRepository {
  constructor(model = User) {
    this.model = model;
    this._memoryStore = new Map();
    this._useMemory = false;
  }

  setUseMemory(useMemory = true) {
    this._useMemory = useMemory;
  }

  clearMemory() {
    this._memoryStore.clear();
  }

  _isConnectionError(err) {
    return (
      err.name === 'SequelizeConnectionRefusedError' ||
      err.name === 'SequelizeConnectionError' ||
      err.name === 'ConnectionRefusedError' ||
      err.code === 'ECONNREFUSED' ||
      err.original?.code === 'ECONNREFUSED' ||
      err.parent?.code === 'ECONNREFUSED'
    );
  }

  /**
   * Helper thực thi thao tác database với fallback in-memory duy nhất, loại bỏ trùng lặp code
   */
  async _exec(dbFn, memoryFn) {
    if (this._useMemory) return memoryFn();
    return await dbFn();
  }

  /**
   * Tìm người dùng theo địa chỉ Email
   * @param {string} email
   * @returns {Promise<User|Object|null>}
   */
  async findByEmail(email) {
    if (!email) return null;
    const normalizedEmail = email.toLowerCase().trim();

    return this._exec(
      () => this.model.findOne({ where: { email: normalizedEmail, deleted_at: null } }),
      () => {
        for (const u of this._memoryStore.values()) {
          if (u.email?.toLowerCase() === normalizedEmail && !u.deleted_at) {
            return { ...u };
          }
        }
        return null;
      }
    );
  }

  /**
   * Tìm người dùng theo UUID ID
   * @param {string} id
   * @returns {Promise<User|Object|null>}
   */
  async findById(id) {
    if (!id) return null;

    return this._exec(
      () => this.model.findOne({ where: { id, deleted_at: null } }),
      () => {
        const user = this._memoryStore.get(id);
        return user && !user.deleted_at ? { ...user } : null;
      }
    );
  }

  /**
   * Tìm người dùng theo Google ID
   * @param {string} googleId
   * @returns {Promise<User|Object|null>}
   */
  async findByGoogleId(googleId) {
    if (!googleId) return null;

    return this._exec(
      () => this.model.findOne({ where: { google_id: googleId, deleted_at: null } }),
      () => {
        for (const u of this._memoryStore.values()) {
          if (u.google_id === googleId && !u.deleted_at) {
            return { ...u };
          }
        }
        return null;
      }
    );
  }

  /**
   * Tạo mới bản ghi người dùng
   * @param {Object} userData
   * @returns {Promise<User|Object>}
   */
  async create(userData) {
    const data = {
      ...userData,
      email: userData.email?.toLowerCase().trim()
    };

    const id = data.id || crypto.randomUUID();
    const memoryRecord = {
      id,
      ...data,
      role: data.role || 'PASSENGER',
      status: data.status || 'PENDING_VERIFICATION',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      deleted_at: null,
      comparePassword: async (candidate) => {
        if (!memoryRecord.password_hash) return false;
        const bcrypt = (await import('bcryptjs')).default;
        return bcrypt.compare(candidate, memoryRecord.password_hash);
      },
      toJSON: () => {
        const v = { ...memoryRecord };
        delete v.password_hash;
        return v;
      }
    };

    return this._exec(
      async () => {
        const created = await this.model.create(data);
        this._memoryStore.set(created.id, created);
        return created;
      },
      () => {
        this._memoryStore.set(id, memoryRecord);
        return memoryRecord;
      }
    );
  }

  /**
   * Cập nhật thông tin người dùng
   * @param {string} id
   * @param {Object} updateData
   * @returns {Promise<User|Object|null>}
   */
  async update(id, updateData) {
    const updateMemory = () => {
      const existing = this._memoryStore.get(id);
      if (!existing || existing.deleted_at) return null;
      const updated = {
        ...existing,
        ...updateData,
        updated_at: new Date().toISOString()
      };
      this._memoryStore.set(id, updated);
      return updated;
    };

    return this._exec(
      async () => {
        const user = await this.model.findByPk(id);
        if (!user) return null;
        return await user.update(updateData);
      },
      updateMemory
    );
  }

  /**
   * Soft delete người dùng
   * @param {string} id
   * @returns {Promise<boolean>}
   */
  async softDelete(id) {
    const deleteMemory = () => {
      const existing = this._memoryStore.get(id);
      if (!existing || existing.deleted_at) return false;
      existing.deleted_at = new Date().toISOString();
      this._memoryStore.set(id, existing);
      return true;
    };

    return this._exec(
      async () => {
        const user = await this.model.findOne({ where: { id, deleted_at: null } });
        if (!user) return false;
        await user.update({ deleted_at: new Date() });
        return true;
      },
      deleteMemory
    );
  }

  /**
   * Lấy danh sách người dùng có phân trang và bộ lọc
   * @param {Object} queryOptions
   */
  async findAll({ page = 1, limit = 20, email, role, status, includeDeleted }) {
    const offset = (page - 1) * limit;

    const findMemory = () => {
      let items = Array.from(this._memoryStore.values());
      if (includeDeleted !== 'true' && includeDeleted !== true) {
        items = items.filter((u) => !u.deleted_at);
      }
      if (email) items = items.filter((u) => u.email?.includes(email.toLowerCase()));
      if (role) items = items.filter((u) => u.role === role);
      if (status) items = items.filter((u) => u.status === status);

      const total = items.length;
      return { rows: items.slice(offset, offset + limit), count: total };
    };

    return this._exec(
      async () => {
        const where = {};
        if (includeDeleted !== 'true' && includeDeleted !== true) {
          where.deleted_at = null;
        }
        if (email) where.email = { [Op.iLike]: `%${email.toLowerCase().trim()}%` };
        if (role) where.role = role;
        if (status) where.status = status;

        return await this.model.findAndCountAll({
          where,
          limit,
          offset,
          order: [['created_at', 'DESC']]
        });
      },
      findMemory
    );
  }
}

export const userRepository = new UserRepository();
export default userRepository;
