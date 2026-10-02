import { Op, DataTypes, Model } from 'sequelize';
import bcrypt from 'bcryptjs';
import { sequelize } from '../config/postgresql.js';

/**
 * Sequelize Model: User
 * Ánh xạ bảng `users` trong PostgreSQL (identity_db) theo Database_Design.md Section 4.1
 */
export class User extends Model {
  /**
   * So sánh mật khẩu đầu vào với hash lưu trong database
   * @param {string} candidatePassword
   * @returns {Promise<boolean>}
   */
  async comparePassword(candidatePassword) {
    if (!this.password_hash) return false;
    return bcrypt.compare(candidatePassword, this.password_hash);
  }

  /**
   * Ẩn thông tin nhạy cảm (password_hash) khi serialize JSON
   */
  toJSON() {
    const values = { ...this.get() };
    delete values.password_hash;
    return values;
  }
}

User.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false
    },
    email: {
      type: DataTypes.STRING(255),
      allowNull: false,
      validate: {
        isEmail: true
      },
      set(value) {
        if (value) {
          this.setDataValue('email', value.toLowerCase().trim());
        }
      }
    },
    password_hash: {
      type: DataTypes.STRING(255),
      allowNull: true
    },
    full_name: {
      type: DataTypes.STRING(255),
      allowNull: false
    },
    phone: {
      type: DataTypes.STRING(30),
      allowNull: true
    },
    date_of_birth: {
      type: DataTypes.DATEONLY,
      allowNull: true
    },
    identity_document_encrypted: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    role: {
      type: DataTypes.ENUM('PASSENGER', 'GATE_AGENT', 'ADMIN'),
      allowNull: false,
      defaultValue: 'PASSENGER'
    },
    status: {
      type: DataTypes.ENUM('PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED', 'INACTIVE'),
      allowNull: false,
      defaultValue: 'PENDING_VERIFICATION'
    },
    google_id: {
      type: DataTypes.STRING(255),
      allowNull: true
    },
    email_verified_at: {
      type: DataTypes.DATE,
      allowNull: true
    }
  },
  {
    sequelize,
    modelName: 'User',
    tableName: 'users',
    timestamps: true,
    underscored: true,
    paranoid: true, // Hỗ trợ soft delete qua cột deleted_at
    indexes: [
      {
        name: 'uq_users_email_active',
        unique: true,
        fields: ['email'],
        where: {
          deleted_at: null
        }
      },
      {
        name: 'uq_users_google_id_active',
        unique: true,
        fields: ['google_id'],
        where: {
          deleted_at: null,
          google_id: { [Op.ne]: null }
        }
      },
      {
        name: 'idx_users_role_status',
        fields: ['role', 'status'],
        where: {
          deleted_at: null
        }
      }
    ]
  }
);

export default User;
