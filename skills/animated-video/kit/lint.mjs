// The rules behind check.mjs, kept separate from the browser so they can be tested alone.
// Input: samples = [{ time, grey: [0-255...], texts: [...] }], taken at a steady rate.

export const LIMITS = {
	margin: 0.03, // titles closer to the edge than this look cut off, and TVs may crop them
	smallest: 0.035, // text height as a share of the short side; smaller is unreadable on a phone
	wordsPerSecond: 3.3, // comfortable on-screen reading speed
	minimumRead: 0.9, // seconds before the first word is even noticed and read
	contrast: 3, // WCAG minimum for large text
	still: 2.5, // seconds without any movement before a shot feels frozen
	flashes: 3, // per second; more can trigger seizures (WCAG 2.3.1)
	slowStart: 1.5, // seconds a viewer will wait for something to happen
};

const luminance = ([r, g, b]) => {
	const [x, y, z] = [r, g, b].map((value) => {
		const c = value / 255;
		return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * x + 0.7152 * y + 0.0722 * z;
};
export const contrast = (a, b) => {
	const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return (high + 0.05) / (low + 0.05);
};
const rgb = (css) => css.match(/[\d.]+/g).slice(0, 3).map(Number);
const words = (text) => text.trim().split(/\s+/).filter(Boolean).length;
const difference = (a, b) => a.reduce((sum, value, i) => sum + Math.abs(value - b[i]), 0) / a.length;
const average = (list) => list.reduce((sum, value) => sum + value, 0) / list.length;
const short = (text) => (text.length > 40 ? `${text.slice(0, 38)}...` : text).replace(/\s+/g, " ");

export function lint(samples, { rate, duration }) {
	const found = [];
	const report = (level, rule, time, message, fix) => found.push({ level, rule, time: Number(time.toFixed(2)), message, fix });

	// Text ------------------------------------------------------------------------------
	const seen = new Map();
	for (const { time, texts } of samples) {
		for (const text of texts) {
			const entry = seen.get(text.id) ?? { ...text, first: time, last: time, boxes: [], longest: text.text };
			entry.last = time;
			if (text.text.length > entry.longest.length) entry.longest = text.text; // typed-on text grows
			if (text.opacity > 0.9) {
				entry.boxes.push({ time, box: text.box });
				const front = rgb(text.color);
				const letters = text.plate ? [{ word: text.text, colors: [rgb(text.plate)] }] : (text.behind ?? []);
				// Every letter counts: one that melts into a bright spot breaks the title. A letter is
				// lost when half of what is behind it is too close to its own colour.
				for (const { word, colors } of letters) {
					const values = colors.map((color) => contrast(front, color)).sort((a, b) => a - b);
					const value = values[Math.ceil(values.length / 2) - 1];
					if (value < (entry.weak?.value ?? Infinity)) entry.weak = { time, value, word };
				}
			}
			seen.set(text.id, entry);
		}
	}
	for (const entry of seen.values()) {
		const name = `"${short(entry.longest)}"`;
		const outside = entry.boxes.find(({ box }) => box[0] < 0 || box[1] < 0 || box[2] > 1 || box[3] > 1);
		const tight = entry.boxes.find(({ box }) => box[0] < LIMITS.margin || box[1] < LIMITS.margin || box[2] > 1 - LIMITS.margin || box[3] > 1 - LIMITS.margin);
		if (outside) report("error", "text-cut-off", outside.time, `${name} runs off the edge of the frame`, "Make it shorter or smaller, or move it inwards.");
		else if (tight) report("warning", "text-near-edge", tight.time, `${name} is almost touching the edge`, `Keep ${LIMITS.margin * 100}% of the frame clear on every side.`);
		if (entry.size < LIMITS.smallest) report("error", "text-too-small", entry.first, `${name} is ${(entry.size * 100).toFixed(1)}% of the frame's short side`, `Use size ${LIMITS.smallest} or more. Most people watch on a phone.`);

		const shown = entry.last - entry.first + 1 / rate;
		const needed = Math.max(LIMITS.minimumRead, words(entry.longest) / LIMITS.wordsPerSecond);
		if (!entry.caption && shown < needed - 1 / rate) {
			report("error", "text-too-fast", entry.first, `${name} is on screen for ${shown.toFixed(1)}s but takes about ${needed.toFixed(1)}s to read`, "Hold it longer or cut words.");
		}
		// captions have a dark outline that this measurement can't see
		if (!entry.caption && entry.weak?.value < LIMITS.contrast) {
			const { word, value, time } = entry.weak;
			const where = word === entry.longest.trim() ? name : `"${short(word)}" in ${name}`;
			report("error", "text-low-contrast", time, `${where} has a contrast of ${value.toFixed(1)} with what is behind it`, `Needs ${LIMITS.contrast}. Change the colour, move it, or use style: "plate".`);
		}
	}
	const clashes = new Set();
	for (const { time, texts } of samples) {
		const solid = texts.filter((text) => text.opacity > 0.9);
		solid.forEach((a, i) => {
			for (const b of solid.slice(i + 1)) {
				const wide = Math.min(a.box[2], b.box[2]) - Math.max(a.box[0], b.box[0]);
				const high = Math.min(a.box[3], b.box[3]) - Math.max(a.box[1], b.box[1]);
				const pair = `${a.caption ? "captions" : a.id}/${b.caption ? "captions" : b.id}`;
				if (wide > 0.01 && high > 0.01 && !clashes.has(pair)) {
					clashes.add(pair);
					report("error", "text-overlap", time, `"${short(a.text)}" and "${short(b.text)}" are on top of each other`, "Move one of them, or show them one after the other.");
				}
			}
		});
	}

	// Picture ------------------------------------------------------------------------------
	const moves = samples.slice(1).map((sample, i) => difference(sample.grey, samples[i].grey));
	let since = 0;
	for (let i = 0; i <= moves.length; i++) {
		const moving = i === moves.length || moves[i] > 0.12;
		if (!moving) continue;
		const length = (i - since) / rate;
		if (length >= LIMITS.still) {
			report("warning", "frozen", samples[since].time, `Nothing moves for ${length.toFixed(1)}s`, "Add a slow camera push, idle motion, or cut away sooner.");
		}
		since = i + 1;
	}
	let empty = null;
	for (const sample of samples) {
		const middle = average(sample.grey);
		const spread = Math.sqrt(average(sample.grey.map((value) => (value - middle) ** 2)));
		if (spread < 2.5) empty ??= sample.time;
		else {
			if (empty !== null && sample.time - empty >= 0.5) report("error", "empty", empty, `The picture is blank for ${(sample.time - empty).toFixed(1)}s`, "Something is missing, off camera, or unlit.");
			empty = null;
		}
	}
	if (empty !== null && duration - empty >= 0.5) report("error", "empty", empty, `The picture is blank until the end`, "Something is missing, off camera, or unlit.");
	const early = moves.slice(0, Math.ceil(LIMITS.slowStart * rate));
	if (early.length && Math.max(...early) < 0.5 && !samples.slice(0, early.length).some(({ texts }) => texts.length)) {
		report("warning", "slow-start", 0, `Nothing happens in the first ${LIMITS.slowStart}s`, "Open on movement or a line of text. This is where most viewers leave.");
	}

	// A flash is a jump in brightness and back again, over at least a quarter of the picture.
	const cells = samples[0]?.grey.length ?? 0;
	const turns = Array.from({ length: cells }, () => []);
	const extreme = samples[0]?.grey.map((value) => ({ value, direction: 0 })) ?? [];
	samples.slice(1).forEach(({ time, grey }) => {
		grey.forEach((value, cell) => {
			const state = extreme[cell];
			const [now, before] = [luminance([value, value, value]), luminance([state.value, state.value, state.value])];
			const direction = Math.sign(now - before);
			if (direction === state.direction) state.value = value;
			else if (Math.abs(now - before) >= 0.1 && Math.min(now, before) < 0.8) {
				if (state.direction !== 0) turns[cell].push(time);
				Object.assign(state, { value, direction });
			}
		});
	});
	for (let time = 0; time < duration; time += 0.25) {
		// a flash is a pair of opposite changes
		const flashing = turns.filter((times) => times.filter((turn) => turn >= time && turn < time + 1).length / 2 > LIMITS.flashes).length;
		if (flashing / cells >= 0.25) {
			report("error", "flashing", time, `More than ${LIMITS.flashes} flashes in one second`, "Slow it down or shrink it. Fast flashing can trigger seizures.");
			break;
		}
	}
	return found.sort((a, b) => a.time - b.time);
}

// The finished file, from ffprobe and ffmpeg's loudness meter
export function lintFile({ width, height, fps, pixels, audio, seconds }, expected) {
	const found = [];
	const report = (level, rule, message, fix) => found.push({ level, rule, time: 0, message, fix });
	if (Math.min(width, height) < 1080) report("warning", "low-resolution", `The file is ${width}x${height}`, "Upload at least 1920x1080. YouTube compresses smaller videos harder.");
	if (pixels !== "yuv420p") report("error", "pixel-format", `The file uses ${pixels}`, "Render with kit/render.mjs, or add -pix_fmt yuv420p. Other formats don't play everywhere.");
	if (fps < 23) report("warning", "frame-rate", `The file runs at ${fps.toFixed(1)} frames per second`, "Use 24, 30 or 60.");
	if (expected && Math.abs(expected - seconds) > 0.2) report("error", "wrong-length", `The film is ${expected.toFixed(1)}s but the file is ${seconds.toFixed(1)}s`, "Render it again. It may have stopped early.");
	if (!audio) report("warning", "silent", "The file has no sound", "Add narration or music with --audio.");
	else {
		if (audio.loudness < -17) report("warning", "too-quiet", `Loudness is ${audio.loudness.toFixed(1)} LUFS`, "Aim for about -14. YouTube turns loud videos down but does not turn quiet ones up.");
		if (audio.loudness > -11) report("warning", "too-loud", `Loudness is ${audio.loudness.toFixed(1)} LUFS`, "Aim for about -14. YouTube will turn it down, so the punch is wasted.");
		if (audio.peak > -0.5) report("error", "clipping", `Peaks reach ${audio.peak.toFixed(1)} dB`, "Lower the volume. This will crackle.");
	}
	return found;
}
