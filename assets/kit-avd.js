/* AVD kits: Azure Virtual Desktop pages in the Cloud Portal style, and the user's Windows App client. */
(function () {
  'use strict';
  const real = (t) => '<div class="real"><b>In the real product:</b> ' + t + '</div>';
  const tbl = (head, rows, empty) => '<table class="tbl"><thead><tr>' + head.map((h) => '<th>' + h + '</th>').join('') + '</tr></thead><tbody>' + (rows.join('') || '<tr><td colspan="' + head.length + '" class="muted">' + (empty || 'None yet.') + '</td></tr>') + '</tbody></table>';
  const td = (v, m) => '<td' + (m ? ' class="mono"' : '') + '>' + esc(v) + '</td>';
  const fld = (l, n, v, h, x) => '<label class="fl">' + l + '<input class="in" name="' + n + '" value="' + esc(v == null ? '' : v) + '"' + (h ? ' data-h="' + h + '"' : '') + ' ' + (x || '') + '></label>';
  const sel = (l, n, opts, cur, h) => '<label class="fl">' + l + '<select class="in" name="' + n + '"' + (h ? ' data-h="' + h + '"' : '') + '>' + opts.map((o) => '<option ' + (o === cur ? 'selected' : '') + '>' + esc(o) + '</option>').join('') + '</select></label>';
  const NAV = [['Storage', 'st', 'Storage (profiles share)'], ['Images', 'img', 'Golden image'], ['Azure Virtual Desktop', 'hp', 'Host pools'], ['', 'fsl', 'FSLogix settings (Intune)'], ['', 'ag', 'Application groups'], ['', 'sc', 'Scaling plans'], ['', 'old', 'Old host pool (Windows 10)']];
  const ROLES = ['Storage File Data SMB Share Reader', 'Storage File Data SMB Share Contributor', 'Storage File Data SMB Share Elevated Contributor', 'Reader'];
  const IMAGES = ['Windows 11 Enterprise multi-session + Microsoft 365 Apps', 'Windows 11 Enterprise (single-session)', 'Windows Server 2022 Datacenter'];

  function page(S) {
    const v = S.avd;
    switch (v.page) {
      case 'st': {
        const s = v.storage;
        return '<h3 class="ph">Storage for user profiles</h3>' + real('portal.azure.com › Storage accounts › (account) › File shares, Access control (IAM), Configuration') +
          (s ? '<div class="box">Storage account <b class="mono">' + esc(s.name) + '</b> · ' + esc(s.kind) + '<br>File share: <b>' + esc(s.share || '—') + '</b> · Identity-based access: <b>' + (s.kerb ? 'Microsoft Entra Kerberos' : 'Not configured') + '</b></div>' :
            '<form class="box form"><b>Create storage account</b>' + fld('Name (lowercase, globally unique)', 'name', 'stavdprofiles', 'st-name') + sel('Performance / type', 'kind', ['Premium · FileStorage', 'Standard · general-purpose v2'], 'Premium · FileStorage', 'st-kind') + '<div class="row"><button class="btn pri" data-act="avd.mkStorage" data-h="st-go">Create</button></div></form>') +
          (s ? '<div class="lgrid"><form class="lcard"><b>File share</b>' + (s.share ? '<p class="note">' + esc(s.share) + ' (100 GiB)</p>' : fld('Share name', 'share', 'profiles', 'st-share') + '<button class="btn" data-act="avd.mkShare" data-h="st-share-go">Create share</button>') + '</form>' +
            '<div class="lcard"><b>Identity-based access</b><p class="note">Lets Entra-joined session hosts open the share with the user\'s own sign-in.</p>' + (s.kerb ? '<span class="pill ok">Microsoft Entra Kerberos enabled</span>' : '<button class="btn" data-act="avd.kerb" data-h="st-kerb">Enable Microsoft Entra Kerberos</button>') + '</div>' +
            '<form class="lcard"><b>Access control (IAM) on the share</b>' + (v.rbac.length ? '<p class="small">' + v.rbac.map((r) => esc(r.role + ' → ' + r.group)).join('<br>') + '</p>' : '<p class="muted">No role assignments.</p>') + sel('Role', 'role', ROLES, ROLES[1], 'st-role') + sel('Assign to', 'group', ['AVD-Users', 'AVD-Admins', 'All users'], 'AVD-Users', 'st-group') + '<button class="btn" data-act="avd.rbac" data-h="st-rbac">Add role assignment</button></form></div>' : '');
      }
      case 'img': {
        const i = v.image;
        return '<h3 class="ph">Golden image</h3>' + real('portal.azure.com › Virtual machines (build VM) › Capture › Azure Compute Gallery') +
          '<details class="explain" open><summary>What is a golden image?</summary><p>One carefully prepared Windows install (updates, apps, settings) that every session host is copied from. Fix something once in the image, and every new host has it.</p></details>' +
          '<div class="box"><b>1. Build VM</b> ' + (i.vm ? '<span class="pill ok">' + esc(i.base) + '</span>' : '<form class="row wrap">' + sel('Marketplace image', 'base', IMAGES, IMAGES[0], 'im-base') + '<button class="btn pri" data-act="avd.buildVm" data-h="im-build">Create build VM</button></form>') + '</div>' +
          '<div class="box"><b>2. Customise</b> ' + (i.apps ? '<span class="pill ok">Apps installed, updates applied</span>' : i.vm ? '<button class="btn" data-act="avd.customise" data-h="im-custom">Install line-of-business apps and updates</button>' : '<span class="muted">Build the VM first.</span>') + '</div>' +
          '<div class="box"><b>3. Generalise and capture</b> ' + (i.version ? '<span class="pill ok">Gallery image avd-win11 version ' + esc(i.version) + '</span>' : i.apps ? '<p class="note">Sysprep removes the machine\'s identity so it can be copied many times.</p><button class="btn" data-act="avd.capture" data-h="im-capture">Sysprep and capture to the gallery (1.0.0)</button>' : '<span class="muted">Customise first.</span>') + '</div>';
      }
      case 'hp': {
        const h = v.pool;
        return '<h3 class="ph">Host pools</h3>' + real('portal.azure.com › Azure Virtual Desktop › Host pools › Create') +
          tbl(['Name', 'Type', 'Load balancing', 'Max sessions', 'Session hosts', 'Image'], [v.oldPool].concat(h ? [h] : []).map((p) => '<tr>' + td(p.name) + td(p.type) + td(p.lb) + td(p.max) + td(p.hosts + ' × ' + p.size) + td(p.image) + '</tr>')) +
          (h ? '' : '<form class="box form"><b>Create host pool</b>' + fld('Name', 'name', 'hp-win11-prod', 'hp-name') + sel('Host pool type', 'type', ['Pooled', 'Personal'], 'Pooled', 'hp-type') + sel('Load balancing', 'lb', ['Breadth-first', 'Depth-first'], 'Breadth-first', 'hp-lb') + fld('Max session limit (users per host)', 'max', '8', 'hp-max', 'type="number"') +
            '<b>Session hosts</b>' + sel('Image', 'image', ['Gallery: avd-win11 1.0.0', IMAGES[0]], 'Gallery: avd-win11 1.0.0', 'hp-image') + fld('Number of hosts', 'hosts', '4', 'hp-hosts', 'type="number"') + sel('Size', 'size', ['Standard_D4s_v5 (4 vCPU, 16 GB)', 'Standard_D8s_v5 (8 vCPU, 32 GB)', 'Standard_B2s (2 vCPU, 4 GB)'], 'Standard_D4s_v5 (4 vCPU, 16 GB)', 'hp-size') +
            sel('Join', 'join', ['Microsoft Entra ID (and enrol in Intune)', 'Active Directory domain'], 'Microsoft Entra ID (and enrol in Intune)', 'hp-join') + sel('Virtual network', 'vnet', ['vnet-avd / snet-hosts'], 'vnet-avd / snet-hosts') + '<div class="row"><button class="btn pri" data-act="avd.mkPool" data-h="hp-go">Review + create</button></div></form>');
      }
      case 'fsl': {
        const f = v.fslogix;
        const row = (k, val, note) => '<tr><td class="mono">' + k + '</td><td><input class="in mono" name="' + k + '" value="' + esc(val == null ? '' : val) + '" data-h="fs-' + k + '" aria-label="' + k + '"></td><td class="small">' + note + '</td></tr>';
        return '<h3 class="ph">FSLogix profile settings</h3>' + real('intune.microsoft.com › Devices › Configuration › Settings catalog › FSLogix › Profile Containers (assigned to the session hosts)') +
          '<details class="explain" open><summary>What FSLogix does</summary><p>In a pooled desktop, users land on a different host each day. FSLogix keeps each person\'s profile (desktop, settings, Outlook cache) in their own disk file (VHDX) on the file share, and attaches it to whichever host they sign in to. It feels like the same PC every time.</p></details>' +
          '<form><table class="tbl"><thead><tr><th>Setting</th><th>Value</th><th>Meaning</th></tr></thead><tbody>' +
          row('Enabled', f.Enabled, '1 = turn profile containers on') +
          row('VHDLocations', f.VHDLocations, 'Where profiles live: \\\\&lt;account&gt;.file.core.windows.net\\&lt;share&gt;') +
          row('SizeInMBs', f.SizeInMBs, 'Maximum size of each profile disk (30000 = 30 GB)') +
          row('IsDynamic', f.IsDynamic, '1 = the file only grows as needed') +
          row('DeleteLocalProfileWhenVHDShouldApply', f.DeleteLocalProfileWhenVHDShouldApply, '1 = remove any leftover local profile so the container always wins') +
          row('FlipFlopProfileDirectoryName', f.FlipFlopProfileDirectoryName, '1 = folders named username_SID, easier to read') +
          '</tbody></table><div class="row" style="margin-top:10px"><button class="btn pri" data-act="avd.fslogix" data-h="fs-go">Save and assign to the session hosts</button></div></form>';
      }
      case 'ag': {
        const a = v.ag;
        return '<h3 class="ph">Application groups and workspace</h3>' + real('Azure Virtual Desktop › Application groups (Assignments), Workspaces (Application groups)') +
          (v.pool ? '<div class="box">Desktop application group <b>' + esc(v.pool.name) + '-DAG</b><br>Assigned to: <b>' + esc(a.assigned || 'nobody') + '</b> · Workspace: <b>' + esc(a.ws || 'not registered') + '</b></div>' +
            '<div class="lgrid"><form class="lcard"><b>Assignments</b>' + sel('Users or group', 'group', ['AVD-Users', 'AVD-Admins', 'All users'], 'AVD-Users', 'ag-group') + '<button class="btn" data-act="avd.assign" data-h="ag-assign">Add</button></form>' +
            '<form class="lcard"><b>Workspace</b>' + fld('Workspace name', 'ws', 'ws-contoso', 'ag-ws') + '<button class="btn" data-act="avd.ws" data-h="ag-ws-go">Register application group</button><p class="note">The workspace is what users see in the Windows App: a list of desktops and apps.</p></form></div>' : '<p class="muted">Create the host pool first.</p>');
      }
      case 'sc': {
        const c = v.scaling;
        return '<h3 class="ph">Scaling plan</h3>' + real('Azure Virtual Desktop › Scaling plans › Create (pooled)') +
          '<details class="explain" open><summary>Why?</summary><p>Session hosts cost money every hour they run. A scaling plan starts them before people arrive and switches them off when they leave. On weekdays it\'s typical to save a third or more.</p></details>' +
          (c ? '<div class="okbox">Scaling plan <b>' + esc(c.name) + '</b> on ' + esc(c.pool) + ': ramp-up ' + esc(c.up) + ', ramp-down ' + esc(c.down) + ', weekends off.</div>' :
            '<form class="box form">' + fld('Name', 'name', 'sp-weekdays', 'sc-name') + fld('Ramp-up starts', 'up', '07:00', 'sc-up') + fld('Ramp-down starts', 'down', '18:30', 'sc-down') + sel('Weekends', 'we', ['Hosts off', 'Same as weekdays'], 'Hosts off') + sel('Host pool', 'pool', v.pool ? [v.pool.name] : ['(create the host pool first)'], '', 'sc-pool') + '<div class="row"><button class="btn pri" data-act="avd.scaling" data-h="sc-go">Create</button></div></form>');
      }
      case 'old': {
        const o = v.oldPool;
        return '<h3 class="ph">Old host pool: ' + esc(o.name) + '</h3>' + real('Azure Virtual Desktop › Host pools › (pool) › Session hosts › Drain mode') +
          tbl(['Session host', 'Status', 'Active sessions', 'Drain mode'], o.list.map((h, i) => '<tr>' + td(h.name) + '<td><span class="pill ok">Available</span></td>' + td(h.drain ? 0 : h.sessions) + '<td>' + (h.drain ? '<span class="pill warn">On</span>' : '<button class="btn link" data-act="avd.drain" data-arg="' + i + '" data-h="old-drain">Turn on</button>') + '</td></tr>')) +
          '<p class="note"><b>Drain mode</b> stops new sign-ins to a host but doesn\'t kick anyone off. As people sign out, the old pool empties by itself.</p>';
      }
    }
    return '';
  }

  E.kits.avd = {
    render(S) {
      S.seen['avd:' + S.avd.page] = true;
      let g = null;
      const nav = NAV.map(([grp, id, l]) => { let h = ''; if (grp && grp !== g) { h += '<div class="ng">' + esc(grp) + '</div>'; g = grp; } return h + '<button class="ni ' + (S.avd.page === id ? 'on' : '') + (grp ? ' sub' : '') + '" data-act="avd.page" data-arg="' + id + '" data-h="avd-nav-' + id + '">' + esc(l) + '</button>'; }).join('');
      return '<div class="k-top az"><span class="kt">Cloud Portal · Azure Virtual Desktop <span class="kmod">modelled on the Azure portal and Intune</span></span><span class="ku">admin@contoso-demo.com</span></div><div class="k-body"><nav class="k-nav">' + nav + '</nav><section class="k-main">' + page(S) + '</section></div>';
    },
    actions: {
      page(S, p) { S.avd.page = p; },
      mkStorage(S, a, fd, E) { const n = (fd.name || '').trim(); if (!/^[a-z0-9]{3,24}$/.test(n)) return E.toast('Storage account names: 3–24 lowercase letters and numbers only.', 'warn'); S.avd.storage = { name: n, kind: fd.kind, share: null, kerb: false }; E.toast('Storage account created.'); },
      mkShare(S, a, fd, E) { const n = (fd.share || '').trim().toLowerCase(); if (!n) return; S.avd.storage.share = n; E.toast('File share ' + n + ' created.'); },
      kerb(S, a, fd, E) { S.avd.storage.kerb = true; E.toast('Microsoft Entra Kerberos enabled on the storage account.'); },
      rbac(S, a, fd, E) { if (!S.avd.rbac.some((r) => r.role === fd.role && r.group === fd.group)) S.avd.rbac.push({ role: fd.role, group: fd.group }); E.toast(fd.role + ' assigned to ' + fd.group + '.'); },
      buildVm(S, a, fd, E) { E.runJob({ label: 'Creating the build VM from the marketplace image…', ms: 2500, min: 10, done() { S.avd.image.vm = true; S.avd.image.base = fd.base; } }); },
      customise(S, a, fd, E) { E.runJob({ label: 'Installing apps and Windows updates on the build VM…', ms: 3000, min: 90, done() { S.avd.image.apps = true; } }); },
      capture(S, a, fd, E) { E.runJob({ label: 'Running Sysprep and capturing to Azure Compute Gallery…', ms: 3000, min: 40, done() { S.avd.image.version = '1.0.0'; E.toast('Image version 1.0.0 is in the gallery.'); } }); },
      mkPool(S, a, fd, E) {
        const max = parseInt(fd.max, 10), n = parseInt(fd.hosts, 10);
        if (fd.type !== 'Pooled') return E.toast('Contoso\'s users share hosts: choose Pooled.', 'warn');
        if (/^Gallery/.test(fd.image) && !S.avd.image.version) return E.toast('There\'s no gallery image yet. Finish the golden image first.', 'warn');
        if (!(max > 0) || !(n > 0)) return E.toast('Enter the session limit and number of hosts.', 'warn');
        const p = { name: (fd.name || 'hp-win11-prod').trim(), type: 'Pooled', lb: fd.lb, max, hosts: n, size: fd.size.split(' ')[0], image: fd.image, join: fd.join };
        E.runJob({ label: 'Deploying ' + n + ' session hosts and joining them to Entra ID…', ms: 5000, min: 50, done() { S.avd.pool = p; E.toast('Host pool ready with ' + n + ' session hosts.'); } });
      },
      fslogix(S, a, fd, E) { ['Enabled', 'VHDLocations', 'SizeInMBs', 'IsDynamic', 'DeleteLocalProfileWhenVHDShouldApply', 'FlipFlopProfileDirectoryName'].forEach((k) => { S.avd.fslogix[k] = (fd[k] || '').trim(); }); E.toast('FSLogix settings saved and assigned to the session hosts.'); },
      assign(S, a, fd, E) { S.avd.ag.assigned = fd.group; E.toast(fd.group + ' can now see the desktop.'); },
      ws(S, a, fd, E) { S.avd.ag.ws = (fd.ws || '').trim() || 'ws-contoso'; E.toast('Registered in workspace ' + S.avd.ag.ws + '.'); },
      scaling(S, a, fd, E) { if (!S.avd.pool) return E.toast('Create the host pool first.', 'warn'); S.avd.scaling = { name: fd.name, up: fd.up, down: fd.down, pool: S.avd.pool.name }; E.toast('Scaling plan created.'); },
      drain(S, i) { S.avd.oldPool.list[+i].drain = true; }
    }
  };

  /* ---------- Windows App (user view) ---------- */
  E.kits.wapp = {
    render(S) {
      const w = S.wapp, r = w.result;
      let body;
      if (!w.signedIn) body = '<div class="oo-c"><p class="oo-big">Windows App</p><p class="oo-sub">The app people use to open their work desktop</p><input class="in" value="jordan.lee@contoso-demo.com" readonly aria-label="Email"><button class="btn pri big" data-act="wapp.signin" data-h="wa-signin">Sign in</button></div>';
      else if (!r) body = '<div class="oo-c"><p class="oo-big">Your workspaces</p>' + (S.wappDesktops(S).length ? S.wappDesktops(S).map((d) => '<button class="btn big" data-act="wapp.open" data-arg="' + esc(d) + '" data-h="wa-open">' + esc(d) + '</button>').join('') : '<p class="oo-sub">Nothing here. You aren\'t assigned to any desktop yet.</p><button class="btn" data-act="wapp.refresh">Refresh</button>') + '</div>';
      else body = '<div class="oo-c"><p class="oo-big">' + (r.ok ? 'Desktop open' : 'Something isn\'t right') + '</p>' + r.lines.map((l) => '<p class="' + (l.bad ? 'oo-bad' : 'oo-sub') + '">' + esc(l.t) + '</p>').join('') + '<div class="row"><button class="btn" data-act="wapp.signout" data-h="wa-signout">Sign out</button></div></div>';
      return '<div class="k-top oobe"><span class="kt">Windows App · Jordan\'s laptop <span class="kmod">the Remote Desktop client</span></span><span class="ku">jordan.lee@contoso-demo.com</span></div><div class="oobe-screen">' + body + '</div>';
    },
    actions: {
      signin(S) { S.wapp.signedIn = true; },
      refresh() {},
      open(S, d, fd, E) { E.runJob({ label: 'Connecting, signing in to a session host, loading the profile…', ms: 2500, min: 2, done() { S.wapp.result = S.wappConnect(S); } }); },
      signout(S) { S.wapp.result = null; }
    }
  };
})();
