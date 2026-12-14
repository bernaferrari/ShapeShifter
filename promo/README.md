# Pathshift promo

24-second film (render locally) · 1920 × 1080 · 60 fps · H.264 · stereo AAC

The film uses Pathshift’s starter artwork, app icon, editor and export dialog. The opening and icon montage interpolate the paths in `lib/store/defaultWorkspace.ts`. The editor sequence uses 41 samples of a drag in the [SVG commands view](Pathshift-svg-editor.png) and 121 timeline positions from a fresh local browser context. The cursor is composited over actual editor and export captures. Lottie export is in beta. The score is synthesized locally.

## Rebuild on macOS

Run from the repository root. Use the project’s Node and pnpm versions, Chromium for Playwright, uv, FFmpeg with libx264, and the system Helvetica Neue and Menlo fonts.

```sh
pnpm install
pnpm exec playwright install chromium
pnpm build
pnpm start -H 127.0.0.1 -p 4198
```

In a second terminal, capture the editor and render the film.

```sh
uv venv --python 3.12 /tmp/pathfilm-env
uv pip install --python /tmp/pathfilm-env/bin/python numpy==2.5.5 skia-python==144.1
node promo/capture.mjs
/tmp/pathfilm-env/bin/python promo/film.py
```

The captures live under `/tmp/pathfilm/shots`. Set `PROMO_URL` to capture another local production server. Changes to the starter workspace or panel layout may require adjusting the camera in `film.py`.

For a quick proof, pass timestamps in seconds, e.g. `/tmp/pathfilm-env/bin/python promo/film.py 1.6 7.4 13.8 17.5 19 23`. This writes PNGs in `/tmp/pathfilm`. Edit the cue in `score.py`. Rerendering the MP4 replaces the previous export.

Run `/tmp/pathfilm-env/bin/python promo/film.py poster` for the [cover image](Pathshift-cover.png).
