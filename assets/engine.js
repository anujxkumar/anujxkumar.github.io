/* Simulation engine: steps, tasks, hints, simulated clock, timed jobs, break-it mode. */
(function () {
  'use strict';
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  window.esc = esc;

  const E = (window.E = {
    kits: {},
    S: null,
    SC: null,
    job: null,
    toasts: [],

    fmtClock(m) {
      const d = Math.floor(m / 1440) + 1, h = Math.floor((m % 1440) / 60), mi = m % 60;
      return 'Day ' + d + ' · ' + String(h).padStart(2, '0') + ':' + String(mi).padStart(2, '0');
    },

    start(sc) {
      this.SC = sc;
      const S = (this.S = sc.init());
      Object.assign(S, { step: 0, clock: sc.startClock || 480, hints: 0, skips: 0, faults: 0, fixed: 0, t0: Date.now(), done: false, seen: {}, answers: {}, checks: {}, flags: {} });
      S.breakIt = new URLSearchParams(location.search).get('break') === '1';
      this.enter(0);
      this.bind();
      this.render();
    },

    restart(breakIt) {
      const u = new URL(location.href);
      u.searchParams.set('break', breakIt ? '1' : '0');
      location.href = u.toString();
    },

    enter(i) {
      const S = this.S;
      S.step = i;
      const st = this.SC.steps[i];
      if (st.app) S.app = st.app;
      S.hintTask = null;
      if (st.enter) st.enter(S, this);
    },

    step() { return this.SC.steps[this.S.step]; },
    tasks() { const S = this.S; return this.step().tasks.map((t) => Object.assign({}, t, { ok: !!t.done(S) })); },

    next() {
      if (this.S.step < this.SC.steps.length - 1) this.enter(this.S.step + 1);
      else { this.S.done = true; this.S.t1 = Date.now(); }
      this.render();
      const g = document.querySelector('.guide'); if (g) g.scrollTop = 0;
    },

    skip() {
      const st = this.step();
      if (st.auto) st.auto(this.S, this);
      this.S.skips++;
      this.toast('Step done for you. Look around the screens to see the result, then continue.');
    },

    toast(msg, kind) {
      const id = Math.random();
      this.toasts.push({ id, msg, kind: kind || 'info' }); if (this.toasts.length > 3) this.toasts.shift();
      this.renderToasts();
      setTimeout(() => { this.toasts = this.toasts.filter((t) => t.id !== id); this.renderToasts(); }, 5000);
    },

    renderToasts() {
      const el = document.getElementById('toasts');
      if (el) el.innerHTML = this.toasts.map((t) => '<div class="toast ' + t.kind + '" role="status">' + esc(t.msg) + '</div>').join('');
    },

    /* A timed job: real ms, simulated minutes. Blocks other actions while it runs. */
    runJob(o) {
      if (this.job) return false;
      const t0 = Date.now(), c0 = this.S.clock;
      this.job = { label: o.label, p: 0 };
      const iv = setInterval(() => {
        const p = Math.min(1, (Date.now() - t0) / (o.ms || 4000));
        this.job.p = p;
        this.S.clock = c0 + Math.round((o.min || 60) * p);
        if (o.tick) o.tick(p);
        if (p >= 1) { clearInterval(iv); this.job = null; if (o.done) o.done(); }
        this.render();
      }, 200);
      this.render();
      return true;
    },

    bind() {
      document.addEventListener('click', (e) => {
        const t = e.target.closest('[data-act]');
        if (!t || !document.getElementById('app').contains(t)) return;
        if (t.tagName === 'INPUT' && (t.type === 'checkbox' || t.type === 'radio')) return;
        e.preventDefault();
        this.act(t.dataset.act, t.dataset.arg, t);
      });
      document.addEventListener('change', (e) => {
        const t = e.target;
        if (t.id === 'brk') {
          this.S.breakIt = t.checked;
          this.toast(t.checked ? 'Break-it mode on: real-world problems will appear in the steps ahead.' : 'Break-it mode off.');
          this.render();
        } else if (t.matches('[data-act-change]')) {
          this.act(t.dataset.actChange, t.dataset.arg || t.value, t);
        }
      });
      document.addEventListener('keydown', (e) => {
        const t = e.target;
        if (e.key === 'Enter' && t.matches && t.matches('[data-enter]')) { e.preventDefault(); this.act(t.dataset.enter, t.dataset.arg || null, t); }
      });
      document.addEventListener('submit', (e) => e.preventDefault());
    },

    act(name, arg, el) {
      const S = this.S;
      if (this.job && name !== 'app') { this.toast('Wait for the running job to finish.'); return; }
      const form = el && el.closest ? el.closest('form') : null;
      const fd = form ? Object.fromEntries(new FormData(form)) : {};
      if (name === 'app') S.app = arg;
      else if (name === 'next') return this.next();
      else if (name === 'skip') this.skip();
      else if (name === 'restart') return this.restart(arg === '1');
      else if (name === 'hint') {
        const tk = this.step().tasks.find((t) => t.id === arg);
        if (tk && tk.hint) {
          if (tk.hint.app) S.app = tk.hint.app;
          if (tk.hint.nav) tk.hint.nav(S);
          S.hintTask = arg; S.hints++;
        }
      } else if (name === 'answer') {
        const inp = document.getElementById('q-' + arg);
        const tk = this.step().tasks.find((t) => t.id === arg);
        const v = inp ? inp.value.trim() : '';
        S.answers[arg] = v;
        if (tk && tk.q && !tk.q.check(v)) this.toast(tk.q.wrong || 'Not quite. Have another look.', 'warn');
      } else if (name === 'choose') {
        const [id, v] = String(arg).split('|');
        const tk = this.step().tasks.find((t) => t.id === id);
        S.answers[id] = v;
        if (tk && tk.q && !tk.q.check(v)) this.toast(tk.q.wrong || 'Not quite.', 'warn');
      } else if (name === 'check') {
        S.checks[arg] = !S.checks[arg];
      } else {
        const [kit, fn] = name.split('.');
        const k = this.kits[kit];
        if (k && k.actions[fn]) k.actions[fn](S, arg, fd, this, form, el);
      }
      if (S.hintTask) {
        const tk = this.step().tasks.find((t) => t.id === S.hintTask);
        if (!tk || tk.done(S)) S.hintTask = null;
      }
      this.render();
    },

    guideHTML(tasks) {
      const S = this.S, st = this.step(), n = this.SC.steps.length;
      const all = tasks.every((t) => t.ok);
      const firstOpen = tasks.findIndex((t) => !t.ok);
      const items = tasks.map((t, i) => {
        const cls = t.ok ? 'ok' : i === firstOpen ? 'now' : 'todo';
        const mark = t.ok ? '✓' : i === firstOpen ? '●' : '○';
        let extra = '';
        if (!t.ok && t.q && t.q.type === 'input') {
          extra = '<div class="qrow"><input class="in" id="q-' + t.id + '" placeholder="' + esc(t.q.placeholder || '') + '" aria-label="Answer" data-enter="answer" data-arg="' + t.id + '"><button class="btn sm" data-act="answer" data-arg="' + t.id + '">Check</button></div>';
        } else if (!t.ok && t.q && t.q.type === 'choice') {
          extra = '<div class="qrow">' + t.q.options.map((o) => '<button class="btn sm ghost" data-act="choose" data-arg="' + t.id + '|' + esc(o) + '">' + esc(o) + '</button>').join('') + '</div>';
        } else if (t.check) {
          extra = '';
        }
        const label = t.check
          ? '<label class="chk"><input type="checkbox" ' + (S.checks[t.id] ? 'checked' : '') + ' data-act-change="check" data-arg="' + t.id + '"> ' + t.text + '</label>'
          : '<span>' + t.text + '</span>';
        const hint = !t.ok && t.hint ? '<button class="hintbtn" data-act="hint" data-arg="' + t.id + '">Show me</button>' : '';
        return '<li class="' + cls + '"><span class="mk" aria-hidden="true">' + mark + '</span><div>' + label + hint + extra + (S.hintTask === t.id && t.hint && t.hint.text ? '<div class="hinttext">' + t.hint.text + '</div>' : '') + '</div></li>';
      }).join('');
      return '<p class="eyebrow">STEP ' + (S.step + 1) + ' OF ' + n + '</p>' +
        '<h2>' + esc(st.title) + '</h2>' +
        '<p class="intro">' + st.intro + '</p>' +
        (st.breakNote && S.breakIt ? '<div class="brknote">Break-it mode: ' + st.breakNote + '</div>' : '') +
        (st.extra ? st.extra(S) : '') +
        '<ol class="tasks">' + items + '</ol>' +
        '<div class="gnav">' +
        (all ? '<button class="btn pri big" data-act="next">' + (S.step === n - 1 ? 'Finish project' : 'Continue to step ' + (S.step + 2)) + ' →</button>'
          : '<button class="btn ghost" data-act="skip" title="Completes this step automatically">Skip this step</button>') +
        '</div>' +
        (st.learn ? '<details class="learn" ' + (S.learnClosed ? '' : 'open') + '><summary>Learn: how this works in real life</summary><div class="lbody">' + st.learn + '</div></details>' : '') +
        (st.tip ? '<div class="tip"><b>Real-world tip</b><br>' + st.tip + '</div>' : '') +
        '<div class="progress" aria-label="Project progress"><div style="width:' + Math.round((S.step / n) * 100) + '%"></div></div>';
    },

    finishHTML() {
      const S = this.S;
      const mins = Math.max(1, Math.round((S.t1 - S.t0) / 60000));
      return '<div class="finish"><div class="fcard">' +
        '<p class="eyebrow">PROJECT COMPLETE</p><h1>' + esc(this.SC.title) + '</h1>' +
        '<p class="intro">' + this.SC.summary + '</p>' +
        '<div class="stats">' +
        '<div><b>' + mins + ' min</b><span>your time</span></div>' +
        '<div><b>' + esc(this.fmtClock(S.clock)) + '</b><span>project clock</span></div>' +
        '<div><b>' + S.hints + '</b><span>hints used</span></div>' +
        '<div><b>' + S.skips + '</b><span>steps skipped</span></div>' +
        (S.breakIt && this.SC.faultStats ? (function (f) { return '<div><b>' + f[0] + ' of ' + f[1] + '</b><span>break-it faults fixed</span></div>'; })(this.SC.faultStats(S)) : '') +
        '</div>' +
        '<div class="factions">' +
        (S.breakIt ? '' : '<button class="btn pri big" data-act="restart" data-arg="1">Play again with break-it mode</button>') +
        '<a class="btn ghost big" href="index.html">All simulations</a>' +
        '<a class="btn ghost big" href="' + esc(this.SC.guide) + '">Read the guidebook</a>' +
        '</div></div></div>';
    },

    render() {
      const S = this.S, sc = this.SC, root = document.getElementById('app');
      if (!root) return;
      if (S.done) { root.innerHTML = this.finishHTML(); return; }
      const focusId = document.activeElement && document.activeElement.id;
      const appHTML = this.kits[S.app].render(S, this);
      const tasks = this.tasks();
      const tabs = sc.apps.map((a) => {
        const locked = a.unlock != null && S.step < a.unlock;
        if (locked) return '<span class="tab locked" title="Opens when a step needs it">' + esc(a.name) + ' · not needed yet</span>';
        return '<button class="tab ' + (S.app === a.id ? 'on' : '') + '" data-act="app" data-arg="' + a.id + '">' + esc(a.name) + '</button>';
      }).join('');
      root.innerHTML =
        '<div class="sim">' +
        '<header class="simbar"><div class="sb-l"><a href="index.html" class="back">← All simulations</a><span class="simtitle">' + esc(sc.title) + '</span><span class="badge">SIMULATION</span></div>' +
        '<nav class="tabs" aria-label="Apps">' + tabs + '</nav>' +
        '<div class="sb-r"><label class="brk"><input type="checkbox" id="brk" ' + (S.breakIt ? 'checked' : '') + '> Break-it mode</label><span class="clock">' + this.fmtClock(S.clock) + '</span></div></header>' +
        '<div class="simbody"><aside class="guide" aria-label="Guide">' + this.guideHTML(tasks) + '</aside>' +
        '<main class="appwrap">' + (this.job ? '<div class="jobbar"><span>' + esc(this.job.label) + '</span><div class="bar"><div style="width:' + Math.round(this.job.p * 100) + '%"></div></div><span>time-lapse</span></div>' : '') +
        '<div class="appwin">' + appHTML + '</div></main></div>' +
        '<div class="narrow">This simulation needs a wider screen. Open it on a laptop or desktop.</div>' +
        '</div><div id="toasts" aria-live="polite"></div>';
      this.renderToasts();
      if (S.hintTask) {
        const tk = this.step().tasks.find((t) => t.id === S.hintTask);
        if (tk && tk.hint && tk.hint.h) tk.hint.h.split(' ').forEach((h) => root.querySelectorAll('[data-h~="' + h + '"]').forEach((el) => el.classList.add('hl')));
      }
      if (focusId) { const f = document.getElementById(focusId); if (f && f.focus) f.focus(); }
      if (this.kits[S.app].after) this.kits[S.app].after(S, root);
    }
  });
})();
