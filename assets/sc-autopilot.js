/* Scenario: Windows Autopilot and Intune rollout for new laptops. Fictional company. */
(function () {
  'use strict';
  const GUIDE = 'https://github.com/anujxkumar/autopilot-hash-and-hybrid-join-recovery';
  const RULE = '(device.devicePhysicalIDs -any (_ -startsWith "[ZTDid]"))';
  const TEST = '7HX2K93';

  function init() {
    return {
      in: { page: 'home', devices: [], groups: [], profile: null, profErr: null, esp: {}, apps: [], comp: [], conf: [], enrolled: [] },
      oobe: { stage: 'off', serial: TEST, p: 0, cmdLines: [], name: '' }
    };
  }
  const dyn = (S) => S.in.groups.find((g) => g.dynamic && g.rule === RULE);
  const pg = (S) => S.in.profile && S.in.profile.group ? S.in.groups.find((g) => g.name === S.in.profile.group) : null;

  const helpers = {
    supplierCsv(S) {
      const out = [];
      for (let i = 0; i < 25; i++) { const s = i === 0 ? TEST : (8 + i) + 'HX' + (100 + i * 7) + 'K'; if (i === 0 && S.breakIt) { S.flags.hashFault = true; continue; } out.push({ serial: s, make: 'Dell Inc.', model: 'Latitude 7450', tag: '', profile: null }); }
      return out;
    },
    applyProfiles(S) { const g = pg(S); S.in.devices.forEach((d) => { d.profile = g && g.dynamic && g.rule === RULE ? S.in.profile.name : null; }); },
    oobeKnown(S) { const d = S.in.devices.find((x) => x.serial === TEST); return !!d && !!d.profile; },
    finishEnrol(S) {
      const p = S.in.profile, g = pg(S);
      const t = p.nameT && p.nameT !== '(Windows default)' ? p.nameT : 'DESKTOP-%RAND:7%';
      const name = t.replace(/%SERIAL%/g, TEST).replace(/%RAND:(\d+)%/g, (m, d) => 'K4Q8Z2M9X'.slice(0, +d));
      const apps = S.in.apps.filter((a) => g && a.group === g.name).map((a) => a.name.split(' (')[0]);
      const enc = S.in.conf.some((c) => c.encrypt && g && c.group === g.name);
      const compPol = S.in.comp.find((c) => g && c.group === g.name);
      S.oobe.name = name;
      S.in.enrolled = S.in.enrolled.filter((d) => d.serial !== TEST);
      S.in.enrolled.push({ serial: TEST, name, user: 'jordan.lee@contoso-demo.com', join: p.join, compliant: !!compPol && (!compPol.bitlocker || enc), apps });
    }
  };

  E.kits.brief = {
    render(S) {
      S.seen.brief = true;
      return '<div class="k-top brief"><span class="kt">Project brief</span><span class="ku">From: Contoso IT · To: you</span></div><div class="k-body"><section class="k-main wide doc">' +
        '<h3 class="ph">Contoso: 25 new laptops, zero-touch</h3><p>25 new laptops are being shipped from our supplier straight to people\'s homes. We want each person to open the box, connect to Wi-Fi, sign in, and get a ready, secure work laptop, without IT touching it.</p>' +
        '<table class="tbl small"><tbody><tr><th>Laptops</th><td>25 × Dell Latitude 7450 (supplier sends the hardware hashes as a CSV)</td></tr><tr><th>Accounts</th><td>Cloud-only, Microsoft Entra ID (no office servers any more)</td></tr><tr><th>Must have</th><td>Microsoft 365 Apps, Company Portal, BitLocker encryption</td></tr><tr><th>Users</th><td>Standard users (not local admins)</td></tr><tr><th>Test user</th><td>jordan.lee@contoso-demo.com, laptop serial ' + TEST + '</td></tr></tbody></table>' +
        '<div class="real"><b>In real life:</b> ask the supplier to register the devices for you (most big vendors can), and always pilot with a few laptops before shipping all of them.</div></section></div>';
    },
    actions: {}
  };

  const steps = [
    {
      title: 'Understand zero-touch setup', app: 'brief',
      intro: 'Windows Autopilot lets a brand-new laptop set itself up for a company the first time it connects to the internet. Intune then installs apps and security settings. Nobody in IT has to touch it.',
      tasks: [
        { id: 'b', text: 'Read the <b>Brief</b>', done: (S) => !!S.seen.brief, hint: { app: 'brief' } },
        { id: 'q1', text: 'How should these laptops join?', q: { type: 'choice', options: ['Microsoft Entra joined', 'Microsoft Entra hybrid joined'], check: (v) => v === 'Microsoft Entra joined', wrong: 'Hybrid join needs an on-premises Active Directory, and Contoso has none any more.' }, done: (S) => S.answers.q1 === 'Microsoft Entra joined' },
        { id: 'q2', text: 'What is a hardware hash?', q: { type: 'choice', options: ['A password for the laptop', 'A unique fingerprint of the laptop\'s hardware', 'The Windows licence key'], check: (v) => v.startsWith('A unique'), wrong: 'It identifies the exact device, so Autopilot can recognise it.' }, done: (S) => String(S.answers.q2 || '').startsWith('A unique') }
      ],
      learn: '<p><b>The journey:</b> supplier sends hashes → you import them into Intune → you build a profile, apps and settings → the user unboxes, connects to Wi-Fi and signs in → the laptop sets itself up.</p><p><b>Entra joined vs hybrid joined:</b> Entra joined laptops belong only to the cloud: simple, and they work from anywhere. Hybrid joined also join an office Active Directory, which needs a line of sight to a domain controller and is harder to troubleshoot.</p>',
      tip: 'Choose Entra joined for new laptops whenever the customer\'s apps allow it. Most hybrid-join headaches simply disappear.',
      auto(S) { S.seen.brief = true; S.answers.q1 = 'Microsoft Entra joined'; S.answers.q2 = 'A unique fingerprint of the laptop\'s hardware'; }
    },
    {
      title: 'Import the hardware hashes', app: 'in',
      enter(S) { S.in.page = 'ap'; },
      intro: 'Import the supplier\'s CSV so Autopilot knows these 25 laptops belong to Contoso.',
      tasks: [
        { id: 'i', text: 'Windows Autopilot devices › <b>Import</b> the CSV', done: (S) => S.in.devices.length > 0, hint: { app: 'in', nav: (S) => { S.in.page = 'ap'; }, h: 'in-nav-ap in-import' } },
        { id: 'q', text: 'How many devices were imported?', q: { type: 'input', placeholder: 'number', check: (v) => +v === window.E.S.in.devices.length, wrong: 'Count the rows in the list.' }, done: (S) => S.in.devices.length > 0 && +S.answers.q === S.in.devices.length, hint: { app: 'in', nav: (S) => { S.in.page = 'ap'; } } }
      ],
      learn: '<p><b>Where:</b> Devices › Windows › Enrollment › Devices › Import.</p><p><b>Where hashes come from:</b> the supplier (best), or the device itself with a small PowerShell script (<span class="mono">Get-WindowsAutopilotInfo</span>) for laptops you already have.</p><p><b>Count them:</b> if you ordered 25 and see 24, find out which one is missing <i>before</i> it reaches someone\'s home.</p>',
      tip: 'Keep the supplier\'s CSV with the order. It\'s the list you check against when a laptop doesn\'t behave.',
      auto(S) { if (!S.in.devices.length) S.in.devices = helpers.supplierCsv(S); S.answers.q = String(S.in.devices.length); }
    },
    {
      title: 'A group that fills itself', app: 'in',
      enter(S) { S.in.page = 'groups'; },
      intro: 'Settings are given to groups, not to single laptops. A <b>dynamic</b> group adds every Autopilot laptop automatically, now and in the future.',
      tasks: [
        { id: 'g', text: 'Create dynamic device group <b>Autopilot-Devices</b> with the rule for all Autopilot devices', done: (S) => !!dyn(S), hint: { app: 'in', nav: (S) => { S.in.page = 'groups'; }, h: 'gr-name gr-type gr-rule gr-go' } }
      ],
      learn: '<p><b>The rule</b> <span class="mono">' + esc(RULE) + '</span> means: any device that has an Autopilot ID. ZTD stands for Zero Touch Deployment.</p><p><b>Assigned vs dynamic:</b> an assigned group only has who you add by hand. With 25 laptops now and more next year, dynamic saves the work and the mistakes.</p>',
      tip: 'Dynamic groups can take a few minutes to update. If a new laptop doesn\'t get its profile yet, give it time before you change anything.',
      auto(S) { if (!dyn(S)) S.in.groups.push({ name: 'Autopilot-Devices', dynamic: true, rule: RULE }); }
    },
    {
      title: 'The Autopilot profile', app: 'in',
      enter(S) { S.in.page = 'prof'; },
      intro: 'The deployment profile decides what the setup screens look like and how the laptop joins: user-driven, Entra joined, users as standard users, and a company naming pattern.',
      tasks: [
        { id: 'p', text: 'Create a profile: <b>User-driven</b>, <b>Microsoft Entra joined</b>, <b>Standard</b> user, name template like <b>CON-%RAND:5%</b>', done: (S) => { const p = S.in.profile; return !!p && p.mode === 'User-driven' && p.join === 'Microsoft Entra joined' && p.acct === 'Standard' && p.nameT !== '(Windows default)'; }, hint: { app: 'in', nav: (S) => { S.in.page = 'prof'; }, h: 'pr-mode pr-join pr-acct pr-namet pr-go', text: 'Names can be at most 15 characters. A serial number is often 7–10 characters, so CON-%SERIAL% may be too long; CON-%RAND:5% is safe.' } },
        { id: 'a', text: '<b>Assign</b> it to Autopilot-Devices, then check every device shows the profile', done: (S) => S.in.devices.length > 0 && S.in.devices.every((d) => d.profile), hint: { app: 'in', nav: (S) => { S.in.page = 'prof'; }, h: 'pr-assign pr-assign-go in-nav-ap' } }
      ],
      learn: '<p><b>User-driven</b>: the user signs in during setup and the laptop becomes theirs. <b>Self-deploying</b> is for shared kiosks with no user.</p><p><b>Standard user:</b> people can\'t install random software or turn security off. Fewer tickets, fewer risks.</p><p><b>Device names:</b> up to 15 characters. <span class="mono">%SERIAL%</span> inserts the serial number, <span class="mono">%RAND:5%</span> five random characters.</p>',
      tip: 'A laptop only gets its profile at first start if the assignment finished before. Assign profiles days before devices ship.',
      auto(S) { if (!dyn(S)) S.in.groups.push({ name: 'Autopilot-Devices', dynamic: true, rule: RULE }); S.in.profile = { name: 'Contoso Standard', mode: 'User-driven', join: 'Microsoft Entra joined', acct: 'Standard', nameT: 'CON-%RAND:5%', group: dyn(S).name }; helpers.applyProfiles(S); }
    },
    {
      title: 'The setup progress screen (ESP)', app: 'in',
      enter(S) { S.in.page = 'esp'; },
      intro: 'Make the laptop wait on a progress screen until its apps and security are in place, so the user never gets a half-ready desktop.',
      tasks: [
        { id: 'e', text: 'Enrollment Status Page: <b>show progress</b> = Yes and <b>block until required apps are installed</b> = Yes', done: (S) => S.in.esp.show === 'Yes' && S.in.esp.block === 'Yes', hint: { app: 'in', nav: (S) => { S.in.page = 'esp'; }, h: 'esp-show esp-block esp-go' } }
      ],
      learn: '<p><b>Why block?</b> Without it, the user reaches the desktop while BitLocker and Office are still installing, and the first thing they see is missing apps. With it, they wait a few more minutes and get a finished laptop.</p><p>Keep the list of blocking apps short: one slow app makes everyone wait.</p>',
      tip: 'Tell users in the welcome email that setup takes 20–40 minutes, so they don\'t switch it off halfway.',
      auto(S) { S.in.esp = { show: 'Yes', block: 'Yes', group: 'All devices' }; }
    },
    {
      title: 'Apps', app: 'in',
      enter(S) { S.in.page = 'apps'; },
      intro: 'Choose what every laptop gets automatically.',
      tasks: [
        { id: 'm', text: 'Add <b>Microsoft 365 Apps</b> as Required for Autopilot-Devices', done: (S) => S.in.apps.some((a) => /Microsoft 365/.test(a.name) && dyn(S) && a.group === dyn(S).name), hint: { app: 'in', nav: (S) => { S.in.page = 'apps'; }, h: 'ap-app ap-group ap-go' } },
        { id: 'c', text: 'Add <b>Company Portal</b> as Required for Autopilot-Devices', done: (S) => S.in.apps.some((a) => /Company Portal/.test(a.name) && dyn(S) && a.group === dyn(S).name), hint: { app: 'in', nav: (S) => { S.in.page = 'apps'; }, h: 'ap-app ap-group ap-go' } }
      ],
      learn: '<p><b>Microsoft 365 Apps</b> = Outlook, Word, Excel, Teams and friends. <b>Company Portal</b> is the company\'s app store, where users install optional apps themselves and see if their device is compliant.</p><p>Assign to the <b>device</b> group so the apps install during setup, before anyone signs in to the desktop.</p>',
      tip: 'Install only the essentials during setup. Everything else can be "Available" in Company Portal.',
      auto(S) { const g = dyn(S).name; [['Microsoft 365 Apps for Windows', 'Microsoft 365 Apps'], ['Company Portal (Microsoft Store app)', 'Microsoft Store app']].forEach(([n, t]) => { const a = S.in.apps.find((x) => x.name === n); if (a) a.group = g; else S.in.apps.push({ name: n, type: t, group: g }); }); }
    },
    {
      title: 'Security: encrypt and check', app: 'in',
      enter(S) { S.in.page = 'conf'; },
      intro: 'If a laptop is lost on a train, encryption means nobody can read its disk. One profile <b>turns BitLocker on</b>; one policy <b>checks</b> it\'s really on.',
      tasks: [
        { id: 'c', text: 'Configuration profile: <b>encrypt with BitLocker</b>, assigned to Autopilot-Devices', done: (S) => S.in.conf.some((c) => c.encrypt && dyn(S) && c.group === dyn(S).name), hint: { app: 'in', nav: (S) => { S.in.page = 'conf'; }, h: 'in-nav-conf cf-enc cf-group cf-go' } },
        { id: 'p', text: 'Compliance policy: <b>require BitLocker</b>, assigned to Autopilot-Devices', done: (S) => S.in.comp.some((c) => c.bitlocker && dyn(S) && c.group === dyn(S).name), hint: { app: 'in', nav: (S) => { S.in.page = 'comp'; }, h: 'in-nav-comp cp-bl cp-group cp-go' } }
      ],
      learn: '<p><b>Configuration profile</b> = "do this to the device" (turn BitLocker on, save the recovery key to Entra ID).</p><p><b>Compliance policy</b> = "check the device". A non-compliant device can be blocked from email and files with Conditional Access until it\'s fixed.</p>',
      tip: 'Test that you can find a BitLocker recovery key in Entra ID before you need one for a locked-out user.',
      auto(S) { const g = dyn(S).name; if (!S.in.conf.some((c) => c.encrypt)) S.in.conf.push({ name: 'Contoso BitLocker', encrypt: true, settings: 'BitLocker: encrypt silently', group: g }); if (!S.in.comp.some((c) => c.bitlocker)) S.in.comp.push({ name: 'Contoso Windows baseline', bitlocker: true, rules: 'BitLocker, Firewall, Antivirus', group: g }); }
    },
    {
      title: 'Unbox the test laptop', app: 'oobe',
      breakNote: 'the supplier\'s list might not be complete.',
      intro: 'Be Jordan: open the box, power on, connect to Wi-Fi and sign in. If you don\'t see "Welcome to Contoso", Autopilot doesn\'t know this laptop yet.',
      tasks: [
        { id: 's', text: 'Power on and go through setup until <b>Welcome to Contoso</b>, then sign in', done: (S) => ['esp', 'desktop'].includes(S.oobe.stage), hint: { app: 'oobe', h: 'oo-power oo-yes oo-wifi oo-signin oo-shift oo-capture', text: 'If you see plain Windows setup instead, press Shift+F10 and upload this laptop\'s hash, then power on again.' } },
        { id: 'd', text: 'Wait for the Enrollment Status Page to finish: <b>desktop ready</b>', done: (S) => S.oobe.stage === 'desktop', hint: { app: 'oobe' } }
      ],
      learn: '<p><b>What happens behind the screen:</b> at Wi-Fi, the laptop sends its hash to Microsoft. If it\'s registered, setup switches to the company\'s branded sign-in. After sign-in, it joins Entra ID, enrols in Intune, and the ESP waits for policies and apps.</p><p><b>Shift+F10</b> opens a command prompt during setup. Engineers use it to capture a missing hash or check the network.</p>',
      tip: 'Do the first unboxing yourself, on a normal home Wi-Fi, exactly like a user would. Corporate networks can hide problems.',
      auto(S) { if (!helpers.oobeKnown(S)) { S.in.devices.push({ serial: TEST, make: 'Dell Inc.', model: 'Latitude 7450', tag: 'Contoso', profile: null }); helpers.applyProfiles(S); S.flags.hashFixed = true; } helpers.finishEnrol(S); S.oobe.stage = 'desktop'; S.clock += 45; }
    },
    {
      title: 'Check and roll out', app: 'in',
      enter(S) { S.in.page = 'all'; },
      intro: 'Confirm in Intune that the test laptop is enrolled, compliant and has its apps. Then plan the rest.',
      tasks: [
        { id: 'c', text: 'All devices: the test laptop is <b>Compliant</b> with Microsoft 365 Apps and Company Portal', done: (S) => S.in.enrolled.some((d) => d.compliant && d.apps.length >= 2) && !!S.seen['in:all'], hint: { app: 'in', nav: (S) => { S.in.page = 'all'; }, h: 'in-nav-all' } },
        { id: 'k1', check: true, text: 'Pilot with 3 users for a week before shipping the other 22', done: (S) => !!S.checks.k1 },
        { id: 'k2', check: true, text: 'Welcome email sent: what to expect, how long setup takes, who to call', done: (S) => !!S.checks.k2 },
        { id: 'k3', check: true, text: 'Windows Update rings set up (pilot first, everyone a week later)', done: (S) => !!S.checks.k3 }
      ],
      learn: '<p><b>Not compliant?</b> Usually BitLocker is still encrypting, or a policy hasn\'t arrived yet. Wait 15 minutes and sync before you dig deeper.</p><p><b>Pilot first:</b> a mistake in a profile affects every laptop. Three people finding it is much better than twenty-five.</p>',
      tip: 'Write down how long the pilot setups took. It\'s the number you put in the welcome email.',
      auto(S) { S.seen['in:all'] = true; ['k1', 'k2', 'k3'].forEach((k) => { S.checks[k] = true; }); }
    }
  ];

  window.SCENARIO = {
    id: 'autopilot', title: 'Autopilot and Intune: zero-touch laptops', guide: GUIDE, startClock: 540,
    summary: '25 laptops registered with Autopilot, a dynamic group, a user-driven Entra-joined profile, a blocking Enrollment Status Page, apps and BitLocker in place, and a test laptop that set itself up from the box.',
    apps: [{ id: 'brief', name: 'Brief' }, { id: 'in', name: 'Intune admin center' }, { id: 'oobe', name: 'New laptop' }],
    init: () => Object.assign(init(), helpers), steps,
    faultStats(S) { return S.flags.hashFault ? [S.flags.hashFixed && S.oobe.stage === 'desktop' ? 1 : 0, 1] : [0, 0]; }
  };
})();
