'use strict';
const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const SchoolRegistry = sequelize.define('SchoolRegistry', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    school_name: { type: DataTypes.STRING(150), allowNull: false },
    domain: { type: DataTypes.STRING(253), allowNull: false, unique: true },
    access_code: { type: DataTypes.STRING(20), allowNull: false, unique: true },
    base_url: { type: DataTypes.STRING(500), allowNull: false },
    contact_email: { type: DataTypes.STRING(150), allowNull: true },
    status: {
      type: DataTypes.ENUM('pending', 'approved', 'suspended', 'rejected'),
      defaultValue: 'pending',
    },
    notes: { type: DataTypes.TEXT, allowNull: true },
    verified_at: { type: DataTypes.DATE, allowNull: true },
    last_seen_at: { type: DataTypes.DATE, allowNull: true },
  }, {
    tableName: 'school_registries',
    timestamps: true,
  });
  return SchoolRegistry;
};