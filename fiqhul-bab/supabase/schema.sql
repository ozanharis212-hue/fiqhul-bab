-- ============================================================
-- SKEMA DATABASE SUPABASE POSTGRESQL — FIQHUL BAB (V2)
-- ============================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Pengguna (Guru/Admin & Santri)
CREATE TABLE IF NOT EXISTS users (
  user_id TEXT PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  email TEXT UNIQUE,
  class_name TEXT DEFAULT '',
  nisn TEXT DEFAULT '',
  role TEXT NOT NULL CHECK (role IN ('Admin', 'Siswa')),
  is_verified BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_username ON users (LOWER(username));
CREATE INDEX IF NOT EXISTS idx_users_email ON users (LOWER(email));

-- 2. Sesi Login & Rate Limiting
CREATE TABLE IF NOT EXISTS sessions (
  token UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS login_attempts (
  identifier TEXT PRIMARY KEY,
  fail_count INTEGER DEFAULT 0,
  locked_until TIMESTAMPTZ
);

-- 3. Kelas
CREATE TABLE IF NOT EXISTS classes (
  class_id TEXT PRIMARY KEY,
  class_name TEXT UNIQUE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Kurikulum Bab 1–10 (Season 1 & Season 2)
CREATE TABLE IF NOT EXISTS curriculum_modules (
  bab_id INTEGER PRIMARY KEY,
  season INTEGER NOT NULL CHECK (season IN (1, 2)),
  title TEXT NOT NULL,
  episodes_count INTEGER NOT NULL DEFAULT 1,
  unlocked BOOLEAN NOT NULL DEFAULT FALSE
);

-- 5. Konten Episode Web Interaktif (Hasil Konversi PDF & Draf Guru)
CREATE TABLE IF NOT EXISTS episodes_interactive (
  episode_id TEXT PRIMARY KEY,
  bab_id INTEGER NOT NULL REFERENCES curriculum_modules(bab_id) ON DELETE CASCADE,
  order_num INTEGER NOT NULL DEFAULT 1,
  title TEXT NOT NULL,
  objective TEXT DEFAULT '',
  source_pdf_path TEXT DEFAULT '',
  source_pdf_name TEXT DEFAULT '',
  html_bundle TEXT NOT NULL,
  meta_json JSONB DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  version INTEGER NOT NULL DEFAULT 1,
  updated_by TEXT DEFAULT '',
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_episodes_bab ON episodes_interactive (bab_id, order_num);

-- 6. Progres Belajar 3 Pilar VAK Santri
CREATE TABLE IF NOT EXISTS learning_progress (
  progress_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  episode_id TEXT NOT NULL,
  pillar TEXT NOT NULL CHECK (pillar IN ('visual', 'auditory', 'kinesthetic')),
  status TEXT NOT NULL DEFAULT 'done',
  dwell_sec INTEGER DEFAULT 0,
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (user_id, episode_id, pillar)
);

-- 7. Bank Soal Berjenjang
CREATE TABLE IF NOT EXISTS questions (
  q_id TEXT PRIMARY KEY,
  category TEXT NOT NULL CHECK (category IN ('Harian', 'Mid', 'Akhir')),
  bab_id INTEGER NOT NULL REFERENCES curriculum_modules(bab_id) ON DELETE CASCADE,
  difficulty TEXT NOT NULL CHECK (difficulty IN ('Mudah', 'Sedang', 'Sulit')),
  question TEXT NOT NULL,
  options_json JSONB NOT NULL,
  correct_index INTEGER NOT NULL,
  rationale TEXT DEFAULT '',
  media_type TEXT DEFAULT 'none',
  media_url TEXT DEFAULT '',
  video_start TEXT DEFAULT '',
  video_end TEXT DEFAULT '',
  active BOOLEAN DEFAULT TRUE,
  created_by TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 8. Sesi & Riwayat Evaluasi Adaptif
CREATE TABLE IF NOT EXISTS eval_sessions (
  eval_key UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  scope TEXT NOT NULL,
  mode TEXT NOT NULL,
  qids_json JSONB NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS evaluation_logs (
  eval_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  scope TEXT NOT NULL,
  score NUMERIC(5,1) NOT NULL,
  kkm INTEGER NOT NULL DEFAULT 75,
  passed BOOLEAN NOT NULL,
  duration_sec INTEGER DEFAULT 0,
  num_q INTEGER DEFAULT 0,
  details_json JSONB DEFAULT '[]'::jsonb,
  shared BOOLEAN DEFAULT FALSE,
  reviewed BOOLEAN DEFAULT FALSE,
  submitted_at TIMESTAMPTZ DEFAULT NOW()
);

-- 9. Log Aktivitas, Audit, Catatan Guru, Buku Saku Dalil & Pengaturan
CREATE TABLE IF NOT EXISTS activity_logs (
  log_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  action_type TEXT NOT NULL,
  detail TEXT DEFAULT '',
  timestamp TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_log (
  audit_id TEXT PRIMARY KEY,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  target TEXT DEFAULT '',
  timestamp TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS teacher_notes (
  note_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  author TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS saved_dalil (
  save_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  episode_id TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (user_id, episode_id)
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS school_assets (
  doc_type TEXT PRIMARY KEY CHECK (doc_type IN ('LOGO', 'KOP')),
  file_path TEXT NOT NULL,
  file_name TEXT DEFAULT '',
  uploaded_by TEXT DEFAULT '',
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 10. Storage Buckets (PDF Modul, Media Soal, Aset Kop/Logo)
INSERT INTO storage.buckets (id, name, public)
VALUES
  ('modules', 'modules', FALSE),
  ('question-media', 'question-media', TRUE),
  ('school-assets', 'school-assets', TRUE)
ON CONFLICT (id) DO NOTHING;
