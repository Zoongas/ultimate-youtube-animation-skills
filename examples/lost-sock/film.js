import { createFilm, shapes, dust, tween, progress, random, drift, material } from "./kit/studio.js";
import { createCharacter, talking } from "./kit/character.js";

const cues = await fetch("cues.json").then((file) => file.json());
const film = createFilm({ fps: 30, look: "night", cues });
const COLORS = ["#ff5d5d", "#ffc53d", "#4cc9f0", "#7bd88f", "#c77dff", "#ff9e6d"];

function sock(color, stripe = "#ffffff") {
	const leg = shapes.pill(0.2, 0.5, color, { rough: 0.9, clear: 0, at: [0, 0.35, 0] });
	const foot = shapes.pill(0.2, 0.36, color, { rough: 0.9, clear: 0, at: [0, 0, 0.2], turn: [Math.PI / 2 - 0.15, 0, 0] });
	const toe = shapes.ball(0.206, stripe, { rough: 0.9, clear: 0, at: [0, -0.03, 0.4] });
	const cuff = shapes.tube(0.235, 0.16, stripe, { rough: 0.95, clear: 0, at: [0, 0.72, 0] });
	const band = shapes.tube(0.208, 0.08, stripe, { rough: 0.95, clear: 0, at: [0, 0.46, 0] });
	return shapes.group(leg, foot, toe, cuff, band);
}

// The hero sock has a face, so the ending means something
function lefty() {
	const body = sock("#ff5d5d", "#ffe9d6");
	const eyes = [-1, 1].map((side) => {
		const white = shapes.ball(0.085, "#ffffff", { rough: 0.2, clear: 1, at: [side * 0.095, 0.27, 0.17] });
		const pupil = shapes.ball(0.045, "#1a1420", { rough: 0.2, clear: 1, at: [side * 0.095, 0.27, 0.225] });
		const lid = shapes.pill(0.018, 0.1, "#8f2626", { at: [side * 0.095, 0.27, 0.215], turn: [0, 0, Math.PI / 2] });
		body.add(white, pupil, lid);
		return { white, pupil, lid };
	});
	body.sleep = (asleep) => eyes.forEach(({ white, pupil, lid }) => ((white.visible = pupil.visible = !asleep), (lid.visible = asleep)));
	body.glance = (x, y) => eyes.forEach(({ pupil }, i) => pupil.position.set((i ? 0.095 : -0.095) + x * 0.03, 0.27 + y * 0.03, 0.225));
	return body;
}

function washer() {
	const white = material("#eef2fb", { rough: 0.35 });
	const machine = shapes.group(
		shapes.box(2.3, 2.7, 2, white, { at: [0, 1.35, 0], round: 0.16 }),
		shapes.box(2.05, 0.34, 0.1, "#c3cde6", { at: [0, 2.38, 1], round: 0.05 }),
		shapes.ring(0.78, 0.11, "#aeb9d6", { at: [0, 1.2, 1.02], metal: 0.6, rough: 0.25 }),
		shapes.tube(0.74, 0.08, "#0b1230", { at: [0, 1.2, 0.99], turn: [Math.PI / 2, 0, 0], rough: 0.8, clear: 0 }),
		shapes.tube(0.12, 0.12, "#ffc53d", { at: [0.75, 2.38, 1.06], turn: [Math.PI / 2, 0, 0] }),
		...[-0.75, -0.5, -0.25].map((x) => shapes.ball(0.05, "#4cf0a8", { at: [x, 2.38, 1.06], glow: 1.4 })),
	);
	const drum = shapes.group(...COLORS.map((color, i) => {
		const one = sock(color);
		const angle = (i / COLORS.length) * Math.PI * 2;
		one.scale.setScalar(0.46);
		one.position.set(Math.cos(angle) * 0.4, Math.sin(angle) * 0.4, 0);
		one.rotation.set(0, 0.6, angle);
		return one;
	}));
	drum.position.set(0, 1.2, 1.1);
	machine.add(drum);
	return Object.assign(machine, { drum });
}

film.scene("laundry", { line: 0 }, (stage) => {
	const machine = washer();
	machine.position.set(stage.portrait ? -0.95 : -1.25, 0, -0.4);
	const hero = createCharacter({ height: 1.75 });
	hero.root.position.set(stage.portrait ? 1.55 : 1.7, 0, 0.5);
	const air = dust();
	stage.add(machine, hero.root, air);
	stage.text("Where do lost\nsocks go?", { at: 0.15, until: 3.2, x: 0.5, y: 0.165, size: 0.115, enter: "pop" });
	return (t) => {
		air.at(t);
		machine.drum.rotation.z = -t * 5;
		machine.rotation.z = Math.sin(t * 38) * 0.004; // it rattles
		const news = progress(t, 2.9, 0.35);
		hero.pose(t, { mood: "suspicious", to: "shocked", blend: news, look: [-0.8, 0.05], talk: talking(cues, stage.start + t), squash: Math.sin(news * Math.PI) * 0.8 });
		stage.move(t, 0, stage.seconds, [[0.4, 2.1, 9.8], [0.2, 1.9, 0]], [[-0.2, 1.9, 8.3], [0.15, 1.66, 0]]);
	};
});

