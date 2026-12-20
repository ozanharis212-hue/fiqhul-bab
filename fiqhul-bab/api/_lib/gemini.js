import { GoogleGenAI } from '@google/genai';

function getAI() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY belum dikonfigurasi di environment Vercel.');
  }
  return new GoogleGenAI({ apiKey });
}

function cleanHtmlFence(raw) {
  return String(raw || '')
    .replace(/^```html\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
}

const SYSTEM_PROMPT = `
Anda adalah arsitek media pembelajaran interaktif (ASSURE & Multimedia Learning) untuk aplikasi FIQHUL BAB kelas X MA Pondok Pesantren Darul Hikmah Kota Bima.
Tugas Anda: mengubah materi PDF Fiqih yang diberikan menjadi SATU berkas HTML mandiri (HTML5 + CSS internal + Vanilla JS internal, tanpa dependensi eksternal yang diblokir) yang SANGAT interaktif, responsif mobile-first, dan mendalam.

Ketentuan Desain (Editorial Luxury FIQHUL BAB):
- Palet warna: latar kanvas #FDFBF7, aksen zamrud #064E3B & #047857, aksen emas #D97706, teks #0F172A.
- Tipografi sistem/Google Fonts: Fraunces (judul), Plus Jakarta Sans (isi), Amiri (teks Arab berharakat lengkap, arah RTL).
- Navigasi tab/menu bersih di bagian atas agar santri bisa menjelajahi:
  1. [Visual] Eksplorasi Konsep & Diagram Interaktif (kartu yang bisa diklik, peta alur/perbandingan dinamis, uraian mendalam agar tidak dangkal).
  2. [Auditory] Dalil Utama (ayat/hadis Arab berharakat lengkap, transliterasi latin, terjemahan, konteks/hikmah) + tombol dengarkan (menggunakan Web Speech API ar-SA dengan fallback sorotan kata) + latihan interaktif menyusun potongan kata Arab.
  3. [Kinesthetic] Simulator Praktik & Kuis Kasus Kontekstual (minimal 3-5 butir studi kasus/simulasi interaktif yang sesuai topik bab, misalnya kalkulator zakat, simulasi urutan manasik, atau pemilah hukum halal/haram/sah/batal) dengan umpan balik langsung.

WAJIB sertakan fungsi pelaporan progres otomatis ke Portal Santri:
function reportPillarDone(pillar, dwellSec = 10) {
  window.parent.postMessage({
    type: 'FIQHUL_PILLAR_DONE',
    episodeId: window.FIQHUL_EPISODE_ID || '',
    pillar: pillar, // 'visual' | 'auditory' | 'kinesthetic'
    dwellSec: dwellSec
  }, '*');
}
Panggil reportPillarDone('visual'), reportPillarDone('auditory'), dan reportPillarDone('kinesthetic') saat santri menuntaskan masing-masing bagian atau menekan tombol "Tandai Bagian Selesai".

Keluarkan HANYA kode HTML utuh mulai dari <!DOCTYPE html> hingga </html> tanpa teks penjelasan di luar kode.
`.trim();

export async function convertPdfToInteractiveHtml({ pdfBuffer, mimeType, babId, episodeId, title, objective }) {
  const ai = getAI();
  const base64Pdf = pdfBuffer.toString('base64');

  const userPrompt = `
Konversikan modul PDF Fiqih berikut menjadi mikro-aplikasi pembelajaran web interaktif lengkap.
- Bab: ${babId}
- Episode ID: ${episodeId}
- Judul Episode: ${title}
- Tujuan Pembelajaran: ${objective || 'Memahami konsep, dalil, dan praktik fikih sesuai isi modul PDF.'}

Di dalam tag <script>, pastikan Anda menyetel: window.FIQHUL_EPISODE_ID = "${episodeId}";
`.trim();

  const response = await ai.models.generateContent({
    model: 'gemini-3.5-flash-lite',
    contents: [
      {
        role: 'user',
        parts: [
          { text: SYSTEM_PROMPT + '\n\n' + userPrompt },
          { inlineData: { mimeType: mimeType || 'application/pdf', data: base64Pdf } }
        ]
      }
    ],
    config: {
      temperature: 0.4
    }
  });

  return cleanHtmlFence(response.text);
}

export async function reviseInteractiveHtml({ currentHtml, instruction, episodeId, title }) {
  const ai = getAI();

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: `${SYSTEM_PROMPT}

Revisi kode HTML interaktif berikut untuk Episode "${title}" (ID: ${episodeId}) sesuai instruksi guru:
INSTRUKSI REVISI GURU:
"${instruction}"

Pertahankan struktur pelaporan postMessage (FIQHUL_PILLAR_DONE) dan tema Editorial Luxury FIQHUL BAB.
Keluarkan HANYA kode HTML hasil revisi mulai dari <!DOCTYPE html> hingga </html>.

KODE HTML SAAT INI:
${currentHtml}`
          }
        ]
      }
    ],
    config: {
      temperature: 0.35
    }
  });

  return cleanHtmlFence(response.text);
}
