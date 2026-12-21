---
name: voice-sync
description: Time an animation to a voice recording, down to the word, with captions and lip movement. Use for "sync to my voiceover", ElevenLabs or Whisper timestamps, "add captions", "make the subtitles match", or an .srt file.
---

# Voice sync

`node kit/cues.mjs` turns a recording's timing into `cues.json`. Scenes, captions and mouths all read from that one file, so when the voice changes, the whole film moves with it.

## Pick the source

| What the person has | What to run |
|---|---|
| Nothing yet | `node kit/cues.mjs` estimates from `script.txt`. Good enough to animate with |
| ElevenLabs, with timestamps | `node kit/cues.mjs voice.json`. Also saves `voice.mp3` from the same file |
| A recording and Whisper | `whisper voice.mp3 --word_timestamps True --output_format json`, then `node kit/cues.mjs voice.json` |
| Subtitles | `node kit/cues.mjs voice.srt` (or `.vtt`). Words are spread across each phrase, so this is less exact |

For ElevenLabs, the endpoint is `POST /v1/text-to-speech/{voice_id}/with-timestamps`. Save the whole JSON response. The person makes that request with their own key: **don't ask them to paste an API key into the chat**. Have them set it as an environment variable and write the command to read it from there.

If `script.txt` exists, its words and spelling are used and only the times come from the recording. That fixes names that speech recognition mishears. If less than 60% matches, it stops, because that's almost always the wrong file.

## Use it in film.js

```js
const cues = await fetch("cues.json").then((file) => file.json());
const film = createFilm({ fps: 30, look: "night", cues });

film.scene("reveal", { line: 2 }, build);        // lasts until line 3 starts
film.scene("chase", { line: [3, 5] }, build);    // covers lines 3 to 5
film.captions();                                  // after the last scene
```

To land something on a word, find its time once and work from that:

```js
const boom = cues.lines[2].words.find((word) => word.text.startsWith("exploded")).start - stage.start;
return (t) => { rock.scale.setScalar(tween(t, boom - 0.12, 0.3, 1, 0, "in")); };
```

Start a visual about 0.1 seconds **before** its word. Exactly on time feels late.

For a talking character: `hero.pose(t, { talk: talking(cues, stage.start + t) })`.

## After the voice changes

Run `cues.mjs` again, then `check.mjs`. Scenes tied to lines move by themselves. Look at any scene that uses fixed `seconds`, and any animation with hard-coded times, because those don't.
