'use strict';
const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const AuditLog = sequelize.define('AuditLog', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    actor: { type: DataTypes.STRING(100), allowNull: false },
    action: { type: DataTypes.STRING(80), allowNull: false },
    resource: { type: DataTypes.STRING(100), allowNull: true },
    resource_id: { type: DataTypes.STRING(100), allowNull: true },
    ip_address: { type: DataTypes.STRING(64), allowNull: true },
    detail: { type: DataTypes.JSON, allowNull: true },
  }, {
    tableName: 'audit_logs',
    timestamps: true,
    updatedAt: false,
  });
  return AuditLog;
};