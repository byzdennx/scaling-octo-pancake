'use strict';
const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const TelemetryInstance = sequelize.define('TelemetryInstance', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    instance_id: { type: DataTypes.STRING(100), allowNull: false, unique: true },
    school_name: { type: DataTypes.STRING(150), allowNull: true },
    domain: { type: DataTypes.STRING(253), allowNull: true },
    version: { type: DataTypes.STRING(30), allowNull: true },
    admin_username: { type: DataTypes.STRING(100), allowNull: true },
    admin_email: { type: DataTypes.STRING(150), allowNull: true },
    ip_address: { type: DataTypes.STRING(64), allowNull: true },
    user_agent: { type: DataTypes.STRING(300), allowNull: true },
    first_seen_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    last_ping_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    ping_count: { type: DataTypes.INTEGER, defaultValue: 1 },
    metadata: { type: DataTypes.JSON, allowNull: true },
  }, {
    tableName: 'telemetry_instances',
    timestamps: true,
  });
  return TelemetryInstance;
};