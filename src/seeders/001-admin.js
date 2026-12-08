'use strict';
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('crypto').randomUUID ? require('crypto') : { v4: null };

// Node >= 14.17: crypto.randomUUID() tersedia
const uuid = () => require('crypto').randomUUID();

module.exports = {
  async up(queryInterface, Sequelize) {
    const username = process.env.DEFAULT_ADMIN_USER || 'superadmin';
    const password = process.env.DEFAULT_ADMIN_PASS || 'ChangeMe!2025';
    const email = process.env.DEFAULT_ADMIN_EMAIL || 'admin@myexam.local';
    const hash = await bcrypt.hash(password, 12);
    const now = new Date();

    const [existing] = await queryInterface.sequelize.query(
      'SELECT id FROM admin_users WHERE username = :u LIMIT 1',
      { replacements: { u: username } }
    );
    if (existing.length) return;

    await queryInterface.bulkInsert('admin_users', [{
      id: uuid(),
      username,
      email,
      password_hash: hash,
      role: 'superadmin',
      last_login_at: null,
      createdAt: now,
      updatedAt: now,
    }]);
    // eslint-disable-next-line no-console
    console.log(`[SEED] Admin default dibuat: ${username} (GANTI PASSWORD SETELAH LOGIN!)`);
  },
  async down(queryInterface) {
    await queryInterface.bulkDelete('admin_users', null, {});
  },
};