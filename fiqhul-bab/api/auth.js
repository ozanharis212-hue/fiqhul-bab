import crypto from 'node:crypto';
import { supabase, sendJson, handleOptions } from './_lib/supabase.js';
import {
  sha256,
  normalizeId,
  getSession,
  checkRateLimit,
  recordLoginResult,
  writeAudit
} from './_lib/auth.js';

export default async function handler(req, res) {
  if (handleOptions(req, res)) return;

  const action = req.query.action || req.body?.action || '';

  try {
    // 1. LOGIN
    if (req.method === 'POST' && action === 'login') {
      const identifier = normalizeId(req.body?.username || req.body?.identifier);
      const rawPassword = String(req.body?.password || '').trim();

      if (!identifier || !rawPassword) {
        return sendJson(res, 400, { ok: false, error: 'Username dan kata sandi wajib diisi.' });
      }

      const limit = await checkRateLimit(identifier);
      if (limit.blocked) {
        return sendJson(res, 429, {
          ok: false,
          error: `Terlalu banyak percobaan gagal. Coba lagi dalam ${limit.minsLeft} menit.`
        });
      }

      const { data: user, error } = await supabase
        .from('users')
        .select('*')
        .or(`username.eq.${identifier},email.eq.${identifier}`)
        .maybeSingle();

      const inputHash = sha256(rawPassword);
      const isMatch = user && user.password_hash.toLowerCase() === inputHash;

     if (error) {
  return sendJson(res, 500, { ok: false, error: 'DB Error: ' + error.message });
}
if (!user) {
  return sendJson(res, 401, { ok: false, error: 'User tidak ditemukan di DB (cek API Key / RLS).' });
}
if (!isMatch) {
  await recordLoginResult(identifier, false);
  return sendJson(res, 401, { ok: false, error: 'Hash sandi tidak cocok.' });
}

      await recordLoginResult(identifier, true);

      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      const { data: session, error: sessErr } = await supabase
        .from('sessions')
        .insert({
          user_id: user.user_id,
          role: user.role,
          expires_at: expiresAt
        })
        .select('token, expires_at')
        .single();

      if (sessErr) throw sessErr;

      await supabase.from('activity_logs').insert({
        log_id: 'LOG-' + crypto.randomUUID().slice(0, 8),
        user_id: user.user_id,
        action_type: 'login',
        detail: `Masuk sebagai ${user.role}`
      });

      return sendJson(res, 200, {
        ok: true,
        token: session.token,
        expiresAt: session.expires_at,
        user: {
          user_id: user.user_id,
          username: user.username,
          full_name: user.full_name,
          email: user.email,
          class_name: user.class_name,
          nisn: user.nisn,
          role: user.role
        }
      });
    }

    // 2. CEK SESI AKTIF
    if (req.method === 'GET' && action === 'me') {
      const session = await getSession(req);
      if (!session) return sendJson(res, 401, { ok: false, error: 'Sesi tidak valid atau telah berakhir.' });
      return sendJson(res, 200, { ok: true, user: session.user });
    }

    // 3. LOGOUT
    if (req.method === 'POST' && action === 'logout') {
      const authHeader = req.headers?.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (token) await supabase.from('sessions').delete().eq('token', token);
      return sendJson(res, 200, { ok: true });
    }

    // 4. UBAH KATA SANDI SENDIRI
    if (req.method === 'POST' && action === 'change-password') {
      const session = await getSession(req);
      if (!session) return sendJson(res, 401, { ok: false, error: 'Harap masuk kembali.' });

      const oldPass = String(req.body?.oldPassword || '').trim();
      const newPass = String(req.body?.newPassword || '').trim();
      if (newPass.length < 6) {
        return sendJson(res, 400, { ok: false, error: 'Kata sandi baru minimal 6 karakter.' });
      }

      const { data: user } = await supabase
        .from('users')
        .select('password_hash')
        .eq('user_id', session.user_id)
        .single();

      if (!user || user.password_hash.toLowerCase() !== sha256(oldPass)) {
        return sendJson(res, 400, { ok: false, error: 'Kata sandi lama tidak sesuai.' });
      }

      await supabase
        .from('users')
        .update({ password_hash: sha256(newPass) })
        .eq('user_id', session.user_id);

      return sendJson(res, 200, { ok: true, message: 'Kata sandi berhasil diperbarui.' });
    }

    // 5. RESET SANDI SANTRI OLEH GURU
    if (req.method === 'POST' && action === 'reset-student-password') {
      const session = await getSession(req);
      if (!session || session.role !== 'Admin') {
        return sendJson(res, 403, { ok: false, error: 'Hanya guru yang dapat mereset kata sandi santri.' });
      }

      const targetUserId = String(req.body?.userId || '').trim();
      const newPassword = String(req.body?.newPassword || 'Santri@2026').trim();

      if (!targetUserId) return sendJson(res, 400, { ok: false, error: 'ID santri wajib diisi.' });

      await supabase
        .from('users')
        .update({ password_hash: sha256(newPassword) })
        .eq('user_id', targetUserId);

      await writeAudit(session.user.username, 'reset_password', targetUserId);
      return sendJson(res, 200, { ok: true, newPassword });
    }

    return sendJson(res, 404, { ok: false, error: 'Aksi auth tidak ditemukan.' });
  } catch (err) {
    console.error('Auth API Error:', err);
    return sendJson(res, 500, { ok: false, error: err.message || 'Kesalahan server internal.' });
  }
}
