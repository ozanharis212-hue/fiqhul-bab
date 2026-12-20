import crypto from 'node:crypto';
import { supabase } from './supabase.js';

export function sha256(text) {
  return crypto
    .createHash('sha256')
    .update(String(text || '').trim())
    .digest('hex')
    .toLowerCase();
}

export function normalizeId(val) {
  return String(val || '').trim().toLowerCase();
}

export async function getSession(req) {
  const authHeader = req.headers?.authorization || '';
  const token = authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : '';

  if (!token) return null;

  const { data: session, error } = await supabase
    .from('sessions')
    .select('token, user_id, role, expires_at')
    .eq('token', token)
    .maybeSingle();

  if (error || !session) return null;
  if (new Date(session.expires_at).getTime() < Date.now()) {
    await supabase.from('sessions').delete().eq('token', token);
    return null;
  }

  const { data: user } = await supabase
    .from('users')
    .select('user_id, username, full_name, email, class_name, nisn, role')
    .eq('user_id', session.user_id)
    .maybeSingle();

  if (!user) return null;
  return { ...session, user };
}

export async function checkRateLimit(identifier) {
  const key = normalizeId(identifier);
  const { data } = await supabase
    .from('login_attempts')
    .select('fail_count, locked_until')
    .eq('identifier', key)
    .maybeSingle();

  if (data?.locked_until && new Date(data.locked_until).getTime() > Date.now()) {
    const minsLeft = Math.ceil((new Date(data.locked_until).getTime() - Date.now()) / 60000);
    return { blocked: true, minsLeft };
  }
  return { blocked: false, failCount: data?.fail_count || 0 };
}

export async function recordLoginResult(identifier, success) {
  const key = normalizeId(identifier);
  if (success) {
    await supabase.from('login_attempts').delete().eq('identifier', key);
    return;
  }

  const { data } = await supabase
    .from('login_attempts')
    .select('fail_count')
    .eq('identifier', key)
    .maybeSingle();

  const nextCount = (data?.fail_count || 0) + 1;
  const lockedUntil = nextCount >= 5
    ? new Date(Date.now() + 15 * 60 * 1000).toISOString()
    : null;

  await supabase.from('login_attempts').upsert({
    identifier: key,
    fail_count: nextCount,
    locked_until: lockedUntil
  });
}

export async function writeAudit(actor, action, target = '') {
  await supabase.from('audit_log').insert({
    audit_id: 'AUD-' + crypto.randomUUID().slice(0, 8),
    actor,
    action,
    target
  });
}
