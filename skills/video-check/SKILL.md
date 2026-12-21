---
name: video-check
description: Test an animated video for problems people would notice, such as unreadable or cut-off text, low contrast, dangerous flashing, frozen shots, blank frames, bad loudness or the wrong format. Use before any render or upload, or for "check my video" and "is this ready to post".
---

# Video check

```sh
node kit/check.mjs . --sheet sheet.jpg        # the scenes, before a long render
node kit/check.mjs . --file film.mp4          # and the finished file too
node kit/check.mjs . --size 1080x1920         # the vertical version
```

Exit code 1 means there's at least one error. Add `--strict` to fail on warnings too.

## What it finds

| Rule | Meaning |
|---|---|
| `text-cut-off`, `text-near-edge` | Text leaves the frame, or almost does |
| `text-too-small` | Can't be read on a phone |
| `text-too-fast` | Gone before most people finish reading |
| `text-low-contrast` | Blends into what's behind it, even for a moment |
| `text-overlap` | Two texts on top of each other |
| `flashing` | More than three flashes a second over a quarter of the picture. **Never ship this.** It can trigger seizures |
| `frozen` | Nothing moves for 2.5 seconds or more |
| `empty` | A blank picture, usually an object off camera or unlit |
| `slow-start` | Nothing happens in the opening |
| `not-repeatable` | The same moment renders differently each time |
| `page-error` | Something in the code failed |
| `sound-missing` | A sound effect's file isn't where the film says |
| `silent`, `too-quiet`, `too-loud`, `clipping` | Sound problems in the finished file |
| `pixel-format`, `low-resolution`, `frame-rate`, `wrong-length` | File problems |

## How to fix them

Work in this order: `page-error`, `not-repeatable`, `empty`, `flashing`, then text, then the rest. The early ones often cause the later ones.

Fix the scene, not the number. If a title is too fast, cut words before stretching the shot. If contrast is low, move the title away from the bright thing before adding a plate behind it. **Don't raise a limit in `lint.mjs` to make a problem go away.**

A warning can be right for the story. A frozen frame before a punchline is fine. If you keep one on purpose, tell the person which and why.

## Then use your eyes

A clean report means the measurable things are fine. It can't tell whether the video is good. Open `sheet.jpg` and go through it:

1. **Cover the captions.** Is the story still roughly clear?
2. **Which three frames are weakest?** Fix those.
3. **Is anything half off screen, floating, or passing through something else?**
4. **Do neighbouring shots look too alike?** Change the size of the subject or the angle.
5. **Would the first frame make someone stop scrolling?**

Tell the person what the checker found, what you fixed, and anything you're still unsure about. Don't say a video is ready if errors remain.
