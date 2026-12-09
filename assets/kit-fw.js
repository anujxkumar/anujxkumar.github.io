/* Firewall cutover kits: old firewall (read-only, SonicOS-style), cloud-managed firewall (Meraki-style) and a test bench. */
(function () {
  'use strict';
  const real = (t) => '<div class="real"><b>In the real product:</b> ' + t + '</div>';
  const tbl = (head, rows) => '<table class="tbl"><thead><tr>' + head.map((h) => '<th>' + h + '</th>').join('') + '</tr></thead><tbody>' + (rows.join('') || '<tr><td colspan="' + head.length + '" class="muted">None yet.</td></tr>') + '</tbody></table>';
  const td = (v, m) => '<td' + (m ? ' class="mono"' : '') + '>' + esc(v) + '</td>';
  const fld = (l, n, v, h, x) => '<label class="fl">' + l + '<input class="in" name="' + n + '" value="' + esc(v || '') + '"' + (h ? ' data-h="' + h + '"' : '') + ' ' + (x || '') + '></label>';
  const sel = (l, n, opts, cur, h) => '<label class="fl">' + l + '<select class="in" name="' + n + '"' + (h ? ' data-h="' + h + '"' : '') + '>' + opts.map((o) => '<option ' + (o === cur ? 'selected' : '') + '>' + esc(o) + '</option>').join('') + '</select></label>';
  const nav = (ns, items, cur) => items.map(([g, id, l]) => (g ? '<div class="ng">' + esc(g) + '</div>' : '') + '<button class="ni ' + (cur === id ? 'on' : '') + '" data-act="' + ns + '.page" data-arg="' + id + '" data-h="' + ns + '-nav-' + id + '">' + esc(l) + '</button>').join('');

  /* ---------- Old firewall (read-only) ---------- */
  const OLDNAV = [['Network', 'ifs', 'Interfaces'], ['', 'objs', 'Address objects'], ['', 'nat', 'NAT policies'], ['Policy', 'rules', 'Access rules'], ['VPN', 'vpn', 'Site-to-site VPN'], ['Device', 'export', 'Export settings']];
  E.kits.old = {
    render(S) {
      const o = S.old, p = S.oldPage;
      S.seen['old:' + p] = true;
      let m = '';
      if (p === 'ifs') m = '<h3 class="ph">Interfaces</h3>' + real('SonicOS › Network › System › Interfaces') + tbl(['Name', 'Zone', 'IP address', 'Subnet mask', 'Gateway', 'Comment'], o.ifs.map((i) => '<tr>' + td(i.name) + td(i.zone) + td(i.ip, 1) + td(i.mask, 1) + td(i.gw || '', 1) + td(i.note) + '</tr>')) + '<p class="note">X1 faces the internet (WAN). X0 is the office LAN. X0:V20 is a <b>VLAN</b>: a separate network on the same cable, here for guests.</p>';
      if (p === 'objs') m = '<h3 class="ph">Address objects</h3>' + real('SonicOS › Objects › Match Objects › Addresses') + tbl(['Name', 'Type', 'Address'], o.objs.map((x) => '<tr>' + td(x.name) + td(x.type) + td(x.addr, 1) + '</tr>')) + '<p class="note">Objects are nicknames for addresses, so rules can say "Mail-Server" instead of an IP.</p>';
      if (p === 'nat') m = '<h3 class="ph">NAT policies</h3>' + real('SonicOS › Policy › Rules and Policies › NAT Rules') + tbl(['#', 'Original source', 'Original destination', 'Translated destination', 'Service', 'Comment'], o.nat.map((x, i) => '<tr>' + td(i + 1) + td(x.src) + td(x.dst, 1) + td(x.tdst) + td(x.svc) + td(x.note) + '</tr>')) + '<p class="note"><b>NAT</b> swaps addresses at the border. An inbound NAT (port forward) sends visitors from the internet on one port to one inside server.</p>';
      if (p === 'rules') m = '<h3 class="ph">Access rules</h3>' + real('SonicOS › Policy › Rules and Policies › Access Rules') + tbl(['From', 'To', 'Source', 'Destination', 'Service', 'Action', 'Comment'], o.rules.map((x) => '<tr>' + td(x.from) + td(x.to) + td(x.src) + td(x.dst) + td(x.svc) + '<td>' + (x.action === 'Allow' ? '<span class="pill ok">Allow</span>' : '<span class="pill bad">Deny</span>') + '</td>' + td(x.note) + '</tr>'));
      if (p === 'vpn') m = '<h3 class="ph">Site-to-site VPN</h3>' + real('SonicOS › Network › IPSec VPN › Rules and Settings') + tbl(['Name', 'Peer IP', 'Remote networks', 'Local networks', 'Phase 1', 'Phase 2', 'Key'], o.vpn.map((x) => '<tr>' + td(x.name) + td(x.peer, 1) + td(x.remote, 1) + td(x.local, 1) + td(x.p1) + td(x.p2) + td('(shown in the brief)') + '</tr>')) + '<p class="note">Both ends of a tunnel must agree on the Phase 1 and Phase 2 settings exactly, like two people agreeing which language to speak.</p>';
      if (p === 'export') m = '<h3 class="ph">Export settings</h3>' + real('SonicOS › Device › Settings › Firmware and Settings › Export Configuration') + '<p>Before you touch anything, keep a copy of the old configuration. It\'s your reference during the build and your way back if the cutover goes wrong.</p><button class="btn pri" data-act="old.export" data-h="old-export">Export configuration (.exp)</button>' + (S.flags.exported ? ' <span class="pill ok">Saved: old-firewall-2026-12.exp</span>' : '');
      return '<div class="k-top old"><span class="kt">Old firewall · HQ-FW01 <span class="kmod">modelled on SonicWall SonicOS (read-only here)</span></span><span class="ku">Firmware 7.0 · going away</span></div><div class="k-body"><nav class="k-nav">' + nav('old', OLDNAV, p) + '</nav><section class="k-main">' + m + '</section></div>';
    },
    actions: { page(S, p) { S.oldPage = p; }, export(S, a, fd, E) { S.flags.exported = true; E.toast('Configuration exported (simulated).'); } }
  };

  /* ---------- New cloud-managed firewall ---------- */
  const MXNAV = [['Organization', 'inv', 'Inventory'], ['Security & SD-WAN', 'uplink', 'Appliance status (uplink)'], ['', 'vlans', 'Addressing & VLANs'], ['', 'fw', 'Firewall'], ['', 'fwd', 'Port forwarding'], ['', 'vpn', 'Site-to-site VPN']];
  function mxPage(S) {
    const x = S.mx, p = S.mxPage;
    if (p !== 'inv' && !x.claimed) return '<p class="muted">Claim the new firewall into the organisation first (Organization › Inventory).</p>';
    switch (p) {
      case 'inv':
        return '<h3 class="ph">Inventory</h3>' + real('dashboard.meraki.com › Organization › Inventory › Claim') + (x.claimed ? tbl(['Model', 'Serial', 'Network', 'Status'], ['<tr>' + td('MX68') + td(x.serial, 1) + td('Contoso HQ') + '<td><span class="pill ' + (S.cut ? 'ok' : 'warn') + '">' + (S.cut ? 'Online' : 'Not connected yet') + '</span></td></tr>']) :
          '<form class="box form"><p class="note">A cloud-managed firewall is set up from the web dashboard before it\'s even plugged in. You "claim" it with the serial number on its box.</p>' + fld('Serial number', 'serial', '', 'mx-serial', 'placeholder="Q2XX-XXXX-XXXX"') + fld('Add to network (new)', 'net', 'Contoso HQ', 'mx-net') + '<div class="row"><button class="btn pri" data-act="mx.claim" data-h="mx-claim">Claim and add</button></div></form>');
      case 'uplink':
        return '<h3 class="ph">Uplink (internet) settings</h3>' + real('Security & SD-WAN › Appliance status › Uplink › Configure') + '<form class="box form">' + sel('Addressing', 'mode', ['Static', 'DHCP'], x.wan.mode || 'DHCP', 'mx-mode') + fld('IP address', 'ip', x.wan.ip, 'mx-ip') + fld('Subnet mask', 'mask', x.wan.mask, 'mx-mask') + fld('Default gateway', 'gw', x.wan.gw, 'mx-gw') + fld('DNS servers', 'dns', x.wan.dns || '1.1.1.1, 8.8.8.8') + '<div class="row"><button class="btn pri" data-act="mx.wan" data-h="mx-wan">Save</button></div></form><p class="note">Copy these from the old firewall\'s WAN interface (X1). The new box takes over the same public IP.</p>';
      case 'vlans':
        return '<h3 class="ph">Addressing & VLANs</h3>' + real('Security & SD-WAN › Addressing & VLANs (and DHCP)') + tbl(['VLAN ID', 'Name', 'Subnet', 'Appliance IP', 'DHCP', ''], x.vlans.map((v) => '<tr>' + td(v.id) + td(v.name) + td(v.subnet, 1) + td(v.ip, 1) + td(v.dhcp ? 'On' : 'Off') + '<td><button class="btn link danger" data-act="mx.delVlan" data-arg="' + v.id + '">Delete</button></td></tr>')) +
          '<form class="box row wrap">' + fld('VLAN ID', 'id', '', 'mx-vid', 'type="number"') + fld('Name', 'name', '', 'mx-vname') + fld('Subnet (CIDR)', 'subnet', '', 'mx-vsub') + fld('Appliance IP', 'ip', '', 'mx-vip') + '<label class="chk"><input type="checkbox" name="dhcp" value="1" checked> DHCP on</label><button class="btn pri" data-act="mx.addVlan" data-h="mx-vadd">Add VLAN</button></form>' +
          '<p class="note">The <b>appliance IP</b> is the firewall\'s own address on that network: what every PC uses as its "default gateway". Keep it the same as before (192.168.x.1), so nothing in the office needs changing.</p>';
      case 'fw':
        return '<h3 class="ph">Layer 3 firewall rules (outbound)</h3>' + real('Security & SD-WAN › Firewall › Outbound rules') + tbl(['#', 'Policy', 'Protocol', 'Source', 'Destination', 'Port', 'Comment', ''], x.rules.map((r, i) => '<tr>' + td(i + 1) + '<td>' + (r.policy === 'Allow' ? '<span class="pill ok">Allow</span>' : '<span class="pill bad">Deny</span>') + '</td>' + td(r.proto) + td(r.src, 1) + td(r.dst, 1) + td(r.port) + td(r.note) + '<td><button class="btn link danger" data-act="mx.delRule" data-arg="' + i + '">Delete</button></td></tr>').concat(['<tr>' + td('') + '<td><span class="pill ok">Allow</span></td>' + td('Any') + td('Any', 1) + td('Any', 1) + td('Any') + td('Default rule') + '<td></td></tr>'])) +
          '<form class="box row wrap">' + sel('Policy', 'policy', ['Deny', 'Allow'], 'Deny', 'mx-rpol') + sel('Protocol', 'proto', ['Any', 'TCP', 'UDP', 'ICMP'], 'Any') + fld('Source (CIDR)', 'src', '', 'mx-rsrc') + fld('Destination (CIDR or Any)', 'dst', '', 'mx-rdst') + fld('Port', 'port', 'Any') + fld('Comment', 'note', '') + '<button class="btn pri" data-act="mx.addRule" data-h="mx-radd">Add rule</button></form>' +
          '<p class="note">Rules are checked top to bottom; the first match wins. On this kind of firewall the last line, <b>allow everything outbound</b>, is built in, so you only add what to block.</p>';
      case 'fwd':
        return '<h3 class="ph">Port forwarding</h3>' + real('Security & SD-WAN › Firewall › Forwarding rules › Port forwarding') + tbl(['Description', 'Uplink', 'Protocol', 'Public port', 'LAN IP', 'Local port', 'Allowed remote IPs'], x.fwd.map((f) => '<tr>' + td(f.desc) + td('Internet 1') + td(f.proto) + td(f.pub) + td(f.lan, 1) + td(f.local) + td(f.allowed) + '</tr>')) +
          '<form class="box row wrap">' + fld('Description', 'desc', '', 'mx-fdesc') + sel('Protocol', 'proto', ['TCP', 'UDP'], 'TCP') + fld('Public port', 'pub', '', 'mx-fpub') + fld('LAN IP', 'lan', '', 'mx-flan') + fld('Local port', 'local', '', 'mx-flocal') + fld('Allowed remote IPs', 'allowed', 'Any') + '<button class="btn pri" data-act="mx.addFwd" data-h="mx-fadd">Add</button></form>';
      case 'vpn': {
        const v = x.vpn;
        return '<h3 class="ph">Site-to-site VPN</h3>' + real('Security & SD-WAN › Site-to-site VPN › Non-Meraki VPN peers') + '<form class="box form"><b>Local networks in the VPN</b>' + (x.vlans.length ? x.vlans.map((l) => '<label class="chk"><input type="checkbox" name="inVpn" value="' + l.id + '" ' + ((v.local || []).includes(String(l.id)) ? 'checked' : '') + ' data-h="mx-vpn-local-' + l.id + '"> VLAN ' + l.id + ' ' + esc(l.name) + ' (' + esc(l.subnet) + ')</label>').join('') : '<p class="muted">Add VLANs first.</p>') +
          '<b style="margin-top:10px">Branch peer (non-Meraki)</b>' + fld('Name', 'name', v.name || 'Branch-Office', 'mx-pname') + fld('Peer public IP', 'peer', v.peer, 'mx-ppeer') + fld('Remote subnets', 'remote', v.remote, 'mx-premote') + fld('Shared secret', 'psk', v.psk, 'mx-ppsk') +
          sel('IPsec policy', 'preset', ['Default', 'Custom: AES256 / SHA256 / DH group 14', 'Custom: AES128 / SHA1 / DH group 2'], v.preset || 'Default', 'mx-preset') + '<p class="note">Pick what matches the other end. The old firewall\'s VPN page shows what the branch uses.</p><div class="row"><button class="btn pri" data-act="mx.vpn" data-h="mx-pvpn">Save</button></div></form>';
      }
    }
    return '';
  }
  E.kits.mx = {
    render(S) {
      S.seen['mx:' + S.mxPage] = true;
      return '<div class="k-top mx"><span class="kt">Cloud Dashboard <span class="kmod">modelled on the Cisco Meraki dashboard</span></span><span class="ku">Network: Contoso HQ</span></div><div class="k-body"><nav class="k-nav">' + nav('mx', MXNAV, S.mxPage) + '</nav><section class="k-main">' + mxPage(S) + '</section></div>';
    },
    actions: {
      page(S, p) { S.mxPage = p; },
      claim(S, a, fd, E) { if ((fd.serial || '').trim().toUpperCase() !== S.mx.serial) return E.toast('Serial not found. Copy it from the box label in the brief.', 'warn'); S.mx.claimed = true; E.toast('MX claimed into Contoso HQ.'); },
      wan(S, a, fd, E) { Object.assign(S.mx.wan, { mode: fd.mode, ip: (fd.ip || '').trim(), mask: (fd.mask || '').trim(), gw: (fd.gw || '').trim(), dns: fd.dns }); E.toast('Uplink saved. It applies when the box is plugged in.'); },
      addVlan(S, a, fd, E) {
        const id = parseInt(fd.id, 10), c = NET.cidr(fd.subnet);
        if (!(id >= 1 && id <= 4094)) return E.toast('VLAN ID must be 1–4094.', 'warn');
        if (!c || !c.aligned) return E.toast('Subnet must be like 192.168.10.0/24.', 'warn');
        if (!NET.ipIn((fd.ip || '').trim(), c.text)) return E.toast('The appliance IP must be inside the subnet.', 'warn');
        if (S.mx.vlans.some((v) => v.id === id || NET.overlap(NET.cidr(v.subnet), c))) return E.toast('That VLAN ID or subnet is already used.', 'warn');
        S.mx.vlans.push({ id, name: (fd.name || '').trim() || 'VLAN ' + id, subnet: c.text, ip: fd.ip.trim(), dhcp: !!fd.dhcp });
        S.mx.vlans.sort((p, q) => p.id - q.id); E.toast('VLAN ' + id + ' added.');
      },
      delVlan(S, id) { S.mx.vlans = S.mx.vlans.filter((v) => v.id !== +id); },
      addRule(S, a, fd, E) {
        const src = (fd.src || '').trim(), dst = (fd.dst || '').trim();
        if (!NET.cidr(src)) return E.toast('Source must be a range like 192.168.20.0/24.', 'warn');
        if (dst.toLowerCase() !== 'any' && !NET.cidr(dst)) return E.toast('Destination must be a range or Any.', 'warn');
        S.mx.rules.push({ policy: fd.policy, proto: fd.proto, src: NET.cidr(src).text, dst: dst.toLowerCase() === 'any' ? 'Any' : NET.cidr(dst).text, port: fd.port || 'Any', note: fd.note || '' }); E.toast('Rule added.');
      },
      delRule(S, i) { S.mx.rules.splice(+i, 1); },
      addFwd(S, a, fd, E) {
        if (!fd.pub || !fd.local || NET.ip2n(fd.lan) === null) return E.toast('Fill in public port, LAN IP and local port.', 'warn');
        S.mx.fwd.push({ desc: fd.desc || 'Forward', proto: fd.proto, pub: String(fd.pub).trim(), lan: fd.lan.trim(), local: String(fd.local).trim(), allowed: fd.allowed || 'Any' }); E.toast('Port forward added.');
      },
      vpn(S, a, fd, E, form) {
        S.mx.vpn = { name: fd.name, peer: (fd.peer || '').trim(), remote: (fd.remote || '').trim(), psk: (fd.psk || '').trim(), preset: fd.preset, local: new FormData(form).getAll('inVpn') };
        E.toast('VPN settings saved.');
      }
    }
  };

  /* ---------- Test bench ---------- */
  E.kits.bench = {
    render(S) {
      const rows = S.testsDef.map((t) => { const r = S.results[t.id]; return '<tr><td><b>' + esc(t.name) + '</b><div class="small muted">' + esc(t.how) + '</div></td><td>' + (r ? '<span class="pill ' + (r.ok ? 'ok' : 'bad') + '">' + (r.ok ? 'Pass' : 'Fail') + '</span><div class="small">' + esc(r.why) + '</div>' : '—') + '</td><td><button class="btn" data-act="bench.run" data-arg="' + t.id + '" data-h="bt-' + t.id + '"' + (S.cut ? '' : ' disabled') + '>Run</button></td></tr>'; }).join('');
      return '<div class="k-top bench"><span class="kt">Cutover desk</span><span class="ku">Saturday 18:00 maintenance window</span></div><div class="k-body"><section class="k-main wide">' +
        '<h3 class="ph">Swap the boxes</h3><div class="box">' + (S.cut ? '<div class="okbox">New firewall is cabled in: WAN to the ISP modem, LAN to the core switch. The old one is unplugged but kept on the shelf.</div>' :
          '<p>When the new firewall is fully configured, move the two cables from the old box to the new one. The office has no internet for a few minutes.</p><button class="btn pri" data-act="bench.cut" data-h="bt-cut">Swap the cables now</button>') + '</div>' +
        (S.flags.arp && !S.flags.arpFixed ? '<div class="box"><b>The ISP router still remembers the old firewall</b><p class="note">Every network card has a hardware address (MAC). The ISP\'s router saved the old box\'s MAC for this public IP and keeps sending traffic to it. Ask them to clear it (or power-cycle their modem).</p><button class="btn" data-act="bench.isp" data-h="bt-isp">Call the ISP: clear the ARP cache</button></div>' : '') +
        '<h3 class="ph">Tests</h3><table class="tbl"><thead><tr><th>Test</th><th>Result</th><th></th></tr></thead><tbody>' + rows + '</tbody></table>' +
        (S.cut ? '<div class="row"><button class="btn" data-act="bench.rollback" data-h="bt-roll">Roll back (put the old firewall back)</button></div>' : '') + '</section></div>';
    },
    actions: {
      cut(S, a, fd, E) { E.runJob({ label: 'Moving cables and waiting for the new firewall to come online…', ms: 3000, min: 10, done() { S.cut = true; if (S.breakIt && !S.flags.arp) { S.flags.arp = true; } E.toast('New firewall online in the dashboard.'); } }); },
      isp(S, a, fd, E) { E.runJob({ label: 'On the phone with the ISP…', ms: 2500, min: 20, done() { S.flags.arpFixed = true; E.toast('ISP cleared the ARP entry. Run the tests again.'); } }); },
      rollback(S, a, fd, E) { S.cut = false; S.results = {}; E.toast('Old firewall back in place. Fix the config, then swap again.'); },
      run(S, id) { const t = S.testsDef.find((x) => x.id === id); S.results[id] = t.run(S); S.clock += 2; }
    }
  };
})();
