// Turns any kind of voice timing into one format:
// { duration, lines: [{ text, start, end, words: [{ text, start, end }] }] }

const plain = (word) => word.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const split = (text) => text.trim().split(/\s+/).filter(Boolean);
const round = (value) => Number(value.toFixed(3));

// ElevenLabs "with-timestamps" gives one time per character
export function fromCharacters({ characters, character_start_times_seconds: starts, character_end_times_seconds: ends }) {
	const words = [];
	let word = null;
	characters.forEach((character, i) => {
		if (/\s/.test(character)) {
			word = null;
			return;
		}
		if (!word) words.push((word = { text: "", start: starts[i], end: ends[i] }));
		word.text += character;
		word.end = ends[i];
	});
	return words;
}

const clock = (text) => text.replace(",", ".").split(":").reduce((total, part) => total * 60 + Number(part), 0);

// .srt and .vtt only time whole phrases, so words share the time by length
export function fromSubtitles(text) {
	const words = [];
	const pattern = /((?:\d+:)?\d+:\d+[.,]\d+)\s*-->\s*((?:\d+:)?\d+:\d+[.,]\d+)[^\n]*\n([\s\S]*?)(?=\n\s*\n|$)/g;
	for (const [, from, to, phrase] of text.replace(/\r/g, "").matchAll(pattern)) {
		words.push(...spread(split(phrase.replace(/<[^>]+>/g, "")), clock(from), clock(to)));
	}
	return words;
}

function spread(list, start, end) {
	const weight = (word) => plain(word).length + 1.5;
	const total = list.reduce((sum, word) => sum + weight(word), 0);
	let time = start;
	return list.map((text) => {
		const length = ((end - start) * weight(text)) / total;
		time += length;
		return { text, start: time - length, end: time };
	});
}

export function readTimings(content) {
	const text = content.trim();
	if (!text.startsWith("{") && !text.startsWith("[")) return fromSubtitles(text);
	const data = JSON.parse(text);
	if (data.alignment ?? data.normalized_alignment) return fromCharacters(data.alignment ?? data.normalized_alignment);
	if (data.characters) return fromCharacters(data);
	const list = Array.isArray(data) ? data : (data.words ?? data.segments?.flatMap((segment) => segment.words ?? spread(split(segment.text), segment.start, segment.end)));
	if (!list?.length) throw new Error("No timings found. Expected ElevenLabs, Whisper, .srt or .vtt.");
	return list.filter((word) => word.type !== "spacing").map((word) => ({ text: (word.word ?? word.text).trim(), start: word.start, end: word.end }));
}

// Puts the script's own words (and spelling) on the times that were heard. Speech
// recognition mishears names, so the two lists are matched rather than trusted.
export function align(lines, heard) {
	const script = lines.flatMap((line, index) => split(line).map((text) => ({ text, line: index })));
	const [n, m] = [script.length, heard.length];
	const same = (i, j) => plain(script[i].text) === plain(heard[j].text);
	const best = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
	for (let i = n - 1; i >= 0; i--) {
		for (let j = m - 1; j >= 0; j--) best[i][j] = same(i, j) ? best[i + 1][j + 1] + 1 : Math.max(best[i + 1][j], best[i][j + 1]);
	}
	let matched = 0;
	for (let i = 0, j = 0; i < n && j < m; ) {
		if (same(i, j)) {
			Object.assign(script[i++], { start: heard[j].start, end: heard[j++].end });
			matched++;
		} else if (best[i + 1][j] >= best[i][j + 1]) i++;
		else j++;
	}
	// words that were not recognised share the gap between their neighbours
	for (let i = 0; i < n; i++) {
		if (script[i].start !== undefined) continue;
		let stop = i;
		while (stop < n && script[stop].start === undefined) stop++;
		const from = script[i - 1]?.end ?? heard[0]?.start ?? 0;
		const to = Math.max(from, script[stop]?.start ?? heard.at(-1)?.end ?? from);
		spread(script.slice(i, stop).map((word) => word.text), from, to).forEach((word, k) => Object.assign(script[i + k], word));
		i = stop;
	}
	return { words: script, matched: n ? matched / n : 1 };
}

export function sentences(text) {
	return text.replace(/\s+/g, " ").match(/[^.!?]+[.!?]*["')\]]*/g)?.map((line) => line.trim()).filter(Boolean) ?? [];
}

export function toCues(words, lines) {
	const cues = lines.map((text, index) => {
		const own = words.filter((word) => word.line === index).map(({ text: word, start, end }) => ({ text: word, start: round(start), end: round(end) }));
		return { text, start: own[0].start, end: own.at(-1).end, words: own };
	});
	return { duration: round((cues.at(-1)?.end ?? 0) + 0.6), lines: cues };
}

// Planning without a recording: a natural pace, with a breath between lines
export function estimate(lines, pace = 155) {
	let time = 0.3;
	const words = lines.flatMap((line, index) => {
		const list = split(line);
		const length = (list.length / pace) * 60 + (line.match(/[,;:.!?]/g)?.length ?? 0) * 0.12;
		const timed = spread(list, time, time + length).map((word) => ({ ...word, line: index }));
		time += length + 0.45;
		return timed;
	});
	return toCues(words, lines);
}

// Cuts a line into on-screen captions: never across a sentence, and as even as possible, so
// there isn't one word left over. Works on anything with a `text`.
export function phrases(words, most) {
	const parts = [[]];
	words.forEach((word, i) => {
		parts.at(-1).push(word);
		const ends = /[.!?;:]["')\]]*$/.test(word.text) && !/^(mr|mrs|ms|dr|st|vs)\.$/i.test(word.text);
		if (ends && i < words.length - 1) parts.push([]);
	});
	return parts.flatMap((part) => {
		const pieces = Math.ceil(part.length / most);
		let from = 0;
		return Array.from({ length: pieces }, (_, i) => part.slice(from, (from += Math.ceil((part.length - from) / (pieces - i)))));
	});
}

export function toSrt(cues, most = 42) {
	const stamp = (time) => {
		const ms = Math.round(time * 1000);
		const pad = (value, size = 2) => String(value).padStart(size, "0");
		return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(Math.floor(ms / 1000) % 60)},${pad(ms % 1000, 3)}`;
	};
	const blocks = [];
	for (const line of cues.lines) {
		let group = [];
		for (const word of line.words) {
			if (group.length && [...group, word].map(({ text }) => text).join(" ").length > most) {
				blocks.push(group);
				group = [];
			}
			group.push(word);
		}
		if (group.length) blocks.push(group);
	}
	return blocks.map((group, i) => `${i + 1}\n${stamp(group[0].start)} --> ${stamp(group.at(-1).end)}\n${group.map(({ text }) => text).join(" ")}\n`).join("\n");
}
