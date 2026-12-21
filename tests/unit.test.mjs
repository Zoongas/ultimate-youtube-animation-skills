import assert from "node:assert/strict";
import { test } from "node:test";
import { align, estimate, fromCharacters, fromSubtitles, phrases, readTimings, sentences, toCues, toSrt } from "../skills/animated-video/kit/align.mjs";
import { contrast, lint, lintFile } from "../skills/animated-video/kit/lint.mjs";
import { soundtrack } from "../skills/animated-video/kit/sound.mjs";

// Builds samples at 10 a second. `draw(time)` gives { grey, texts }.
const film = (seconds, draw) => Array.from({ length: seconds * 10 }, (_, i) => ({ time: i / 10, texts: [], grey: moving(i), ...draw?.(i / 10, i) }));
const moving = (i) => Array.from({ length: 100 }, (_, cell) => (cell * 7 + i * 3) % 90);
const letters = (color, bright = 0) => [..."Hellothere"].map((_, i) => ({ word: i < 5 ? "Hello" : "there", colors: Array(4).fill(i < bright ? [250, 250, 250] : color) }));
const text = (changes = {}) => ({ id: 1, text: "Hello there", caption: false, opacity: 1, size: 0.1, color: "rgb(255, 255, 255)", plate: null, box: [0.3, 0.1, 0.7, 0.2], behind: letters([10, 10, 40]), ...changes });
const rules = (samples, seconds) => lint(samples, { rate: 10, duration: seconds }).map(({ rule }) => rule);

test("a good film has no problems", () => {
	assert.deepEqual(rules(film(4, () => ({ texts: [text()] })), 4), []);
});

for (const [rule, changes] of Object.entries({
	"text-cut-off": { box: [-0.05, 0.1, 0.5, 0.2] },
	"text-near-edge": { box: [0.01, 0.1, 0.5, 0.2] },
	"text-too-small": { size: 0.02 },
	"text-low-contrast": { behind: letters([240, 240, 240]) },
})) {
	test(`finds ${rule}`, () => assert.deepEqual(rules(film(4, () => ({ texts: [text(changes)] })), 4), [rule]));
}

test("one lost letter is enough to fail a title, and the message says where", () => {
	const [problem, ...others] = lint(film(4, () => ({ texts: [text({ behind: letters([10, 10, 40], 1) })] })), { rate: 10, duration: 4 });
	assert.equal(problem.rule, "text-low-contrast");
	assert.match(problem.message, /^"Hello" in "Hello there"/);
	assert.deepEqual(others, []);
});

test("a speck crossing the corner of a letter is fine", () => {
	const behind = letters([10, 10, 40]);
	behind[3].colors = [[250, 250, 250], [10, 10, 40], [10, 10, 40], [10, 10, 40]];
	assert.deepEqual(rules(film(4, () => ({ texts: [text({ behind })] })), 4), []);
});

test("a plate behind text fixes its contrast", () => {
	assert.deepEqual(rules(film(4, () => ({ texts: [text({ plate: "rgba(8, 10, 20, 0.78)", behind: letters([250, 250, 250]) })] })), 4), []);
});

test("finds text that leaves before it can be read, but trusts captions", () => {
	const long = "This sentence has far too many words for one second";
	const brief = (caption) => film(4, (time) => ({ texts: time < 1 ? [text({ text: long, caption })] : [] }));
	assert.deepEqual(rules(brief(false), 4), ["text-too-fast"]);
	assert.deepEqual(rules(brief(true), 4), []);
});

test("finds overlapping text once, not once per frame", () => {
	assert.deepEqual(rules(film(4, () => ({ texts: [text(), text({ id: 2, box: [0.4, 0.15, 0.8, 0.25] })] })), 4), ["text-overlap"]);
});

test("finds frozen, empty and slow openings", () => {
	const still = moving(0);
	assert.ok(rules(film(8, (time) => (time > 3 && time < 7 ? { grey: still } : {})), 8).includes("frozen"));
	assert.ok(rules(film(4, (time) => (time > 2 && time < 3 ? { grey: Array(100).fill(0) } : {})), 4).includes("empty"));
	assert.ok(rules(film(4, (time) => (time < 2 ? { grey: still } : {})), 4).includes("slow-start"));
});

test("finds dangerous flashing, but not small or slow changes", () => {
	const strobe = (share, every) => film(4, (_, i) => ({ grey: moving(i).map((value, cell) => (cell < 100 * share ? (Math.floor(i / every) % 2 ? 230 : 10) : value)) }));
	assert.ok(rules(strobe(1, 1), 4).includes("flashing"));
	assert.ok(!rules(strobe(0.1, 1), 4).includes("flashing"), "a small area is allowed");
	assert.ok(!rules(strobe(1, 5), 4).includes("flashing"), "once a second is allowed");
});

test("contrast matches the WCAG examples", () => {
	assert.equal(contrast([0, 0, 0], [255, 255, 255]).toFixed(1), "21.0");
	assert.equal(contrast([119, 119, 119], [255, 255, 255]).toFixed(2), "4.48");
});

test("checks the finished file", () => {
	const good = { width: 1920, height: 1080, fps: 30, pixels: "yuv420p", audio: { loudness: -14, peak: -1.5 }, seconds: 10 };
	assert.deepEqual(lintFile(good, 10), []);
	const found = (changes) => lintFile({ ...good, ...changes }, 10).map(({ rule }) => rule);
	assert.deepEqual(found({ audio: null }), ["silent"]);
	assert.deepEqual(found({ audio: { loudness: -24, peak: -9 } }), ["too-quiet"]);
	assert.deepEqual(found({ audio: { loudness: -9, peak: 0.4 } }), ["too-loud", "clipping"]);
	assert.deepEqual(found({ width: 1280, height: 720, pixels: "yuv444p", seconds: 6 }), ["low-resolution", "pixel-format", "wrong-length"]);
});

