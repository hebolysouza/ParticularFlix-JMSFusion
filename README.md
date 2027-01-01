<p align="center">
  <img src="img/particularflix-banner.svg" alt="ParticularFlix, JMSFusion for Jellyfin" width="100%" />
</p>

<p align="center">
  <b>The cinematic home screen behind ParticularFlix, ready for your own Jellyfin server.</b>
</p>

<p align="center">
  <a href="https://github.com/hebolysouza/ParticularFlix-JMSFusion/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/hebolysouza/ParticularFlix-JMSFusion?style=for-the-badge&label=Release&labelColor=0B0B0B&color=E50914" /></a>
  <img alt="Jellyfin 12.x and 10.11" src="https://img.shields.io/badge/Jellyfin-12.x%20%7C%2010.11-E50914?style=for-the-badge&labelColor=0B0B0B" />
  <a href="LICENSE"><img alt="License GPL-3.0" src="https://img.shields.io/badge/License-GPL--3.0-9E0812?style=for-the-badge&labelColor=0B0B0B" /></a>
</p>

<p align="center">
  <a href="#install-and-update">Install</a> •
  <a href="#what-particularflix-adds">What it adds</a> •
  <a href="#compatibility">Compatibility</a> •
  <a href="#automatic-trailers">Trailers</a> •
  <a href="docs/seerr-arr-integration.md">Seerr and Arr</a> •
  <a href="CHANGELOG.md">Changelog</a> •
  <a href="README.pt-BR.md"><b>Português</b></a>
</p>

---

## About

**ParticularFlix** is a self-hosted media server built on Jellyfin. This repository holds the plugin that draws its interface: a large home slider, trailers, studio hubs, a profile chooser and a Netflix-style pause screen.

