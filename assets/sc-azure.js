/* Scenario: Azure hub-and-spoke network with Azure Firewall and a site-to-site VPN to the office. Fictional company. */
(function () {
  'use strict';
  const RG = 'rg-network-prod', HUB = 'vnet-hub', SPOKE = 'vnet-spoke-app', SNET = 'snet-app';
  const KEY = 'Contoso-Demo-PSK-2026';
  const GUIDE = 'https://github.com/anujxkumar/azure-firewall-hub-spoke';
  const N = () => window.NET;

  function init() {
    const S = {
      onprem: { lan: '10.10.0.0/16', publicIp: '198.51.100.20', key: KEY, fileServer: '10.10.20.5' },
      testVm: { name: 'vm-app01', ip: '10.101.1.4', vnet: SPOKE, subnet: SNET },
      az: { page: 'home', sel: null, panel: null, rgs: [], vnets: [], fw: null, pols: [], rts: [], vgws: [], lgws: [], conns: [], tests: [] }
    };
    return S;
  }

  const az = (S) => S.az;
  const vnet = (S, n) => S.az.vnets.find((v) => v.name === n);
  const sub = (S, vn, sn) => { const v = vnet(S, vn); return v && v.subnets.find((s) => s.name === sn); };
  const fwIp = (S) => S.az.fw && S.az.fw.ready ? S.az.fw.ip : null;
  const conn = (S) => S.az.conns.find((c) => N().connStatus(S, c).ok);
  const peer = (S, from, to) => { const v = vnet(S, from); return v && v.peerings.find((p) => p.remote === to); };
  const rtOf = (S) => { const s = sub(S, SPOKE, SNET); return s && s.rt ? S.az.rts.find((r) => r.name === s.rt) : null; };
  const hasRoute = (S, prefix) => { const r = rtOf(S); return !!r && r.routes.some((x) => x.prefix === prefix && x.hop === 'VirtualAppliance' && x.ip === fwIp(S)); };
  const pol = (S) => S.az.fw && S.az.pols.find((p) => p.name === S.az.fw.policy);
  const passed = (S, dest, port, wantOk) => (S.az.tests || []).some((t) => t.dest === dest && String(t.port) === String(port) && (wantOk ? t.ok && t.viaFw : !t.ok));
  const navTo = (page, sel) => (S) => { S.az.page = page; S.az.sel = sel || null; S.az.panel = null; };

  /* Brief tab: the customer's requirements. */
  E.kits.brief = {
    render(S) {
      const o = S.onprem;
      S.seen.brief = true;
      return '<div class="k-top brief"><span class="kt">Project brief</span><span class="ku">From: Contoso IT · To: you</span></div><div class="k-body"><section class="k-main wide doc">' +
        '<h3 class="ph">Contoso: first network in Azure</h3>' +
        '<p>Hi! We want to run our new app servers in Azure, in a region close to our staff in the <b>Netherlands</b>. They must reach our file server in the office, and everything they send out has to go through a firewall. Thanks!</p>' +
        '<h4>Our office network</h4><table class="tbl small"><tbody>' +
        '<tr><th>Office network range</th><td class="mono">' + o.lan + '</td></tr>' +
        '<tr><th>Office firewall public IP</th><td class="mono">' + o.publicIp + '</td></tr>' +
        '<tr><th>File server</th><td class="mono">' + o.fileServer + ' (Windows file shares, TCP port 445)</td></tr>' +
        '<tr><th>VPN shared key (PSK)</th><td class="mono">' + KEY + '</td></tr>' +
        '<tr><th>VPN settings on our side</th><td>Route-based, IKEv2</td></tr></tbody></table>' +
        '<h4>What we need</h4><ul><li>Names: resource group <b>' + RG + '</b>, hub network <b>' + HUB + '</b>, app network <b>' + SPOKE + '</b> with subnet <b>' + SNET + '</b>.</li>' +
        '<li>Our test server <b>vm-app01</b> will use <span class="mono">10.101.1.4</span>.</li>' +
        '<li>All traffic from the app network goes through the firewall: to the office <i>and</i> to the internet.</li>' +
        '<li>The app servers may only reach the internet for Windows Update (<span class="mono">*.windowsupdate.com</span>) and Microsoft sites (<span class="mono">*.microsoft.com</span>). Nothing else.</li></ul>' +
        (S.flags.called ? '<div class="okbox"><b>Phone note:</b> Contoso checked their firewall: someone had typed the key with a letter O instead of a zero. They fixed it on their side. The key in this brief is correct.</div>' : '') +
        '<div class="real"><b>In real life</b> this is the email, ticket or kick-off notes. Ask for everything in this table before you start: missing details are the most common reason a VPN isn\'t up on the day.</div>' +
        '</section></div>';
    },
    actions: {
      call(S, a, fd, E) { S.flags.called = true; S.onprem.key = KEY; S.az.vpnDiag = null; E.toast('Contoso fixed the key on their firewall. Check the connection again.'); }
    }
  };

  const steps = [
    {
      title: 'Read the brief and plan the addresses', app: 'brief',
      intro: 'Contoso wants its first servers in Azure, joined to the office by a VPN, with a firewall in the middle. Every network needs its own <b>address range</b>, and they must never overlap, or the two sides can\'t tell each other apart.',
      tasks: [
        { id: 'b', text: 'Read the <b>Brief</b> tab', done: (S) => !!S.seen.brief, hint: { app: 'brief', h: '' } },
        { id: 'q1', text: 'The office uses 10.10.0.0/16. Which range is safe for the Azure hub network?', q: { type: 'choice', options: ['10.10.0.0/16', '10.100.0.0/16', '192.168.1.0/24'], check: (v) => v === '10.100.0.0/16', wrong: '10.10.0.0/16 is the office itself (overlap). 192.168.1.0/24 is tiny and used by most home routers, so VPN users would clash.' }, done: (S) => S.answers.q1 === '10.100.0.0/16' },
        { id: 'q2', text: 'How many addresses does a <b>/24</b> hold?', q: { type: 'choice', options: ['24', '256', '65,536'], check: (v) => v === '256', wrong: 'The number after the slash is how many bits are fixed. 32 − 24 = 8 free bits, and 2⁸ = 256.' }, done: (S) => S.answers.q2 === '256' },
        { id: 'q3', text: 'Which Azure region fits Contoso best?', q: { type: 'choice', options: ['West Europe (Amsterdam)', 'East US (Virginia)', 'Central India (Pune)'], check: (v) => v.startsWith('West Europe'), wrong: 'Pick the region closest to the staff (see the brief).' }, done: (S) => String(S.answers.q3 || '').startsWith('West Europe') }
      ],
      learn: '<p><b>IP addresses like street addresses:</b> 10.10.20.5 is one house. A range like <b>10.10.0.0/16</b> is a whole town. The number after the slash says how much of the address is fixed: the bigger the number, the smaller the town.</p>' +
        '<ul><li>/16 = 65,536 addresses (a town)</li><li>/24 = 256 (a street)</li><li>/26 = 64, /27 = 32 (a few houses)</li></ul>' +
        '<p><b>Why no overlap?</b> If Azure and the office both had a "10.10.20.5", nobody would know which one you meant. That\'s why the hub gets 10.100.0.0/16 and the app network 10.101.0.0/16.</p>' +
        '<p><b>Hub and spoke:</b> the <b>hub</b> holds shared things (the firewall and the VPN). Each <b>spoke</b> holds an app. Spokes reach the office and the internet through the hub, like a bike wheel.</p>',
      tip: 'Write the IP plan in a table before you click anything, and ask the customer for every range they use (offices, VPN users, other clouds). Changing an address space later means rebuilding.',
      auto(S) { S.seen.brief = true; S.answers.q1 = '10.100.0.0/16'; S.answers.q2 = '256'; S.answers.q3 = 'West Europe (Amsterdam)'; }
    },
    {
      title: 'Create a resource group', app: 'az',
      enter(S) { S.az.page = 'rgs'; },
      intro: 'In Azure, everything lives in a <b>resource group</b>: a folder for related things. Put all the network pieces in one so they\'re easy to find, bill and protect.',
      tasks: [
        { id: 'rg', text: 'Create resource group <b>' + RG + '</b> in <b>West Europe</b>', done: (S) => S.az.rgs.some((r) => r.name === RG && r.region.startsWith('West Europe')), hint: { app: 'az', nav: navTo('rgs'), h: 'nav-rgs new-rg rg-name rg-go' } }
      ],
      learn: '<p><b>Where:</b> portal.azure.com › Resource groups › Create.</p><p><b>Naming:</b> a name like <b>rg-network-prod</b> tells anyone what it is (rg = resource group), what\'s in it, and that it\'s production. Agree a naming convention with the customer on day one.</p>',
      tip: 'Production networks often get a delete lock on the resource group, so nobody removes the firewall by accident.',
      auto(S) { if (!S.az.rgs.some((r) => r.name === RG)) S.az.rgs.push({ name: RG, region: 'West Europe (Amsterdam)' }); }
    },
    {
      title: 'Build the hub network', app: 'az',
      enter(S) { S.az.page = 'vnets'; S.az.sel = null; },
      intro: 'The hub holds the firewall and the VPN gateway. Both need their own subnet with an exact name that Azure looks for.',
      tasks: [
        { id: 'v', text: 'Create <b>' + HUB + '</b> with address space <b>10.100.0.0/16</b> (first subnet: AzureFirewallSubnet, 10.100.0.0/26)', done: (S) => { const v = vnet(S, HUB); return !!v && v.space.includes('10.100.0.0/16'); }, hint: { app: 'az', nav: navTo('vnets'), h: 'new-vnet vn-name vn-space vn-sname vn-sprefix vn-go' } },
        { id: 'fs', text: 'Subnet <b>AzureFirewallSubnet</b> (/26)', done: (S) => !!sub(S, HUB, 'AzureFirewallSubnet') },
        { id: 'gs', text: 'Subnet <b>GatewaySubnet</b>, for example 10.100.1.0/27', done: (S) => !!sub(S, HUB, 'GatewaySubnet'), hint: { app: 'az', nav: navTo('vnets', HUB), h: 'open-' + HUB + ' add-subnet sn-name sn-prefix sn-go', text: 'Open vnet-hub › + Subnet › name GatewaySubnet, range 10.100.1.0/27.' } }
      ],
      learn: '<p><b>Where:</b> Virtual networks › Create, then the network › Subnets › + Subnet.</p><p><b>Special subnet names:</b> Azure only puts a firewall in a subnet called exactly <b>AzureFirewallSubnet</b> (at least /26), and a VPN gateway in <b>GatewaySubnet</b> (/27 recommended). A typo and the option simply doesn\'t appear.</p><p><b>Leave room:</b> a /16 for the hub is generous on purpose. You can\'t easily grow it later.</p>',
      tip: 'Keep the hub for shared services only. Don\'t put app servers in it.',
      auto(S) {
        let v = vnet(S, HUB); if (!v) { v = { name: HUB, rg: RG, region: 'West Europe (Amsterdam)', space: ['10.100.0.0/16'], subnets: [], peerings: [] }; S.az.vnets.push(v); }
        if (!sub(S, HUB, 'AzureFirewallSubnet')) v.subnets.push({ name: 'AzureFirewallSubnet', prefix: '10.100.0.0/26', rt: null });
        if (!sub(S, HUB, 'GatewaySubnet')) v.subnets.push({ name: 'GatewaySubnet', prefix: '10.100.1.0/27', rt: null });
      }
    },
    {
      title: 'Build the app (spoke) network', app: 'az',
      enter(S) { S.az.page = 'vnets'; S.az.sel = null; },
      intro: 'The app servers get their own network, separate from the hub. The test server vm-app01 will use 10.101.1.4, so the subnet must include that address.',
      tasks: [
        { id: 'v', text: 'Create <b>' + SPOKE + '</b> with <b>10.101.0.0/16</b> and subnet <b>' + SNET + '</b> = <b>10.101.1.0/24</b>', done: (S) => !!sub(S, SPOKE, SNET) && N().ipIn('10.101.1.4', sub(S, SPOKE, SNET).prefix), hint: { app: 'az', nav: navTo('vnets'), h: 'new-vnet vn-name vn-space vn-sname vn-sprefix vn-go' } },
        { id: 'q', text: 'Does 10.101.1.4 fit inside 10.101.1.0/24?', q: { type: 'choice', options: ['Yes', 'No'], check: (v) => v === 'Yes', wrong: '10.101.1.0/24 covers 10.101.1.0 to 10.101.1.255.' }, done: (S) => S.answers.q === 'Yes' }
      ],
      learn: '<p><b>Why a separate network?</b> If one app is attacked, it can\'t reach the others or the office without going through the firewall. You can also give each team its own spoke.</p><p><b>Azure keeps 5 addresses in every subnet</b> (the first four and the last), so a /24 gives 251 usable addresses, and the first server gets .4.</p>',
      tip: 'Use the same pattern for every new app: one spoke, one /16 from the plan, peered to the hub.',
      auto(S) { if (!vnet(S, SPOKE)) S.az.vnets.push({ name: SPOKE, rg: RG, region: 'West Europe (Amsterdam)', space: ['10.101.0.0/16'], subnets: [{ name: SNET, prefix: '10.101.1.0/24', rt: null }], peerings: [] }); S.answers.q = 'Yes'; }
    },
    {
      title: 'Deploy Azure Firewall', app: 'az',
      enter(S) { S.az.page = 'fws'; },
      intro: 'Azure Firewall checks every connection against your rules. Rules live in a <b>firewall policy</b>, created with it.',
      tasks: [
        { id: 'f', text: 'Create firewall <b>fw-hub</b> (Standard) in ' + HUB + ' with a new policy <b>fwpol-hub</b>', done: (S) => !!(S.az.fw && S.az.fw.ready), hint: { app: 'az', nav: navTo('fws'), h: 'new-fw fw-tier fw-vnet fw-go' } },
        { id: 'ip', text: 'What is the firewall\'s <b>private IP</b>? (Firewalls page)', q: { type: 'input', placeholder: '10.100.0.x', check: (v) => v === '10.100.0.4', wrong: 'Look at the Private IP column on the Firewalls page.' }, done: (S) => S.answers.ip === '10.100.0.4' && !!fwIp(S) }
      ],
      learn: '<p><b>Where:</b> Firewalls › Create. It takes 10–15 minutes for real.</p><p><b>Tiers:</b> Basic for very small sites, Standard for most, Premium when you need TLS inspection and intrusion detection. Premium costs more, so only choose it if the customer needs those.</p><p><b>The private IP</b> is the firewall\'s "front door" inside Azure. You\'ll point routes at it.</p>',
      tip: 'Azure Firewall is billed per hour from the moment it\'s deployed, even with no traffic. Tell the customer before you build.',
      auto(S) { if (!S.az.pols.some((p) => p.name === 'fwpol-hub')) S.az.pols.push({ name: 'fwpol-hub', cols: [] }); S.az.fw = { name: 'fw-hub', rg: RG, tier: 'Standard', vnet: HUB, policy: 'fwpol-hub', ip: '10.100.0.4', pub: '20.86.141.27', ready: true }; S.answers.ip = '10.100.0.4'; S.clock += 15; }
    },
    {
      title: 'Create the VPN gateway', app: 'az',
      enter(S) { S.az.page = 'vgws'; },
      intro: 'The VPN gateway is Azure\'s end of the tunnel to the office. It takes 30–45 minutes to build, so start it, then describe the office side while you wait.',
      tasks: [
        { id: 'g', text: 'Create VPN gateway <b>vgw-hub</b> in ' + HUB + ' (VPN, Route-based)', done: (S) => S.az.vgws.some((g) => g.vnet === HUB && g.ready), hint: { app: 'az', nav: navTo('vgws'), h: 'new-vgw vg-type vg-vnet vg-go' } },
        { id: 'l', text: 'Create a <b>local network gateway</b> for the office: public IP and office range from the brief', done: (S) => S.az.lgws.some((l) => l.ip === S.onprem.publicIp && l.prefixes.some((p) => N().ipIn(S.onprem.fileServer, p))), hint: { app: 'az', nav: navTo('lgws'), h: 'nav-lgws new-lgw lg-ip lg-prefixes lg-go', text: 'IP 198.51.100.20, address space 10.10.0.0/16.' } }
      ],
      learn: '<p><b>Two halves of a VPN in Azure:</b></p><ul><li><b>Virtual network gateway</b>: Azure\'s side, in GatewaySubnet.</li><li><b>Local network gateway</b>: a description of the <i>office</i> side: its public IP and which ranges live behind it.</li></ul><p><b>Route-based vs policy-based:</b> route-based (IKEv2) is the modern choice and what the office firewall expects. Policy-based is legacy, with tight limits.</p>',
      tip: 'If the office address space is wrong here, the tunnel can be "Connected" and still nothing reaches the file server. Copy ranges carefully.',
      auto(S) {
        if (!S.az.vgws.some((g) => g.vnet === HUB)) S.az.vgws.push({ name: 'vgw-hub', rg: RG, vnet: HUB, vpnType: 'RouteBased', sku: 'VpnGw1AZ', ready: true }); else S.az.vgws.forEach((g) => { g.ready = true; g.vpnType = 'RouteBased'; });
        const l = S.az.lgws[0]; if (l) { l.ip = S.onprem.publicIp; l.prefixes = [S.onprem.lan]; } else S.az.lgws.push({ name: 'lgw-office', rg: RG, ip: S.onprem.publicIp, prefixes: [S.onprem.lan] });
        S.clock += 40;
      }
    },
    {
      title: 'Connect the tunnel to the office', app: 'az',
      enter(S) { S.az.page = 'conns'; if (S.breakIt && !S.flags.keyFault) { S.flags.keyFault = true; S.onprem.key = 'Contoso-Demo-PSK-2O26'; } },
      breakNote: 'the office side may not be quite what the brief says.',
      extra: (S) => S.breakIt && S.flags.keyFault && !S.flags.called && S.az.vpnDiag && /pre-shared key/.test(S.az.vpnDiag.why) ? '<div class="sc"><span>VPN troubleshoot says the keys don\'t match, but you copied the brief exactly. Time to talk to the customer.</span><button class="btn sm" data-act="brief.call">Call Contoso IT</button></div>' : '',
      intro: 'A <b>connection</b> joins the two gateways. Both ends must use the same <b>shared key</b>, like a password both sides know.',
      tasks: [
        { id: 'c', text: 'Create a <b>Site-to-site</b> connection with the shared key from the brief', done: (S) => S.az.conns.length > 0, hint: { app: 'az', nav: navTo('conns'), h: 'new-conn cn-key cn-go' } },
        { id: 'ok', text: 'Connection status: <b>Connected</b> (if not, use Network Watcher › VPN troubleshoot)', done: (S) => !!conn(S), hint: { app: 'az', nav: navTo('nw'), h: 'nav-nw nw-vpn', text: 'VPN troubleshoot tells you why a tunnel is down. Fix what it says, or contact the customer if the problem is on their side.' } }
      ],
      learn: '<p><b>Where:</b> Virtual network gateways › your gateway › Connections › Add.</p><p><b>When it won\'t connect,</b> the usual reasons are:</p><ul><li>shared key mismatch</li><li>wrong public IP</li><li>different settings on each side (IKE version, encryption)</li><li>the office firewall not configured yet</li></ul><p>Network Watcher\'s VPN troubleshoot reads the gateway\'s logs and names the cause.</p>',
      tip: 'Send the key to the customer by a different channel than the rest of the settings (a phone call or a password manager share), never in the same email.',
      auto(S) { S.onprem.key = KEY; S.flags.called = S.flags.called || !!S.flags.keyFault; if (!S.az.conns.length) S.az.conns.push({ name: 'cn-office', vgw: 'vgw-hub', lgw: S.az.lgws[0].name, key: KEY }); else S.az.conns.forEach((c) => { c.key = KEY; }); }
    },
    {
      title: 'Join the app network to the hub (peering)', app: 'az',
      enter(S) { S.az.page = 'vnets'; S.az.sel = null; },
      intro: 'Peering links two networks. Add it from <b>both</b> sides. Two tick-boxes let the app network borrow the hub\'s VPN gateway.',
      tasks: [
        { id: 'h', text: 'On <b>' + HUB + '</b>: peering to ' + SPOKE + ' with <b>Allow gateway transit</b>', done: (S) => { const p = peer(S, HUB, SPOKE); return !!p && p.transit; }, hint: { app: 'az', nav: navTo('vnets', HUB), h: 'add-peer pe-transit pe-go' } },
        { id: 's', text: 'On <b>' + SPOKE + '</b>: peering to ' + HUB + ' with <b>Use remote gateways</b>', done: (S) => { const p = peer(S, SPOKE, HUB); return !!p && p.useRemote; }, hint: { app: 'az', nav: navTo('vnets', SPOKE), h: 'add-peer pe-remote-gw pe-go' } }
      ],
      learn: '<p><b>Where:</b> the network › Peerings › Add.</p><p><b>Why both sides?</b> Like a phone call, it only works when both ends pick up. One side alone shows "Initiated".</p><p><b>Why now and not earlier?</b> "Use remote gateways" only works once the hub has a gateway, so peering comes after the VPN.</p>',
      tip: 'Peering doesn\'t pass through: spoke A can\'t reach spoke B through the hub unless the firewall routes it. That\'s by design.',
      auto(S) { const h = vnet(S, HUB), s = vnet(S, SPOKE); if (!peer(S, HUB, SPOKE)) h.peerings.push({ name: 'hub-to-app', remote: SPOKE, transit: true, useRemote: false }); else peer(S, HUB, SPOKE).transit = true; if (!peer(S, SPOKE, HUB)) s.peerings.push({ name: 'app-to-hub', remote: HUB, transit: false, useRemote: true }); else peer(S, SPOKE, HUB).useRemote = true; }
    },
    {
      title: 'Send all app traffic through the firewall', app: 'az',
      enter(S) { S.az.page = 'rts'; S.az.sel = null; },
      intro: 'Left alone, Azure sends traffic the shortest way and skips the firewall. A <b>route table</b> on the app subnet says: everything goes to the firewall first.',
      tasks: [
        { id: 't', text: 'Create route table <b>rt-spoke-app</b> with <b>Propagate gateway routes = No</b>', done: (S) => S.az.rts.some((r) => !r.propagate), hint: { app: 'az', nav: navTo('rts'), h: 'new-rt rt-prop rt-go' } },
        { id: 'r0', text: 'Route <b>0.0.0.0/0</b> (everything) → Virtual appliance → firewall private IP', done: (S) => S.az.rts.some((r) => r.routes.some((x) => x.prefix === '0.0.0.0/0' && x.ip === fwIp(S))), hint: { app: 'az', nav: (S) => { S.az.page = 'rts'; S.az.sel = (S.az.rts[0] || {}).name || null; }, h: 'open-rt add-route ro-prefix ro-ip ro-go' } },
        { id: 'r1', text: 'Route <b>10.10.0.0/16</b> (the office) → firewall private IP', done: (S) => S.az.rts.some((r) => r.routes.some((x) => x.prefix === '10.10.0.0/16' && x.ip === fwIp(S))), hint: { app: 'az', nav: (S) => { S.az.page = 'rts'; S.az.sel = (S.az.rts[0] || {}).name || null; }, h: 'add-route ro-prefix ro-ip ro-go' } },
        { id: 'a', text: '<b>Associate</b> it with ' + SPOKE + '/' + SNET, done: (S) => !!rtOf(S) && !rtOf(S).propagate && hasRoute(S, '0.0.0.0/0') && hasRoute(S, '10.10.0.0/16'), hint: { app: 'az', nav: (S) => { S.az.page = 'rts'; S.az.sel = (S.az.rts[0] || {}).name || null; }, h: 'assoc as-sub as-go' } },
        { id: 'e', text: 'Network Watcher: check the test VM\'s <b>effective routes</b>', done: (S) => !!S.seen['az:routes'] && !!rtOf(S), hint: { app: 'az', nav: navTo('nw'), h: 'nav-nw nw-routes' } }
      ],
      learn: '<p><b>Where:</b> Route tables › Create › Routes › Add, then Subnets › Associate.</p><p><b>How Azure picks a route:</b> the most specific range wins (a /16 beats /0). That\'s why the office needs its own route: otherwise the VPN gateway\'s /16 route would beat your /0 and skip the firewall. Setting "Propagate gateway routes" to <b>No</b> stops the gateway from adding that route here at all.</p><p><b>Effective routes</b> show what the server really uses. Always check them: they don\'t lie.</p>',
      tip: 'For traffic coming back from the office, real builds also put a route table on GatewaySubnet pointing the app ranges at the firewall. See the guidebook.',
      auto(S) {
        let r = S.az.rts.find((x) => x.name === 'rt-spoke-app'); if (!r) { r = { name: 'rt-spoke-app', rg: RG, propagate: false, routes: [] }; S.az.rts.push(r); } r.propagate = false;
        [['to-firewall', '0.0.0.0/0'], ['office-via-firewall', '10.10.0.0/16']].forEach(([n, p]) => { if (!r.routes.some((x) => x.prefix === p)) r.routes.push({ name: n, prefix: p, hop: 'VirtualAppliance', ip: '10.100.0.4' }); });
        sub(S, SPOKE, SNET).rt = r.name; S.seen['az:routes'] = true;
      }
    },
    {
      title: 'Write the firewall rules', app: 'az',
      enter(S) {
        S.az.page = 'pols'; S.az.sel = null;
        const p = pol(S);
        if (S.breakIt && p && !S.flags.denyFault) { S.flags.denyFault = true; p.cols.push({ name: 'Temp-Block-All', type: 'Network', prio: 150, action: 'Deny', rules: [{ name: 'block-everything', src: '10.101.0.0/16', dest: '*', ports: '*' }] }); }
      },
      breakNote: 'a colleague changed the policy while you were away.',
      intro: 'Azure Firewall blocks everything until a rule allows it. Allow exactly what the brief asks for, nothing more.',
      tasks: [
        { id: 'n', text: '<b>Network</b> rule collection (Allow): 10.101.0.0/16 → 10.10.0.0/16, port <b>445</b>', done: (S) => { const p = pol(S); return !!p && p.cols.some((c) => c.type === 'Network' && c.action === 'Allow' && c.rules.some((r) => N().ipIn('10.101.1.4', r.src === '*' ? '0.0.0.0/0' : r.src) && (r.dest === '*' || N().ipIn('10.10.20.5', r.dest)) && (r.ports === '*' || r.ports.split(',').includes('445')))); }, hint: { app: 'az', nav: (S) => { S.az.page = 'pols'; S.az.sel = 'fwpol-hub'; }, h: 'open-pol add-col col-type col-prio col-src col-dest col-ports col-go' } },
        { id: 'w', text: '<b>Application</b> rule collection (Allow): 10.101.0.0/16 → <b>*.windowsupdate.com, *.microsoft.com</b>', done: (S) => { const p = pol(S); return !!p && p.cols.some((c) => c.type === 'Application' && c.action === 'Allow' && c.rules.some((r) => /\*\.windowsupdate\.com/i.test(r.fqdns) && /\*\.microsoft\.com/i.test(r.fqdns))); }, hint: { app: 'az', nav: (S) => { S.az.page = 'pols'; S.az.sel = 'fwpol-hub'; }, h: 'add-col col-type col-fqdns col-go' } }
      ],
      learn: '<p><b>Where:</b> Firewall Policies › your policy › Rule collections.</p><ul><li><b>Network rules</b> match addresses and ports, like "this street may call that street on line 445".</li><li><b>Application rules</b> match website names, like "may visit *.microsoft.com".</li><li><b>Priority:</b> lower number = checked first. The first match wins, and an earlier <b>Deny</b> beats a later Allow.</li></ul><p><b>Least privilege:</b> allow only what\'s needed. Port 445 to the office, not "any port to anywhere".</p>',
      tip: 'Name collections so they explain themselves: Allow-App-to-FileServer, Allow-App-WindowsUpdate.',
      auto(S) {
        const p = pol(S); p.cols = p.cols.filter((c) => c.action !== 'Deny');
        if (!p.cols.some((c) => c.type === 'Network')) p.cols.push({ name: 'Allow-App-to-FileServer', type: 'Network', prio: 200, action: 'Allow', rules: [{ name: 'smb', src: '10.101.0.0/16', dest: '10.10.0.0/16', ports: '445' }] });
        if (!p.cols.some((c) => c.type === 'Application')) p.cols.push({ name: 'Allow-App-Updates', type: 'Application', prio: 300, action: 'Allow', rules: [{ name: 'updates', src: '10.101.0.0/16', fqdns: '*.windowsupdate.com, *.microsoft.com' }] });
      }
    },
    {
      title: 'Test it, then hand over', app: 'az',
      enter(S) { S.az.page = 'nw'; },
      intro: 'Prove it works the way the customer asked, from the test server\'s point of view: the file server reachable through the firewall, Windows Update allowed, everything else blocked.',
      tasks: [
        { id: 't1', text: 'Connection troubleshoot: <b>10.10.20.5</b> port <b>445</b>: reachable <b>through the firewall</b>', done: (S) => passed(S, '10.10.20.5', '445', true), hint: { app: 'az', nav: navTo('nw'), h: 'nav-nw nw-dest nw-port nw-test', text: 'If it fails, read the hops: each one says where and why it stopped.' } },
        { id: 't2', text: 'Test <b>www.windowsupdate.com</b> port <b>443</b>: reachable through the firewall', done: (S) => passed(S, 'www.windowsupdate.com', '443', true), hint: { app: 'az', nav: navTo('nw'), h: 'nw-dest nw-port nw-test' } },
        { id: 't3', text: 'Test a site that isn\'t allowed, e.g. <b>www.example.com</b> port 443: <b>blocked</b>', done: (S) => (S.az.tests || []).some((t) => !/windowsupdate|microsoft/.test(t.dest) && ip2nNull(t.dest) && String(t.port) === '443' && !t.ok && t.viaFw), hint: { app: 'az', nav: navTo('nw'), h: 'nw-dest nw-port nw-test' } },
        { id: 'k1', check: true, text: 'IP plan and a simple network diagram saved in the customer\'s documentation', done: (S) => !!S.checks.k1 },
        { id: 'k2', check: true, text: 'Customer told that the firewall and VPN gateway are billed per hour, even when idle', done: (S) => !!S.checks.k2 },
        { id: 'k3', check: true, text: 'Resource lock and tags (owner, cost centre) added to ' + RG, done: (S) => !!S.checks.k3 }
      ],
      learn: '<p><b>Where:</b> Network Watcher › Connection troubleshoot. It sends a real test from a VM and shows every hop.</p><p><b>Test three kinds of thing:</b> what must work (file server), what is allowed (updates), and what must be blocked. A firewall that allows everything also "passes" the first two tests.</p><p><b>Handover:</b> diagram, IP plan, costs, and who to call. The customer will run this for years.</p>',
      tip: 'Save the test results (screenshots or exports) with the handover. When something breaks next year, you can prove what worked on day one.',
      auto(S) {
        (S.az.tests = S.az.tests || []).push({ dest: '10.10.20.5', port: '445', ok: true, viaFw: true }, { dest: 'www.windowsupdate.com', port: '443', ok: true, viaFw: true }, { dest: 'www.example.com', port: '443', ok: false, viaFw: true });
        S.checks.k1 = S.checks.k2 = S.checks.k3 = true;
      }
    }
  ];

  function ip2nNull(d) { return N().ip2n(d) === null; }

  window.SCENARIO = {
    id: 'azure',
    title: 'Azure hub-and-spoke network',
    guide: GUIDE,
    startClock: 540,
    summary: 'A hub with Azure Firewall and a VPN gateway, an app network peered to it, all traffic forced through the firewall, a site-to-site tunnel to the office, and only the traffic the customer asked for allowed.',
    apps: [{ id: 'brief', name: 'Brief' }, { id: 'az', name: 'Cloud Portal' }],
    init,
    steps,
    faultStats(S) {
      let n = 0, f = 0;
      if (S.flags.keyFault) { n++; if (conn(S)) f++; }
      if (S.flags.denyFault) { n++; const p = pol(S); if (p && !p.cols.some((c) => c.action === 'Deny' && c.prio < 200)) f++; else if (passed(S, '10.10.20.5', '445', true)) f++; }
      return [f, n];
    }
  };
})();
