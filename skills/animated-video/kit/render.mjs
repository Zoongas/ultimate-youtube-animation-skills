// node kit/render.mjs [folder] [--out film.mp4] [--size 1920x1080] [--audio voice.mp3] [--from 0] [--to 12] [--still 3.5]
import { spawn } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openFilm, options, size } from "./chrome.mjs";
import { soundtrack } from "./sound.mjs";

const flags = options({ out: "", size: "", audio: "", from: "", to: "", still: "", crf: "" });
const folder = flags._[0] ?? ".";
const { width, height } = size(flags.size);
const film = await openFilm(folder, { width, height });

try {
	if (flags.still !== undefined) {
		await film.seek(Number(flags.still));
		const out = flags.out ?? join(folder, "still.png");
		writeFileSync(out, await film.shot("png"));
		console.log(out);
	} else {
		const { fps, duration } = film.info;
		const from = Number(flags.from ?? 0);
		const to = Math.min(Number(flags.to ?? duration), duration);
		const frames = Math.round((to - from) * fps);
		const out = flags.out ?? join(folder, "film.mp4");
		const voice = flags.audio ?? (existsSync(join(folder, "voice.mp3")) ? join(folder, "voice.mp3") : undefined);
		const sounds = film.info.sounds.map((sound) => ({ ...sound, file: join(folder, sound.file) }));
		const lost = sounds.find(({ file }) => !existsSync(file));
		if (lost) throw new Error(`There is no sound file at ${lost.file}`);
		const audio = soundtrack({ voice, sounds, from, to: from + frames / fps });
		const ffmpeg = spawn(
			"ffmpeg",
			[
				"-y", "-loglevel", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(fps), "-i", "-",
				...(audio ? [...audio.inputs, "-filter_complex", audio.filter, "-map", "0:v", "-map", "[mix]"] : []),
				"-c:v", "libx264", "-preset", "medium", "-crf", flags.crf ?? "17", "-pix_fmt", "yuv420p",
				"-vf", "scale=out_color_matrix=bt709:out_range=tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
				...(audio ? ["-c:a", "aac", "-b:a", "192k"] : []),
				"-movflags", "+faststart", out,
			],
			{ stdio: ["pipe", "inherit", "inherit"] },
		);
		const finished = new Promise((done, fail) => {
			ffmpeg.once("error", () => fail(new Error("ffmpeg is not installed or not on your PATH. Get it from https://ffmpeg.org/download.html")));
			ffmpeg.once("exit", (code) => (code === 0 ? done() : fail(new Error(`ffmpeg stopped with code ${code}`))));
		});
		finished.catch(() => {});
		ffmpeg.stdin.on("error", () => {});
		const started = Date.now();
		for (let frame = 0; frame < frames && ffmpeg.exitCode === null; frame++) {
			await film.seek(from + frame / fps);
			if (!ffmpeg.stdin.write(await film.shot())) {
				await Promise.race([new Promise((done) => ffmpeg.stdin.once("drain", done)), finished]);
			}
			if (frame % fps === fps - 1 && process.stdout.isTTY) {
				const left = (((Date.now() - started) / (frame + 1)) * (frames - frame - 1)) / 1000;
				process.stdout.write(`\r${frame + 1}/${frames} frames, about ${Math.ceil(left)}s left   `);
			}
		}
		ffmpeg.stdin.end();
		await finished;
		if (process.stdout.isTTY) process.stdout.write("\n");
		console.log(`${out}  ${width}x${height}  ${(frames / fps).toFixed(1)}s  ${audio ? "with sound" : "silent"}`);
	}
	if (film.problems.length) {
		console.error(`\nThe page reported errors:\n${[...new Set(film.problems)].join("\n")}`);
		process.exitCode = 1;
	}
} finally {
	await film.close();
}
