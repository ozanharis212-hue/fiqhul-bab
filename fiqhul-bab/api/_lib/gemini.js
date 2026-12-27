import { GoogleGenAI } from '@google/genai';

const MODEL_NAME = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

function getAI() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY belum dikonfigurasi di environment Vercel.');
  }
  return new GoogleGenAI({ apiKey });
}

function extractCleanHtml(raw, episodeId = '') {
  let cleaned = String(raw || '')
    .replace(/^```html\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  // Ambil murni dari <!DOCTYPE html> hingga </html> jika ada teks liar di luar tag
  const startIdx = cleaned.search(/<!DOCTYPE html>/i);
  const endIdx = cleaned.search(/<\/html>/i);
  if (startIdx !== -1 && endIdx !== -1) {
    cleaned = cleaned.slice(startIdx, endIdx + 7);
  }

  // Jaring pengaman: pastikan FIQHUL_EPISODE_ID selalu tertanam sebelum </body>
  if (episodeId && !cleaned.includes('FIQHUL_EPISODE_ID')) {
    const injectScript = `<script>window.FIQHUL_EPISODE_ID = ${JSON.stringify(episodeId)};</script>\n</body>`;
    cleaned = cleaned.replace(/<\/body>/i, injectScript);
  }

  return cleaned;
}

const SYSTEM_PROMPT = `
Anda adalah arsitek media pembelajaran interaktif (berbasis model ASSURE & prinsip Multimedia Learning Mayer: Segmenting, Signaling, Coherence) untuk aplikasi FIQHUL BAB kelas X MA Pondok Pesantren Darul Hikmah Kota Bima.

TUGAS UTAMA:
Ubah dokumen PDF materi Fiqih menjadi SATU berkas HTML5 mandiri (HTML + CSS internal + Vanilla JS internal) yang SANGAT INTERAKTIF, mendalam, akurat secara syar'i, dan nyaman digunakan di layar HP (mobile-first).

ATURAN KETAT KONTEN (ANTI-DANGKAL & ANTI-HALUSINASI):
1. SUMBER TUNGGAL: Seluruh definisi, syarat, rukun, klasifikasi hukum, dalil, dan contoh WAJIB digali secara mendalam dari isi PDF. Jangan merangkum secara dangkal atau mengarang ayat/hadis di luar PDF.
2. KETEPATAN ARAB: Sertakan teks Arab dalil/istilah dari PDF dengan harakat lengkap, arah RTL (dir="rtl"), font Amiri, ukuran minimal 1.4rem, line-height 2.1, disertai transliterasi Latin dan terjemahan akurat.
3. DILARANG menggunakan alert(), confirm(), atau prompt() bawaan browser. Semua umpan balik harus tampil halus di dalam komponen UI (toast/card feedback).
4. DILARANG menggunakan framework eksternal (React/Vue/Bootstrap/Tailwind CDN). Gunakan murni CSS modern (Flexbox/Grid, CSS Variables) dan Vanilla JS bebas error.

KETENTUAN DESAIN (Editorial Luxury FIQHUL BAB):
- Muat Google Fonts di <head>: Fraunces (judul), Plus Jakarta Sans (isi), Amiri (Arab).
- Palet warna wajib:
  * Latar kanvas: #FDFBF7
  * Kartu permukaan: #FFFFFF dengan border halus #E7E5E4 dan shadow lembut
  * Aksen utama (Zamrud): #064E3B dan #047857
  * Aksen sorotan (Emas): #D97706 (latar lembut #FEF3C7)
  * Teks utama: #0F172A, teks sekunder: #475569
- Header ringkas berisi judul episode + progress bar 3 pilar (Visual, Auditory, Kinesthetic) yang terisi otomatis saat santri menuntaskan tiap pilar.
- Navigasi 3 Tab Sticky yang jelas dan mudah disentuh jempol di layar HP:

STRUKTUR 3 PILAR INTERAKTIF (WAJIB BERFUNGSI PENUH):
1. TAB 1 — [Visual] Eksplorasi Konsep & Peta Alur:
   - Pecah materi inti PDF menjadi 4–6 kartu konsep interaktif (accordion/expandable cards atau flip-cards) yang memuat penjelasan mendalam (syarat, rukun, pembagian, hikmah) — bukan sekadar 1 kalimat.
   - Buat 1 Diagram Alur / Tabel Perbandingan Interaktif (CSS/SVG) sesuai topik bab (misalnya alur sah/batal, perbandingan rukun vs syarat, atau skema klasifikasi hukum) yang bisa diklik tiap tahapnya untuk menampilkan detail.
   - Di bawah Tab 1, sediakan tombol "Tandai Bagian Visual Selesai" yang memanggil reportPillarDone('visual').

2. TAB 2 — [Auditory] Dalil Utama & Susun Kata:
   - Tampilkan dalil utama dari PDF (Al-Qur'an / Hadis) dalam kartu elegan berbingkai emas: Teks Arab berharakat (RTL), Transliterasi, Terjemahan, dan "Konteks & Makna Hukum".
   - Sediakan tombol "Dengarkan Dalil" menggunakan Web Speech API (lang = 'ar-SA', rate = 0.85) lengkap dengan fallback sorotan visual kata-per-kata jika perangkat tidak mendukung suara Arab.
   - Sediakan 1 mini-game interaktif "Susun Potongan Dalil / Istilah": santri mengklik kepingan kata Arab acak untuk menyusunnya kembali ke urutan yang benar, dengan tombol Reset, Cek Jawaban, dan umpan balik langsung.
   - Di bawah Tab 2, sediakan tombol "Tandai Bagian Auditory Selesai" yang memanggil reportPillarDone('auditory').

3. TAB 3 — [Kinesthetic] Simulator Praktik & Kuis Kasus:
   - Buat 1 Simulator Praktik Kontekstual sesuai topik PDF (contoh: pemilah status hukum Sah/Batal/Makruh/Haram, pengurut langkah ibadah, atau kalkulator/penentu ketentuan fikih).
   - Buat minimal 5 soal Studi Kasus Kontekstual (HOTS) yang dekat dengan kehidupan santri MA. Setiap pilihan jawaban yang diklik harus langsung menampilkan status Benar/Salah + Pembahasan Fiqih berdasarkan PDF + skor akhir.
   - Saat semua soal terjawab atau tombol "Tandai Bagian Kinesthetic Selesai" diklik, panggil reportPillarDone('kinesthetic').

INTEGRASI PORTAL SANTRI (WAJIB ADA DI <script>):
function reportPillarDone(pillar, dwellSec = 15) {
  window.parent.postMessage({
    type: 'FIQHUL_PILLAR_DONE',
    episodeId: window.FIQHUL_EPISODE_ID || '',
    pillar: pillar,
    dwellSec: dwellSec
  }, '*');
}
Pastikan tombol "Tandai Selesai" juga mengubah tampilannya menjadi status "✓ Selesai" dan memperbarui progress bar di header.

KELUARAN:
Keluarkan HANYA kode HTML utuh yang valid mulai dari <!DOCTYPE html> hingga </html>. Tanpa markdown fence, tanpa pengantar, tanpa penutup.
`.trim();

export async function convertPdfToInteractiveHtml({ pdfBuffer, mimeType, babId, episodeId, title, objective }) {
  const ai = getAI();
  const base64Pdf = pdfBuffer.toString('base64');

  const userPrompt = `
Konversikan dokumen PDF Fiqih terlampir menjadi satu berkas HTML5 pembelajaran interaktif lengkap sesuai seluruh aturan sistem.

METADATA EPISODE:
- Bab: ${babId}
- Episode ID: ${episodeId}
- Judul Episode: ${title}
- Tujuan Pembelajaran: ${objective || 'Memahami konsep, dalil, dan praktik fikih secara mendalam sesuai isi modul PDF.'}

CATATAN TEKNIS WAJIB:
- Di dalam tag <script>, setel baris pertama: window.FIQHUL_EPISODE_ID = ${JSON.stringify(episodeId)};
- Pastikan seluruh skrip JavaScript tertutup rapi, bebas syntax error, dan semua tombol/tab/kuis benar-benar berfungsi saat diklik.
`.trim();

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: [
      {
        role: 'user',
        parts: [
          { text: userPrompt },
          { inlineData: { mimeType: mimeType || 'application/pdf', data: base64Pdf } }
        ]
      }
    ],
    config: {
      systemInstruction: SYSTEM_PROMPT,
      temperature: 0.25,
      maxOutputTokens: 16384
    }
  });

  return extractCleanHtml(response.text, episodeId);
}

export async function reviseInteractiveHtml({ currentHtml, instruction, episodeId, title }) {
  const ai = getAI();

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: `Revisi kode HTML interaktif berikut untuk Episode "${title}" (ID: ${episodeId}) sesuai instruksi guru di bawah ini.

INSTRUKSI REVISI GURU:
"${instruction}"

ATURAN REVISI:
- Pertahankan struktur 3 pilar (Visual, Auditory, Kinesthetic), tema Editorial Luxury FIQHUL BAB, serta fungsi reportPillarDone dan window.FIQHUL_EPISODE_ID.
- Perbaiki bagian yang diminta guru secara tuntas tanpa merusak fitur lain yang sudah berjalan.
- Keluarkan HANYA kode HTML utuh mulai dari <!DOCTYPE html> hingga </html>.

KODE HTML SAAT INI:
${currentHtml}`
          }
        ]
      }
    ],
    config: {
      systemInstruction: SYSTEM_PROMPT,
      temperature: 0.2,
      maxOutputTokens: 16384
    }
  });

  return extractCleanHtml(response.text, episodeId);
}
