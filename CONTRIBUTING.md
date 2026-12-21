# Contributing

Fixes, new looks, new shapes, new checks and better writing in the skills are all welcome. Small pull requests are easiest to review.

## Get it running

You need Node 22 or newer, ffmpeg, and Chrome, Edge or Chromium.

```sh
node --test tests/*.test.mjs
```

The film tests open a real browser, so they take a minute or two. To work on something visual, make a project and look at it:

```sh
node skills/animated-video/kit/new.mjs /tmp/try --from examples/lost-sock
cd /tmp/try && node kit/preview.mjs
```

The project gets its own copy of `kit/`. Copy your changes back into `skills/animated-video/kit/` when they work.

## Good first things to do

- **A new look** in `LOOKS` in `studio.js`, such as underwater, snow or neon rain. Include a still.
- **A new mood** in `character.js`, such as angry, bored or proud.
- **A new shape** in `shapes`, such as a cloud, a tree or a speech bubble.
- **Another subtitle or timing format** in `align.mjs`.
- **A new example film.** Keep it under 20 seconds, with an original character and story.
- **Reports from your own computer,** especially one with a graphics card. How long did ten seconds of film take to render?

## What a change needs

- **A new check in `lint.mjs`** needs two tests: one film it should catch, and one it should leave alone. It also needs a row in the table in `skills/video-check/SKILL.md`. A test fails if you forget.
- **Anything drawn** has to depend on `t` alone. No `Math.random()` and no adding to the last position.
- **Anything visual** needs a before and after picture in the pull request.
- **No new npm packages** without opening an issue first. three.js is the only one, and that's on purpose.
- **Only your own work,** or work whose license allows it, with credit. No characters, logos or music from films, games or brands.

If you used AI to write a change, that's fine. Run it, look at the result, and be ready to answer questions about it.
