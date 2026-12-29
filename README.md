<img src="brand/calmer.svg" width="96" alt="Calmer's icon: a pixel C that fades from white to blue.">

# Calmer

A quieter interface for the [T3 Code](https://t3.codes) desktop app. Your threads, agents and settings stay as they are.

Calmer is unofficial. It is based on T3 Code's source code, but it is not affiliated with, endorsed by or maintained by T3 Tools, Inc.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/dark.webp">
  <img src="docs/light.webp" alt="A thread in Calmer. The sidebar groups threads by project, and the context used, branch and changes sit below the message box.">
</picture>

<sub>All screenshots use made-up projects.</sub>

## What is different

**Profiles keep your projects apart.** Give each one a name, an icon and its own projects, then swipe the sidebar to switch.

<img src="docs/profiles.webp" width="480" alt="Creating a profile called Side projects and picking its icon and color.">

**Approvals and questions wait right above the message box.**

<img src="docs/approval.webp" width="640" alt="A command waiting for approval directly above the message box, with Decline and Approve buttons.">

**Context, branch and changes stay in view.** Hover the context ring for details.

<img src="docs/context.webp" width="640" alt="The context ring is open and shows 84k of 200k tokens used.">

Also:

- A Calmer theme with fewer borders and softer icons, in dark and light.
- Smooth motion when you open threads, tool calls, images and menus.
- Slightly larger chat text, with its own size setting under **Settings → Appearance**.
- Settings open beside your threads, not over them.

## Install

> [!WARNING]
> A custom frontend has full access to your T3 Code desktop app. It can read your conversations and projects, use your connected environments and run commands with your permissions. Only install it if you trust the person behind it. The full source is in this repository.

You need the **Nightly** version of [T3 Code](https://t3.codes/download). This build is made for `0.1.19-nightly.20261227.6872`; check yours in **About T3 Code**. Other versions may not work correctly. If yours is newer, you can get [the matching version](https://github.com/pingdotgg/t3code/releases/tag/v0.1.19-nightly.20261227.6872) from T3 Code's releases.

1. Download the zip from the [latest release](https://github.com/aymendn/calmer-t3code/releases/latest).
2. Unzip it and move the `calmer` folder somewhere you will keep it.
3. In T3 Code, choose **View → Use Custom Frontend…**, select the `calmer` folder and choose **Trust and Use**. On Windows and Linux, press **Alt** to show the menu.

To match the screenshots:

- Choose the **Calmer** theme in **Settings → Appearance**, if you already use another one.
- Turn on **Composer context** in **Settings → Appearance**.
- Turn on **Boring sidebar (group by project)** in **Settings → Labs**.

Calmer is developed and tested on macOS. Windows and Linux are untested.

## Update

Calmer does not update itself. When a new release is out, replace your `calmer` folder with the one in the new zip, and T3 Code reloads.

If T3 Code updates first and something looks wrong, go back to the normal interface until there is a matching release.

## Go back

**View → Restore Bundled Frontend** brings back T3 Code's own interface, even if Calmer is stuck.

## Build it yourself

You need Git, Node.js 26 and [pnpm](https://pnpm.io) 12. The build downloads T3 Code's source and needs about 3 GB of space.

```sh
git clone https://github.com/aymendn/calmer-t3code.git
cd calmer-t3code
npm run build
```

Then select the `dist` folder in **View → Use Custom Frontend…**.

<details>
<summary>How the repository works</summary>

Calmer is a small set of files and one patch, applied to a fixed version of T3 Code.

| Path | What it is |
| --- | --- |
| `src/` | Calmer's own files |
| `calmer.patch` | Calmer's edits to T3 Code's files |
| `brand/` | Calmer's icon, and the script that draws it |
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
| `npm run icons` | Redraw the icon files after changing `brand/render.mjs` |

Edit Calmer's files in `src/`, not their copies in `.upstream/`. After editing a T3 Code file in `.upstream/`, run `npm run save-patch`, or the edit is lost when the folder is deleted.

</details>

## Report a problem

[Open an issue](https://github.com/aymendn/calmer-t3code/issues) with your T3 Code version and a screenshot. If the problem is still there after **View → Restore Bundled Frontend**, it belongs to [T3 Code](https://github.com/pingdotgg/t3code/issues).

## License and credits

Calmer's own code is under the [MIT license](LICENSE). It builds on work by others, all under the MIT license. Their notices are in [`licenses`](licenses).

- [T3 Code](https://github.com/pingdotgg/t3code) by T3 Tools, Inc.
- [OpenCode](https://github.com/anomalyco/opencode), for its icons and the look and motion that inspired Calmer
- [refurnish](https://github.com/maria-rcks/refurnish) by maria-rcks, for requests above the message box
- [Minimal Usage Display](https://github.com/juliobsz/minimal-usage-display) by juliobsz, for the usage rings

T3 Code's name and logo belong to T3 Tools, Inc. and are not covered by the MIT license.
