/* Intune kits: a simplified Intune admin center and a new laptop's first-run setup (OOBE). */
(function () {
  'use strict';
  const real = (t) => '<div class="real"><b>In the real product:</b> ' + t + '</div>';
  const tbl = (head, rows, empty) => '<table class="tbl"><thead><tr>' + head.map((h) => '<th>' + h + '</th>').join('') + '</tr></thead><tbody>' + (rows.join('') || '<tr><td colspan="' + head.length + '" class="muted">' + (empty || 'None yet.') + '</td></tr>') + '</tbody></table>';
  const td = (v, m) => '<td' + (m ? ' class="mono"' : '') + '>' + esc(v) + '</td>';
  const fld = (l, n, v, h, x) => '<label class="fl">' + l + '<input class="in" name="' + n + '" value="' + esc(v || '') + '"' + (h ? ' data-h="' + h + '"' : '') + ' ' + (x || '') + '></label>';
  const sel = (l, n, opts, cur, h) => '<label class="fl">' + l + '<select class="in" name="' + n + '"' + (h ? ' data-h="' + h + '"' : '') + '>' + opts.map((o) => { const v = Array.isArray(o) ? o[0] : o, t = Array.isArray(o) ? o[1] : o; return '<option value="' + esc(v) + '" ' + (v === cur ? 'selected' : '') + '>' + esc(t) + '</option>'; }).join('') + '</select></label>';
  const RULE = '(device.devicePhysicalIDs -any (_ -startsWith "[ZTDid]"))';
  const NAV = [['', 'home', 'Home'], ['Devices › Windows › Enrollment', 'ap', 'Windows Autopilot devices'], ['', 'prof', 'Deployment profiles'], ['', 'esp', 'Enrollment Status Page'], ['Groups', 'groups', 'All groups'], ['Apps', 'apps', 'Windows apps'], ['Devices', 'comp', 'Compliance policies'], ['', 'conf', 'Configuration profiles'], ['', 'all', 'All devices']];

  function page(S) {
    const I = S.in;
    const groupOpts = I.groups.map((g) => g.name);
    switch (I.page) {
      case 'home':
        return '<h3 class="ph">Microsoft Intune admin center</h3>' + real('intune.microsoft.com') + '<div class="cards"><div class="card"><div class="cl">Autopilot devices</div><div class="cv">' + I.devices.length + '</div></div><div class="card"><div class="cl">Enrolled devices</div><div class="cv">' + I.enrolled.length + '</div></div><div class="card"><div class="cl">Apps</div><div class="cv">' + I.apps.length + '</div></div></div>';
      case 'ap':
        return '<h3 class="ph">Windows Autopilot devices</h3>' + real('Devices › Windows › Enrollment › Devices (under Windows Autopilot)') +
          '<div class="tb"><button class="btn tool pri" data-act="in.import" data-h="in-import">Import (CSV of hardware hashes)</button><button class="btn tool" data-act="in.sync" data-h="in-sync">Sync</button></div>' +
          tbl(['Serial number', 'Manufacturer', 'Model', 'Group tag', 'Profile status'], I.devices.map((d) => '<tr>' + td(d.serial, 1) + td(d.make) + td(d.model) + td(d.tag || '') + '<td>' + (d.profile ? '<span class="pill ok">Assigned: ' + esc(d.profile) + '</span>' : '<span class="pill warn">Not assigned</span>') + '</td></tr>'), 'No devices. Import the CSV from the supplier.') +
          '<p class="note">A <b>hardware hash</b> is a fingerprint of the laptop. Importing it tells Microsoft: "when this exact device first starts, send it to Contoso\'s setup".</p>';
      case 'prof': {
        const p = I.profile;
        if (p) return '<h3 class="ph">Deployment profiles</h3>' + real('Devices › Windows › Enrollment › Deployment profiles') + '<div class="box"><b>' + esc(p.name) + '</b> · ' + esc(p.mode) + ' · ' + esc(p.join) + ' · device name ' + esc(p.nameT) + ' · users are ' + esc(p.acct) + '<div class="small" style="margin-top:6px">Assigned to: <b>' + esc(p.group || 'nobody yet') + '</b></div>' + '<form class="row" style="margin-top:8px">' + sel(p.group ? 'Change assignment to' : 'Assign to group', 'group', groupOpts.length ? groupOpts : ['(create a group first)'], '', 'pr-assign') + '<button class="btn pri" data-act="in.assignProfile" data-h="pr-assign-go">' + (p.group ? 'Change' : 'Assign') + '</button></form>' + '</div>';
        return '<h3 class="ph">Create Windows Autopilot deployment profile</h3>' + real('Devices › Windows › Enrollment › Deployment profiles › Create profile › Windows PC') +
          '<form class="box form">' + fld('Name', 'name', 'Contoso Standard', 'pr-name') + sel('Deployment mode', 'mode', ['User-driven', 'Self-deploying'], 'User-driven', 'pr-mode') + sel('Join to Microsoft Entra ID as', 'join', ['Microsoft Entra joined', 'Microsoft Entra hybrid joined'], 'Microsoft Entra joined', 'pr-join') +
          sel('User account type', 'acct', ['Standard', 'Administrator'], 'Standard', 'pr-acct') + fld('Apply device name template (max 15 characters)', 'nameT', '', 'pr-namet', 'placeholder="e.g. CON-%SERIAL%"') +
          '<label class="chk"><input type="checkbox" checked disabled> Hide privacy settings and licence terms</label>' + (I.profErr ? '<div class="errbox">' + esc(I.profErr) + '</div>' : '') + '<div class="row"><button class="btn pri" data-act="in.mkProfile" data-h="pr-go">Create</button></div></form>';
      }
      case 'esp':
        return '<h3 class="ph">Enrollment Status Page</h3>' + real('Devices › Windows › Enrollment › Enrollment Status Page') + '<form class="box form"><p class="note">The ESP is the progress screen the user sees during setup. It can hold them there until the important apps are installed, so they never reach a half-ready desktop.</p>' +
          sel('Show app and profile installation progress', 'show', ['Yes', 'No'], I.esp.show || 'No', 'esp-show') + sel('Block device use until required apps are installed', 'block', ['Yes', 'No'], I.esp.block || 'No', 'esp-block') + sel('Assigned to', 'group', ['All devices'].concat(groupOpts), I.esp.group || 'All devices') + '<div class="row"><button class="btn pri" data-act="in.esp" data-h="esp-go">Save</button></div></form>';
      case 'groups':
        return '<h3 class="ph">Groups</h3>' + real('Groups › All groups › New group (Microsoft Entra ID)') + tbl(['Name', 'Type', 'Membership', 'Members'], I.groups.map((g) => '<tr>' + td(g.name) + td('Security') + td(g.dynamic ? 'Dynamic device' : 'Assigned') + td(g.dynamic && g.rule === RULE ? I.devices.length : (g.members || 0)) + '</tr>')) +
          '<form class="box form"><b>New group</b>' + fld('Group name', 'name', '', 'gr-name') + sel('Membership type', 'type', [['dyn', 'Dynamic device'], ['assigned', 'Assigned']], 'dyn', 'gr-type') +
          sel('Dynamic membership rule', 'rule', [['', 'Choose a rule…'], [RULE, 'All Autopilot devices: ' + RULE], ['(device.deviceOSType -eq "Windows")', 'All Windows devices: (device.deviceOSType -eq "Windows")'], ['(user.department -eq "Sales")', 'Sales users: (user.department -eq "Sales")']], '', 'gr-rule') + '<div class="row"><button class="btn pri" data-act="in.mkGroup" data-h="gr-go">Create</button></div></form>' +
          '<p class="note"><b>Dynamic</b> groups fill themselves using a rule, so every new Autopilot laptop lands in the right group without anyone adding it.</p>';
      case 'apps':
        return '<h3 class="ph">Windows apps</h3>' + real('Apps › Windows › Add') + tbl(['App', 'Type', 'Assignment'], I.apps.map((a) => '<tr>' + td(a.name) + td(a.type) + '<td>' + (a.group ? '<span class="pill ok">Required · ' + esc(a.group) + '</span>' : '<span class="pill warn">Not assigned</span>') + '</td></tr>')) +
          '<form class="box row wrap">' + sel('Add app', 'app', ['Microsoft 365 Apps for Windows', 'Company Portal (Microsoft Store app)', '7-Zip (Win32 app)'], 'Microsoft 365 Apps for Windows', 'ap-app') + sel('Assign as Required to', 'group', groupOpts.length ? groupOpts : ['(create a group first)'], '', 'ap-group') + '<button class="btn pri" data-act="in.addApp" data-h="ap-go">Add and assign</button></form>' +
          '<p class="note"><b>Required</b> installs automatically. <b>Available</b> shows the app in Company Portal for users to pick themselves.</p>';
      case 'comp':
        return '<h3 class="ph">Compliance policies</h3>' + real('Devices › Compliance › Create policy › Windows 10 and later') + tbl(['Policy', 'Rules', 'Assigned to'], I.comp.map((c) => '<tr>' + td(c.name) + td(c.rules) + td(c.group) + '</tr>')) +
          '<form class="box form">' + fld('Name', 'name', 'Contoso Windows baseline', 'cp-name') + '<label class="chk"><input type="checkbox" name="bitlocker" value="1" data-h="cp-bl"> Require BitLocker</label><label class="chk"><input type="checkbox" name="fw" value="1"> Require firewall</label><label class="chk"><input type="checkbox" name="av" value="1"> Require antivirus</label>' + sel('Assign to', 'group', groupOpts.length ? groupOpts : ['(create a group first)'], '', 'cp-group') + '<div class="row"><button class="btn pri" data-act="in.mkComp" data-h="cp-go">Create</button></div></form>' +
          '<p class="note">A compliance policy <b>checks</b> a device. It doesn\'t change it. Pair it with a configuration profile that actually turns BitLocker on.</p>';
      case 'conf':
        return '<h3 class="ph">Configuration profiles</h3>' + real('Devices › Configuration › Create › Endpoint protection / Settings catalog') + tbl(['Profile', 'Settings', 'Assigned to'], I.conf.map((c) => '<tr>' + td(c.name) + td(c.settings) + td(c.group) + '</tr>')) +
          '<form class="box form">' + fld('Name', 'name', 'Contoso BitLocker', 'cf-name') + '<label class="chk"><input type="checkbox" name="encrypt" value="1" data-h="cf-enc"> Encrypt devices with BitLocker (silently, recovery key saved to Entra ID)</label>' + sel('Assign to', 'group', groupOpts.length ? groupOpts : ['(create a group first)'], '', 'cf-group') + '<div class="row"><button class="btn pri" data-act="in.mkConf" data-h="cf-go">Create</button></div></form>';
      case 'all':
        return '<h3 class="ph">All devices</h3>' + real('Devices › All devices') + tbl(['Device name', 'Primary user', 'Join type', 'Compliance', 'Apps'], I.enrolled.map((d) => '<tr>' + td(d.name, 1) + td(d.user) + td(d.join) + '<td><span class="pill ' + (d.compliant ? 'ok' : 'warn') + '">' + (d.compliant ? 'Compliant' : 'Not compliant') + '</span></td>' + td(d.apps.join(', ')) + '</tr>'), 'No enrolled devices yet.');
    }
    return '';
  }

  E.kits.in = {
    render(S) {
      S.seen['in:' + S.in.page] = true;
      let g = null;
      const nav = NAV.map(([grp, id, l]) => { let h = ''; if (grp && grp !== g) { h += '<div class="ng">' + esc(grp) + '</div>'; g = grp; } return h + '<button class="ni ' + (S.in.page === id ? 'on' : '') + (grp ? ' sub' : '') + '" data-act="in.page" data-arg="' + id + '" data-h="in-nav-' + id + '">' + esc(l) + '</button>'; }).join('');
      return '<div class="k-top intune"><span class="kt">Intune admin center <span class="kmod">modelled on Microsoft Intune</span></span><span class="ku">admin@contoso-demo.com</span></div><div class="k-body"><nav class="k-nav">' + nav + '</nav><section class="k-main">' + page(S) + '</section></div>';
    },
    actions: {
      page(S, p) { S.in.page = p; },
      import(S, a, fd, E) {
        if (S.in.devices.length) return E.toast('Already imported.');
        E.runJob({ label: 'Importing 25 hardware hashes (can take up to 15 minutes)…', ms: 3000, min: 15, done() { S.in.devices = S.supplierCsv(S); E.toast(S.in.devices.length + ' devices imported.'); } });
      },
      sync(S, a, fd, E) { E.runJob({ label: 'Syncing with the Autopilot service…', ms: 1500, min: 5, done() { S.applyProfiles(S); } }); },
      mkGroup(S, a, fd, E) {
        const n = (fd.name || '').trim(); if (!n) return E.toast('Name the group.', 'warn');
        if (fd.type === 'dyn' && !fd.rule) return E.toast('Choose a membership rule.', 'warn');
        S.in.groups.push({ name: n, dynamic: fd.type === 'dyn', rule: fd.rule }); E.toast('Group ' + n + ' created.');
      },
      mkProfile(S, a, fd, E) {
        const t = (fd.nameT || '').trim();
        if (t && t.replace(/%SERIAL%/g, 'X'.repeat(10)).replace(/%RAND:(\d+)%/g, (m, d) => 'X'.repeat(+d)).length > 15) { S.in.profErr = 'Device names can be at most 15 characters. With %SERIAL% (often 10+ characters) the prefix must be very short, or use %RAND:x%.'; return; }
        if (t && !/^[A-Za-z0-9-%:]+$/.test(t)) { S.in.profErr = 'Use only letters, numbers, hyphens and the %SERIAL% or %RAND:x% macros.'; return; }
        S.in.profErr = null;
        S.in.profile = { name: fd.name || 'Contoso Standard', mode: fd.mode, join: fd.join, acct: fd.acct, nameT: t || '(Windows default)', group: null };
        E.toast('Profile created. Now assign it to a group.');
      },
      assignProfile(S, a, fd, E) {
        const g = S.in.groups.find((x) => x.name === fd.group); if (!g) return E.toast('Create a group first.', 'warn');
        S.in.profile.group = g.name;
        E.runJob({ label: 'Assigning the profile to devices in ' + g.name + '…', ms: 2500, min: 15, done() { S.applyProfiles(S); E.toast('Profile assignment done. Check the Autopilot devices list.'); } });
      },
      esp(S, a, fd, E) { S.in.esp = { show: fd.show, block: fd.block, group: fd.group }; E.toast('Enrollment Status Page saved.'); },
      addApp(S, a, fd, E) {
        if (!S.in.groups.some((g) => g.name === fd.group)) return E.toast('Create a group first.', 'warn');
        const ex = S.in.apps.find((x) => x.name === fd.app); const type = /Store/.test(fd.app) ? 'Microsoft Store app' : /Win32/.test(fd.app) ? 'Win32 app' : 'Microsoft 365 Apps';
        if (ex) ex.group = fd.group; else S.in.apps.push({ name: fd.app, type, group: fd.group });
        E.toast(fd.app + ' assigned as Required.');
      },
      mkComp(S, a, fd, E) { if (!S.in.groups.some((g) => g.name === fd.group)) return E.toast('Create a group first.', 'warn'); S.in.comp.push({ name: fd.name, bitlocker: !!fd.bitlocker, rules: ['BitLocker', 'Firewall', 'Antivirus'].filter((r, i) => [fd.bitlocker, fd.fw, fd.av][i]).join(', ') || 'none', group: fd.group }); E.toast('Compliance policy created.'); },
      mkConf(S, a, fd, E) { if (!S.in.groups.some((g) => g.name === fd.group)) return E.toast('Create a group first.', 'warn'); S.in.conf.push({ name: fd.name, encrypt: !!fd.encrypt, settings: fd.encrypt ? 'BitLocker: encrypt silently' : 'none', group: fd.group }); E.toast('Configuration profile created.'); }
    }
  };

  /* ---------- New laptop: first-run setup ---------- */
  E.kits.oobe = {
    render(S) {
      const o = S.oobe, st = o.stage;
      let body = '';
      if (st === 'off') body = '<div class="oo-c"><p class="oo-big">A new laptop, straight from the supplier.</p><p class="oo-sub">Serial ' + esc(o.serial) + '</p><button class="btn pri big" data-act="oobe.power" data-h="oo-power">Power on</button></div>';
      else if (st === 'region') body = '<div class="oo-c"><p class="oo-big">Is this the right country or region?</p><select class="in" aria-label="Region"><option>Netherlands</option><option>Germany</option><option>India</option></select><p class="oo-big" style="margin-top:20px">Keyboard layout</p><select class="in" aria-label="Keyboard"><option>US</option><option>United States-International</option></select><button class="btn pri big" data-act="oobe.next" data-arg="wifi" data-h="oo-yes" style="margin-top:20px">Yes</button></div>';
      else if (st === 'wifi') body = '<div class="oo-c"><p class="oo-big">Let\'s connect you to a network</p><button class="btn big" data-act="oobe.wifi" data-h="oo-wifi">Contoso-Staff (Wi-Fi)</button><p class="oo-sub">The laptop needs internet now: this is when it asks Microsoft "do I belong to someone?"</p></div>';
      else if (st === 'generic') body = '<div class="oo-c"><p class="oo-big">How would you like to set up this device?</p><p class="oo-sub">Set up for personal use · Set up for work or school</p><div class="errbox" style="max-width:520px">This is plain Windows setup: no "Welcome to Contoso". Autopilot didn\'t recognise this laptop.</div><button class="btn big" data-act="oobe.shift" data-h="oo-shift">Press Shift+F10 (open a command prompt)</button></div>';
      else if (st === 'cmd') body = '<div class="oo-term">' + o.cmdLines.map((l) => '<div>' + esc(l) + '</div>').join('') + '<div class="row" style="margin-top:12px"><button class="btn" data-act="oobe.capture" data-h="oo-capture">Run the commands</button></div></div>';
      else if (st === 'signin') body = '<div class="oo-c"><p class="oo-brand">Contoso</p><p class="oo-big">Welcome to Contoso!</p><p class="oo-sub">Sign in with your work account</p><input class="in" id="oo-user" value="jordan.lee@contoso-demo.com" aria-label="Email"><input class="in" value="•••••••• (simulated)" readonly aria-label="Password"><button class="btn pri big" data-act="oobe.signin" data-h="oo-signin">Sign in</button></div>';
      else if (st === 'esp') body = '<div class="oo-c"><p class="oo-brand">Contoso</p><p class="oo-big">Setting up your device for work</p><ul class="oo-esp"><li>Device preparation <b>' + (o.p > 0.2 ? '✓ Complete' : 'Working…') + '</b></li><li>Device setup (security policies, apps) <b>' + (o.p > 0.6 ? '✓ Complete' : o.p > 0.2 ? 'Working… (' + Math.round(o.p * 100) + '%)' : 'Waiting') + '</b></li><li>Account setup <b>' + (o.p >= 1 ? '✓ Complete' : o.p > 0.6 ? 'Working…' : 'Waiting') + '</b></li></ul><p class="oo-sub">This screen is the Enrollment Status Page.</p></div>';
      else if (st === 'desktop') body = '<div class="oo-c"><p class="oo-big">Desktop ready</p><p class="oo-sub">Signed in as jordan.lee@contoso-demo.com · Device name ' + esc(o.name) + '</p><p class="oo-sub">Outlook, Teams and Word are on the Start menu. BitLocker is on.</p></div>';
      return '<div class="k-top oobe"><span class="kt">New laptop · first start <span class="kmod">Windows setup (OOBE)</span></span><span class="ku">Serial ' + esc(o.serial) + '</span></div><div class="oobe-screen">' + body + '</div>';
    },
    actions: {
      power(S, a, fd, E) { E.runJob({ label: 'Starting up…', ms: 1500, min: 1, done() { S.oobe.stage = 'region'; } }); },
      next(S, st) { S.oobe.stage = st; },
      wifi(S, a, fd, E) { E.runJob({ label: 'Connecting, checking for updates, contacting Windows Autopilot…', ms: 2500, min: 5, done() { S.oobe.stage = S.oobeKnown(S) ? 'signin' : 'generic'; } }); },
      shift(S) { S.oobe.stage = 'cmd'; S.oobe.cmdLines = ['Microsoft Windows [Version 10.0.26100]', 'X:\\> powershell', 'PS> Install-Script -Name Get-WindowsAutopilotInfo -Force', 'PS> Get-WindowsAutopilotInfo -Online -GroupTag Contoso', '(this uploads the hardware hash straight into Intune after an admin signs in)']; },
      capture(S, a, fd, E) {
        E.runJob({ label: 'Collecting the hardware hash and uploading it to Intune…', ms: 3000, min: 20, done() {
          S.in.devices.push({ serial: S.oobe.serial, make: 'Dell Inc.', model: 'Latitude 7450', tag: 'Contoso', profile: null });
          S.applyProfiles(S); S.flags.hashFixed = true; S.oobe.stage = 'off'; E.toast('Hash uploaded and profile assigned. Restart the laptop (Power on) to run setup again.');
        } });
      },
      signin(S, a, fd, E) {
        S.oobe.stage = 'esp'; S.oobe.p = 0;
        E.runJob({ label: 'Enrollment Status Page: installing policies and apps…', ms: 6000, min: 45, tick(p) { S.oobe.p = p; }, done() { S.finishEnrol(S); S.oobe.stage = 'desktop'; } });
      }
    }
  };
})();
