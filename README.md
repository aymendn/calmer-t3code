<div align="center">

<img src="brand/calmer.png" width="128" alt="">

<h1>Calmer</h1>

**A quieter interface for the [T3 Code](https://t3.codes) desktop app.**<br>
Your threads, agents and settings stay as they are.

[**Download**](https://github.com/aymendn/calmer-t3code/releases/latest) &nbsp;·&nbsp; [Install](#install) &nbsp;·&nbsp; [Update](#update) &nbsp;·&nbsp; [Build from source](#build-from-source) &nbsp;·&nbsp; [Report a problem](https://github.com/aymendn/calmer-t3code/issues)

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/dark.webp">
  <img src="docs/light.webp" alt="A thread in Calmer. The sidebar groups threads by project, and the context used, branch and changes sit below the message box.">
</picture>

<br>

<sub>Calmer is unofficial. It is based on T3 Code's source code, but it is not affiliated with, endorsed by or maintained by T3 Tools, Inc.</sub>

</div>

<br>

<h2 align="center">What is different</h2>

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/profiles.webp" alt="Creating a profile called Side projects and picking its icon and color.">
      <h3>Profiles</h3>
      <p>Keep work and side projects apart. Give each profile a name, an icon and its own projects, then swipe the sidebar to switch.</p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/approval.webp" alt="A command waiting for approval directly above the message box, with Decline and Approve buttons.">
      <h3>Requests where you type</h3>
      <p>Approvals and questions wait right above the message box, so you never scroll to find them.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/context.webp" alt="The context ring is open and shows 84k of 200k tokens used.">
      <h3>Context in view</h3>
      <p>Tokens used, branch and changes sit below the message box. Hover the ring for details.</p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/usage.webp" alt="Hovering a usage ring in the sidebar shows how much of the Codex session and weekly limits is left.">
      <h3>Usage at a glance</h3>
      <p>Small rings in the sidebar show how much of each agent's limit is left, and when it resets.</p>
    </td>
  </tr>
</table>

<div align="center">

A theme with fewer borders and softer icons, in dark and light.<br>
Smooth motion when you open threads, tool calls, images and menus.<br>
Slightly larger chat text, and settings that open beside your threads.

<sub>All screenshots use made-up projects.</sub>

</div>

<br>

<h2 align="center">Install</h2>

> [!IMPORTANT]
> Calmer needs T3 Code **Nightly** `0.1.19-nightly.20261227.6872`. Check yours in **About T3 Code**. If it is newer, Calmer may not work correctly; you can get [the matching version](https://github.com/pingdotgg/t3code/releases/tag/v0.1.19-nightly.20261227.6872) from T3 Code's releases.

1. **Download** the zip from the [latest release](https://github.com/aymendn/calmer-t3code/releases/latest).
2. **Unzip** it and move the `calmer` folder somewhere you will keep it.
3. In T3 Code, choose **View → Use Custom Frontend…**, select the `calmer` folder and choose **Trust and Use**. On Windows and Linux, press <kbd>Alt</kbd> to show the menu.

To go back, choose **View → Restore Bundled Frontend**. It works even if Calmer is stuck.

> [!WARNING]
> A custom frontend has full access to your T3 Code desktop app. It can read your conversations and projects, use your connected environments and run commands with your permissions. Only install it if you trust the person behind it. The full source is in this repository.

<details>
<summary><b>Match the screenshots</b></summary>

<br>

| Setting | Where |
| --- | --- |
| Choose the **Calmer** theme, if you already use another one | **Settings → Appearance** |
| Turn on **Composer context** | **Settings → Appearance** |
| Turn on **Boring sidebar (group by project)** | **Settings → Labs** |

</details>

Calmer is developed and tested on macOS. Windows and Linux are untested.

### Update

Calmer does not update itself. When a new release is out, replace your `calmer` folder with the one in the new zip, and T3 Code reloads.

If T3 Code updates first and something looks wrong, go back to the normal interface until there is a matching release.

<br>

<h2 align="center">Build from source</h2>

You need Git, Node.js 26 and [pnpm](https://pnpm.io) 12. The build downloads T3 Code's source and needs about 3 GB of space.

```sh
git clone https://github.com/aymendn/calmer-t3code.git
cd calmer-t3code
npm run build
```

Then choose **View → Use Custom Frontend…** and select the `dist` folder.

<details>
<summary><b>How the repository works</b></summary>

<br>

Calmer is a small set of files and one patch, applied to a fixed version of T3 Code.

| Path | What it is |
| --- | --- |
| `src/` | Calmer's own files |
| `calmer.patch` | Calmer's edits to T3 Code's files |
| `brand/` | Calmer's icon, and the scripts that draw it and crop these screenshots |
| `tests/` | Browser tests, including the one that takes these screenshots |
| `build.mjs` | Downloads T3 Code, adds Calmer and builds it |
| `.upstream/` | The downloaded T3 Code source (generated) |
| `dist/` | The finished frontend (generated) |
| `test-output/` | Screenshots from the last test run (generated) |

| Command | What it does |
| --- | --- |
| `npm run dev` | Live preview while editing |
| `npm run build` | Build `dist/` |
| `npm run check` | Check types |
| `npm test` | Run all tests, or one with `npm test -- Reading` |
| `npm run save-patch` | Save edits made to T3 Code's files in `.upstream/` |
| `npm run icons` | Redraw the icon files after changing `brand/` |
| `npm run screenshots` | Retake the images in `docs/` |

Edit Calmer's files in `src/`, not their copies in `.upstream/`. After editing a T3 Code file in `.upstream/`, run `npm run save-patch`, or the edit is lost when the folder is deleted.

</details>

<details>
<summary><b>Report a problem</b></summary>

<br>

[Open an issue](https://github.com/aymendn/calmer-t3code/issues) with your T3 Code version and a screenshot. If the problem is still there after **View → Restore Bundled Frontend**, it belongs to [T3 Code](https://github.com/pingdotgg/t3code/issues).

</details>

<br>

<h2 align="center">Credits</h2>

<div align="center">

Calmer builds on work by others, all under the MIT license.

[**T3 Code**](https://github.com/pingdotgg/t3code) by T3 Tools, Inc.<br>
[**OpenCode**](https://github.com/anomalyco/opencode), for its icons and the look and motion that inspired Calmer<br>
[**refurnish**](https://github.com/maria-rcks/refurnish) by maria-rcks, for requests above the message box<br>
[**Minimal Usage Display**](https://github.com/juliobsz/minimal-usage-display) by juliobsz, for the usage rings

<br>

<sub>Calmer's own code is under the <a href="LICENSE">MIT license</a>. The notices for the work above are in <a href="licenses"><code>licenses</code></a>.<br>T3 Code's name and logo belong to T3 Tools, Inc. and are not covered by the MIT license.</sub>

</div>
