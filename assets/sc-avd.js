/* Scenario: rebuild an Azure Virtual Desktop host pool on Windows 11 with FSLogix profiles. Fictional company. */
(function () {
  'use strict';
  const GUIDE = 'https://github.com/anujxkumar/avd-win11-rebuild-fslogix';
  const CONTRIB = 'Storage File Data SMB Share Contributor';

  function init() {
    return {
      avd: {
        page: 'st', storage: null, rbac: [], image: { vm: false, apps: false, version: null }, pool: null, ag: {}, scaling: null,
        fslogix: { Enabled: '', VHDLocations: '', SizeInMBs: '', IsDynamic: '', DeleteLocalProfileWhenVHDShouldApply: '', FlipFlopProfileDirectoryName: '' },
        oldPool: { name: 'hp-win10-legacy', type: 'Pooled', lb: 'Breadth-first', max: 10, hosts: 3, size: 'Standard_D4s_v3', image: 'Windows 10 Enterprise multi-session', list: [{ name: 'avd-w10-0', sessions: 9 }, { name: 'avd-w10-1', sessions: 8 }, { name: 'avd-w10-2', sessions: 7 }] }
      },
      wapp: { signedIn: false, result: null }
    };
  }
  const v = (S) => S.avd;
  const share = (S) => v(S).storage && v(S).storage.share ? '\\\\' + v(S).storage.name + '.file.core.windows.net\\' + v(S).storage.share : null;
  const rbacOk = (S) => v(S).rbac.some((r) => r.role === CONTRIB && r.group === 'AVD-Users');
  const fslOk = (S) => { const f = v(S).fslogix; return f.Enabled === '1' && share(S) && f.VHDLocations.toLowerCase() === share(S).toLowerCase() && f.IsDynamic === '1' && f.DeleteLocalProfileWhenVHDShouldApply === '1' && +f.SizeInMBs >= 10000; };
  const visible = (S) => !!v(S).pool && v(S).ag.assigned === 'AVD-Users' && !!v(S).ag.ws;

  const helpers = {
    wappDesktops(S) { return visible(S) ? ['Contoso Desktop (Windows 11)'] : []; },
    wappConnect(S) {
      const lines = [{ t: 'Connected to ' + v(S).pool.name + ' · session host avd-w11-1' }];
      const f = v(S).fslogix;
      if (f.Enabled !== '1') return { ok: false, lines: lines.concat({ t: 'Profile: local profile on this host. FSLogix is not enabled, so Jordan\'s settings won\'t follow to tomorrow\'s host.', bad: true }) };
      if (!share(S) || f.VHDLocations.toLowerCase() !== share(S).toLowerCase()) return { ok: false, lines: lines.concat({ t: 'You\'ve been signed in with a temporary profile.', bad: true }, { t: 'FSLogix log: the network path ' + (f.VHDLocations || '(empty)') + ' was not found.', bad: true }) };
      if (!v(S).storage.kerb || !rbacOk(S)) return { ok: false, lines: lines.concat({ t: 'You\'ve been signed in with a temporary profile.', bad: true }, { t: 'FSLogix log: access denied creating the profile disk on ' + share(S) + '.', bad: true }) };
      if (!fslOk(S)) return { ok: false, lines: lines.concat({ t: 'Profile attached, but the settings aren\'t complete. Check every FSLogix value.', bad: true }) };
      S.flags.userOk = true;
      return { ok: true, lines: lines.concat({ t: 'Profile: FSLogix container attached from ' + share(S) + '.' }, { t: 'OneDrive: Desktop, Documents and Pictures backed up (Known Folder Move).' }, { t: 'Outlook and Teams opened with Jordan\'s settings.' }) };
    }
  };

  E.kits.brief = {
    render(S) {
      S.seen.brief = true;
      return '<div class="k-top brief"><span class="kt">Project brief</span><span class="ku">From: Contoso IT · To: you</span></div><div class="k-body"><section class="k-main wide doc">' +
        '<h3 class="ph">Contoso: move our virtual desktops to Windows 11</h3><p>30 staff work on shared virtual desktops in Azure (host pool <b>hp-win10-legacy</b>, Windows 10). Windows 10 is out of support. Please build a new Windows 11 pool, keep everyone\'s settings following them from host to host, and switch people over without a big-bang weekend.</p>' +
        '<table class="tbl small"><tbody><tr><th>Users</th><td>30, in group <b>AVD-Users</b></td></tr><tr><th>Usage</th><td>Office, Teams, one line-of-business app. Weekdays 07:30–18:00.</td></tr><tr><th>Network</th><td>vnet-avd / snet-hosts (already built)</td></tr><tr><th>Devices</th><td>Session hosts join Microsoft Entra ID and enrol in Intune</td></tr><tr><th>Test user</th><td>jordan.lee@contoso-demo.com</td></tr></tbody></table>' +
        '<div class="real"><b>In real life:</b> agree the app list and who tests each app before you build the image. A missing app on day one is the most common complaint.</div></section></div>';
    },
    actions: {}
  };

  const navTo = (p) => (S) => { S.avd.page = p; };
  const steps = [
    {
      title: 'Understand virtual desktops', app: 'brief',
      intro: 'Azure Virtual Desktop gives people a Windows desktop that runs in Azure. They open it from any device with the Windows App. Several people share each virtual machine (a <b>session host</b>).',
      tasks: [
        { id: 'b', text: 'Read the <b>Brief</b>', done: (S) => !!S.seen.brief, hint: { app: 'brief' } },
        { id: 'q1', text: 'Contoso\'s users share hosts and don\'t need their own VM. Which host pool type?', q: { type: 'choice', options: ['Pooled', 'Personal'], check: (x) => x === 'Pooled', wrong: 'Personal gives each user their own VM: expensive for 30 office workers.' }, done: (S) => S.answers.q1 === 'Pooled' },
        { id: 'q2', text: 'In a pooled desktop, how do people\'s settings follow them to a different host each day?', q: { type: 'choice', options: ['They don\'t', 'FSLogix profile containers on a file share', 'Users copy them each morning'], check: (x) => x.startsWith('FSLogix'), wrong: 'A profile tool stores each user\'s profile centrally.' }, done: (S) => String(S.answers.q2 || '').startsWith('FSLogix') }
      ],
      learn: '<p><b>Multi-session:</b> a special Windows 11 edition lets many people sign in to one VM at once, which makes pooled desktops affordable.</p><p><b>The pieces you\'ll build:</b> storage for profiles, a golden image, a host pool of session hosts, FSLogix settings, an application group and workspace (what users see), and a scaling plan (to save money).</p>',
      tip: 'Build the new pool next to the old one. Moving users group by group is much calmer than a big-bang weekend.',
      auto(S) { S.seen.brief = true; S.answers.q1 = 'Pooled'; S.answers.q2 = 'FSLogix profile containers on a file share'; }
    },
    {
      title: 'Storage for user profiles', app: 'avd',
      enter(S) { S.avd.page = 'st'; },
      intro: 'Every user\'s profile will be one disk file on an Azure file share. The share must be fast, reachable with the user\'s own sign-in, and writable by users.',
      tasks: [
        { id: 's', text: 'Create storage account <b>stavdprofiles</b> (<b>Premium · FileStorage</b>) and share <b>profiles</b>', done: (S) => !!v(S).storage && /Premium/.test(v(S).storage.kind) && !!v(S).storage.share, hint: { app: 'avd', nav: navTo('st'), h: 'st-name st-kind st-go st-share st-share-go' } },
        { id: 'k', text: 'Enable <b>Microsoft Entra Kerberos</b> (identity-based access)', done: (S) => !!v(S).storage && v(S).storage.kerb, hint: { app: 'avd', nav: navTo('st'), h: 'st-kerb' } },
        { id: 'r', text: 'Give <b>AVD-Users</b> the role <b>' + CONTRIB + '</b>', done: rbacOk, hint: { app: 'avd', nav: navTo('st'), h: 'st-role st-group st-rbac', text: 'Reader can\'t create profile files. Elevated Contributor would let users change permissions. Contributor is just right.' } }
      ],
      learn: '<p><b>Premium file shares</b> use SSDs. Profiles are opened at every sign-in, and slow storage means slow logons for everyone at 09:00.</p><p><b>Two layers of permission:</b> the Azure role (share level) lets users in. Folder (NTFS) permissions on the share then keep each user out of other people\'s profiles. See the guidebook for the exact folder permissions.</p><p><b>Entra Kerberos</b> lets Entra-joined hosts open the share using the user\'s own sign-in. Check Microsoft\'s current requirements for your identity setup.</p>',
      tip: 'Put the storage account in the same region as the session hosts. Profiles across regions make logons painfully slow.',
      auto(S) { if (!v(S).storage) v(S).storage = { name: 'stavdprofiles', kind: 'Premium · FileStorage', share: 'profiles', kerb: true }; Object.assign(v(S).storage, { share: v(S).storage.share || 'profiles', kerb: true }); if (!rbacOk(S)) v(S).rbac.push({ role: CONTRIB, group: 'AVD-Users' }); }
    },
    {
      title: 'Build the golden image', app: 'avd',
      enter(S) { S.avd.page = 'img'; },
      intro: 'Prepare one perfect Windows 11 machine, then capture it so every session host is an exact copy.',
      tasks: [
        { id: 'v', text: 'Create a build VM from <b>Windows 11 Enterprise multi-session + Microsoft 365 Apps</b>', done: (S) => v(S).image.vm && /multi-session/.test(v(S).image.base || ''), hint: { app: 'avd', nav: navTo('img'), h: 'im-base im-build', text: 'Single-session Windows only allows one user at a time, so it can\'t be used for a pooled host.' } },
        { id: 'c', text: 'Install the apps and updates', done: (S) => v(S).image.apps, hint: { app: 'avd', nav: navTo('img'), h: 'im-custom' } },
        { id: 'p', text: 'Sysprep and capture to the gallery as version <b>1.0.0</b>', done: (S) => !!v(S).image.version, hint: { app: 'avd', nav: navTo('img'), h: 'im-capture' } }
      ],
      learn: '<p><b>Why "Microsoft 365 Apps" in the base image?</b> Microsoft\'s ready-made image already has Office set up for shared use, which saves hours.</p><p><b>Sysprep</b> wipes the machine\'s unique identity (name, IDs), so the copy can start as many new, separate machines.</p><p><b>Versions:</b> next month you update the build VM and capture 1.1.0. Hosts can be rebuilt from the new version while 1.0.0 stays as a fallback.</p>',
      tip: 'Keep a short build log for the image: what you installed and changed. The next engineer will thank you.',
      auto(S) { Object.assign(v(S).image, { vm: true, base: 'Windows 11 Enterprise multi-session + Microsoft 365 Apps', apps: true, version: '1.0.0' }); S.clock += 140; }
    },
    {
      title: 'Create the host pool', app: 'avd',
      enter(S) { S.avd.page = 'hp'; },
      intro: 'A host pool is a group of identical session hosts. Pick the type, how users are spread across hosts, how many share each host, and the image to use.',
      tasks: [
        { id: 'h', text: 'Pooled, <b>Breadth-first</b>, max <b>8</b> sessions, <b>4</b> hosts of Standard_D4s_v5 from the <b>gallery image</b>, Entra joined', done: (S) => { const p = v(S).pool; return !!p && p.lb === 'Breadth-first' && p.max === 8 && p.hosts === 4 && /^Gallery/.test(p.image) && /D4s_v5/.test(p.size) && /Entra/.test(p.join); }, hint: { app: 'avd', nav: navTo('hp'), h: 'hp-lb hp-max hp-image hp-hosts hp-size hp-join hp-go' } },
        { id: 'q', text: '30 users at 8 per host: how many hosts do you need at the busiest time?', q: { type: 'choice', options: ['2', '4', '8'], check: (x) => x === '4', wrong: '30 ÷ 8 = 3.75, rounded up.' }, done: (S) => S.answers.q === '4' }
      ],
      learn: '<p><b>Breadth-first</b> spreads people evenly (best experience). <b>Depth-first</b> fills one host before the next (cheaper, works well with scaling).</p><p><b>Sizing rule of thumb</b> for office work: about 2 users per vCPU, so a 4-vCPU host suits about 8 users. Test with real users and adjust.</p>',
      tip: 'Add the hosts to a dynamic Intune device group so they get their settings (like FSLogix) automatically.',
      auto(S) { v(S).pool = { name: 'hp-win11-prod', type: 'Pooled', lb: 'Breadth-first', max: 8, hosts: 4, size: 'Standard_D4s_v5', image: 'Gallery: avd-win11 1.0.0', join: 'Microsoft Entra ID (and enrol in Intune)' }; S.answers.q = '4'; S.clock += 50; }
    },
    {
      title: 'Point FSLogix at the share', app: 'avd',
      enter(S) { S.avd.page = 'fsl'; },
      intro: 'Tell every session host where profiles live and how to handle them.',
      tasks: [
        { id: 'f', text: 'Enabled = <b>1</b>, VHDLocations = <b>\\\\stavdprofiles.file.core.windows.net\\profiles</b>, SizeInMBs = <b>30000</b>, IsDynamic = <b>1</b>, DeleteLocalProfileWhenVHDShouldApply = <b>1</b>, FlipFlop = <b>1</b>', done: fslOk, hint: { app: 'avd', nav: navTo('fsl'), h: 'fs-Enabled fs-VHDLocations fs-SizeInMBs fs-IsDynamic fs-DeleteLocalProfileWhenVHDShouldApply fs-FlipFlopProfileDirectoryName fs-go', text: 'Use the storage account and share names you created in step 2.' } }
      ],
      learn: '<p><b>VHDLocations</b> is a UNC path: \\\\server\\share. For Azure Files the "server" is <span class="mono">&lt;account&gt;.file.core.windows.net</span>.</p><p><b>DeleteLocalProfileWhenVHDShouldApply</b> stops an old local profile on the host from winning over the container.</p><p>The guidebook also covers settings for when the share can\'t be reached, so users get a clear error instead of a temporary profile.</p>',
      tip: 'Set a profile size limit you can afford. 30 users × 30 GB is 900 GB of premium storage you may be billed for.',
      auto(S) { Object.assign(v(S).fslogix, { Enabled: '1', VHDLocations: share(S), SizeInMBs: '30000', IsDynamic: '1', DeleteLocalProfileWhenVHDShouldApply: '1', FlipFlopProfileDirectoryName: '1' }); }
    },
    {
      title: 'Show the desktop to users', app: 'avd',
      enter(S) { S.avd.page = 'ag'; },
      intro: 'People only see a desktop when they\'re assigned to its application group and it\'s in a workspace.',
      tasks: [
        { id: 'a', text: 'Assign the desktop application group to <b>AVD-Users</b>', done: (S) => v(S).ag.assigned === 'AVD-Users', hint: { app: 'avd', nav: navTo('ag'), h: 'ag-group ag-assign' } },
        { id: 'w', text: 'Register it in workspace <b>ws-contoso</b>', done: (S) => !!v(S).ag.ws, hint: { app: 'avd', nav: navTo('ag'), h: 'ag-ws ag-ws-go' } }
      ],
      learn: '<p><b>Application group:</b> what users get: a full desktop, or single apps (RemoteApp). <b>Workspace:</b> the "folder" of desktops and apps that shows up in the Windows App.</p><p><b>Pilot first:</b> in real life, assign a small pilot group, then the rest, group by group.</p>',
      tip: 'Name the desktop so users recognise it, like "Contoso Desktop (Windows 11)", especially while the old one is still listed.',
      auto(S) { v(S).ag = { assigned: 'AVD-Users', ws: 'ws-contoso' }; }
    },
    {
      title: 'Save money with a scaling plan', app: 'avd',
      enter(S) { S.avd.page = 'sc'; },
      intro: 'Session hosts are billed per hour. Start them just before people arrive and shut them down when people leave.',
      tasks: [
        { id: 's', text: 'Create a scaling plan: ramp-up <b>07:00</b>, ramp-down <b>18:30</b>, weekends off, on the new host pool', done: (S) => !!v(S).scaling, hint: { app: 'avd', nav: navTo('sc'), h: 'sc-up sc-down sc-pool sc-go' } },
        { id: 'q7', text: 'Hosts run 07:00–18:30 on weekdays only. Roughly what share of the week is that?', q: { type: 'choice', options: ['About a third', 'About two thirds', 'All of it'], check: (x) => x === 'About a third', wrong: '11.5 hours × 5 days = 57.5 of 168 hours.' }, done: (S) => S.answers.q7 === 'About a third' }
      ],
      learn: '<p><b>The phases:</b> ramp-up (start hosts before 09:00), peak, ramp-down (stop adding sessions, log off idle users with a warning), off-peak (minimum hosts).</p><p>Disks are still billed when hosts are off, but compute (the big part) isn\'t.</p>',
      tip: 'Agree a warning message and timing with the customer before the plan logs anyone off.',
      auto(S) { v(S).scaling = { name: 'sp-weekdays', up: '07:00', down: '18:30', pool: v(S).pool.name }; S.answers.q7 = 'About a third'; }
    },
    {
      title: 'Test as a real user', app: 'wapp',
      enter(S) { if (S.breakIt && !S.flags.iamFault) { S.flags.iamFault = true; v(S).rbac = v(S).rbac.filter((r) => r.role !== CONTRIB).concat({ role: 'Reader', group: 'AVD-Users' }); } },
      breakNote: 'a colleague "tidied up" permissions yesterday.',
      intro: 'Be Jordan: sign in to the Windows App, open the new desktop and check the profile loads from the share.',
      tasks: [
        { id: 'o', text: 'Windows App: sign in and open <b>Contoso Desktop</b>, with the profile attached from the share', done: (S) => !!S.flags.userOk, hint: { app: 'wapp', h: 'wa-signin wa-open', text: 'If you get a temporary profile, read the FSLogix log line: path not found means the setting is wrong; access denied means permissions on the storage account.' } }
      ],
      learn: '<p><b>"You\'ve been signed in with a temporary profile"</b> is the classic FSLogix problem. Windows gave the user an empty throwaway profile, and anything they save is lost at sign-out. Check, in order: can the host reach the share, is the path right, do users have the role and folder permissions.</p><p><b>OneDrive Known Folder Move</b> keeps Desktop and Documents in OneDrive too, so files are safe even if a profile breaks.</p>',
      tip: 'Test with a normal user account, never an admin. Admins have rights that hide permission problems.',
      auto(S) { if (!rbacOk(S)) v(S).rbac = v(S).rbac.filter((r) => r.group !== 'AVD-Users' || r.role === CONTRIB).concat({ role: CONTRIB, group: 'AVD-Users' }); S.wapp.signedIn = true; S.wapp.result = helpers.wappConnect(S); }
    },
    {
      title: 'Move users and retire the old pool', app: 'avd',
      enter(S) { S.avd.page = 'old'; },
      intro: 'Switch everyone over gently, then switch the old pool off.',
      tasks: [
        { id: 'd', text: 'Old host pool: turn on <b>drain mode</b> on all three hosts', done: (S) => v(S).oldPool.list.every((h) => h.drain), hint: { app: 'avd', nav: navTo('old'), h: 'avd-nav-old old-drain' } },
        { id: 'k1', check: true, text: 'Users told: "From Monday, open Contoso Desktop (Windows 11)"', done: (S) => !!S.checks.k1 },
        { id: 'k2', check: true, text: 'Old pool deleted after two quiet weeks (and its old profile share archived)', done: (S) => !!S.checks.k2 },
        { id: 'k3', check: true, text: 'Monthly image update scheduled (build VM → new gallery version)', done: (S) => !!S.checks.k3 }
      ],
      learn: '<p><b>Drain mode</b> blocks new sign-ins to a host but never kicks anyone off. As people sign out, they come back to the new pool.</p><p><b>Old profiles:</b> FSLogix profiles from Windows 10 can usually be reused, but many teams start fresh on Windows 11 with OneDrive holding the files. Agree it with the customer.</p>',
      tip: 'Keep the old pool\'s hosts deallocated (not deleted) for a short while: they cost almost nothing and are a quick way back.',
      auto(S) { v(S).oldPool.list.forEach((h) => { h.drain = true; }); ['k1', 'k2', 'k3'].forEach((k) => { S.checks[k] = true; }); }
    }
  ];

  window.SCENARIO = {
    id: 'avd', title: 'Azure Virtual Desktop: Windows 11 rebuild', guide: GUIDE, startClock: 540,
    summary: 'A new Windows 11 multi-session host pool built from a golden image, FSLogix profiles on a premium Azure file share with the right permissions, users assigned through a workspace, a scaling plan to cut costs, and the old Windows 10 pool drained and retired.',
    apps: [{ id: 'brief', name: 'Brief' }, { id: 'avd', name: 'Cloud Portal' }, { id: 'wapp', name: 'Windows App' }],
    init: () => Object.assign(init(), helpers), steps,
    faultStats(S) { return S.flags.iamFault ? [S.flags.userOk && rbacOk(S) ? 1 : 0, 1] : [0, 0]; }
  };
})();
