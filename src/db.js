/*
 * ============================================================
 *  MyExam Server — Database (PostgreSQL)
 *  Copyright (c) 2025 MyExam Owner. All Rights Reserved.
 * ============================================================
 */

const { Pool } = require('pg');
const bcrypt = require('bcryptjs');
require('dotenv').config();

function buildPoolConfig() {
  const base = { max: 10, idleTimeoutMillis: 30000, connectionTimeoutMillis: 5000 };

  const sslMode = String(process.env.DB_SSL || 'auto').toLowerCase();
  let ssl = false;
  if (sslMode === 'true' || sslMode === 'require') {
    ssl = { rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false' };
  } else if (sslMode === 'auto') {
    ssl =
      process.env.NODE_ENV === 'production' &&
      process.env.DATABASE_URL &&
      !/localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL)
        ? { rejectUnauthorized: false }
        : false;
  }

  if (process.env.DATABASE_URL) {
    return { ...base, connectionString: process.env.DATABASE_URL, ssl };
  }
  return {
    ...base,
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 5432),
    database: process.env.DB_NAME || 'myexam',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || '',
    ssl,
  };
}

const pool = new Pool(buildPoolConfig());

async function initDB() {
  await pool.query(`CREATE EXTENSION IF NOT EXISTS "pgcrypto"`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name VARCHAR(120) NOT NULL,
      email VARCHAR(160) UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role VARCHAR(20) DEFAULT 'teacher',
      created_at TIMESTAMPTZ DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS subjects (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      code VARCHAR(30) UNIQUE NOT NULL,
      name VARCHAR(120) NOT NULL,
      description TEXT,
      created_at TIMESTAMPTZ DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS participants (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      nis VARCHAR(40) UNIQUE NOT NULL,
      name VARCHAR(120) NOT NULL,
      class_name VARCHAR(50),
      gender VARCHAR(20),
      created_at TIMESTAMPTZ DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS questions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      subject_id UUID REFERENCES subjects(id) ON DELETE SET NULL,
      type VARCHAR(20) DEFAULT 'pg',
      question_text TEXT NOT NULL,
      options JSONB DEFAULT '[]',
      correct_answer JSONB,
      explanation TEXT,
      points INT DEFAULT 10,
      difficulty VARCHAR(20) DEFAULT 'sedang',
      created_by UUID REFERENCES users(id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ DEFAULT now(),
      updated_at TIMESTAMPTZ DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS rooms (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      code VARCHAR(12) UNIQUE NOT NULL,
      name VARCHAR(160) NOT NULL,
      subject_id UUID REFERENCES subjects(id) ON DELETE SET NULL,
      description TEXT,
      start_at TIMESTAMPTZ,
      end_at TIMESTAMPTZ,
      duration_minutes INT DEFAULT 60,
      token VARCHAR(30),
      status VARCHAR(20) DEFAULT 'draft',
      shuffle_questions BOOLEAN DEFAULT true,
      shuffle_options BOOLEAN DEFAULT true,
      show_result BOOLEAN DEFAULT false,
      passing_grade INT DEFAULT 75,
      created_by UUID REFERENCES users(id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ DEFAULT now(),
      updated_at TIMESTAMPTZ DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS room_participants (
      room_id UUID REFERENCES rooms(id) ON DELETE CASCADE,
      participant_id UUID REFERENCES participants(id) ON DELETE CASCADE,
      PRIMARY KEY (room_id, participant_id)
    );
    CREATE TABLE IF NOT EXISTS room_questions (
      room_id UUID REFERENCES rooms(id) ON DELETE CASCADE,
      question_id UUID REFERENCES questions(id) ON DELETE CASCADE,
      sort_order INT DEFAULT 0,
      PRIMARY KEY (room_id, question_id)
    );
    CREATE TABLE IF NOT EXISTS attempts (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      room_id UUID REFERENCES rooms(id) ON DELETE CASCADE,
      participant_id UUID REFERENCES participants(id) ON DELETE CASCADE,
      started_at TIMESTAMPTZ DEFAULT now(),
      submitted_at TIMESTAMPTZ,
      status VARCHAR(20) DEFAULT 'in_progress',
      score NUMERIC DEFAULT 0,
      max_score NUMERIC DEFAULT 0,
      question_order JSONB DEFAULT '[]',
      ip_address VARCHAR(60),
      user_agent TEXT
    );
    CREATE TABLE IF NOT EXISTS answers (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      attempt_id UUID REFERENCES attempts(id) ON DELETE CASCADE,
      question_id UUID REFERENCES questions(id) ON DELETE CASCADE,
      answer JSONB,
      is_correct BOOLEAN,
      points_earned NUMERIC DEFAULT 0,
      created_at TIMESTAMPTZ DEFAULT now(),
      updated_at TIMESTAMPTZ DEFAULT now(),
      UNIQUE(attempt_id, question_id)
    );
    CREATE TABLE IF NOT EXISTS cheat_logs (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      attempt_id UUID REFERENCES attempts(id) ON DELETE CASCADE,
      event_type VARCHAR(60) NOT NULL,
      detail TEXT,
      created_at TIMESTAMPTZ DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS idx_attempts_room ON attempts(room_id);
    CREATE INDEX IF NOT EXISTS idx_attempts_participant ON attempts(participant_id);
    CREATE INDEX IF NOT EXISTS idx_answers_attempt ON answers(attempt_id);
    CREATE INDEX IF NOT EXISTS idx_questions_subject ON questions(subject_id);
    CREATE INDEX IF NOT EXISTS idx_cheat_attempt ON cheat_logs(attempt_id);
  `);

  const email = String(process.env.ADMIN_EMAIL || 'admin@myexam.id').toLowerCase();
  const password = process.env.ADMIN_PASSWORD || 'admin123';
  const exists = await pool.query('SELECT id FROM users WHERE email=$1', [email]);
  if (!exists.rows.length) {
    const hash = await bcrypt.hash(password, 12);
    await pool.query('INSERT INTO users(name,email,password_hash,role) VALUES($1,$2,$3,$4)', [
      process.env.ADMIN_NAME || 'Admin MyExam',
      email,
      hash,
      'admin',
    ]);
    console.log(`[MyExam] Seed admin dibuat: ${email}`);
  }
  console.log('[MyExam] Database siap');
}

module.exports = { pool, initDB };
