'use strict';
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('admin_users', {
      id: { type: Sequelize.UUID, primaryKey: true },
      username: { type: Sequelize.STRING(60), allowNull: false, unique: true },
      email: { type: Sequelize.STRING(150) },
      password_hash: { type: Sequelize.STRING(255), allowNull: false },
      role: { type: Sequelize.ENUM('superadmin', 'operator'), defaultValue: 'operator' },
      last_login_at: { type: Sequelize.DATE },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
    });

    await queryInterface.createTable('school_registries', {
      id: { type: Sequelize.UUID, primaryKey: true },
      school_name: { type: Sequelize.STRING(150), allowNull: false },
      domain: { type: Sequelize.STRING(253), allowNull: false, unique: true },
      access_code: { type: Sequelize.STRING(20), allowNull: false, unique: true },
      base_url: { type: Sequelize.STRING(500), allowNull: false },
      contact_email: { type: Sequelize.STRING(150) },
      status: { type: Sequelize.ENUM('pending', 'approved', 'suspended', 'rejected'), defaultValue: 'pending' },
      notes: { type: Sequelize.TEXT },
      verified_at: { type: Sequelize.DATE },
      last_seen_at: { type: Sequelize.DATE },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
    });
    await queryInterface.addIndex('school_registries', ['status']);
    await queryInterface.addIndex('school_registries', ['domain']);

    await queryInterface.createTable('telemetry_instances', {
      id: { type: Sequelize.UUID, primaryKey: true },
      instance_id: { type: Sequelize.STRING(100), allowNull: false, unique: true },
      school_name: { type: Sequelize.STRING(150) },
      domain: { type: Sequelize.STRING(253) },
      version: { type: Sequelize.STRING(30) },
      admin_username: { type: Sequelize.STRING(100) },
      admin_email: { type: Sequelize.STRING(150) },
      ip_address: { type: Sequelize.STRING(64) },
      user_agent: { type: Sequelize.STRING(300) },
      first_seen_at: { type: Sequelize.DATE, allowNull: false },
      last_ping_at: { type: Sequelize.DATE, allowNull: false },
      ping_count: { type: Sequelize.INTEGER, defaultValue: 1 },
      metadata: { type: Sequelize.JSON },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
    });
    await queryInterface.addIndex('telemetry_instances', ['last_ping_at']);

    await queryInterface.createTable('audit_logs', {
      id: { type: Sequelize.UUID, primaryKey: true },
      actor: { type: Sequelize.STRING(100), allowNull: false },
      action: { type: Sequelize.STRING(80), allowNull: false },
      resource: { type: Sequelize.STRING(100) },
      resource_id: { type: Sequelize.STRING(100) },
      ip_address: { type: Sequelize.STRING(64) },
      detail: { type: Sequelize.JSON },
      createdAt: { type: Sequelize.DATE, allowNull: false },
    });
    await queryInterface.addIndex('audit_logs', ['actor']);
    await queryInterface.addIndex('audit_logs', ['action']);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('audit_logs');
    await queryInterface.dropTable('telemetry_instances');
    await queryInterface.dropTable('school_registries');
    await queryInterface.dropTable('admin_users');
  },
};