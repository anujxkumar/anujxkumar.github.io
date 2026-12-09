/* Migration Console kit: a generic MigrationWiz-style mailbox migration console. */
(function () {
  'use strict';
  const TYPES = ['Microsoft 365 (Exchange Online)', 'Exchange Server 2013+', 'IMAP', 'Google Workspace'];

  function statusPill(i) {
    const cls = { 'Not started': '', Verified: 'ok', Queued: 'warn', Running: 'warn', Completed: 'ok', 'Completed with errors': 'warn', Failed: 'bad' }[i.status] || '';
    return '<span class="pill ' + cls + '">' + esc(i.status) + (i.status === 'Running' ? ' ' + Math.round(i.prog * 100) + '%' : '') + '</span>';
  }

  function endpointForm(S, side, d) {
    const k = side === 'src' ? 'source' : 'target';
    const ok = d[side + 'Ok'];
    return '<label class="fl">Endpoint<select class="in" name="ep"><option>+ New endpoint</option></select></label>' +
      '<label class="fl">Endpoint name<input class="in" name="epname" value="' + esc(d[side + 'Name'] || (k === 'source' ? 'Contoso – source tenant' : 'Fabrikam – destination tenant')) + '"></label>' +
      '<label class="fl">Endpoint type<select class="in" name="eptype">' + TYPES.map((x) => '<option ' + (x === (d[side + 'Type'] || TYPES[0]) ? 'selected' : '') + '>' + esc(x) + '</option>').join('') + '</select></label>' +
      '<label class="fl">Admin username<input class="in" name="admin" value="' + esc(d[side + 'Admin'] || '') + '" placeholder="migration admin of the ' + (k === 'source' ? 'old' : 'new') + ' tenant" data-h="epadmin"></label>' +
      '<div class="row"><button class="btn" data-act="mig.consent" data-arg="' + side + '" data-h="consent">Sign in and grant admin consent</button>' + (ok ? '<span class="pill ok">Connected as ' + esc(d[side + 'Admin']) + '</span>' : '') + '</div>' +
      (d.err ? '<div class="errbox">' + esc(d.err) + '</div>' : '');
  }

  function wizardHTML(S) {
    const w = S.mig.wiz, d = w.data;
    const W = ['Name the project', 'Source settings', 'Destination settings', 'Review'];
    const tabs = '<div class="wtabs">' + W.map((s, j) => '<span class="' + (j === w.step ? 'on' : j < w.step ? 'done' : '') + '">' + (j < w.step ? '✓ ' : j + 1 + ' ') + esc(s) + '</span>').join('') + '</div>';
    let body = '', foot = '';
    if (w.step === 0) {
      body = '<label class="fl">Project type<select class="in" name="ptype"><option>Mailbox</option><option>Document</option><option>Personal archive</option></select></label>' +
        '<label class="fl">Project name<input class="in" name="pname" value="' + esc(d.pname || '') + '" placeholder="e.g. Contoso to Fabrikam – Mailboxes" data-h="pname"></label>';
      foot = '<button class="btn pri" data-act="mig.wNext" data-h="wnext">Next step</button>';
    } else if (w.step === 1) {
      body = endpointForm(S, 'src', d);
      foot = '<button class="btn" data-act="mig.wBack">Back</button><button class="btn pri" data-act="mig.wNext" data-h="wnext">Next step</button>';
    } else if (w.step === 2) {
      body = endpointForm(S, 'dst', d);
      foot = '<button class="btn" data-act="mig.wBack">Back</button><button class="btn pri" data-act="mig.wNext" data-h="wnext">Next step</button>';
    } else {
      body = '<div class="box"><div><b>' + esc(d.pname) + '</b> · Mailbox project</div><div>Source: ' + esc(d.srcName) + ' (' + esc(d.srcAdmin) + ')</div><div>Destination: ' + esc(d.dstName) + ' (' + esc(d.dstAdmin) + ')</div></div>';
      foot = '<button class="btn" data-act="mig.wBack">Back</button><button class="btn pri" data-act="mig.save" data-h="wsave">Save project</button>';
    }
    return '<div class="crumb">Projects › Create project › Mailbox</div><h3 class="ph">Create a mailbox migration project</h3>' + tabs + '<form class="box form">' + body + '<div class="row">' + foot + '</div></form>';
  }

  function projectHTML(S) {
    const m = S.mig, p = m.project;
    const rows = m.items.map((i, ix) => '<tr><td><input type="checkbox" name="sel" value="' + ix + '" ' + (m.sel.includes(ix) ? 'checked' : '') + ' aria-label="Select ' + esc(i.src) + '" data-act-change="mig.toggle" data-arg="' + ix + '"></td>' +
      '<td>' + esc(i.src) + '</td><td>' + esc(i.tgt) + '</td><td>' + statusPill(i) + '</td><td>' + esc([i.pre ? 'Pre-stage' : '', i.full ? 'Full' : ''].filter(Boolean).join(' + ') || '—') + '</td>' +
      '<td>' + (i.err ? '<button class="btn link" data-act="mig.detail" data-arg="' + ix + '" data-h="item-' + esc(i.src.split('@')[0]) + '">' + esc(i.err) + '</button>' : '<button class="btn link muted" data-act="mig.detail" data-arg="' + ix + '">Details</button>') + '</td></tr>').join('') ||
      '<tr><td colspan="6" class="muted">No mailboxes in this project yet. Use Add › Bulk add.</td></tr>';
    const allSel = m.items.length && m.sel.length === m.items.length;
    return '<div class="crumb">Projects › ' + esc(p.name) + '</div><h3 class="ph">' + esc(p.name) + '</h3>' +
      '<div class="row sb muted small">Source: ' + esc(p.srcName) + ' · Destination: ' + esc(p.dstName) + '</div>' +
      '<div class="tb"><button class="btn tool" data-act="mig.dlg" data-arg="bulk" data-h="bulkadd">Add › Bulk add</button>' +
      '<button class="btn tool" data-act="mig.selAll" data-h="selall">' + (allSel ? 'Clear selection' : 'Select all') + '</button>' +
      '<button class="btn tool" data-act="mig.verify" data-h="verify">Verify credentials</button>' +
      '<button class="btn tool pri" data-act="mig.dlg" data-arg="start" data-h="start">Start migration ▾</button></div>' +
      '<table class="tbl"><thead><tr><th></th><th>Source email</th><th>Destination email</th><th>Status</th><th>Passes</th><th>Last error</th></tr></thead><tbody>' + rows + '</tbody></table>';
  }

  function dialogHTML(S) {
    const m = S.mig, g = m.dlg;
    if (!g) return '';
    let title = '', body = '', foot = '';
    if (g.kind === 'consent') {
      const d = m.wiz.data;
      title = 'Permissions requested';
      body = '<p><b>Migration Console</b> wants to:</p><ul><li>Read and write all mailboxes</li><li>Sign in and read user profiles</li></ul><p class="note">An admin of the ' + (g.side === 'src' ? 'old' : 'new') + ' tenant must accept this for the whole organisation.</p><p>Signed in as <b>' + esc(d[g.side + 'Admin']) + '</b></p>';
      foot = '<button class="btn" data-act="mig.closeDlg">Cancel</button><button class="btn pri" data-act="mig.accept" data-h="accept">Accept</button>';
    } else if (g.kind === 'bulk') {
      const rows = S.migCsv(S);
      title = 'Bulk add';
      body = '<p class="note">Upload a CSV with source and destination addresses. This simulation provides <b>mailbox-map.csv</b>.</p>' +
        (g.loaded ? '<table class="tbl small"><thead><tr><th>Source</th><th>Destination</th></tr></thead><tbody>' + rows.map((r) => '<tr><td>' + esc(r[0]) + '</td><td>' + esc(r[1]) + '</td></tr>').join('') + '</tbody></table>' : '<button class="btn" data-act="mig.loadCsv" data-h="loadcsv">Upload mailbox-map.csv</button>');
      foot = g.loaded ? '<button class="btn pri" data-act="mig.addCsv" data-h="addcsv">Save ' + rows.length + ' items</button>' : '';
    } else if (g.kind === 'start') {
      title = 'Start migration (' + m.sel.length + ' selected)';
      body = '<label class="chk"><input type="radio" name="pass" value="pre" checked> <span><b>Pre-Stage pass</b><br><span class="muted">Moves older mail ahead of cutover while users keep working.</span></span></label>' +
        '<label class="fl" style="margin-left:28px">Migrate items older than (days)<input class="in" name="days" value="30" type="number" min="1"></label>' +
        '<label class="chk"><input type="radio" name="pass" value="full" data-h="fullradio"> <span><b>Full migration</b><br><span class="muted">Moves everything not yet moved. Run after the MX change.</span></span></label>';
      foot = '<button class="btn" data-act="mig.closeDlg">Cancel</button><button class="btn pri" data-act="mig.start" data-h="startgo">Start migration</button>';
    } else if (g.kind === 'item') {
      const i = m.items[g.ix];
      title = i.src;
      body = '<div class="box"><div>Status: ' + statusPill(i) + '</div><div>Items moved: ' + (i.moved || 0).toLocaleString('en-US') + '</div>' + (i.err ? '<div class="errbox">' + esc(i.err) + '</div>' : '') + '</div>' +
        (i.status === 'Completed with errors' ? (i.ack ? '<div class="okbox">Errors reviewed and accepted.</div>' : '<p class="note">These items are bigger than the 150 MB message size limit, so they can\'t be moved. Tell the user and export them to a file if they need them.</p>') :
          '<label class="fl">Destination email<input class="in" name="tgt" value="' + esc(i.tgt) + '" data-h="edittgt"></label>');
      foot = i.status === 'Completed with errors' ? (i.ack ? '<button class="btn pri" data-act="mig.closeDlg">Close</button>' : '<button class="btn pri" data-act="mig.ack" data-arg="' + g.ix + '" data-h="ack">Accept and close</button>') :
        '<button class="btn" data-act="mig.closeDlg">Cancel</button><button class="btn pri" data-act="mig.saveItem" data-arg="' + g.ix + '" data-h="saveitem">Save</button>';
    }
    return '<div class="scrim" data-act="mig.closeDlg"></div><form class="modal" role="dialog" aria-label="' + esc(title) + '"><div class="fhead"><b>' + esc(title) + '</b><button class="x" data-act="mig.closeDlg" aria-label="Close">✕</button></div><div class="fbody">' + body + '</div><div class="ffoot">' + foot + '</div></form>';
  }

  E.kits.mig = {
    render(S) {
      const m = S.mig;
      let main;
      if (m.page === 'wizard') main = wizardHTML(S);
      else if (m.page === 'project' && m.project) main = projectHTML(S);
      else main = '<h3 class="ph">Projects</h3><div class="tb"><button class="btn tool pri" data-act="mig.create" data-h="create">+ Create project</button></div>' +
        (m.project ? '<table class="tbl"><thead><tr><th>Project</th><th>Type</th><th>Mailboxes</th></tr></thead><tbody><tr class="click" data-act="mig.openProject" data-h="openproject"><td>' + esc(m.project.name) + '</td><td>Mailbox</td><td>' + m.items.length + '</td></tr></tbody></table>' : '<p class="muted">No projects yet.</p>');
      return '<div class="k-top mig"><span class="kt">Migration Console</span><div class="knav"><button class="on" data-act="mig.home">Projects</button><span>Endpoints</span><span>Licences</span><span>Reports</span></div><span class="ku">migrations@demo-msp.com</span></div>' +
        '<div class="k-body"><section class="k-main wide">' + main + '</section></div>' + dialogHTML(S);
    },
    actions: {
      home(S) { S.mig.page = 'projects'; S.mig.dlg = null; },
      create(S, a, fd, E) {
        if (S.mig.project) return E.toast('This simulation uses one project. Open it below.', 'warn');
        S.mig.page = 'wizard'; S.mig.wiz = { step: 0, data: {} };
      },
      openProject(S) { S.mig.page = 'project'; },
      wBack(S) { S.mig.wiz.step--; S.mig.wiz.data.err = null; },
      wNext(S, a, fd, E) {
        const w = S.mig.wiz, d = w.data;
        d.err = null;
        if (w.step === 0) {
          if (fd.ptype !== 'Mailbox') return E.toast('This migration needs a Mailbox project.', 'warn');
          if (!(fd.pname || '').trim()) return E.toast('Give the project a name.', 'warn');
          d.pname = fd.pname.trim();
        } else {
          const side = w.step === 1 ? 'src' : 'dst';
          d[side + 'Name'] = fd.epname; d[side + 'Type'] = fd.eptype; d[side + 'Admin'] = (fd.admin || '').trim().toLowerCase();
          if (!d[side + 'Ok']) { d.err = 'Connect the endpoint first: enter the admin username and grant admin consent.'; return; }
        }
        w.step++;
      },
      consent(S, side, fd, E) {
        const d = S.mig.wiz.data;
        d[side + 'Name'] = fd.epname; d[side + 'Type'] = fd.eptype; d[side + 'Admin'] = (fd.admin || '').trim().toLowerCase();
        d[side + 'Ok'] = false;
        const t = S.t[side === 'src' ? 'source' : 'target'];
        if (fd.eptype !== TYPES[0]) { d.err = 'Both tenants are Microsoft 365, so the endpoint type must be Microsoft 365 (Exchange Online).'; return; }
        const u = M.user(t, d[side + 'Admin']);
        if (!u) { d.err = 'Sign-in failed: user ' + (d[side + 'Admin'] || '(blank)') + ' was not found in the ' + (side === 'src' ? 'old' : 'new') + ' tenant.'; return; }
        if (!u.roles.some((r) => r === 'Exchange Administrator' || r === 'Global Administrator')) { d.err = 'Sign-in worked, but this account isn\'t an admin. Give it the Exchange Administrator role first.'; return; }
        d.err = null;
        S.mig.dlg = { kind: 'consent', side };
      },
      accept(S) { const g = S.mig.dlg; S.mig.wiz.data[g.side + 'Ok'] = true; S.mig.dlg = null; },
      closeDlg(S) { S.mig.dlg = null; },
      save(S, a, fd, E) {
        const d = S.mig.wiz.data;
        S.mig.project = { name: d.pname, srcName: d.srcName, dstName: d.dstName, srcAdmin: d.srcAdmin, dstAdmin: d.dstAdmin };
        S.mig.page = 'project'; S.mig.wiz = null;
        E.toast('Project saved.');
      },
      dlg(S, a, fd, E) {
        if (a === 'start') {
          if (!S.mig.items.length) return E.toast('Add mailboxes first.', 'warn');
          if (!S.mig.sel.length) return E.toast('Select the mailboxes to migrate first.', 'warn');
        }
        S.mig.dlg = { kind: a };
      },
      loadCsv(S) { S.mig.dlg.loaded = true; },
      addCsv(S, a, fd, E) {
        const have = new Set(S.mig.items.map((i) => i.src));
        S.migCsv(S).forEach(([src, tgt]) => { if (!have.has(src)) S.mig.items.push({ src, tgt, status: 'Not started', prog: 0 }); });
        S.mig.dlg = null;
        E.toast(S.mig.items.length + ' mailboxes in the project.');
      },
      toggle(S, a) { const ix = +a, s = S.mig.sel; const k = s.indexOf(ix); if (k >= 0) s.splice(k, 1); else s.push(ix); },
      selAll(S) { S.mig.sel = S.mig.sel.length === S.mig.items.length ? [] : S.mig.items.map((_, i) => i); },
      detail(S, a) { S.mig.dlg = { kind: 'item', ix: +a }; },
      saveItem(S, a, fd, E) {
        const i = S.mig.items[+a]; const nt = (fd.tgt || '').trim().toLowerCase();
        if (nt && nt !== i.tgt) { i.tgt = nt; i.status = 'Not started'; i.err = null; E.toast('Destination updated. Verify it again.'); }
        S.mig.dlg = null;
      },
      ack(S, a) { const i = S.mig.items[+a]; i.ack = true; S.mig.dlg = null; if (S.onAck) S.onAck(S, i); },
      verify(S, a, fd, E) {
        const m = S.mig;
        if (!m.sel.length) return E.toast('Select mailboxes first (Select all).', 'warn');
        const T = S.t.target;
        E.runJob({ label: 'Verifying credentials for ' + m.sel.length + ' mailboxes…', ms: 2500, min: 10, done() {
          let bad = 0;
          m.sel.forEach((ix) => {
            const i = m.items[ix];
            if (M.hasMailbox(T, i.tgt)) { if (!i.pre && !i.full) i.status = 'Verified'; i.err = null; i.verified = true; }
            else { i.status = 'Failed'; i.err = 'Destination mailbox not found. Check the address and that the mailbox exists and is licensed.'; i.verified = false; bad++; }
          });
          E.toast(bad ? bad + ' mailbox(es) failed verification.' : 'All selected mailboxes verified.', bad ? 'warn' : 'info');
        } });
      },
      start(S, a, fd, E) {
        const m = S.mig, pass = fd.pass, T = S.t.target;
        if (pass === 'full' && !S.canFull(S)) { m.dlg = null; return E.toast(S.fullBlocked, 'warn'); }
        const ids = m.sel.slice();
        m.dlg = null;
        if (pass === 'pre') S.flags.preStarted = true; else S.flags.fullStarted = true;
        ids.forEach((ix) => { const i = m.items[ix]; i.status = 'Queued'; i.prog = 0; i.err = null; });
        E.runJob({ label: (pass === 'pre' ? 'Pre-Stage pass' : 'Full migration pass') + ' for ' + ids.length + ' mailboxes…', ms: pass === 'pre' ? 8000 : 6000, min: pass === 'pre' ? 2880 : 300,
          tick(p) { ids.forEach((ix, n) => { const i = m.items[ix]; const local = Math.max(0, Math.min(1, p * 1.6 - n * 0.05)); if (local > 0) { i.status = 'Running'; i.prog = local; } }); },
          done() {
            let failed = 0;
            ids.forEach((ix) => {
              const i = m.items[ix];
              const r = S.passResult(S, i, pass);
              Object.assign(i, r);
              if (r.status === 'Failed') failed++;
            });
            E.toast(failed ? failed + ' mailbox(es) failed. Open the error to see why.' : (pass === 'pre' ? 'Pre-Stage pass finished.' : 'Full pass finished.'), failed ? 'warn' : 'info');
          } });
      }
    }
  };
})();
