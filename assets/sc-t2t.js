/* Scenario: Microsoft 365 tenant-to-tenant mailbox migration with a domain move. Fictional companies only. */
(function () {
  'use strict';
  const DOM = 'contoso-demo.com', SRC_ONMS = 'contosodemo.onmicrosoft.com', TGT_DOM = 'fabrikam-demo.com', TGT_ONMS = 'fabrikamdemo.onmicrosoft.com';
  const MX = 'contoso-demo-com.mail.protection.outlook.com';
  const PEOPLE = [
    ['Jordan', 'Lee', 'j.lee', 4.2, 18420, 0, 0], ['Maria', 'Ortiz', 'm.ortiz', 7.9, 30211, 0, 1], ['Priya', 'Shah', 'p.shah', 2.1, 9310, 0, 0],
    ['Rosa', 'Kim', 'r.kim', 12.6, 48102, 12.4, 0], ['Ana', 'Novak', 'a.novak', 46.8, 152310, 0, 0], ['Sam', 'Taylor', 's.taylor', 3.3, 14280, 0, 2],
    ['Leo', 'Martin', 'l.martin', 5.0, 20117, 0, 0], ['Chen', 'Wei', 'c.wei', 9.7, 35540, 0, 1], ['Emma', 'Brown', 'e.brown', 1.4, 6022, 0, 5],
    ['Omar', 'Haddad', 'o.haddad', 6.8, 27390, 0, 140]
  ];
  const SHARED = [['Finance', 'finance', 3.1, 11240, 1], ['Info', 'info', 0.9, 4105, 3]];
  const TOTAL_GB = 103.8;
  const ALL = PEOPLE.map((p) => p[2]).concat(SHARED.map((s) => s[1]));
  const T = (S) => S.t.target, SR = (S) => S.t.source;
  const EA = (u) => !!u && u.roles.some((r) => r === 'Exchange Administrator' || r === 'Global Administrator');
  const GUIDE = 'https://github.com/anujxkumar/m365-tenant-to-tenant-migration-bittitan';

  function tenant(key, short, dom, onms) {
    return { key, short, onms, domains: [{ name: dom, status: 'Verified', def: true }, { name: onms, status: 'Verified' }], users: [], lic: { bs: { total: 0 } }, dkim: {} };
  }

  function init() {
    const src = tenant('source', 'Contoso (old tenant)', DOM, SRC_ONMS);
    const tgt = tenant('target', 'Fabrikam (new tenant)', TGT_DOM, TGT_ONMS);
    src.users.push(M.mkUser({ dn: 'Admin', alias: 'admin', domain: SRC_ONMS, roles: ['Global Administrator'] }, src));
    PEOPLE.forEach(([f, l, a, size, items, archive, lastAct]) => src.users.push(M.mkUser({ dn: f + ' ' + l, first: f, last: l, alias: a, domain: DOM, lic: ['bs'], size, items, archive, lastAct }, src)));
    SHARED.forEach(([n, a, size, items, lastAct]) => src.users.push(M.mkUser({ dn: n, alias: a, domain: DOM, type: 'shared', size, items, lastAct }, src)));
    src.lic.bs.total = 12;
    tgt.users.push(M.mkUser({ dn: 'Admin', alias: 'admin', domain: TGT_ONMS, roles: ['Global Administrator'] }, tgt));
    [['Dana', 'White', 'd.white'], ['Tom', 'Ruiz', 't.ruiz'], ['Kai', 'Patel', 'k.patel']].forEach(([f, l, a]) => tgt.users.push(M.mkUser({ dn: f + ' ' + l, first: f, last: l, alias: a, domain: TGT_DOM, lic: ['bs'], size: 2, items: 8000 }, tgt)));
    tgt.lic.bs.total = 8;

    let id = 1;
    const rec = (type, name, value, prio, tag) => ({ id: id++, type, name, value, prio: prio || 0, ttl: 3600, at: -1000, tag });
    const S = {
      t: { source: src, target: tgt },
      mainDomain: DOM,
      txtValue: 'MS=ms58231964',
      ac: { tenant: 'source', page: 'home', panel: null },
      mig: { page: 'projects', wiz: null, project: null, items: [], sel: [], dlg: null, lic: { mbx: 0, umb: 0, tmb: 0 } },
      dns: { records: [
        rec('A', '@', '203.0.113.10', 0, 'a'), rec('CNAME', 'www', DOM, 0, 'www'),
        rec('MX', '@', 'mx1.mailguard-demo.net', 10, 'mx1'), rec('MX', '@', 'mx2.mailguard-demo.net', 20, 'mx2'),
        rec('TXT', '@', 'v=spf1 include:spf.mailguard-demo.net include:spf.protection.outlook.com -all', 0, 'spf'),
        rec('TXT', '@', 'MS=ms40517322', 0, 'oldtxt'), rec('CNAME', 'autodiscover', 'autodiscover.outlook.com', 0, 'autod'),
        rec('CNAME', 'selector1._domainkey', 'selector1-contoso-demo-com._domainkey.' + SRC_ONMS, 0, 'dkim1'),
        rec('CNAME', 'selector2._domainkey', 'selector2-contoso-demo-com._domainkey.' + SRC_ONMS, 0, 'dkim2')
      ], ns: ['ns1.dnshost-demo.net', 'ns2.dnshost-demo.net'], nextId: 100, edit: null, adding: false },
      lk: { q: DOM, type: 'NS', res: null, done: {}, snap: false },
      whois: { registrar: 'NameShop Registrar (demo)', created: '2014-03-02', expires: '2027-03-02' },
      term: { lines: [{ txt: 'PowerShell 7.4 · ExchangeOnlineManagement module installed', cls: 'dim' }, { txt: 'Type help for the commands this simulation understands.', cls: 'dim' }], connected: false, prefill: '' },
      scripts: {
        connect: 'Connect-ExchangeOnline -UserPrincipalName migadmin@' + TGT_DOM,
        alias: 'Import-Csv .\\alias-map.csv | ForEach-Object { Set-Mailbox -Identity $_.TargetAddress -EmailAddresses @{Add = $_.SourceAddress} }',
        check: 'Get-Mailbox j.lee@' + TGT_DOM + ' | Select-Object -ExpandProperty EmailAddresses',
        mx: 'Resolve-DnsName ' + DOM + ' -Type MX'
      }
    };
    Object.assign(S, helpers);
    return S;
  }

  const mxRecs = (S) => S.dns.records.filter((r) => r.type === 'MX' && (r.name === '@' || r.name === DOM));
  const spfRecs = (S) => S.dns.records.filter((r) => r.type === 'TXT' && /^v=spf1/i.test(r.value));
  const mxOK = (S) => { const m = mxRecs(S); return m.length >= 1 && m.every((r) => r.value.replace(/\.$/, '').toLowerCase() === MX); };
  const spfOK = (S) => { const s = spfRecs(S); return s.length === 1 && /include:spf\.protection\.outlook\.com/i.test(s[0].value) && !/mailguard/i.test(s[0].value); };
  const dkimOK = (S) => {
    const v = helpers.dkimValues(T(S), DOM);
    const r1 = S.dns.records.find((r) => r.type === 'CNAME' && r.name === 'selector1._domainkey');
    const r2 = S.dns.records.find((r) => r.type === 'CNAME' && r.name === 'selector2._domainkey');
    return !!r1 && !!r2 && r1.value === v[0] && r2.value === v[1];
  };
  const aliasesDone = (S) => ALL.every((a) => { const u = M.user(T(S), a + '@' + TGT_DOM); return u && u.smtp.includes(a + '@' + DOM); });
  const items = (S) => S.mig.items;

  const helpers = {
    mailFlowOK(S) { return mxOK(S) && spfOK(S); },
    dkimValues(t, dom) { const k = dom.replace(/\./g, '-'); return ['selector1-' + k + '._domainkey.' + t.onms, 'selector2-' + k + '._domainkey.' + t.onms]; },
    tagFor(r) {
      if (r.type === 'TXT' && /^v=spf1/i.test(r.value)) return 'spf';
      if (r.type === 'TXT' && r.value === 'MS=ms40517322') return 'oldtxt';
      if (r.type === 'TXT') return 'txt';
      if (r.type === 'MX') return /mx1\./.test(r.value) ? 'mx1' : /mx2\./.test(r.value) ? 'mx2' : 'mx';
      if (r.name === 'selector1._domainkey') return 'dkim1';
      if (r.name === 'selector2._domainkey') return 'dkim2';
      return r.type.toLowerCase();
    },
    bulkCsv(S, t) {
      return PEOPLE.map(([f, l, a]) => ({ dn: f + ' ' + l, first: f, last: l, alias: a, domain: t.key === 'target' ? TGT_DOM : DOM }));
    },
    migCsv(S) {
      return ALL.map((a) => [a + '@' + SRC_ONMS, (S.flags.typo && a === 'o.haddad' ? 'o.hadad' : a) + '@' + TGT_DOM]);
    },
    traceTargets() { return ['j.lee@' + DOM, 'finance@' + DOM, 'j.lee@' + TGT_DOM]; },
    deliver(S, to) {
      const dom = to.split('@')[1];
      if (dom === TGT_DOM) return M.user(T(S), to) ? { ok: true, status: 'Delivered', detail: 'Delivered to mailbox' } : { ok: false, status: 'Failed', detail: '550 5.1.10 RESOLVER.ADR.RecipientNotFound' };
      const viaGateway = mxRecs(S).some((r) => /mailguard/.test(r.value));
      if (viaGateway) return { ok: false, status: 'Not received', detail: 'MX still points to the old mail gateway, so this tenant never saw the message' };
      const d = M.domain(T(S), DOM);
      if (!d || d.status === 'Unverified') return { ok: false, status: 'Failed', detail: '550 5.4.1 Recipient address rejected: Access denied (domain not set up in this tenant)' };
      if (!M.user(T(S), to)) return { ok: false, status: 'Failed', detail: '550 5.1.10 RESOLVER.ADR.RecipientNotFound: no mailbox has this address yet' };
      return { ok: true, status: 'Delivered', detail: 'Delivered to ' + M.user(T(S), to).upn };
    },
    canFull(S) { return mxOK(S); },
    onMxLookup(S) { if (mxOK(S)) S.flags.mxChecked = true; },
    prefersBundle(S, i) { const u = M.user(SR(S), i.src); return !!(u && u.archive); },
    fullBlocked: 'Run the final Full pass after the MX record points to the new tenant (step 10), so no new mail is left behind.',
    passResult(S, i, pass) {
      if (!M.user(SR(S), i.src)) return { status: 'Failed', err: 'Source mailbox not found: ' + i.src };
      if (!M.hasMailbox(T(S), i.tgt)) return { status: 'Failed', err: 'Destination mailbox not found or not licensed: ' + i.tgt };
      const src = M.user(SR(S), i.src);
      if (pass === 'pre') return { status: 'Completed', pre: true, err: null, moved: Math.round(src.items * 0.82) };
      if (S.flags.cwei && i.src.startsWith('c.wei@')) return { status: 'Completed with errors', full: true, pre: true, err: '3 items skipped: larger than the 150 MB message limit', moved: src.items - 3 };
      return { status: 'Completed', full: true, pre: true, err: null, moved: src.items };
    },
    runCommand(S, cmd, out, E) {
      const lc = cmd.toLowerCase();
      const first = cmd.split(/\s+/)[0];
      const notRec = (n) => out(n + ': The term \'' + n + '\' is not recognized as a name of a cmdlet, function, script file, or executable program.', 'err');
      const needConn = () => { if (!S.term.connected) { notRec(first); out('Hint: connect first with Connect-ExchangeOnline.', 'dim'); return true; } return false; };
      if (lc === 'cls' || lc === 'clear') { S.term.lines = []; return; }
      if (lc === 'help') {
        ['Connect-ExchangeOnline -UserPrincipalName <admin>', 'Get-Mailbox', 'Get-Mailbox <address> | Select-Object -ExpandProperty EmailAddresses', 'Import-Csv .\\alias-map.csv', 'Import-Csv .\\alias-map.csv | ForEach-Object { Set-Mailbox ... }', 'Resolve-DnsName <name> -Type MX|TXT|CNAME', 'cls'].forEach((l) => out('  ' + l, 'dim'));
        return;
      }
      if (lc.startsWith('connect-exchangeonline')) {
        const m = cmd.match(/-userprincipalname\s+(\S+)/i);
        const upn = m ? m[1].toLowerCase() : '';
        const u = M.user(T(S), upn);
        if (!u) { out('Connect-ExchangeOnline: sign-in failed for "' + (upn || '(none)') + '": user not found in the new tenant.', 'err'); return; }
        if (!EA(u)) { out('Connect-ExchangeOnline: ' + upn + ' has no Exchange admin role.', 'err'); return; }
        S.term.connected = true;
        out('Signed in as ' + upn + ' (browser sign-in simulated).', 'ok');
        out('Connected to Exchange Online.', 'ok');
        return;
      }
      if (lc.startsWith('import-csv') && lc.includes('set-mailbox')) {
        if (needConn()) return;
        if (!/emailaddresses\s+@\{\s*add/i.test(cmd)) { out('Set-Mailbox: use -EmailAddresses @{Add = ...} so existing addresses are kept.', 'err'); return; }
        const d = M.domain(T(S), DOM);
        if (!d || d.status === 'Unverified') { out('Set-Mailbox: The domain ' + DOM + ' isn\'t an accepted domain for your organisation. Add and verify it first.', 'err'); return; }
        let n = 0;
        helpers.migCsv(S).forEach(([, tgt], ix) => {
          const item = S.mig.items[ix];
          const target = item ? item.tgt : tgt;
          const u = M.user(T(S), target);
          const addr = ALL[ix] + '@' + DOM;
          if (!u) { out('Set-Mailbox: The operation couldn\'t be performed because object \'' + target + '\' couldn\'t be found.', 'err'); return; }
          if (!u.smtp.includes(addr)) u.smtp.push(addr);
          n++;
        });
        out('(' + n + ' mailboxes updated. Set-Mailbox prints nothing when it succeeds.)', 'dim');
        return;
      }
      if (lc.startsWith('import-csv')) {
        out('TargetAddress                     SourceAddress', 'dim');
        out('-------------                     -------------', 'dim');
        S.mig.items.forEach((i, ix) => out(i.tgt.padEnd(34) + ALL[ix] + '@' + DOM));
        if (!S.mig.items.length) out('(file is empty: add mailboxes to the migration project first)', 'dim');
        return;
      }
      if (lc.startsWith('get-mailbox')) {
        if (needConn()) return;
        const m = cmd.match(/get-mailbox\s+([^\s|]+)/i);
        if (m && !m[1].startsWith('-')) {
          const u = M.user(T(S), m[1]);
          if (!u) { out('Get-Mailbox: The operation couldn\'t be performed because object \'' + m[1] + '\' couldn\'t be found.', 'err'); return; }
          if (/emailaddresses/i.test(cmd)) { u.smtp.forEach((s, k) => out((k === 0 ? 'SMTP:' : 'smtp:') + s)); return; }
          out('Name: ' + u.dn + '   PrimarySmtpAddress: ' + u.upn + '   Type: ' + (u.type === 'shared' ? 'SharedMailbox' : 'UserMailbox'));
          return;
        }
        out('Name                 Alias       RecipientTypeDetails   PrimarySmtpAddress', 'dim');
        T(S).users.filter((u) => u.type === 'shared' || u.lic.length).forEach((u) => out(u.dn.padEnd(21) + u.alias.padEnd(12) + (u.type === 'shared' ? 'SharedMailbox' : 'UserMailbox').padEnd(23) + u.upn));
        return;
      }
      if (lc.startsWith('resolve-dnsname')) {
        const m = cmd.match(/resolve-dnsname\s+(\S+)(?:\s+-type\s+(\w+))?/i);
        if (!m) { out('Resolve-DnsName: missing name.', 'err'); return; }
        const name = m[1].toLowerCase().replace(/\.$/, ''), type = (m[2] || 'A').toUpperCase();
        let host = name === DOM ? '@' : name.endsWith('.' + DOM) ? name.slice(0, -(DOM.length + 1)) : null;
        if (host === null) { out('Resolve-DnsName: ' + name + ' : DNS name does not exist', 'err'); return; }
        const recs = S.dns.records.filter((r) => r.type === type && r.name === host && S.clock - r.at >= 5);
        if (!recs.length) { out('Resolve-DnsName: ' + name + ' : No records of type ' + type + ' found', 'err'); return; }
        out('Name'.padEnd(30) + 'Type'.padEnd(7) + 'TTL'.padEnd(7) + (type === 'MX' ? 'NameExchange'.padEnd(48) + 'Preference' : 'Data'), 'dim');
        recs.forEach((r) => out(name.padEnd(30) + type.padEnd(7) + String(r.ttl).padEnd(7) + (type === 'MX' ? r.value.padEnd(48) + r.prio : r.value)));
        if (type === 'MX' && name === DOM && mxOK(S)) S.flags.mxChecked = true;
        return;
      }
      notRec(first);
    }
  };

  const nav = (tenant, page) => (S) => { S.ac.tenant = tenant; S.ac.page = page; S.ac.panel = null; };
  const tgtUser = (S, a) => M.user(T(S), a + '@' + TGT_DOM);

  const steps = [
    {
      title: 'Discovery: what are we moving?', app: 'admin',
      intro: 'Contoso has been bought by Fabrikam. Every Contoso mailbox moves into Fabrikam\'s Microsoft 365 tenant, and the contoso-demo.com addresses must keep working. Start by sizing the job in the old tenant.',
      tasks: [
        { id: 'u', text: 'Open <b>Users › Active users</b> in the <b>old tenant</b> (Contoso)', done: (S) => S.seen['source:users'], hint: { app: 'admin', nav: nav('source', 'home'), h: 'nav-users', text: 'Check the tenant switch at the top says Contoso · old tenant, then open Active users.' } },
        { id: 'r', text: 'Open <b>Reports › Mailbox usage</b>', done: (S) => S.seen['source:reports'], hint: { app: 'admin', nav: nav('source', 'home'), h: 'nav-reports' } },
        { id: 'q1', text: 'How many mailboxes must move (users + shared)?', q: { type: 'input', placeholder: 'number', check: (v) => +v === 12, wrong: 'Count the mailboxes in the Mailbox usage report, users and shared.' }, done: (S) => +S.answers.q1 === 12 },
        { id: 'q2', text: 'About how much mail is there in total, in GB?', q: { type: 'input', placeholder: 'GB', check: (v) => Math.abs(parseFloat(v) - TOTAL_GB) <= 2, wrong: 'The total is in the "Primary mailbox data" card at the top of the report.' }, done: (S) => Math.abs(parseFloat(S.answers.q2) - TOTAL_GB) <= 2 },
        { id: 'q3', text: 'Which mailbox is closest to its 50 GB limit?', q: { type: 'choice', options: ['Rosa Kim', 'Ana Novak', 'Chen Wei'], check: (v) => v === 'Ana Novak', wrong: 'Look at the "Used of quota" column for the Near limit flag.' }, done: (S) => S.answers.q3 === 'Ana Novak' },
        { id: 'q4', text: 'Who has an archive mailbox that also needs to move?', q: { type: 'choice', options: ['Jordan Lee', 'Rosa Kim', 'Nobody'], check: (v) => v === 'Rosa Kim', wrong: 'Check the Archive column.' }, done: (S) => S.answers.q4 === 'Rosa Kim' }
      ],
      learn: '<p><b>Where:</b> Microsoft 365 admin center › Reports › Usage › Exchange › <b>Mailbox usage</b>. You can export it to CSV. In PowerShell: <span class="mono">Get-EXOMailboxStatistics</span>.</p>' +
        '<p><b>Why it matters:</b> these numbers decide three things.</p><ul><li><b>Licences in the new tenant:</b> mailbox size and archives decide which Microsoft 365 plan each person needs.</li><li><b>Migration licences:</b> mailboxes, archives and OneDrive each need the right MigrationWiz licence.</li><li><b>Timeline:</b> the more GB, the longer the pre-stage. 100 GB is a weekend; 2 TB is weeks.</li></ul>' +
        '<p><b>What to write down:</b> number of mailboxes, total GB, the biggest mailbox, who has an archive, shared mailboxes, and mailboxes nobody uses any more.</p>',
      tip: 'Export this list on a real project. It becomes the user CSV, the migration CSV and the alias script, so every later step works from one source.',
      auto(S) { S.seen['source:users'] = S.seen['source:reports'] = true; S.answers.q1 = '12'; S.answers.q2 = String(TOTAL_GB); S.answers.q3 = 'Ana Novak'; S.answers.q4 = 'Rosa Kim'; S.ac.tenant = 'source'; S.ac.page = 'reports'; }
    },
    {
      title: 'Where does the domain live? (DNS check)', app: 'lookup',
      intro: 'Every domain has a public "contacts list" called <b>DNS</b>. It tells the whole internet where to deliver the domain\'s email and where its website is. Before moving anything, find out who keeps that list and write down what\'s on it. No admin access needed: anyone can look this up.',
      tasks: [
        { id: 'ns', text: 'Lookup Tool: look up the <b>NS</b> records of contoso-demo.com', done: (S) => !!S.lk.done.NS, hint: { app: 'lookup', h: 'lktype lkgo', text: 'Choose "NS · who hosts the DNS" and press Look up.' } },
        { id: 'd1', text: 'So where will we make DNS changes?', q: { type: 'choice', options: ['NameShop Registrar', 'dnshost-demo.net', 'Microsoft 365'], check: (v) => v === 'dnshost-demo.net', wrong: 'Changes are made wherever the NS (name server) records point.' }, done: (S) => S.answers.d1 === 'dnshost-demo.net' },
        { id: 'wh', text: 'Look up <b>WHOIS</b>: who sold the domain, and when does it expire?', done: (S) => !!S.lk.done.WHOIS, hint: { app: 'lookup', h: 'lktype lkgo', text: 'Choose "WHOIS" and press Look up.' } },
        { id: 'd2', text: 'Will the domain expire during the project?', q: { type: 'choice', options: ['No, it expires in March 2027', 'Yes, renew it first'], check: (v) => v.startsWith('No'), wrong: 'Look at "Expires on" in the WHOIS result. Today is December 2026.' }, done: (S) => String(S.answers.d2 || '').startsWith('No') },
        { id: 'mx', text: 'Look up <b>MX</b>: where does email go today?', done: (S) => !!S.lk.done.MX, hint: { app: 'lookup', h: 'lktype lkgo' } },
        { id: 'd3', text: 'Where is Contoso\'s mail delivered today?', q: { type: 'choice', options: ['Straight to Microsoft 365', 'To a spam filter first (mailguard-demo.net)'], check: (v) => v.startsWith('To a spam'), wrong: 'Read the MX values: which company\'s name is in them?' }, done: (S) => String(S.answers.d3 || '').startsWith('To a spam') },
        { id: 'sn', text: 'Look up <b>All common records</b> and <b>save a snapshot</b> before anything changes', done: (S) => !!S.lk.snap, hint: { app: 'lookup', h: 'lktype lkgo lksnap', text: 'Choose "All common records (snapshot)", Look up, then Save snapshot.' } },
        { id: 'd4', text: 'Which records will we have to change when the mail moves?', q: { type: 'choice', options: ['MX, SPF (TXT) and DKIM (CNAME)', 'The website A record', 'None of them'], check: (v) => v.startsWith('MX'), wrong: 'Check the "Changes in this project?" column in the snapshot.' }, done: (S) => String(S.answers.d4 || '').startsWith('MX') }
      ],
      learn: '<p><b>DNS in one picture:</b> think of your phone\'s contacts. The domain is the contact\'s name; DNS records are the details saved under it: where to send mail (MX), the website address (A), nicknames (CNAME) and notes (TXT).</p>' +
        '<p><b>Three different companies can be involved:</b></p><ul><li><b>Registrar:</b> where the domain was bought (WHOIS tells you). You renew it there.</li><li><b>DNS host:</b> who keeps the contacts list (NS tells you). You change records there.</li><li><b>Email provider:</b> where the mailboxes live (MX tells you).</li></ul>' +
        '<p><b>Try it on a real domain:</b> open mxtoolbox.com, type a company\'s domain and choose "MX Lookup" or "DNS Lookup". Or on Windows, open PowerShell and type <span class="mono">Resolve-DnsName microsoft.com -Type MX</span>.</p>' +
        '<p><b>Ask the customer early</b> for a login to the DNS host. Waiting for it on cutover night is a classic delay.</p>',
      tip: 'Keep the snapshot in the project folder. It\'s your "before" photo if anything needs putting back.',
      auto(S) { ['NS', 'WHOIS', 'MX', 'ALL'].forEach((t) => { S.lk.done[t] = true; }); S.lk.snap = true; S.answers.d1 = 'dnshost-demo.net'; S.answers.d2 = 'No, it expires in March 2027'; S.answers.d3 = 'To a spam filter first (mailguard-demo.net)'; S.answers.d4 = 'MX, SPF (TXT) and DKIM (CNAME)'; }
    },
    {
      title: 'Licences in the new tenant', app: 'admin',
      intro: 'A user needs a licence with Exchange Online before a mailbox exists for them. Check how many Fabrikam has free.',
      tasks: [
        { id: 'sw', text: 'Switch the Admin Center to the <b>new tenant</b> (Fabrikam)', done: (S) => Object.keys(S.seen).some((k) => k.startsWith('target:')), hint: { app: 'admin', h: 'ten-target' } },
        { id: 'b', text: 'Open <b>Billing › Licences</b>', done: (S) => S.seen['target:billing'], hint: { app: 'admin', nav: nav('target', 'home'), h: 'nav-billing' } },
        { id: 'buy', text: 'Make sure at least <b>10</b> Business Standard licences are free for the incoming users', done: (S) => S.flags.lic10 || (M.avail(T(S), 'bs') >= 10 && (S.flags.lic10 = true)), hint: { app: 'admin', nav: nav('target', 'billing'), h: 'buy buy2', text: 'Only 5 are free. Buy at least 5 more.' } },
        { id: 'q', text: 'Do the 2 shared mailboxes need a licence?', q: { type: 'choice', options: ['Yes', 'No'], check: (v) => v === 'No', wrong: 'Read the notes under "Which licence does a user need?" on the Licences page.' }, done: (S) => S.answers.q === 'No' },
        { id: 'q2', text: 'Ana Novak\'s mailbox is 46.8 GB and Business Standard gives 50 GB. What do you do?', q: { type: 'choice', options: ['Nothing, it fits easily', 'It fits, but plan for it: clean-up, her archive, or more storage', 'Leave her mailbox behind'], check: (v) => v.startsWith('It fits'), wrong: '46.8 of 50 GB is over 90%. It will fit, but she will hit the limit soon after cutover.' }, done: (S) => String(S.answers.q2 || '').startsWith('It fits') }
      ],
      learn: '<p><b>Where:</b> Billing › Licenses shows what you own and what\'s free. Buy more under Marketplace, or ask the customer\'s licensing reseller (CSP).</p>' +
        '<p><b>How to choose a plan:</b></p><ul><li><b>Mailbox size:</b> most plans give 50 GB; E3/E5 and Exchange Online Plan 2 give 100 GB.</li><li><b>Apps:</b> desktop Office apps need Business Standard or higher.</li><li><b>Security and devices:</b> Intune and Defender come with Business Premium or E3/E5.</li><li><b>Company size:</b> Business plans stop at 300 users.</li></ul>' +
        '<p><b>Rule of thumb:</b> match what the customer already uses in the new tenant (here: Business Standard), then handle the exceptions you found in step 1.</p>',
      tip: 'Order licences a few days early. Some resellers take time, and you don\'t want to find a shortfall on cutover night.',
      auto(S) { const t = T(S); const need = 10 - M.avail(t, 'bs'); if (need > 0) t.lic.bs.total += need; S.flags.lic10 = true; S.seen['target:billing'] = true; S.answers.q = 'No'; S.answers.q2 = 'It fits, but plan for it: clean-up, her archive, or more storage'; S.ac.tenant = 'target'; S.ac.page = 'billing'; }
    },
    {
      title: 'Create the users in the new tenant', app: 'admin',
      enter(S) { S.ac.tenant = 'target'; S.ac.page = 'users'; S.ac.panel = null; },
      intro: 'Each Contoso person gets a Fabrikam account (j.lee@fabrikam-demo.com and so on). Their old addresses are added later, once the domain has moved.',
      tasks: [
        { id: 'u', text: 'Create the <b>10 users</b>, each with a licence. Quickest: <b>Add multiple users</b> with the CSV', done: (S) => PEOPLE.every((p) => { const u = tgtUser(S, p[2]); return u && u.lic.length; }), hint: { app: 'admin', nav: nav('target', 'users'), h: 'bulk bulkload bulknext', text: 'Active users › Add multiple users › upload the CSV › choose Business Standard.' } },
        { id: 's', text: 'Create the 2 shared mailboxes: <b>finance</b> and <b>info</b> @fabrikam-demo.com', done: (S) => SHARED.every((s) => { const u = tgtUser(S, s[1]); return u && u.type === 'shared'; }), hint: { app: 'admin', nav: nav('target', 'shared'), h: 'addshared' } }
      ],
      learn: '<p><b>Where:</b> Users › Active users › <b>Add multiple users</b> (download the CSV template, fill it, upload). Shared mailboxes: Teams & groups › Shared mailboxes.</p>' +
        '<p><b>Why before migrating:</b> the migration tool copies mail <i>into</i> a mailbox. The destination mailbox must already exist, and it only appears once the user has a licence with Exchange Online (a few minutes after assigning it).</p>' +
        '<p><b>Watch for:</b> usernames that clash with existing staff, and running out of licences halfway through a bulk import.</p>',
      tip: 'Check the new accounts don\'t clash with people who already work at Fabrikam. Two Jordan Lees is a real cutover-night surprise.',
      auto(S) {
        const t = T(S);
        PEOPLE.forEach(([f, l, a]) => { let u = tgtUser(S, a); if (!u) { u = M.mkUser({ dn: f + ' ' + l, first: f, last: l, alias: a, domain: TGT_DOM }, t); t.users.push(u); } if (!u.lic.length) { if (M.avail(t, 'bs') <= 0) t.lic.bs.total++; u.lic = ['bs']; } });
        SHARED.forEach(([n, a]) => { if (!tgtUser(S, a)) t.users.push(M.mkUser({ dn: n, alias: a, domain: TGT_DOM, type: 'shared' }, t)); });
        S.ac.page = 'users';
      }
    },
    {
      title: 'Migration admin accounts', app: 'admin',
      intro: 'The migration tool signs in to both tenants. Give it a dedicated admin account in each, with the Exchange Administrator role.',
      tasks: [
        { id: 's1', text: 'Old tenant: create <b>migadmin@contoso-demo.com</b> (no licence needed)', done: (S) => !!M.user(SR(S), 'migadmin@' + DOM) || !!M.user(SR(S), 'migadmin@' + SRC_ONMS), hint: { app: 'admin', nav: nav('source', 'users'), h: 'adduser unext', text: 'Add a user › username migadmin › choose "without a product licence". You can pick the role on the Optional settings page too.' } },
        { id: 's2', text: 'Old tenant: give it the <b>Exchange Administrator</b> role', done: (S) => EA(M.user(SR(S), 'migadmin@' + DOM) || M.user(SR(S), 'migadmin@' + SRC_ONMS)), hint: { app: 'admin', nav: nav('source', 'roles'), h: 'role-exchange assign r-exchange' } },
        { id: 't1', text: 'New tenant: create <b>migadmin@fabrikam-demo.com</b>', done: (S) => !!tgtUser(S, 'migadmin'), hint: { app: 'admin', nav: nav('target', 'users'), h: 'adduser unext' } },
        { id: 't2', text: 'New tenant: give it the <b>Exchange Administrator</b> role', done: (S) => EA(tgtUser(S, 'migadmin')), hint: { app: 'admin', nav: nav('target', 'roles'), h: 'role-exchange assign r-exchange' } }
      ],
      learn: '<p><b>Where:</b> Users › Active users › Add a user (no licence needed), then Roles › Role assignments › <b>Exchange Administrator</b>.</p>' +
        '<p><b>Why:</b> MigrationWiz signs in to each tenant to read and write mailboxes. It uses modern authentication: an admin signs in and grants consent to the BitTitan app for the whole organisation. Check BitTitan\'s current tenant-to-tenant guide for the exact permissions it asks for.</p>' +
        '<p><b>Good practice:</b> one dedicated account per tenant, a strong password and MFA, and delete them at closeout.</p>',
      tip: 'Never use a person\'s own admin account for a migration. Dedicated accounts are easy to audit and to delete at closeout.',
      auto(S) {
        [[SR(S), DOM], [T(S), TGT_DOM]].forEach(([t, d]) => { let u = M.user(t, 'migadmin@' + d); if (!u) { u = M.mkUser({ dn: 'Migration Admin', alias: 'migadmin', domain: d }, t); t.users.push(u); } if (!EA(u)) u.roles.push('Exchange Administrator'); });
      }
    },
    {
      title: 'Create the migration project', app: 'mig',
      intro: 'In the Migration Console, a project holds the connection to both tenants (the endpoints) and the list of mailboxes.',
      tasks: [
        { id: 'c', text: '<b>Create project</b>, choose <b>Mailbox</b> and name it', done: (S) => !!S.mig.project || (S.mig.wiz && S.mig.wiz.step >= 1), hint: { app: 'mig', nav: (S) => { S.mig.page = 'projects'; }, h: 'create pname wnext' } },
        { id: 's', text: 'Source endpoint: <b>Microsoft 365</b>, signed in as the old tenant\'s migadmin, admin consent granted', done: (S) => !!S.mig.project || !!(S.mig.wiz && S.mig.wiz.data.srcOk), hint: { app: 'mig', h: 'epadmin consent accept', text: 'Admin username: migadmin@contoso-demo.com. Then sign in and grant consent.' } },
        { id: 'd', text: 'Destination endpoint: same for the new tenant', done: (S) => !!S.mig.project || !!(S.mig.wiz && S.mig.wiz.data.dstOk), hint: { app: 'mig', h: 'epadmin consent accept', text: 'Admin username: migadmin@fabrikam-demo.com.' } },
        { id: 'v', text: 'Review and <b>Save project</b>', done: (S) => !!S.mig.project, hint: { app: 'mig', h: 'wnext wsave' } },
        { id: 'lq', text: 'Which licence type can move Rosa\'s archive mailbox?', q: { type: 'choice', options: ['Mailbox Migration', 'User Migration Bundle'], check: (v) => v === 'User Migration Bundle', wrong: 'Open Licences in the Migration Console and read what each type covers.' }, done: (S) => S.answers.lq === 'User Migration Bundle', hint: { app: 'mig', nav: (S) => { S.mig.page = 'licences'; }, h: 'nav-lic' } },
        { id: 'lb', text: '<b>Licences</b>: buy enough for all 12 mailboxes, including a <b>User Migration Bundle</b> for Rosa', done: (S) => S.mig.lic.umb + S.mig.lic.tmb >= 1 && S.mig.lic.mbx + S.mig.lic.umb + S.mig.lic.tmb >= 12, hint: { app: 'mig', nav: (S) => { S.mig.page = 'licences'; }, h: 'nav-lic licqty licbuy', text: 'Cheapest correct mix: 11 Mailbox Migration + 1 User Migration Bundle. 12 bundles also works, at a higher cost.' } }
      ],
      learn: '<p><b>Where:</b> BitTitan MigrationWiz (migrationwiz.bittitan.com) › Go to My Projects › Create Project › <b>Mailbox</b>. Licences: the Purchase page.</p>' +
        '<p><b>Endpoints:</b> a saved connection to one tenant: type (Microsoft 365), admin account, consent. One project has a source and a destination endpoint.</p>' +
        '<p><b>Which licence:</b></p><ul><li><b>Mailbox Migration</b>: one mailbox, up to 50 GB, 10 passes. Can\'t move archives.</li><li><b>User Migration Bundle</b>: one user\'s mailbox, archive and OneDrive, no data limit, valid 12 months.</li><li><b>Tenant Migration Bundle</b>: for moving a whole tenant, Teams and SharePoint included.</li></ul>' +
        '<p>Archives move in their own <b>Personal Archive</b> project. This simulation moves the primary mailboxes only.</p>',
      tip: 'Name projects so someone else can read them at 2 a.m.: who, what, and which batch.',
      auto(S) { if (S.mig.lic.umb + S.mig.lic.tmb < 1) S.mig.lic.umb += 1; const tot = S.mig.lic.mbx + S.mig.lic.umb + S.mig.lic.tmb; if (tot < 12) S.mig.lic.mbx += 12 - tot; S.answers.lq = 'User Migration Bundle'; S.mig.project = { name: 'Contoso to Fabrikam – Mailboxes', srcName: 'Contoso – source tenant', dstName: 'Fabrikam – destination tenant', srcAdmin: 'migadmin@' + DOM, dstAdmin: 'migadmin@' + TGT_DOM }; S.mig.wiz = null; S.mig.page = 'project'; }
    },
    {
      title: 'Add and check the mailboxes', app: 'mig',
      enter(S) { S.flags.typo = S.breakIt && !S.mig.items.length; if (S.mig.project) S.mig.page = 'project'; },
      breakNote: 'someone typed the CSV by hand.',
      intro: 'Import the source → destination pairs, then check the tool can reach every destination mailbox before anything moves.',
      tasks: [
        { id: 'a', text: 'Add the 12 mailboxes: <b>Add › Bulk add</b> with mailbox-map.csv', done: (S) => items(S).length >= 12, hint: { app: 'mig', nav: (S) => { S.mig.page = 'project'; }, h: 'bulkadd loadcsv addcsv' } },
        { id: 'v', text: '<b>Select all</b>, then <b>Verify credentials</b>', done: (S) => items(S).length >= 12 && items(S).every((i) => i.verified !== undefined), hint: { app: 'mig', nav: (S) => { S.mig.page = 'project'; }, h: 'selall verify' } },
        { id: 'ok', text: 'All 12 verified (fix any that fail)', done: (S) => items(S).length >= 12 && items(S).every((i) => i.verified), hint: { app: 'mig', nav: (S) => { S.mig.page = 'project'; }, h: 'item-o.haddad edittgt saveitem verify', text: 'Open the error on the failed row, correct the destination address, save, then verify again.' } }
      ],
      learn: '<p><b>Where:</b> in the project, Add › <b>Bulk Add</b> (CSV with source and destination email), then select all › <b>Verify Credentials</b>.</p>' +
        '<p><b>Why verify:</b> it checks the tool can sign in and find every mailbox on both sides, without moving data. Fix failures now, not on cutover night.</p>' +
        '<p><b>Common failures:</b> a typo in the address, a destination user with no licence (so no mailbox yet), or a mailbox created minutes ago that isn\'t ready.</p>',
      tip: 'The source side uses the <b>onmicrosoft.com</b> addresses on purpose. contoso-demo.com leaves the old tenant on cutover night, and the project must keep working after that.',
      auto(S) {
        if (!items(S).length) { S.flags.typo = false; helpers.migCsv(S).forEach(([src, tgt]) => S.mig.items.push({ src, tgt, status: 'Not started', prog: 0 })); }
        items(S).forEach((i) => { if (i.tgt === 'o.hadad@' + TGT_DOM) i.tgt = 'o.haddad@' + TGT_DOM; i.verified = true; i.err = null; if (!i.pre) i.status = 'Verified'; });
        S.mig.sel = items(S).map((_, ix) => ix); S.mig.page = 'project';
      }
    },
    {
      title: 'Pre-stage: move the older mail', app: 'mig',
      enter(S) {
        const u = tgtUser(S, 'r.kim');
        if (S.breakIt && u && u.lic.length && !S.flags.rkim) { u.lic = []; S.flags.rkim = true; }
        if (S.mig.project) S.mig.page = 'project';
      },
      breakNote: 'something changed in the new tenant overnight.',
      intro: 'Day 2. Users keep working in the old tenant while mail older than 30 days copies across in the background. This takes days on a real project; here it\'s a time-lapse.',
      tasks: [
        { id: 'p', text: 'Select all and start a <b>Pre-Stage pass</b> (items older than 30 days)', done: (S) => !!S.flags.preStarted, hint: { app: 'mig', nav: (S) => { S.mig.page = 'project'; }, h: 'selall start startgo' } },
        { id: 'c', text: 'All 12 mailboxes completed the pre-stage pass', done: (S) => items(S).length >= 12 && items(S).every((i) => i.pre), hint: { app: 'mig', h: 'item-r.kim', text: 'Read the failed row\'s error, then check that user in the new tenant\'s Admin Center (Active users). Fix it, then select the failed mailbox and start the Pre-Stage pass again.' } }
      ],
      learn: '<p><b>Where:</b> select mailboxes › Start › <b>Pre-Stage Migration</b>, then choose how old the mail must be (for example 30 days).</p>' +
        '<p><b>Why:</b> most of the data moves days before cutover while people keep working, so the cutover-night pass only has a few days of mail left. The biggest mailboxes (here Ana\'s 46.8 GB) take longest, so start early.</p>' +
        '<p><b>What to watch:</b> failed items and their error, and the speed (GB per hour) to check the plan still holds.</p>',
      tip: 'Send users a short note before pre-stage: nothing changes for them yet, and the date of cutover.',
      auto(S) { const u = tgtUser(S, 'r.kim'); if (u && !u.lic.length) { if (M.avail(T(S), 'bs') <= 0) T(S).lic.bs.total++; u.lic = ['bs']; } S.flags.preStarted = true; items(S).forEach((i) => { const s = M.user(SR(S), i.src); if (!i.licType) i.licType = s && s.archive ? 'umb' : 'mbx'; Object.assign(i, { pre: true, status: 'Completed', err: null, moved: Math.round((s ? s.items : 0) * 0.82) }); }); S.clock += 2880; }
    },
    {
      title: 'Cutover night: move the domain', app: 'admin',
      enter(S) { S.clock = Math.max(S.clock, 4 * 1440 + 1080); S.ac.tenant = 'source'; S.ac.page = 'domains'; S.ac.panel = null; },
      intro: 'Friday, 18:00. contoso-demo.com can only belong to one tenant at a time, so it must leave the old tenant before the new one can claim it. Keep this window short.',
      tasks: [
        { id: 'r', text: 'Old tenant: <b>Remove</b> contoso-demo.com (accounts move to contosodemo.onmicrosoft.com)', done: (S) => !M.domain(SR(S), DOM), hint: { app: 'admin', nav: nav('source', 'domains'), h: 'remove remove2' } },
        { id: 'a', text: 'New tenant: <b>Add domain</b> contoso-demo.com', done: (S) => !!M.domain(T(S), DOM), hint: { app: 'admin', nav: nav('target', 'domains'), h: 'adddomain domnext' } },
        { id: 'x', text: 'DNS Manager: add the <b>TXT</b> verification record the new tenant shows you', done: (S) => S.dns.records.some((r) => r.type === 'TXT' && r.value.trim() === S.txtValue), hint: { app: 'dns', h: 'dnsadd dnsaddval dnsaddsave', text: 'Type TXT, name @, value MS=ms58231964.' } },
        { id: 'v', text: 'New tenant: <b>Verify</b> the domain', done: (S) => { const d = M.domain(T(S), DOM); return !!d && d.status !== 'Unverified'; }, hint: { app: 'admin', nav: nav('target', 'domains'), h: 'verify verify2' } }
      ],
      learn: '<p><b>Why this order:</b> a domain can be in only one Microsoft 365 tenant. Remove it from the old tenant (its users fall back to the onmicrosoft.com domain), then add it to the new one and prove you own it with a TXT record.</p>' +
        '<p><b>Where:</b> Settings › Domains in each admin center; the TXT record goes in at the DNS host.</p>' +
        '<p><b>Watch for:</b> removal can take a while, and the new tenant refuses the domain until it is fully gone from the old one.</p>',
      tip: 'Lower the MX record\'s TTL a day before cutover so the change reaches everyone quickly, and have every step of tonight written down in order.',
      auto(S) {
        if (M.domain(SR(S), DOM)) { M.renameDomain(SR(S), DOM, SRC_ONMS); SR(S).domains = SR(S).domains.filter((d) => d.name !== DOM); SR(S).domains[0].def = true; }
        if (!S.dns.records.some((r) => r.type === 'TXT' && r.value === S.txtValue)) S.dns.records.push({ id: S.dns.nextId++, type: 'TXT', name: '@', value: S.txtValue, prio: 0, ttl: 3600, at: S.clock - 30, tag: 'txt' });
        const d = M.domain(T(S), DOM); if (d) d.status = 'Verified'; else T(S).domains.push({ name: DOM, status: 'Verified' });
        S.ac.tenant = 'target'; S.ac.page = 'domains'; S.ac.panel = null; S.clock += 60;
      }
    },
    {
      title: 'Point mail at the new tenant', app: 'dns',
      intro: 'Contoso used a third-party mail filter. Fabrikam uses Microsoft\'s built-in filtering, so mail now goes straight to the new tenant. Update the records, then turn on DKIM signing for the domain.',
      tasks: [
        { id: 'mx', text: 'Replace both gateway MX records with one: <b>' + MX + '</b>, priority 0', done: mxOK, hint: { app: 'dns', h: 'dnsedit-mx1 dnsdel-mx2 dnsval dnssave', text: 'Edit mx1 with the new value and priority 0, then delete mx2.' } },
        { id: 'spf', text: 'Update SPF: remove <b>include:spf.mailguard-demo.net</b>', done: spfOK, hint: { app: 'dns', h: 'dnsedit-spf dnsval dnssave', text: 'It should read: v=spf1 include:spf.protection.outlook.com -all' } },
        { id: 'old', text: 'Delete the old tenant\'s verification TXT (MS=ms40517322)', done: (S) => !S.dns.records.some((r) => r.value === 'MS=ms40517322'), hint: { app: 'dns', h: 'dnsdel-oldtxt' } },
        { id: 'dk', text: 'Point both DKIM CNAMEs at the <b>new tenant</b> (values: Admin Center › Email authentication)', done: dkimOK, hint: { app: 'admin', nav: nav('target', 'auth'), h: 'nav-auth dnsedit-dkim1 dnsedit-dkim2', text: 'Copy each value from the new tenant\'s Email authentication page into DNS Manager.' } },
        { id: 'on', text: 'Admin Center (new tenant): <b>Enable DKIM signing</b>', done: (S) => !!T(S).dkim[DOM], hint: { app: 'admin', nav: nav('target', 'auth'), h: 'dkim' } }
      ],
      learn: '<p><b>The records in plain words:</b></p><ul><li><b>MX</b>: where mail for the domain is delivered. Changing it is the moment mail starts arriving in the new tenant.</li><li><b>SPF</b> (TXT): which servers may send mail as the domain. Remove services you no longer use.</li><li><b>DKIM</b> (two CNAMEs): a signature that proves mail really came from you. Each tenant has its own values.</li><li><b>Autodiscover</b> (CNAME): helps Outlook find the mailbox. It stays the same between Microsoft 365 tenants.</li></ul>' +
        '<p><b>Where:</b> the DNS host. The correct values are in the new tenant\'s domain setup and DKIM pages.</p>',
      tip: 'The gateway still receives mail for a while from servers holding the old answer. Leave it running for a day or two, set to deliver to the new tenant.',
      auto(S) {
        const keep = S.dns.records.filter((r) => !(r.type === 'MX') && r.value !== 'MS=ms40517322');
        const v = helpers.dkimValues(T(S), DOM);
        keep.forEach((r) => { if (r.type === 'TXT' && /^v=spf1/i.test(r.value)) { r.value = 'v=spf1 include:spf.protection.outlook.com -all'; r.at = S.clock; } if (r.name === 'selector1._domainkey') { r.value = v[0]; r.at = S.clock; } if (r.name === 'selector2._domainkey') { r.value = v[1]; r.at = S.clock; } });
        keep.push({ id: S.dns.nextId++, type: 'MX', name: '@', value: MX, prio: 0, ttl: 3600, at: S.clock, tag: 'mx' });
        S.dns.records = keep; T(S).dkim[DOM] = true; S.clock += 20;
      }
    },
    {
      title: 'Old addresses and the final pass', app: 'term',
      enter(S) { if (S.breakIt) S.flags.cwei = true; },
      breakNote: 'one mailbox holds some very large items.',
      intro: 'Mail for contoso-demo.com now reaches the new tenant, but no mailbox has those addresses yet. Adding an address to 12 mailboxes one by one in a portal is slow and easy to get wrong, so this is the one step where PowerShell is the right tool. Then the Full pass brings over the last few days of mail.',
      extra: (S) => '<div class="scripts">' +
        '<div class="sc"><code>' + esc(S.scripts.connect) + '</code><button class="btn sm" data-act="term.prefill" data-arg="connect">Put in terminal</button></div>' +
        '<div class="sc"><code>' + esc(S.scripts.alias) + '</code><button class="btn sm" data-act="term.prefill" data-arg="alias">Put in terminal</button></div>' +
        '<div class="sc"><code>' + esc(S.scripts.check) + '</code><button class="btn sm" data-act="term.prefill" data-arg="check">Put in terminal</button></div></div>',
      tasks: [
        { id: 'c', text: 'Terminal: <b>Connect-ExchangeOnline</b> as the new tenant\'s migadmin', done: (S) => S.term.connected, hint: { app: 'term', h: 'term', text: 'Use "Put in terminal" above, then press Enter.' } },
        { id: 'a', text: 'Run the alias script, then check one mailbox\'s addresses', done: aliasesDone, hint: { app: 'term', h: 'term' } },
        { id: 'f', text: 'Migration Console: select all and run the <b>Full migration</b> pass', done: (S) => items(S).length >= 12 && items(S).every((i) => i.full), hint: { app: 'mig', nav: (S) => { S.mig.page = 'project'; }, h: 'selall start fullradio startgo' } },
        { id: 'e', text: 'Review and accept any mailbox that finished with errors', done: (S) => items(S).length >= 12 && items(S).every((i) => i.full && (i.status !== 'Completed with errors' || i.ack)), hint: { app: 'mig', nav: (S) => { S.mig.page = 'project'; }, h: 'item-c.wei ack' } }
      ],
      learn: '<p><b>Why PowerShell here:</b> the portal adds addresses one mailbox at a time. A script does all 12 the same way in seconds, and the CSV is your record of what changed.</p>' +
        '<p><b>Full pass:</b> after the MX change, a Full Migration moves everything not yet copied (the last few days). Items that can\'t move, like messages over 150 MB, are listed so you can tell the user.</p>',
      tip: 'Keep the alias CSV with the project records. If anything bounces next week, it\'s the first thing you\'ll check.',
      auto(S) {
        S.term.connected = true;
        ALL.forEach((a) => { const u = tgtUser(S, a); if (u && !u.smtp.includes(a + '@' + DOM)) u.smtp.push(a + '@' + DOM); });
        S.flags.fullStarted = true;
        items(S).forEach((i) => { const r = helpers.passResult(S, i, 'full'); Object.assign(i, r); if (r.status === 'Completed with errors') i.ack = true; });
        S.clock += 300;
      }
    },
    {
      title: 'Check, hand over and close', app: 'term',
      intro: 'Monday morning. Prove mail flows, then close the project properly.',
      extra: (S) => '<div class="scripts"><div class="sc"><code>' + esc(S.scripts.mx) + '</code><button class="btn sm" data-act="term.prefill" data-arg="mx">Put in terminal</button></div></div>',
      enter(S) { S.clock = Math.max(S.clock, 7 * 1440 + 510); },
      tasks: [
        { id: 'mx', text: 'Check the MX record from outside: <b>Lookup Tool</b> (MX) or <b>Resolve-DnsName</b> in the Terminal', done: (S) => !!S.flags.mxChecked, hint: { app: 'lookup', h: 'lktype lkgo', text: 'Lookup Tool › MX › Look up. It should now show contoso-demo-com.mail.protection.outlook.com.' } },
        { id: 'tr', text: 'Admin Center (new tenant): <b>Message trace</b> a test to j.lee@contoso-demo.com and see it delivered', done: (S) => (S.traces || []).some((r) => r.ok && r.to === 'j.lee@' + DOM), hint: { app: 'admin', nav: nav('target', 'trace'), h: 'nav-trace trace' } },
        { id: 'k1', check: true, text: 'Users told to sign in as @fabrikam-demo.com and set up Outlook and phone mail again', done: (S) => !!S.checks.k1 },
        { id: 'k2', check: true, text: 'Old tenant licences kept for 30 days as a fallback, then cancelled', done: (S) => !!S.checks.k2 },
        { id: 'k3', check: true, text: 'Migration admin accounts deleted and the project archived', done: (S) => !!S.checks.k3 }
      ],
      learn: '<p><b>Check from outside:</b> <span class="mono">Resolve-DnsName</span> (or an online MX lookup) shows what the internet sees, not just what you typed.</p>' +
        '<p><b>Message trace:</b> Exchange admin center › Mail flow › Message trace proves a message arrived and where it went.</p>' +
        '<p><b>Handover:</b> tell users what changes for them, keep the old tenant for a fallback period, and remove migration accounts and licences when you\'re done.</p>',
      tip: 'Write the closeout note while it\'s fresh: what moved, what didn\'t (like the oversized items), and who signed off.',
      auto(S) { S.flags.mxChecked = true; (S.traces = S.traces || []).unshift({ ok: true, status: 'Delivered', detail: 'Delivered to j.lee@' + TGT_DOM, to: 'j.lee@' + DOM, at: S.clock }); S.checks.k1 = S.checks.k2 = S.checks.k3 = true; }
    }
  ];

  E.kits.term.actions.prefill = (S, k) => { S.term.prefill = S.scripts[k]; S.term.set = true; S.app = 'term'; };

  window.SCENARIO = {
    id: 't2t',
    title: 'Tenant-to-tenant mailbox migration',
    guide: GUIDE,
    startClock: 480,
    summary: '12 mailboxes and about 104 GB moved from Contoso to Fabrikam, the contoso-demo.com domain moved with them, mail flows straight to the new tenant with SPF and DKIM in place, and the old addresses still work.',
    apps: [{ id: 'admin', name: 'Admin Center' }, { id: 'mig', name: 'Migration Console' }, { id: 'dns', name: 'DNS Manager' }, { id: 'lookup', name: 'Lookup Tool' }, { id: 'term', name: 'Terminal', unlock: 10 }],
    init,
    steps,
    faultStats(S) {
      let n = 0, f = 0;
      if (S.flags.typo) { n++; const i = items(S).find((x) => x.src.startsWith('o.haddad@')); if (i && i.tgt === 'o.haddad@' + TGT_DOM && i.verified) f++; }
      if (S.flags.rkim) { n++; const u = tgtUser(S, 'r.kim'); if (u && u.lic.length) f++; }
      if (S.flags.cwei) { n++; const i = items(S).find((x) => x.src.startsWith('c.wei@')); if (i && i.ack) f++; }
      return [f, n];
    }
  };
})();
