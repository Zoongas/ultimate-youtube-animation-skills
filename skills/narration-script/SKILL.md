---
name: narration-script
description: Write narration for an animated video so every line can be drawn. Use for "write a script", "voiceover", "narration for my video", or when a script sounds flat, too long, or hard to animate.
---

# Narration script

A script for animation has two jobs: keep someone listening, and give the animator something to draw. Write it into `script.txt`, one line per line. Scenes point at lines by number, starting from 0.

## Before writing

Get three things, and only ask for what's missing: the one-sentence idea, how long it should be, and who it's for. Plan about 150 spoken words per minute, so a one-minute video is about 150 words, not 300.

## The shape

1. **Open a loop** (first 5 seconds). A question, a contradiction or a problem the viewer can't answer yet. "You put in ten socks. You got back nine."
2. **Make it matter** (next 10 seconds). Why this is stranger, bigger or closer to home than they think.
3. **Take steps, each one caused by the last.** Join them with "so" or "but". If two lines only connect with "and then", one of them can go.
4. **Turn once.** Something the viewer assumed is wrong.
5. **Close the loop** you opened, then stop. No recap, no "so that's how".

## Line by line

- **One line is one picture.** If you can't say what's on screen during a line, rewrite the line.
- **Short, then long, then short.** Read it aloud. If you run out of breath, split it.
- **Use things, not ideas.** "A stack of phones as tall as a house" can be animated. "A significant quantity" can't.
- **Speak to one person.** "You", not "viewers" or "people".
- **Cut the run-up.** Delete "in this video", "basically", "it's important to note", "did you know that".
- **Leave gaps.** A line of three words lets a big moment land.

## Facts

Mark anything factual with a `#` note under the line, with the source. Notes are ignored by the tools. If you can't find a source, soften the claim or drop it. Never invent a number because it sounds right.

```
A blue whale's heart is about as big as a golf cart.
# check this before recording
```

## Finish

Run `node kit/cues.mjs`. It prints how long each line lasts. Look for:

- A line over 7 seconds: split it, or plan two shots for it.
- A first line over 4 seconds: shorten it.
- A total that's well over the target: cut a whole step, not a word from every line.

Show the person the script and the total time, and get a yes before animating.
