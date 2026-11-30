import { Op } from "sequelize";
import { User } from "../models/user.model.js";

/** PostgreSQL user access. Infrastructure failures are always propagated. */
export class UserRepository {
  constructor(model = User) {
    this.model = model;
  }

  async findByEmail(email) {
    if (!email) return null;
    return this.model.findOne({
      where: { email: email.toLowerCase().trim(), deleted_at: null },
    });
  }

  async findById(id) {
    if (!id) return null;
    return this.model.findOne({ where: { id, deleted_at: null } });
  }

  async findByGoogleId(googleId) {
    if (!googleId) return null;
    return this.model.findOne({
      where: { google_id: googleId, deleted_at: null },
    });
  }

  async create(userData) {
    return this.model.create({
      ...userData,
      email: userData.email?.toLowerCase().trim(),
    });
  }

  async update(id, updateData) {
    const user = await this.model.findOne({ where: { id, deleted_at: null } });
    if (!user) return null;
    return user.update(updateData);
  }

  async softDelete(id) {
    const user = await this.model.findOne({ where: { id, deleted_at: null } });
    if (!user) return false;
    await user.update({ deleted_at: new Date() });
    return true;
  }

  async findAll({ page = 1, limit = 20, email, role, status, includeDeleted }) {
    const withDeleted = includeDeleted === "true" || includeDeleted === true;
    const where = {};
    if (!withDeleted) where.deleted_at = null;
    if (email) where.email = { [Op.iLike]: `%${email.toLowerCase().trim()}%` };
    if (role) where.role = role;
    if (status) where.status = status;

    return this.model.findAndCountAll({
      where,
      paranoid: !withDeleted,
      limit: Number(limit),
      offset: (Number(page) - 1) * Number(limit),
      order: [["created_at", "DESC"]],
    });
  }

  async findCampaignRecipients({
    userIds = [],
    roles = [],
    sendToAll = false,
  } = {}) {
    if (sendToAll) {
      return this.model.findAll({
        where: { deleted_at: null, status: "ACTIVE" },
        attributes: ["id", "email", "full_name", "role"],
      });
    }
    const selectors = [];
    if (userIds.length) selectors.push({ id: { [Op.in]: userIds } });
    if (roles.length) selectors.push({ role: { [Op.in]: roles } });
    if (!selectors.length) return [];
    return this.model.findAll({
      where: { deleted_at: null, status: "ACTIVE", [Op.or]: selectors },
      attributes: ["id", "email", "full_name", "role"],
    });
  }
}

export const userRepository = new UserRepository();
export default userRepository;
