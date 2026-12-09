/* Challenge: email stopped arriving after a DNS "clean-up". Uses the Lookup Tool and DNS Manager kits. */
(function () {
  'use strict';
  const DOM = 'contoso-demo.com', MX = 'contoso-demo-com.mail.protection.outlook.com';
  const mxRecs = (S) => S.dns.records.filter((r) => r.type === 'MX' && r.name === '@');
  const mxOK = (S) => mxRecs(S).length >= 1 && mxRecs(S).every((r) => r.value.toLowerCase().replace(/\.$/, '') === MX);
  const spf = (S) => S.dns.records.filter((r) => r.type === 'TXT' && /^v=spf1/i.test(r.value));
  const spfOK = (S) => spf(S).length === 1 && /include:spf\.protection\.outlook\.com/i.test(spf(S)[0].value) && /[-~]all$/.test(spf(S)[0].value.trim());

  function init() {
    let id = 1;
    const rec = (type, name, value, prio) => ({ id: id++, type, name, value, prio: prio || 0, ttl: 3600, at: -1000 });
    const S = {
      mainDomain: DOM,
      dns: { ns: ['ns1.dnshost-demo.net', 'ns2.dnshost-demo.net'], nextId: 50, edit: null, adding: false, records: [
        rec('A', '@', '203.0.113.10'), rec('CNAME', 'www', DOM), rec('MX', '@', 'contoso-demo-com.mail.protection.outlook.co', 0),
        rec('TXT', '@', 'v=spf1 include:spf.mailguard-demo.net -all'), rec('CNAME', 'autodiscover', 'autodiscover.outlook.com')
      ] },
      lk: { q: DOM, type: 'MX', res: null, done: {}, snap: false },
      whois: { registrar: 'NameShop Registrar (demo)', created: '2014-03-02', expires: '2027-03-02' },
      sent: []
    };
    S.tagFor = (r) => (r.type === 'TXT' && /^v=spf1/i.test(r.value) ? 'spf' : r.type === 'MX' ? 'mx' : r.type.toLowerCase());
    S.dns.records.forEach((r) => { r.tag = S.tagFor(r); });
    return S;
  }

  E.kits.ticket = {
    render(S) {
      const last = S.sent[0];
      return '<div class="k-top brief"><span class="kt">Support ticket #48213</span><span class="ku">Priority: high</span></div><div class="k-body"><section class="k-main wide doc">' +
        '<h3 class="ph">"Nobody can email us since Friday!"</h3><p>From Contoso\'s office manager: <i>"Customers say their emails to us bounce. And our emails to them land in spam. A contractor tidied up our website settings on Friday."</i></p>' +
        '<div class="box"><b>Test from outside</b><p class="note">Sends a message from an external mailbox to info@contoso-demo.com, and one from info@contoso-demo.com to an external mailbox.</p><button class="btn pri" data-act="ticket.test" data-h="tk-test">Send both test emails</button>' +
        (last ? '<table class="tbl small" style="margin-top:10px"><tbody><tr><th>Inbound</th><td>' + (last.inOk ? '<span class="pill ok">Delivered</span>' : '<span class="pill bad">Bounced</span>') + ' ' + esc(last.inWhy) + '</td></tr><tr><th>Outbound</th><td>' + (last.outOk ? '<span class="pill ok">Inbox, SPF pass</span>' : '<span class="pill bad">Spam folder, SPF fail</span>') + ' ' + esc(last.outWhy) + '</td></tr></tbody></table>' : '') + '</div>' +
        '<div class="real"><b>In real life:</b> ask "what changed, and when?" first. A change on Friday and a problem since Friday is rarely a coincidence.</div></section></div>';
    },
    actions: {
      test(S, a, fd, E) {
        const r = {
          inOk: mxOK(S), inWhy: mxOK(S) ? 'via ' + MX : 'Sender\'s server says: domain\'s mail server ' + (mxRecs(S)[0] ? mxRecs(S)[0].value : '(none)') + ' does not exist.',
          outOk: spfOK(S), outWhy: spfOK(S) ? 'Microsoft 365 is listed in SPF.' : 'The receiving server checked SPF: Microsoft 365 isn\'t listed as allowed to send for contoso-demo.com.'
        };
        S.sent.unshift(r); S.clock += 5;
        if (r.inOk && r.outOk) S.flags.fixed = true;
      }
    }
  };

  const steps = [
    {
      title: 'Find out why mail bounces', app: 'ticket',
      intro: 'A short challenge. Read the ticket, reproduce the problem, then use the Lookup Tool to see what the internet sees.',
      tasks: [
        { id: 't', text: 'Send the <b>test emails</b> to see the problem yourself', done: (S) => S.sent.length > 0, hint: { app: 'ticket', h: 'tk-test' } },
        { id: 'mx', text: 'Lookup Tool: look up the <b>MX</b> record', done: (S) => !!S.lk.done.MX, hint: { app: 'lookup', h: 'lktype lkgo' } },
        { id: 'q', text: 'What\'s wrong with it?', q: { type: 'choice', options: ['Nothing', 'It ends in .co instead of .com', 'The priority should be 10'], check: (v) => v.startsWith('It ends'), wrong: 'Read the value letter by letter.' }, done: (S) => String(S.answers.q || '').startsWith('It ends') }
      ],
      learn: '<p><b>MX</b> tells the world which server accepts mail for the domain. If it names a server that doesn\'t exist, every sender gives up and bounces the message.</p><p>A single missing letter is enough. Copy DNS values, never retype them.</p>',
      tip: 'Before you change anything, write down the current values. You\'ll need them if your fix makes things worse.',
      auto(S) { if (!S.sent.length) E.kits.ticket.actions.test(S, null, {}, E); S.lk.done.MX = true; S.answers.q = 'It ends in .co instead of .com'; }
    },
    {
      title: 'Fix the records', app: 'dns',
      intro: 'Correct MX so mail arrives, and SPF so your own mail isn\'t treated as fake.',
      tasks: [
        { id: 'mx', text: 'DNS Manager: MX = <b>' + MX + '</b>', done: mxOK, hint: { app: 'dns', h: 'dnsedit-mx dnsval dnssave' } },
        { id: 'spf', text: 'SPF must include <b>include:spf.protection.outlook.com</b> (the contractor replaced it with an old filter)', done: spfOK, hint: { app: 'dns', h: 'dnsedit-spf dnsval dnssave', text: 'v=spf1 include:spf.protection.outlook.com -all' } },
        { id: 'ok', text: 'Ticket: send the test emails again: both pass', done: (S) => !!S.flags.fixed, hint: { app: 'ticket', h: 'tk-test' } }
      ],
      learn: '<p><b>SPF</b> is a list of servers allowed to send email for the domain. Receivers check it to spot fakes. If Microsoft 365 isn\'t on the list, your real mail looks fake and goes to spam.</p><p>Changes can take up to the record\'s TTL to reach everyone, so some senders may still see the old answer for an hour.</p>',
      tip: 'Close the ticket with what was wrong, what you changed and when. And suggest the customer limits who can edit DNS.',
      auto(S) { S.dns.records.forEach((r) => { if (r.type === 'MX') r.value = MX; if (r.tag === 'spf') r.value = 'v=spf1 include:spf.protection.outlook.com -all'; }); S.flags.fixed = true; S.sent.unshift({ inOk: true, inWhy: 'via ' + MX, outOk: true, outWhy: 'Microsoft 365 is listed in SPF.' }); }
    }
  ];

  window.SCENARIO = {
    id: 'ch-mail', title: 'Challenge: email stopped after a DNS change', guide: 'https://github.com/anujxkumar/m365-tenant-to-tenant-migration-bittitan', startClock: 4 * 1440 + 570,
    summary: 'You reproduced the problem, read the DNS from the outside, spotted a one-letter typo in MX and a broken SPF record, fixed both and proved it with a test.',
    apps: [{ id: 'ticket', name: 'Ticket' }, { id: 'lookup', name: 'Lookup Tool' }, { id: 'dns', name: 'DNS Manager' }],
    init, steps
  };
})();
