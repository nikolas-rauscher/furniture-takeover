# Demo Day poster and pitch deck

Poster (A0) and slides for the CS-500 Demo Day. Text in `[brackets]` is a placeholder for survey results that are not in yet.

- Poster: due Saturday 12 December, 23:55, as `CS500_Group01_Poster.pdf`.
- Demo Day: Thursday 17 December, BC Atrium.

Survey answers are not in this repository. They are personal data and are deleted by 20 December.

## Poster

Edit `poster/poster.src.html`. Placeholders such as `{{svg:pako-wave}}` and `{{icon:Search}}` are filled in by `build.py` from `assets/` and `poster/icons-poster.json`.

There are three variants of the phone screenshots, built from the same source:

- `a` half phones: each phone rises from the bottom edge of its card, so the screens are large.
- `b` whole phones in sections 2 and 3, smaller.
- `c` half phones in section 2, a whole phone in section 3.

```sh
cd pitch
npm run poster   # poster-a.pdf, poster-b.pdf, poster-c.pdf and a PNG preview of each
```

`poster/variants.png` shows the three side by side. Once the team has chosen, that variant is submitted as `CS500_Group01_Poster.pdf`. The screenshots in `poster/img/` are cropped to the screen, without status bar or device frame; the phone is drawn in CSS.

`render.mjs` prints the position of each section and lists elements that run into the page margin (`over`). The page is 3179 × 4494 px and prints at 841 × 1189 mm.

## Deck

The deck is a claude.ai slide artifact: `deck/project/deck.json` sets the order and sections, `deck/project/deck.css` holds the shared styles, and `deck/project/slides/<id>.html` holds one slide each. Images are referenced as `/_blob/<id>`; `deck/blobs.json` maps each id to its file in `deck/files/`.

```sh
cd pitch
npm run deck     # deck/preview/<nn>-<id>.html and .png, plus a line per slide with anything that overflows
```

The online deck is updated from these files by its owner, Nikolas.

## Checks

```sh
cd pitch
npm install
npm run qr       # both QR codes must decode to https://takeover-qp4q.onrender.com/
```

Needs Python 3, Node 22 or later and Google Chrome. On other systems, set `CHROME_PATH` to the Chrome binary.

Do not merge this branch into `study-tour` while the survey runs: every push to `study-tour` redeploys the live app.