It is a maintained fork of **JMSFusion** ([Jellyfin-MonWUI-Plugin](https://github.com/G-grbz/Jellyfin-MonWUI-Plugin) by G-grbz), which was archived in August 2026. It keeps the same plugin ID, so it upgrades an existing JMSFusion install in place. In the Jellyfin catalog the plugin is still called **JMSFusion**.

## What ParticularFlix adds

| | |
| --- | --- |
| **Safer configuration** | Secrets are hidden from regular users, and only administrators can change the plugin configuration. |
| **Settings per profile** | Each user keeps their own layout, with separate desktop and mobile versions. Administrators can publish a default for everyone. |
| **Automatic trailers** | Missing trailers are found and downloaded by a scheduled task. |
| **Fresh slider sources** | Show current releases or recent premieres, with a red "New season" badge on returning series. |
| **Six slider styles** | Normal, Peak, Compact, Cinema, Mosaic and Coverflow, each with its own positions and a drag and drop editor. |
| **Phone layout** | Stacked slides, buttons large enough to tap and a settings panel that fits the screen. |
| **Faster home page** | Compressed and cached modules, lighter images and much less work while the page loads. |
| **Custom folder** | Your own `.js` and `.css` files load with the page. No manual edits to `index.html`. |

<details>
<summary><b>Everything that comes from JMSFusion</b></summary>

<br>

| Area | Features |
| --- | --- |
| **Home screen** | Slider lists per user, automatic row refresh, custom API queries, manual positioning |
| **Discovery** | Details overlays, hover trailers, compact previews, personal recommendations, genre, director and recent rows, studio hubs |
| **Metadata** | Quality badges, ratings, maturity indicators, cast and director data, subtitle and language information, provider links |
| **Profiles** | Netflix-style profile chooser, avatar generation, built-in avatars, fast profile switching |
| **Playback** | GMMP music player, lyrics, subtitle customization, Netflix-style pause screen, parental PIN, Smart Pause |
| **Administration** | Central settings, multilingual interface, backup and restore, notifications, watchlist |

</details>

## Install and update

1. Back up your Jellyfin configuration.
2. Open **Dashboard**, **Plugins**, **Repositories**, click **+** and add this URL with any name:

   ```text
   https://raw.githubusercontent.com/hebolysouza/ParticularFlix-JMSFusion/main/manifest.json
   ```

3. In **Catalog**, find **JMSFusion** and install the version for your server.
4. Restart Jellyfin and refresh the browser with **Ctrl + F5**.

> [!IMPORTANT]
> Moving from Jellyfin 10.11 to 12 migrates the server database, and that cannot be undone. Back up the whole Jellyfin config folder, with the server stopped, before you upgrade.

> [!TIP]
> On Docker Desktop for Windows, keep the plugin folder in a Docker volume instead of a bind mount. Large plugin files can arrive corrupted from a bind mount.

## Compatibility

| Jellyfin | Plugin version | Status |
| --- | --- | --- |
| **12.x** | 4.0.x | Active line, tested on 12.3 |
| **10.11.x** | 3.8.2.45 | Last build for 10.11, still in the catalog. Does not include later fixes, including the security fixes in 4.0.0.11 and 4.0.0.13 |

| Works on | Does not work on |
| --- | --- |
| Web browsers, Jellyfin for Android, Jellyfin for iOS | Jellyfin for Android TV and other native TV apps |

The plugin adds JavaScript and CSS to the Jellyfin web interface. An app that does not load `/web/index.html` from your server cannot show it.

<p align="center">
  <img src="img/how-it-works.svg" alt="How it works: the Jellyfin server and your custom folder feed JMSFusion, which changes the web interface shown in the browser and mobile apps" width="100%" />
</p>

## Automatic trailers

The scheduled task **JMSFusion: sincronizar trailers** runs every 6 hours and looks for a trailer for every movie or series folder without one. New titles are also picked up when they are added to the library.

**It needs**

- A TMDb API key in the plugin settings.
- Library folders that Jellyfin can write to. Read-only folders are skipped.
- One folder per title, such as `Movie (2024)/movie.mkv`. The trailer is saved there as `trailer.mp4`.

<details>
<summary><b>Search order, checks and YouTube cookies</b></summary>

<br>

The first candidate that passes the checks wins:

1. Official Brazilian (pt-BR) trailer listed on TMDb.
2. YouTube search in Portuguese: dubbed first, then subtitled.
3. Official Portuguese trailer from another country listed on TMDb.
4. Official English trailer listed on TMDb.
5. Trailer from the IMDb page.
6. YouTube search in English.

YouTube results are checked against the title, the year and the duration. Store and rental channels, reviews, reactions and fan-made videos are refused. If nothing passes, nothing is downloaded. A title that failed is tried again after 5 hours, and log lines start with `[JMS trailers]` in the normal Jellyfin log. Folders named `xxx`, `adult` or `adultos` are always skipped.

Existing AV1 trailers and trailers below 720p can be replaced by a better version. The old file is put back if the new download fails.

**YouTube cookies (optional)**

YouTube often asks servers to sign in, and some trailers then fail. To fix it:

1. Export the `youtube.com` cookies in the Netscape `cookies.txt` format. A throwaway account is safer than your main one.
2. Save the file as `cookies.txt` in the Jellyfin configuration folder (`/config` in Docker), or point the `JMSFUSION_COOKIES` variable to its full path inside the container.
3. Run the task once. The log shows `Cookies do YouTube: ... (copia temporaria)` when the file was found.

The plugin only reads the file, through a temporary copy. When the session expires, export it again.

If you used an external trailer script, turn it off first so two programs do not write to the same folders.

</details>

## Custom scripts and styles

Put `.js` or `.css` files in the plugin's `custom` folder and they load with the page, in alphabetical order. On the official Docker image the folder is:

```text
/config/data/plugins/configurations/JMSFusion/custom
```

Changes show up on the next page load. File names can use letters, digits, dots, dashes and underscores. Fonts, and files whose name starts with `_`, are served but not loaded automatically.

The ParticularFlix header for Jellyfin 12 is a ready example: [`extras/particularflix-modern-header.js`](extras/particularflix-modern-header.js).

## Uninstall

1. In **Dashboard**, **Plugins**, uninstall **JMSFusion**.
2. Restart Jellyfin and refresh the browser with **Ctrl + F5**.

If parts of the interface remain, clear the browser data for your Jellyfin address.

## Credits and license

- **JMSFusion**: created by [G-grbz](https://github.com/G-grbz) and contributors.
- **Original JMS slider idea**: [BobHasNoSoul](https://github.com/BobHasNoSoul).
- **ParticularFlix fork**: maintained by [hebolysouza](https://github.com/hebolysouza).

Released under the [GNU General Public License v3.0](LICENSE), provided "as is" and without warranty. Maintained by one person on a best-effort basis. Not affiliated with the original project or with Jellyfin.

<p align="center">
  <br>
  <img src="img/particularflix-icon.svg" alt="ParticularFlix" width="56" />
</p>
