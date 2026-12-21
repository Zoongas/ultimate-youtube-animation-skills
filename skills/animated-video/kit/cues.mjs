// node kit/cues.mjs [timings.json|voice.srt] [--script script.txt] [--pace 155] [--folder .]
// With a timings file: real timing. Without one: an estimate, so you can animate before recording.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { align, estimate, readTimings, sentences, toCues, toSrt } from "./align.mjs";
import { options } from "./chrome.mjs";

const flags = options({ script: "", pace: "", folder: "" });
const folder = flags.folder ?? ".";
const scriptFile = flags.script ?? join(folder, "script.txt");
// one narration line per text line; blank lines and # notes are ignored
const lines = existsSync(scriptFile) ? readFileSync(scriptFile, "utf8").split(/\r?\n/).map((line) => line.trim()).filter((line) => line && !line.startsWith("#")) : null;

let cues;
if (flags._[0]) {
	const content = readFileSync(flags._[0], "utf8");
	const heard = readTimings(content);
	const wanted = lines ?? sentences(heard.map(({ text }) => text).join(" "));
	const { words, matched } = align(wanted, heard);
	if (matched < 0.6) {
		console.error(`Only ${Math.round(matched * 100)}% of the script matches this recording. Is it the right file?`);
		process.exit(1);
	}
	cues = toCues(words, wanted);
	console.log(`Matched ${Math.round(matched * 100)}% of ${words.length} words.`);
	const sound = content.trim().startsWith("{") ? JSON.parse(content).audio_base64 : null;
	if (sound) {
		writeFileSync(join(folder, "voice.mp3"), Buffer.from(sound, "base64"));
		console.log("Saved voice.mp3");
	}
} else if (lines) {
	cues = estimate(lines, Number(flags.pace ?? 155));
	console.log("Estimated timing. Run this again with the real timings once the voice is recorded.");
} else {
	console.error(`No timings file given, and ${scriptFile} does not exist.`);
	process.exit(2);
}

writeFileSync(join(folder, "cues.json"), JSON.stringify(cues, null, "\t"));
writeFileSync(join(folder, "captions.srt"), toSrt(cues));
cues.lines.forEach((line, i) => console.log(`${String(i).padStart(3)}  ${line.start.toFixed(2).padStart(7)}s  ${(line.end - line.start).toFixed(1)}s  ${line.text}`));
console.log(`\n${cues.duration.toFixed(1)}s in total. Wrote cues.json and captions.srt`);
