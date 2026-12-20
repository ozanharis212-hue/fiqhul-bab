import crypto from 'node:crypto';
import { supabase, sendJson, handleOptions } from './_lib/supabase.js';
import { getSession } from './_lib/auth.js';

const WEIGHTS = { Mudah: 1, Sedang: 2, Sulit: 3 };

export default async function handler(req, res) {
  if (handleOptions(req, res)) return;

  const action = req.query.action || req.body?.action || '';

  try {
    const session = await getSession(req);
    if (!session) return sendJson(res, 401, { ok: false, error: 'Sesi tidak valid.' });
    const userId = session.user_id;

    // 1. DATA BERANDA PORTAL SANTRI
    if (req.method === 'GET' && action === 'home') {
      const [
        { data: modules },
        { data: episodes },
        { data: progress },
        { data: savedDalil },
        { data: notes },
        { data: evals },
        { data: settingsRows }
      ] = await Promise.all([
        supabase.from('curriculum_modules').select('*').order('bab_id'),
        supabase.from('episodes_interactive').select('episode_id, bab_id, order_num, title, objective, updated_at').eq('status', 'published').order('bab_id').order('order_num'),
        supabase.from('learning_progress').select('episode_id, pillar, status, dwell_sec, updated_at').eq('user_id', userId),
        supabase.from('saved_dalil').select('episode_id, created_at').eq('user_id', userId),
        supabase.from('teacher_notes').select('note_id, author, message, created_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(5),
        supabase.from('evaluation_logs').select('eval_id, category, scope, score, kkm, passed, duration_sec, num_q, submitted_at').eq('user_id', userId).order('submitted_at', { ascending: false }),
        supabase.from('settings').select('*')
      ]);

      const settings = {};
      (settingsRows || []).forEach(r => { settings[r.key] = r.value; });

      return sendJson(res, 200, {
        ok: true,
        user: session.user,
        modules: modules || [],
        episodes: episodes || [],
        progress: progress || [],
        savedDalil: savedDalil || [],
        notes: notes || [],
        evaluations: evals || [],
        settings
      });
    }

    // 2. CATAT PROGRES PILAR VAK
    if (req.method === 'POST' && action === 'mark-pillar') {
      const episodeId = String(req.body?.episodeId || '').trim();
      const pillar = String(req.body?.pillar || '').trim();
      const dwellSec = Math.max(0, Number(req.body?.dwellSec || 0));

      if (!episodeId || !['visual', 'auditory', 'kinesthetic'].includes(pillar)) {
        return sendJson(res, 400, { ok: false, error: 'episodeId atau pillar tidak valid.' });
      }

      const progressId = `PRG-${userId}-${episodeId}-${pillar}`;
      const { error } = await supabase.from('learning_progress').upsert({
        progress_id: progressId,
        user_id: userId,
        episode_id: episodeId,
        pillar,
        status: 'done',
        dwell_sec: dwellSec,
        updated_at: new Date().toISOString()
      });

      if (error) throw error;
      return sendJson(res, 200, { ok: true, episodeId, pillar });
    }

    // 3. SIMPAN / HAPUS DALIL KE BUKU SAKU
    if (req.method === 'POST' && action === 'toggle-dalil') {
      const episodeId = String(req.body?.episodeId || '').trim();
      if (!episodeId) return sendJson(res, 400, { ok: false, error: 'episodeId wajib diisi.' });

      const { data: existing } = await supabase
        .from('saved_dalil')
        .select('save_id')
        .eq('user_id', userId)
        .eq('episode_id', episodeId)
        .maybeSingle();

      if (existing) {
        await supabase.from('saved_dalil').delete().eq('save_id', existing.save_id);
        return sendJson(res, 200, { ok: true, saved: false });
      }

      await supabase.from('saved_dalil').insert({
        save_id: 'SAV-' + crypto.randomUUID().slice(0, 8),
        user_id: userId,
        episode_id: episodeId
      });
      return sendJson(res, 200, { ok: true, saved: true });
    }

    // 4. MULAI EVALUASI ADAPTIF
    if (req.method === 'POST' && action === 'start-eval') {
      const category = String(req.body?.category || 'Harian');
      const scope = String(req.body?.scope || '1');
      const mode = String(req.body?.mode || 'official');

      let qQuery = supabase.from('questions').select('*').eq('active', true);
      if (category === 'Harian') qQuery = qQuery.eq('bab_id', Number(scope));

      const { data: allQ, error } = await qQuery;
      if (error) throw error;
      if (!allQ || allQ.length === 0) {
        return sendJson(res, 404, { ok: false, error: 'Belum ada soal aktif untuk cakupan bab ini.' });
      }

      const { data: settingsRows } = await supabase.from('settings').select('*');
      const settings = {};
      (settingsRows || []).forEach(r => { settings[r.key] = r.value; });

      const maxCount = Number(settings[`count_${category}`] || 5);
      const selected = allQ
        .sort((a, b) => (WEIGHTS[a.difficulty] || 1) - (WEIGHTS[b.difficulty] || 1))
        .slice(0, maxCount);

      const { data: evalSession, error: esErr } = await supabase
        .from('eval_sessions')
        .insert({
          user_id: userId,
          category,
          scope,
          mode,
          qids_json: selected.map(q => q.q_id),
          expires_at: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString()
        })
        .select('eval_key')
        .single();

      if (esErr) throw esErr;

      const sanitized = selected.map(q => ({
        q_id: q.q_id,
        bab_id: q.bab_id,
        difficulty: q.difficulty,
        question: q.question,
        options: q.options_json,
        timeLimit: mode === 'official' ? Number(settings[`time_${q.difficulty}`] || 60) : 0
      }));

      return sendJson(res, 200, {
        ok: true,
        evalKey: evalSession.eval_key,
        kkm: Number(settings.kkm || 75),
        questions: sanitized
      });
    }

    // 5. KIRIM JAWABAN & HITUNG SKOR BERBOBOT
    if (req.method === 'POST' && action === 'submit-eval') {
      const { evalKey, answers = {}, durationSec = 0 } = req.body || {};
      if (!evalKey) return sendJson(res, 400, { ok: false, error: 'evalKey wajib diisi.' });

      const { data: es } = await supabase
        .from('eval_sessions')
        .select('*')
        .eq('eval_key', evalKey)
        .eq('user_id', userId)
        .maybeSingle();

      if (!es) return sendJson(res, 404, { ok: false, error: 'Sesi ujian tidak ditemukan.' });

      const { data: qRows } = await supabase
        .from('questions')
        .select('*')
        .in('q_id', es.qids_json);

      const { data: kkmRow } = await supabase.from('settings').select('value').eq('key', 'kkm').maybeSingle();
      const kkm = Number(kkmRow?.value || 75);

      let earned = 0;
      let totalWeight = 0;
      const details = [];

      for (const q of (qRows || [])) {
        const w = WEIGHTS[q.difficulty] || 1;
        totalWeight += w;
        const chosen = answers[q.q_id];
        const isCorrect = Number(chosen) === Number(q.correct_index);
        if (isCorrect) earned += w;
        details.push({
          q_id: q.q_id,
          difficulty: q.difficulty,
          chosen,
          correct: q.correct_index,
          isCorrect,
          rationale: q.rationale
        });
      }

      const score = totalWeight > 0 ? Math.round((earned / totalWeight) * 1000) / 10 : 0;
      const passed = score >= kkm;

      const { data: logRow, error: logErr } = await supabase
        .from('evaluation_logs')
        .insert({
          eval_id: 'EV-' + crypto.randomUUID().slice(0, 8).toUpperCase(),
          user_id: userId,
          category: es.category,
          scope: es.scope,
          score,
          kkm,
          passed,
          duration_sec: Number(durationSec || 0),
          num_q: (qRows || []).length,
          details_json: details
        })
        .select('*')
        .single();

      if (logErr) throw logErr;
      await supabase.from('eval_sessions').delete().eq('eval_key', evalKey);

      return sendJson(res, 200, { ok: true, result: logRow });
    }

    return sendJson(res, 404, { ok: false, error: 'Aksi student tidak ditemukan.' });
  } catch (err) {
    console.error('Student API Error:', err);
    return sendJson(res, 500, { ok: false, error: err.message || 'Kesalahan server internal.' });
  }
}
