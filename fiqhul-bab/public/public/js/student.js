// ============================================================
// PORTAL SANTRI — FIQHUL BAB V2
// ============================================================

window.StudentApp = (() => {
  let state = {
    user: null,
    tab: 'home', // 'home' | 'dalil' | 'evals'
    modules: [],
    episodes: [],
    progress: [],
    savedDalil: [],
    notes: [],
    evaluations: [],
    settings: {},
    activeEpisode: null,
    evalSession: null
  };

  let messageBound = false;

  async function init(user) {
    state.user = user;
    if (!messageBound) {
      window.addEventListener('message', handleIframeMessage);
      messageBound = true;
    }
    await loadHome();
  }

  async function loadHome() {
    showLoader('Memuat portal santri...');
    try {
      const data = await apiFetch('/api/student?action=home');
      state.modules = data.modules || [];
      state.episodes = data.episodes || [];
      state.progress = data.progress || [];
      state.savedDalil = (data.savedDalil || []).map(d => d.episode_id);
      state.notes = data.notes || [];
      state.evaluations = data.evaluations || [];
      state.settings = data.settings || {};
      render();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      hideLoader();
    }
  }

  async function handleIframeMessage(event) {
    const msg = event.data;
    if (!msg || msg.type !== 'FIQHUL_PILLAR_DONE') return;

    const episodeId = msg.episodeId || state.activeEpisode?.episode_id;
    const pillar = msg.pillar;
    const dwellSec = Number(msg.dwellSec || 0);
    if (!episodeId || !['visual', 'auditory', 'kinesthetic'].includes(pillar)) return;

    try {
      await apiFetch('/api/student?action=mark-pillar', {
        method: 'POST',
        body: { episodeId, pillar, dwellSec }
      });

      const exists = state.progress.find(p => p.episode_id === episodeId && p.pillar === pillar);
      if (!exists) {
        state.progress.push({ episode_id: episodeId, pillar, status: 'done', dwell_sec: dwellSec });
      }
      const label = pillar === 'visual' ? 'Visual' : pillar === 'auditory' ? 'Auditory (Dalil)' : 'Kinesthetic (Praktik)';
      toast(`Pilar ${label} selesai & tercatat!`, 'success');
      updateEpisodePillarBadges();
    } catch (err) {
      console.error('Gagal mencatat pilar:', err);
    }
  }

  function getPillarsDone(episodeId) {
    return state.progress
      .filter(p => p.episode_id === episodeId && p.status === 'done')
      .map(p => p.pillar);
  }

  function updateEpisodePillarBadges() {
    if (!state.activeEpisode) return;
    const done = getPillarsDone(state.activeEpisode.episode_id);
    ['visual', 'auditory', 'kinesthetic'].forEach(p => {
      const el = document.getElementById(`badge-pillar-${p}`);
      if (!el) return;
      if (done.includes(p)) {
        el.className = 'px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-900 text-amber-50';
      } else {
        el.className = 'px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-500';
      }
    });
  }

  function render() {
    const root = document.getElementById('view-student');
    if (!root) return;

    if (state.evalSession) {
      root.innerHTML = renderActiveEval();
      if (window.lucide) lucide.createIcons();
      return;
    }

    if (state.activeEpisode) {
      root.innerHTML = renderEpisodeViewer();
      if (window.lucide) lucide.createIcons();
      return;
    }

    root.innerHTML = `
      <header class="sticky top-0 z-40 glass-nav">
        <div class="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
          <div class="flex items-center gap-3">
            <div class="w-9 h-9 rounded-xl bg-emerald-900 text-amber-400 flex items-center justify-center font-display font-bold">FB</div>
            <div>
              <h1 class="font-display text-lg font-bold text-emerald-900 leading-none">FIQHUL BAB</h1>
              <p class="text-[11px] text-slate-500 mt-0.5">${esc(state.user?.full_name)} • Kelas ${esc(state.user?.class_name)}</p>
            </div>
          </div>
          <div class="flex items-center gap-2">
            <button onclick="StudentApp.loadHome()" class="p-2 rounded-xl hover:bg-emerald-900/5 text-emerald-900" title="Muat ulang">
              <i data-lucide="refresh-cw" class="w-4 h-4"></i>
            </button>
            <button onclick="logoutApp()" class="px-3 py-1.5 rounded-xl border border-emerald-900/20 text-xs font-semibold text-emerald-900 hover:bg-emerald-900 hover:text-amber-50 transition">
              Keluar
            </button>
          </div>
        </div>
      </header>

      <main class="max-w-5xl mx-auto w-full px-4 py-6 pb-24 flex-1 fade-in">
        ${state.tab === 'home' ? renderHomeTab() : ''}
        ${state.tab === 'dalil' ? renderDalilTab() : ''}
        ${state.tab === 'evals' ? renderEvalsTab() : ''}
      </main>

      <nav class="fixed bottom-0 inset-x-0 z-40 glass-nav border-t border-emerald-900/10">
        <div class="max-w-md mx-auto grid grid-cols-3 h-16">
          ${renderNavBtn('home', 'book-open', 'Materi')}
          ${renderNavBtn('dalil', 'bookmark', 'Buku Saku')}
          ${renderNavBtn('evals', 'clipboard-check', 'Evaluasi')}
        </div>
      </nav>
    `;
    if (window.lucide) lucide.createIcons();
  }

  function renderNavBtn(tab, icon, label) {
    const active = state.tab === tab;
    return `
      <button onclick="StudentApp.setTab('${tab}')" class="flex flex-col items-center justify-center gap-1 ${active ? 'text-emerald-900 font-bold' : 'text-slate-400'}">
        <i data-lucide="${icon}" class="w-5 h-5"></i>
        <span class="text-[11px]">${label}</span>
      </button>
    `;
  }

  function renderHomeTab() {
    const totalEps = state.episodes.length;
    const completedPillars = state.progress.length;
    const avgScore = state.evaluations.length
      ? (state.evaluations.reduce((s, e) => s + Number(e.score), 0) / state.evaluations.length).toFixed(1)
      : '-';

    return `
      <section class="bezel-card rounded-3xl p-5 sm:p-6 bg-emerald-900 text-amber-50 mb-6 relative overflow-hidden">
        <p class="text-[11px] uppercase tracking-[0.2em] text-amber-300 font-semibold mb-1">Portal Belajar Santri</p>
        <h2 class="font-display text-2xl sm:text-3xl font-bold mb-1">Assalamu'alaikum, ${esc(state.user?.full_name)}</h2>
        <p class="text-xs text-emerald-100/90 max-w-xl">Selesaikan 3 pilar interaktif (Visual, Dalil/Auditory, dan Praktik/Kinesthetic) pada setiap episode sebelum mengikuti ujian resmi.</p>
        <div class="grid grid-cols-3 gap-3 mt-5">
          <div class="rounded-2xl bg-white/10 p-3">
            <div class="text-xl font-bold">${totalEps}</div>
            <div class="text-[11px] text-emerald-100">Episode Terbit</div>
          </div>
          <div class="rounded-2xl bg-white/10 p-3">
            <div class="text-xl font-bold">${completedPillars}</div>
            <div class="text-[11px] text-emerald-100">Pilar Tuntas</div>
          </div>
          <div class="rounded-2xl bg-white/10 p-3">
            <div class="text-xl font-bold">${avgScore}</div>
            <div class="text-[11px] text-emerald-100">Rata-rata Skor</div>
          </div>
        </div>
      </section>

      ${state.notes.length ? `
        <section class="bezel-card rounded-2xl p-4 mb-6 border-l-4 border-l-amber-500">
          <h3 class="text-xs font-bold uppercase tracking-wider text-amber-700 mb-2 flex items-center gap-1.5">
            <i data-lucide="message-square-heart" class="w-4 h-4"></i> Catatan Pembinaan Guru
          </h3>
          <div class="space-y-2">
            ${state.notes.map(n => `
              <div class="text-xs text-slate-700 bg-amber-50/70 rounded-xl p-3">
                <p class="font-medium">"${esc(n.message)}"</p>
                <p class="text-[10px] text-slate-500 mt-1">— ${esc(n.author)} • ${formatDate(n.created_at)}</p>
              </div>
            `).join('')}
          </div>
        </section>
      ` : ''}

      <div class="space-y-4">
        ${state.modules.map(m => {
          const eps = state.episodes.filter(e => e.bab_id === m.bab_id);
          return `
            <div class="bezel-card rounded-2xl p-5 ${m.unlocked ? '' : 'opacity-65'}">
              <div class="flex items-start justify-between gap-3 mb-3">
                <div>
                  <span class="text-[10px] font-bold uppercase tracking-widest ${m.season === 1 ? 'text-emerald-700' : 'text-amber-700'}">Season ${m.season} • Bab ${m.bab_id}</span>
                  <h3 class="font-display text-lg font-bold text-emerald-900">${esc(m.title)}</h3>
                </div>
                <span class="px-2.5 py-1 rounded-full text-[10px] font-bold ${m.unlocked ? 'bg-emerald-100 text-emerald-900' : 'bg-slate-200 text-slate-600'}">
                  ${m.unlocked ? 'Terbuka' : 'Terkunci'}
                </span>
              </div>

              ${m.unlocked ? `
                ${eps.length ? `
                  <div class="space-y-2.5">
                    ${eps.map(ep => {
                      const done = getPillarsDone(ep.episode_id);
                      const saved = state.savedDalil.includes(ep.episode_id);
                      return `
                        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-emerald-900/10 bg-canvas p-3.5">
                          <div>
                            <div class="text-xs font-bold text-emerald-900">${esc(ep.episode_id)} — ${esc(ep.title)}</div>
                            <div class="flex items-center gap-1.5 mt-1.5">
                              <span class="text-[10px] px-2 py-0.5 rounded-full ${done.includes('visual') ? 'bg-emerald-900 text-white' : 'bg-slate-200 text-slate-600'}">Visual</span>
                              <span class="text-[10px] px-2 py-0.5 rounded-full ${done.includes('auditory') ? 'bg-emerald-900 text-white' : 'bg-slate-200 text-slate-600'}">Dalil</span>
                              <span class="text-[10px] px-2 py-0.5 rounded-full ${done.includes('kinesthetic') ? 'bg-emerald-900 text-white' : 'bg-slate-200 text-slate-600'}">Praktik</span>
                            </div>
                          </div>
                          <div class="flex items-center gap-2">
                            <button onclick="StudentApp.toggleDalil('${esc(ep.episode_id)}')" class="p-2 rounded-lg border border-emerald-900/15 ${saved ? 'text-amber-600 bg-amber-50' : 'text-slate-400 hover:text-amber-600'}" title="Simpan ke Buku Saku">
                              <i data-lucide="bookmark" class="w-4 h-4"></i>
                            </button>
                            <button onclick="StudentApp.openEpisode('${esc(ep.episode_id)}')" class="px-3.5 py-2 rounded-xl bg-emerald-900 text-amber-50 text-xs font-semibold hover:bg-emerald-800 transition">
                              Belajar Interaktif
                            </button>
                          </div>
                        </div>
                      `;
                    }).join('')}
                  </div>
                ` : `<p class="text-xs text-slate-500 italic">Materi interaktif bab ini sedang disiapkan oleh guru.</p>`}
                <div class="mt-3 pt-3 border-t border-emerald-900/10 flex flex-wrap gap-2">
                  <button onclick="StudentApp.startEval('Harian', '${m.bab_id}', 'official')" class="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold">
                    Ujian Resmi Bab ${m.bab_id}
                  </button>
                  <button onclick="StudentApp.startEval('Harian', '${m.bab_id}', 'practice')" class="px-3 py-1.5 rounded-lg border border-emerald-900/20 text-emerald-900 text-xs font-semibold hover:bg-emerald-50">
                    Latihan Santai
                  </button>
                </div>
              ` : `<p class="text-xs text-slate-500">Bab ini akan dibuka oleh Ustadz/Ustadzah sesuai jadwal pembelajaran.</p>`}
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  function renderEpisodeViewer() {
    const ep = state.activeEpisode;
    const done = getPillarsDone(ep.episode_id);
    const pillCls = (p) => done.includes(p)
      ? 'px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-900 text-amber-50'
      : 'px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-500';

    return `
      <header class="sticky top-0 z-40 glass-nav px-4 py-3 flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-3">
          <button onclick="StudentApp.closeEpisode()" class="px-3 py-1.5 rounded-xl border border-emerald-900/20 text-xs font-semibold text-emerald-900 flex items-center gap-1 hover:bg-emerald-50">
            <i data-lucide="arrow-left" class="w-4 h-4"></i> Kembali
          </button>
          <div>
            <div class="text-xs font-bold text-emerald-900">${esc(ep.episode_id)} — ${esc(ep.title)}</div>
            <div class="flex items-center gap-1.5 mt-1">
              <span id="badge-pillar-visual" class="${pillCls('visual')}">Visual</span>
              <span id="badge-pillar-auditory" class="${pillCls('auditory')}">Auditory</span>
              <span id="badge-pillar-kinesthetic" class="${pillCls('kinesthetic')}">Kinesthetic</span>
            </div>
          </div>
        </div>
        <button onclick="StudentApp.downloadCurrentEpisode()" class="px-3 py-1.5 rounded-xl border border-emerald-900/20 text-xs font-semibold text-emerald-900 flex items-center gap-1 hover:bg-emerald-50">
          <i data-lucide="download" class="w-3.5 h-3.5"></i> Offline (.html)
        </button>
      </header>
      <div class="flex-1 w-full bg-white">
        <iframe
          id="episode-iframe"
          sandbox="allow-scripts"
          class="w-full h-[calc(100vh-68px)] border-0"
          title="${esc(ep.title)}"
          srcdoc="${esc(ep.html_bundle)}"
        ></iframe>
      </div>
    `;
  }

  function renderDalilTab() {
    const savedEps = state.episodes.filter(e => state.savedDalil.includes(e.episode_id));
    return `
      <h2 class="font-display text-2xl font-bold text-emerald-900 mb-1">Buku Saku Dalil</h2>
      <p class="text-xs text-slate-500 mb-5">Episode yang Anda tandai agar mudah dipelajari kembali.</p>
      ${savedEps.length ? `
        <div class="space-y-3">
          ${savedEps.map(ep => `
            <div class="bezel-card rounded-2xl p-4 flex items-center justify-between gap-3">
              <div>
                <div class="text-[11px] font-bold text-amber-700">Bab ${ep.bab_id} • ${esc(ep.episode_id)}</div>
                <div class="text-sm font-bold text-emerald-900">${esc(ep.title)}</div>
              </div>
              <div class="flex items-center gap-2">
                <button onclick="StudentApp.toggleDalil('${esc(ep.episode_id)}')" class="p-2 rounded-xl border border-red-200 text-red-600 hover:bg-red-50">
                  <i data-lucide="trash-2" class="w-4 h-4"></i>
                </button>
                <button onclick="StudentApp.openEpisode('${esc(ep.episode_id)}')" class="px-3.5 py-2 rounded-xl bg-emerald-900 text-amber-50 text-xs font-semibold">
                  Buka
                </button>
              </div>
            </div>
          `).join('')}
        </div>
      ` : `
        <div class="bezel-card rounded-2xl p-8 text-center text-slate-500 text-xs">
          Belum ada episode yang disimpan. Tekan ikon pita pada daftar materi untuk menyimpannya di sini.
        </div>
      `}
    `;
  }

  function renderEvalsTab() {
    return `
      <h2 class="font-display text-2xl font-bold text-emerald-900 mb-1">Riwayat Evaluasi</h2>
      <p class="text-xs text-slate-500 mb-5">KKM saat ini: <strong>${esc(state.settings.kkm || 75)}</strong>. Bobot soal: Mudah 1x, Sedang 2x, Sulit 3x.</p>
      ${state.evaluations.length ? `
        <div class="space-y-3">
          ${state.evaluations.map(ev => `
            <div class="bezel-card rounded-2xl p-4 flex items-center justify-between gap-3">
              <div>
                <div class="text-sm font-bold text-emerald-900">${esc(ev.category)} — Bab ${esc(ev.scope)}</div>
                <div class="text-[11px] text-slate-500">${formatDate(ev.submitted_at)} • ${ev.num_q} soal • ${ev.duration_sec} detik</div>
              </div>
              <div class="text-right">
                <div class="text-xl font-bold ${ev.passed ? 'text-emerald-800' : 'text-red-600'}">${ev.score}</div>
                <span class="text-[10px] font-bold px-2 py-0.5 rounded-full ${ev.passed ? 'bg-emerald-100 text-emerald-900' : 'bg-red-100 text-red-700'}">
                  ${ev.passed ? 'Tuntas' : 'Perlu Remedial'}
                </span>
              </div>
            </div>
          `).join('')}
        </div>
      ` : `
        <div class="bezel-card rounded-2xl p-8 text-center text-slate-500 text-xs">
          Belum ada riwayat evaluasi. Kerjakan ujian resmi atau latihan dari tab Materi.
        </div>
      `}
    `;
  }

  function renderActiveEval() {
    const es = state.evalSession;
    return `
      <header class="sticky top-0 z-40 glass-nav px-4 py-3 flex items-center justify-between">
        <div>
          <h2 class="font-display text-lg font-bold text-emerald-900">Evaluasi ${esc(es.category)} — Bab ${esc(es.scope)}</h2>
          <p class="text-[11px] text-slate-500">${es.questions.length} soal • KKM ${es.kkm}</p>
        </div>
        <button onclick="StudentApp.cancelEval()" class="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-600">Batal</button>
      </header>
      <main class="max-w-3xl mx-auto px-4 py-6 space-y-5">
        ${es.questions.map((q, idx) => `
          <div class="bezel-card rounded-2xl p-5">
            <div class="flex items-center justify-between mb-2">
              <span class="text-xs font-bold text-emerald-900">Soal ${idx + 1}</span>
              <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">${esc(q.difficulty)}</span>
            </div>
            <p class="text-sm font-medium text-slate-800 mb-4">${esc(q.question)}</p>
            <div class="space-y-2">
              ${(q.options || []).map((opt, oIdx) => {
                const selected = es.answers[q.q_id] === oIdx;
                return `
                  <button onclick="StudentApp.selectAnswer('${esc(q.q_id)}', ${oIdx})" class="w-full text-left rounded-xl border px-4 py-3 text-xs transition ${selected ? 'border-emerald-900 bg-emerald-900 text-amber-50 font-semibold' : 'border-emerald-900/15 bg-white hover:bg-emerald-50 text-slate-700'}">
                    ${String.fromCharCode(65 + oIdx)}. ${esc(opt)}
                  </button>
                `;
              }).join('')}
            </div>
          </div>
        `).join('')}

        <button onclick="StudentApp.submitEval()" class="w-full rounded-2xl bg-emerald-900 hover:bg-emerald-800 text-amber-50 font-bold py-3.5 text-sm shadow-md">
          Kirim Jawaban & Lihat Skor
        </button>
      </main>
    `;
  }

  async function openEpisode(episodeId) {
    showLoader('Membuka modul interaktif...');
    try {
      const res = await apiFetch(`/api/episodes?action=get&episodeId=${encodeURIComponent(episodeId)}`);
      state.activeEpisode = res.episode;
      render();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      hideLoader();
    }
  }

  function closeEpisode() {
    state.activeEpisode = null;
    render();
  }

  function downloadCurrentEpisode() {
    if (!state.activeEpisode) return;
    downloadTextFile(`${state.activeEpisode.episode_id}-${state.activeEpisode.title.replace(/[^a-z0-9]/gi, '_')}.html`, state.activeEpisode.html_bundle);
  }

  async function toggleDalil(episodeId) {
    try {
      const res = await apiFetch('/api/student?action=toggle-dalil', {
        method: 'POST',
        body: { episodeId }
      });
      if (res.saved) {
        if (!state.savedDalil.includes(episodeId)) state.savedDalil.push(episodeId);
        toast('Disimpan ke Buku Saku Dalil.', 'success');
      } else {
        state.savedDalil = state.savedDalil.filter(id => id !== episodeId);
        toast('Dihapus dari Buku Saku Dalil.', 'info');
      }
      render();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  async function startEval(category, scope, mode) {
    showLoader('Menyiapkan soal evaluasi...');
    try {
      const res = await apiFetch('/api/student?action=start-eval', {
        method: 'POST',
        body: { category, scope, mode }
      });
      state.evalSession = {
        evalKey: res.evalKey,
        category,
        scope,
        mode,
        kkm: res.kkm,
        questions: res.questions,
        answers: {},
        startedAt: Date.now()
      };
      render();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      hideLoader();
    }
  }

  function selectAnswer(qId, idx) {
    if (!state.evalSession) return;
    state.evalSession.answers[qId] = idx;
    render();
  }

  function cancelEval() {
    state.evalSession = null;
    render();
  }

  async function submitEval() {
    if (!state.evalSession) return;
    const durationSec = Math.round((Date.now() - state.evalSession.startedAt) / 1000);
    showLoader('Menilai jawaban...');
    try {
      const res = await apiFetch('/api/student?action=submit-eval', {
        method: 'POST',
        body: {
          evalKey: state.evalSession.evalKey,
          answers: state.evalSession.answers,
          durationSec
        }
      });
      const r = res.result;
      state.evalSession = null;
      await loadHome();
      openModal(`
        <div class="p-6 text-center">
          <div class="w-16 h-16 mx-auto rounded-full flex items-center justify-center mb-3 ${r.passed ? 'bg-emerald-100 text-emerald-900' : 'bg-red-100 text-red-700'}">
            <i data-lucide="${r.passed ? 'award' : 'alert-circle'}" class="w-8 h-8"></i>
          </div>
          <h3 class="font-display text-2xl font-bold text-emerald-900">Skor Anda: ${r.score}</h3>
          <p class="text-xs font-semibold mt-1 ${r.passed ? 'text-emerald-700' : 'text-red-600'}">
            ${r.passed ? 'Alhamdulillah, Tuntas KKM!' : 'Belum mencapai KKM. Silakan pelajari kembali materinya.'}
          </p>
          <div class="mt-4 text-left max-h-60 overflow-y-auto space-y-2">
            ${(r.details_json || []).map((d, i) => `
              <div class="rounded-xl p-3 text-xs border ${d.isCorrect ? 'border-emerald-200 bg-emerald-50' : 'border-red-200 bg-red-50'}">
                <div class="font-bold">Soal ${i + 1} (${esc(d.difficulty)}) — ${d.isCorrect ? 'Benar' : 'Kurang tepat'}</div>
                ${d.rationale ? `<p class="text-slate-600 mt-1">${esc(d.rationale)}</p>` : ''}
              </div>
            `).join('')}
          </div>
          <button onclick="closeModal()" class="mt-5 w-full py-2.5 rounded-xl bg-emerald-900 text-amber-50 text-xs font-semibold">Tutup</button>
        </div>
      `);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      hideLoader();
    }
  }

  return {
    init,
    loadHome,
    setTab: (t) => { state.tab = t; render(); },
    openEpisode,
    closeEpisode,
    downloadCurrentEpisode,
    toggleDalil,
    startEval,
    selectAnswer,
    cancelEval,
    submitEval
  };
})();
