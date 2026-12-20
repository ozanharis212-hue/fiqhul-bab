import crypto from 'node:crypto';
import { supabase, sendJson, handleOptions } from './_lib/supabase.js';
import { getSession, sha256, normalizeId, writeAudit } from './_lib/auth.js';

function makeUsername(fullName, nisn) {
  const cleanNisn = String(nisn || '').replace(/[^0-9]/g, '');
  if (cleanNisn.length >= 6) return cleanNisn;
  const slug = String(fullName || 'santri')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 12);
  return `${slug}${Math.floor(100 + Math.random() * 900)}`;
}

export default async function handler(req, res) {
  if (handleOptions(req, res)) return;

  const action = req.query.action || req.body?.action || '';

  try {
    const session = await getSession(req);
    if (!session) return sendJson(res, 401, { ok: false, error: 'Sesi tidak valid.' });
    if (session.role !== 'Admin') {
      return sendJson(res, 403, { ok: false, error: 'Akses khusus guru.' });
    }

    // 1. RINGKASAN DASHBOARD GURU
    if (req.method === 'GET' && action === 'overview') {
      const [
        { data: students },
        { data: classes },
        { data: modules },
        { data: episodes },
        { data: evals },
        { data: progress },
        { data: questions },
        { data: settingsRows }
      ] = await Promise.all([
        supabase.from('users').select('user_id, username, full_name, email, class_name, nisn, created_at').eq('role', 'Siswa').order('class_name').order('full_name'),
        supabase.from('classes').select('*').order('class_name'),
        supabase.from('curriculum_modules').select('*').order('bab_id'),
        supabase.from('episodes_interactive').select('episode_id, bab_id, title, status, version, updated_at').order('bab_id').order('order_num'),
        supabase.from('evaluation_logs').select('*').order('submitted_at', { ascending: false }).limit(200),
        supabase.from('learning_progress').select('user_id, episode_id, pillar, dwell_sec'),
        supabase.from('questions').select('*').order('bab_id').order('created_at', { ascending: false }),
        supabase.from('settings').select('*')
      ]);

      const settings = {};
      (settingsRows || []).forEach(r => { settings[r.key] = r.value; });

      return sendJson(res, 200, {
        ok: true,
        students: students || [],
        classes: classes || [],
        modules: modules || [],
        episodes: episodes || [],
        evaluations: evals || [],
        progress: progress || [],
        questions: questions || [],
        settings
      });
    }

    // 2. TAMBAH KELAS
    if (req.method === 'POST' && action === 'add-class') {
      const className = String(req.body?.className || '').trim();
      if (!className) return sendJson(res, 400, { ok: false, error: 'Nama kelas wajib diisi.' });

      const { data, error } = await supabase
        .from('classes')
        .insert({ class_id: 'CLS-' + crypto.randomUUID().slice(0, 6).toUpperCase(), class_name: className })
        .select('*')
        .single();

      if (error) return sendJson(res, 400, { ok: false, error: 'Kelas sudah ada atau gagal disimpan.' });
      await writeAudit(session.user.username, 'add_class', className);
      return sendJson(res, 200, { ok: true, class: data });
    }

    // 3. TAMBAH SANTRI SATUAN
    if (req.method === 'POST' && action === 'add-student') {
      const fullName = String(req.body?.fullName || '').trim();
      const className = String(req.body?.className || '').trim();
      const nisn = String(req.body?.nisn || '').trim();
      const rawUsername = normalizeId(req.body?.username) || makeUsername(fullName, nisn);
      const plainPassword = String(req.body?.password || 'Santri@2026').trim();

      if (!fullName || !className) {
        return sendJson(res, 400, { ok: false, error: 'Nama lengkap dan kelas wajib diisi.' });
      }

      const userId = 'USR-' + crypto.randomUUID().slice(0, 8).toUpperCase();
      const { data, error } = await supabase
        .from('users')
        .insert({
          user_id: userId,
          username: rawUsername,
          password_hash: sha256(plainPassword),
          full_name: fullName,
          email: req.body?.email ? normalizeId(req.body.email) : null,
          class_name: className,
          nisn,
          role: 'Siswa',
          is_verified: true
        })
        .select('user_id, username, full_name, class_name, nisn')
        .single();

      if (error) return sendJson(res, 400, { ok: false, error: 'Username/email sudah digunakan.' });
      await writeAudit(session.user.username, 'add_student', `${fullName} (${className})`);

      return sendJson(res, 200, {
        ok: true,
        student: data,
        credentials: { username: rawUsername, password: plainPassword }
      });
    }

    // 4. IMPOR MASSAL SANTRI 1 KELAS
    if (req.method === 'POST' && action === 'bulk-import-students') {
      const className = String(req.body?.className || '').trim();
      const defaultPassword = String(req.body?.defaultPassword || 'Santri@2026').trim();
      const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];

      if (!className || rows.length === 0) {
        return sendJson(res, 400, { ok: false, error: 'Pilih kelas dan masukkan minimal 1 santri.' });
      }

      const created = [];
      const failed = [];
      const passHash = sha256(defaultPassword);

      for (const row of rows) {
        const fullName = String(row?.fullName || '').trim();
        const nisn = String(row?.nisn || '').trim();
        if (!fullName) continue;

        const username = makeUsername(fullName, nisn);
        const userId = 'USR-' + crypto.randomUUID().slice(0, 8).toUpperCase();

        const { error } = await supabase.from('users').insert({
          user_id: userId,
          username,
          password_hash: passHash,
          full_name: fullName,
          class_name: className,
          nisn,
          role: 'Siswa',
          is_verified: true
        });

        if (error) {
          failed.push({ fullName, nisn, reason: 'Username/NISN duplikat' });
        } else {
          created.push({ user_id: userId, fullName, nisn, className, username, password: defaultPassword });
        }
      }

      await writeAudit(session.user.username, 'bulk_import_students', `${created.length} santri -> ${className}`);
      return sendJson(res, 200, { ok: true, created, failed });
    }

    // 5. HAPUS SANTRI
    if (req.method === 'DELETE' && action === 'delete-student') {
      const userId = String(req.query.userId || req.body?.userId || '').trim();
      if (!userId) return sendJson(res, 400, { ok: false, error: 'userId wajib diisi.' });
      await supabase.from('users').delete().eq('user_id', userId).eq('role', 'Siswa');
      await writeAudit(session.user.username, 'delete_student', userId);
      return sendJson(res, 200, { ok: true });
    }

    // 6. BUKA / KUNCI BAB
    if (req.method === 'POST' && action === 'toggle-module') {
      const babId = Number(req.body?.babId);
      const unlocked = Boolean(req.body?.unlocked);
      if (!babId) return sendJson(res, 400, { ok: false, error: 'babId tidak valid.' });

      await supabase.from('curriculum_modules').update({ unlocked }).eq('bab_id', babId);
      await writeAudit(session.user.username, unlocked ? 'unlock_bab' : 'lock_bab', `Bab ${babId}`);
      return sendJson(res, 200, { ok: true });
    }

    // 7. TAMBAH / UBAH SOAL BANK SOAL
    if (req.method === 'POST' && action === 'save-question') {
      const q = req.body?.question || {};
      const qId = q.q_id || 'Q-' + crypto.randomUUID().slice(0, 8).toUpperCase();
      if (!q.question || !Array.isArray(q.options_json) || q.options_json.length < 2) {
        return sendJson(res, 400, { ok: false, error: 'Teks soal dan minimal 2 opsi jawaban wajib diisi.' });
      }

      const { data, error } = await supabase
        .from('questions')
        .upsert({
          q_id: qId,
          category: q.category || 'Harian',
          bab_id: Number(q.bab_id || 1),
          difficulty: q.difficulty || 'Mudah',
          question: String(q.question).trim(),
          options_json: q.options_json,
          correct_index: Number(q.correct_index || 0),
          rationale: String(q.rationale || '').trim(),
          active: q.active !== false,
          created_by: session.user.username
        })
        .select('*')
        .single();

      if (error) throw error;
      await writeAudit(session.user.username, 'save_question', qId);
      return sendJson(res, 200, { ok: true, question: data });
    }

    // 8. KIRIM CATATAN PEMBINAAN KE SANTRI
    if (req.method === 'POST' && action === 'send-note') {
      const userId = String(req.body?.userId || '').trim();
      const message = String(req.body?.message || '').trim();
      if (!userId || !message) {
        return sendJson(res, 400, { ok: false, error: 'Santri dan isi catatan wajib diisi.' });
      }

      const { data, error } = await supabase
        .from('teacher_notes')
        .insert({
          note_id: 'NOTE-' + crypto.randomUUID().slice(0, 8),
          user_id: userId,
          author: session.user.full_name,
          message
        })
        .select('*')
        .single();

      if (error) throw error;
      return sendJson(res, 200, { ok: true, note: data });
    }

    // 9. SIMPAN PENGATURAN
    if (req.method === 'POST' && action === 'save-settings') {
      const updates = req.body?.settings || {};
      const entries = Object.entries(updates).map(([key, value]) => ({
        key: String(key),
        value: String(value)
      }));

      if (entries.length > 0) {
        const { error } = await supabase.from('settings').upsert(entries);
        if (error) throw error;
      }
      await writeAudit(session.user.username, 'save_settings', Object.keys(updates).join(','));
      return sendJson(res, 200, { ok: true });
    }

    return sendJson(res, 404, { ok: false, error: 'Aksi teacher tidak ditemukan.' });
  } catch (err) {
    console.error('Teacher API Error:', err);
    return sendJson(res, 500, { ok: false, error: err.message || 'Kesalahan server internal.' });
  }
}
