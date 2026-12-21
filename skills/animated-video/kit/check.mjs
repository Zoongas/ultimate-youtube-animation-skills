// node kit/check.mjs [folder] [--file film.mp4] [--size 1920x1080] [--rate 10] [--sheet sheet.jpg] [--json report.json]
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFilm, options, size } from "./chrome.mjs";
import { lint, lintFile } from "./lint.mjs";

const flags = options({ file: "", size: "", rate: "", sheet: "", json: "", strict: true });
const folder = flags._[0] ?? ".";
const wanted = size(flags.size);
// a third of the size is plenty for checking, and much faster
const shrink = Math.min(1, 480 / Math.min(wanted.width, wanted.height));
const film = await openFilm(folder, { width: Math.round((wanted.width * shrink) / 2) * 2, height: Math.round((wanted.height * shrink) / 2) * 2 });
const found = [];
let duration;

try {
	({ duration } = film.info);
	const rate = Number(flags.rate ?? Math.min(15, film.info.fps));
	const samples = [];
	const grid = wanted.width >= wanted.height ? "64, 36" : "36, 64";
	for (let frame = 0; frame / rate < duration; frame++) {
		const time = frame / rate;
		samples.push({ time, ...(await film.evaluate(`film.probe(${time}, ${grid})`)) });
	}
	found.push(...lint(samples, { rate, duration }));

	// Visit a few moments again, out of order. A frame that depends only on time looks the same.
	for (const share of [0.82, 0.13, 0.55, 0.31]) {
		const sample = samples[Math.floor(share * (samples.length - 1))];
		const again = await film.evaluate(`film.probe(${sample.time}, ${grid})`);
		const change = again.grey.reduce((sum, value, i) => sum + Math.abs(value - sample.grey[i]), 0) / again.grey.length;
		if (change > 0.4) {
			found.push({ level: "error", rule: "not-repeatable", time: sample.time, message: "The same moment looks different the second time", fix: "Something uses Math.random(), a clock, or adds to a value every frame. Work everything out from t." });
			break;
		}
	}
	for (const file of new Set(film.info.sounds.map((sound) => sound.file).filter((name) => !existsSync(join(folder, name))))) {
		found.push({ level: "error", rule: "sound-missing", time: film.info.sounds.find((sound) => sound.file === file).time, message: `There is no sound file at ${file}`, fix: "Check the name. The path starts from the project folder." });
	}
	for (const problem of new Set(film.problems)) {
		found.push({ level: "error", rule: "page-error", time: 0, message: problem.split("\n")[0], fix: "Fix this first. Part of the scene may be missing." });
	}

	if (flags.sheet) {
		const place = mkdtempSync(join(tmpdir(), "sheet-"));
		const across = wanted.width >= wanted.height ? 4 : 6;
		const total = across * 3;
		for (let i = 0; i < total; i++) {
			await film.seek(((i + 0.5) / total) * duration);
			writeFileSync(join(place, `${String(i).padStart(2, "0")}.jpg`), await film.shot());
		}
		spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-i", join(place, "%02d.jpg"), "-vf", `scale=480:-2,tile=${across}x3:padding=6`, "-frames:v", "1", flags.sheet], { stdio: "inherit" });
		rmSync(place, { recursive: true, force: true });
	}
} finally {
	await film.close();
}

if (flags.file) {
	const probe = spawnSync("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", flags.file], { encoding: "utf8" });
	if (probe.status !== 0) {
		console.error(`Could not read ${flags.file}. ${probe.error ? "Is ffmpeg installed?" : probe.stderr}`);
		process.exit(2);
	}
	const { streams, format } = JSON.parse(probe.stdout);
	const video = streams.find((stream) => stream.codec_type === "video");
	const [top, bottom] = video.avg_frame_rate.split("/").map(Number);
	let audio = null;
	if (streams.some((stream) => stream.codec_type === "audio")) {
		const { stderr } = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", flags.file, "-vn", "-af", "ebur128=peak=true", "-f", "null", "-"], { encoding: "utf8" });
		const summary = stderr.slice(stderr.lastIndexOf("Summary:"));
		audio = { loudness: Number(/I:\s+(-?[\d.]+|-inf)/.exec(summary)?.[1].replace("-inf", "-70")), peak: Number(/Peak:\s+(-?[\d.]+|-inf)/.exec(summary)?.[1].replace("-inf", "-70")) };
	}
	found.push(...lintFile({ width: video.width, height: video.height, fps: top / bottom, pixels: video.pix_fmt, audio, seconds: Number(format.duration) }, duration));
}

const errors = found.filter(({ level }) => level === "error").length;
for (const { level, rule, time, message, fix } of found) {
	console.log(`${level === "error" ? "ERROR  " : "warning"}  ${time.toFixed(2).padStart(6)}s  ${rule}\n         ${message}\n         ${fix}\n`);
}
console.log(found.length ? `${errors} errors, ${found.length - errors} warnings in ${duration.toFixed(1)}s of film.` : `No problems found in ${duration.toFixed(1)}s of film.`);
if (flags.sheet) console.log(`Contact sheet: ${flags.sheet}. Look at it. The checks can't tell whether it is any good.`);
if (flags.json) writeFileSync(flags.json, JSON.stringify({ duration, problems: found }, null, "\t"));
process.exit(errors || (flags.strict && found.length) ? 1 : 0);