// Voice timing ------------------------------------------------------------------------------

test("reads ElevenLabs character timing", () => {
	const characters = [..."Hi you."];
	const alignment = { characters, character_start_times_seconds: characters.map((_, i) => i / 10), character_end_times_seconds: characters.map((_, i) => (i + 1) / 10) };
	const expected = [{ text: "Hi", start: 0, end: 0.2 }, { text: "you.", start: 0.3, end: 0.7 }];
	assert.deepEqual(fromCharacters(alignment), expected);
	assert.deepEqual(readTimings(JSON.stringify({ audio_base64: "", alignment, normalized_alignment: null })), expected);
});

test("reads both shapes of Whisper output", () => {
	const words = [{ word: " Hello", start: 0, end: 0.4 }, { word: " world", start: 0.4, end: 0.9 }];
	const expected = [{ text: "Hello", start: 0, end: 0.4 }, { text: "world", start: 0.4, end: 0.9 }];
	assert.deepEqual(readTimings(JSON.stringify({ words })), expected);
	assert.deepEqual(readTimings(JSON.stringify({ segments: [{ text: " Hello world", start: 0, end: 0.9, words }] })), expected);
});

test("reads .srt and .vtt", () => {
	const words = fromSubtitles("1\r\n00:00:01,000 --> 00:00:02,000\r\nTwo words\r\n\r\n2\r\n00:01:00,500 --> 00:01:01,000\r\n<i>Later</i>\r\n");
	assert.deepEqual(words.map(({ text }) => text), ["Two", "words", "Later"]);
	assert.equal(words[0].start, 1);
	assert.equal(words[2].start, 60.5);
	assert.equal(readTimings("WEBVTT\n\n00:01.000 --> 00:02.000\nHey").length, 1);
});

test("keeps the script's spelling when speech recognition mishears", () => {
	const heard = ["meet", "zorbeck", "the", "robot"].map((text, i) => ({ text, start: i, end: i + 0.9 }));
	const { words, matched } = align(["Meet Zorvik,", "the robot."], heard);
	assert.deepEqual(words.map(({ text }) => text), ["Meet", "Zorvik,", "the", "robot."]);
	assert.equal(matched, 0.75);
	assert.ok(words[1].start >= 0.899 && words[1].end <= 2.001);
	const cues = toCues(words, ["Meet Zorvik,", "the robot."]);
	assert.equal(cues.lines[1].start, 2);
	assert.equal(cues.duration, 4.5);
});

test("estimated timing runs forward and never overlaps", () => {
	const { lines, duration } = estimate(["One two three.", "Four, five six seven!"]);
	const times = lines.flatMap(({ words }) => words.flatMap(({ start, end }) => [start, end]));
	assert.deepEqual(times, [...times].sort((a, b) => a - b));
	assert.ok(duration > times.at(-1));
});

test("captions never run across a sentence or leave a word over", () => {
	const cut = (text, most) => phrases(text.split(" ").map((word) => ({ text: word })), most).map((words) => words.map(({ text: word }) => word).join(" "));
	assert.deepEqual(cut("You put in ten socks. You got back nine.", 4), ["You put in", "ten socks.", "You got back nine."]);
	assert.deepEqual(cut("You put in ten socks. You got back nine.", 7), ["You put in ten socks.", "You got back nine."]);
	assert.deepEqual(cut("one two three four five six seven eight nine", 4), ["one two three", "four five six", "seven eight nine"]);
	assert.deepEqual(cut("Wait. Ask Dr. Lee first!", 4), ["Wait.", "Ask Dr. Lee first!"]);
	assert.deepEqual(cut("no full stop", 4), ["no full stop"]);
	assert.deepEqual(phrases([], 4), []);
});

test("writes valid subtitles", () => {
	const srt = toSrt(estimate(["A short line that still needs to be split into more than one subtitle."]));
	assert.match(srt, /^1\n00:00:00,300 --> 00:00:0\d,\d{3}\n/);
	assert.ok(srt.split("\n").every((line) => line.length <= 42));
	assert.deepEqual(sentences('Really? "Yes." Fine then'), ["Really?", '"Yes."', "Fine then"]);
});

test("the soundtrack waits for late sounds, joins early ones part way, and skips the rest", () => {
	const sounds = [{ file: "early.wav", time: 1, volume: 0.5 }, { file: "late.wav", time: 5.25, volume: 1 }, { file: "after.wav", time: 9, volume: 1 }];
	const { inputs, filter } = soundtrack({ voice: "voice.mp3", sounds, from: 4, to: 8 });
	assert.deepEqual(inputs, ["-i", "voice.mp3", "-i", "early.wav", "-i", "late.wav"]);
	assert.match(filter, /\[1:a\][^;]*atrim=start=4\.0000[^;]*adelay=0:/);
	assert.match(filter, /\[2:a\][^;]*atrim=start=3\.0000[^;]*volume=0\.5,adelay=0:/);
	assert.match(filter, /\[3:a\][^;]*atrim=start=0\.0000[^;]*adelay=1250:/);
	assert.match(filter, /amix=inputs=3:.*atrim=end=4\.0000\[mix\]$/);
	assert.equal(soundtrack({ sounds: [], from: 0, to: 4 }), null);
});
