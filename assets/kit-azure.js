/* Cloud Portal kit: a simplified Azure-portal-style UI for networking, plus a path engine for connection tests. */
(function () {
  'use strict';

  /* ---------- IP helpers ---------- */
  const ip2n = (ip) => { const p = String(ip).trim().split('.'); if (p.length !== 4 || p.some((x) => !/^\d+$/.test(x) || +x > 255)) return null; return ((+p[0] << 24) >>> 0) + (+p[1] << 16) + (+p[2] << 8) + +p[3]; };
  const n2ip = (n) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
  function cidr(s) {
    const m = String(s || '').trim().match(/^(\d+\.\d+\.\d+\.\d+)\/(\d{1,2})$/);
    if (!m) return null;
    const n = ip2n(m[1]), bits = +m[2];
    if (n === null || bits > 32) return null;
    const size = Math.pow(2, 32 - bits), start = Math.floor(n / size) * size;
    return { text: n2ip(start) + '/' + bits, start, end: start + size - 1, bits, size, aligned: start === n };
  }
  const within = (a, b) => a && b && a.start >= b.start && a.end <= b.end;
  const overlap = (a, b) => a && b && a.start <= b.end && b.start <= a.end;
  const ipIn = (ip, c) => { const n = ip2n(ip); const x = cidr(c); return n !== null && x && n >= x.start && n <= x.end; };
  window.NET = { ip2n, n2ip, cidr, within, overlap, ipIn };

  const REGIONS = ['West Europe (Amsterdam)', 'North Europe (Dublin)', 'Germany West Central (Frankfurt)', 'East US (Virginia)', 'Central India (Pune)'];
  const NAV = [
    ['', 'home', 'Home'], ['', 'rgs', 'Resource groups'],
    ['Networking', 'vnets', 'Virtual networks'], ['Networking', 'fws', 'Firewalls'], ['Networking', 'pols', 'Firewall policies'], ['Networking', 'rts', 'Route tables'],
    ['Hybrid connectivity', 'vgws', 'Virtual network gateways'], ['Hybrid connectivity', 'lgws', 'Local network gateways'], ['Hybrid connectivity', 'conns', 'Connections'],
    ['Monitoring', 'nw', 'Network Watcher']
  ];
  const REAL = {
    home: 'portal.azure.com › Home', rgs: 'portal.azure.com › Resource groups', vnets: 'portal.azure.com › Virtual networks',
    fws: 'portal.azure.com › Firewalls', pols: 'portal.azure.com › Firewall Policies', rts: 'portal.azure.com › Route tables',
    vgws: 'portal.azure.com › Virtual network gateways', lgws: 'portal.azure.com › Local network gateways', conns: 'portal.azure.com › Virtual network gateways › (your gateway) › Connections',
    nw: 'portal.azure.com › Network Watcher › Connection troubleshoot / Effective routes / VPN troubleshoot'
  };
  const real = (p) => REAL[p] ? '<div class="real"><b>In the real product:</b> ' + esc(REAL[p]) + '</div>' : '';
  const keep = (name, v) => { const p = window.E && E.S && E.S.az && E.S.az.panel; return p && p.fd && p.fd[name] != null ? p.fd[name] : v; };
  const sel = (name, opts, cur, h) => { cur = keep(name, cur); return '<select class="in" name="' + name + '"' + (h ? ' data-h="' + h + '"' : '') + '>' + opts.map((o) => { const v = Array.isArray(o) ? o[0] : o, l = Array.isArray(o) ? o[1] : o; return '<option value="' + esc(v) + '" ' + (v === cur ? 'selected' : '') + '>' + esc(l) + '</option>'; }).join('') + '</select>'; };
  const fld = (label, name, val, h, extra) => '<label class="fl">' + label + '<input class="in" name="' + name + '" value="' + esc(keep(name, val) || '') + '"' + (h ? ' data-h="' + h + '"' : '') + ' ' + (extra || '') + '></label>';
  const empty = (t) => '<p class="muted">' + t + '</p>';

  const A = () => window.E.S.az;
  const vnet = (S, n) => S.az.vnets.find((v) => v.name === n);
  const pol = (S, n) => S.az.pols.find((p) => p.name === n);
  const rt = (S, n) => S.az.rts.find((r) => r.name === n);

  /* ---------- VPN and path engine ---------- */
  function connStatus(S, c) {
    const g = S.az.vgws.find((x) => x.name === c.vgw), l = S.az.lgws.find((x) => x.name === c.lgw);
    if (!g || !l) return { ok: false, why: 'Gateway missing.' };
    if (g.vpnType !== 'RouteBased') return { ok: false, why: 'The on-premises firewall expects a route-based (IKEv2) tunnel; this gateway is policy-based.' };
    if (l.ip !== S.onprem.publicIp) return { ok: false, why: 'No response from peer ' + l.ip + '. Check the public IP of the on-premises firewall.' };
    if (c.key !== S.onprem.key) return { ok: false, why: 'IKE authentication failed: pre-shared key mismatch.' };
    return { ok: true, why: 'Tunnel up. IKEv2 SA established.' };
  }
  const tunnel = (S) => S.az.conns.map((c) => ({ c, st: connStatus(S, c) })).find((x) => x.st.ok);

  function effRoutes(S, vnetName, subnetName) {
    const v = vnet(S, vnetName); if (!v) return [];
    const sn = v.subnets.find((s) => s.name === subnetName);
    const routes = [];
    v.space.forEach((p) => routes.push({ src: 'Default', prefix: p, hop: 'Virtual network', ip: '' }));
    let gwRoutes = [];
    v.peerings.forEach((p) => {
      const rv = vnet(S, p.remote); if (!rv) return;
      const back = rv.peerings.find((q) => q.remote === v.name);
      if (!back) return;
      rv.space.forEach((pfx) => routes.push({ src: 'Default', prefix: pfx, hop: 'VNet peering', ip: '' }));
      const gw = S.az.vgws.find((g) => g.vnet === rv.name && g.ready);
      if (gw && p.useRemote && back.transit) { const t = tunnel(S); if (t) { const l = S.az.lgws.find((x) => x.name === t.c.lgw); gwRoutes = l.prefixes.map((pf) => ({ src: 'Virtual network gateway', prefix: pf, hop: 'Virtual network gateway', ip: '' })); } }
    });
    const ownGw = S.az.vgws.find((g) => g.vnet === v.name && g.ready);
    if (ownGw) { const t = tunnel(S); if (t) { const l = S.az.lgws.find((x) => x.name === t.c.lgw); gwRoutes = l.prefixes.map((pf) => ({ src: 'Virtual network gateway', prefix: pf, hop: 'Virtual network gateway', ip: '' })); } }
    const table = sn && sn.rt ? rt(S, sn.rt) : null;
    if (!table || table.propagate) routes.push(...gwRoutes);
    routes.push({ src: 'Default', prefix: '0.0.0.0/0', hop: 'Internet', ip: '' });
    if (table) table.routes.forEach((r) => routes.push({ src: 'User', prefix: r.prefix, hop: r.hop, ip: r.ip || '' }));
    return routes;
  }

  function pickRoute(routes, ipn) {
    const rank = { User: 3, 'Virtual network gateway': 2, Default: 1 };
    let best = null;
    routes.forEach((r) => {
      const c = cidr(r.prefix); if (!c || ipn < c.start || ipn > c.end) return;
      if (!best || c.bits > cidr(best.prefix).bits || (c.bits === cidr(best.prefix).bits && rank[r.src] > rank[best.src])) best = r;
    });
    return best;
  }

  function fwDecision(S, fw, srcIp, dest, port) {
    const p = pol(S, fw.policy);
    if (!p) return { allow: false, why: 'The firewall has no policy, so it blocks everything.' };
    const isIp = ip2n(dest) !== null;
    const cols = p.cols.slice().sort((a, b) => a.prio - b.prio);
    for (const c of cols) {
      for (const r of c.rules) {
        if (!ipIn(srcIp, r.src) && r.src !== '*') continue;
        let hit = false;
        if (c.type === 'Network') {
          const portOk = r.ports === '*' || String(r.ports).split(',').map((x) => x.trim()).includes(String(port));
          const destOk = r.dest === '*' || (isIp && ipIn(dest, r.dest));
          hit = portOk && destOk;
        } else if (!isIp && String(port) === '443') {
          hit = String(r.fqdns).split(',').map((x) => x.trim().toLowerCase()).some((f) => f === '*' || f === dest.toLowerCase() || (f.startsWith('*.') && dest.toLowerCase().endsWith(f.slice(1))));
        }
        if (hit) return { allow: c.action === 'Allow', why: 'Matched rule collection "' + c.name + '" (priority ' + c.prio + ', ' + c.action + ').' };
      }
    }
    return { allow: false, why: 'No rule matched, so the firewall blocked it (Azure Firewall denies by default).' };
  }

  function testPath(S, dest, port) {
    const hops = [], src = S.testVm;
    const v = vnet(S, src.vnet), sn = v && v.subnets.find((s) => s.name === src.subnet && ipIn(src.ip, s.prefix));
    if (!sn) return { ok: false, hops: [{ n: 'Source', s: 'bad', d: 'Test VM ' + src.ip + ' needs subnet ' + src.subnet + ' in ' + src.vnet + '.' }] };
    hops.push({ n: src.name + ' (' + src.ip + ')', s: 'ok', d: 'Source VM in ' + v.name + '/' + sn.name });
    const isIp = ip2n(dest) !== null;
    const destIp = isIp ? dest : '13.107.4.50';
    const routes = effRoutes(S, v.name, sn.name);
    const r = pickRoute(routes, ip2n(destIp));
    if (!r) return { ok: false, hops: hops.concat({ n: 'Routing', s: 'bad', d: 'No route found.' }) };
    hops.push({ n: 'Route chosen', s: 'ok', d: r.prefix + ' → ' + r.hop + (r.ip ? ' ' + r.ip : '') + ' (' + r.src + ' route)' });
    const onprem = isIp && ipIn(dest, S.onprem.lan);
    const viaGateway = () => {
      const t = tunnel(S);
      if (!t) return hops.push({ n: 'VPN tunnel', s: 'bad', d: 'Site-to-site VPN is not connected.' }) && false;
      const l = S.az.lgws.find((x) => x.name === t.c.lgw);
      if (!l.prefixes.some((pf) => ipIn(dest, pf))) { hops.push({ n: 'VPN tunnel', s: 'bad', d: 'Tunnel is up, but ' + dest + ' is not in the local network gateway\'s address space (' + l.prefixes.join(', ') + '), so Azure doesn\'t send it there.' }); return false; }
      hops.push({ n: 'VPN tunnel', s: 'ok', d: 'Through ' + t.c.name + ' to the on-premises firewall' });
      hops.push({ n: dest + ':' + port, s: 'ok', d: 'Reached the on-premises server' });
      return true;
    };
    if (r.hop === 'None') return { ok: false, hops: hops.concat({ n: 'Dropped', s: 'bad', d: 'The route sends this traffic nowhere (next hop None).' }) };
    if (r.hop === 'VirtualAppliance') {
      const fw = S.az.fw;
      if (!fw || !fw.ready || fw.ip !== r.ip) return { ok: false, hops: hops.concat({ n: 'Next hop ' + r.ip, s: 'bad', d: 'Nothing answers at ' + r.ip + '. Is it the firewall\'s private IP?' }) };
      if (fw.vnet !== v.name) {
        const pa = v.peerings.find((p) => p.remote === fw.vnet), hv = vnet(S, fw.vnet), pb = hv && hv.peerings.find((p) => p.remote === v.name);
        if (!pa || !pb) return { ok: false, hops: hops.concat({ n: 'Next hop ' + r.ip, s: 'bad', d: 'The firewall is in ' + fw.vnet + ', but ' + v.name + ' isn\'t peered with it on both sides, so the traffic can\'t get there.' }) };
      }
      const d = fwDecision(S, fw, src.ip, dest, port);
      hops.push({ n: 'Azure Firewall ' + fw.name, s: d.allow ? 'ok' : 'bad', d: d.why });
      if (!d.allow) return { ok: false, viaFw: true, hops };
      if (onprem) { const hubV = vnet(S, fw.vnet); const back = routes; void back; if (!S.az.vgws.some((g) => g.vnet === fw.vnet && g.ready)) { hops.push({ n: 'Hub gateway', s: 'bad', d: 'The hub has no VPN gateway.' }); return { ok: false, viaFw: true, hops }; } void hubV; const ok = viaGateway(); return { ok, viaFw: true, hops }; }
      if (isIp && ipIn(dest, '10.0.0.0/8')) { hops.push({ n: dest, s: 'bad', d: 'No network has this address.' }); return { ok: false, viaFw: true, hops }; }
      hops.push({ n: 'Internet', s: 'ok', d: 'Out through the firewall\'s public IP ' + fw.pub });
      return { ok: true, viaFw: true, hops };
    }
    if (r.hop === 'Virtual network gateway') { const ok = onprem && viaGateway(); return { ok: !!ok, viaFw: false, hops }; }
    if (r.hop === 'Internet') {
      if (onprem || (isIp && ipIn(dest, '10.0.0.0/8'))) return { ok: false, hops: hops.concat({ n: 'Internet', s: 'bad', d: 'Private address sent to the internet, so it goes nowhere. Azure has no route to on-premises from here.' }) };
      hops.push({ n: 'Internet', s: 'warn', d: 'Reached the internet directly, NOT through the firewall. The customer asked for all traffic to be inspected.' });
      return { ok: true, viaFw: false, hops };
    }
    if (r.hop === 'Virtual network' || r.hop === 'VNet peering') return { ok: false, hops: hops.concat({ n: dest, s: 'bad', d: 'Stays inside Azure, but no VM has this address.' }) };
    return { ok: false, hops };
  }
  window.NET.testPath = testPath; window.NET.connStatus = connStatus; window.NET.effRoutes = effRoutes;

  /* ---------- pages ---------- */
  function list(cols, rows, emptyText) {
    if (!rows.length) return empty(emptyText);
    return '<table class="tbl"><thead><tr>' + cols.map((c) => '<th>' + c + '</th>').join('') + '</tr></thead><tbody>' + rows.join('') + '</tbody></table>';
  }
  const createBtn = (kind, label) => '<div class="tb"><button class="btn tool pri" data-act="az.panel" data-arg="' + kind + '" data-h="new-' + kind + '">+ Create ' + label + '</button></div>';

  function pageHTML(S) {
    const a = S.az;
    switch (a.page) {
      case 'home': {
        const tiles = [['rgs', 'Resource groups', a.rgs.length], ['vnets', 'Virtual networks', a.vnets.length], ['fws', 'Firewalls', a.fw ? 1 : 0], ['vgws', 'VPN gateways', a.vgws.length], ['conns', 'Connections', a.conns.length]];
        return '<h3 class="ph">Home</h3>' + real('home') + '<div class="cards">' + tiles.map(([p, l, n]) => '<div class="card"><div class="cl">' + l + '</div><div class="cv">' + n + '</div><button class="btn link" data-act="az.page" data-arg="' + p + '">Open</button></div>').join('') + '</div><p class="note">Subscription: <b>Contoso Production (demo)</b>. Everything you create here is billed by the hour on a real subscription, so delete test resources when you finish.</p>';
      }
      case 'rgs':
        return '<h3 class="ph">Resource groups</h3>' + real('rgs') + createBtn('rg', 'resource group') + list(['Name', 'Region', 'Resources'], a.rgs.map((r) => '<tr><td>' + esc(r.name) + '</td><td>' + esc(r.region) + '</td><td>' + countIn(S, r.name) + '</td></tr>'), 'No resource groups yet.');
      case 'vnets':
        if (a.sel) return vnetDetail(S, vnet(S, a.sel));
        return '<h3 class="ph">Virtual networks</h3>' + real('vnets') + createBtn('vnet', 'virtual network') + list(['Name', 'Address space', 'Subnets', 'Peerings', 'Region'], a.vnets.map((v) => '<tr class="click" data-act="az.open" data-arg="' + esc(v.name) + '" data-h="open-' + esc(v.name) + '"><td>' + esc(v.name) + '</td><td class="mono">' + esc(v.space.join(', ')) + '</td><td>' + v.subnets.length + '</td><td>' + v.peerings.length + '</td><td>' + esc(v.region) + '</td></tr>'), 'No virtual networks yet.');
      case 'fws':
        return '<h3 class="ph">Firewalls</h3>' + real('fws') + (a.fw ? '' : createBtn('fw', 'firewall')) + list(['Name', 'Tier', 'Virtual network', 'Private IP', 'Public IP', 'Policy', 'Status'], a.fw ? ['<tr><td>' + esc(a.fw.name) + '</td><td>' + esc(a.fw.tier) + '</td><td>' + esc(a.fw.vnet) + '</td><td class="mono"><b>' + esc(a.fw.ip || '—') + '</b></td><td class="mono">' + esc(a.fw.pub || '—') + '</td><td>' + esc(a.fw.policy) + '</td><td>' + (a.fw.ready ? '<span class="pill ok">Succeeded</span>' : '<span class="pill warn">Deploying</span>') + '</td></tr>'] : [], 'No firewall yet.') +
          (a.fw && a.fw.ready ? '<p class="note">Write down the <b>private IP</b>. Route tables send traffic to it.</p>' : '');
      case 'pols':
        if (a.sel) return polDetail(S, pol(S, a.sel));
        return '<h3 class="ph">Firewall policies</h3>' + real('pols') + list(['Name', 'Rule collections', 'Used by'], a.pols.map((p) => '<tr class="click" data-act="az.open" data-arg="' + esc(p.name) + '" data-h="open-pol"><td>' + esc(p.name) + '</td><td>' + p.cols.length + '</td><td>' + esc(a.fw && a.fw.policy === p.name ? a.fw.name : '—') + '</td></tr>'), 'No policies yet. One is created with the firewall.');
      case 'rts':
        if (a.sel) return rtDetail(S, rt(S, a.sel));
        return '<h3 class="ph">Route tables</h3>' + real('rts') + createBtn('rt', 'route table') + list(['Name', 'Routes', 'Subnets', 'Propagate gateway routes'], a.rts.map((r) => '<tr class="click" data-act="az.open" data-arg="' + esc(r.name) + '" data-h="open-rt"><td>' + esc(r.name) + '</td><td>' + r.routes.length + '</td><td>' + esc(subnetsWith(S, r.name).join(', ') || '—') + '</td><td>' + (r.propagate ? 'Yes' : 'No') + '</td></tr>'), 'No route tables yet.');
      case 'vgws':
        return '<h3 class="ph">Virtual network gateways</h3>' + real('vgws') + createBtn('vgw', 'virtual network gateway') + list(['Name', 'Type', 'VPN type', 'SKU', 'Virtual network', 'Status'], a.vgws.map((g) => '<tr><td>' + esc(g.name) + '</td><td>VPN</td><td>' + esc(g.vpnType) + '</td><td>' + esc(g.sku) + '</td><td>' + esc(g.vnet) + '</td><td>' + (g.ready ? '<span class="pill ok">Succeeded</span>' : '<span class="pill warn">Deploying</span>') + '</td></tr>'), 'No gateways yet.');
      case 'lgws':
        return '<h3 class="ph">Local network gateways</h3>' + real('lgws') + createBtn('lgw', 'local network gateway') + '<p class="note">A local network gateway describes the <b>other end</b> of the tunnel: the office firewall\'s public IP and the office network ranges.</p>' +
          list(['Name', 'IP address', 'Address space', ''], a.lgws.map((l) => '<tr><td>' + esc(l.name) + '</td><td class="mono">' + esc(l.ip) + '</td><td class="mono">' + esc(l.prefixes.join(', ')) + '</td><td><button class="btn link" data-act="az.panel" data-arg="lgwedit:' + esc(l.name) + '" data-h="edit-lgw">Edit</button></td></tr>'), 'None yet.');
      case 'conns':
        return '<h3 class="ph">Connections</h3>' + real('conns') + createBtn('conn', 'connection') + list(['Name', 'Type', 'Gateway', 'Local gateway', 'Status', ''], a.conns.map((c) => { const st = connStatus(S, c); return '<tr><td>' + esc(c.name) + '</td><td>Site-to-site (IPsec)</td><td>' + esc(c.vgw) + '</td><td>' + esc(c.lgw) + '</td><td>' + (st.ok ? '<span class="pill ok">Connected</span>' : '<span class="pill bad">Not connected</span>') + '</td><td><button class="btn link" data-act="az.panel" data-arg="connedit:' + esc(c.name) + '" data-h="edit-conn">Edit key</button></td></tr>'; }), 'No connections yet.');
      case 'nw':
        return nwPage(S);
    }
    return '';
  }

  function countIn(S, rg) { const a = S.az; return a.vnets.filter((x) => x.rg === rg).length + a.rts.filter((x) => x.rg === rg).length + a.vgws.filter((x) => x.rg === rg).length + a.lgws.filter((x) => x.rg === rg).length + a.conns.length * 0 + (a.fw && a.fw.rg === rg ? 1 : 0); }
  function subnetsWith(S, rtName) { const out = []; S.az.vnets.forEach((v) => v.subnets.forEach((s) => { if (s.rt === rtName) out.push(v.name + '/' + s.name); })); return out; }

  function vnetDetail(S, v) {
    if (!v) return empty('Not found.');
    const sub = v.subnets.map((s) => '<tr><td>' + esc(s.name) + '</td><td class="mono">' + esc(s.prefix) + '</td><td>' + cidr(s.prefix).size + '</td><td>' + esc(s.rt || '—') + '</td></tr>').join('');
    const per = v.peerings.map((p) => { const rv = vnet(S, p.remote), back = rv && rv.peerings.find((q) => q.remote === v.name); return '<tr><td>' + esc(p.name) + '</td><td>' + esc(p.remote) + '</td><td>' + (back ? '<span class="pill ok">Connected</span>' : '<span class="pill warn">Initiated: add the other side</span>') + '</td><td>' + (p.transit ? 'Yes' : 'No') + '</td><td>' + (p.useRemote ? 'Yes' : 'No') + '</td></tr>'; }).join('');
    return '<div class="crumb"><button class="btn link" data-act="az.page" data-arg="vnets">Virtual networks</button> › ' + esc(v.name) + '</div><h3 class="ph">' + esc(v.name) + '</h3>' +
      '<div class="box small">Address space: <b class="mono">' + esc(v.space.join(', ')) + '</b> · Region: ' + esc(v.region) + ' · Resource group: ' + esc(v.rg) + '</div>' +
      '<h4>Subnets</h4><div class="tb"><button class="btn tool" data-act="az.panel" data-arg="subnet" data-h="add-subnet">+ Subnet</button></div>' +
      '<table class="tbl"><thead><tr><th>Name</th><th>Range</th><th>Addresses</th><th>Route table</th></tr></thead><tbody>' + (sub || '<tr><td colspan="4" class="muted">No subnets.</td></tr>') + '</tbody></table>' +
      '<h4>Peerings</h4><div class="tb"><button class="btn tool" data-act="az.panel" data-arg="peer" data-h="add-peer">+ Add peering</button></div>' +
      '<table class="tbl"><thead><tr><th>Name</th><th>Remote network</th><th>Status</th><th>Allow gateway transit</th><th>Use remote gateways</th></tr></thead><tbody>' + (per || '<tr><td colspan="5" class="muted">No peerings.</td></tr>') + '</tbody></table>';
  }

  function polDetail(S, p) {
    if (!p) return empty('Not found.');
    const cols = p.cols.slice().sort((a, b) => a.prio - b.prio).map((c) => '<tr><td>' + esc(c.name) + '</td><td>' + esc(c.type) + '</td><td>' + c.prio + '</td><td>' + (c.action === 'Allow' ? '<span class="pill ok">Allow</span>' : '<span class="pill bad">Deny</span>') + '</td><td class="small">' + c.rules.map((r) => esc(r.name + ': ' + r.src + ' → ' + (c.type === 'Network' ? r.dest + ' port ' + r.ports : r.fqdns + ' (HTTPS)'))).join('<br>') + '</td><td><button class="btn link danger" data-act="az.delCol" data-arg="' + esc(c.name) + '" data-h="del-' + esc(c.name) + '">Delete</button></td></tr>').join('');
    return '<div class="crumb"><button class="btn link" data-act="az.page" data-arg="pols">Firewall policies</button> › ' + esc(p.name) + '</div><h3 class="ph">' + esc(p.name) + '</h3>' +
      '<details class="explain" open><summary>How the firewall decides</summary><ul><li>It checks rule collections in order of <b>priority: the lowest number first</b>.</li><li>The first rule that matches wins, whether Allow or Deny.</li><li>If nothing matches, the traffic is <b>blocked</b>.</li><li><b>Network</b> rules match IP addresses and ports. <b>Application</b> rules match website names (FQDNs) such as *.windowsupdate.com.</li></ul></details>' +
      '<div class="tb"><button class="btn tool pri" data-act="az.panel" data-arg="col" data-h="add-col">+ Add a rule collection</button></div>' +
      '<table class="tbl"><thead><tr><th>Rule collection</th><th>Type</th><th>Priority</th><th>Action</th><th>Rules</th><th></th></tr></thead><tbody>' + (cols || '<tr><td colspan="6" class="muted">No rules yet, so everything is blocked.</td></tr>') + '</tbody></table>';
  }

  function rtDetail(S, r) {
    if (!r) return empty('Not found.');
    const rows = r.routes.map((x) => '<tr><td>' + esc(x.name) + '</td><td class="mono">' + esc(x.prefix) + '</td><td>' + esc(x.hop) + '</td><td class="mono">' + esc(x.ip || '') + '</td><td><button class="btn link danger" data-act="az.delRoute" data-arg="' + esc(x.name) + '">Delete</button></td></tr>').join('');
    return '<div class="crumb"><button class="btn link" data-act="az.page" data-arg="rts">Route tables</button> › ' + esc(r.name) + '</div><h3 class="ph">' + esc(r.name) + '</h3>' +
      '<div class="box small row sb"><span>Propagate gateway routes: <b>' + (r.propagate ? 'Yes' : 'No') + '</b></span><button class="btn link" data-act="az.togglePropagate" data-h="propagate">' + (r.propagate ? 'Set to No' : 'Set to Yes') + '</button></div>' +
      '<h4>Routes</h4><div class="tb"><button class="btn tool" data-act="az.panel" data-arg="route" data-h="add-route">+ Add route</button></div>' +
      '<table class="tbl"><thead><tr><th>Name</th><th>Destination</th><th>Next hop type</th><th>Next hop IP</th><th></th></tr></thead><tbody>' + (rows || '<tr><td colspan="5" class="muted">No routes.</td></tr>') + '</tbody></table>' +
      '<h4>Subnets</h4><div class="tb"><button class="btn tool" data-act="az.panel" data-arg="assoc" data-h="assoc">+ Associate</button></div><p>' + esc(subnetsWith(S, r.name).join(', ') || 'Not associated with any subnet yet.') + '</p>';
  }

  function nwPage(S) {
    const a = S.az, t = a.test;
    const res = t ? '<div class="box"><div class="row sb"><b>' + esc(t.dest) + ':' + esc(t.port) + '</b>' + (t.r.ok ? (t.r.viaFw ? '<span class="pill ok">Reachable through the firewall</span>' : '<span class="pill warn">Reachable, but bypasses the firewall</span>') : '<span class="pill bad">Unreachable</span>') + '</div><ol class="hops">' + t.r.hops.map((h) => '<li class="' + h.s + '"><b>' + esc(h.n) + '</b><br><span>' + esc(h.d) + '</span></li>').join('') + '</ol></div>' : '';
    const er = a.showRoutes ? (() => { const src = S.testVm; const rr = effRoutes(S, src.vnet, src.subnet); return '<h4>Effective routes for ' + esc(src.name) + '</h4><table class="tbl small"><thead><tr><th>Source</th><th>Destination</th><th>Next hop</th><th>Next hop IP</th></tr></thead><tbody>' + rr.map((r) => '<tr><td>' + esc(r.src) + '</td><td class="mono">' + esc(r.prefix) + '</td><td>' + esc(r.hop) + '</td><td class="mono">' + esc(r.ip) + '</td></tr>').join('') + '</tbody></table><p class="note">The most specific range wins (a /16 beats a /0). If two are equally specific, a <b>User</b> route beats the others.</p>'; })() : '';
    const vt = a.vpnDiag ? '<div class="box"><b>VPN troubleshoot: ' + esc(a.vpnDiag.name) + '</b><div class="' + (a.vpnDiag.ok ? 'okbox' : 'errbox') + '" style="margin-top:8px">' + esc(a.vpnDiag.why) + '</div></div>' : '';
    return '<h3 class="ph">Network Watcher</h3>' + real('nw') +
      '<div class="lgrid"><form class="lcard"><b>Connection troubleshoot</b><p class="note">Test from the test VM <b>' + esc(S.testVm.name) + '</b> (' + esc(S.testVm.ip) + ') to an address or website.</p>' +
      fld('Destination (IP or name)', 'dest', t ? t.dest : '', 'nw-dest') + fld('Port', 'port', t ? t.port : '443', 'nw-port') +
      '<button class="btn pri" data-act="az.test" data-h="nw-test">Run test</button></form>' +
      '<div class="lcard"><b>Effective routes</b><p class="note">Shows the routing table the test VM really uses.</p><button class="btn" data-act="az.routes" data-h="nw-routes">Show effective routes</button></div>' +
      '<form class="lcard"><b>VPN troubleshoot</b><p class="note">Checks a site-to-site connection and says why it is down.</p>' + (a.conns.length ? sel('conn', a.conns.map((c) => c.name)) + '<button class="btn" data-act="az.vpnDiag" data-h="nw-vpn" style="margin-top:8px">Start troubleshooting</button>' : '<p class="muted">No connections yet.</p>') + '</form></div>' +
      res + vt + er;
  }

  /* ---------- panels ---------- */
  function panelHTML(S) {
    const p = S.az.panel; if (!p) return '';
    const a = S.az, rgs = a.rgs.map((r) => r.name);
    const rgSel = rgs.length ? sel('rg', rgs) : '<p class="errbox">Create a resource group first.</p>';
    let title = '', body = '', foot = '';
    const vnetsWith = (sub) => a.vnets.filter((v) => v.subnets.some((s) => s.name === sub)).map((v) => v.name);
    switch (p.kind) {
      case 'rg':
        title = 'Create a resource group';
        body = '<p class="note">A resource group is a folder that holds related resources, so you can manage, bill and delete them together.</p>' + fld('Resource group name', 'name', '', 'rg-name') + '<label class="fl">Region' + sel('region', REGIONS, REGIONS[0], 'rg-region') + '</label>';
        foot = '<button class="btn pri" data-act="az.mkRg" data-h="rg-go">Review + create</button>'; break;
      case 'vnet':
        title = 'Create a virtual network';
        body = '<p class="note">A virtual network (VNet) is your private network in Azure. Its address space must not overlap with the office or any network you will connect it to.</p><label class="fl">Resource group' + rgSel + '</label>' + fld('Name', 'name', '', 'vn-name') + '<label class="fl">Region' + sel('region', REGIONS, REGIONS[0]) + '</label>' +
          fld('Address space (CIDR)', 'space', '', 'vn-space', 'placeholder="e.g. 10.100.0.0/16"') + '<h4>First subnet</h4>' + fld('Subnet name', 'sname', '', 'vn-sname') + fld('Subnet range (CIDR)', 'sprefix', '', 'vn-sprefix', 'placeholder="e.g. 10.100.0.0/26"');
        foot = '<button class="btn pri" data-act="az.mkVnet" data-h="vn-go">Review + create</button>'; break;
      case 'subnet':
        title = 'Add subnet to ' + a.sel;
        body = '<p class="note">Some Azure services need a subnet with an exact name: <b>AzureFirewallSubnet</b> (at least /26) and <b>GatewaySubnet</b> (/27 or bigger is recommended).</p>' + fld('Name', 'name', '', 'sn-name') + fld('Subnet range (CIDR)', 'prefix', '', 'sn-prefix');
        foot = '<button class="btn pri" data-act="az.mkSubnet" data-h="sn-go">Save</button>'; break;
      case 'peer': {
        const others = a.vnets.filter((v) => v.name !== a.sel).map((v) => v.name);
        title = 'Add peering from ' + a.sel;
        body = '<p class="note">Peering joins two VNets so they can talk. You add it on <b>both</b> sides: once from each network.</p>' + fld('Peering name', 'name', a.sel + '-to-' + (others[0] || ''), 'pe-name') + '<label class="fl">Remote virtual network' + sel('remote', others, others[0], 'pe-remote') + '</label>' +
          '<label class="chk" data-h="pe-transit"><input type="checkbox" name="transit" value="1"> <span><b>Allow gateway transit</b><br><span class="muted">Tick on the hub side: lets the other network use this network\'s VPN gateway.</span></span></label>' +
          '<label class="chk" data-h="pe-remote-gw"><input type="checkbox" name="useRemote" value="1"> <span><b>Use remote virtual network\'s gateway</b><br><span class="muted">Tick on the spoke side: send office traffic through the hub\'s VPN gateway.</span></span></label>';
        foot = '<button class="btn pri" data-act="az.mkPeer" data-h="pe-go">Add</button>'; break;
      }
      case 'fw':
        title = 'Create a firewall';
        body = '<label class="fl">Resource group' + rgSel + '</label>' + fld('Name', 'name', 'fw-hub', 'fw-name') + '<label class="fl">Region' + sel('region', REGIONS, REGIONS[0]) + '</label>' +
          '<label class="fl">Firewall tier' + sel('tier', [['Basic', 'Basic (small offices, limited throughput)'], ['Standard', 'Standard'], ['Premium', 'Premium (adds TLS inspection, IDPS)']], 'Standard', 'fw-tier') + '</label>' +
          '<label class="fl">Virtual network (must have AzureFirewallSubnet)' + sel('vnet', vnetsWith('AzureFirewallSubnet').length ? vnetsWith('AzureFirewallSubnet') : ['(none: add AzureFirewallSubnet first)'], '', 'fw-vnet') + '</label>' +
          fld('Firewall policy (new)', 'policy', 'fwpol-hub', 'fw-pol') + fld('Public IP name (new)', 'pip', 'pip-fw-hub');
        foot = '<button class="btn pri" data-act="az.mkFw" data-h="fw-go">Review + create</button>'; break;
      case 'col':
        title = 'Add a rule collection';
        body = '<div class="g2"><label class="fl">Type' + sel('type', ['Network', 'Application'], p.type || 'Network', 'col-type') + '</label>' + fld('Priority (100–65000, lower runs first)', 'prio', '200', 'col-prio') + '</div>' + fld('Collection name', 'name', '', 'col-name') + '<label class="fl">Action' + sel('action', ['Allow', 'Deny'], 'Allow') + '</label>' +
          '<h4>Rule</h4>' + fld('Rule name', 'rname', '', 'col-rname') + fld('Source addresses (CIDR or *)', 'src', '', 'col-src') +
          '<p class="note"><b>Network rule:</b> fill destination and ports. <b>Application rule:</b> fill website names (HTTPS 443).</p>' +
          fld('Destination addresses (Network rules)', 'dest', '', 'col-dest') + fld('Destination ports (Network rules, e.g. 445,3389 or *)', 'ports', '', 'col-ports') + fld('Website names / FQDNs (Application rules, comma-separated)', 'fqdns', '', 'col-fqdns');
        foot = '<button class="btn pri" data-act="az.mkCol" data-h="col-go">Add</button>'; break;
      case 'rt':
        title = 'Create a route table';
        body = '<p class="note">A route table overrides Azure\'s automatic routing for the subnets you attach it to, for example to force traffic through the firewall.</p><label class="fl">Resource group' + rgSel + '</label>' + fld('Name', 'name', '', 'rt-name') + '<label class="fl">Region' + sel('region', REGIONS, REGIONS[0]) + '</label>' +
          '<label class="fl">Propagate gateway routes' + sel('propagate', [['yes', 'Yes'], ['no', 'No']], 'yes', 'rt-prop') + '</label><p class="note">"No" stops the VPN gateway adding its own routes here, so your routes to the firewall always win.</p>';
        foot = '<button class="btn pri" data-act="az.mkRt" data-h="rt-go">Review + create</button>'; break;
      case 'route':
        title = 'Add route';
        body = fld('Route name', 'name', '', 'ro-name') + fld('Destination (CIDR)', 'prefix', '', 'ro-prefix', 'placeholder="0.0.0.0/0 means everything"') + '<label class="fl">Next hop type' + sel('hop', [['VirtualAppliance', 'Virtual appliance (a firewall)'], ['Virtual network gateway', 'Virtual network gateway'], ['Internet', 'Internet'], ['None', 'None (drop)']], 'VirtualAppliance', 'ro-hop') + '</label>' + fld('Next hop IP (for Virtual appliance)', 'ip', '', 'ro-ip');
        foot = '<button class="btn pri" data-act="az.mkRoute" data-h="ro-go">Add</button>'; break;
      case 'assoc': {
        const opts = []; a.vnets.forEach((v) => v.subnets.forEach((s) => { if (!['AzureFirewallSubnet', 'GatewaySubnet'].includes(s.name)) opts.push(v.name + '/' + s.name); }));
        title = 'Associate subnet';
        body = '<label class="fl">Subnet' + sel('sub', opts.length ? opts : ['(no subnets)'], opts[0], 'as-sub') + '</label><p class="note">Don\'t attach this to AzureFirewallSubnet or GatewaySubnet.</p>';
        foot = '<button class="btn pri" data-act="az.assoc" data-h="as-go">OK</button>'; break;
      }
      case 'vgw':
        title = 'Create a virtual network gateway';
        body = '<label class="fl">Resource group' + rgSel + '</label>' + fld('Name', 'name', 'vgw-hub', 'vg-name') + '<label class="fl">Region' + sel('region', REGIONS, REGIONS[0]) + '</label>' +
          '<label class="fl">Gateway type' + sel('gtype', ['VPN', 'ExpressRoute'], 'VPN') + '</label>' +
          '<label class="fl">VPN type' + sel('vpnType', [['RouteBased', 'Route-based (recommended, IKEv2)'], ['PolicyBased', 'Policy-based (legacy)']], 'RouteBased', 'vg-type') + '</label>' +
          '<label class="fl">SKU' + sel('sku', ['VpnGw1AZ', 'VpnGw2AZ', 'VpnGw3AZ'], 'VpnGw1AZ') + '</label>' +
          '<label class="fl">Virtual network (must have GatewaySubnet)' + sel('vnet', vnetsWith('GatewaySubnet').length ? vnetsWith('GatewaySubnet') : ['(none: add GatewaySubnet first)'], '', 'vg-vnet') + '</label>' + fld('Public IP name (new)', 'pip', 'pip-vgw-hub');
        foot = '<button class="btn pri" data-act="az.mkVgw" data-h="vg-go">Review + create</button>'; break;
      case 'lgw':
      case 'lgwedit': {
        const l = p.kind === 'lgwedit' ? a.lgws.find((x) => x.name === p.name) : null;
        title = l ? 'Edit ' + l.name : 'Create a local network gateway';
        body = (l ? '' : '<label class="fl">Resource group' + rgSel + '</label>' + fld('Name', 'name', 'lgw-office', 'lg-name')) +
          fld('IP address (office firewall\'s public IP)', 'ip', l ? l.ip : '', 'lg-ip') + fld('Address space(s) (office networks, comma-separated)', 'prefixes', l ? l.prefixes.join(', ') : '', 'lg-prefixes');
        foot = '<button class="btn pri" data-act="az.' + (l ? 'editLgw' : 'mkLgw') + '" data-arg="' + esc(l ? l.name : '') + '" data-h="lg-go">' + (l ? 'Save' : 'Review + create') + '</button>'; break;
      }
      case 'conn':
      case 'connedit': {
        const c = p.kind === 'connedit' ? a.conns.find((x) => x.name === p.name) : null;
        title = c ? 'Edit ' + c.name : 'Create a connection';
        body = c ? fld('Shared key (PSK)', 'key', c.key, 'cn-key') :
          fld('Name', 'name', 'cn-office', 'cn-name') + '<label class="fl">Connection type' + sel('ctype', ['Site-to-site (IPsec)', 'VNet-to-VNet', 'ExpressRoute'], 'Site-to-site (IPsec)') + '</label>' +
          '<label class="fl">Virtual network gateway' + sel('vgw', a.vgws.filter((g) => g.ready).map((g) => g.name).concat(a.vgws.some((g) => g.ready) ? [] : ['(none ready yet)']), '', 'cn-vgw') + '</label>' +
          '<label class="fl">Local network gateway' + sel('lgw', a.lgws.map((l) => l.name).concat(a.lgws.length ? [] : ['(none yet)']), '', 'cn-lgw') + '</label>' + fld('Shared key (PSK)', 'key', '', 'cn-key') + '<label class="fl">IKE protocol' + sel('ike', ['IKEv2', 'IKEv1'], 'IKEv2') + '</label>';
        foot = '<button class="btn pri" data-act="az.' + (c ? 'editConn' : 'mkConn') + '" data-arg="' + esc(c ? c.name : '') + '" data-h="cn-go">' + (c ? 'Save' : 'Review + create') + '</button>'; break;
      }
    }
    return '<div class="scrim" data-act="az.close"></div><form class="flyout" role="dialog" aria-label="' + esc(title) + '"><div class="fhead"><b>' + esc(title) + '</b><button class="x" data-act="az.close" aria-label="Close">✕</button></div><div class="fbody">' + body + (p.err ? '<div class="errbox">' + esc(p.err) + '</div>' : '') + '</div><div class="ffoot">' + foot + '</div></form>';
  }

  /* ---------- actions ---------- */
  const fail = (S, msg) => { S.az.panel.err = msg; };
  const needRg = (S, fd) => { if (!fd.rg || !S.az.rgs.some((r) => r.name === fd.rg)) { fail(S, 'Create a resource group first.'); return false; } return true; };
  function checkSpace(S, c, except) {
    if (!c) return 'Enter a range like 10.100.0.0/16.';
    if (!c.aligned) return 'That range doesn\'t start on a boundary. Did you mean ' + c.text + '?';
    if (c.bits < 8 || c.bits > 29) return 'Use a size between /8 and /29.';
    if (overlap(c, cidr(S.onprem.lan))) return c.text + ' overlaps the office network ' + S.onprem.lan + '. Overlapping networks can\'t be connected.';
    const clash = S.az.vnets.find((v) => v.name !== except && v.space.some((x) => overlap(c, cidr(x))));
    if (clash) return c.text + ' overlaps ' + clash.name + ' (' + clash.space.join(', ') + ').';
    return null;
  }
  function checkSubnet(v, name, c) {
    if (!name) return 'Give the subnet a name.';
    if (!c) return 'Enter a range like 10.100.1.0/24.';
    if (!c.aligned) return 'That range doesn\'t start on a boundary. Did you mean ' + c.text + '?';
    if (!v.space.some((x) => within(c, cidr(x)))) return c.text + ' is outside the network\'s address space (' + v.space.join(', ') + ').';
    if (v.subnets.some((s) => s.name === name)) return 'A subnet with this name already exists.';
    const cl = v.subnets.find((s) => overlap(c, cidr(s.prefix)));
    if (cl) return c.text + ' overlaps subnet ' + cl.name + ' (' + cl.prefix + ').';
    if (name === 'AzureFirewallSubnet' && c.bits > 26) return 'AzureFirewallSubnet must be /26 or bigger (64+ addresses).';
    if (name === 'GatewaySubnet' && c.bits > 29) return 'GatewaySubnet must be /29 or bigger; /27 is recommended.';
    if (/^(azurefirewallsubnet|gatewaysubnet)$/i.test(name) && !['AzureFirewallSubnet', 'GatewaySubnet'].includes(name)) return 'Spell it exactly: AzureFirewallSubnet or GatewaySubnet (Azure is strict about these names).';
    return null;
  }

  const KIT = {
    render(S) {
      const a = S.az;
      S.seen['az:' + a.page] = true;
      let group = null;
      const nav = NAV.map(([g, id, label]) => { let h = ''; if (g && g !== group) { h += '<div class="ng">' + esc(g) + '</div>'; group = g; } return h + '<button class="ni ' + (a.page === id ? 'on' : '') + (g ? ' sub' : '') + '" data-act="az.page" data-arg="' + id + '" data-h="nav-' + id + '">' + esc(label) + '</button>'; }).join('');
      return '<div class="k-top az"><span class="kt">Cloud Portal <span class="kmod">modelled on the Azure portal</span></span><span class="ksearch">Search resources, services and docs</span><span class="ku">admin@contoso-demo.com</span></div>' +
        '<div class="k-body"><nav class="k-nav" aria-label="Portal navigation">' + nav + '</nav><section class="k-main">' + pageHTML(S) + '</section></div>' + panelHTML(S);
    },
    actions: {
      page(S, p) { S.az.page = p; S.az.sel = null; S.az.panel = null; },
      open(S, n) { S.az.sel = n; },
      close(S) { S.az.panel = null; },
      panel(S, k) { const [kind, name] = k.split(':'); S.az.panel = { kind, name }; },
      mkRg(S, a, fd, E) {
        const n = (fd.name || '').trim();
        if (!/^[A-Za-z0-9._()-]{1,90}$/.test(n)) return fail(S, 'Use letters, numbers, dots, dashes and underscores.');
        if (S.az.rgs.some((r) => r.name === n)) return fail(S, 'That name is taken.');
        S.az.rgs.push({ name: n, region: fd.region }); S.az.panel = null; E.toast('Resource group ' + n + ' created.');
      },
      mkVnet(S, a, fd, E) {
        if (!needRg(S, fd)) return;
        const n = (fd.name || '').trim(), c = cidr(fd.space);
        if (!n) return fail(S, 'Give the network a name.');
        if (vnet(S, n)) return fail(S, 'That name is taken.');
        const e1 = checkSpace(S, c); if (e1) return fail(S, e1);
        const v = { name: n, rg: fd.rg, region: fd.region, space: [c.text], subnets: [], peerings: [] };
        const sc = cidr(fd.sprefix), e2 = checkSubnet(v, (fd.sname || '').trim(), sc); if (e2) return fail(S, 'Subnet: ' + e2);
        v.subnets.push({ name: fd.sname.trim(), prefix: sc.text, rt: null });
        S.az.vnets.push(v); S.az.panel = null; E.toast('Virtual network ' + n + ' created.');
      },
      mkSubnet(S, a, fd, E) {
        const v = vnet(S, S.az.sel), c = cidr(fd.prefix), n = (fd.name || '').trim();
        const e = checkSubnet(v, n, c); if (e) return fail(S, e);
        v.subnets.push({ name: n, prefix: c.text, rt: null }); S.az.panel = null; E.toast('Subnet ' + n + ' added.');
      },
      mkPeer(S, a, fd, E) {
        const v = vnet(S, S.az.sel), rv = vnet(S, fd.remote);
        if (!rv) return fail(S, 'Choose the remote network.');
        if (v.peerings.some((p) => p.remote === rv.name)) return fail(S, 'There is already a peering to ' + rv.name + '.');
        if (fd.useRemote && !S.az.vgws.some((g) => g.vnet === rv.name && g.ready)) return fail(S, 'Can\'t use remote gateways: ' + rv.name + ' has no VPN gateway (yet).');
        if (fd.useRemote && S.az.vgws.some((g) => g.vnet === v.name)) return fail(S, v.name + ' has its own gateway, so it can\'t use a remote one.');
        if (fd.transit && !S.az.vgws.some((g) => g.vnet === v.name)) return fail(S, 'Gateway transit needs a gateway in ' + v.name + '.');
        v.peerings.push({ name: (fd.name || '').trim() || v.name + '-to-' + rv.name, remote: rv.name, transit: !!fd.transit, useRemote: !!fd.useRemote });
        S.az.panel = null; E.toast('Peering added. ' + (rv.peerings.some((q) => q.remote === v.name) ? 'Both sides done: connected.' : 'Now add the matching peering on ' + rv.name + '.'));
      },
      mkFw(S, a, fd, E) {
        if (!needRg(S, fd)) return;
        const v = vnet(S, fd.vnet); const sn = v && v.subnets.find((s) => s.name === 'AzureFirewallSubnet');
        if (!sn) return fail(S, 'The firewall needs a virtual network with a subnet named exactly AzureFirewallSubnet.');
        const pn = (fd.policy || '').trim() || 'fwpol-hub';
        if (!pol(S, pn)) S.az.pols.push({ name: pn, cols: [] });
        const ip = n2ip(cidr(sn.prefix).start + 4);
        S.az.fw = { name: (fd.name || 'fw-hub').trim(), rg: fd.rg, tier: fd.tier, vnet: v.name, policy: pn, ip: null, pub: null, ready: false };
        S.az.panel = null; S.az.page = 'fws';
        E.runJob({ label: 'Deploying Azure Firewall ' + S.az.fw.name + '…', ms: 6000, min: 15, done() { Object.assign(S.az.fw, { ready: true, ip, pub: '20.86.141.27' }); E.toast('Firewall deployed. Private IP ' + ip + '.'); } });
      },
      mkCol(S, a, fd, E) {
        const p = pol(S, S.az.sel), prio = parseInt(fd.prio, 10), n = (fd.name || '').trim();
        if (!n || !(fd.rname || '').trim()) return fail(S, 'Name the collection and the rule.');
        if (!(prio >= 100 && prio <= 65000)) return fail(S, 'Priority must be between 100 and 65000.');
        if (p.cols.some((c) => c.prio === prio)) return fail(S, 'Another collection already uses priority ' + prio + '.');
        const src = (fd.src || '').trim(); if (src !== '*' && !cidr(src)) return fail(S, 'Source must be a range like 10.101.0.0/16, or *.');
        const r = { name: fd.rname.trim(), src: src === '*' ? '*' : cidr(src).text };
        if (fd.type === 'Network') {
          const d = (fd.dest || '').trim(); if (d !== '*' && !cidr(d)) return fail(S, 'Destination must be a range like 10.10.0.0/16, or *.');
          if (!(fd.ports || '').trim()) return fail(S, 'Enter the destination ports (or *).');
          Object.assign(r, { dest: d === '*' ? '*' : cidr(d).text, ports: fd.ports.replace(/\s/g, '') });
        } else {
          if (!(fd.fqdns || '').trim()) return fail(S, 'Enter at least one website name, e.g. *.windowsupdate.com.');
          r.fqdns = fd.fqdns.trim();
        }
        p.cols.push({ name: n, type: fd.type, prio, action: fd.action, rules: [r] });
        S.az.panel = null; E.toast('Rule collection ' + n + ' added.');
      },
      delCol(S, n, fd, E) { const p = pol(S, S.az.sel); p.cols = p.cols.filter((c) => c.name !== n); E.toast('Rule collection ' + n + ' deleted.'); },
      mkRt(S, a, fd, E) {
        if (!needRg(S, fd)) return;
        const n = (fd.name || '').trim(); if (!n) return fail(S, 'Give it a name.');
        if (rt(S, n)) return fail(S, 'That name is taken.');
        S.az.rts.push({ name: n, rg: fd.rg, propagate: fd.propagate === 'yes', routes: [] }); S.az.panel = null; E.toast('Route table ' + n + ' created.');
      },
      togglePropagate(S) { const r = rt(S, S.az.sel); r.propagate = !r.propagate; },
      mkRoute(S, a, fd, E) {
        const r = rt(S, S.az.sel), c = cidr(fd.prefix), n = (fd.name || '').trim();
        if (!n) return fail(S, 'Name the route.');
        if (!c || !c.aligned) return fail(S, 'Destination must be a range such as 0.0.0.0/0 or 10.10.0.0/16.');
        if (r.routes.some((x) => x.prefix === c.text)) return fail(S, 'There is already a route for ' + c.text + '.');
        if (fd.hop === 'VirtualAppliance' && ip2n(fd.ip) === null) return fail(S, 'Enter the next hop IP: the firewall\'s private IP.');
        r.routes.push({ name: n, prefix: c.text, hop: fd.hop, ip: fd.hop === 'VirtualAppliance' ? fd.ip.trim() : '' }); S.az.panel = null; E.toast('Route ' + n + ' added.');
      },
      delRoute(S, n) { const r = rt(S, S.az.sel); r.routes = r.routes.filter((x) => x.name !== n); },
      assoc(S, a, fd, E) {
        const [vn, sn] = String(fd.sub || '').split('/'); const v = vnet(S, vn); const s = v && v.subnets.find((x) => x.name === sn);
        if (!s) return fail(S, 'Choose a subnet.');
        s.rt = S.az.sel; S.az.panel = null; E.toast(S.az.sel + ' attached to ' + vn + '/' + sn + '.');
      },
      mkVgw(S, a, fd, E) {
        if (!needRg(S, fd)) return;
        if (fd.gtype !== 'VPN') return fail(S, 'A site-to-site tunnel needs gateway type VPN.');
        const v = vnet(S, fd.vnet); if (!v || !v.subnets.some((s) => s.name === 'GatewaySubnet')) return fail(S, 'The gateway needs a virtual network with a subnet named exactly GatewaySubnet.');
        if (S.az.vgws.some((g) => g.vnet === v.name)) return fail(S, v.name + ' already has a gateway.');
        const g = { name: (fd.name || 'vgw-hub').trim(), rg: fd.rg, vnet: v.name, vpnType: fd.vpnType, sku: fd.sku, ready: false };
        S.az.vgws.push(g); S.az.panel = null;
        E.runJob({ label: 'Deploying VPN gateway ' + g.name + ' (this really takes 30–45 minutes)…', ms: 9000, min: 40, done() { g.ready = true; E.toast('VPN gateway ' + g.name + ' deployed.'); } });
      },
      mkLgw(S, a, fd, E) {
        if (!needRg(S, fd)) return;
        const n = (fd.name || '').trim(); if (!n) return fail(S, 'Give it a name.');
        if (ip2n(fd.ip) === null) return fail(S, 'Enter the office firewall\'s public IP, e.g. 198.51.100.20.');
        const pf = String(fd.prefixes || '').split(',').map((x) => cidr(x)).filter(Boolean);
        if (!pf.length) return fail(S, 'Enter at least one office range, e.g. 10.10.0.0/16.');
        S.az.lgws.push({ name: n, rg: fd.rg, ip: fd.ip.trim(), prefixes: pf.map((x) => x.text) }); S.az.panel = null; E.toast('Local network gateway ' + n + ' created.');
      },
      editLgw(S, n, fd, E) {
        const l = S.az.lgws.find((x) => x.name === n);
        if (ip2n(fd.ip) === null) return fail(S, 'Enter a valid public IP.');
        const pf = String(fd.prefixes || '').split(',').map((x) => cidr(x)).filter(Boolean);
        if (!pf.length) return fail(S, 'Enter at least one range.');
        l.ip = fd.ip.trim(); l.prefixes = pf.map((x) => x.text); S.az.panel = null; E.toast(n + ' updated.');
      },
      mkConn(S, a, fd, E) {
        if (fd.ctype !== 'Site-to-site (IPsec)') return fail(S, 'An office VPN is a Site-to-site (IPsec) connection.');
        if (!S.az.vgws.some((g) => g.name === fd.vgw && g.ready)) return fail(S, 'Wait for the VPN gateway to finish deploying.');
        if (!S.az.lgws.some((l) => l.name === fd.lgw)) return fail(S, 'Create the local network gateway first.');
        if (!(fd.key || '').trim()) return fail(S, 'Enter the shared key from the brief.');
        if (fd.ike !== 'IKEv2') return fail(S, 'The office firewall is set up for IKEv2 (see the brief).');
        const c = { name: (fd.name || 'cn-office').trim(), vgw: fd.vgw, lgw: fd.lgw, key: fd.key.trim() };
        S.az.conns.push(c); S.az.panel = null;
        E.runJob({ label: 'Creating connection ' + c.name + '…', ms: 3000, min: 5, done() { const st = connStatus(S, c); E.toast(st.ok ? 'Connected!' : 'Connection created, but it is not connecting. Try Network Watcher › VPN troubleshoot.', st.ok ? 'info' : 'warn'); } });
      },
      editConn(S, n, fd, E) { const c = S.az.conns.find((x) => x.name === n); c.key = (fd.key || '').trim(); S.az.panel = null; const st = connStatus(S, c); E.toast(st.ok ? 'Connected!' : 'Still not connected.', st.ok ? 'info' : 'warn'); },
      test(S, a, fd, E) {
        const dest = (fd.dest || '').trim(), port = (fd.port || '').trim();
        if (!dest || !port) return E.toast('Enter a destination and a port.', 'warn');
        const r = testPath(S, dest, port);
        S.az.test = { dest, port, r };
        (S.az.tests = S.az.tests || []).push({ dest: dest.toLowerCase(), port, ok: r.ok, viaFw: r.viaFw });
        S.clock += 2;
      },
      routes(S) { S.az.showRoutes = true; S.seen['az:routes'] = true; },
      vpnDiag(S, a, fd, E) {
        const c = S.az.conns.find((x) => x.name === fd.conn); if (!c) return;
        S.az.vpnDiag = Object.assign({ name: c.name }, connStatus(S, c)); S.flags.vpnDiag = true;
        E.runJob({ label: 'Running VPN troubleshoot (captures logs from the gateway)…', ms: 2500, min: 5 });
      }
    }
  };
  Object.keys(KIT.actions).forEach((n) => {
    const fn = KIT.actions[n];
    KIT.actions[n] = function (S, a, fd) { if (S.az.panel && !['panel', 'close', 'page'].includes(n)) S.az.panel.fd = fd; return fn.apply(this, arguments); };
  });
  E.kits.az = KIT;
})();
