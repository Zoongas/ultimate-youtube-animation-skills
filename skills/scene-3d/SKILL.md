---
name: scene-3d
description: Build and light 3D scenes in code so they look like a film, not a flat diagram. Use for "make it 3D", "better lighting", "it looks flat", camera moves, or any new shot in an animated video project.
---

# 3D scenes

Works in `film.js` inside a project made by `animated-video`. The engine is `kit/studio.js`, on top of three.js.

## The one rule

**Every frame is worked out from `t` alone.** A scene returns a function of time that sets positions. It never adds to the last position.

```js
ball.position.x = t * 2;      // right
ball.position.x += 0.03;      // wrong: different on every render
```

That's why `Math.random()`, `Date.now()` and `performance.now()` are banned. Use `random(seed)` and `drift(t, seed)`, which give the same answer every time. `check.mjs` catches this as `not-repeatable`.

## A scene

```js
film.scene("drop", { line: 1, look: "arcade" }, (stage) => {
	// build once
	const cup = shapes.tube(0.6, 1.2, "#ff5d5d", { top: 0.75 });
	stage.add(cup);
	stage.text("Too late.", { at: 0.8, y: 0.18, size: 0.11 });

	// then draw any moment of it
	return (t) => {
		cup.position.y = tween(t, 0, 0.7, 5, 0.6, "bounce");
		stage.move(t, 0, stage.seconds, [[0, 2, 8], [0, 1, 0]], [[1, 1.6, 6], [0, 1, 0]]);
	};
});
```

- **Shapes:** `box ball pill tube ring path group`. Options: `at`, `turn`, `rough` (0 shiny, 1 matte), `metal`, `clear` (varnish), `glow`, `shadow`, and `detail` (2 or 3 for a smoother outline up close, on `ball` and `pill`).
- **Time:** `tween(t, start, seconds, from, to, curve)` and `progress(t, start, seconds, curve)`. Curves: `linear in out inOut back bounce`.
- **Camera:** `stage.move(t, start, seconds, [position, target, fov], [position, target, fov])`, or `stage.shoot(position, target, { fov, roll, shake })`.
- **Air:** `dust()` adds floating specks. Call `.at(t)` on it every frame.
- Anything else in three.js works too, through `stage.THREE`.

Scale: a character is about 1.7 tall and stands on `y = 0`. Keep everything in that world.

## Lighting

Four looks are built in: `night`, `golden`, `studio`, `arcade`. Each has a key light that pools on the floor, a weak fill, and a coloured rim light from behind. Change look when the story changes place or mood, not for variety.

When a shot looks flat, it's nearly always one of these. Check them in order:

1. **No dark side.** There's too much fill. Real depth needs part of the subject in shadow.
2. **Subject melts into the background.** Strengthen the rim (`stage.rim.intensity`) or change the subject's colour.
3. **Everything is at the same distance.** Put something small and out of the way in front, and something large and hazy behind.
4. **The camera is at eye level, dead centre.** Go lower to make something powerful, higher to make it small. Move a little to one side.
5. **Sharp cubes.** Rounded edges catch light. `shapes.box` rounds by default, so don't turn it off.
6. **Everything is equally shiny.** Mix one glossy thing with matte ones.

Pass your own look as an object if none fits. Copy one from `LOOKS` in `kit/studio.js` and change the colours.

## Movement

- **Get ready, act, settle.** A small move the other way first, then the action, then overshoot (`back`).
- **Nothing starts or stops together.** Offset things by 2 to 4 frames (0.07 to 0.13 seconds).
- **Heavy things** start slowly and barely bounce. **Light things** start fast and drift.
- **The camera always has a reason:** push in for "look at this", pull out for "look how big", follow for a chase. One move per shot.
- Cut on movement. A cut from still to still feels like a slideshow.

## Look before moving on

Render a still at the start, middle and end of every scene and open each one: `node kit/render.mjs . --still 4.2 --out look.png`. Code that runs isn't the same as a shot that works.
