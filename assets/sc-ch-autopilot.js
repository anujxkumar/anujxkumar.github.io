/* Challenge: new laptops show plain Windows setup instead of the company's. Uses the Intune kit with a wrong profile assignment. */
(function () {
  'use strict';
  const RULE = '(device.devicePhysicalIDs -any (_ -startsWith "[ZTDid]"))';
  function init() {
    const devices = [];
    for (let i = 0; i < 12; i++) devices.push({ serial: (30 + i) + 'KP' + (200 + i * 3) + 'Z', make: 'Lenovo', model: 'ThinkPad T14', tag: '', profile: null });
    const S = {
      in: { page: 'ap', devices, groups: [{ name: 'Autopilot-Pilot', dynamic: false, rule: '', members: 0 }], profile: { name: 'Contoso Standard', mode: 'User-driven', join: 'Microsoft Entra joined', acct: 'Standard', nameT: 'CON-%RAND:5%', group: 'Autopilot-Pilot' }, profErr: null, esp: { show: 'Yes', block: 'Yes' }, apps: [], comp: [], conf: [], enrolled: [] }
    };
    S.applyProfiles = (S) => { const g = S.in.groups.find((x) => x.name === S.in.profile.group); S.in.devices.forEach((d) => { d.profile = g && g.dynamic && g.rule === RULE ? S.in.profile.name : null; }); };
    S.supplierCsv = () => [];
    return S;
  }
  E.kits.ticket = {
    render(S) {
      return '<div class="k-top brief"><span class="kt">Support ticket #48402</span><span class="ku">Priority: medium</span></div><div class="k-body"><section class="k-main wide doc">' +
        '<h3 class="ph">"New laptops show the normal Windows setup"</h3><p>From the service desk: <i>"12 new ThinkPads were imported into Autopilot last week. Users say setup asks \'personal or work?\' and never shows Contoso. The profile exists, we checked!"</i></p>' +
        '<div class="real"><b>Method:</b> a laptop gets the company setup only if it has a profile <i>assigned</i>, and it\'s assigned through a group. Check the device, then the profile, then the group.</div></section></div>';
    },
    actions: {}
  };
  const steps = [
    {
      title: 'Find the broken link', app: 'in',
      intro: 'A short challenge. Follow the chain: device → profile → group.',
      tasks: [
        { id: 'd', text: 'Autopilot devices: what\'s the <b>profile status</b>?', done: (S) => !!S.seen['in:ap'], hint: { app: 'in', nav: (S) => { S.in.page = 'ap'; }, h: 'in-nav-ap' } },
        { id: 'p', text: 'Deployment profiles: which group is it <b>assigned to</b>?', done: (S) => !!S.seen['in:prof'], hint: { app: 'in', nav: (S) => { S.in.page = 'prof'; }, h: 'in-nav-prof' } },
        { id: 'q', text: 'Groups: why does that group give the laptops nothing?', q: { type: 'choice', options: ['It\'s an assigned group with no members', 'The profile is wrong', 'Intune is down'], check: (v) => v.startsWith('It\'s an assigned'), wrong: 'Look at the Membership and Members columns.' }, done: (S) => String(S.answers.q || '').startsWith('It\'s an assigned'), hint: { app: 'in', nav: (S) => { S.in.page = 'groups'; }, h: 'in-nav-groups' } }
      ],
      learn: '<p>Someone made a pilot group and assigned the profile to it, but never added the laptops. An <b>assigned</b> group only contains what you put in by hand.</p>',
      tip: 'When something "exists but doesn\'t apply", check the assignment and its group before anything else.',
      auto(S) { S.seen['in:ap'] = S.seen['in:prof'] = true; S.answers.q = 'It\'s an assigned group with no members'; }
    },
    {
      title: 'Fix it for these and future laptops', app: 'in',
      intro: 'Fix it so every Autopilot laptop gets the profile automatically, now and in future.',
      tasks: [
        { id: 'g', text: 'Create a <b>dynamic</b> device group with the rule for all Autopilot devices', done: (S) => S.in.groups.some((g) => g.dynamic && g.rule === RULE), hint: { app: 'in', nav: (S) => { S.in.page = 'groups'; }, h: 'gr-name gr-type gr-rule gr-go' } },
        { id: 'a', text: 'Change the profile\'s assignment to the new group, then check all 12 show <b>Assigned</b>', done: (S) => S.in.devices.every((d) => d.profile), hint: { app: 'in', nav: (S) => { S.in.page = 'prof'; }, h: 'pr-assign pr-assign-go in-nav-ap' } }
      ],
      learn: '<p>Users who already started setup need to restart the laptop (or reset it) after the profile shows Assigned, because the device asks for its profile at the start of setup.</p>',
      tip: 'Reply to the service desk with the fix and the one action users need: restart the laptop and start setup again.',
      auto(S) { if (!S.in.groups.some((g) => g.dynamic && g.rule === RULE)) S.in.groups.push({ name: 'Autopilot-Devices', dynamic: true, rule: RULE }); S.in.profile.group = 'Autopilot-Devices'; S.applyProfiles(S); }
    }
  ];
  window.SCENARIO = {
    id: 'ch-ap', title: 'Challenge: laptops skip the company setup', guide: 'https://github.com/anujxkumar/autopilot-hash-and-hybrid-join-recovery', startClock: 3 * 1440 + 540,
    summary: 'You followed device → profile → group, found the profile assigned to an empty group, and replaced it with a dynamic group that catches every Autopilot laptop from now on.',
    apps: [{ id: 'ticket', name: 'Ticket' }, { id: 'in', name: 'Intune admin center' }],
    init, steps
  };
})();
