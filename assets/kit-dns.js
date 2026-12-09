/* DNS Manager kit (generic registrar DNS editor) and Terminal kit (PowerShell, only for steps that need it). */
(function () {
  'use strict';
  const TYPES = ['A', 'CNAME', 'MX', 'TXT'];

  E.kits.dns = {
    render(S) {
      const d = S.dns;
      const rows = d.records.map((r) => {
        if (d.edit === r.id) {
          return '<tr class="editing"><td colspan="6"><form class="row wrap"><b>' + esc(r.type) + '</b><span class="mono">' + esc(r.name) + '</span>' +
            (r.type === 'MX' ? '<label class="fl inl">Priority<input class="in sm" name="prio" value="' + esc(r.prio) + '" type="number"></label>' : '') +
            '<label class="fl inl grow">Value<input class="in mono" name="value" value="' + esc(r.value) + '" data-h="dnsval"></label>' +
            '<label class="fl inl">TTL<input class="in sm" name="ttl" value="' + esc(r.ttl) + '" type="number"></label>' +
            '<button class="btn pri" data-act="dns.save" data-arg="' + r.id + '" data-h="dnssave">Save</button><button class="btn" data-act="dns.cancel">Cancel</button></form></td></tr>';
        }
        return '<tr><td>' + esc(r.type) + '</td><td class="mono">' + esc(r.name) + '</td><td>' + (r.type === 'MX' ? esc(r.prio) : '') + '</td><td class="mono wrapv">' + esc(r.value) + '</td><td>' + esc(r.ttl) + '</td>' +
          '<td class="nowrap"><button class="btn link" data-act="dns.edit" data-arg="' + r.id + '" data-h="dnsedit-' + r.tag + '">Edit</button><button class="btn link danger" data-act="dns.del" data-arg="' + r.id + '" data-h="dnsdel-' + r.tag + '">Delete</button></td></tr>';
      }).join('');
      const add = d.adding ? '<form class="box row wrap"><label class="fl inl">Type<select class="in" name="type">' + TYPES.map((t) => '<option>' + t + '</option>').join('') + '</select></label>' +
        '<label class="fl inl">Name<input class="in sm2" name="name" value="@" data-h="dnsname"></label><label class="fl inl">Priority (MX)<input class="in sm" name="prio" value="0" type="number"></label>' +
        '<label class="fl inl grow">Value<input class="in mono" name="value" data-h="dnsaddval"></label><label class="fl inl">TTL<input class="in sm" name="ttl" value="3600" type="number"></label>' +
        '<button class="btn pri" data-act="dns.add" data-h="dnsaddsave">Add record</button><button class="btn" data-act="dns.cancel">Cancel</button></form>' : '';
      return '<div class="k-top dns"><span class="kt">DNS Manager <span class="kmod">like your DNS host\'s records page</span></span><span class="kmut">DNS host: dnshost-demo.net</span><span class="ku">Zone: ' + esc(S.mainDomain) + '</span></div>' +
        '<div class="k-body"><section class="k-main wide"><div class="crumb">Domains › ' + esc(S.mainDomain) + ' › DNS records</div><h3 class="ph">DNS records</h3>' +
        '<div class="real"><b>In the real world:</b> wherever the domain\'s DNS is hosted: the registrar (GoDaddy, Namecheap…) or a DNS service (Cloudflare, Azure DNS). Not sure where? Run <span class="mono">Resolve-DnsName ' + esc(S.mainDomain) + ' -Type NS</span>.</div>' +
        '<div class="tb"><button class="btn tool" data-act="dns.new" data-h="dnsadd">+ Add record</button></div>' + add +
        '<table class="tbl"><thead><tr><th>Type</th><th>Name</th><th>Priority</th><th>Value</th><th>TTL</th><th></th></tr></thead><tbody>' + rows + '</tbody></table>' +
        '<p class="note">Changes go live within a few minutes. Other resolvers may keep the old answer until the TTL runs out.</p></section></div>';
    },
    actions: {
      new(S) { S.dns.adding = true; S.dns.edit = null; },
      cancel(S) { S.dns.adding = false; S.dns.edit = null; },
      edit(S, id) { S.dns.edit = +id; S.dns.adding = false; },
      del(S, id, fd, E) { const r = S.dns.records.find((x) => x.id === +id); S.dns.records = S.dns.records.filter((x) => x.id !== +id); E.toast(r.type + ' record ' + r.name + ' deleted.'); },
      save(S, id, fd, E) {
        const r = S.dns.records.find((x) => x.id === +id);
        r.value = (fd.value || '').trim(); r.ttl = +fd.ttl || 3600; if (r.type === 'MX') r.prio = +fd.prio || 0;
        r.at = S.clock; r.tag = S.tagFor(r);
        S.dns.edit = null;
        E.toast(r.type + ' record saved.');
      },
      add(S, a, fd, E) {
        const v = (fd.value || '').trim();
        if (!v) return E.toast('Enter a value.', 'warn');
        const name = (fd.name || '@').trim() || '@';
        const r = { id: S.dns.nextId++, type: fd.type, name, prio: +fd.prio || 0, value: v, ttl: +fd.ttl || 3600, at: S.clock };
        r.tag = S.tagFor(r);
        S.dns.records.push(r);
        S.dns.adding = false;
        E.toast(fd.type + ' record added.');
      }
    }
  };

  /* Terminal */
  function out(S, txt, cls) { S.term.lines.push({ txt, cls: cls || '' }); }

  E.kits.term = {
    render(S) {
      const cur = document.getElementById('termin');
      if (cur && !S.term.set) S.term.prefill = cur.value;
      S.term.set = false;
      const lines = S.term.lines.map((l) => '<div class="tl ' + l.cls + '">' + esc(l.txt) + '</div>').join('');
      return '<div class="k-top term"><span class="kt">Terminal · PowerShell 7 <span class="kmod">with the ExchangeOnlineManagement module</span></span><span class="ku">' + (S.term.connected ? 'Connected: Exchange Online (Fabrikam)' : 'Not connected') + '</span></div>' +
        '<div class="termwin" id="termwin">' + lines +
        '<div class="tin"><span class="ps">PS C:\\migration&gt;</span><input id="termin" class="termin" data-enter="term.run" value="' + esc(S.term.prefill || '') + '" aria-label="PowerShell command" autocomplete="off" spellcheck="false" data-h="term"></div></div>';
    },
    after(S, root) {
      const w = root.querySelector('#termwin'); if (w) w.scrollTop = w.scrollHeight;
      const i = root.querySelector('#termin'); if (i && !S.term.noFocus) i.focus();
    },
    actions: {
      run(S, a, fd, E, form, el) {
        const cmd = (el && el.value || '').trim();
        S.term.prefill = ''; S.term.set = true;
        out(S, 'PS C:\\migration> ' + cmd, 'cmd');
        if (!cmd) return;
        S.runCommand(S, cmd, (t, c) => out(S, t, c), E);
      }
    }
  };
})();

