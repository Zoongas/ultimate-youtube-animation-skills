---
name: character
description: Design an original 3D character or mascot in code and act with it, including expressions, blinking, talking, waving and jumping. Use for "make a mascot", "give it a face", "make the character talk", or keeping a character the same across videos.
---

# Characters

`createCharacter()` in `kit/character.js` gives you a soft, rounded creature with a full set of controls. Treat it as a starting body, not the finished design.

## Make it someone

A mascot that works can be recognised from its outline alone. Pick **one** strong idea and push it: a very tall head, one huge eye, legs far too short, a hat that never comes off. Then:

1. Ask what the character is like before what it looks like. "Nervous but nosy" decides the eyes, the posture and the timing.
2. Choose two colours and one small accent. Check it stands out against every look it will appear in.
3. Add your idea as extra shapes on `hero.body` (moves with the body) or `hero.face` (moves with the head):

```js
const hero = createCharacter({ color: "#4cc9f0", belly: "#e8fbff", height: 1.6 });
hero.body.add(shapes.ring(0.66, 0.06, "#ff5d5d", { at: [0, -0.1, 0], turn: [Math.PI / 2, 0, 0] })); // a belt
```

4. Draw a sheet: every mood on one frame, front and three-quarter. Show the person and settle it.
5. Move the finished design into its own file, such as `mascot.js`, and import it in every video. **Then stop changing it.** Consistency is what makes it a mascot.

Make something original. Don't rebuild a character from a film, game, show or brand, even with the colours changed.

## Act

```js
hero.pose(t, {
	mood: "calm", to: "shocked", blend: progress(t, 1.2, 0.2),   // change expression over time
	look: [0.6, 0.2],     // where the eyes go: left/right, up/down, -1 to 1
	talk: talking(cues, stage.start + t),
	wave: progress(t, 0.3, 0.4),
	hop: Math.max(0, Math.sin(t * 6)) * 0.4,
	lean: 0.1, squash: 0,
});
```

Moods: `calm happy shocked suspicious sad asleep`. Breathing, swaying and blinking happen by themselves.

What makes it feel alive:

- **Eyes first.** Eyes move, then the head, then the body, each about 0.1 seconds after the last.
- **React late.** Something happens, then 0.2 seconds of nothing, then the reaction. The pause is the joke.
- **Squash before a jump, stretch during it, squash on landing.**
- **Look at what matters.** The audience looks wherever the character looks.
- **Be still sometimes.** One movement at a time reads better than all of them.

If a character has a face and isn't doing anything, give it something to look at.
