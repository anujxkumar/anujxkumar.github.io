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
      return '<div class="k-top dns"><span class="kt">DNS Manager <span class="kmod">like your DNS host\'s records page</span></span><span class="kmut">registrar-demo.net</span><span class="ku">Zone: ' + esc(S.mainDomain) + '</span></div>' +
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
