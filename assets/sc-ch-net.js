/* Challenge: the app server can't reach the office file server. Uses the Cloud Portal kit with a pre-built, slightly broken network. */
(function () {
  'use strict';
  function init() {
    const S = {
      onprem: { lan: '10.10.0.0/16', publicIp: '198.51.100.20', key: 'Contoso-Demo-PSK-2026', fileServer: '10.10.20.5' },
      testVm: { name: 'vm-app01', ip: '10.101.1.4', vnet: 'vnet-spoke-app', subnet: 'snet-app' },
      az: {
        page: 'nw', sel: null, panel: null, tests: [],
        rgs: [{ name: 'rg-network-prod', region: 'West Europe (Amsterdam)' }],
        vnets: [
          { name: 'vnet-hub', rg: 'rg-network-prod', region: 'West Europe (Amsterdam)', space: ['10.100.0.0/16'], subnets: [{ name: 'AzureFirewallSubnet', prefix: '10.100.0.0/26', rt: null }, { name: 'GatewaySubnet', prefix: '10.100.1.0/27', rt: null }], peerings: [{ name: 'hub-to-app', remote: 'vnet-spoke-app', transit: true, useRemote: false }] },
          { name: 'vnet-spoke-app', rg: 'rg-network-prod', region: 'West Europe (Amsterdam)', space: ['10.101.0.0/16'], subnets: [{ name: 'snet-app', prefix: '10.101.1.0/24', rt: 'rt-spoke-app' }], peerings: [{ name: 'app-to-hub', remote: 'vnet-hub', transit: false, useRemote: true }] }
        ],
        fw: { name: 'fw-hub', rg: 'rg-network-prod', tier: 'Standard', vnet: 'vnet-hub', policy: 'fwpol-hub', ip: '10.100.0.4', pub: '20.86.141.27', ready: true },
        pols: [{ name: 'fwpol-hub', cols: [{ name: 'Allow-App-to-FileServer', type: 'Network', prio: 200, action: 'Allow', rules: [{ name: 'smb', src: '10.101.0.0/16', dest: '10.10.0.0/16', ports: '3389' }] }, { name: 'Allow-App-Updates', type: 'Application', prio: 300, action: 'Allow', rules: [{ name: 'updates', src: '10.101.0.0/16', fqdns: '*.windowsupdate.com, *.microsoft.com' }] }] }],
        rts: [{ name: 'rt-spoke-app', rg: 'rg-network-prod', propagate: false, routes: [{ name: 'to-firewall', prefix: '0.0.0.0/0', hop: 'VirtualAppliance', ip: '10.100.0.4' }, { name: 'office-via-firewall', prefix: '10.10.0.0/16', hop: 'VirtualAppliance', ip: '10.100.0.5' }] }],
        vgws: [{ name: 'vgw-hub', rg: 'rg-network-prod', vnet: 'vnet-hub', vpnType: 'RouteBased', sku: 'VpnGw1AZ', ready: true }],
        lgws: [{ name: 'lgw-office', rg: 'rg-network-prod', ip: '198.51.100.20', prefixes: ['10.10.0.0/16'] }],
        conns: [{ name: 'cn-office', vgw: 'vgw-hub', lgw: 'lgw-office', key: 'Contoso-Demo-PSK-2026' }]
      }
    };
    return S;
  }
  const ok445 = (S) => (S.az.tests || []).some((t) => t.dest === '10.10.20.5' && String(t.port) === '445' && t.ok && t.viaFw);

  E.kits.ticket = {
    render(S) {
      return '<div class="k-top brief"><span class="kt">Support ticket #48377</span><span class="ku">Priority: high</span></div><div class="k-body"><section class="k-main wide doc">' +
        '<h3 class="ph">"The app can\'t open files on the office server"</h3><p>From the app team: <i>"vm-app01 (10.101.1.4) can\'t reach the file share on 10.10.20.5 since yesterday\'s firewall change. Windows Update still works fine."</i></p>' +
        '<div class="real"><b>Method:</b> test first, then follow the path hop by hop: routes → firewall rules → VPN. The first hop that fails tells you where to look.</div></section></div>';
    },
    actions: {}
  };

  const steps = [
    {
      title: 'Reproduce and follow the path', app: 'az',
      intro: 'A short challenge. The network was built correctly last month (see the Azure hub-and-spoke simulation), but something changed yesterday.',
      tasks: [
        { id: 't', text: 'Network Watcher: test <b>10.10.20.5</b> port <b>445</b> from vm-app01', done: (S) => (S.az.tests || []).some((t) => t.dest === '10.10.20.5' && String(t.port) === '445'), hint: { app: 'az', nav: (S) => { S.az.page = 'nw'; }, h: 'nw-dest nw-port nw-test' } },
        { id: 'r', text: 'Check the <b>effective routes</b> of vm-app01', done: (S) => !!S.seen['az:routes'], hint: { app: 'az', nav: (S) => { S.az.page = 'nw'; }, h: 'nw-routes' } },
        { id: 'q', text: 'Which next hop IP do office-bound packets use, and what\'s the firewall\'s real private IP?', q: { type: 'choice', options: ['10.100.0.5, but the firewall is 10.100.0.4', 'Both are 10.100.0.4', '10.100.1.4, the gateway'], check: (v) => v.startsWith('10.100.0.5'), wrong: 'Compare the effective route for 10.10.0.0/16 with the Firewalls page.' }, done: (S) => String(S.answers.q || '').startsWith('10.100.0.5') }
      ],
      learn: '<p><b>Effective routes</b> are the truth about where packets go. Here the route for the office points to an address where nothing listens, so packets disappear.</p>',
      tip: 'Always compare against a known-good record (your build notes), not your memory.',
      auto(S) { S.az.tests.push({ dest: '10.10.20.5', port: '445', ok: false, viaFw: false }); S.seen['az:routes'] = true; S.answers.q = '10.100.0.5, but the firewall is 10.100.0.4'; }
    },
    {
      title: 'Fix it and prove it', app: 'az',
      intro: 'Fix the route. Then test again: if it still fails, read the new failing hop. There may be more than one change.',
      tasks: [
        { id: 'fix1', text: 'Route table <b>rt-spoke-app</b>: office route next hop = <b>10.100.0.4</b> (delete and re-add the route)', done: (S) => S.az.rts[0].routes.some((r) => r.prefix === '10.10.0.0/16' && r.ip === '10.100.0.4'), hint: { app: 'az', nav: (S) => { S.az.page = 'rts'; S.az.sel = 'rt-spoke-app'; }, h: 'add-route ro-prefix ro-ip ro-go' } },
        { id: 'fix2', text: 'Firewall policy: the file-server rule must allow port <b>445</b> (yesterday someone typed 3389)', done: (S) => S.az.pols[0].cols.some((c) => c.type === 'Network' && c.action === 'Allow' && c.rules.some((r) => r.ports.split(',').includes('445') || r.ports === '*')), hint: { app: 'az', nav: (S) => { S.az.page = 'pols'; S.az.sel = 'fwpol-hub'; }, h: 'del-Allow-App-to-FileServer add-col col-prio col-src col-dest col-ports col-go' } },
        { id: 'ok', text: 'Test 10.10.20.5:445 again: <b>reachable through the firewall</b>', done: ok445, hint: { app: 'az', nav: (S) => { S.az.page = 'nw'; }, h: 'nw-test' } }
      ],
      learn: '<p><b>Two faults at once</b> is common after a rushed change: fixing the first one moves the failure one hop further. Keep testing until the whole path is green.</p><p><b>Port 445</b> is Windows file sharing (SMB). <b>3389</b> is Remote Desktop, a very different thing to open.</p>',
      tip: 'Put firewall and route changes through change control with a second pair of eyes. Both of these typos would have been caught.',
      auto(S) { const r = S.az.rts[0]; r.routes = r.routes.filter((x) => x.prefix !== '10.10.0.0/16').concat({ name: 'office-via-firewall', prefix: '10.10.0.0/16', hop: 'VirtualAppliance', ip: '10.100.0.4' }); S.az.pols[0].cols[0].rules[0].ports = '445'; S.az.tests.push({ dest: '10.10.20.5', port: '445', ok: true, viaFw: true }); }
    }
  ];

  window.SCENARIO = {
    id: 'ch-net', title: 'Challenge: the app can\'t reach the file server', guide: 'https://github.com/anujxkumar/azure-firewall-hub-spoke', startClock: 2 * 1440 + 600,
    summary: 'You followed the path hop by hop, found a route pointing at the wrong IP and a firewall rule on the wrong port, fixed both and proved the path works through the firewall.',
    apps: [{ id: 'ticket', name: 'Ticket' }, { id: 'az', name: 'Cloud Portal' }],
    init, steps
  };
})();
