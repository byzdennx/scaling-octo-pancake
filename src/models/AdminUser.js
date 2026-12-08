'use strict';
const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const AdminUser = sequelize.define('AdminUser', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    username: { type: DataTypes.STRING(60), allowNull: false, unique: true },
    email: { type: DataTypes.STRING(150), allowNull: true },
    password_hash: { type: DataTypes.STRING(255), allowNull: false },
    role: { type: DataTypes.ENUM('superadmin', 'operator'), defaultValue: 'operator' },
    last_login_at: { type: DataTypes.DATE, allowNull: true },
  }, { tableName: 'admin_users', timestamps: true });
  return AdminUser;
};