-- ============================================================
-- DATA AWAL (SEED) — FIQHUL BAB
-- Password bawaan akun demo: Admin@2026
-- SHA-256('Admin@2026') = e0735898987226d18d71c689610b6a5b2e1d364d24921e0a3f904843a56d023b
-- ============================================================

INSERT INTO users (user_id, username, password_hash, full_name, email, class_name, nisn, role, is_verified)
VALUES
  ('USR-ADMIN', 'admin', 'e0735898987226d18d71c689610b6a5b2e1d364d24921e0a3f904843a56d023b', 'Ustadz Ahmad Fauzan, S.Pd', 'guru@madrasah.sch.id', 'Guru Fiqih', '', 'Admin', TRUE),
  ('USR-STAFF', 'staff', 'e0735898987226d18d71c689610b6a5b2e1d364d24921e0a3f904843a56d023b', 'Santri Demo Kelas X', 'siswa@madrasah.sch.id', 'X-A', '0000000001', 'Siswa', TRUE)
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO classes (class_id, class_name)
VALUES
  ('CLS-XA', 'X-A'),
  ('CLS-XB', 'X-B')
ON CONFLICT (class_name) DO NOTHING;

INSERT INTO curriculum_modules (bab_id, season, title, episodes_count, unlocked)
VALUES
  (1, 1, 'Konsep Fikih & Ibadah', 2, TRUE),
  (2, 1, 'Pengurusan Jenazah', 3, TRUE),
  (3, 1, 'Zakat dan Hikmahnya', 3, TRUE),
  (4, 1, 'Haji dan Umrah', 3, TRUE),
  (5, 1, 'Qurban dan Aqiqah', 2, TRUE),
  (6, 2, 'Muamalah: Jual Beli & Khiyar', 1, FALSE),
  (7, 2, 'Riba, Bank & Asuransi Syariah', 1, FALSE),
  (8, 2, 'Syirkah & Mudharabah', 1, FALSE),
  (9, 2, 'Wakaf, Hibah & Hadiah', 1, FALSE),
  (10, 2, 'Pinjam-Meminjam & Gadai (Rahn)', 1, FALSE)
ON CONFLICT (bab_id) DO NOTHING;

INSERT INTO settings (key, value)
VALUES
  ('kkm', '75'),
  ('count_Harian', '5'),
  ('count_Mid', '10'),
  ('count_Akhir', '15'),
  ('time_Mudah', '45'),
  ('time_Sedang', '90'),
  ('time_Sulit', '150'),
  ('school_name', 'MA Pondok Pesantren Darul Hikmah Kota Bima')
ON CONFLICT (key) DO NOTHING;

INSERT INTO questions (q_id, category, bab_id, difficulty, question, options_json, correct_index, rationale, active, created_by)
VALUES
  ('Q-SEED1', 'Harian', 1, 'Mudah',
   'Manakah pernyataan yang paling tepat membedakan ibadah mahdah dan ghairu mahdah?',
   '["Ibadah mahdah tata caranya ditentukan langsung oleh syariat secara baku, sedangkan ghairu mahdah fleksibel selama sesuai prinsip syariah.","Ibadah mahdah hanya dilakukan di masjid, ghairu mahdah di rumah.","Ibadah ghairu mahdah tidak memerlukan niat ikhlas.","Ibadah mahdah boleh dimodifikasi sesuai budaya lokal."]'::jsonb,
   0, 'Ibadah mahdah (shalat, puasa, haji) bersifat tauqifi, sedangkan ghairu mahdah mencakup aktivitas baik yang diniatkan karena Allah (QS. Adz-Dzariyat: 56).', TRUE, 'system'),
  ('Q-SEED2', 'Harian', 3, 'Sedang',
   'Bu Fatimah menyimpan 100 gram emas murni selama 1 tahun (haul). Harga emas Rp 1.300.000/gram. Berapa zakat maal yang wajib dikeluarkan?',
   '["Rp 1.300.000 (1%)","Rp 3.250.000 (2,5%)","Rp 6.500.000 (5%)","Belum wajib zakat karena nishab emas 120 gram"]'::jsonb,
   1, 'Nishab emas 85 gram. 100 gram melebihi nishab dan telah haul, maka zakatnya 2,5% x (100 x Rp 1.300.000) = Rp 3.250.000.', TRUE, 'system'),
  ('Q-SEED3', 'Harian', 4, 'Mudah',
   'Manakah yang termasuk rukun haji?',
   '["Mabit di Muzdalifah","Melontar jumrah","Wukuf di Arafah","Tawaf wada"]'::jsonb,
   2, 'Wukuf di Arafah adalah rukun haji; mabit, melontar jumrah, dan tawaf wada termasuk wajib haji yang dapat diganti dam.', TRUE, 'system')
ON CONFLICT (q_id) DO NOTHING;
