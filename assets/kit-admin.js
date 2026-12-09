/* Admin Center kit: a generic Microsoft 365-style admin portal (users, licences, roles, domains, DKIM, message trace). */
(function () {
  'use strict';
  const PRODUCTS = { bs: 'Business Standard' };

  const M = (window.M = {
    PRODUCTS,
    user(t, addr) { addr = String(addr || '').toLowerCase(); return t.users.find((u) => u.upn.toLowerCase() === addr || u.smtp.some((s) => s.toLowerCase() === addr)); },
    assigned(t, k) { return t.users.filter((u) => u.lic.includes(k)).length; },
    avail(t, k) { return t.lic[k].total - M.assigned(t, k); },
    hasMailbox(t, addr) { const u = M.user(t, addr); return !!u && (u.type === 'shared' || u.lic.length > 0); },
    domain(t, name) { return t.domains.find((d) => d.name === name); },
    verifiedDomains(t) { return t.domains.filter((d) => d.status !== 'Unverified').map((d) => d.name); },
    mkUser(o, t) {
      const upn = (o.alias + '@' + o.domain).toLowerCase();
      const smtp = [upn];
      if (t && o.domain !== t.onms) smtp.push((o.alias + '@' + t.onms).toLowerCase());
      return { dn: o.dn, first: o.first || '', last: o.last || '', alias: o.alias.toLowerCase(), upn, type: o.type || 'user', lic: o.lic || [], roles: o.roles || [], size: o.size || 0, items: o.items || 0, archive: o.archive || 0, lastAct: o.lastAct == null ? null : o.lastAct, smtp };
    },
    renameDomain(t, from, to) {
      t.users.forEach((u) => {
        if (u.upn.endsWith('@' + from)) u.upn = u.upn.split('@')[0] + '@' + to;
        u.smtp = u.smtp.map((s) => (s.endsWith('@' + from) ? s.split('@')[0] + '@' + to : s));
        u.smtp = u.smtp.filter((s, i, a) => a.indexOf(s) === i);
      });
    }
  });

  const ROLES = ['Global Administrator', 'Exchange Administrator', 'User Administrator', 'Billing Administrator'];
  const NAV = [
    ['', 'home', 'Home'],
    ['Users', 'users', 'Active users'],
    ['Teams & groups', 'shared', 'Shared mailboxes'],
    ['Roles', 'roles', 'Role assignments'],
    ['Billing', 'billing', 'Licences'],
    ['Reports', 'reports', 'Mailbox usage'],
    ['Settings', 'domains', 'Domains'],
    ['Security', 'auth', 'Email authentication'],
    ['Exchange', 'trace', 'Message trace']
  ];

  const REAL = {
    home: 'admin.microsoft.com › Home',
    users: 'admin.microsoft.com › Users › Active users',
    shared: 'admin.microsoft.com › Teams & groups › Shared mailboxes',
    roles: 'admin.microsoft.com › Roles › Role assignments',
    billing: 'admin.microsoft.com › Billing › Licenses (buy more under Marketplace, or from your reseller)',
    reports: 'admin.microsoft.com › Reports › Usage › Exchange › Mailbox usage · PowerShell: Get-EXOMailboxStatistics',
    domains: 'admin.microsoft.com › Settings › Domains',
    auth: 'security.microsoft.com › Email & collaboration › Policies › Email authentication settings › DKIM',
    trace: 'admin.exchange.microsoft.com › Mail flow › Message trace'
  };
  const real = (p) => REAL[p] ? '<div class="real"><b>In the real product:</b> ' + esc(REAL[p]) + '</div>' : '';
  const QUOTA = 50;
  const fld = (label, name, val, extra) => '<label class="fl">' + label + '<input class="in" name="' + name + '" value="' + esc(val || '') + '" ' + (extra || '') + '></label>';
  const domSelect = (t, name, sel) => '<select class="in" name="' + name + '" aria-label="Domain">' + M.verifiedDomains(t).map((d) => '<option ' + (d === sel ? 'selected' : '') + '>' + esc(d) + '</option>').join('') + '</select>';

  function domainStatus(S, t, d) {
    if (d.status === 'Unverified') return '<span class="pill warn">Unverified</span>';
    if (d.name.endsWith('.onmicrosoft.com')) return '<span class="pill ok">Healthy</span>';
    if (t.key === 'target' && d.name === S.mainDomain) {
      return S.mailFlowOK(S) ? '<span class="pill ok">Healthy</span>' : '<span class="pill warn">Incomplete setup: mail records</span>';
    }
    return '<span class="pill ok">Healthy</span>';
  }

  function pageHTML(S, E) {
    const ac = S.ac, t = S.t[ac.tenant];
    switch (ac.page) {
      case 'home': {
        const lic = t.lic.bs;
        return '<h3 class="ph">Home</h3>' + real('home') + '<div class="cards">' +
          '<div class="card"><div class="cl">Users</div><div class="cv">' + t.users.filter((u) => u.type === 'user').length + '</div><button class="btn link" data-act="ac.page" data-arg="users">Manage users</button></div>' +
          '<div class="card"><div class="cl">' + PRODUCTS.bs + ' licences</div><div class="cv">' + M.assigned(t, 'bs') + ' / ' + lic.total + '</div><button class="btn link" data-act="ac.page" data-arg="billing">Manage licences</button></div>' +
          '<div class="card"><div class="cl">Domains</div><div class="cv">' + t.domains.length + '</div><button class="btn link" data-act="ac.page" data-arg="domains">Manage domains</button></div>' +
          '</div>';
      }
      case 'users': {
        const rows = t.users.filter((u) => u.type === 'user').map((u) =>
          '<tr data-act="ac.open" data-arg="' + esc(u.upn) + '" class="click" data-h="user-' + esc(u.alias) + '"><td>' + esc(u.dn) + '</td><td>' + esc(u.upn) + '</td><td>' + (u.lic.length ? u.lic.map((k) => PRODUCTS[k]).join(', ') : '<span class="muted">Unlicensed</span>') + '</td><td>' + (u.roles.length ? esc(u.roles.join(', ')) : '<span class="muted">User</span>') + '</td></tr>').join('');
        return '<div class="crumb">Users › Active users</div><h3 class="ph">Active users</h3>' + real('users') +
          '<div class="tb"><button class="btn tool" data-act="ac.panel" data-arg="adduser" data-h="adduser">+ Add a user</button><button class="btn tool" data-act="ac.panel" data-arg="bulk" data-h="bulk">Add multiple users</button><button class="btn tool" data-act="ac.export">Export users</button></div>' +
          '<table class="tbl"><thead><tr><th>Display name</th><th>Username</th><th>Licences</th><th>Roles</th></tr></thead><tbody>' + rows + '</tbody></table>';
      }
      case 'shared': {
        const rows = t.users.filter((u) => u.type === 'shared').map((u) => '<tr><td>' + esc(u.dn) + '</td><td>' + esc(u.upn) + '</td><td>' + esc(u.smtp.filter((s) => s !== u.upn).join(', ') || '—') + '</td></tr>').join('') || '<tr><td colspan="3" class="muted">No shared mailboxes yet.</td></tr>';
        return '<div class="crumb">Teams & groups › Shared mailboxes</div><h3 class="ph">Shared mailboxes</h3>' + real('shared') +
          '<div class="tb"><button class="btn tool" data-act="ac.panel" data-arg="addshared" data-h="addshared">+ Add a shared mailbox</button></div>' +
          '<table class="tbl"><thead><tr><th>Name</th><th>Email</th><th>Other addresses</th></tr></thead><tbody>' + rows + '</tbody></table>' +
          '<p class="note">Shared mailboxes under 50 GB don\'t need a licence.</p>';
      }
      case 'roles': {
        const rows = ROLES.map((r) => {
          const who = t.users.filter((u) => u.roles.includes(r));
          return '<tr class="click" data-act="ac.role" data-arg="' + esc(r) + '" data-h="role-' + r.split(' ')[0].toLowerCase() + '"><td>' + esc(r) + '</td><td>' + who.length + '</td><td>' + esc(who.map((u) => u.upn).join(', ') || '—') + '</td></tr>';
        }).join('');
        return '<div class="crumb">Roles › Role assignments</div><h3 class="ph">Role assignments</h3>' + real('roles') + '<table class="tbl"><thead><tr><th>Role</th><th>Assigned</th><th>Users</th></tr></thead><tbody>' + rows + '</tbody></table>';
      }
      case 'billing': {
        const k = 'bs', l = t.lic[k];
        return '<div class="crumb">Billing › Licences</div><h3 class="ph">Licences</h3>' + real('billing') +
          '<table class="tbl"><thead><tr><th>Product</th><th>Total</th><th>Assigned</th><th>Available</th><th></th></tr></thead><tbody>' +
          '<tr><td>' + PRODUCTS[k] + '</td><td>' + l.total + '</td><td>' + M.assigned(t, k) + '</td><td><b>' + M.avail(t, k) + '</b></td><td><button class="btn tool" data-act="ac.panel" data-arg="buy" data-h="buy">Buy licences</button></td></tr>' +
          '</tbody></table>' +
          '<details class="explain" open><summary>Which licence does a user need?</summary>' +
          '<p class="note">Every user who needs a mailbox needs a licence that includes Exchange Online. Pick by mailbox size, apps and security needs.</p>' +
          '<table class="tbl small"><thead><tr><th>Plan</th><th>Office apps</th><th>Mailbox</th><th>Archive</th><th>Good for</th></tr></thead><tbody>' +
          '<tr><td>Business Basic</td><td>Web and mobile only</td><td>50 GB*</td><td>50 GB</td><td>Mail and Teams, no desktop apps</td></tr>' +
          '<tr><td><b>Business Standard</b></td><td>Desktop apps</td><td>50 GB*</td><td>50 GB</td><td>Most office staff (Fabrikam\'s standard)</td></tr>' +
          '<tr><td>Business Premium</td><td>Desktop apps</td><td>50 GB*</td><td>Auto-expanding, up to 1.5 TB</td><td>Adds Intune and Defender for Business</td></tr>' +
          '<tr><td>Microsoft 365 E3</td><td>Desktop apps</td><td>100 GB</td><td>Auto-expanding, up to 1.5 TB</td><td>Large firms, big mailboxes</td></tr>' +
          '<tr><td>Exchange Online Plan 1 / Plan 2</td><td>None (mail only)</td><td>50 GB / 100 GB</td><td>50 GB / up to 1.5 TB</td><td>Mail-only users, big shared mailboxes</td></tr>' +
          '</tbody></table><ul class="note"><li>Business plans are for organisations of up to 300 users.</li><li>* In 2026 Microsoft added an optional +50 GB storage entitlement for Business plans, which can take the mailbox to 100 GB.</li><li>Shared mailboxes are free up to 50 GB; over 50 GB they need Exchange Online Plan 2 or similar.</li><li>Limits change. Check Microsoft\'s current Exchange Online limits page before you quote.</li></ul></details>';
      }
      case 'reports': {
        const mb = t.users.filter((u) => u.type === 'shared' || u.lic.length);
        const tot = mb.reduce((x, u) => x + u.size, 0);
        const arch = mb.filter((u) => u.archive);
        const big = mb.reduce((x, u) => (u.size > x.size ? u : x), mb[0] || { size: 0, dn: '—' });
        const rows = mb.map((u) => {
          const pct = Math.round((u.size / QUOTA) * 100);
          return '<tr><td>' + esc(u.dn) + '</td><td>' + (u.type === 'shared' ? 'Shared' : 'User') + '</td><td>' + u.items.toLocaleString('en-US') + '</td><td>' + u.size.toFixed(1) + ' GB</td>' +
            '<td><div class="meter"><div style="width:' + Math.min(100, pct) + '%" class="' + (pct >= 80 ? 'hot' : '') + '"></div></div><span class="small">' + pct + '% of ' + QUOTA + ' GB</span>' + (pct >= 80 ? ' <span class="pill warn">Near limit</span>' : '') + '</td>' +
            '<td>' + (u.archive ? '<span class="pill">Archive ' + u.archive.toFixed(1) + ' GB</span>' : '<span class="muted">—</span>') + '</td>' +
            '<td>' + (u.lastAct == null ? '—' : u.lastAct === 0 ? 'Today' : u.lastAct === 1 ? 'Yesterday' : u.lastAct + ' days ago') + (u.lastAct > 90 ? ' <span class="pill warn">Inactive?</span>' : '') + '</td></tr>';
        }).join('');
        return '<div class="crumb">Reports › Usage › Exchange › Mailbox usage</div><h3 class="ph">Mailbox usage</h3>' + real('reports') +
          '<div class="cards"><div class="card"><div class="cl">Mailboxes</div><div class="cv">' + mb.length + '</div></div><div class="card"><div class="cl">Primary mailbox data</div><div class="cv">' + tot.toFixed(1) + ' GB</div></div>' +
          '<div class="card"><div class="cl">Largest mailbox</div><div class="cv small2">' + esc(big.dn) + ' · ' + big.size.toFixed(1) + ' GB</div></div><div class="card"><div class="cl">Archive mailboxes</div><div class="cv">' + arch.length + '</div></div></div>' +
          '<details class="explain" open><summary>How to read this report</summary><ul>' +
          '<li><b>Mailboxes</b> = what you will migrate: licensed users plus shared mailboxes. Admin accounts without a licence have no mailbox.</li>' +
          '<li><b>Size</b> decides the licence in the new tenant. Business plans give a 50 GB mailbox, E3/E5 and Exchange Online Plan 2 give 100 GB. Anything above about 80% needs a decision before cutover.</li>' +
          '<li><b>Archive</b> mailboxes are separate from the main mailbox. The new tenant needs a plan that includes an archive, and the migration tool needs a licence that can move archives.</li>' +
          '<li><b>Shared</b> mailboxes need no licence while they stay under 50 GB.</li>' +
          '<li><b>Last activity</b>: a mailbox nobody has used for months may not need to move. Ask the customer.</li>' +
          '<li><b>Total data</b> drives the timeline: more GB means a longer pre-stage, so start it early.</li></ul></details>' +
          '<table class="tbl"><thead><tr><th>Name</th><th>Type</th><th>Items</th><th>Size</th><th>Used of quota</th><th>Archive</th><th>Last activity</th></tr></thead><tbody>' + rows + '</tbody></table>';
      }
      case 'domains': {
        const rows = t.domains.map((d) => '<tr><td>' + esc(d.name) + (d.def ? ' <span class="pill">Default</span>' : '') + '</td><td>' + domainStatus(S, t, d) + '</td><td>' +
          (d.name.endsWith('.onmicrosoft.com') ? '' : d.status === 'Unverified' ? '<button class="btn link" data-act="ac.continueAdd" data-arg="' + esc(d.name) + '" data-h="verify">Continue setup</button>' : '<button class="btn link" data-act="ac.panel" data-arg="remove:' + esc(d.name) + '" data-h="remove">Remove domain</button>') + '</td></tr>').join('');
        return '<div class="crumb">Settings › Domains</div><h3 class="ph">Domains</h3>' + real('domains') + '<div class="tb"><button class="btn tool" data-act="ac.panel" data-arg="adddomain" data-h="adddomain">+ Add domain</button></div>' +
          '<table class="tbl"><thead><tr><th>Domain name</th><th>Status</th><th></th></tr></thead><tbody>' + rows + '</tbody></table>';
      }
      case 'auth': {
        const ds = t.domains.filter((d) => !d.name.endsWith('.onmicrosoft.com') && d.status !== 'Unverified');
        if (!ds.length) return '<h3 class="ph">Email authentication · DKIM</h3><p class="muted">No custom domains yet.</p>';
        return '<div class="crumb">Security › Email authentication › DKIM</div><h3 class="ph">DKIM</h3>' + ds.map((d) => {
          const on = t.dkim[d.name];
          const sel = S.dkimValues(t, d.name);
          return '<div class="box"><div class="row sb"><b>' + esc(d.name) + '</b><span class="pill ' + (on ? 'ok' : 'warn') + '">' + (on ? 'Signing enabled' : 'Not signing') + '</span></div>' +
            (on ? '' : '<p class="note">Publish these CNAME records at your DNS host, then enable signing.</p><table class="tbl small"><thead><tr><th>Host name</th><th>Points to</th></tr></thead><tbody>' +
              '<tr><td>selector1._domainkey</td><td class="mono">' + esc(sel[0]) + '</td></tr><tr><td>selector2._domainkey</td><td class="mono">' + esc(sel[1]) + '</td></tr></tbody></table>' +
              '<button class="btn pri" data-act="ac.dkim" data-arg="' + esc(d.name) + '" data-h="dkim">Enable DKIM signing</button>') + '</div>';
        }).join('');
      }
      case 'trace': {
        const rows = (S.traces || []).map((r) => '<tr><td>' + esc(E.fmtClock(r.at)) + '</td><td>' + esc(r.to) + '</td><td><span class="pill ' + (r.ok ? 'ok' : 'bad') + '">' + esc(r.status) + '</span></td><td>' + esc(r.detail) + '</td></tr>').join('') || '<tr><td colspan="4" class="muted">No messages yet.</td></tr>';
        const opts = S.traceTargets(S).map((a) => '<option>' + esc(a) + '</option>').join('');
        return '<div class="crumb">Exchange › Mail flow › Message trace</div><h3 class="ph">Message trace</h3>' + real('trace') +
          '<form class="box row"><span>Send a test message from an outside address to</span><select class="in" name="to" aria-label="Recipient">' + opts + '</select><button class="btn pri" data-act="ac.trace" data-h="trace">Send and trace</button></form>' +
          '<table class="tbl"><thead><tr><th>Time</th><th>Recipient</th><th>Status</th><th>Detail</th></tr></thead><tbody>' + rows + '</tbody></table>';
      }
    }
    return '';
  }

  function panelHTML(S) {
    const ac = S.ac, p = ac.panel, t = S.t[ac.tenant];
    if (!p) return '';
    let title = '', body = '', foot = '';
    const steps = (arr, i) => '<div class="wsteps">' + arr.map((s, j) => '<span class="' + (j === i ? 'on' : j < i ? 'done' : '') + '">' + (j < i ? '✓ ' : j + 1 + ' ') + esc(s) + '</span>').join('') + '</div>';
    if (p.kind === 'adduser') {
      const d = p.data;
      title = 'Add a user';
      const W = ['Basics', 'Licences', 'Optional settings', 'Finish'];
      if (p.step === 0) {
        body = steps(W, 0) + '<div class="g2">' + fld('First name', 'first', d.first) + fld('Last name', 'last', d.last) + '</div>' + fld('Display name *', 'dn', d.dn) +
          '<label class="fl">Username *<div class="row"><input class="in" name="alias" value="' + esc(d.alias || '') + '" aria-label="Username"><span>@</span>' + domSelect(t, 'domain', d.domain) + '</div></label>' +
          '<label class="chk"><input type="checkbox" checked disabled> Automatically create a password</label><label class="chk"><input type="checkbox" checked disabled> Require a password change at first sign-in</label>';
        foot = '<button class="btn pri" data-act="ac.uNext" data-h="unext">Next</button>';
      } else if (p.step === 1) {
        body = steps(W, 1) + '<p class="note">Select a location and licence.</p><label class="fl">Location<select class="in" name="loc"><option>Germany</option><option>Netherlands</option><option>United Kingdom</option><option>United States</option><option>India</option></select></label>' +
          '<label class="chk"><input type="radio" name="lic" value="bs" ' + (d.lic !== 'none' ? 'checked' : '') + '> ' + PRODUCTS.bs + ' (' + M.avail(t, 'bs') + ' available)</label>' +
          '<label class="chk"><input type="radio" name="lic" value="none" ' + (d.lic === 'none' ? 'checked' : '') + '> Create user without a product licence</label>';
        foot = '<button class="btn" data-act="ac.uBack">Back</button><button class="btn pri" data-act="ac.uNext" data-h="unext">Next</button>';
      } else if (p.step === 2) {
        body = steps(W, 2) + '<p class="note">Roles: give admin access only to people who need it.</p>' +
          ROLES.map((r) => '<label class="chk" data-h="r-' + r.split(' ')[0].toLowerCase() + '"><input type="checkbox" name="role" value="' + esc(r) + '" ' + ((d.roles || []).includes(r) ? 'checked' : '') + '> ' + esc(r) + '</label>').join('');
        foot = '<button class="btn" data-act="ac.uBack">Back</button><button class="btn pri" data-act="ac.uNext" data-h="unext">Next</button>';
      } else {
        body = steps(W, 3) + '<div class="box"><div><b>' + esc(d.dn) + '</b></div><div>' + esc(d.alias + '@' + d.domain) + '</div><div>Licence: ' + (d.lic === 'none' ? 'None' : PRODUCTS.bs) + '</div><div>Roles: ' + esc((d.roles || []).join(', ') || 'User (no admin access)') + '</div><div>Password: <span class="mono">Kx7!pR2m (simulated)</span></div></div>';
        foot = '<button class="btn" data-act="ac.uBack">Back</button><button class="btn pri" data-act="ac.uFinish" data-h="unext">Finish adding</button>';
      }
    } else if (p.kind === 'bulk') {
      title = 'Add multiple users';
      const W = ['Upload CSV', 'Licences', 'Finish'];
      if (p.step === 0) {
        const csv = S.bulkCsv(S, t);
        body = steps(W, 0) + '<p class="note">Upload a CSV with user names and usernames. This simulation provides one: <b>users-to-create.csv</b>, exported from the old tenant in step 1.</p>' +
          (p.loaded ? '<table class="tbl small"><thead><tr><th>Display name</th><th>Username</th></tr></thead><tbody>' + csv.map((r) => '<tr><td>' + esc(r.dn) + '</td><td>' + esc(r.alias + '@' + r.domain) + '</td></tr>').join('') + '</tbody></table>'
            : '<button class="btn" data-act="ac.bulkLoad" data-h="bulkload">Upload users-to-create.csv</button>');
        foot = p.loaded ? '<button class="btn pri" data-act="ac.bulkNext" data-h="bulknext">Next</button>' : '';
      } else if (p.step === 1) {
        body = steps(W, 1) + '<label class="chk"><input type="radio" name="lic" value="bs" checked> ' + PRODUCTS.bs + ' (' + M.avail(t, 'bs') + ' available)</label><label class="chk"><input type="radio" name="lic" value="none"> No licence</label>';
        foot = '<button class="btn pri" data-act="ac.bulkNext" data-h="bulknext">Next</button>';
      } else {
        body = steps(W, 2) + '<div class="box">' + p.result.map((r) => '<div class="row sb"><span>' + esc(r.upn) + '</span><span class="pill ' + (r.ok ? 'ok' : 'bad') + '">' + esc(r.msg) + '</span></div>').join('') + '</div>';
        foot = '<button class="btn pri" data-act="ac.close">Close</button>';
      }
    } else if (p.kind === 'addshared') {
      title = 'Add a shared mailbox';
      body = fld('Name', 'dn', '') + '<label class="fl">Email<div class="row"><input class="in" name="alias" aria-label="Email alias"><span>@</span>' + domSelect(t, 'domain') + '</div></label>';
      foot = '<button class="btn pri" data-act="ac.addShared">Save changes</button>';
    } else if (p.kind === 'user') {
      const u = M.user(t, p.upn);
      title = u ? u.dn : 'User';
      if (u) {
        body = '<div class="box"><div class="muted">Username</div><div>' + esc(u.upn) + '</div><div class="muted" style="margin-top:8px">Email addresses</div><div>' + u.smtp.map(esc).join('<br>') + '</div><div class="muted" style="margin-top:8px">Roles</div><div>' + esc(u.roles.join(', ') || 'User') + '</div></div>' +
          '<h4>Licences and apps</h4><label class="chk" data-h="ulic"><input type="checkbox" name="lic" value="bs" ' + (u.lic.includes('bs') ? 'checked' : '') + '> ' + PRODUCTS.bs + ' (' + M.avail(t, 'bs') + ' available)</label>';
        foot = '<button class="btn pri" data-act="ac.saveLic" data-arg="' + esc(u.upn) + '" data-h="ulic">Save changes</button>';
      }
    } else if (p.kind === 'role') {
      title = p.role;
      const who = t.users.filter((u) => u.roles.includes(p.role));
      const cands = t.users.filter((u) => u.type === 'user' && !u.roles.includes(p.role));
      body = '<h4>Assigned</h4>' + (who.map((u) => '<div class="row sb"><span>' + esc(u.upn) + '</span></div>').join('') || '<p class="muted">Nobody yet.</p>') +
        '<h4>Add a user</h4><select class="in" name="upn" aria-label="User">' + cands.map((u) => '<option>' + esc(u.upn) + '</option>').join('') + '</select>';
      foot = '<button class="btn pri" data-act="ac.assignRole" data-arg="' + esc(p.role) + '" data-h="assign">Assign</button>';
    } else if (p.kind === 'buy') {
      title = 'Buy licences';
      body = '<p>' + PRODUCTS.bs + '</p>' + fld('Quantity to add', 'qty', '5', 'type="number" min="1" max="500"') + '<p class="note">Charged to the demo billing account. No real payment.</p>';
      foot = '<button class="btn pri" data-act="ac.buy" data-h="buy2">Place order</button>';
    } else if (p.kind === 'remove') {
      const using = t.users.filter((u) => u.upn.endsWith('@' + p.domain) || u.smtp.some((s) => s.endsWith('@' + p.domain)));
      title = 'Remove ' + p.domain;
      body = '<p>' + using.length + ' users, shared mailboxes and admins use this domain. We\'ll change their usernames and email addresses to:</p>' +
        '<select class="in" name="to" aria-label="Move to domain">' + t.domains.filter((d) => d.name !== p.domain).map((d) => '<option>' + esc(d.name) + '</option>').join('') + '</select>' +
        '<p class="note">Removing a domain can take from a few minutes to a few hours. People can\'t receive mail at this domain until it\'s set up in its new home.</p>';
      foot = '<button class="btn danger" data-act="ac.remove" data-arg="' + esc(p.domain) + '" data-h="remove2">Remove domain</button>';
    } else if (p.kind === 'adddomain') {
      title = 'Add a domain';
      if (p.step === 0) {
        body = fld('Domain name', 'name', p.name || '', 'placeholder="example.com"') + (p.err ? '<div class="errbox">' + p.err + '</div>' : '');
        foot = '<button class="btn pri" data-act="ac.domNext" data-h="domnext">Use this domain</button>';
      } else if (p.step === 1) {
        body = '<p>Verify you own <b>' + esc(p.name) + '</b>: add this TXT record at your DNS host, then select Verify.</p>' +
          '<table class="tbl small"><tbody><tr><th>Type</th><td>TXT</td></tr><tr><th>Name</th><td>@</td></tr><tr><th>Value</th><td class="mono">' + esc(S.txtValue) + '</td></tr><tr><th>TTL</th><td>3600</td></tr></tbody></table>' +
          (p.err ? '<div class="errbox">' + p.err + '</div>' : '');
        foot = '<button class="btn pri" data-act="ac.domVerify" data-h="verify2">Verify</button>' + (p.err ? '<button class="btn" data-act="ac.wait">Wait 15 minutes</button>' : '');
      } else {
        body = '<div class="okbox">Domain verified. Next, set up the DNS records for mail (MX, SPF, DKIM) at your DNS host.</div>';
        foot = '<button class="btn pri" data-act="ac.close">Done</button>';
      }
    }
    return '<div class="scrim" data-act="ac.close"></div><form class="flyout" role="dialog" aria-label="' + esc(title) + '"><div class="fhead"><b>' + esc(title) + '</b><button class="x" data-act="ac.close" aria-label="Close">✕</button></div><div class="fbody">' + body + '</div><div class="ffoot">' + foot + '</div></form>';
  }

  E.kits.admin = {
    render(S, E) {
      const ac = S.ac, t = S.t[ac.tenant];
      S.seen[ac.tenant + ':' + ac.page] = true;
      let group = null;
      const nav = NAV.map(([g, id, label]) => {
        let h = '';
        if (g && g !== group) { h += '<div class="ng">' + esc(g) + '</div>'; group = g; }
        return h + '<button class="ni ' + (ac.page === id ? 'on' : '') + (g ? ' sub' : '') + '" data-act="ac.page" data-arg="' + id + '" data-h="nav-' + id + '">' + esc(label) + '</button>';
      }).join('');
      return '<div class="k-top ac"><span class="kt">Admin Center <span class="kmod">modelled on the Microsoft 365 admin center</span></span>' +
        '<div class="tsw" role="group" aria-label="Tenant"><button class="' + (ac.tenant === 'source' ? 'on' : '') + '" data-act="ac.tenant" data-arg="source" data-h="ten-source">Contoso · old tenant</button><button class="' + (ac.tenant === 'target' ? 'on' : '') + '" data-act="ac.tenant" data-arg="target" data-h="ten-target">Fabrikam · new tenant</button></div>' +
        '<span class="ku">admin@' + esc(t.onms) + '</span></div>' +
        '<div class="k-body"><nav class="k-nav" aria-label="Admin navigation">' + nav + '</nav><section class="k-main">' + pageHTML(S, E) + '</section></div>' + panelHTML(S);
    },
    actions: {
      tenant(S, a) { S.ac.tenant = a; S.ac.panel = null; },
      page(S, a) { S.ac.page = a; S.ac.panel = null; },
      close(S) { S.ac.panel = null; },
      export(S, a, f, E) { E.toast('users.csv downloaded (simulated).'); },
      open(S, a) { S.ac.panel = { kind: 'user', upn: a }; },
      role(S, a) { S.ac.panel = { kind: 'role', role: a }; },
      continueAdd(S, a) { S.ac.panel = { kind: 'adddomain', step: 1, name: a }; },
      panel(S, a) {
        if (a.startsWith('remove:')) S.ac.panel = { kind: 'remove', domain: a.slice(7) };
        else S.ac.panel = { kind: a, step: 0, data: { domain: S.t[S.ac.tenant].domains.find((d) => d.def).name } };
      },
      uNext(S, a, fd, E, form) {
        const p = S.ac.panel, t = S.t[S.ac.tenant], d = p.data;
        if (p.step === 0) {
          Object.assign(d, { first: fd.first, last: fd.last, dn: fd.dn || ((fd.first || '') + ' ' + (fd.last || '')).trim(), alias: (fd.alias || '').trim().toLowerCase(), domain: fd.domain });
          if (!d.dn || !d.alias) return E.toast('Display name and username are required.', 'warn');
          if (!/^[a-z0-9._-]+$/.test(d.alias)) return E.toast('Usernames can use letters, numbers, dots, hyphens and underscores.', 'warn');
          if (M.user(t, d.alias + '@' + d.domain)) return E.toast('That username is already taken.', 'warn');
        } else if (p.step === 1) d.lic = fd.lic;
        else if (p.step === 2) d.roles = new FormData(form).getAll('role');
        p.step++;
      },
      uBack(S) { S.ac.panel.step--; },
      uFinish(S, a, fd, E) {
        const t = S.t[S.ac.tenant], d = S.ac.panel.data;
        const u = M.mkUser({ dn: d.dn, first: d.first, last: d.last, alias: d.alias, domain: d.domain, roles: d.roles || [] }, t);
        if (d.lic && d.lic !== 'none') {
          if (M.avail(t, 'bs') > 0) u.lic = ['bs']; else E.toast('User added, but there were no licences left. Buy more under Billing › Licences.', 'warn');
        }
        t.users.push(u);
        S.ac.panel = null;
        E.toast(d.dn + ' added.');
      },
      bulkLoad(S) { S.ac.panel.loaded = true; },
      bulkNext(S, a, fd, E) {
        const p = S.ac.panel, t = S.t[S.ac.tenant];
        if (p.step === 1) {
          p.result = S.bulkCsv(S, t).map((r) => {
            const upn = r.alias + '@' + r.domain;
            if (M.user(t, upn)) return { upn, ok: false, msg: 'Already exists' };
            const u = M.mkUser(r, t);
            let msg = 'Added';
            if (fd.lic === 'bs') { if (M.avail(t, 'bs') > 0) u.lic = ['bs']; else msg = 'Added, no licence left'; }
            t.users.push(u);
            return { upn, ok: msg === 'Added', msg };
          });
        }
        p.step++;
      },
      addShared(S, a, fd, E) {
        const t = S.t[S.ac.tenant], alias = (fd.alias || '').trim().toLowerCase();
        if (!fd.dn || !alias) return E.toast('Name and email are required.', 'warn');
        if (M.user(t, alias + '@' + fd.domain)) return E.toast('That address is already in use.', 'warn');
        t.users.push(M.mkUser({ dn: fd.dn, alias, domain: fd.domain, type: 'shared' }, t));
        S.ac.panel = null;
        E.toast('Shared mailbox ' + fd.dn + ' created.');
      },
      saveLic(S, upn, fd, E, form) {
        const t = S.t[S.ac.tenant], u = M.user(t, upn);
        const want = new FormData(form).getAll('lic');
        if (want.includes('bs') && !u.lic.includes('bs')) {
          if (M.avail(t, 'bs') <= 0) return E.toast('No licences available. Buy more first.', 'warn');
          u.lic = ['bs'];
          if (S.onLicFix) S.onLicFix(S, u);
        } else if (!want.includes('bs')) u.lic = [];
        S.ac.panel = null;
        E.toast('Licences updated for ' + u.dn + '.');
      },
      assignRole(S, role, fd, E) {
        const t = S.t[S.ac.tenant], u = M.user(t, fd.upn);
        if (!u) return;
        u.roles.push(role);
        E.toast(role + ' assigned to ' + u.upn + '.');
      },
      buy(S, a, fd, E) {
        const n = parseInt(fd.qty, 10);
        if (!(n > 0)) return E.toast('Enter a quantity.', 'warn');
        S.t[S.ac.tenant].lic.bs.total += n;
        S.ac.panel = null;
        E.toast(n + ' licences added.');
      },
      remove(S, dom, fd, E) {
        const t = S.t[S.ac.tenant];
        S.ac.panel = null;
        E.runJob({ label: 'Removing ' + dom + ' from the ' + (t.key === 'source' ? 'old' : 'new') + ' tenant…', ms: 5000, min: 50, done() {
          M.renameDomain(t, dom, fd.to);
          t.domains = t.domains.filter((d) => d.name !== dom);
          t.domains.forEach((d) => { if (d.name === fd.to) d.def = true; });
          E.toast(dom + ' removed. Usernames moved to ' + fd.to + '.');
        } });
      },
      domNext(S, a, fd, E) {
        const p = S.ac.panel, t = S.t[S.ac.tenant], name = (fd.name || '').trim().toLowerCase();
        p.name = name;
        if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(name)) { p.err = 'Enter a domain name, like example.com.'; return; }
        if (M.domain(t, name)) { p.err = 'This domain is already added here.'; return; }
        const other = S.t[t.key === 'source' ? 'target' : 'source'];
        if (M.domain(other, name)) { p.err = 'This domain is already added to another Microsoft 365 organisation. Remove it from there first. (Removing it can take a while.)'; return; }
        p.err = null;
        t.domains.push({ name, status: 'Unverified' });
        p.step = 1;
      },
      domVerify(S, a, fd, E) {
        const p = S.ac.panel, t = S.t[S.ac.tenant];
        const rec = S.dns.records.find((r) => r.type === 'TXT' && r.value.trim() === S.txtValue);
        if (!rec) { p.err = 'We couldn\'t find the TXT record. Check the value at your DNS host.'; return; }
        if (S.clock - rec.at < 10) { p.err = 'Record not visible yet. DNS changes can take a little while to show up; wait and try again.'; return; }
        M.domain(t, p.name).status = 'Verified';
        p.err = null; p.step = 2;
        E.toast(p.name + ' verified.');
      },
      wait(S, a, fd, E) { S.clock += 15; E.toast('15 minutes later…'); },
      dkim(S, dom, fd, E) {
        const t = S.t[S.ac.tenant], sel = S.dkimValues(t, dom);
        const r1 = S.dns.records.find((r) => r.type === 'CNAME' && r.name === 'selector1._domainkey');
        const r2 = S.dns.records.find((r) => r.type === 'CNAME' && r.name === 'selector2._domainkey');
        if (!r1 || !r2 || r1.value !== sel[0] || r2.value !== sel[1]) return E.toast('CNAME record does not exist or points to the wrong place for this domain. Publish both selector records first.', 'bad');
        t.dkim[dom] = true;
        E.toast('DKIM signing enabled for ' + dom + '.');
      },
      trace(S, a, fd, E) {
        const r = S.deliver(S, fd.to);
        r.at = S.clock; r.to = fd.to;
        (S.traces = S.traces || []).unshift(r);
        S.clock += 2;
      }
    }
  };
})();
E.kits.ac = E.kits.admin;
