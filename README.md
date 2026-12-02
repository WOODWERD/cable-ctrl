# Cable Ctrl

**Design and print fold-over cable flags and heat shrink wrap labels for the Liene PixCut S1, in your browser.**

**Open it: <https://woodwerd.github.io/cable-ctrl/>** · [User guide](https://woodwerd.github.io/cable-ctrl/guide.html)

Made for the [Liene PixCut S1](https://www.liene-life.com/products/pixcut-s1-photo-sticker-printer-and-cutter). It has only been tested on this printer, with the [Liene Photo](https://www.liene-life.com/pages/liene-photo-app-for-pixcut) Mac app and Liene 4 × 7 sticker paper.

## What it does

- **Fits your cable.** Set the tab size to your thickest cable, and see the exact cut drawing.
- **Flags or wraps.** Fold-over flags, or flat wrap labels with a colour bar that go under clear heat shrink. Wrap labels haven't been test printed yet.
- **Tells you what can print.** Every design gets a verdict, and if it can't print, the app names the fix.
- **Colours by type.** All your USB cables gold, all your Ethernet blue. Change a type and its labels follow.
- **Numbered runs.** Make ETH-01 to ETH-24 in one step, with a tab for each end of the cable.
- **Excel and CSV import.** Fill in the template, then see what will be added before anything changes.
- **Print-ready sheets.** PNGs at the Liene's 90 × 170 mm print area, with the exact settings to enter in the Liene app.
- **Private.** No analytics and no account. Your list stays on your device, unless you connect your own private GitHub repo to keep it in sync between devices. Then the only requests go to that repo.
- Light and dark themes. Installs as a web app and works offline.

## Run it yourself

Serve the `site/` folder with any static web server:

```bash
python3 -m http.server 8138 --directory site
```

Then open <http://localhost:8138>.

## Repository layout

| Path | What |
|---|---|
| `site/` | The whole app. This folder is what GitHub Pages publishes. |
| `site/core.js` | The rules, with no page code. |
| `site/app.js` | The page. Plain JavaScript, with no build step. |
| `test/` | Tests for `core.js`, named by spec acceptance ID: `npm test`. |
| `tools/` | Sources for the shared page parts and the Excel template. Run `python3 tools/assemble.py` after changing them. |

## Credits and licence

© 2026 WOODWERD LLC, [MIT licence](LICENSE). See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for the fonts it distributes.

Cable Ctrl is an independent project. It is not affiliated with or endorsed by Liene. Liene and PixCut are trademarks of their owners.
