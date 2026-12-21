// Runs the real tools: makes a project, checks it, renders it, and breaks it on purpose.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

const kit = fileURLToPath(new URL("../skills/animated-video/kit/", import.meta.url));
const place = mkdtempSync(join(tmpdir(), "film-test-"));
const project = join(place, "my film");
const run = (...words) => {
	const { status, stdout, stderr } = spawnSync(process.execPath, words, { cwd: project, encoding: "utf8" });
	return { status, output: stdout + stderr };
};
const scene = (code, options = "{ seconds: 2 }") =>
	writeFileSync(join(project, "film.js"), `import { createFilm, shapes } from "./kit/studio.js";\nconst film = createFilm({ look: "night" });\nfilm.scene("test", ${options}, (stage) => {${code}});\nfilm.start();`);
const problems = () => {
	rmSync(join(project, "report.json"), { force: true });
	const { output } = run("kit/check.mjs", ".", "--json", "report.json");
	try {
		return JSON.parse(readFileSync(join(project, "report.json"), "utf8")).problems.map(({ rule }) => rule);
	} catch {
		throw new Error(output);
	}
};

before(() => {
	const made = spawnSync(process.execPath, [join(kit, "new.mjs"), project], { encoding: "utf8" });
	assert.equal(made.status, 0, made.stdout + made.stderr);
});
after(() => rmSync(place, { recursive: true, force: true }));

test("a new project passes its own check", () => {
	const { status, output } = run("kit/check.mjs", ".");
	assert.equal(status, 0, output);
	assert.match(output, /No problems found/);
});

test("renders a video with sound that passes the file check", () => {
	spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "lavfi", "-i", "sine=frequency=330:duration=8", "-af", "volume=0.2", "voice.mp3"], { cwd: project });
	const made = run("kit/render.mjs", ".", "--size", "640x360", "--from", "1", "--to", "2.5", "--out", "part.mp4");
	assert.equal(made.status, 0, made.output);
	assert.match(made.output, /640x360 {2}1\.5s {2}with sound/);
	const { streams, format } = JSON.parse(spawnSync("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", "part.mp4"], { cwd: project, encoding: "utf8" }).stdout);
	assert.ok(Math.abs(Number(format.duration) - 1.5) < 0.1);
	const video = streams.find(({ codec_type: type }) => type === "video");
	assert.equal(video.pix_fmt, "yuv420p");
	assert.equal(Number(video.nb_frames), 45);
	rmSync(join(project, "voice.mp3"));
});

test("puts a sound effect exactly where the scene asks", () => {
	// a tenth of a second of silence, then the part that should land on the beat
	spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "lavfi", "-i", "sine=frequency=660:duration=0.3", "-af", "adelay=100", "beep.wav"], { cwd: project });
	const code = (file) => `
		stage.sound("${file}", { at: 0.8, sync: 0.1 });
		const ball = stage.add(shapes.ball(1, "#ff0000"));
		return (t) => { ball.position.x = t; stage.shoot([0, 1, 7], [0, 1, 0]); };`;
	scene(code("beep.wav"));
	const made = run("kit/render.mjs", ".", "--size", "320x180", "--out", "beep.mp4");
	assert.match(made.output, /with sound/, made.output);
	const { stderr } = spawnSync("ffmpeg", ["-hide_banner", "-i", "beep.mp4", "-af", "silencedetect=noise=-35dB:d=0.2", "-f", "null", "-"], { cwd: project, encoding: "utf8" });
	const starts = Number(/silence_end: ([\d.]+)/.exec(stderr)[1]);
	assert.ok(Math.abs(starts - 0.8) < 0.04, `heard at ${starts}`);

	scene(code("missing.wav"));
	assert.ok(problems().includes("sound-missing"));
	assert.match(run("kit/render.mjs", ".", "--size", "320x180").output, /no sound file at/);
});

test("makes a thumbnail", () => {
	const { output } = run("kit/thumb.mjs", ".", "--at", "2");
	assert.match(output, /3840x2160/);
	assert.ok(statSync(join(project, "thumbnail-sizes.png")).size > 1000);
});

test("finds a film that uses Math.random()", () => {
	scene(`const box = stage.add(shapes.box(2, 2, 2, "#ff0000")); return (t) => { box.position.set(Math.random() * 4 - 2, 1, 0); stage.shoot([0, 2, 7], [0, 1, 0]); };`);
	assert.ok(problems().includes("not-repeatable"));
});

test("finds a film that adds to a position every frame", () => {
	scene(`const box = stage.add(shapes.box(2, 2, 2, "#ff0000")); return () => { box.position.x += 0.05; stage.shoot([0, 2, 7], [0, 1, 0]); };`);
	assert.ok(problems().includes("not-repeatable"));
});

test("finds unreadable, clashing and cut-off text in a real browser", () => {
	scene(`
		const box = stage.add(shapes.box(3, 3, 3, "#ffffff", { at: [0, 1.5, 0] }));
		stage.text("White on white", { y: 0.5, size: 0.1, enter: "none" });
		stage.text("Right on top of it", { y: 0.52, size: 0.1, enter: "none", color: "#ff0000" });
		stage.text("Leaving the frame", { x: 0.98, y: 0.2, size: 0.1, enter: "none" });
		stage.text("tiny", { y: 0.85, size: 0.02, enter: "none" });
		return (t) => { box.rotation.y = t; stage.shoot([0, 2, 7], [0, 1.5, 0]); };`);
	const found = problems();
	for (const rule of ["text-low-contrast", "text-overlap", "text-cut-off", "text-too-small"]) assert.ok(found.includes(rule), `${rule} missing from ${found}`);
});

test("finds one letter of a title crossing something bright", () => {
	// Fonts differ from one machine to the next, so measure where the first letter landed.
	const title = (away) => `
		const ball = stage.add(shapes.ball(0.45, "#ffffff", { at: [0, 1, 0], glow: 1 }));
		const box = stage.add(shapes.box(1, 1, 1, "#ff0000", { at: [0, -0.4, 0] }));
		stage.text("Easier to read", { x: 0.5, y: 0.5, size: 0.09, enter: "none" });
		return (t) => {
			const range = document.createRange();
			const words = [...document.querySelectorAll(".film-text")].find((element) => element.textContent.startsWith("Easier")).firstChild;
			range.setStart(words, 0);
			range.setEnd(words, 1);
			const edge = Math.tan((35 / 2) * (Math.PI / 180)) * 7 * (innerWidth / innerHeight);
			ball.position.x = ((range.getBoundingClientRect().left / innerWidth) * 2 - 1) * edge - ${away};
			box.rotation.y = t;
			stage.shoot([0, 1, 7], [0, 1, 0]);
		};`;
	scene(title(0));
	assert.deepEqual(problems(), ["text-low-contrast"]);
	scene(title(0.8));
	assert.deepEqual(problems(), []);
});

test("finds a strobe", () => {
	scene(`const wall = stage.add(shapes.box(30, 30, 0.1, "#ffffff", { at: [0, 0, -2], glow: 1 })); return (t) => { wall.visible = Math.floor(t * 10) % 2 === 0; stage.shoot([0, 2, 7], [0, 1, 0]); };`);
	assert.ok(problems().includes("flashing"));
});

test("explains itself when a scene is broken", () => {
	scene(`return () => {};`, `{ line: 9 }`);
	const { status, output } = run("kit/check.mjs", ".");
	assert.notEqual(status, 0);
	assert.match(output, /narration line 9/);
});
