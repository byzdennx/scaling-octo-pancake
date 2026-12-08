'use strict';
const sequelize = require('../config/database');
const SchoolRegistry = require('./SchoolRegistry')(sequelize);
const TelemetryInstance = require('./TelemetryInstance')(sequelize);
const AuditLog = require('./AuditLog')(sequelize);
const AdminUser = require('./AdminUser')(sequelize);

module.exports = { sequelize, SchoolRegistry, TelemetryInstance, AuditLog, AdminUser };