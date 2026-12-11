# Backup: home page slider text (11 December 2026)

The slider on the home page was changed on this date. This folder keeps the old version.
The website does not use these files.

## What was on the slider before

| Text | Now |
|---|---|
| Integrity • Advocacy • Justice | still shown, just above the buttons (on phones: at the top) |
| **District Bar Association, S.A.S. Nagar (Mohali)** | **removed from the slider** (kept hidden for Google and screen readers) |
| A stronger bar. A stronger justice system. | still shown, just above the buttons (on phones: at the top) |
| Buttons: About the Association, e-Directory | still shown, moved to the bottom |

## Way 1: bring back only the heading text

In `frontend/src/pages/public/Home.jsx`, in `Hero()`, replace this line:

```jsx
<h1 className="sr-only">District Bar Association, S.A.S.&nbsp;Nagar (Mohali)</h1>
```

with the old line:

```jsx
<h1 className="hero__title">District Bar Association, <span className="hero__place">S.A.S.&nbsp;Nagar (Mohali)</span></h1>
```

Also delete the "Not shown over the photos" comment above it. The text and buttons stay in their new
places. The heading's styles (`.hero__title`, `.hero__place`) are still in `frontend/src/styles/`.

## Way 2: bring back the full old slider (text, places and shade)

From the main project folder (`dbasasnagar`), first check, then apply:

```bash
git apply -R --check frontend/backups/home-slider-2026-12-11/slider-change.patch
git apply -R frontend/backups/home-slider-2026-12-11/slider-change.patch
```

If the first command prints nothing, it is safe to run the second. If it prints an error, the slider
was changed again later. Then copy the old lines by hand: in `slider-change.patch` they start with `-`.

To go back to the new slider, run the second command without `-R`.

The old version is also in git, in commit `16f850c`.
