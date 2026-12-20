import { supabase, sendJson, handleOptions } from './_lib/supabase.js';
import { getSession, writeAudit } from './_lib/auth.js';
import { convertPdfToInteractiveHtml, reviseInteractiveHtml } from './_lib/gemini.js';

export default async function handler(req, res) {
  if (handleOptions(req, res)) return;

  const action = req.query.action || req.body?.action || '';

  try {
    const session = await getSession(req);
    if (!session) return sendJson(res, 401, { ok: false, error: 'Sesi tidak valid.' });

    // 1. DAFTAR EPISODE
    if (req.method === 'GET' && action === 'list') {
      const babId = req.query.babId ? Number(req.query.babId) : null;
      let query = supabase
        .from('episodes_interactive')
        .select('episode_id, bab_id, order_num, title, objective, source_pdf_name, status, version, updated_at')
        .order('bab_id', { ascending: true })
        .order('order_num', { ascending: true });

      if (babId) query = query.eq('bab_id', babId);
      if (session.role !== 'Admin') query = query.eq('status', 'published');

      const { data, error } = await query;
      if (error) throw error;
      return sendJson(res, 200, { ok: true, episodes: data || [] });
    }

    // 2. DETAIL 1 EPISODE (termasuk html_bundle)
    if (req.method === 'GET' && action === 'get') {
      const episodeId = String(req.query.episodeId || '').trim();
      if (!episodeId) return sendJson(res, 400, { ok: false, error: 'episodeId wajib diisi.' });

      let query = supabase
        .from('episodes_interactive')
        .select('*')
        .eq('episode_id', episodeId);

      if (session.role !== 'Admin') query = query.eq('status', 'published');

      const { data, error } = await query.maybeSingle();
      if (error || !data) {
        return sendJson(res, 404, { ok: false, error: 'Episode tidak ditemukan atau belum diterbitkan.' });
      }
      return sendJson(res, 200, { ok: true, episode: data });
    }

    // ===== ENDPOINT KHUSUS GURU (ADMIN) =====
    if (session.role !== 'Admin') {
      return sendJson(res, 403, { ok: false, error: 'Akses khusus guru.' });
    }

    // 3. SIGNED UPLOAD URL (PDF hingga 20MB)
    if (req.method === 'POST' && action === 'signed-upload') {
      const babId = Number(req.body?.babId || 1);
      const rawName = String(req.body?.fileName || 'modul.pdf').replace(/[^a-zA-Z0-9._-]/g, '_');
      const filePath = `bab-${babId}/${Date.now()}-${rawName}`;

      const { data, error } = await supabase.storage
        .from('modules')
        .createSignedUploadUrl(filePath);

      if (error) throw error;
      return sendJson(res, 200, {
        ok: true,
        filePath,
        signedUrl: data.signedUrl,
        token: data.token
      });
    }

    // 4. KONVERSI PDF -> DRAF MIKRO-APLIKASI INTERAKTIF (GEMINI API)
    if (req.method === 'POST' && action === 'convert-pdf') {
      const { babId, episodeId, orderNum, title, objective, filePath, fileName } = req.body || {};
      if (!babId || !episodeId || !title || !filePath) {
        return sendJson(res, 400, { ok: false, error: 'Data bab, ID episode, judul, dan file PDF wajib lengkap.' });
      }

      const { data: pdfBlob, error: dlErr } = await supabase.storage
        .from('modules')
        .download(filePath);

      if (dlErr || !pdfBlob) {
        return sendJson(res, 404, { ok: false, error: 'File PDF tidak ditemukan di Supabase Storage.' });
      }

      const arrayBuf = await pdfBlob.arrayBuffer();
      const pdfBuffer = Buffer.from(arrayBuf);

      const htmlBundle = await convertPdfToInteractiveHtml({
        pdfBuffer,
        mimeType: 'application/pdf',
        babId: Number(babId),
        episodeId: String(episodeId).trim(),
        title: String(title).trim(),
        objective: String(objective || '').trim()
      });

      const { data: saved, error: upErr } = await supabase
        .from('episodes_interactive')
        .upsert({
          episode_id: String(episodeId).trim(),
          bab_id: Number(babId),
          order_num: Number(orderNum || 1),
          title: String(title).trim(),
          objective: String(objective || '').trim(),
          source_pdf_path: filePath,
          source_pdf_name: String(fileName || 'modul.pdf'),
          html_bundle: htmlBundle,
          status: 'draft',
          updated_by: session.user.username,
          updated_at: new Date().toISOString()
        })
        .select('*')
        .single();

      if (upErr) throw upErr;
      await writeAudit(session.user.username, 'convert_pdf_draft', episodeId);

      return sendJson(res, 200, { ok: true, episode: saved });
    }

    // 5. REVISI DRAF INTERAKTIF BERDASARKAN PROMPT GURU
    if (req.method === 'POST' && action === 'revise-draft') {
      const { episodeId, instruction } = req.body || {};
      if (!episodeId || !instruction) {
        return sendJson(res, 400, { ok: false, error: 'episodeId dan instruksi revisi wajib diisi.' });
      }

      const { data: existing, error: exErr } = await supabase
        .from('episodes_interactive')
        .select('*')
        .eq('episode_id', episodeId)
        .single();

      if (exErr || !existing) return sendJson(res, 404, { ok: false, error: 'Draf episode tidak ditemukan.' });

      const updatedHtml = await reviseInteractiveHtml({
        currentHtml: existing.html_bundle,
        instruction: String(instruction).trim(),
        episodeId: existing.episode_id,
        title: existing.title
      });

      const { data: saved, error: svErr } = await supabase
        .from('episodes_interactive')
        .update({
          html_bundle: updatedHtml,
          version: (existing.version || 1) + 1,
          updated_by: session.user.username,
          updated_at: new Date().toISOString()
        })
        .eq('episode_id', episodeId)
        .select('*')
        .single();

      if (svErr) throw svErr;
      await writeAudit(session.user.username, 'revise_draft', episodeId);

      return sendJson(res, 200, { ok: true, episode: saved });
    }

    // 6. TERBITKAN / KEMBALIKAN KE DRAF
    if (req.method === 'POST' && action === 'publish') {
      const { episodeId, status = 'published' } = req.body || {};
      if (!episodeId || !['draft', 'published'].includes(status)) {
        return sendJson(res, 400, { ok: false, error: 'Parameter publish tidak valid.' });
      }

      const { data: saved, error } = await supabase
        .from('episodes_interactive')
        .update({
          status,
          updated_by: session.user.username,
          updated_at: new Date().toISOString()
        })
        .eq('episode_id', episodeId)
        .select('episode_id, title, status, version, updated_at')
        .single();

      if (error) throw error;
      await writeAudit(session.user.username, `episode_${status}`, episodeId);
      return sendJson(res, 200, { ok: true, episode: saved });
    }

    return sendJson(res, 404, { ok: false, error: 'Aksi episodes tidak ditemukan.' });
  } catch (err) {
    console.error('Episodes API Error:', err);
    return sendJson(res, 500, { ok: false, error: err.message || 'Gagal memproses episode.' });
  }
}
