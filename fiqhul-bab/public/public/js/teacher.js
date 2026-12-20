// ============================================================
// PANEL GURU — FIQHUL BAB V2
// ============================================================

window.TeacherApp = (() => {
  let state = {
    user: null,
    tab: 'overview', // 'overview' | 'materials' | 'students' | 'questions' | 'settings'
    students: [],
    classes: [],
    modules: [],
    episodes: [],
    evaluations: [],
    progress: [],
    questions: [],
    settings: {}
  };

  async function init(user) {
    state.user = user;
    await loadOverview();
  }

  async function loadOverview() {
    showLoader('Memuat Panel Guru...');
    try {
      const data = await apiFetch('/api/teacher?action=overview');
      state.students = data.students || [];
      state.classes = data.classes || [];
      state.modules = data.modules || [];
      state.episodes = data.episodes || [];
      state.evaluations = data.evaluations || [];
      state.progress = data.progress || [];
      state.questions = data.questions || [];
      state.settings = data.settings || {};
      render();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      hideLoader();
    }
  }

  function render() {
    const root = document.getElementById('view-teacher');
    if (!root) return;

    root.innerHTML = `
      <header class="sticky top-0 z-40 glass-nav">
        <div class="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <div class="flex items-center gap-3">
            <div class="w-9 h-9 rounded-xl bg-emerald-900 text-amber-400 flex items-center justify-center font-display font-bold">FB</div>
            <div>
              <h1 class="font-display text-lg font-bold text-emerald-900 leading-none">Panel Guru — FIQHUL BAB</h1>
              <p class="text-[11px] text-slate-500 mt-0.5">${esc(state.user?.full_name)}</p>
            </div>
          </div>
          <div class="flex items-center gap-2">
            <button onclick="TeacherApp.loadOverview()" class="p-2 rounded-xl hover:bg-emerald-900/5 text-emerald-900" title="Muat ulang">
              <i data-lucide="refresh-cw" class="w-4 h-4"></i>
            </button>
            <button onclick="logoutApp()" class="px-3 py-1.5 rounded-xl border border-emerald-900/20 text-xs font-semibold text-emerald-900 hover:bg-emerald-900 hover:text-amber-50 transition">
              Keluar
            </button>
          </div>
        </div>
        <div class="max-w-6xl mx-auto px-4 flex gap-1 overflow-x-auto pb-2">
          ${renderTabBtn('overview', 'layout-dashboard', 'Ringkasan')}
          ${renderTabBtn('materials', 'sparkles', 'Materi & PDF AI')}
          ${renderTabBtn('students', 'users', 'Santri & Kelas')}
          ${renderTabBtn('questions', 'help-circle', 'Bank Soal')}
          ${renderTabBtn('settings', 'settings', 'Pengaturan')}
        </div>
      </header>

      <main class="max-w-6xl mx-auto w-full px-4 py-6 flex-1 fade-in">
        ${state.tab === 'overview' ? renderOverviewTab() : ''}
        ${state.tab === 'materials' ? renderMaterialsTab() : ''}
        ${state.tab === 'students' ? renderStudentsTab() : ''}
        ${state.tab === 'questions' ? renderQuestionsTab() : ''}
        ${state.tab === 'settings' ? renderSettingsTab() : ''}
      </main>
    `;
    if (window.lucide) lucide.createIcons();
  }

  function renderTabBtn(tab, icon, label) {
    const active = state.tab === tab;
    return `
      <button onclick="TeacherApp.setTab('${tab}')" class="whitespace-nowrap px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition ${active ? 'bg-emerald-900 text-amber-50' : 'text-slate-600 hover:bg-emerald-900/5'}">
        <i data-lucide="${icon}" class="w-3.5 h-3.5"></i> ${label}
      </button>
    `;
  }

  function renderOverviewTab() {
    const pubCount = state.episodes.filter(e => e.status === 'published').length;
    const draftCount = state.episodes.filter(e => e.status === 'draft').length;
    const avgScore = state.evaluations.length
      ? (state.evaluations.reduce((s, e) => s + Number(e.score), 0) / state.evaluations.length).toFixed(1)
      : '-';

    return `
      <div class="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <div class="bezel-card rounded-2xl p-4">
          <div class="text-[11px] font-semibold text-slate-500">Total Santri</div>
          <div class="text-2xl font-display font-bold text-emerald-900 mt-1">${state.students.length}</div>
        </div>
        <div class="bezel-card rounded-2xl p-4">
          <div class="text-[11px] font-semibold text-slate-500">Episode Terbit / Draf</div>
          <div class="text-2xl font-display font-bold text-emerald-900 mt-1">${pubCount} / <span class="text-amber-600">${draftCount}</span></div>
        </div>
        <div class="bezel-card rounded-2xl p-4">
          <div class="text-[11px] font-semibold text-slate-500">Bank Soal Aktif</div>
          <div class="text-2xl font-display font-bold text-emerald-900 mt-1">${state.questions.filter(q => q.active).length}</div>
        </div>
        <div class="bezel-card rounded-2xl p-4">
          <div class="text-[11px] font-semibold text-slate-500">Rata-rata Evaluasi</div>
          <div class="text-2xl font-display font-bold text-emerald-900 mt-1">${avgScore}</div>
        </div>
      </div>

      <div class="bezel-card rounded-2xl p-5">
        <h3 class="font-display text-lg font-bold text-emerald-900 mb-3">Riwayat Evaluasi Santri Terbaru</h3>
        ${state.evaluations.length ? `
          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs">
              <thead>
                <tr class="border-b border-emerald-900/10 text-slate-500">
                  <th class="py-2 pr-3">Tanggal</th>
                  <th class="py-2 pr-3">Kategori</th>
                  <th class="py-2 pr-3">Skor</th>
                  <th class="py-2">Status</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-emerald-900/5">
                ${state.evaluations.slice(0, 15).map(ev => `
                  <tr>
                    <td class="py-2.5 pr-3">${formatDate(ev.submitted_at)}</td>
                    <td class="py-2.5 pr-3">${esc(ev.category)} (Bab ${esc(ev.scope)})</td>
                    <td class="py-2.5 pr-3 font-bold">${ev.score}</td>
                    <td class="py-2.5">
                      <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${ev.passed ? 'bg-emerald-100 text-emerald-900' : 'bg-red-100 text-red-700'}">
                        ${ev.passed ? 'Tuntas' : 'Remedial'}
                      </span>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        ` : `<p class="text-xs text-slate-500">Belum ada evaluasi yang dikerjakan santri.</p>`}
      </div>
    `;
  }

  function renderMaterialsTab() {
    return `
      <div class="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h2 class="font-display text-2xl font-bold text-emerald-900">Materi & Konversi PDF Interaktif</h2>
          <p class="text-xs text-slate-500">Unggah PDF modul guru → Gemini API mengubahnya menjadi draf aplikasi interaktif → tinjau, revisi, lalu terbitkan.</p>
        </div>
        <button onclick="TeacherApp.openConvertModal()" class="px-4 py-2.5 rounded-xl bg-emerald-900 text-amber-50 text-xs font-semibold flex items-center gap-2 hover:bg-emerald-800 shadow-sm">
          <i data-lucide="sparkles" class="w-4 h-4"></i> Konversi PDF Baru
        </button>
      </div>

      <div class="grid md:grid-cols-2 gap-4 mb-6">
        ${state.modules.map(m => {
          const eps = state.episodes.filter(e => e.bab_id === m.bab_id);
          return `
            <div class="bezel-card rounded-2xl p-4">
              <div class="flex items-start justify-between gap-2 mb-3">
                <div>
                  <span class="text-[10px] font-bold uppercase tracking-wider text-amber-700">Season ${m.season} • Bab ${m.bab_id}</span>
                  <h3 class="font-display text-base font-bold text-emerald-900">${esc(m.title)}</h3>
                </div>
                <button onclick="TeacherApp.toggleModule(${m.bab_id}, ${!m.unlocked})" class="px-2.5 py-1 rounded-lg text-[10px] font-bold border ${m.unlocked ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-slate-300 bg-slate-100 text-slate-600'}">
                  ${m.unlocked ? 'Terbuka (Klik Kunci)' : 'Terkunci (Klik Buka)'}
                </button>
              </div>
              <div class="space-y-2">
                ${eps.length ? eps.map(ep => `
                  <div class="rounded-xl bg-canvas border border-emerald-900/10 p-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div class="text-xs font-bold text-emerald-900">${esc(ep.episode_id)} — ${esc(ep.title)}</div>
                      <div class="text-[10px] text-slate-500 mt-0.5">
                        v${ep.version || 1} •
                        <span class="font-bold ${ep.status === 'published' ? 'text-emerald-700' : 'text-amber-700'}">
                          ${ep.status === 'published' ? 'TERBIT' : 'DRAF'}
                        </span>
                      </div>
                    </div>
                    <div class="flex items-center gap-1.5">
                      <button onclick="TeacherApp.openDraftEditor('${esc(ep.episode_id)}')" class="px-2.5 py-1 rounded-lg bg-amber-600 text-white text-[11px] font-semibold">
                        Pratinjau & Revisi
                      </button>
                      <button onclick="TeacherApp.togglePublish('${esc(ep.episode_id)}', '${ep.status === 'published' ? 'draft' : 'published'}')" class="px-2.5 py-1 rounded-lg border border-emerald-900/20 text-[11px] font-semibold text-emerald-900">
                        ${ep.status === 'published' ? 'Jadikan Draf' : 'Terbitkan'}
                      </button>
                    </div>
                  </div>
                `).join('') : `<p class="text-[11px] text-slate-400 italic">Belum ada episode di bab ini.</p>`}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  function renderStudentsTab() {
    return `
      <div class="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h2 class="font-display text-2xl font-bold text-emerald-900">Santri & Kelas</h2>
          <p class="text-xs text-slate-500">Akun santri diterbitkan langsung dari panel ini tanpa verifikasi email OTP.</p>
        </div>
        <div class="flex flex-wrap gap-2">
          <button onclick="TeacherApp.openAddClassModal()" class="px-3 py-2 rounded-xl border border-emerald-900/20 text-xs font-semibold text-emerald-900 hover:bg-emerald-50">+ Kelas</button>
          <button onclick="TeacherApp.openAddStudentModal()" class="px-3 py-2 rounded-xl border border-emerald-900/20 text-xs font-semibold text-emerald-900 hover:bg-emerald-50">+ Santri Satuan</button>
          <button onclick="TeacherApp.openBulkImportModal()" class="px-3.5 py-2 rounded-xl bg-emerald-900 text-amber-50 text-xs font-semibold hover:bg-emerald-800">Impor Massal 1 Kelas</button>
        </div>
      </div>

      <div class="bezel-card rounded-2xl p-5 overflow-x-auto">
        <table class="w-full text-left text-xs">
          <thead>
            <tr class="border-b border-emerald-900/10 text-slate-500">
              <th class="py-2 pr-3">Nama Lengkap</th>
              <th class="py-2 pr-3">Kelas</th>
              <th class="py-2 pr-3">Username</th>
              <th class="py-2 pr-3">NISN</th>
              <th class="py-2 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-emerald-900/5">
            ${state.students.map(s => `
              <tr>
                <td class="py-2.5 pr-3 font-semibold text-emerald-900">${esc(s.full_name)}</td>
                <td class="py-2.5 pr-3">${esc(s.class_name)}</td>
                <td class="py-2.5 pr-3 font-mono text-[11px]">${esc(s.username)}</td>
                <td class="py-2.5 pr-3">${esc(s.nisn || '-')}</td>
                <td class="py-2.5 text-right space-x-1">
                  <button onclick="TeacherApp.resetStudentPass('${esc(s.user_id)}', '${esc(s.full_name)}')" class="px-2 py-1 rounded-lg border border-amber-300 text-amber-800 text-[10px] font-semibold">Reset Sandi</button>
                  <button onclick="TeacherApp.openSendNoteModal('${esc(s.user_id)}', '${esc(s.full_name)}')" class="px-2 py-1 rounded-lg border border-emerald-200 text-emerald-900 text-[10px] font-semibold">Catatan</button>
                  <button onclick="TeacherApp.deleteStudent('${esc(s.user_id)}', '${esc(s.full_name)}')" class="px-2 py-1 rounded-lg border border-red-200 text-red-600 text-[10px] font-semibold">Hapus</button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function renderQuestionsTab() {
    return `
      <div class="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h2 class="font-display text-2xl font-bold text-emerald-900">Bank Soal Berjenjang</h2>
          <p class="text-xs text-slate-500">Bobot nilai: Mudah (1x), Sedang (2x), Sulit (3x).</p>
        </div>
        <button onclick="TeacherApp.openQuestionModal()" class="px-4 py-2 rounded-xl bg-emerald-900 text-amber-50 text-xs font-semibold">+ Tambah Soal</button>
      </div>
      <div class="space-y-3">
        ${state.questions.map(q => `
          <div class="bezel-card rounded-2xl p-4">
            <div class="flex items-center justify-between gap-2 mb-1">
              <div class="flex items-center gap-2">
                <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-900">Bab ${q.bab_id} • ${esc(q.category)}</span>
                <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">${esc(q.difficulty)}</span>
              </div>
              <span class="text-[10px] font-mono text-slate-400">${esc(q.q_id)}</span>
            </div>
            <p class="text-xs font-medium text-slate-800 mt-2">${esc(q.question)}</p>
            <p class="text-[11px] text-emerald-800 mt-1.5 font-semibold">Kunci: ${esc((q.options_json || [])[q.correct_index] || '-')}</p>
          </div>
        `).join('')}
      </div>
    `;
  }

  function renderSettingsTab() {
    return `
      <div class="max-w-lg bezel-card rounded-2xl p-6">
        <h2 class="font-display text-xl font-bold text-emerald-900 mb-4">Pengaturan Evaluasi & Madrasah</h2>
        <form onsubmit="TeacherApp.saveSettings(event)" class="space-y-3 text-xs">
          <div>
            <label class="block font-semibold text-emerald-900 mb-1">KKM (Nilai Ketuntasan)</label>
            <input name="kkm" type="number" value="${esc(state.settings.kkm || 75)}" class="w-full rounded-xl border border-emerald-900/20 px-3 py-2" />
          </div>
          <div class="grid grid-cols-3 gap-3">
            <div>
              <label class="block font-semibold text-emerald-900 mb-1">Soal Harian</label>
              <input name="count_Harian" type="number" value="${esc(state.settings.count_Harian || 5)}" class="w-full rounded-xl border border-emerald-900/20 px-3 py-2" />
            </div>
            <div>
              <label class="block font-semibold text-emerald-900 mb-1">Soal Mid</label>
              <input name="count_Mid" type="number" value="${esc(state.settings.count_Mid || 10)}" class="w-full rounded-xl border border-emerald-900/20 px-3 py-2" />
            </div>
            <div>
              <label class="block font-semibold text-emerald-900 mb-1">Soal Akhir</label>
              <input name="count_Akhir" type="number" value="${esc(state.settings.count_Akhir || 15)}" class="w-full rounded-xl border border-emerald-900/20 px-3 py-2" />
            </div>
          </div>
          <button type="submit" class="w-full rounded-xl bg-emerald-900 text-amber-50 font-semibold py-2.5 mt-2">Simpan Pengaturan</button>
        </form>
      </div>
    `;
  }

  // ===== MODAL KONVERSI PDF -> DRAF INTERAKTIF =====
  function openConvertModal() {
    openModal(`
      <div class="p-6">
        <h3 class="font-display text-xl font-bold text-emerald-900 mb-1">Konversi PDF ke Mikro-Aplikasi Interaktif</h3>
        <p class="text-xs text-slate-500 mb-4">File PDF diunggah langsung ke Supabase Storage (maks. 20 MB), lalu diproses Gemini API menjadi draf interaktif.</p>
        <form onsubmit="TeacherApp.submitConvertPdf(event)" class="space-y-3 text-xs">
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block font-semibold text-emerald-900 mb-1">Bab</label>
              <select name="babId" required class="w-full rounded-xl border border-emerald-900/20 px-3 py-2">
                ${state.modules.map(m => `<option value="${m.bab_id}">Bab ${m.bab_id} — ${esc(m.title)}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="block font-semibold text-emerald-900 mb-1">ID Episode</label>
              <input name="episodeId" required placeholder="Contoh: 1.1" class="w-full rounded-xl border border-emerald-900/20 px-3 py-2" />
            </div>
          </div>
          <div>
            <label class="block font-semibold text-emerald-900 mb-1">Judul Episode</label>
            <input name="title" required placeholder="Contoh: Konsep Dasar Fikih & Ibadah" class="w-full rounded-xl border border-emerald-900/20 px-3 py-2" />
          </div>
          <div>
            <label class="block font-semibold text-emerald-900 mb-1">Tujuan Pembelajaran</label>
            <textarea name="objective" rows="2" placeholder="Opsional..." class="w-full rounded-xl border border-emerald-900/20 px-3 py-2"></textarea>
          </div>
          <div>
            <label class="block font-semibold text-emerald-900 mb-1">File Modul PDF</label>
            <input name="pdfFile" type="file" accept="application/pdf" required class="w-full rounded-xl border border-emerald-900/20 px-3 py-2 bg-white" />
          </div>
          <div class="flex justify-end gap-2 pt-2">
            <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl border border-slate-300">Batal</button>
            <button type="submit" class="px-4 py-2 rounded-xl bg-emerald-900 text-amber-50 font-semibold">Unggah & Konversi</button>
          </div>
        </form>
      </div>
    `);
  }

  async function submitConvertPdf(e) {
    e.preventDefault();
    const form = e.target;
    const file = form.pdfFile.files[0];
    if (!file) return;

    const babId = Number(form.babId.value);
    const episodeId = form.episodeId.value.trim();
    const title = form.title.value.trim();
    const objective = form.objective.value.trim();

    closeModal();
    showLoader('Mengunggah PDF ke Supabase Storage...');
    try {
      const signed = await apiFetch('/api/episodes?action=signed-upload', {
        method: 'POST',
        body: { babId, fileName: file.name }
      });

      const uploadRes = await fetch(signed.signedUrl, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/pdf' },
        body: file
      });
      if (!uploadRes.ok) throw new Error('Gagal mengunggah PDF ke Supabase Storage.');

      showLoader('Gemini AI sedang menyusun mikro-aplikasi interaktif (±20-45 detik)...');
      await apiFetch('/api/episodes?action=convert-pdf', {
        method: 'POST',
        body: {
          babId,
          episodeId,
          title,
          objective,
          filePath: signed.filePath,
          fileName: file.name
        }
      });

      toast('Draf interaktif berhasil dibuat!', 'success');
      await loadOverview();
      openDraftEditor(episodeId);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      hideLoader();
    }
  }

  async function openDraftEditor(episodeId) {
    showLoader('Memuat pratinjau draf...');
    try {
      const res = await apiFetch(`/api/episodes?action=get&episodeId=${encodeURIComponent(episodeId)}`);
      const ep = res.episode;
      openModal(`
        <div class="p-4 sm:p-5">
          <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-emerald-900/10 mb-3">
            <div>
              <h3 class="font-display text-lg font-bold text-emerald-900">${esc(ep.episode_id)} — ${esc(ep.title)}</h3>
              <p class="text-[11px] text-slate-500">Versi ${ep.version || 1} • Status: <strong>${ep.status.toUpperCase()}</strong></p>
            </div>
            <div class="flex items-center gap-1.5">
              <button onclick="TeacherApp.downloadEpisode('${esc(ep.episode_id)}')" class="px-3 py-1.5 rounded-xl border border-emerald-900/20 text-xs font-semibold text-emerald-900">Unduh HTML</button>
              <button onclick="TeacherApp.togglePublish('${esc(ep.episode_id)}', 'published'); closeModal();" class="px-3 py-1.5 rounded-xl bg-emerald-900 text-amber-50 text-xs font-semibold">Terbitkan</button>
              <button onclick="closeModal()" class="p-1.5 rounded-xl text-slate-500 hover:bg-slate-100"><i data-lucide="x" class="w-4 h-4"></i></button>
            </div>
          </div>

          <iframe sandbox="allow-scripts" class="w-full h-[55vh] rounded-xl border border-emerald-900/15 bg-white mb-3" srcdoc="${esc(ep.html_bundle)}"></iframe>

          <form onsubmit="TeacherApp.submitRevision(event, '${esc(ep.episode_id)}')" class="flex gap-2">
            <input name="instruction" required placeholder="Instruksi revisi AI (misal: Tambahkan simulasi perhitungan zakat...)" class="flex-1 rounded-xl border border-emerald-900/20 px-3 py-2 text-xs" />
            <button type="submit" class="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-semibold">Revisi Draf</button>
          </form>
        </div>
      `, 'max-w-5xl');
      window.__LAST_PREVIEW_EP = ep;
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      hideLoader();
    }
  }

  async function submitRevision(e, episodeId) {
    e.preventDefault();
    const instruction = e.target.instruction.value.trim();
    if (!instruction) return;
    closeModal();
    showLoader('Gemini AI sedang merevisi draf...');
    try {
      await apiFetch('/api/episodes?action=revise-draft', {
        method: 'POST',
        body: { episodeId, instruction }
      });
      toast('Draf berhasil direvisi!', 'success');
      await loadOverview();
      openDraftEditor(episodeId);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      hideLoader();
    }
  }

  function downloadEpisode(episodeId) {
    if (window.__LAST_PREVIEW_EP && window.__LAST_PREVIEW_EP.episode_id === episodeId) {
      downloadTextFile(`${episodeId}.html`, window.__LAST_PREVIEW_EP.html_bundle);
    }
  }

  async function togglePublish(episodeId, status) {
    try {
      await apiFetch('/api/episodes?action=publish', {
        method: 'POST',
        body: { episodeId, status }
      });
      toast(status === 'published' ? 'Episode diterbitkan ke Portal Santri!' : 'Dikembalikan ke draf.', 'success');
      await loadOverview();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  async function toggleModule(babId, unlocked) {
    try {
      await apiFetch('/api/teacher?action=toggle-module', {
        method: 'POST',
        body: { babId, unlocked }
      });
      toast(`Bab ${babId} ${unlocked ? 'dibuka' : 'dikunci'}.`, 'success');
      await loadOverview();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  // ===== MODAL KELAS & SANTRI =====
  function openAddClassModal() {
    openModal(`
      <div class="p-6">
        <h3 class="font-display text-lg font-bold text-emerald-900 mb-3">Tambah Kelas Baru</h3>
        <form onsubmit="TeacherApp.submitAddClass(event)" class="space-y-3 text-xs">
          <input name="className" required placeholder="Contoh: X-C" class="w-full rounded-xl border border-emerald-900/20 px-3 py-2" />
          <div class="flex justify-end gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl border border-slate-300">Batal</button>
            <button type="submit" class="px-4 py-2 rounded-xl bg-emerald-900 text-amber-50 font-semibold">Simpan</button>
          </div>
        </form>
      </div>
    `);
  }

  async function submitAddClass(e) {
    e.preventDefault();
    try {
      await apiFetch('/api/teacher?action=add-class', {
        method: 'POST',
        body: { className: e.target.className.value.trim() }
      });
      closeModal();
      toast('Kelas berhasil ditambahkan.', 'success');
      await loadOverview();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  function openAddStudentModal() {
    openModal(`
      <div class="p-6">
        <h3 class="font-display text-lg font-bold text-emerald-900 mb-3">Tambah Santri Satuan</h3>
        <form onsubmit="TeacherApp.submitAddStudent(event)" class="space-y-3 text-xs">
          <input name="fullName" required placeholder="Nama Lengkap Santri" class="w-full rounded-xl border border-emerald-900/20 px-3 py-2" />
          <div class="grid grid-cols-2 gap-2">
            <select name="className" required class="rounded-xl border border-emerald-900/20 px-3 py-2">
              ${state.classes.map(c => `<option value="${esc(c.class_name)}">${esc(c.class_name)}</option>`).join('')}
            </select>
            <input name="nisn" placeholder="NISN (opsional)" class="rounded-xl border border-emerald-900/20 px-3 py-2" />
          </div>
          <div class="grid grid-cols-2 gap-2">
            <input name="username" placeholder="Username (opsional)" class="rounded-xl border border-emerald-900/20 px-3 py-2" />
            <input name="password" value="Santri@2026" class="rounded-xl border border-emerald-900/20 px-3 py-2" />
          </div>
          <div class="flex justify-end gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl border border-slate-300">Batal</button>
            <button type="submit" class="px-4 py-2 rounded-xl bg-emerald-900 text-amber-50 font-semibold">Buat Akun</button>
          </div>
        </form>
      </div>
    `);
  }

  async function submitAddStudent(e) {
    e.preventDefault();
    const f = e.target;
    try {
      const res = await apiFetch('/api/teacher?action=add-student', {
        method: 'POST',
        body: {
          fullName: f.fullName.value.trim(),
          className: f.className.value,
          nisn: f.nisn.value.trim(),
          username: f.username.value.trim(),
          password: f.password.value.trim()
        }
      });
      closeModal();
      toast(`Akun dibuat! Username: ${res.credentials.username} | Sandi: ${res.credentials.password}`, 'success');
      await loadOverview();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  function openBulkImportModal() {
    openModal(`
      <div class="p-6">
        <h3 class="font-display text-lg font-bold text-emerald-900 mb-1">Impor Massal Santri 1 Kelas</h3>
        <p class="text-[11px] text-slate-500 mb-3">Tempel satu santri per baris dengan format: <strong>Nama Lengkap | NISN</strong> (NISN opsional).</p>
        <form onsubmit="TeacherApp.submitBulkImport(event)" class="space-y-3 text-xs">
          <div class="grid grid-cols-2 gap-2">
            <select name="className" required class="rounded-xl border border-emerald-900/20 px-3 py-2">
              ${state.classes.map(c => `<option value="${esc(c.class_name)}">${esc(c.class_name)}</option>`).join('')}
            </select>
            <input name="defaultPassword" value="Santri@2026" required class="rounded-xl border border-emerald-900/20 px-3 py-2" />
          </div>
          <textarea name="bulkText" rows="7" required placeholder="Ahmad Fauzan | 0081234567&#10;Siti Aminah | 0081234568" class="w-full rounded-xl border border-emerald-900/20 px-3 py-2 font-mono"></textarea>
          <div class="flex justify-end gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl border border-slate-300">Batal</button>
            <button type="submit" class="px-4 py-2 rounded-xl bg-emerald-900 text-amber-50 font-semibold">Proses & Unduh CSV</button>
          </div>
        </form>
      </div>
    `);
  }

  async function submitBulkImport(e) {
    e.preventDefault();
    const f = e.target;
    const rows = f.bulkText.value
      .split('\n')
      .map(line => line.trim())
      .filter(Boolean)
      .map(line => {
        const [fullName, nisn] = line.split('|').map(s => (s || '').trim());
        return { fullName, nisn: nisn || '' };
      });

    try {
      const res = await apiFetch('/api/teacher?action=bulk-import-students', {
        method: 'POST',
        body: {
          className: f.className.value,
          defaultPassword: f.defaultPassword.value.trim(),
          rows
        }
      });
      closeModal();
      toast(`Berhasil membuat ${res.created.length} akun santri!`, 'success');
      if (res.created.length) {
        const csv = ['Nama Lengkap,Kelas,NISN,Username,Password']
          .concat(res.created.map(r => `"${r.fullName}","${r.className}","${r.nisn}","${r.username}","${r.password}"`))
          .join('\n');
        downloadTextFile(`akun-santri-${f.className.value}.csv`, csv, 'text/csv;charset=utf-8');
      }
      await loadOverview();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  async function resetStudentPass(userId, name) {
    const newPass = prompt(`Masukkan kata sandi baru untuk ${name}:`, 'Santri@2026');
    if (!newPass) return;
    try {
      await apiFetch('/api/auth?action=reset-student-password', {
        method: 'POST',
        body: { userId, newPassword: newPass }
      });
      toast(`Sandi ${name} direset ke: ${newPass}`, 'success');
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  async function deleteStudent(userId, name) {
    if (!confirm(`Hapus akun santri ${name}?`)) return;
    try {
      await apiFetch(`/api/teacher?action=delete-student&userId=${encodeURIComponent(userId)}`, { method: 'DELETE' });
      toast('Akun santri dihapus.', 'info');
      await loadOverview();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  function openSendNoteModal(userId, name) {
    openModal(`
      <div class="p-6">
        <h3 class="font-display text-lg font-bold text-emerald-900 mb-3">Catatan Pembinaan untuk ${esc(name)}</h3>
        <form onsubmit="TeacherApp.submitSendNote(event, '${esc(userId)}')" class="space-y-3 text-xs">
          <textarea name="message" rows="3" required placeholder="Tuliskan pesan penyemangat atau arahan belajar..." class="w-full rounded-xl border border-emerald-900/20 px-3 py-2"></textarea>
          <div class="flex justify-end gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl border border-slate-300">Batal</button>
            <button type="submit" class="px-4 py-2 rounded-xl bg-emerald-900 text-amber-50 font-semibold">Kirim Catatan</button>
          </div>
        </form>
      </div>
    `);
  }

  async function submitSendNote(e, userId) {
    e.preventDefault();
    try {
      await apiFetch('/api/teacher?action=send-note', {
        method: 'POST',
        body: { userId, message: e.target.message.value.trim() }
      });
      closeModal();
      toast('Catatan terkirim ke Portal Santri.', 'success');
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  function openQuestionModal() {
    openModal(`
      <div class="p-6">
        <h3 class="font-display text-lg font-bold text-emerald-900 mb-3">Tambah Soal Baru</h3>
        <form onsubmit="TeacherApp.submitQuestion(event)" class="space-y-2.5 text-xs">
          <div class="grid grid-cols-3 gap-2">
            <select name="bab_id" class="rounded-xl border border-emerald-900/20 px-2 py-2">
              ${state.modules.map(m => `<option value="${m.bab_id}">Bab ${m.bab_id}</option>`).join('')}
            </select>
            <select name="category" class="rounded-xl border border-emerald-900/20 px-2 py-2">
              <option>Harian</option><option>Mid</option><option>Akhir</option>
            </select>
            <select name="difficulty" class="rounded-xl border border-emerald-900/20 px-2 py-2">
              <option>Mudah</option><option>Sedang</option><option>Sulit</option>
            </select>
          </div>
          <textarea name="question" rows="2" required placeholder="Teks pertanyaan..." class="w-full rounded-xl border border-emerald-900/20 px-3 py-2"></textarea>
          <input name="opt0" required placeholder="Opsi A" class="w-full rounded-xl border border-emerald-900/20 px-3 py-2" />
          <input name="opt1" required placeholder="Opsi B" class="w-full rounded-xl border border-emerald-900/20 px-3 py-2" />
          <input name="opt2" required placeholder="Opsi C" class="w-full rounded-xl border border-emerald-900/20 px-3 py-2" />
          <input name="opt3" required placeholder="Opsi D" class="w-full rounded-xl border border-emerald-900/20 px-3 py-2" />
          <select name="correct_index" class="w-full rounded-xl border border-emerald-900/20 px-3 py-2">
            <option value="0">Kunci: A</option><option value="1">Kunci: B</option><option value="2">Kunci: C</option><option value="3">Kunci: D</option>
          </select>
          <input name="rationale" placeholder="Pembahasan singkat (opsional)" class="w-full rounded-xl border border-emerald-900/20 px-3 py-2" />
          <div class="flex justify-end gap-2 pt-2">
            <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl border border-slate-300">Batal</button>
            <button type="submit" class="px-4 py-2 rounded-xl bg-emerald-900 text-amber-50 font-semibold">Simpan Soal</button>
          </div>
        </form>
      </div>
    `);
  }

  async function submitQuestion(e) {
    e.preventDefault();
    const f = e.target;
    try {
      await apiFetch('/api/teacher?action=save-question', {
        method: 'POST',
        body: {
          question: {
            bab_id: Number(f.bab_id.value),
            category: f.category.value,
            difficulty: f.difficulty.value,
            question: f.question.value.trim(),
            options_json: [f.opt0.value.trim(), f.opt1.value.trim(), f.opt2.value.trim(), f.opt3.value.trim()],
            correct_index: Number(f.correct_index.value),
            rationale: f.rationale.value.trim()
          }
        }
      });
      closeModal();
      toast('Soal berhasil disimpan.', 'success');
      await loadOverview();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  async function saveSettings(e) {
    e.preventDefault();
    const f = e.target;
    try {
      await apiFetch('/api/teacher?action=save-settings', {
        method: 'POST',
        body: {
          settings: {
            kkm: f.kkm.value,
            count_Harian: f.count_Harian.value,
            count_Mid: f.count_Mid.value,
            count_Akhir: f.count_Akhir.value
          }
        }
      });
      toast('Pengaturan disimpan.', 'success');
      await loadOverview();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  return {
    init,
    loadOverview,
    setTab: (t) => { state.tab = t; render(); },
    openConvertModal,
    submitConvertPdf,
    openDraftEditor,
    submitRevision,
    downloadEpisode,
    togglePublish,
    toggleModule,
    openAddClassModal,
    submitAddClass,
    openAddStudentModal,
    submitAddStudent,
    openBulkImportModal,
    submitBulkImport,
    resetStudentPass,
    deleteStudent,
    openSendNoteModal,
    submitSendNote,
    openQuestionModal,
    submitQuestion,
    saveSettings
  };
})();
