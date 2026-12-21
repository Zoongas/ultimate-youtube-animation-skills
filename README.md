# Ultimate YouTube animation skills

Skills that let Claude make 3D animated YouTube videos from code, and test every video before you post it.

![A sock falls through a washing machine and lands on a planet of lost socks](docs/demo.gif)

This whole clip (silent, no voice recorded yet) is [one 168-line file](examples/lost-sock/film.js) and [four lines of narration](examples/lost-sock/script.txt). No video editor, no stock footage, no image generator and no paid service.

## Install

**Claude Code**

```
/plugin marketplace add Zoongas/ultimate-youtube-animation-skills
/plugin install youtube-animation@zoongas-animation
```

**Any other app that reads skills:** copy the folders inside `skills/` to wherever that app keeps them. The engine lives in `skills/animated-video/kit`, so always include that one.

You also need [Node](https://nodejs.org) 22 or newer, [ffmpeg](https://ffmpeg.org/download.html), and Chrome, Edge or Chromium.

Then ask for what you want:

> Make a 40 second animated video about why cats knock things off tables.

## The skills

| Skill | What it does |
|---|---|
| `animated-video` | Runs the whole job, from idea to finished MP4 |
| `narration-script` | Writes narration where every line can be drawn |
| `voice-sync` | Times scenes, captions and mouths to a voice recording, word by word |
| `scene-3d` | Builds and lights 3D scenes, and moves the camera |
| `character` | Designs an original mascot that blinks, talks, waves and reacts |
| `video-check` | Finds the problems viewers would notice |
| `shorts-cut` | Re-renders the video at 9:16 instead of cropping it |
| `thumbnail-3d` | Makes a 4K thumbnail and shows it at the size people really see |

![The same scene in four lighting looks: night, golden, studio and arcade](docs/looks.jpg)

## It tests the video

A video can render without an error and still be hard to watch. So this plays the film in a real browser and measures it:

```
$ node kit/check.mjs .
ERROR     11.53s  text-low-contrast
         "Check" in "Check behind the dryer." has a contrast of 2.0 with what is behind it
         Needs 3. Change the colour, move it, or use style: "plate".

1 errors, 0 warnings in 12.8s of film.
```

That's a real mistake from making the clip above: the moon had drifted behind one letter.

It looks for:

- **Text** that's cut off, too small, too faint, overlapping, or gone before anyone can read it
- **Flashing** fast enough to trigger seizures, using the limit from the web accessibility guidelines
- **Dead air:** frozen shots, blank frames and slow openings
- **Scenes that render differently each time**
- **The finished file:** loudness, clipping, format and length

It can't tell whether a video is any good. It makes you a contact sheet so you can judge that part.

## Without Claude

It's ordinary code, so you can use it by hand:

```sh
node skills/animated-video/kit/new.mjs my-film
cd my-film
node kit/preview.mjs      # watch it in your browser
node kit/check.mjs        # find problems
node kit/render.mjs       # make film.mp4
```

A scene looks like this:

```js
film.scene("drop", { line: 1, look: "arcade" }, (stage) => {
	const ball = shapes.ball(0.7, "#ff5d5d");
	stage.add(ball);
	stage.text("Oops.", { at: 0.6, y: 0.2 });
	return (t) => {
		ball.position.y = tween(t, 0, 0.8, 5, 0.7, "bounce");
		stage.move(t, 0, stage.seconds, [[0, 2, 8], [0, 1, 0]], [[1, 1.6, 6], [0, 1, 0]]);
	};
});
```

`line: 1` ties the scene to the second line of narration. Record a new voice and the whole film moves with it.

## Good to know

- **It's slow without a graphics card.** The 12.8-second clip took five minutes at 1080p on a two-core machine. Checking it takes about a minute.
- **It doesn't make voices or music.** It places sound effects to the frame, but you bring the files, such as the public domain [SFX Kit](https://github.com/wyzowl/sfx-kit). Bring your own voice recording too. It reads timings from ElevenLabs, Whisper, `.srt` and `.vtt`, and it can plan with estimated timing until you have one.
- **Fonts change the layout.** It uses Inter if you have it, then your system's own font. Run the check on the computer that renders the video.
- **What's been tested:** every change runs on Windows, macOS and Linux, on GitHub's machines. It hasn't been tried on a computer with a graphics card, and the voice timing has only been tested with sample files, not a real recording. [Reports are welcome.](https://github.com/Zoongas/ultimate-youtube-animation-skills/issues)

## Contributing

New looks, moods, shapes, checks and example films are all welcome. [CONTRIBUTING.md](CONTRIBUTING.md) has a list of good first things to do.

For the parts of YouTube that aren't animation, such as titles, retention and channel audits, see Jake Schincariol's [youtube-agent-skill](https://github.com/Jakeschincariol/youtube-agent-skill). It's a separate project.

## License

MIT. The 3D is drawn by [three.js](https://threejs.org), also MIT, which gets downloaded into each new project. This is an independent project, not made or endorsed by Anthropic or YouTube.
