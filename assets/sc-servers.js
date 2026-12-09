/* Scenario: migrate Hyper-V servers to Azure with Azure Migrate. Fictional company. */
(function () {
  'use strict';
  const GUIDE = 'https://github.com/anujxkumar/azure-migrate-server-migration';
  const MOVE = ['APP01', 'SQL01', 'FS01'];
  const GROUPS = ['Hyper-V Administrators', 'Remote Management Users', 'Performance Monitor Users'];
  const SVC = 'CONTOSO\\svc-azmigrate';

  function init() {
    return {
      hv: {
        host: 'hv01.contoso.local', page: 'vms', sel: null, panel: null, appliance: false, provider: false, acm: { registered: false, cred: '', host: '', validated: null }, acmErr: null,
        groups: { 'Hyper-V Administrators': ['CONTOSO\\Domain Admins'], 'Remote Management Users': [], 'Performance Monitor Users': [] },
        vms: [
          { name: 'DC01', os: 'Windows Server 2022', role: 'Domain controller', cpu: 2, ram: 4, disks: [80], gen: 2, state: 'Running', cpuUse: 4 },
          { name: 'APP01', os: 'Windows Server 2022', role: 'Line-of-business app (IIS)', cpu: 4, ram: 16, disks: [127, 200], gen: 2, state: 'Running', cpuUse: 18 },
          { name: 'SQL01', os: 'Windows Server 2019 + SQL Server 2019', role: 'Database for APP01', cpu: 8, ram: 32, disks: [127, 500, 200], gen: 2, state: 'Running', cpuUse: 22 },
          { name: 'FS01', os: 'Windows Server 2012 R2', role: 'File server', cpu: 2, ram: 8, disks: [127, 1024], gen: 2, state: 'Running', cpuUse: 3 }
        ]
      },
      am: { page: 'ov', project: null, virt: null, key: null, downloaded: false, providerKey: false, discovered: [], assess: null, repl: {}, test: {}, migrated: {} }
    };
  }

  const groupsOk = (S) => GROUPS.every((g) => S.hv.groups[g].some((m) => m.toLowerCase() === SVC.toLowerCase()));

  E.kits.brief = {
    render(S) {
      S.seen.brief = true;
      return '<div class="k-top brief"><span class="kt">Project brief</span><span class="ku">From: Contoso IT · To: you</span></div><div class="k-body"><section class="k-main wide doc">' +
        '<h3 class="ph">Contoso: move our servers to Azure</h3><p>Our Hyper-V host <b>HV01</b> is out of warranty in March. Please move our servers to Azure (West Europe) with as little downtime as possible. The Azure network <b>vnet-servers</b> and a separate test network <b>vnet-test</b> are already built.</p>' +
        '<table class="tbl small"><tbody><tr><th>Hyper-V host</th><td class="mono">hv01.contoso.local</td></tr><tr><th>Service account for discovery</th><td class="mono">' + esc(SVC) + '</td></tr><tr><th>Maintenance window</th><td>Saturday 20:00 – Sunday 08:00</td></tr><tr><th>Licensing</th><td>Windows Server Datacenter with Software Assurance</td></tr></tbody></table>' +
        '<h4>Good to know</h4><ul><li>DC01 is our domain controller.</li><li>FS01 is old. Nobody has touched it in years.</li><li>Staff use APP01 every day. It needs SQL01.</li></ul>' +
        '<div class="real"><b>In real life</b> you\'d also collect: who owns each app, who tests it after the move, and what "working" means for each one.</div></section></div>';
    },
    actions: {}
  };

  const steps = [
    {
      title: 'Look at what\'s running today', app: 'hv',
      intro: 'Contoso runs four servers as virtual machines on one Hyper-V host. Before moving anything, look at each one: what it does, how big it is, and what Windows it runs.',
      tasks: [
        { id: 'b', text: 'Read the <b>Brief</b> tab', done: (S) => !!S.seen.brief, hint: { app: 'brief' } },
        { id: 'v', text: 'In Hyper-V Manager, click each VM to see its details', done: (S) => !!S.flags.allSeen || (S.flags.seenVms && ['DC01', 'APP01', 'SQL01', 'FS01'].every((n) => S.flags.seenVms[n])), hint: { app: 'hv', h: 'vm-DC01 vm-APP01 vm-SQL01 vm-FS01' } },
        { id: 'q1', text: 'Which server runs a Windows version that is out of support?', q: { type: 'choice', options: ['APP01', 'SQL01', 'FS01'], check: (v) => v === 'FS01', wrong: 'Look at each server\'s operating system. Windows Server 2012 R2 support has ended.' }, done: (S) => S.answers.q1 === 'FS01' },
        { id: 'q2', text: 'Should DC01 (the domain controller) be migrated like the others?', q: { type: 'choice', options: ['Yes, like the others', 'No, build a new domain controller in Azure'], check: (v) => v.startsWith('No'), wrong: 'Copying a domain controller\'s disks can confuse Active Directory. The safe way is a new DC in Azure.' }, done: (S) => String(S.answers.q2 || '').startsWith('No') }
      ],
      learn: '<p><b>Hyper-V</b> is Microsoft\'s software for running many virtual servers on one physical machine (the <b>host</b>). Each VM has virtual CPUs, memory and disks, just like a real PC.</p><p><b>What to collect:</b> name, job, Windows version, CPU and memory, disk sizes, and which servers depend on each other (APP01 needs SQL01, so they move together).</p><p><b>Domain controllers</b> are special: you add a new one in Azure and let Active Directory copy itself, instead of moving the old one.</p>',
      tip: 'Migrate servers that depend on each other in the same weekend, so the app is never split between the office and Azure.',
      auto(S) { S.seen.brief = true; S.flags.allSeen = true; S.answers.q1 = 'FS01'; S.answers.q2 = 'No, build a new domain controller in Azure'; }
    },
    {
      title: 'Create an Azure Migrate project', app: 'am',
      intro: 'Azure Migrate is Microsoft\'s free tool for finding, sizing and moving servers to Azure. Everything about this migration lives in one project.',
      tasks: [
        { id: 'p', text: 'Create a project, e.g. <b>contoso-migration</b>, geography <b>Europe</b>', done: (S) => !!S.am.project && S.am.project.geo === 'Europe', hint: { app: 'am', nav: (S) => { S.am.page = 'ov'; }, h: 'am-name am-geo am-create' } }
      ],
      learn: '<p><b>Where:</b> portal.azure.com › Azure Migrate › Servers, databases and web apps › Create project.</p><p><b>Geography</b> is where the tool stores the information it collects about your servers, not where the servers go. Pick the customer\'s own region (Europe here) for data protection.</p><p><b>Cost:</b> Azure Migrate itself is free for the discovery, assessment and migration you do here.</p>',
      tip: 'Use one project per customer, so everything you find and move for them stays together.',
      auto(S) { S.am.project = { name: 'contoso-migration', rg: 'rg-migration', geo: 'Europe' }; }
    },
    {
      title: 'Get the discovery appliance', app: 'am',
      enter(S) { S.am.page = 'disc'; },
      intro: 'To see inside the Hyper-V host, Azure Migrate uses an <b>appliance</b>: a small ready-made VM that runs in the office, looks at the servers and reports back to the project.',
      tasks: [
        { id: 'h', text: 'Discover › choose <b>Yes, with Hyper-V</b>', done: (S) => S.am.virt === 'Yes, with Hyper-V', hint: { app: 'am', nav: (S) => { S.am.page = 'disc'; }, h: 'am-virt' } },
        { id: 'k', text: '<b>Generate the project key</b> for appliance AZMIGAPP01', done: (S) => !!S.am.key, hint: { app: 'am', h: 'am-key' } },
        { id: 'd', text: '<b>Download</b> the appliance for Hyper-V', done: (S) => !!S.am.downloaded, hint: { app: 'am', h: 'am-dl' } }
      ],
      learn: '<p><b>Why an appliance?</b> Azure can\'t see inside the office network. The appliance sits next to the servers, collects their details and performance (CPU, memory and disk use over time) and sends only that information to Azure. It doesn\'t copy any data at this stage.</p><p><b>The project key</b> is how the appliance knows which project to report to. Treat it like a password.</p>',
      tip: 'The appliance needs internet access to Azure on port 443. Check the office firewall allows it before the visit.',
      auto(S) { S.am.virt = 'Yes, with Hyper-V'; S.am.key = 'CONTOSO-MIG;eu;7f3a-21c9-AZMIGAPP01'; S.am.downloaded = true; }
    },
    {
      title: 'Run the appliance on Hyper-V', app: 'hv',
      enter(S) { S.hv.page = 'vms'; },
      intro: 'Import the appliance as a new VM on HV01 and switch it on.',
      tasks: [
        { id: 'i', text: 'Hyper-V Manager: <b>Import Virtual Machine…</b> (the appliance)', done: (S) => !!S.hv.appliance, hint: { app: 'hv', h: 'hv-import hv-import2' } },
        { id: 's', text: 'Select <b>AZMIGAPP01</b> and <b>Start</b> it', done: (S) => S.hv.vms.some((v) => v.appliance && v.state === 'Running'), hint: { app: 'hv', h: 'vm-AZMIGAPP01 hv-start' } }
      ],
      learn: '<p><b>Importing</b> a VM is like unpacking a ready-made computer: the files go onto the host and Hyper-V registers it as a new machine.</p><p>The appliance needs 8 virtual CPUs, 16 GB memory and about 80 GB of disk on the host. Check there\'s room first.</p>',
      tip: 'Give the appliance a fixed IP and a DNS name the office firewall team can recognise.',
      auto(S) { if (!S.hv.appliance) { S.hv.appliance = true; S.hv.vms.push({ name: 'AZMIGAPP01', os: 'Windows Server 2022 (Azure Migrate appliance)', cpu: 8, ram: 16, disks: [80], gen: 1, state: 'Off', cpuUse: 0, appliance: true }); } S.hv.vms.find((v) => v.appliance).state = 'Running'; }
    },
    {
      title: 'Connect the appliance and discover the servers', app: 'hv',
      enter(S) {
        if (!S.flags.groupsSet) { S.flags.groupsSet = true; if (!S.breakIt) GROUPS.forEach((g) => { if (!S.hv.groups[g].includes(SVC)) S.hv.groups[g].push(SVC); }); else S.flags.credFault = true; }
        S.hv.page = 'acm';
      },
      breakNote: 'the service account might not have the rights the brief assumes.',
      intro: 'On the appliance\'s configuration page: register it with the project key, give it an account to read the Hyper-V host, then start discovery.',
      tasks: [
        { id: 'r', text: 'Paste the <b>project key</b> and register', done: (S) => S.hv.acm.registered, hint: { app: 'hv', nav: (S) => { S.hv.page = 'acm'; }, h: 'hv-connect acm-key acm-reg', text: 'The key is on Azure Migrate › Discover. Copy it from there.' } },
        { id: 'c', text: 'Add the account <b>' + esc(SVC) + '</b> and host <b>hv01.contoso.local</b>, then <b>Validate</b>', done: (S) => S.hv.acm.validated === 'ok', hint: { app: 'hv', nav: (S) => { S.hv.page = 'acm'; }, h: 'acm-user acm-host acm-add acm-validate hv-groups grp-group grp-add', text: 'If validation says access denied, open Local users and groups on HV01 and add the account to each group it names.' } },
        { id: 'd', text: '<b>Start discovery</b>, then see the servers in Azure Migrate › Discovered servers', done: (S) => S.am.discovered.length >= 4 && !!S.seen['am:servers'], hint: { app: 'hv', nav: (S) => { S.hv.page = 'acm'; }, h: 'acm-disc am-nav-servers' } }
      ],
      learn: '<p><b>Least privilege:</b> the appliance doesn\'t need a domain admin. A service account in three local groups on the host is enough: Hyper-V Administrators, Remote Management Users and Performance Monitor Users.</p><p><b>What discovery collects:</b> each VM\'s settings, plus performance samples over time, so the assessment can size servers on what they really use.</p>',
      tip: 'Let discovery run for a couple of weeks before you trust performance-based sizing. One quiet day makes servers look smaller than they are.',
      auto(S) { GROUPS.forEach((g) => { if (!S.hv.groups[g].includes(SVC)) S.hv.groups[g].push(SVC); }); S.hv.acm = { registered: true, cred: SVC, host: 'hv01.contoso.local', validated: 'ok' }; S.am.discovered = ['DC01', 'APP01', 'SQL01', 'FS01']; S.seen['am:servers'] = true; S.clock += 30; }
    },
    {
      title: 'Assess: what size and cost in Azure?', app: 'am',
      enter(S) { S.am.page = 'assess'; },
      intro: 'An assessment answers three questions: can each server run in Azure, what size should it be, and roughly what will it cost each month?',
      tasks: [
        { id: 'a', text: 'Create an <b>Azure VM</b> assessment: West Europe, <b>performance-based</b>, Azure Hybrid Benefit <b>yes</b>', done: (S) => !!S.am.assess && S.am.assess.sizing === 'perf' && S.am.assess.region === 'West Europe', hint: { app: 'am', nav: (S) => { S.am.page = 'assess'; }, h: 'as-region as-sizing as-go' } },
        { id: 'a1', text: 'Which server is "Ready with conditions", and why?', q: { type: 'choice', options: ['APP01: too big', 'FS01: unsupported Windows version', 'SQL01: no licence'], check: (v) => v.startsWith('FS01'), wrong: 'Read the Notes column.' }, done: (S) => String(S.answers.a1 || '').startsWith('FS01') },
        { id: 'a2', text: 'Why use Azure Hybrid Benefit for Contoso?', q: { type: 'choice', options: ['It makes VMs faster', 'They already own Windows Server licences with Software Assurance, so they don\'t pay for Windows twice', 'It\'s required by Azure Migrate'], check: (v) => v.startsWith('They already'), wrong: 'Look at Licensing in the brief.' }, done: (S) => String(S.answers.a2 || '').startsWith('They already') }
      ],
      learn: '<p><b>Performance-based vs as on-premises:</b> SQL01 has 8 CPUs, but if it only ever uses 3, performance-based sizing picks a smaller (cheaper) Azure size. "As on-premises" copies the current size, which is safe but often wasteful.</p><p><b>Readiness:</b> Ready, Ready with conditions (it will run but needs attention) or Not ready (for example a disk too big for Azure).</p><p><b>Azure Hybrid Benefit:</b> if the customer owns Windows Server licences with Software Assurance, they pay only for the hardware part of the VM.</p>',
      tip: 'Share the assessment with the customer before you replicate. It\'s the first real cost conversation.',
      auto(S) { S.am.assess = { name: 'contoso-servers', region: 'West Europe', sizing: 'perf', rows: ['DC01', 'APP01', 'SQL01', 'FS01'].map((n) => ({ n, ready: n === 'FS01' ? 'Ready with conditions' : 'Ready', cls: n === 'FS01' ? 'warn' : 'ok', size: { DC01: 'Standard_B2s', APP01: 'Standard_D4s_v5', SQL01: 'Standard_E4s_v5', FS01: 'Standard_D2s_v5' }[n], cost: 'illustrative', note: n === 'FS01' ? 'Windows Server 2012 R2 is out of support.' : n === 'DC01' ? 'Domain controller: build a new DC in Azure.' : 'Sized on 30 days of real use.' })) }; S.answers.a1 = 'FS01: unsupported Windows version'; S.answers.a2 = 'They already own Windows Server licences with Software Assurance, so they don\'t pay for Windows twice'; }
    },
    {
      title: 'Start replication', app: 'am',
      enter(S) { S.am.page = 'repl'; },
      intro: 'Replication copies each server\'s disks to Azure while the server keeps running, then keeps sending changes. For Hyper-V this needs a small provider installed on the host.',
      tasks: [
        { id: 'p', text: 'Discover › step 4: download the <b>provider and key file</b>', done: (S) => !!S.am.providerKey, hint: { app: 'am', nav: (S) => { S.am.page = 'disc'; }, h: 'am-prov' } },
        { id: 'i', text: 'Hyper-V Manager: <b>Run Site Recovery provider setup</b> on HV01', done: (S) => !!S.hv.provider, hint: { app: 'hv', nav: (S) => { S.hv.page = 'vms'; }, h: 'hv-provider hv-provider2' } },
        { id: 'r', text: 'Replicate <b>APP01, SQL01 and FS01</b> (not DC01) into <b>vnet-servers</b>, until all show Protected', done: (S) => MOVE.every((n) => S.am.repl[n] && S.am.repl[n].status === 'Protected') && !S.am.repl.DC01, hint: { app: 'am', nav: (S) => { S.am.page = 'repl'; }, h: 'rp-APP01 rp-SQL01 rp-FS01 rp-vnet rp-go' } }
      ],
      learn: '<p><b>Initial replication</b> copies the whole disks once (shown here as a one-day time-lapse). After that, only changes are sent, every few minutes. The servers keep working normally the whole time.</p><p><b>Bandwidth matters:</b> 2 TB over a 100 Mbit/s line is about two days. Ask about the office internet speed early.</p>',
      tip: 'Start replication a week before the cutover weekend, so there\'s time to sort out any slow or failing server.',
      auto(S) { S.am.providerKey = true; S.hv.provider = true; MOVE.forEach((n) => { S.am.repl[n] = { status: 'Protected', p: 1, size: S.am.assess.rows.find((r) => r.n === n).size, target: 'vnet-servers' }; }); S.clock += 1440; }
    },
    {
      title: 'Test migration (no downtime)', app: 'am',
      enter(S) { S.am.page = 'test'; },
      intro: 'Start a copy of each server in Azure while the real ones keep running. Check it works, then delete the copy.',
      tasks: [
        { id: 't', text: 'Test migrate APP01, SQL01 and FS01 into the <b>isolated</b> network (vnet-test)', done: (S) => MOVE.every((n) => S.am.test[n] && (S.am.test[n].status === 'Test passed' || S.am.test[n].status === 'Cleaned up')), hint: { app: 'am', nav: (S) => { S.am.page = 'test'; }, h: 'tm-vnet tm-go', text: 'Choose "vnet-test / snet-test (isolated)" in each row before you click Test migrate.' } },
        { id: 'c', text: '<b>Clean up</b> each test', done: (S) => MOVE.every((n) => S.am.test[n] && S.am.test[n].status === 'Cleaned up'), hint: { app: 'am', h: 'tm-clean' } }
      ],
      learn: '<p><b>Why a separate network?</b> The test copy has the same name and IP address as the real server. On the same network, users could end up on the copy, and changes made there would be lost when you delete it.</p><p><b>What "working" means:</b> sign in, open the app, check it can reach its database. Ask the app owner to do this: they know what normal looks like.</p>',
      tip: 'Agree with the customer who signs off each test. A test nobody looked at isn\'t a test.',
      auto(S) { MOVE.forEach((n) => { S.am.test[n] = { status: 'Cleaned up', note: 'Test passed in vnet-test, then cleaned up.' }; }); S.clock += 60; }
    },
    {
      title: 'Cutover weekend: migrate', app: 'am',
      enter(S) { S.am.page = 'mig'; S.clock = Math.max(S.clock, 5 * 1440 + 1200); },
      intro: 'Saturday 20:00. Shut the servers down on Hyper-V, let the last changes sync, and start them in Azure. This is the only downtime in the whole project.',
      tasks: [
        { id: 'm', text: 'Migrate APP01, SQL01 and FS01 with <b>Shut down the servers first</b> ticked', done: (S) => MOVE.every((n) => S.am.migrated[n]), hint: { app: 'am', nav: (S) => { S.am.page = 'mig'; }, h: 'mg-shut mg-go' } },
        { id: 'v', text: 'Virtual machines: <b>sign in and check</b> each server', done: (S) => MOVE.every((n) => S.am.migrated[n] && S.am.migrated[n].checked), hint: { app: 'am', nav: (S) => { S.am.page = 'vms'; }, h: 'am-nav-vms vm-check' } },
        { id: 'o', text: 'Hyper-V Manager: confirm the old VMs are <b>Off</b> (don\'t delete them yet)', done: (S) => MOVE.every((n) => { const v = S.hv.vms.find((x) => x.name === n); return v && v.state === 'Off'; }) && !!S.seen['hv:vms'], hint: { app: 'hv', h: 'vm-APP01' } }
      ],
      learn: '<p><b>Why shut down first?</b> If the old server keeps running, anything saved during the migration stays behind. Shutting down, then a final sync, means nothing is lost.</p><p><b>Order:</b> SQL01 before APP01, because the app needs its database.</p><p><b>Keep the old VMs</b> switched off for a week or two. If something is badly wrong, you can switch them back on.</p>',
      tip: 'Have a rollback plan written down before Saturday: who decides, by what time, and how.',
      auto(S) { MOVE.forEach((n) => { S.am.migrated[n] = { size: S.am.repl[n].size, checked: true }; const v = S.hv.vms.find((x) => x.name === n); v.state = 'Off'; v.cpuUse = 0; }); S.seen['hv:vms'] = true; S.clock += 120; }
    },
    {
      title: 'After the move', app: 'am',
      enter(S) { S.am.page = 'vms'; },
      intro: 'Monday. The servers run in Azure. Finish the job so nothing is left half-done.',
      tasks: [
        { id: 'k1', check: true, text: '<b>Azure Backup</b> turned on for all three servers', done: (S) => !!S.checks.k1 },
        { id: 'k2', check: true, text: 'Replication <b>stopped</b> (complete migration) so you stop paying for it', done: (S) => !!S.checks.k2 },
        { id: 'k3', check: true, text: 'Plan agreed to <b>upgrade FS01</b> off Windows Server 2012 R2', done: (S) => !!S.checks.k3 },
        { id: 'k4', check: true, text: 'Old Hyper-V VMs kept off for two weeks, then deleted. Appliance removed.', done: (S) => !!S.checks.k4 },
        { id: 'k5', check: true, text: 'Review sizes and costs after 30 days and resize anything too big', done: (S) => !!S.checks.k5 }
      ],
      learn: '<p><b>Migration isn\'t done when the servers start.</b> They need backup, monitoring and security tools in Azure, just like on-premises.</p><p><b>Right-sizing:</b> after a month of real use in Azure, check CPU and memory. Shrinking an oversized VM is the quickest way to cut the bill.</p>',
      tip: 'Send the customer a one-page summary: what moved, new costs, what\'s still to do (like FS01), and who to call.',
      auto(S) { ['k1', 'k2', 'k3', 'k4', 'k5'].forEach((k) => { S.checks[k] = true; }); }
    }
  ];

  const oldSel = E.kits.hv.actions.sel;
  E.kits.hv.actions.sel = function (S, n) { (S.flags.seenVms = S.flags.seenVms || {})[n] = true; return oldSel.apply(this, arguments); };

  window.SCENARIO = {
    id: 'servers',
    title: 'Server migration: Hyper-V to Azure',
    guide: GUIDE,
    startClock: 540,
    summary: 'APP01, SQL01 and FS01 discovered, assessed, replicated, tested and migrated to Azure with Azure Migrate. The domain controller was left for a new build, and the old servers are off but still there as a fallback.',
    apps: [{ id: 'brief', name: 'Brief' }, { id: 'hv', name: 'Hyper-V Manager' }, { id: 'am', name: 'Azure Migrate' }],
    init,
    steps,
    faultStats(S) {
      let n = 0, f = 0;
      if (S.flags.credFault) { n++; if (groupsOk(S)) f++; }
      if (S.flags.testConflict) { n++; if (MOVE.every((x) => S.am.test[x] && S.am.test[x].status === 'Cleaned up')) f++; }
      return [f, n];
    }
  };
})();
