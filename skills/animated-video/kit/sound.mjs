// Works out the ffmpeg command that lays the voice and every sound effect on one track.
// sounds: [{ file, time, volume }], with time in seconds from the start of the film.
export function soundtrack({ voice, sounds = [], from = 0, to }) {
	const length = to - from;
	const parts = [...(voice ? [{ file: voice, time: 0, volume: 1 }] : []), ...sounds.filter(({ time }) => time < to)];
	if (!parts.length) return null;
	const chains = parts.map(({ time, volume }, i) => {
		const skip = Math.max(0, from - time); // already playing when this piece of film begins
		const wait = Math.max(0, time - from);
		return `[${i + 1}:a]aresample=48000,aformat=channel_layouts=stereo,atrim=start=${skip.toFixed(4)},asetpts=PTS-STARTPTS,volume=${volume},adelay=${Math.round(wait * 1000)}:all=1[s${i}]`;
	});
	// YouTube plays everything at about -14 LUFS, so match it instead of being turned down
	const finish = `amix=inputs=${parts.length}:duration=longest:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000,apad=whole_dur=${length.toFixed(4)},atrim=end=${length.toFixed(4)}[mix]`;
	return {
		inputs: parts.flatMap(({ file }) => ["-i", file]),
		filter: [...chains, parts.map((_, i) => `[s${i}]`).join("") + finish].join(";"),
	};
}
