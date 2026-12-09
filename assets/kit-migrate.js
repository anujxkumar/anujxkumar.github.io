/* Server migration kits: Hyper-V Manager (with the Azure Migrate appliance's configuration page) and Azure Migrate. */
(function () {
  'use strict';
  const real = (t) => '<div class="real"><b>In the real product:</b> ' + t + '</div>';
  const gb = (n) => n >= 1024 ? (n / 1024).toFixed(1) + ' TB' : n + ' GB';
  const flyout = (S, ns, title, body, foot) => '<div class="scrim" data-act="' + ns + '.close"></div><form class="flyout" role="dialog" aria-label="' + esc(title) + '"><div class="fhead"><b>' + esc(title) + '</b><button class="x" data-act="' + ns + '.close" aria-label="Close">✕</button></div><div class="fbody">' + body + '</div><div class="ffoot">' + foot + '</div></form>';
  const GROUPS = ['Hyper-V Administrators', 'Remote Management Users', 'Performance Monitor Users'];

  /* ---------- Hyper-V Manager ---------- */
  E.kits.hv = {
    render(S) {
      const h = S.hv;
      S.seen['hv:' + h.page] = true;
      let main = '';
      if (h.page === 'acm') main = acmHTML(S);
      else if (h.page === 'groups') main = groupsHTML(S);
      else {
        const rows = h.vms.map((v) => '<tr class="click ' + (h.sel === v.name ? 'selrow' : '') + '" data-act="hv.sel" data-arg="' + esc(v.name) + '" data-h="vm-' + esc(v.name) + '"><td>' + esc(v.name) + '</td><td>' + (v.state === 'Running' ? '<span class="pill ok">Running</span>' : '<span class="pill">' + esc(v.state) + '</span>') + '</td><td>' + (v.state === 'Running' ? v.cpuUse + ' %' : '') + '</td><td>' + (v.state === 'Running' ? v.ram + ' GB' : '') + '</td><td>' + v.gen + '</td></tr>').join('');
        const v = h.vms.find((x) => x.name === h.sel);
        const det = v ? '<div class="box"><b>' + esc(v.name) + '</b> · ' + esc(v.os) + (v.role ? ' · ' + esc(v.role) : '') + '<div class="small" style="margin-top:6px">' + v.cpu + ' virtual processors · ' + v.ram + ' GB memory · Disks: ' + v.disks.map(gb).join(' + ') + ' · Generation ' + v.gen + '</div>' +
          (v.appliance ? '<div class="row" style="margin-top:10px">' + (v.state === 'Running' ? '<button class="btn pri" data-act="hv.connect" data-h="hv-connect">Connect (open the appliance\'s configuration page)</button>' : '<button class="btn pri" data-act="hv.start" data-h="hv-start">Start</button>') + '</div>' : '') + '</div>' : '<p class="note">Select a virtual machine to see its details.</p>';
        main = '<h3 class="ph">Virtual Machines on HV01</h3>' + real('Windows Server › Hyper-V Manager (virtmgmt.msc) on the host') +
          '<table class="tbl"><thead><tr><th>Name</th><th>State</th><th>CPU usage</th><th>Assigned memory</th><th>Generation</th></tr></thead><tbody>' + rows + '</tbody></table>' + det;
      }
      const actions = '<div class="ng">HV01</div><button class="ni" data-act="hv.page" data-arg="vms">Virtual machines</button><button class="ni" data-act="hv.panel" data-arg="import" data-h="hv-import">Import Virtual Machine…</button><button class="ni" data-act="hv.page" data-arg="groups" data-h="hv-groups">Local users and groups</button><button class="ni" data-act="hv.panel" data-arg="provider" data-h="hv-provider">Run Site Recovery provider setup…</button>' +
        (S.hv.appliance ? '<div class="ng">Appliance</div><button class="ni" data-act="hv.connect" data-h="hv-connect">AZMIGAPP01 configuration</button>' : '');
      return '<div class="k-top hv"><span class="kt">Hyper-V Manager <span class="kmod">modelled on Windows Hyper-V Manager</span></span><span class="ku">Host: ' + esc(h.host) + '</span></div>' +
        '<div class="k-body"><nav class="k-nav" aria-label="Actions">' + actions + '</nav><section class="k-main">' + main + '</section></div>' + panelHV(S);
    },
    actions: {
      page(S, p) { S.hv.page = p; S.hv.panel = null; },
      sel(S, n) { S.hv.sel = n; S.hv.page = 'vms'; },
      close(S) { S.hv.panel = null; },
      panel(S, k) { S.hv.panel = { kind: k }; },
      start(S, a, fd, E) { const v = S.hv.vms.find((x) => x.name === S.hv.sel); E.runJob({ label: 'Starting ' + v.name + '…', ms: 2000, min: 3, done() { v.state = 'Running'; v.cpuUse = 6; } }); },
      connect(S, a, fd, E) { const v = S.hv.vms.find((x) => x.appliance); if (!v || v.state !== 'Running') return E.toast('Start the appliance VM first.', 'warn'); S.hv.page = 'acm'; },
      import(S, a, fd, E) {
        if (!S.am.downloaded) { S.hv.panel.err = 'Download the appliance from Azure Migrate first (Discover › Download).'; return; }
        if (S.hv.appliance) { S.hv.panel = null; return; }
        S.hv.panel = null;
        E.runJob({ label: 'Importing the Azure Migrate appliance (about 12 GB)…', ms: 4000, min: 25, done() { S.hv.appliance = true; S.hv.vms.push({ name: 'AZMIGAPP01', os: 'Windows Server 2022 (Azure Migrate appliance)', cpu: 8, ram: 16, disks: [80], gen: 1, state: 'Off', cpuUse: 0, appliance: true }); S.hv.sel = 'AZMIGAPP01'; E.toast('Appliance imported. Select it and Start.'); } });
      },
      addMember(S, a, fd, E) {
        const g = S.hv.groups[fd.group]; const u = (fd.user || '').trim();
        if (!u) return E.toast('Enter an account, e.g. CONTOSO\\svc-azmigrate.', 'warn');
        if (!g.includes(u)) g.push(u);
        E.toast(u + ' added to ' + fd.group + '.');
      },
      provider(S, a, fd, E) {
        if (!S.am.providerKey) { S.hv.panel.err = 'Download the provider and the registration key file from Azure Migrate first (Migration tools › Discover › Prepare Hyper-V host servers).'; return; }
        S.hv.panel = null;
        E.runJob({ label: 'Installing Azure Site Recovery provider and Recovery Services agent on HV01…', ms: 3500, min: 15, done() { S.hv.provider = true; E.toast('HV01 registered with the project for replication.'); } });
      },
      register(S, a, fd, E) {
        if ((fd.key || '').trim() !== S.am.key) { S.hv.acmErr = 'That key doesn\'t match any Azure Migrate project. Copy it again from Discover.'; return; }
        S.hv.acmErr = null;
        E.runJob({ label: 'Signing in to Azure and registering the appliance…', ms: 2500, min: 5, done() { S.hv.acm.registered = true; } });
      },
      addCred(S, a, fd, E) {
        const u = (fd.user || '').trim();
        if (!u) { S.hv.acmErr = 'Enter the account the appliance will use to connect to the host.'; return; }
        S.hv.acm.cred = u; S.hv.acm.host = (fd.host || '').trim(); S.hv.acmErr = null; S.hv.acm.validated = null;
      },
      validate(S, a, fd, E) {
        const c = S.hv.acm.cred;
        if (!c) return;
        if (S.hv.acm.host.toLowerCase() !== S.hv.host) { S.hv.acm.validated = 'Can\'t reach ' + (S.hv.acm.host || '(blank)') + '. Use the host name from the brief.'; return; }
        const missing = GROUPS.filter((g) => !S.hv.groups[g].some((m) => m.toLowerCase() === c.toLowerCase()));
        if (missing.length) { S.hv.acm.validated = 'Access denied. ' + c + ' is not in: ' + missing.join(', ') + ' on HV01.'; return; }
        S.hv.acm.validated = 'ok';
      },
      discover(S, a, fd, E) {
        if (S.hv.acm.validated !== 'ok') { S.hv.acmErr = 'Validate the host credentials first.'; return; }
        E.runJob({ label: 'Discovering virtual machines on HV01 (inventory and performance data)…', ms: 4000, min: 30, done() { S.am.discovered = S.hv.vms.filter((v) => !v.appliance).map((v) => v.name); E.toast(S.am.discovered.length + ' servers discovered. They now show in Azure Migrate.'); } });
      }
    }
  };

  function acmHTML(S) {
    const a = S.hv.acm;
    const step = (n, title, done, body) => '<div class="box"><div class="row sb"><b>' + n + '. ' + title + '</b>' + (done ? '<span class="pill ok">Done</span>' : '') + '</div>' + body + '</div>';
    return '<div class="crumb"><button class="btn link" data-act="hv.page" data-arg="vms">Hyper-V Manager</button> › AZMIGAPP01 › Appliance Configuration Manager</div><h3 class="ph">Appliance Configuration Manager</h3>' + real('the appliance VM\'s desktop opens https://localhost:44368 (Azure Migrate Appliance Configuration Manager)') +
      (S.hv.acmErr ? '<div class="errbox">' + esc(S.hv.acmErr) + '</div>' : '') +
      step(1, 'Prerequisites', true, '<p class="note">Internet connection, time sync and latest updates: all OK.</p>') +
      step(2, 'Register with Azure Migrate', a.registered, a.registered ? '<p class="note">Registered to project ' + esc(S.am.project && S.am.project.name) + '.</p>' : '<form class="row wrap"><label class="fl inl grow">Project key<input class="in mono" name="key" data-h="acm-key" placeholder="paste the key from Azure Migrate › Discover"></label><button class="btn pri" data-act="hv.register" data-h="acm-reg">Login and register</button></form>') +
      step(3, 'Hyper-V host credentials and discovery source', a.validated === 'ok', !a.registered ? '<p class="muted">Register first.</p>' :
        '<form class="row wrap"><label class="fl inl grow">Account<input class="in" name="user" value="' + esc(a.cred || '') + '" data-h="acm-user" placeholder="DOMAIN\\account"></label><label class="fl inl">Password<input class="in" value="•••••••• (simulated)" readonly></label><label class="fl inl grow">Hyper-V host (FQDN)<input class="in" name="host" value="' + esc(a.host || '') + '" data-h="acm-host"></label><button class="btn" data-act="hv.addCred" data-h="acm-add">Save</button></form>' +
        (a.cred ? '<div class="row" style="margin-top:10px"><button class="btn pri" data-act="hv.validate" data-h="acm-validate">Validate</button>' + (a.validated === 'ok' ? '<span class="pill ok">Validated</span>' : a.validated ? '<span class="errbox">' + esc(a.validated) + '</span>' : '') + '</div>' : '')) +
      step(4, 'Start discovery', S.am.discovered.length > 0, a.validated === 'ok' ? '<button class="btn pri" data-act="hv.discover" data-h="acm-disc">Start discovery</button>' : '<p class="muted">Validate the credentials first.</p>');
  }

  function groupsHTML(S) {
    return '<h3 class="ph">Local users and groups on HV01</h3>' + real('Computer Management › Local Users and Groups › Groups (lusrmgr.msc), or a Group Policy for many hosts') +
      '<p class="note">The appliance signs in to the host with a service account. That account needs to be in these three groups (or be a local administrator).</p>' +
      '<table class="tbl"><thead><tr><th>Group</th><th>Members</th></tr></thead><tbody>' + GROUPS.map((g) => '<tr><td>' + esc(g) + '</td><td class="small">' + esc(S.hv.groups[g].join(', ') || '—') + '</td></tr>').join('') + '</tbody></table>' +
      '<form class="box row wrap"><label class="fl inl">Group<select class="in" name="group" data-h="grp-group">' + GROUPS.map((g) => '<option>' + esc(g) + '</option>').join('') + '</select></label><label class="fl inl grow">Add member<input class="in" name="user" value="CONTOSO\\svc-azmigrate" data-h="grp-user"></label><button class="btn pri" data-act="hv.addMember" data-h="grp-add">Add</button></form>';
  }

  function panelHV(S) {
    const p = S.hv.panel; if (!p) return '';
    if (p.kind === 'import') return flyout(S, 'hv', 'Import Virtual Machine', '<p class="note">Import the Azure Migrate appliance you downloaded. It\'s a ready-made Windows Server VM.</p><label class="fl">Folder<input class="in" value="C:\\Downloads\\AzureMigrateAppliance_Hyper-V\\" readonly></label><label class="chk"><input type="radio" checked disabled> Copy the virtual machine (create a new unique ID)</label>' + (p.err ? '<div class="errbox">' + esc(p.err) + '</div>' : ''), '<button class="btn pri" data-act="hv.import" data-h="hv-import2">Import</button>');
    if (p.kind === 'provider') return flyout(S, 'hv', 'Azure Site Recovery provider setup', '<p class="note">Replication from Hyper-V is done by a small agent on each host. Install it with the registration key file from the project.</p><label class="fl">Registration key file<input class="in" value="' + (S.am.providerKey ? 'C:\\Downloads\\contoso-migration.VaultCredentials' : '') + '" readonly placeholder="download it from Azure Migrate first"></label>' + (p.err ? '<div class="errbox">' + esc(p.err) + '</div>' : ''), '<button class="btn pri" data-act="hv.provider" data-h="hv-provider2">Install and register</button>');
    return '';
  }

  /* ---------- Azure Migrate ---------- */
  const NAV = [['ov', 'Overview'], ['disc', 'Discover'], ['servers', 'Discovered servers'], ['assess', 'Assessments'], ['repl', 'Replications'], ['test', 'Test migration'], ['mig', 'Migrate'], ['vms', 'Virtual machines']];
  const SIZES = { APP01: ['Standard_D4s_v5', 4, 16, 'illustrative ~€140/month'], SQL01: ['Standard_E4s_v5', 4, 32, 'illustrative ~€230/month'], FS01: ['Standard_D2s_v5', 2, 8, 'illustrative ~€70/month'], DC01: ['Standard_B2s', 2, 4, 'illustrative ~€35/month'] };

  function amPage(S) {
    const m = S.am;
    if (m.page !== 'ov' && !m.project) return '<p class="muted">Create an Azure Migrate project first (Overview).</p>';
    switch (m.page) {
      case 'ov':
        return '<h3 class="ph">Azure Migrate</h3>' + real('portal.azure.com › Azure Migrate › Servers, databases and web apps') +
          (m.project ? '<div class="box">Project <b>' + esc(m.project.name) + '</b> · resource group ' + esc(m.project.rg) + ' · geography ' + esc(m.project.geo) + '</div><div class="cards"><div class="card"><div class="cl">Discovered</div><div class="cv">' + m.discovered.length + '</div></div><div class="card"><div class="cl">Replicating</div><div class="cv">' + Object.keys(m.repl).length + '</div></div><div class="card"><div class="cl">Migrated</div><div class="cv">' + Object.keys(m.migrated).length + '</div></div></div>' :
            '<form class="box form"><b>Create project</b><label class="fl">Subscription<select class="in"><option>Contoso Production (demo)</option></select></label><label class="fl">Resource group<input class="in" name="rg" value="rg-migration" data-h="am-rg"></label><label class="fl">Project name<input class="in" name="name" placeholder="e.g. contoso-migration" data-h="am-name"></label><label class="fl">Geography (where discovery data is stored)<select class="in" name="geo" data-h="am-geo"><option>Europe</option><option>United States</option><option>India</option></select></label><div class="row"><button class="btn pri" data-act="am.mkProject" data-h="am-create">Create</button></div></form>');
      case 'disc':
        return '<h3 class="ph">Discover</h3>' + real('Azure Migrate › Servers, databases and web apps › Discover') +
          '<div class="box"><b>1. Are your servers virtualized?</b><div class="row" style="margin-top:8px">' + ['Yes, with VMware vSphere', 'Yes, with Hyper-V', 'Physical or other'].map((o) => '<button class="btn ' + (m.virt === o ? 'pri' : '') + '" data-act="am.virt" data-arg="' + esc(o) + '" data-h="am-virt">' + esc(o) + '</button>').join('') + '</div></div>' +
          (m.virt === 'Yes, with Hyper-V' ? '<form class="box"><b>2. Generate project key</b><div class="row" style="margin-top:8px"><input class="in" name="app" value="' + esc(m.appName || 'AZMIGAPP01') + '" aria-label="Appliance name"><button class="btn pri" data-act="am.genKey" data-h="am-key">Generate key</button></div>' + (m.key ? '<p>Project key: <span class="mono keybox">' + esc(m.key) + '</span></p><p class="note">Copy it: you paste it into the appliance.</p>' : '') + '</form>' +
            '<div class="box"><b>3. Download the appliance</b><p class="note">For Hyper-V it\'s a zipped VHD you import as a VM (about 12 GB).</p><button class="btn" data-act="am.download" data-h="am-dl">Download</button>' + (m.downloaded ? ' <span class="pill ok">Downloaded</span>' : '') + '</div>' +
            '<div class="box"><b>4. Prepare Hyper-V hosts for replication</b><p class="note">Needed later, to copy the disks. Download the provider and the key file, then run setup on every Hyper-V host.</p><button class="btn" data-act="am.providerDl" data-h="am-prov">Download provider + key file</button>' + (m.providerKey ? ' <span class="pill ok">Downloaded</span>' : '') + '</div>' : m.virt ? '<div class="errbox">Contoso\'s servers run on Hyper-V (see the brief).</div>' : '');
      case 'servers':
        return '<h3 class="ph">Discovered servers</h3>' + real('Azure Migrate › Discovered servers') + (m.discovered.length ? '<table class="tbl"><thead><tr><th>Server</th><th>Operating system</th><th>Cores</th><th>Memory</th><th>Disks</th></tr></thead><tbody>' + m.discovered.map((n) => { const v = S.hv.vms.find((x) => x.name === n); return '<tr><td>' + esc(n) + '</td><td>' + esc(v.os) + '</td><td>' + v.cpu + '</td><td>' + v.ram + ' GB</td><td>' + v.disks.map(gb).join(' + ') + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="muted">Nothing discovered yet. Set up the appliance and start discovery.</p>');
      case 'assess': {
        const a = m.assess;
        const form = '<form class="box form"><b>Create assessment: Azure VM</b><label class="fl">Name<input class="in" name="name" value="contoso-servers" data-h="as-name"></label><label class="fl">Target region<select class="in" name="region" data-h="as-region"><option>West Europe</option><option>East US</option><option>Central India</option></select></label><label class="fl">Sizing criteria<select class="in" name="sizing" data-h="as-sizing"><option value="perf">Performance-based (uses what the server really uses)</option><option value="asis">As on-premises (copies the current size)</option></select></label><label class="fl">Savings options<select class="in" name="ahb"><option value="yes">Azure Hybrid Benefit: yes (Windows Server licences with Software Assurance)</option><option value="no">Pay as you go</option></select></label><div class="row"><button class="btn pri" data-act="am.assess" data-h="as-go">Create assessment</button></div></form>';
        if (!m.discovered.length) return '<h3 class="ph">Assessments</h3><p class="muted">Discover servers first.</p>';
        return '<h3 class="ph">Assessments</h3>' + real('Azure Migrate › Assess › Azure VM') + (a ? '' : form) + (a ? '<div class="box">Assessment <b>' + esc(a.name) + '</b> · ' + esc(a.region) + ' · ' + (a.sizing === 'perf' ? 'performance-based' : 'as on-premises') + '</div><table class="tbl"><thead><tr><th>Server</th><th>Azure readiness</th><th>Recommended size</th><th>Monthly estimate</th><th>Notes</th></tr></thead><tbody>' + a.rows.map((r) => '<tr><td>' + esc(r.n) + '</td><td><span class="pill ' + r.cls + '">' + esc(r.ready) + '</span></td><td class="mono">' + esc(r.size) + '</td><td>' + esc(r.cost) + '</td><td class="small">' + esc(r.note) + '</td></tr>').join('') + '</tbody></table><p class="note">Costs are illustrative. Real assessments use current Azure prices for your region and offer.</p>' : '');
      }
      case 'repl': {
        if (!m.assess) return '<h3 class="ph">Replications</h3><p class="muted">Create an assessment first, so you know the sizes.</p>';
        const rows = Object.keys(m.repl).map((n) => { const r = m.repl[n]; return '<tr><td>' + esc(n) + '</td><td>' + (r.status === 'Protected' ? '<span class="pill ok">Protected</span>' : r.status === 'Failed' ? '<span class="pill bad">Failed</span>' : '<span class="pill warn">' + esc(r.status) + ' ' + Math.round(r.p * 100) + '%</span>') + '</td><td class="mono">' + esc(r.size) + '</td><td>' + esc(r.target) + '</td></tr>'; }).join('');
        const can = m.discovered.filter((n) => !m.repl[n]);
        return '<h3 class="ph">Replications</h3>' + real('Azure Migrate › Migration tools › Replicate') +
          (rows ? '<table class="tbl"><thead><tr><th>Server</th><th>Status</th><th>Target size</th><th>Target network</th></tr></thead><tbody>' + rows + '</tbody></table>' : '') +
          (can.length ? '<form class="box form"><b>Replicate</b>' + (!S.hv.provider ? '<div class="errbox">The Hyper-V host isn\'t registered for replication. Install the Site Recovery provider on HV01 first (Discover › step 4, then Hyper-V Manager).</div>' : '') +
            '<div><b>Servers</b>' + can.map((n) => '<label class="chk" data-h="rp-' + esc(n) + '"><input type="checkbox" name="vm" value="' + esc(n) + '"> ' + esc(n) + ' · ' + esc(S.hv.vms.find((x) => x.name === n).os) + '</label>').join('') + '</div>' +
            '<label class="fl">Target resource group<select class="in" name="rg"><option>rg-servers-prod</option></select></label><label class="fl">Target network<select class="in" name="vnet" data-h="rp-vnet"><option>vnet-servers / snet-servers</option><option>vnet-test / snet-test (isolated)</option></select></label>' +
            '<label class="fl">VM size<select class="in" name="size"><option value="assess">From the assessment</option></select></label><label class="fl">Azure Hybrid Benefit<select class="in" name="ahb"><option>Yes</option><option>No</option></select></label>' +
            '<div class="row"><button class="btn pri" data-act="am.replicate" data-h="rp-go">Replicate</button></div></form>' : '');
      }
      case 'test': {
        const ns = Object.keys(m.repl).filter((n) => m.repl[n].status === 'Protected');
        return '<h3 class="ph">Test migration</h3>' + real('Azure Migrate › Replications › (server) › Test migration') +
          '<details class="explain" open><summary>Why test?</summary><ul><li>A test migration starts a <b>copy</b> of the server in Azure while the real one keeps running. Nobody is affected.</li><li>Always pick an <b>isolated</b> network for tests. The copy has the same name and IP as the real server, and two of them on one network clash.</li><li>Sign in, check the app works, then <b>clean up</b> the test.</li></ul></details>' +
          (ns.length ? '<table class="tbl"><thead><tr><th>Server</th><th>Test status</th><th></th></tr></thead><tbody>' + ns.map((n) => { const t = m.test[n] || {}; return '<tr><td>' + esc(n) + '</td><td>' + (t.status ? '<span class="pill ' + (t.status === 'Test passed' ? 'ok' : t.status === 'Cleaned up' ? '' : 'bad') + '">' + esc(t.status) + '</span>' + (t.note ? '<div class="small">' + esc(t.note) + '</div>' : '') : '—') + '</td><td><form class="row"><select class="in" name="vnet" aria-label="Test network" data-h="tm-vnet"><option>vnet-servers / snet-servers</option><option>vnet-test / snet-test (isolated)</option></select><button class="btn" data-act="am.test" data-arg="' + esc(n) + '" data-h="tm-go">Test migrate</button>' + (t.status === 'Test passed' ? '<button class="btn" data-act="am.cleanup" data-arg="' + esc(n) + '" data-h="tm-clean">Clean up</button>' : '') + '</form></td></tr>'; }).join('') + '</tbody></table>' : '<p class="muted">Wait for replication to show Protected.</p>');
      }
      case 'mig': {
        const ns = Object.keys(m.repl).filter((n) => m.repl[n].status === 'Protected' && !m.migrated[n]);
        return '<h3 class="ph">Migrate</h3>' + real('Azure Migrate › Migration tools › Migrate') +
          (ns.length ? '<form class="box form"><b>Planned migration</b>' + ns.map((n) => '<label class="chk"><input type="checkbox" name="vm" value="' + esc(n) + '" checked> ' + esc(n) + '</label>').join('') +
            '<label class="chk" data-h="mg-shut"><input type="checkbox" name="shut" value="1"> <span><b>Shut down the servers on Hyper-V first</b> (recommended: no data is lost, a final sync runs after shutdown)</span></label>' +
            '<div class="row"><button class="btn pri" data-act="am.migrate" data-h="mg-go">Migrate</button></div></form>' : (Object.keys(m.migrated).length ? '<div class="okbox">Migrated: ' + esc(Object.keys(m.migrated).join(', ')) + '</div>' : '<p class="muted">Nothing ready to migrate.</p>'));
      }
      case 'vms': {
        const ns = Object.keys(m.migrated);
        return '<h3 class="ph">Virtual machines</h3>' + real('portal.azure.com › Virtual machines') + (ns.length ? '<table class="tbl"><thead><tr><th>Name</th><th>Status</th><th>Size</th><th>Network</th><th></th></tr></thead><tbody>' + ns.map((n) => { const x = m.migrated[n]; return '<tr><td>' + esc(n) + '</td><td><span class="pill ok">Running</span></td><td class="mono">' + esc(x.size) + '</td><td>vnet-servers</td><td><button class="btn link" data-act="am.check" data-arg="' + esc(n) + '" data-h="vm-check">' + (x.checked ? 'Checked ✓' : 'Sign in and check') + '</button></td></tr>'; }).join('') + '</tbody></table>' : '<p class="muted">No migrated VMs yet.</p>');
      }
    }
    return '';
  }

  E.kits.am = {
    render(S) {
      const m = S.am;
      S.seen['am:' + m.page] = true;
      const nav = NAV.map(([id, l]) => '<button class="ni ' + (m.page === id ? 'on' : '') + '" data-act="am.page" data-arg="' + id + '" data-h="am-nav-' + id + '">' + esc(l) + '</button>').join('');
      return '<div class="k-top az"><span class="kt">Cloud Portal › Azure Migrate <span class="kmod">modelled on the Azure portal</span></span><span class="ku">admin@contoso-demo.com</span></div>' +
        '<div class="k-body"><nav class="k-nav" aria-label="Azure Migrate">' + nav + '</nav><section class="k-main">' + amPage(S) + '</section></div>';
    },
    actions: {
      page(S, p) { S.am.page = p; },
      mkProject(S, a, fd, E) { if (!(fd.name || '').trim()) return E.toast('Name the project.', 'warn'); S.am.project = { name: fd.name.trim(), rg: fd.rg, geo: fd.geo }; E.toast('Project created.'); },
      virt(S, v) { S.am.virt = v; },
      genKey(S, a, fd, E) { S.am.appName = fd.app; E.runJob({ label: 'Creating the project\'s resources and key…', ms: 2000, min: 3, done() { S.am.key = 'CONTOSO-MIG;eu;7f3a-21c9-' + (fd.app || 'AZMIGAPP01').toUpperCase(); } }); },
      download(S, a, fd, E) { if (!S.am.key) return E.toast('Generate the project key first.', 'warn'); S.am.downloaded = true; E.toast('AzureMigrateAppliance_Hyper-V.zip downloaded (simulated).'); },
      providerDl(S, a, fd, E) { S.am.providerKey = true; E.toast('AzureSiteRecoveryProvider.exe and the key file downloaded (simulated).'); },
      assess(S, a, fd, E) {
        const rows = S.am.discovered.map((n) => {
          const v = S.hv.vms.find((x) => x.name === n), sz = SIZES[n];
          const size = fd.sizing === 'perf' ? sz[0] : n === 'SQL01' ? 'Standard_E8s_v5' : sz[0];
          if (/2012/.test(v.os)) return { n, ready: 'Ready with conditions', cls: 'warn', size, cost: sz[3], note: 'Windows Server 2012 R2 is out of support. Plan an in-place upgrade before or soon after migrating.' };
          if (v.role === 'Domain controller') return { n, ready: 'Ready', cls: 'ok', size, cost: sz[3], note: 'Domain controller: best practice is to build a new DC in Azure, not migrate this one.' };
          return { n, ready: 'Ready', cls: 'ok', size, cost: sz[3], note: fd.sizing === 'perf' ? 'Sized on 30 days of real use.' : 'Same size as on-premises.' };
        });
        S.am.assess = { name: fd.name, region: fd.region, sizing: fd.sizing, rows };
        E.toast('Assessment ready.');
      },
      replicate(S, a, fd, E, form) {
        const vms = new FormData(form).getAll('vm');
        if (!S.hv.provider) return E.toast('Install the Site Recovery provider on HV01 first.', 'warn');
        if (!vms.length) return E.toast('Select the servers to replicate.', 'warn');
        if (!/vnet-servers/.test(fd.vnet)) return E.toast('Replicate into the production network (vnet-servers). The isolated network is for tests.', 'warn');
        vms.forEach((n) => { S.am.repl[n] = { status: 'Initial replication', p: 0, size: S.am.assess.rows.find((r) => r.n === n).size, target: 'vnet-servers' }; });
        E.runJob({ label: 'Initial replication: copying ' + vms.length + ' servers\' disks to Azure…', ms: 7000, min: 1440, tick(p) { vms.forEach((n, i) => { S.am.repl[n].p = Math.min(1, p * (1.2 - i * 0.1)); }); }, done() { vms.forEach((n) => { S.am.repl[n].status = 'Protected'; S.am.repl[n].p = 1; }); E.toast('Replication complete: servers are Protected and keep syncing changes.'); } });
      },
      test(S, n, fd, E) {
        const iso = /vnet-test/.test(fd.vnet);
        E.runJob({ label: 'Test migration of ' + n + '…', ms: 3000, min: 20, done() {
          S.am.test[n] = iso ? { status: 'Test passed', note: 'Started in vnet-test. You signed in and the app opened.' } : { status: 'Test caused a conflict', note: 'Two ' + n + ' servers with the same name and IP on one network: users hit the test copy. Clean up and use the isolated network.' };
          if (!iso) S.flags.testConflict = true;
        } });
      },
      cleanup(S, n) { S.am.test[n].status = 'Cleaned up'; S.am.test[n].note = 'Test VM deleted. Replication continues.'; },
      migrate(S, a, fd, E, form) {
        const vms = new FormData(form).getAll('vm');
        if (!vms.length) return E.toast('Select servers.', 'warn');
        if (!fd.shut) return E.toast('Tick "Shut down the servers on Hyper-V first". Without it, changes made during the migration are lost.', 'warn');
        E.runJob({ label: 'Planned migration: shutting down on Hyper-V, final sync, starting in Azure…', ms: 5000, min: 60, done() {
          vms.forEach((n) => { S.am.migrated[n] = { size: S.am.repl[n].size }; const v = S.hv.vms.find((x) => x.name === n); if (v) { v.state = 'Off'; v.cpuUse = 0; } });
          E.toast('Migration complete. Servers are running in Azure.');
        } });
      },
      check(S, n) { S.am.migrated[n].checked = true; }
    }
  };
})();
