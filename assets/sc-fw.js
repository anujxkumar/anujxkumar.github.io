/* Scenario: replace an office firewall (SonicWall-style) with a cloud-managed one (Meraki-style). Fictional company. */
(function () {
  'use strict';
  const GUIDE = 'https://github.com/anujxkumar/sonicwall-to-meraki-mx-migration';
  const PSK = 'Branch-Demo-2026', SERIAL = 'Q2XX-DEMO-0001';
  const PRESET = 'Custom: AES256 / SHA256 / DH group 14';

  const wanOk = (S) => { const w = S.mx.wan; return w.mode === 'Static' && w.ip === '203.0.113.10' && w.mask === '255.255.255.248' && w.gw === '203.0.113.9'; };
  const vlanFor = (S, ip) => S.mx.vlans.find((v) => NET.ipIn(ip, v.subnet));
  const lanOk = (S, ip, gw) => { const v = vlanFor(S, ip); return !!v && v.ip === gw && v.dhcp; };
  const arpBad = (S) => S.flags.arp && !S.flags.arpFixed;

  function init() {
    return {
      oldPage: 'ifs', mxPage: 'inv', cut: false, results: {},
      old: {
        ifs: [{ name: 'X1', zone: 'WAN', ip: '203.0.113.10', mask: '255.255.255.248', gw: '203.0.113.9', note: 'ISP fibre' }, { name: 'X0', zone: 'LAN', ip: '192.168.10.1', mask: '255.255.255.0', note: 'Office network' }, { name: 'X0:V20', zone: 'GUEST', ip: '192.168.20.1', mask: '255.255.255.0', note: 'Guest Wi-Fi (VLAN 20)' }],
        objs: [{ name: 'Mail-Server', type: 'Host', addr: '192.168.10.20' }, { name: 'Guest-Net', type: 'Network', addr: '192.168.20.0/24' }, { name: 'Branch-Net', type: 'Network', addr: '10.50.0.0/24' }, { name: 'WAN-Public-IP', type: 'Host', addr: '203.0.113.10' }],
        nat: [{ src: 'Any', dst: '203.0.113.10', tdst: 'Mail-Server', svc: 'HTTPS (443)', note: 'Webmail from the internet' }],
        rules: [{ from: 'GUEST', to: 'LAN', src: 'Guest-Net', dst: 'LAN Subnets', svc: 'Any', action: 'Deny', note: 'Guests can\'t see office PCs' }, { from: 'LAN', to: 'WAN', src: 'Any', dst: 'Any', svc: 'Any', action: 'Allow', note: 'Office internet' }, { from: 'GUEST', to: 'WAN', src: 'Guest-Net', dst: 'Any', svc: 'Any', action: 'Allow', note: 'Guest internet' }, { from: 'WAN', to: 'LAN', src: 'Any', dst: 'Mail-Server', svc: 'HTTPS (443)', action: 'Allow', note: 'Webmail' }],
        vpn: [{ name: 'Branch-Office', peer: '198.51.100.40', remote: '10.50.0.0/24', local: '192.168.10.0/24', p1: 'IKEv2 · AES-256 · SHA-256 · DH group 14', p2: 'ESP AES-256 · SHA-256 · PFS 14' }]
      },
      mx: { serial: SERIAL, claimed: false, wan: {}, vlans: [], rules: [], fwd: [], vpn: {} },
      testsDef: [
        { id: 'net', name: 'Office PC (192.168.10.50) opens a website', how: 'DHCP gives it an address, the firewall is its gateway, out to the internet.', run(S) {
          if (!lanOk(S, '192.168.10.50', '192.168.10.1')) return { ok: false, why: 'The PC got no address or a wrong gateway. Check VLAN 10: 192.168.10.0/24, appliance IP 192.168.10.1, DHCP on.' };
          if (!wanOk(S)) return { ok: false, why: 'The firewall has no internet. Check the uplink: static IP, mask and gateway must match the old X1 interface.' };
          if (arpBad(S)) return { ok: false, why: 'The uplink settings look right, but nothing comes back from the ISP. Their router may still be sending to the old firewall.' };
          return { ok: true, why: 'Website loaded.' }; } },
        { id: 'guest', name: 'Guest laptop (192.168.20.30) is blocked from the office server', how: 'Guests get internet, but must not reach 192.168.10.20.', run(S) {
          if (!lanOk(S, '192.168.20.30', '192.168.20.1')) return { ok: false, why: 'The guest laptop got no address. Check VLAN 20: 192.168.20.0/24, appliance IP 192.168.20.1, DHCP on.' };
          const hit = S.mx.rules.find((r) => NET.ipIn('192.168.20.30', r.src) && (r.dst === 'Any' || NET.ipIn('192.168.10.20', r.dst)));
          if (!hit || hit.policy !== 'Deny') return { ok: false, why: 'The guest reached the office server. Add a Deny rule: 192.168.20.0/24 → 192.168.10.0/24.' };
          return { ok: true, why: 'Blocked by the rule, as it should be.' }; } },
        { id: 'web', name: 'From the internet, https://203.0.113.10 opens webmail', how: 'Port 443 on the public IP goes to 192.168.10.20.', run(S) {
          if (!wanOk(S) || arpBad(S)) return { ok: false, why: 'The public IP isn\'t answering. Fix internet access first.' };
          const f = S.mx.fwd.find((x) => x.proto === 'TCP' && x.pub === '443');
          if (!f) return { ok: false, why: 'Nothing forwards port 443. Add a port forward.' };
          if (f.lan !== '192.168.10.20' || f.local !== '443') return { ok: false, why: 'Port 443 goes to ' + f.lan + ':' + f.local + ', not the mail server 192.168.10.20:443.' };
          return { ok: true, why: 'Webmail login page loaded.' }; } },
        { id: 'vpn', name: 'Office PC reaches the branch server 10.50.0.10', how: 'Through the site-to-site VPN to the branch.', run(S) {
          const v = S.mx.vpn;
          if (!wanOk(S) || arpBad(S)) return { ok: false, why: 'No internet, so no tunnel. Fix internet access first.' };
          if (v.peer !== '198.51.100.40') return { ok: false, why: 'No answer from the peer. Check the branch\'s public IP.' };
          if (v.preset !== PRESET) return { ok: false, why: 'Phase 1 failed: no proposal chosen. The encryption settings don\'t match the branch.' };
          if (v.psk !== PSK) return { ok: false, why: 'Phase 1 failed: authentication. The shared secret doesn\'t match.' };
          if (!NET.cidr(v.remote) || !NET.ipIn('10.50.0.10', v.remote)) return { ok: false, why: 'The tunnel is up, but 10.50.0.10 isn\'t in the remote subnets, so traffic isn\'t sent into it.' };
          if (!(v.local || []).includes('10')) return { ok: false, why: 'The tunnel is up, but VLAN 10 (the office) isn\'t included in the VPN.' };
          return { ok: true, why: 'Reply from 10.50.0.10.' }; } }
      ]
    };
  }

  E.kits.brief = {
    render(S) {
      S.seen.brief = true;
      return '<div class="k-top brief"><span class="kt">Project brief</span><span class="ku">From: Contoso IT · To: you</span></div><div class="k-body"><section class="k-main wide doc">' +
        '<h3 class="ph">Contoso HQ: replace the old firewall</h3><p>Our office firewall is out of support. We bought a cloud-managed one. Please move everything across in Saturday\'s maintenance window. Nobody in the office should notice on Monday.</p>' +
        '<table class="tbl small"><tbody><tr><th>New firewall</th><td>MX68 · serial <span class="mono">' + SERIAL + '</span> (on the box label)</td></tr><tr><th>Branch VPN shared secret</th><td class="mono">' + PSK + '</td></tr><tr><th>Maintenance window</th><td>Saturday 18:00 – 22:00</td></tr><tr><th>ISP support</th><td>FibreCo business line (24/7)</td></tr></tbody></table>' +
        '<h4>Must keep working</h4><ul><li>Office internet, and guest Wi-Fi that can\'t see office PCs</li><li>Webmail from outside on https://203.0.113.10</li><li>The VPN to the branch office (their network is 10.50.0.0/24)</li></ul>' +
        '<div class="real"><b>In real life:</b> agree a rollback deadline ("if it isn\'t working by 21:00, we put the old one back") and have the ISP\'s phone number to hand.</div></section></div>';
    },
    actions: {}
  };

  const allPass = (S) => S.testsDef.every((t) => S.results[t.id] && S.results[t.id].ok);

  const steps = [
    {
      title: 'Read the brief and save the old configuration', app: 'brief',
      intro: 'A firewall is the office\'s front door to the internet. We\'re swapping it for a new one, so first we write down exactly how the old one is set up.',
      tasks: [
        { id: 'b', text: 'Read the <b>Brief</b>', done: (S) => !!S.seen.brief, hint: { app: 'brief' } },
        { id: 'e', text: 'Old firewall › Export settings: <b>save a copy</b> of the configuration', done: (S) => !!S.flags.exported, hint: { app: 'old', nav: (S) => { S.oldPage = 'export'; }, h: 'old-nav-export old-export' } },
        { id: 'q', text: 'Old firewall › Interfaces: what is the office\'s gateway address (X0)?', q: { type: 'input', placeholder: '192.168.x.x', check: (v) => v === '192.168.10.1', wrong: 'Look at the IP of interface X0 (zone LAN).' }, done: (S) => S.answers.q === '192.168.10.1', hint: { app: 'old', nav: (S) => { S.oldPage = 'ifs'; }, h: 'old-nav-ifs' } }
      ],
      learn: '<p><b>Interfaces</b> are the firewall\'s sockets. One faces the internet (<b>WAN</b>), one the office (<b>LAN</b>). Each has an IP address. The LAN one is the <b>gateway</b>: every office PC sends internet traffic to it.</p><p><b>Why export first?</b> It\'s your map during the build, and your undo button if the new box misbehaves on the night.</p>',
      tip: 'Also take screenshots of the old firewall\'s main pages. Exports are sometimes hard to read without the old box.',
      auto(S) { S.seen.brief = true; S.flags.exported = true; S.answers.q = '192.168.10.1'; }
    },
    {
      title: 'Understand the old rules', app: 'old',
      enter(S) { S.oldPage = 'nat'; },
      intro: 'Before you rebuild anything, understand what each rule is for. You\'ll rebuild the intent, not copy clicks.',
      tasks: [
        { id: 'n', text: 'Open <b>NAT policies</b>, <b>Access rules</b> and <b>Site-to-site VPN</b>', done: (S) => S.seen['old:nat'] && S.seen['old:rules'] && S.seen['old:vpn'], hint: { app: 'old', h: 'old-nav-nat old-nav-rules old-nav-vpn' } },
        { id: 'q1', text: 'Which inside address receives HTTPS (443) from the internet?', q: { type: 'input', placeholder: 'IP address', check: (v) => v === '192.168.10.20', wrong: 'The NAT policy says Mail-Server; Address objects says which IP that is.' }, done: (S) => S.answers.q1 === '192.168.10.20' },
        { id: 'q2', text: 'Can guests reach office PCs today?', q: { type: 'choice', options: ['Yes', 'No'], check: (v) => v === 'No', wrong: 'Look for the GUEST → LAN rule.' }, done: (S) => S.answers.q2 === 'No' },
        { id: 'q3', text: 'Which encryption does the branch VPN use for Phase 1?', q: { type: 'choice', options: ['AES-128 / SHA-1 / DH 2', 'AES-256 / SHA-256 / DH 14'], check: (v) => v.startsWith('AES-256'), wrong: 'See the Phase 1 column on the VPN page.' }, done: (S) => String(S.answers.q3 || '').startsWith('AES-256') }
      ],
      learn: '<ul><li><b>NAT (port forward):</b> visitors to the public IP on port 443 are sent to the mail server inside.</li><li><b>Access rules:</b> who may talk to whom. Here guests are kept away from office PCs.</li><li><b>Site-to-site VPN:</b> a private tunnel over the internet to the branch, so both offices feel like one network.</li><li><b>Address objects:</b> nicknames like "Mail-Server" for an IP.</li></ul><p>New firewalls arrange these differently, so map each one by what it <i>does</i>.</p>',
      tip: 'Ask the customer about every rule nobody can explain. Old firewalls collect rules for servers that left years ago; don\'t carry them over blindly.',
      auto(S) { S.seen['old:nat'] = S.seen['old:rules'] = S.seen['old:vpn'] = true; S.answers.q1 = '192.168.10.20'; S.answers.q2 = 'No'; S.answers.q3 = 'AES-256 / SHA-256 / DH 14'; }
    },
    {
      title: 'Claim the new firewall', app: 'mx',
      enter(S) { S.mxPage = 'inv'; },
      intro: 'Cloud-managed firewalls are set up from a website before they\'re unboxed. When you plug them in, they download their settings by themselves.',
      tasks: [
        { id: 'c', text: 'Inventory: <b>claim</b> serial ' + SERIAL + ' into network <b>Contoso HQ</b>', done: (S) => S.mx.claimed, hint: { app: 'mx', nav: (S) => { S.mxPage = 'inv'; }, h: 'mx-serial mx-claim' } }
      ],
      learn: '<p><b>Claiming</b> ties the box to the customer\'s account using its serial number, so nobody else can manage it. You can build the whole configuration days before the cutover.</p><p><b>Licences:</b> cloud firewalls stop working when the licence runs out. Check its end date when you claim it.</p>',
      tip: 'Plug the new box in at your desk a day early, so it downloads the latest firmware before Saturday.',
      auto(S) { S.mx.claimed = true; }
    },
    {
      title: 'Internet uplink and office networks', app: 'mx',
      enter(S) { S.mxPage = 'uplink'; },
      intro: 'Give the new box the same public IP as the old one, and the same office and guest networks with the same gateway addresses. Then no PC or printer has to change.',
      tasks: [
        { id: 'w', text: 'Uplink: <b>Static</b> 203.0.113.10, mask 255.255.255.248, gateway 203.0.113.9 (copy from X1)', done: wanOk, hint: { app: 'mx', nav: (S) => { S.mxPage = 'uplink'; }, h: 'mx-mode mx-ip mx-mask mx-gw mx-wan' } },
        { id: 'v10', text: 'VLAN <b>10</b> "Office": 192.168.10.0/24, appliance IP <b>192.168.10.1</b>, DHCP on', done: (S) => lanOk(S, '192.168.10.50', '192.168.10.1'), hint: { app: 'mx', nav: (S) => { S.mxPage = 'vlans'; }, h: 'mx-vid mx-vname mx-vsub mx-vip mx-vadd' } },
        { id: 'v20', text: 'VLAN <b>20</b> "Guest": 192.168.20.0/24, appliance IP <b>192.168.20.1</b>, DHCP on', done: (S) => lanOk(S, '192.168.20.30', '192.168.20.1'), hint: { app: 'mx', nav: (S) => { S.mxPage = 'vlans'; }, h: 'mx-vid mx-vname mx-vsub mx-vip mx-vadd' } }
      ],
      learn: '<p><b>Static IP:</b> the ISP gave Contoso fixed internet addresses. The /29 mask (255.255.255.248) means a small block of 8; .9 is the ISP\'s router, .10 is us.</p><p><b>VLANs</b> are separate networks sharing the same cables, kept apart by a number (the VLAN ID). Office = 10, guests = 20.</p><p><b>DHCP</b> hands out addresses automatically, so laptops and phones just work.</p>',
      tip: 'If the old firewall did DHCP, check its reservations (printers, servers) and copy them too. Missing reservations are a classic Monday-morning ticket.',
      auto(S) { S.mx.wan = { mode: 'Static', ip: '203.0.113.10', mask: '255.255.255.248', gw: '203.0.113.9', dns: '1.1.1.1, 8.8.8.8' }; [[10, 'Office', '192.168.10.0/24', '192.168.10.1'], [20, 'Guest', '192.168.20.0/24', '192.168.20.1']].forEach(([id, name, subnet, ip]) => { if (!S.mx.vlans.some((v) => v.id === id)) S.mx.vlans.push({ id, name, subnet, ip, dhcp: true }); }); }
    },
    {
      title: 'Rules and port forwarding', app: 'mx',
      enter(S) { S.mxPage = 'fw'; },
      intro: 'Rebuild what the old rules did: keep guests away from office PCs, and send webmail visitors to the mail server.',
      tasks: [
        { id: 'r', text: 'Firewall: <b>Deny</b> 192.168.20.0/24 → 192.168.10.0/24 (guests can\'t reach the office)', done: (S) => S.mx.rules.some((r) => r.policy === 'Deny' && NET.ipIn('192.168.20.30', r.src) && (r.dst === 'Any' ? false : NET.ipIn('192.168.10.20', r.dst))), hint: { app: 'mx', nav: (S) => { S.mxPage = 'fw'; }, h: 'mx-rpol mx-rsrc mx-rdst mx-radd' } },
        { id: 'f', text: 'Port forwarding: TCP <b>443</b> → <b>192.168.10.20</b> port 443 ("Webmail")', done: (S) => S.mx.fwd.some((f) => f.proto === 'TCP' && f.pub === '443' && f.lan === '192.168.10.20' && f.local === '443'), hint: { app: 'mx', nav: (S) => { S.mxPage = 'fwd'; }, h: 'mx-nav-fwd mx-fdesc mx-fpub mx-flan mx-flocal mx-fadd' } }
      ],
      learn: '<p><b>Different firewall, different style:</b> the old box listed every allow and deny between zones. This one allows outbound traffic by default, so you add only the blocks. Same result, fewer rules.</p><p><b>Port forwarding</b> is the new name for the old inbound NAT plus its allow rule, in one line.</p>',
      tip: 'If a forwarded service only needs to be reached from known places, restrict "Allowed remote IPs". Webmail has to be open to everyone, but remote desktop never should be.',
      auto(S) { if (!S.mx.rules.some((r) => r.policy === 'Deny')) S.mx.rules.push({ policy: 'Deny', proto: 'Any', src: '192.168.20.0/24', dst: '192.168.10.0/24', port: 'Any', note: 'Guests can\'t reach office' }); if (!S.mx.fwd.length) S.mx.fwd.push({ desc: 'Webmail', proto: 'TCP', pub: '443', lan: '192.168.10.20', local: '443', allowed: 'Any' }); }
    },
    {
      title: 'Rebuild the branch VPN', app: 'mx',
      enter(S) { S.mxPage = 'vpn'; },
      intro: 'The branch office keeps its own firewall, so you add it as a <b>non-Meraki peer</b>. Both ends must agree on every setting.',
      tasks: [
        { id: 'p', text: 'Peer <b>198.51.100.40</b>, remote subnet <b>10.50.0.0/24</b>, shared secret from the brief', done: (S) => S.mx.vpn.peer === '198.51.100.40' && S.mx.vpn.psk === PSK && NET.cidr(S.mx.vpn.remote) && NET.ipIn('10.50.0.10', S.mx.vpn.remote), hint: { app: 'mx', nav: (S) => { S.mxPage = 'vpn'; }, h: 'mx-ppeer mx-premote mx-ppsk mx-pvpn' } },
        { id: 'i', text: 'IPsec policy that <b>matches the branch</b> (see the old VPN page)', done: (S) => S.mx.vpn.preset === PRESET, hint: { app: 'mx', nav: (S) => { S.mxPage = 'vpn'; }, h: 'mx-preset mx-pvpn' } },
        { id: 'l', text: 'Include <b>VLAN 10 (Office)</b> in the VPN, not the guest network', done: (S) => (S.mx.vpn.local || []).includes('10') && !(S.mx.vpn.local || []).includes('20'), hint: { app: 'mx', nav: (S) => { S.mxPage = 'vpn'; }, h: 'mx-vpn-local-10 mx-pvpn' } }
      ],
      learn: '<p><b>Phase 1</b> is the two firewalls agreeing how to talk securely (encryption, hash, Diffie-Hellman group). <b>Phase 2</b> sets up the tunnel for the actual traffic. If any value differs, the tunnel never comes up. The logs usually say "no proposal chosen".</p><p><b>Guests stay out of the VPN:</b> only office networks should reach the branch.</p>',
      tip: 'Tell the branch IT team the date and time of the swap. Their firewall may need to be told the new box is the same peer (same public IP, so often nothing changes).',
      auto(S) { S.mx.vpn = { name: 'Branch-Office', peer: '198.51.100.40', remote: '10.50.0.0/24', psk: PSK, preset: PRESET, local: ['10'] }; }
    },
    {
      title: 'Cutover night: swap and test', app: 'bench',
      enter(S) { S.clock = Math.max(S.clock, 5 * 1440 + 1080); },
      breakNote: 'something outside the office might remember the old box.',
      intro: 'Saturday 18:00. Swap the cables, then prove every item in the brief works. If something fails, read why, fix it in the dashboard and run the test again.',
      tasks: [
        { id: 'c', text: '<b>Swap the cables</b> to the new firewall', done: (S) => S.cut, hint: { app: 'bench', h: 'bt-cut' } },
        { id: 't', text: 'All four tests <b>Pass</b>', done: allPass, hint: { app: 'bench', h: 'bt-net bt-guest bt-web bt-vpn bt-isp', text: 'Run each test. A Fail says what to check. If internet fails with correct settings, think about the ISP\'s router.' } }
      ],
      learn: '<p><b>Test what the customer listed</b>, from the user\'s side: a PC browsing, a guest blocked, webmail from outside, the branch reachable.</p><p><b>The ARP surprise:</b> routers remember which hardware address (MAC) owns each IP. After a swap, the ISP\'s router may keep sending to the old box for a while. A quick call to the ISP, or power-cycling their modem, clears it.</p><p><b>Rollback</b> is a plan, not a failure: if you\'re past the deadline, put the old box back and try another night.</p>',
      tip: 'Write down the time each test passed. That\'s your evidence the change worked.',
      auto(S) { S.cut = true; if (S.flags.arp) S.flags.arpFixed = true; S.testsDef.forEach((t) => { S.results[t.id] = { ok: true, why: 'Passed.' }; }); }
    },
    {
      title: 'Hand over', app: 'bench',
      intro: 'Monday morning. Make sure the change is documented and the old box can still save the day for a little while.',
      tasks: [
        { id: 'k1', check: true, text: 'Old firewall labelled and kept on the shelf for two weeks, then wiped and recycled', done: (S) => !!S.checks.k1 },
        { id: 'k2', check: true, text: 'Network documentation updated (new firewall, rules, VPN, licence end date)', done: (S) => !!S.checks.k2 },
        { id: 'k3', check: true, text: 'Firmware upgrade window agreed with the customer', done: (S) => !!S.checks.k3 },
        { id: 'k4', check: true, text: 'Alerts set up (device offline, VPN down) to the support team', done: (S) => !!S.checks.k4 }
      ],
      learn: '<p><b>Why keep the old box?</b> If something rarely used (a monthly report, a vendor\'s remote access) turns out to be missing, the old config shows how it worked, and you can still swap back.</p>',
      tip: 'Send a short "change completed" note: what changed, test results, and how to reach you. Customers remember quiet Mondays.',
      auto(S) { ['k1', 'k2', 'k3', 'k4'].forEach((k) => { S.checks[k] = true; }); }
    }
  ];

  window.SCENARIO = {
    id: 'firewall',
    title: 'Firewall cutover: SonicWall to Meraki',
    guide: GUIDE,
    startClock: 540,
    summary: 'The office firewall was replaced in one evening: same public IP and gateways, guest network kept separate, webmail still reachable, branch VPN rebuilt with matching encryption, and every requirement tested before handover.',
    apps: [{ id: 'brief', name: 'Brief' }, { id: 'old', name: 'Old firewall' }, { id: 'mx', name: 'Cloud Dashboard' }, { id: 'bench', name: 'Cutover desk' }],
    init,
    steps,
    faultStats(S) { return S.flags.arp ? [S.flags.arpFixed && allPass(S) ? 1 : 0, 1] : [0, 0]; }
  };
})();
