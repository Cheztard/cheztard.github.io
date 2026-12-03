# GEO mild – balance

Real-time Three.js balance sculpture. Static files, no build step.

- **Mouse:** move left/right to tip the beam. After 2.5 s without input it returns to the idle rock.
- **Phone:** tilt the phone. On iPhone, tap **Enable tilt** once to grant motion access.
- **Camera panel (top right):** orbit, tilt, roll, zoom, lens, aim height, aim side, blur, focus. **Front**, **Video angle**, **Donut close-up** and **Donut roll** presets. **Focus on** picks what stays sharp.
- **Record MP4:** records from the current camera setting, with the slow push-in on top.
- **Export:** renders the idle loop frame by frame (1920×1080, 24 fps, 4 s, seamless). Chrome / Edge only (WebCodecs).

## Run locally

```
npx serve .        # or: python3 -m http.server
```

Opening `index.html` directly from disk won't work (the SVG is fetched).

## Deploy

GitHub → Settings → Pages → Source: *Deploy from a branch* → `main` / root.

## Tweak

Everything tunable is in `CFG` at the top of `main.js` (loop length, tilt amounts, record size). Layout constants sit under `// layout`.

The wordmark is `assets/geo-mild-wordmark.svg`. Outlines are smoothed at load because the source is an auto-trace; drop in a clean vector SVG with the same two fills (`#ED1C24`, `#414141`) to replace it.
