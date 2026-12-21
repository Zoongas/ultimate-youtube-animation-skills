---
name: shorts-cut
description: Turn an animated video into a vertical Short, Reel or TikTok by re-rendering the scenes at 9:16 instead of cropping. Use for "make a Short from this", "vertical version", or "clip this".
---

# Shorts

The film is code, so a vertical version is rendered fresh at full quality. Nothing gets cropped and the captions are laid out again.

## 1. Pick the piece

Open `cues.json` and find 15 to 50 seconds that work with no introduction. A good one:

- opens on a question, a surprise or something already moving
- makes sense to someone who never saw the full video
- ends on a payoff, not halfway through a thought

Offer the person two or three choices with their start and end times and the first line of each. One strong clip beats five average ones.

## 2. Check it vertically

```sh
node kit/check.mjs . --size 1080x1920 --sheet vertical.jpg
```

The camera opens up by itself so the middle of the wide shot stays in frame, but anything at the far left or right won't be there. Look at the sheet and fix scenes where the subject is lost:

```js
const x = stage.portrait ? 0 : 1.7;                     // bring things to the middle
hero.root.position.set(x, 0, stage.portrait ? 1.2 : 0);  // and stack them in depth instead of side by side
```

Use `stage.portrait` in the same scene. Don't copy the scene into a second file, or the two versions will drift apart.

The app's own buttons cover the bottom and the right-hand side, and they move around as the apps change. Keep titles in the top half and leave the bottom quarter to the picture. The built-in captions already sit above it.

## 3. Render it

```sh
node kit/render.mjs . --size 1080x1920 --from 12.4 --to 41 --out short.mp4
```

Start exactly on the first word, not on the breath before it. Watch the last second: if it ends abruptly, extend `--to` by about 0.4 seconds.

## 4. Give it its own first line

A Short is met with no title and no thumbnail, so the first frame does that work. If the clip doesn't open strongly, add a title to that scene that only shows when `stage.portrait` is true.