film.scene("spin", { line: 1, look: "arcade", floor: false }, (stage) => {
	const tunnel = shapes.group(...Array.from({ length: 16 }, (_, i) => shapes.ring(2.9, 0.1, COLORS[i % COLORS.length], { at: [0, 0, -i * 2.2], rough: 0.3 })));
	const hero = lefty();
	const others = COLORS.slice(1).map((color, i) => Object.assign(sock(color), { seed: i + 3 }));
	stage.key.position.set(3, 5, 8);
	stage.key.target.position.set(0, 0, 0);
	stage.add(tunnel, hero, ...others);
	return (t) => {
		tunnel.children.forEach((ring, i) => {
			ring.position.z = ((-i * 2.2 + t * 3) % 35.2 + 35.2) % 35.2 - 30;
			ring.rotation.z = t * 0.5 + i;
			ring.position.x = Math.sin(ring.position.z * 0.22 + t) * 0.7;
		});
		hero.position.set(drift(t, 4, 1.2) * 0.35, -0.35 + drift(t, 5, 1.2) * 0.25, tween(t, 0, stage.seconds, 1.2, 3.1, "in"));
		hero.rotation.set(-0.15 + drift(t, 6) * 0.3, drift(t, 7) * 0.5, t * 0.9 - 0.8);
		hero.scale.setScalar(1.5);
		hero.sleep(false);
		hero.glance(Math.sin(t * 5), Math.cos(t * 5));
		others.forEach((one) => {
			const angle = one.seed * 1.7 + t * 1.6;
			one.position.set(Math.cos(angle) * 1.7, Math.sin(angle) * 1.2, -3 - (one.seed % 3) * 1.6);
			one.rotation.set(t * 2 + one.seed, t * 1.4, angle);
		});
		stage.shoot([Math.sin(t) * 0.2, 0, 7], [0, 0, 0], { fov: 42, shake: 0.05, t, roll: Math.sin(t * 1.1) * 0.12 });
	};
});

film.scene("planet", { line: 2, look: "golden", floor: false, pool: 1 }, (stage) => {
	const planet = shapes.group(shapes.ball(2.4, "#f7b36b", { rough: 1, clear: 0 }));
	for (let i = 0; i < 70; i++) {
		// spread evenly over the whole ball
		const y = 1 - (2 * (i + 0.5)) / 70;
		const angle = i * 2.39996;
		const flat = Math.sqrt(1 - y * y);
		const spot = shapes.group();
		const one = sock(COLORS[i % COLORS.length]);
		one.scale.setScalar(0.42 + random(i) * 0.16);
		one.position.y = 2.38;
		one.rotation.y = random(i + 50) * 6;
		spot.add(one);
		spot.quaternion.setFromUnitVectors(new stage.THREE.Vector3(0, 1, 0), new stage.THREE.Vector3(Math.cos(angle) * flat, y, Math.sin(angle) * flat));
		planet.add(spot);
	}
	const hero = lefty();
	const seat = shapes.group(hero);
	hero.scale.setScalar(1.25);
	const moons = COLORS.slice(0, 5).map((color, i) => Object.assign(sock(color), { seed: i }));
	stage.key.target.position.set(0, 1, 0);
	stage.add(planet, seat, ...moons);
	return (t) => {
		planet.rotation.set(t * 0.28, t * 0.1, 0);
		const landing = progress(t, 0, 0.9, "bounce");
		hero.position.set(0, tween(t, 0, 0.9, 7, 2.72, "bounce"), 0.55);
		hero.rotation.set(0.05, -0.35 + Math.sin(t * 1.2) * 0.25, Math.sin(t * 3) * 0.06 * landing);
		hero.sleep(false);
		hero.glance(Math.sin(t * 1.7), 0.4);
		moons.forEach((one) => {
			const angle = one.seed * 1.26 + t * 0.5;
			one.position.set(Math.cos(angle) * 4.4, 1.6 + Math.sin(angle * 2 + one.seed) * 0.9, Math.sin(angle) * 3 - 1);
			one.rotation.set(t + one.seed, t * 0.7, 0.4);
			one.scale.setScalar(0.75);
		});
		stage.move(t, 0, stage.seconds, [[0.5, 3.9, 11], [0, 2.1, 0]], [[-0.8, 3.7, 8.4], [0, 2.5, 0]]);
	};
});

film.scene("goodnight", { line: 3, fade: true }, (stage) => {
	const pile = shapes.group();
	for (let i = 0; i < 34; i++) {
		const one = sock(COLORS[(i * 5) % COLORS.length], COLORS[(i * 5 + 2) % COLORS.length]);
		const ring = Math.sqrt(random(i + 1)) * 1.7;
		const angle = i * 2.39996;
		one.scale.setScalar(0.85);
		one.position.set(Math.cos(angle) * ring, 0.2 + (1.7 - ring) * 0.42 * random(i + 9), Math.sin(angle) * ring * 0.8);
		one.rotation.set(Math.PI / 2 - 0.3 + random(i + 3) * 0.5, random(i + 4) * 6, random(i + 5) * 0.8);
		pile.add(one);
	}
	const hero = lefty();
	hero.scale.setScalar(1.25);
	hero.position.set(0, 1.0, 0.55);
	const moon = shapes.ball(0.7, "#fff1c4", { glow: 0.25, rough: 1, clear: 0, shadow: false, at: stage.portrait ? [2.7, 3, -7] : [-6.5, 4, -7] });
	const air = dust(60, { color: "#cfe3ff" });
	stage.add(pile, hero, moon, air);
	// fonts differ between computers: with a wide one this wraps instead of reaching the moon
	stage.text("Check behind the dryer.", { at: 0.4, x: 0.5, y: 0.17, size: 0.1, width: stage.portrait ? 0.84 : 0.66 });
	return (t) => {
		air.at(t);
		hero.sleep(true);
		hero.scale.set(1.25, 1.25 * (1 + Math.sin(t * 2.2) * 0.03), 1.25);
		hero.rotation.set(-0.12, 0.25, 0.22 + Math.sin(t * 1.1) * 0.03);
		stage.move(t, 0, stage.seconds, [[0.3, 2.2, 8.2], [0, 1.35, 0]], [[0, 1.9, 6.6], [0, 1.4, 0]]);
	};
});

film.captions();
film.start();
