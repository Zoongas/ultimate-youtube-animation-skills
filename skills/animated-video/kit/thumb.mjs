// node kit/thumb.mjs [folder] [--at 2.5] [--out thumbnail.jpg]
// Makes a 3840x2160 thumbnail, the size YouTube recommends, and shows it as small as people see it.
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFilm, options } from "./chrome.mjs";
import { lint } from "./lint.mjs";

const flags = options({ at: "", out: "" });
const folder = flags._[0] ?? ".";
const out = flags.out ?? join(folder, "thumbnail.jpg");
const film = await openFilm(folder, { width: 3840, height: 2160 });
let sample;
try {
	const time = Number(flags.at ?? film.info.duration / 2);
	sample = { time, ...(await film.evaluate(`film.probe(${time})`)) };
	await film.seek(time);
	const place = mkdtempSync(join(tmpdir(), "thumb-"));
	writeFileSync(join(place, "full.png"), await film.shot("png"));
	const ffmpeg = (...rest) => spawnSync("ffmpeg", ["-y", "-loglevel", "error", ...rest], { stdio: "inherit" }).status === 0 || process.exit(1);
	ffmpeg("-i", join(place, "full.png"), "-q:v", "2", out);
	// a phone's home screen, then the sidebar, on light and dark
	ffmpeg("-i", out, "-filter_complex", "[0]split=4[a][b][c][d];[a]scale=336:-1,pad=400:220:32:16:white[a1];[b]scale=168:-1,pad=232:220:32:62:white[b1];[c]scale=336:-1,pad=400:220:32:16:0x0f0f0f[c1];[d]scale=168:-1,pad=232:220:32:62:0x0f0f0f[d1];[a1][b1][c1][d1]hstack=4,scale=2*iw:-1:flags=neighbor", "-frames:v", "1", out.replace(/\.\w+$/, "-sizes.png"));
	rmSync(place, { recursive: true, force: true });
} finally {
	await film.close();
}

const notes = lint([sample], { rate: 1, duration: 1 }).filter(({ rule }) => rule !== "text-too-fast").map(({ message, fix }) => `${message}. ${fix}`);
const texts = sample.texts.filter(({ caption }) => !caption);
const words = texts.flatMap(({ text }) => text.split(/\s+/)).filter(Boolean).length;
if (words > 5) notes.push(`There are ${words} words on it. Three or four is plenty, and the title says the rest.`);
for (const { text, size, box } of texts) {
	if (size < 0.12) notes.push(`"${text}" is too small to read in the sidebar. Use size 0.12 or more.`);
	if (box[2] > 0.85 && box[3] > 0.86) notes.push(`"${text}" sits where YouTube puts the video length. Keep the bottom right corner clear.`);
}
if (sample.texts.some(({ caption }) => caption)) notes.push("A caption is showing. Choose another moment with --at, or make a separate thumbnail scene.");
console.log([`${out}  3840x2160  ${(statSync(out).size / 1e6).toFixed(1)} MB${statSync(out).size > 2e6 ? " (over 2 MB, so upload it from a computer: the phone app may refuse it)" : ""}`, ...notes.map((note) => `- ${note}`), "Look at the -sizes image. If you can't tell what it is at the smallest size, simplify it."].join("\n"));
process.exit(notes.length ? 1 : 0);