/* Lookup Tool kit: an online DNS / WHOIS lookup, explained in plain words. */
(function () {
  'use strict';
  const TYPES = [['NS', 'NS · who hosts the DNS'], ['MX', 'MX · where email goes'], ['TXT', 'TXT · SPF and ownership notes'], ['CNAME', 'CNAME · nicknames (Outlook, DKIM)'], ['A', 'A · the website address'], ['WHOIS', 'WHOIS · who sold the domain, expiry date'], ['ALL', 'All common records (snapshot)']];
  const PLAIN = {
    NS: 'Name servers are the company that keeps this domain\'s "contacts list" (its DNS records). Every DNS change has to be made <b>there</b>, so this tells you where to log in. In this simulation that\'s the <b>DNS Manager</b> tab.',
    MX: 'MX means "mail exchanger": the address the internet\'s post office uses to deliver this domain\'s email. The lowest number is tried first. Changing MX is the moment new mail starts arriving somewhere else.',
    TXT: 'TXT records are notes stuck to the domain. One starting with <b>v=spf1</b> lists who may send email as this domain (it helps stop fakes). One starting with <b>MS=</b> proves to Microsoft that you own the domain.',
    CNAME: 'A CNAME is a nickname that points to another name. <b>autodiscover</b> helps Outlook find the mailbox by itself. <b>selector1/selector2._domainkey</b> are DKIM: a digital signature that proves email really came from you.',
    A: 'An A record is the website\'s street address (an IP address). A mailbox migration doesn\'t touch it. Leave it alone, or the website goes offline.',
    WHOIS: 'WHOIS shows who sold the domain (the <b>registrar</b>) and when it <b>expires</b>. The registrar can be a different company from the DNS host. If the domain expires mid-project, email and the website both stop, so always check the date.'
  };
  function change(x) {
    if (x.type === 'MX') return 'Yes: will point to Microsoft';
    if (x.type === 'TXT' && /^v=spf1/i.test(x.value)) return 'Yes: remove the old filter';
    if (x.type === 'TXT' && /^MS=/i.test(x.value)) return 'Yes: old tenant\'s proof, delete later';
    if (x.type === 'CNAME' && /_domainkey/.test(x.name)) return 'Yes: new tenant\'s DKIM values';
    return 'No';
  }

  function lookup(S, type, name) {
    name = (name || '').trim().toLowerCase().replace(/\.$/, '');
    const dom = S.mainDomain;
    if (type === 'WHOIS') {
      if (name !== dom) return { err: 'This simulation only knows ' + dom + '.' };
      return { whois: S.whois };
    }
    if (type === 'NS') return name === dom ? { rows: S.dns.ns.map((n) => ({ type: 'NS', name: dom, value: n })) } : { err: 'No NS records found for ' + name + ' in this simulation.' };
    const host = name === dom ? '@' : name.endsWith('.' + dom) ? name.slice(0, -(dom.length + 1)) : null;
    if (host === null) return { err: 'This simulation only knows ' + dom + ' and its sub-names (like autodiscover.' + dom + ').' };
    const live = S.dns.records.filter((r) => S.clock - r.at >= 5);
    if (type === 'ALL') return { rows: S.dns.ns.map((n) => ({ type: 'NS', name: dom, value: n })).concat(live.map((r) => ({ type: r.type, name: r.name === '@' ? dom : r.name + '.' + dom, value: r.value, prio: r.prio, ttl: r.ttl }))), all: true };
    const rows = live.filter((r) => r.type === type && r.name === host).map((r) => ({ type: r.type, name: name, value: r.value, prio: r.prio, ttl: r.ttl }));
    if (!rows.length) return { err: 'No ' + type + ' record found for ' + name + '.' + (type === 'CNAME' && host === '@' ? ' CNAMEs live on sub-names: try autodiscover.' + dom + ' or selector1._domainkey.' + dom + '.' : '') };
    return { rows };
  }

  E.kits.lookup = {
    render(S) {
      const k = S.lk;
      let res = '';
      if (k.res) {
        const r = k.res;
        if (r.err) res = '<div class="errbox">' + esc(r.err) + '</div>';
        else if (r.whois) {
          const w = r.whois;
          res = '<table class="tbl small"><tbody><tr><th>Domain</th><td>' + esc(S.mainDomain) + '</td></tr><tr><th>Registrar (where it was bought)</th><td>' + esc(w.registrar) + '</td></tr><tr><th>Registered on</th><td>' + esc(w.created) + '</td></tr><tr><th>Expires on</th><td><b>' + esc(w.expires) + '</b></td></tr><tr><th>Name servers (DNS host)</th><td class="mono">' + esc(S.dns.ns.join(', ')) + '</td></tr></tbody></table>';
        } else {
          res = '<table class="tbl small"><thead><tr><th>Type</th><th>Name</th>' + (r.rows.some((x) => x.type === 'MX') ? '<th>Priority</th>' : '') + '<th>Value</th>' + (r.all ? '<th>Changes in this project?</th>' : '') + '</tr></thead><tbody>' +
            r.rows.map((x) => '<tr><td>' + esc(x.type) + '</td><td class="mono">' + esc(x.name) + '</td>' + (r.rows.some((y) => y.type === 'MX') ? '<td>' + (x.type === 'MX' ? esc(x.prio) : '') + '</td>' : '') + '<td class="mono wrapv">' + esc(x.value) + '</td>' + (r.all ? '<td>' + (change(x) === 'No' ? '<span class="muted">No</span>' : '<b>' + esc(change(x)) + '</b>') + '</td>' : '') + '</tr>').join('') + '</tbody></table>' +
            (r.all ? '<div class="row"><button class="btn pri" data-act="lk.snap" data-h="lksnap">Save snapshot (dns-before.csv)</button>' + (k.snap ? '<span class="pill ok">Saved: you can always compare against it, or undo a mistake</span>' : '') + '</div>' : '');
        }
        if (!r.err && k.res.type !== 'ALL') res += '<div class="plain"><b>In plain words:</b> ' + PLAIN[k.res.type] + '</div>';
        if (!r.err && k.res.type === 'ALL') res += '<div class="plain"><b>Why save a snapshot?</b> Before you change anything, write down what was there. If something breaks, you can put the old value back in a minute.</div>';
      }
      return '<div class="k-top lk"><span class="kt">Lookup Tool <span class="kmod">like MXToolbox, whatsmydns.net or nslookup</span></span><span class="ku">Asks the public internet, like any outsider would</span></div>' +
        '<div class="k-body"><section class="k-main wide"><h3 class="ph">DNS and WHOIS lookup</h3>' +
        '<div class="real"><b>In the real world:</b> free websites such as MXToolbox (mxtoolbox.com), whatsmydns.net or Google Admin Toolbox Dig, and lookup.icann.org for WHOIS. On a Windows PC: <span class="mono">nslookup -type=mx contoso.com</span> or <span class="mono">Resolve-DnsName contoso.com -Type MX</span>.</div>' +
        '<form class="box row wrap"><label class="fl inl grow">Domain or name<input class="in mono" name="q" value="' + esc(k.q) + '" data-h="lkq"></label>' +
        '<label class="fl inl">What to look up<select class="in" name="t" data-h="lktype">' + TYPES.map(([v, l]) => '<option value="' + v + '" ' + (v === k.type ? 'selected' : '') + '>' + esc(l) + '</option>').join('') + '</select></label>' +
        '<button class="btn pri" data-act="lk.go" data-h="lkgo">Look up</button></form>' +
        (k.res ? '<h4 class="rh">Result: ' + esc(k.res.type === 'ALL' ? 'all common records' : k.res.type) + ' for ' + esc(k.res.q) + '</h4>' + res : '<p class="note">Pick what to look up and press Look up. Start with <b>NS</b>: it tells you who hosts the DNS.</p>') +
        '</section></div>';
    },
    actions: {
      go(S, a, fd) {
        const t = fd.t || 'NS', q = (fd.q || '').trim();
        S.lk.q = q; S.lk.type = t;
        const r = lookup(S, t, q);
        r.type = t; r.q = q;
        S.lk.res = r;
        if (!r.err) {
          S.lk.done[t] = true;
          if (t === 'MX' && q.toLowerCase() === S.mainDomain && S.onMxLookup) S.onMxLookup(S);
        }
      },
      snap(S, a, fd, E) { S.lk.snap = true; E.toast('dns-before.csv saved (simulated).'); }
    }
  };
})();
E.kits.lk = E.kits.lookup;
