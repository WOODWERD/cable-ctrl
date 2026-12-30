# Changelog

Newest first. Versions are public betas until A1.0.0.

## x0.0.15 — 2026-12-29

- The All WOODWERD tools menu lists Know 3D Printing under Know it, in place of the Support-free library.

## x0.0.14 — 2026-12-29

- Know Tools moved to Know it, a new group in the All WOODWERD tools menu.

## x0.0.13 — 2026-12-28

- The page's title says what the tool is for, so searches can find it.

## x0.0.12 — 2026-12-27

- The All WOODWERD tools menu lists Know Tools, guides to using hand tools correctly.

## x0.0.11 — 2026-12-27

- The All WOODWERD tools menu lists Tool Profiles, the shared library of tool profiles.

## x0.0.10 — 2026-12-27

- The All WOODWERD tools menu now sorts the tools by what you want to do: track, label, print, review, control or plan. It's in larger type, and it adds Trace Ctrl, Grid Ctrl, WOODWERD Loop, Redline Ctrl and the Support-free library.

## x0.0.9 — 2026-12-02

- Each wrap label can have its own cable size and width. In Wrap, every row has ⌀ and Width fields; leave them blank to use the size in Label Tab Design.
- The spreadsheet template has Cable ⌀ and Label width columns, in mm. A size out of range skips its row and names it, so a label is never printed the wrong size.
- Labels of different sizes fill the sheet in rows, in list order. Label Print lists the heat shrink tube and cut length for each cable size.
- A label whose own size can't print says so on its row, and Save waits until it's fixed.

## x0.0.8 — 2026-12-02

- Wrap labels. Choose Wrap in Label Tab Design for a flat label that wraps the cable under clear heat shrink. Set the label width and the cable size, and the height follows from the cable.
- A colour bar at the start of each wrap shows its type. The text repeats around thicker cables, once, twice or three times, so it reads from any side.
- Label Print says which clear 2:1 tube to use and how long to cut it.
- Your labels stay the same in either style, and each style keeps its own sizes. The style travels with Export list and GitHub storage. Older lists open as flags.
- Wrap labels haven't been test printed yet. Print one sheet to check.

## x0.0.7 — 2026-11-16

- Optional GitHub storage. Connect your own private repo in Label Information, and your list, types and tab size sync between devices. It works like Box Ctrl, and can use Box Ctrl's or Tool Ctrl's repo if one is already connected here.
- Changes still save in the browser at once. Offline, they wait and go up when you're back.
- When two devices change the same thing, you choose which to keep.
- Public repos are refused. The token stays in this browser.

## x0.0.6 — 2026-11-16

- Any hex colour works in the Colour column, including short ones like #F00.
- A different colour on the same type now starts a new type, such as USB Blue, instead of being ignored.
- A colour with no type joins the type that already has that colour, or starts a new type named after it. It never changes Other.

## x0.0.5 — 2026-11-16

- The spreadsheet template has an optional Colour column. Give a palette name, such as Blue, or a hex colour, such as #3A93C9, and it sets that type's colour for every label of the type.
- Before you add a spreadsheet, the summary shows the colour each new or changed type will take.
- A colour the app can't read doesn't drop the row. The label still comes in, and the summary names the row.

## x0.0.4 — 2026-11-01

- Cable Ctrl's offline copy no longer clears the offline copies of other WOODWERD tools.
- Since then: the All WOODWERD tools menu gained new tools, the GitHub button and the WW button icons.

## x0.0.3 — 2026-11-01

- The user guide opens with a Printer required notice for the Liene PixCut S1.

## x0.0.2 — 2026-11-01

- The header and Label Print name the tested printer, the Liene PixCut S1, with links to Liene's pages.

## x0.0.1 — 2026-11-01

- First public beta.
