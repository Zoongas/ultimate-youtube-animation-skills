---
name: animated-video
description: Make a complete 3D animated YouTube video from an idea, with lighting, characters, captions and narration timing, rendered to MP4 from code. Use for "make an animated video", "explainer", "faceless channel video", or "animate this script".
---

# Animated video

Turns an idea into a finished, checked MP4. Everything runs on the person's own computer with Node, Chrome (or Edge) and ffmpeg. No video editor and no paid service is needed; a narration voice is optional.

## Set up

Needs Node 22 or newer and ffmpeg. Check both first: `node --version`, `ffmpeg -version`.

```sh
node <this skill's folder>/kit/new.mjs my-film
cd my-film
```

That makes a self-contained project:

| File | What it is |
|---|---|
| `script.txt` | The narration, one line per line |
| `cues.json` | When every word is spoken. Made by `kit/cues.mjs` |
| `film.js` | The scenes. This is where you work |
| `kit/` | The engine and tools. Don't edit these for one video |

## Work in this order

Each step is cheap to change until the next one starts, so don't skip ahead.

1. **Agree on one sentence.** What does the viewer find out, and why would they keep watching? If the person only gave a topic, offer two or three angles and let them pick.
2. **Write the narration** into `script.txt` (see `narration-script`).
3. **Plan the shots** as a short table before any code: line number, what we see, how the camera moves, which look. Show it to the person. This is the last cheap place to change direction.
4. **Get timing:** `node kit/cues.mjs`. It estimates until there is a real recording (see `voice-sync`).
5. **Build one scene at a time** in `film.js` (see `scene-3d`, `character`). After each one, look at it: `node kit/render.mjs . --still 3.5 --out look.png`, then open the image.
6. **Check:** `node kit/check.mjs . --sheet sheet.jpg`. Fix every error, then open the sheet and judge it with your own eyes (see `video-check`).
7. **Render:** `node kit/render.mjs`. It mixes in `voice.mp3`, if there is one, and every sound effect.
8. **Check the file:** `node kit/check.mjs . --file film.mp4`.
9. **Offer the rest:** a thumbnail (`thumbnail-3d`) and a vertical cut (`shorts-cut`). Give the person `captions.srt` to upload with the video.

## Sound effects

A sound on every landing, click and cut does more for a video than another title. Put the files in the project and place them inside a scene:

```js
stage.sound("sounds/thud.wav", { at: 1.2, volume: 0.6 }); // at: seconds into this scene
film.sound("music.mp3", { volume: 0.12 });                // for the whole film
```

Use the same number for the sound and the movement, so they can't drift apart: `const LAND = 1.2`. If the loud part comes later in the file, say how far with `sync: 0.08`. Keep effects under the voice, at about 0.3 to 0.7.

Only use sounds the person has the right to publish. [SFX Kit](https://github.com/wyzowl/sfx-kit) has 320 public domain ones, and its `sounds.json` lists the `sync` for each.

## What makes it good

- **Something changes every two or three seconds:** the subject, the camera, or the light. A slow push counts. A still frame doesn't.
- **Show it, then say it.** If the narration says "it exploded", the explosion starts a few frames before the word.
- **One idea per shot.** If a shot needs two titles, it is two shots.
- **Start in the middle.** The first second has movement and the first line is a question or a problem. No logo, no "welcome back".
- **Text is seasoning.** Captions already carry the words, so a title is three to six words.

## Things to be honest about

- If a claim in the script is factual, check it before animating it. Fixing a fact later means redoing the shot.
- Don't put real people, brands or characters from films and games in the scenes. Make something original.
- Rendering without a graphics card is slow: a 1080p film took about four minutes per ten seconds on a two-core machine. Say so before starting a long one, and use `--from` and `--to` to try a short piece first.
