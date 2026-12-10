# anujxkumar.github.io: run a real IT project in your browser

**Live site: [anujxkumar.github.io](https://anujxkumar.github.io)**

> [!NOTE]
> **In plain words:** Reading about an IT project is one thing; clicking through it is another. This website lets anyone practise real projects (moving mailboxes, building a cloud network, replacing a firewall) in safe, simplified copies of the admin screens. Nothing you click touches a real system, and every step explains what you're doing and why.
>
> **Who it helps:** Students, new IT staff, career changers, and anyone curious about what IT engineers actually do.  
> **What you need:** A web browser. No account, no install, no tracking.

## Overview
Each simulation follows a real project from start to finish, based on one of my [guidebooks](https://github.com/anujxkumar). You work through it step by step:

- **Tasks** tell you what to do next, and **hints** point to the exact button if you get stuck.
- Each step has a short **explanation** in plain English and a practical **tip**.
- **Time-lapse moments** skip the waiting (copying data, building servers), just like the real project would.
- **Break-it mode** adds a realistic fault for you to find and fix.

## What you can try

| Simulation | What you do | Full guidebook |
|---|---|---|
| [Tenant-to-tenant mailbox migration](https://anujxkumar.github.io/sim.html) | Move a small company's mailboxes and domain to a new Microsoft 365 tenant, including DNS and cutover night | [m365-tenant-to-tenant-migration-bittitan](https://github.com/anujxkumar/m365-tenant-to-tenant-migration-bittitan) |
| [Azure hub-and-spoke network](https://anujxkumar.github.io/azure.html) | Build networks in Azure, put a firewall in the middle and route traffic through it | [azure-firewall-hub-spoke](https://github.com/anujxkumar/azure-firewall-hub-spoke) |
| [Hyper-V to Azure server migration](https://anujxkumar.github.io/servers.html) | Discover servers, check what they'll cost in Azure, copy them across, test and switch over | [azure-migrate-server-migration](https://github.com/anujxkumar/azure-migrate-server-migration) |
| [SonicWall to Meraki MX cutover](https://anujxkumar.github.io/firewall.html) | Read an old firewall's settings, rebuild them on the new one and swap them in one evening | [sonicwall-to-meraki-mx-migration](https://github.com/anujxkumar/sonicwall-to-meraki-mx-migration) |
| [Autopilot and Intune](https://anujxkumar.github.io/autopilot.html) | Register laptops so they set themselves up for work the first time someone signs in | [autopilot-hash-and-hybrid-join-recovery](https://github.com/anujxkumar/autopilot-hash-and-hybrid-join-recovery) |
| [AVD Windows 11 rebuild](https://anujxkumar.github.io/avd.html) | Rebuild a cloud desktop on Windows 11 and fix profile problems with FSLogix | [avd-win11-rebuild-fslogix](https://github.com/anujxkumar/avd-win11-rebuild-fslogix) |

**Troubleshooting challenges:** something is already broken, and you have to find out why.

| Challenge | The problem | Related guide |
|---|---|---|
| [Mail and DNS](https://anujxkumar.github.io/challenge-mail.html) | Mail is bouncing. Use a lookup tool to see what the internet sees, then fix the MX and SPF records | [isp-mail-to-hosted-migration](https://github.com/anujxkumar/isp-mail-to-hosted-migration) |
| [Network](https://anujxkumar.github.io/challenge-network.html) | An Azure network that worked last month is broken. Follow the path hop by hop and fix the routes | [azure-firewall-hub-spoke](https://github.com/anujxkumar/azure-firewall-hub-spoke) |
| [Device enrollment](https://anujxkumar.github.io/challenge-autopilot.html) | New laptops don't get their setup profile. Follow the chain device → profile → group and fix it for good | [autopilot-hash-and-hybrid-join-recovery](https://github.com/anujxkumar/autopilot-hash-and-hybrid-join-recovery) |

## How it's built
A static site on GitHub Pages: plain HTML, CSS and JavaScript, with no build step and no tracking.

- `assets/engine.js`: the step engine (tasks, hints, clock, time-lapses, break-it mode)
- `assets/kit-*.js`: the simplified admin screens
- `assets/sc-*.js`: one scenario file per simulation or challenge

## Disclaimer
All companies, people and addresses are fictional. The screens are simplified teaching versions **modelled on** real products (Microsoft 365 admin center, Azure portal, Intune, BitTitan MigrationWiz, SonicWall, Meraki, Hyper-V). This site is not affiliated with or endorsed by those vendors, and real products look and behave differently in places. Always follow the official documentation for live work.
