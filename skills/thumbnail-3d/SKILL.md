---
name: thumbnail-3d
description: Make a YouTube thumbnail from the video's own 3D scenes and check it can be read at real sizes. Use for "make a thumbnail", "thumbnail ideas", or when a thumbnail looks weak or cluttered.
---

# Thumbnails

A frame from the video is rarely a good thumbnail. Build one shot for it, using the same characters and lighting.

## 1. Decide what it says

The thumbnail and title work as a pair, so they shouldn't repeat each other. The title says what the video is about. The thumbnail shows the moment that makes someone need to know. Offer three different ideas in one line each before building any.

A strong one has **one** subject, **one** emotion and **one** strange thing.

## 2. Build it

Make a second project folder beside the film, `my-film-thumb`, with a single one-second scene. Then:

- **Fill the frame.** The subject should be about half the picture. Bigger than feels right.
- **Push the expression.** Subtle disappears at this size. Use `shocked`, not `calm`.
- **Separate it.** Strong rim light, a simple background, and a colour behind the subject that's nowhere on it.
- **Three or four words at most,** or none. Size 0.18 or bigger, on the side the character isn't.
- **Point the eyes** at the strange thing.
- **Keep the bottom right corner clear.** YouTube puts the video length there.

## 3. Make it and check it

```sh
node kit/thumb.mjs . --at 0.5
```

This writes `thumbnail.jpg` at 3840x2160, and `thumbnail-sizes.png`, which shows it as small as it appears on a phone and in the sidebar, on light and dark. It also points out text that's too small, too long, too faint or in a bad place.

Open the sizes image. If you can't tell what the picture is at the smallest size, take something away.

## 4. Be fair to the viewer

The moment in the thumbnail has to be in the video. A click that ends in disappointment costs more than it earns, because people leave early and don't come back.
