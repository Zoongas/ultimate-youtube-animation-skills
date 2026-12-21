// A soft, rounded character made from basic shapes. It is a starting point: change the
// proportions, colours and add-ons until it is yours, then never change it again.
import { THREE, shapes, material, drift, progress, random } from "./studio.js";

const MOODS = {
	//        lids (0 open, 1 shut)  brow tilt  mouth width, curve
	calm: { lids: 0.12, brow: 0, wide: 1, smile: 0.35 },
	happy: { lids: 0.02, brow: 0.08, wide: 1.25, smile: 1 },
	shocked: { lids: -0.15, brow: 0.25, wide: 0.7, smile: 0, open: 0.55 },
	suspicious: { lids: 0.5, brow: -0.28, wide: 0.9, smile: -0.2 },
	sad: { lids: 0.35, brow: 0.35, wide: 0.9, smile: -0.8 },
	asleep: { lids: 1, brow: 0.05, wide: 0.7, smile: 0.2 },
};

export function createCharacter({ color = "#ff7a4d", belly = "#ffd9c2", height = 1.7, seed = 1 } = {}) {
	const body = shapes.group();
	const torso = shapes.pill(0.62, 0.62, color, { rough: 0.55, detail: 4 });
	const front = shapes.ball(0.5, belly, { rough: 0.6, detail: 4 });
	front.position.set(0, -0.28, 0.24);
	front.scale.set(0.95, 0.95, 0.86);
	body.add(torso, front);

	const face = shapes.group();
	face.position.set(0, 0.3, 0.5);
	const dark = material("#1a1420", { rough: 0.2, clear: 1 });
	const eyes = [-1, 1].map((side) => {
		const eye = shapes.group();
		const white = shapes.ball(0.17, "#ffffff", { rough: 0.15, clear: 1, detail: 3 });
		const pupil = shapes.ball(0.09, dark, { detail: 3 });
		const spark = shapes.ball(0.028, "#ffffff", { glow: 1.2, shadow: false });
		const lid = shapes.ball(0.182, color, { rough: 0.55 });
		lid.geometry = new THREE.SphereGeometry(0.182, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2);
		eye.add(white, pupil, spark, lid);
		eye.position.set(side * 0.22, 0.06, 0.03);
		face.add(eye);
		return { eye, pupil, spark, lid, side };
	});
	const brows = [-1, 1].map((side) => {
		const brow = shapes.pill(0.028, 0.16, dark, { shadow: false });
		brow.position.set(side * 0.22, 0.33, 0.14);
		face.add(brow);
		return brow;
	});
	const mouth = new THREE.Mesh(new THREE.BufferGeometry(), dark);
	mouth.position.set(0, -0.2, 0.135);
	face.add(mouth);
	body.add(face);

	const limb = (side, y, length, radius) => {
		const joint = shapes.group();
		const part = shapes.pill(radius, length, color, { rough: 0.55 });
		part.position.y = -length / 2 - radius * 0.4;
		joint.add(part);
		joint.position.set(side * 0.58, y, 0);
		return joint;
	};
	const arms = [-1, 1].map((side) => limb(side, 0.16, 0.34, 0.12));
	const feet = [-1, 1].map((side) => {
		const foot = shapes.ball(0.2, color, { rough: 0.55 });
		foot.scale.set(1, 0.6, 1.35);
		foot.position.set(side * 0.27, -0.93, 0.08);
		return foot;
	});
	body.add(...arms, ...feet);
	body.position.y = 1.05;

	const root = shapes.group(body);
	root.scale.setScalar(height / 1.98);

	// The mouth is a flat shape rebuilt from three numbers, so any expression can blend.
	function shapeMouth(wide, smile, open) {
		const outline = new THREE.Shape();
		const half = 0.13 * wide;
		const curve = -0.1 * smile;
		const drop = 0.02 + 0.2 * open;
		outline.moveTo(-half, 0);
		outline.quadraticCurveTo(0, curve, half, 0);
		outline.quadraticCurveTo(0, curve * 1.15 - drop * 2, -half, 0);
		mouth.geometry.dispose();
		mouth.geometry = new THREE.ExtrudeGeometry(outline, { depth: 0.02, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.01, bevelSegments: 3, curveSegments: 20 });
	}

	return {
		root, body, face, arms, feet,

		// character.pose(t, { mood: "happy", look: [0.3, 0.1], talk: 0.6, wave: 1, hop: 0.5 })
		//   look  -1 to 1, left/right and up/down     talk  0 to 1, how open the mouth is
		//   wave  0 to 1, raises and waves the right arm   hop  0 to 1, height off the ground
		//   lean  sideways tilt in radians            squash  -1 to 1, extra squash and stretch
		pose(t, { mood = "calm", to, blend = 0, look = [0, 0], talk = 0, wave = 0, hop = 0, lean = 0, squash = 0, idle = 1 } = {}) {
			const a = MOODS[mood];
			const b = MOODS[to ?? mood];
			if (!a || !b) throw new Error(`Unknown mood. Choose from: ${Object.keys(MOODS).join(", ")}`);
			const feel = (name) => (a[name] ?? 0) * (1 - blend) + (b[name] ?? 0) * blend;

			// breathing, a slow sway, and landing weight
			const breath = Math.sin(t * 2.4 + seed) * 0.012 * idle;
			const stretch = 1 + breath + squash * 0.18 + (hop > 0 ? 0.06 : 0);
			body.scale.set(1 / Math.sqrt(stretch), stretch, 1 / Math.sqrt(stretch));
			body.position.y = 1.05 * stretch + hop * 0.9;
			body.rotation.z = lean + drift(t, seed, 0.5) * 0.02 * idle;
			body.rotation.y = look[0] * 0.35;
			body.rotation.x = -look[1] * 0.12;

			// blink every few seconds, never on a fixed beat
			const beat = Math.floor(t / 2.7);
			const moment = beat * 2.7 + 0.6 + random(beat + seed * 7) * 1.6;
			const blink = Math.max(0, 1 - Math.abs(t - moment) / 0.09);
			const lids = Math.min(1, Math.max(feel("lids"), blink));
			for (const { pupil, spark, lid } of eyes) {
				const [x, y] = [look[0] * 0.075, look[1] * 0.06];
				pupil.position.set(x, y, 0.082);
				spark.position.set(x + 0.035, y + 0.04, 0.155);
				spark.visible = lids < 0.55;
				lid.rotation.x = -0.75 + lids * 1.72; // rolls forward over the eye
			}
			brows.forEach((brow, i) => {
				const side = i ? 1 : -1;
				brow.rotation.z = Math.PI / 2 + side * -feel("brow");
				brow.position.y = 0.31 + Math.max(0, feel("brow")) * 0.12 - Math.max(0, lids - 0.3) * 0.05;
			});
			shapeMouth(feel("wide") * (1 - talk * 0.25), feel("smile"), Math.max(feel("open"), talk));

			arms.forEach((arm, i) => {
				const side = i ? 1 : -1;
				const rest = side * (0.22 + breath * 2 + hop * 0.7);
				arm.rotation.z = i ? rest + wave * (2.35 + Math.sin(t * 11) * 0.28 - rest) : rest;
			});
			feet.forEach((foot, i) => {
				foot.position.y = -0.93 / stretch - hop * 0.12;
				foot.rotation.x = hop * (i ? 0.5 : 0.3);
			});
		},
	};
}

// How open the mouth should be at time t, from the words in cues.json
export function talking(cues, time) {
	for (const line of cues?.lines ?? []) {
		if (time < line.start || time > line.end) continue;
		for (const word of line.words) {
			if (time < word.start || time > word.end) continue;
			const beats = Math.max(1, (word.text.match(/[aeiouy]+/gi) ?? []).length); // one opening per vowel sound
			const x = ((time - word.start) / Math.max(0.05, word.end - word.start)) * beats;
			return 0.25 + 0.6 * Math.abs(Math.sin(x * Math.PI)) * progress(time, word.start, 0.05, "linear");
		}
	}
	return 0;
}
