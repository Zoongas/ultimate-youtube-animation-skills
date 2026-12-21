// A small film studio on top of three.js. Every frame is a pure function of time, so a
// scene can be previewed, scrubbed, checked and rendered and always looks the same.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { phrases } from "./align.mjs";

export { THREE };

// Time ------------------------------------------------------------------------------------

export const ease = {
	linear: (x) => x,
	in: (x) => x * x * x,
	out: (x) => 1 - (1 - x) ** 3,
	inOut: (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2),
	// overshoots, then settles: the difference between "moved" and "alive"
	back: (x) => 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2,
	bounce: (x) => {
		const n = 7.5625;
		if (x < 1 / 2.75) return n * x * x;
		if (x < 2 / 2.75) return n * (x -= 1.5 / 2.75) * x + 0.75;
		if (x < 2.5 / 2.75) return n * (x -= 2.25 / 2.75) * x + 0.9375;
		return n * (x -= 2.625 / 2.75) * x + 0.984375;
	},
};

const clamp = (x, low = 0, high = 1) => Math.min(high, Math.max(low, x));
export const mix = (a, b, x) => (Array.isArray(a) ? a.map((value, i) => mix(value, b[i], x)) : a + (b - a) * x);

// 0 before `start`, 1 after `start + seconds`, eased in between
export const progress = (t, start, seconds, curve = "inOut") => ease[curve](clamp((t - start) / seconds));
export const tween = (t, start, seconds, from, to, curve = "inOut") => mix(from, to, progress(t, start, seconds, curve));

// The same "random" number every time for the same seed. Math.random() would flicker.
export const random = (seed) => {
	const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
	return x - Math.floor(x);
};
// Smooth drifting between -1 and 1, for idle motion and handheld cameras
export const drift = (t, seed = 0, speed = 1) => {
	const x = t * speed + seed * 17.3;
	const i = Math.floor(x);
	return mix(random(i + seed * 91), random(i + 1 + seed * 91), ease.inOut(x - i)) * 2 - 1;
};

// Looks -----------------------------------------------------------------------------------
// Three lights each: a key that shapes the subject and pools on the floor, a soft fill, and
// a coloured rim that separates it from the background. Flat animation is usually missing
// the rim, or has so much fill that nothing is ever in shadow.

export const LOOKS = {
	night: {
		sky: ["#070b22", "#1c2560"], floor: "#2a3480", fog: [11, 30], exposure: 1.15, ambient: 0.16,
		key: ["#ffdcb4", 5.2, [4.5, 8, 5.5], 0.5], fill: ["#4a68ff", 0.75], rim: ["#4fc8ff", 6.5, [-5, 5, -6]], text: "#ffffff", accent: "#ffc54d",
	},
	golden: {
		sky: ["#f58a4b", "#ffcf96"], floor: "#e08a52", fog: [11, 30], exposure: 1.0, ambient: 0.22,
		key: ["#fff1cf", 5, [-6, 6, 5], 0.75], fill: ["#ff8a66", 0.9], rim: ["#ff5a2a", 5, [6, 4, -6]], text: "#3a1409", accent: "#a81f12",
	},
	studio: {
		sky: ["#aebfd8", "#e3eaf4"], floor: "#cfd8e6", fog: [11, 32], exposure: 0.95, ambient: 0.3,
		key: ["#fffaf2", 4.4, [5, 8, 5.5], 0.8], fill: ["#a9c1f5", 0.9], rim: ["#ffffff", 4, [-5, 6, -6]], text: "#141b2a", accent: "#c22a20",
	},
	arcade: {
		sky: ["#12031f", "#46106a"], floor: "#5a1a8c", fog: [11, 30], exposure: 1.15, ambient: 0.16,
		key: ["#ffb3df", 5, [4.5, 7.5, 5.5], 0.5], fill: ["#8a4dff", 0.8], rim: ["#1ee6ff", 7.5, [-5, 4.5, -6]], text: "#ffffff", accent: "#2ff3e0",
	},
};

// Things to put in a scene --------------------------------------------------------------------

export function material(color, { rough = 0.45, metal = 0, clear = 0.35, glow = 0, opacity = 1 } = {}) {
	return new THREE.MeshPhysicalMaterial({
		color, roughness: rough, metalness: metal, clearcoat: clear, clearcoatRoughness: 0.35,
		emissive: glow ? color : 0x000000, emissiveIntensity: glow, transparent: opacity < 1, opacity,
	});
}

function mesh(geometry, color, options = {}) {
	const object = new THREE.Mesh(geometry, color?.isMaterial ? color : material(color, options));
	object.castShadow = options.shadow !== false;
	object.receiveShadow = options.shadow !== false;
	if (options.at) object.position.set(...options.at);
	if (options.turn) object.rotation.set(...options.turn);
	return object;
}

export const shapes = {
	// Rounded edges catch the light. Perfectly sharp ones look like a default cube.
	box: (w, h, d, color, options = {}) => mesh(new RoundedBoxGeometry(w, h, d, 5, Math.min(options.round ?? 0.08, w / 2, h / 2, d / 2)), color, options),
	// `detail` smooths the outline of something seen close up
	ball: (radius, color, options = {}) => mesh(new THREE.SphereGeometry(radius, 48 * (options.detail ?? 1), 32 * (options.detail ?? 1)), color, options),
	pill: (radius, length, color, options = {}) => mesh(new THREE.CapsuleGeometry(radius, length, 12 * (options.detail ?? 1), 40 * (options.detail ?? 1)), color, options),
	tube: (radius, height, color, options = {}) => mesh(new THREE.CylinderGeometry(options.top ?? radius, radius, height, 64), color, options),
	ring: (radius, thickness, color, options = {}) => mesh(new THREE.TorusGeometry(radius, thickness, 24, 96), color, options),
	path: (points, thickness, color, options = {}) =>
		mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), 120, thickness, 16), color, options),
	group: (...children) => (children.length ? new THREE.Group().add(...children) : new THREE.Group()),
};

// Floating specks. They cost almost nothing and give the air some depth.
export function dust(count = 80, { area = [18, 9, 14], size = 0.018, color = "#ffffff", seed = 1, speed = 0.3 } = {}) {
	const specks = new THREE.InstancedMesh(new THREE.SphereGeometry(size, 8, 6), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.45 }), count);
	const place = new THREE.Object3D();
	specks.frustumCulled = false;
	specks.at = (t) => {
		for (let i = 0; i < count; i++) {
			const [x, y, z] = [0, 1, 2].map((axis) => (random(seed * 1000 + i * 3 + axis) - 0.5) * area[axis]);
			place.position.set(x + drift(t, i, speed), y + area[1] / 2 + drift(t, i + 500, speed), z);
			place.scale.setScalar(0.4 + random(i + seed) * 1.2);
			place.updateMatrix();
			specks.setMatrixAt(i, place.matrix);
		}
		specks.instanceMatrix.needsUpdate = true;
	};
	specks.at(0);
	return specks;
}

// The film -------------------------------------------------------------------------------------

const STYLE = `
	html, body { margin: 0; height: 100%; background: #000; overflow: hidden; }
	canvas, .film-shade, .film-layer { position: fixed; inset: 0; width: 100%; height: 100%; display: block; }
	.film-shade { background: radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,.34) 100%); }
	.film-fade { position: fixed; inset: 0; background: #000; opacity: 0; }
	.film-text { position: absolute; font-family: var(--film-font); font-weight: 800; line-height: 1.08; letter-spacing: -0.02em; text-wrap: balance; white-space: pre-line; will-change: transform; }
	.film-text.label { font-weight: 700; letter-spacing: 0; }
	.film-text.plate { background: rgba(8,10,20,.78); color: #fff; padding: .28em .55em; border-radius: .35em; }
	.film-text.caption { font-weight: 800; letter-spacing: -0.01em; text-shadow: 0 .04em .02em rgba(0,0,0,.9), 0 0 .3em rgba(0,0,0,.75); -webkit-text-stroke: .02em rgba(0,0,0,.5); paint-order: stroke fill; }
`;

export function createFilm({ fps = 30, look = "night", font = "Inter, 'Segoe UI', system-ui, sans-serif", cues = null, background } = {}) {
	document.head.append(Object.assign(document.createElement("style"), { textContent: STYLE }));
	document.documentElement.style.setProperty("--film-font", font);
	const [width, height] = [innerWidth, innerHeight];
	const canvas = document.createElement("canvas");
	const shade = Object.assign(document.createElement("div"), { className: "film-shade" });
	const layer = Object.assign(document.createElement("div"), { className: "film-layer" });
	const fade = Object.assign(document.createElement("div"), { className: "film-fade" });
	document.body.append(canvas, shade, layer, fade);

	const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
	renderer.setPixelRatio(1);
	renderer.setSize(width, height, false);
	renderer.shadowMap.enabled = true;
	renderer.shadowMap.type = THREE.PCFSoftShadowMap;
	renderer.toneMapping = THREE.ACESFilmicToneMapping;
	const reflections = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;

	const portrait = height > width;
	const unit = Math.min(width, height); // text scales with the short side
	const scenes = [];
	let now = 0;

	function buildStage(name, start, seconds, options) {
		const rig = typeof (options.look ?? look) === "string" ? LOOKS[options.look ?? look] : (options.look ?? look);
		if (!rig) throw new Error(`Unknown look in scene "${name}". Choose from: ${Object.keys(LOOKS).join(", ")}`);
		const scene = new THREE.Scene();
		const camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 200);

		// The sky meets the fog colour exactly at the horizon, so the floor has no visible edge.
		// three.js leaves fog out of its tone mapping, so the sky has to skip it as well.
		const [zenith, horizon] = rig.sky.map((color) => new THREE.Color(color));
		const domeGeometry = new THREE.SphereGeometry(90, 32, 96);
		const heights = domeGeometry.attributes.position;
		const shades = new Float32Array(heights.count * 3);
		for (let i = 0; i < heights.count; i++) {
			horizon.clone().lerp(zenith, THREE.MathUtils.smoothstep(heights.getY(i), 0, 62)).toArray(shades, i * 3);
		}
		domeGeometry.setAttribute("color", new THREE.BufferAttribute(shades, 3));
		scene.add(new THREE.Mesh(domeGeometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false })));
		scene.fog = new THREE.Fog(rig.sky[1], ...rig.fog);
		scene.environment = reflections;
		scene.environmentIntensity = rig.ambient;

		const key = new THREE.SpotLight(rig.key[0], rig.key[1], 0, options.pool ?? rig.key[3], 0.85, 0);
		key.position.set(...rig.key[2]);
		key.castShadow = true;
		key.shadow.mapSize.set(2048, 2048);
		key.shadow.radius = 5;
		key.shadow.bias = -0.0003;
		key.shadow.normalBias = 0.02;
		Object.assign(key.shadow.camera, { near: 1, far: 40 });
		key.target.position.set(0, 0.6, 0);
		const rim = new THREE.DirectionalLight(rig.rim[0], rig.rim[1]);
		rim.position.set(...rig.rim[2]);
		scene.add(key, key.target, rim, rim.target, new THREE.HemisphereLight(rig.fill[0], rig.floor, rig.fill[1]));

		if (options.floor !== false) {
			// matte, or the rim light turns into a glare on the ground
			const floor = mesh(new THREE.CircleGeometry(85, 64), new THREE.MeshStandardMaterial({ color: rig.floor, roughness: 1, envMapIntensity: 0.4 }));
			floor.rotation.x = -Math.PI / 2;
			floor.castShadow = false;
			scene.add(floor);
		}

		const texts = [];
		const stage = {
			name, start, seconds, scene, camera, key, rim, portrait, look: rig, THREE,
			add: (...objects) => (scene.add(...objects), objects[0]),

			// stage.sound("sounds/thud.wav", { at: 1.2, volume: 0.6 })
			// sync: how far into the file the part to hear at that moment is
			sound: (file, { at = 0, ...rest } = {}) => film.sound(file, { at: start + at, ...rest }),

			// stage.text("Hello", { at: 0.5, until: 3, x: 0.5, y: 0.2, size: 0.1 })
			// x, y: 0 to 1 across the frame. size: share of the short side.
			text(content, { at = 0, until = seconds, x = 0.5, y = 0.2, size = 0.1, style = "", color, width: room = 0.84, enter = "rise", turn = 0 } = {}) {
				const element = Object.assign(document.createElement("div"), { className: `film-text ${style}`, textContent: content });
				Object.assign(element.style, {
					left: `${x * 100}%`, top: `${y * 100}%`, fontSize: `${size * unit}px`, maxWidth: `${room * width}px`, width: "max-content",
					textAlign: "center", color: style.includes("plate") ? "" : (color ?? rig.text), opacity: 0,
				});
				layer.append(element);
				texts.push({
					element, at, until,
					update(t) {
						const seen = t >= at && t < until;
						const inside = progress(t, at, 0.45, enter === "pop" ? "back" : "out");
						const leaving = until < seconds ? progress(t, until - 0.25, 0.25, "in") : 0;
						element.style.display = seen ? "" : "none";
						element.style.opacity = enter === "none" ? 1 : clamp((t - at) / 0.2) * (1 - leaving);
						const lift = enter === "rise" ? (1 - inside) * size * unit * 0.6 : 0;
						const scale = enter === "pop" ? mix(0.6, 1, inside) : 1;
						element.style.transform = `translate(-50%, -50%) translateY(${lift - leaving * 0.02 * unit}px) rotate(${turn}deg) scale(${scale})`;
						if (enter === "type") element.textContent = content.slice(0, Math.floor(clamp((t - at) / (content.length * 0.045)) * content.length)) || " ";
					},
				});
				return element;
			},

			// Point the camera. `fov` is for a wide frame; a vertical frame opens up by itself so
			// whatever sits in the middle square of the wide shot is still fully visible, and moves
			// up a little to leave room for captions and the app's own buttons underneath.
			shoot(position, target, { fov = 35, shake = 0, t = 0, roll = 0 } = {}) {
				camera.position.set(position[0] + drift(t, 1, 0.8) * shake, position[1] + drift(t, 2, 0.9) * shake, position[2]);
				camera.up.set(Math.sin(roll), Math.cos(roll), 0);
				camera.lookAt(...target);
				camera.fov = (2 * Math.atan(Math.tan((fov * Math.PI) / 360) * Math.max(1, height / width)) * 180) / Math.PI;
				if (portrait) camera.setViewOffset(width, height, 0, Math.round(height * 0.09), width, height);
				camera.updateProjectionMatrix();
			},

			// Move between two shots: [position, target, fov]
			move(t, start, length, from, to, { curve = "inOut", shake = 0.02 } = {}) {
				const x = progress(t, start, length, curve);
				stage.shoot(mix(from[0], to[0], x), mix(from[1], to[1], x), { fov: mix(from[2] ?? 35, to[2] ?? from[2] ?? 35, x), shake, t });
			},
		};
		return { stage, texts, exposure: rig.exposure };
	}

	// Word-by-word captions, built from cues.json (see voice-sync)
	const captions = [];
	function addCaptions({ size = portrait ? 0.075 : 0.062, y = portrait ? 0.66 : 0.88, words: most = portrait ? 4 : 7, accent = "#ffd84d" } = {}) {
		(cues?.lines ?? []).forEach((line, index, lines) => {
			// stay a moment after the last word, unless the next line has already started
			const gone = Math.min(line.end + 0.35, lines[index + 1]?.start ?? Infinity);
			phrases(line.words, most).forEach((words, i, all) => {
				const next = all[i + 1]?.[0];
				const element = Object.assign(document.createElement("div"), { className: "film-text caption" });
				Object.assign(element.style, { left: "50%", top: `${y * 100}%`, fontSize: `${size * unit}px`, maxWidth: `${width * 0.86}px`, width: "max-content", textAlign: "center", color: "#fff", transform: "translate(-50%,-50%)" });
				const spans = words.map((word, n) => {
					const span = Object.assign(document.createElement("span"), { textContent: word.text });
					element.append(n ? " " : "", span);
					return span;
				});
				layer.append(element);
				captions.push({
					element, at: words[0].start, until: next ? next.start : gone,
					update(t) {
						element.style.display = t >= this.at && t < this.until ? "" : "none";
						spans.forEach((span, n) => (span.style.color = t >= words[n].start && t < (words[n + 1]?.start ?? this.until) ? accent : "#fff"));
					},
				});
			});
		});
	}

	function draw(time) {
		now = clamp(time, 0, film.duration - 1e-6);
		const index = Math.max(0, scenes.findLastIndex((scene) => now >= scene.start));
		const current = scenes[index];
		for (const scene of scenes) {
			if (scene !== current) scene.texts.forEach((text) => (text.element.style.display = "none"));
		}
		const t = now - current.start;
		current.update?.(t, t / current.seconds);
		current.texts.forEach((text) => text.update(t));
		captions.forEach((caption) => caption.update(now));
		renderer.toneMappingExposure = current.exposure;
		renderer.render(current.stage.scene, current.stage.camera);
		const entering = current.fade && index > 0 ? 1 - clamp(t / 0.3) : 0;
		const leaving = scenes[index + 1]?.fade ? clamp((t - current.seconds + 0.3) / 0.3) : 0;
		fade.style.opacity = Math.max(entering, leaving);
	}

	const film = {
		fps, look: Object.keys(LOOKS), ready: false, duration: 0, scenes: [], sounds: [], portrait, cues, captions: addCaptions,

		// A sound that belongs to the whole film, such as music. Times count from the start.
		sound: (file, { at = 0, volume = 1, sync = 0 } = {}) => void film.sounds.push({ file, time: at - sync, volume }),

		// film.scene("hook", { seconds: 4 }, (stage) => (t) => { ... })
		// or { line: 0 } / { line: [1, 2] } to last exactly as long as those narration lines
		scene(name, options, build) {
			const start = film.duration;
			let seconds = options.seconds;
			if (options.line !== undefined) {
				const [first, last] = [options.line].flat().length > 1 ? options.line : [options.line, options.line];
				const lines = cues?.lines;
				if (!lines?.[first] || !lines[last]) throw new Error(`Scene "${name}" uses narration line ${options.line}, which cues.json does not have.`);
				// run until the next line starts, so the picture never sits on a silent gap
				seconds = (lines[last + 1]?.start ?? Math.max(cues.duration, lines[last].end + 0.6)) - start;
			}
			if (!(seconds > 0)) throw new Error(`Scene "${name}" needs seconds or a narration line.`);
			scenes.push({ name, start, seconds, options, build, fade: options.fade });
			film.scenes.push({ name, start, seconds });
			film.duration += seconds;
			return film;
		},

		async start() {
			for (const scene of scenes) {
				Object.assign(scene, buildStage(scene.name, scene.start, scene.seconds, scene.options));
				scene.update = await scene.build(scene.stage);
			}
			await document.fonts.ready;
			draw(0);
			if (!new URLSearchParams(location.search).has("render")) preview();
			film.ready = true;
		},

		// Draw one moment, then wait until the browser has really put it on screen.
		seek: (time) => (draw(time), new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(now))))),

		// What the checker looks at: small grey pixels of the 3D picture, and every visible text.
		probe(time, columns = 64, rows = 36) {
			draw(time);
			const small = (film.small ??= document.createElement("canvas"));
			[small.width, small.height] = [columns, rows];
			const context = small.getContext("2d", { willReadFrequently: true });
			context.drawImage(canvas, 0, 0, columns, rows);
			const { data } = context.getImageData(0, 0, columns, rows);
			const light = 1 - Number(fade.style.opacity);
			const grey = [];
			for (let i = 0; i < data.length; i += 4) grey.push(Math.round((data[i] * 0.2126 + data[i + 1] * 0.7152 + data[i + 2] * 0.0722) * light));
			const texts = [...layer.children].filter((element) => element.style.display !== "none" && Number(element.style.opacity || 1) > 0.05).map((element) => {
				const box = element.getBoundingClientRect();
				const style = getComputedStyle(element);
				const plate = style.backgroundColor;
				return {
					id: [...layer.children].indexOf(element), text: element.textContent, caption: element.classList.contains("caption"),
					opacity: Number(element.style.opacity || 1), size: parseFloat(style.fontSize) / unit, color: style.color,
					plate: plate === "rgba(0, 0, 0, 0)" ? null : plate,
					box: [box.left / width, box.top / height, box.right / width, box.bottom / height],
				};
			});
			// What is behind every letter: four colours each, taken from the picture without the text.
			// Captions have an outline, and a plate is a plain colour, so neither needs this.
			for (const text of texts) {
				if (text.caption || text.plate) continue;
				const element = layer.children[text.id];
				const [left, top, right, bottom] = text.box.map((value, i) => clamp(value) * (i % 2 ? height : width));
				if (right - left < 1 || bottom - top < 1) continue;
				const cell = Math.max(1, text.size * unit * 0.1);
				const [across, down] = [Math.ceil((right - left) / cell), Math.ceil((bottom - top) / cell)];
				[small.width, small.height] = [across, down];
				context.drawImage(canvas, left, top, right - left, bottom - top, 0, 0, across, down);
				const pixels = context.getImageData(0, 0, across, down).data;
				const patch = (x1, y1, x2, y2) => {
					const total = [0, 0, 0, 0];
					for (let y = Math.max(0, Math.floor((y1 - top) / cell)); y < Math.min(down, (y2 - top) / cell); y++) {
						for (let x = Math.max(0, Math.floor((x1 - left) / cell)); x < Math.min(across, (x2 - left) / cell); x++) {
							const at = (y * across + x) * 4;
							[pixels[at], pixels[at + 1], pixels[at + 2], 1].forEach((value, i) => (total[i] += value));
						}
					}
					return total[3] ? total.slice(0, 3).map((value) => Math.round(value / total[3])) : null;
				};
				text.behind = [];
				const nodes = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
				const range = document.createRange();
				while (nodes.nextNode()) {
					for (const { 0: word, index } of nodes.currentNode.data.matchAll(/\S+/g)) {
						for (let i = index; i < index + word.length; i++) {
							range.setStart(nodes.currentNode, i);
							range.setEnd(nodes.currentNode, i + 1);
							const box = range.getBoundingClientRect();
							const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
							const [y1, y2] = [box.top + box.height * 0.2, box.bottom - box.height * 0.2];
							const colors = [patch(box.left, y1, x, y), patch(x, y1, box.right, y), patch(box.left, y, x, y2), patch(x, y, box.right, y2)].filter(Boolean);
							if (colors.length) text.behind.push({ word, colors });
						}
					}
				}
			}
			return { grey, texts };
		},
	};

	function preview() {
		const bar = Object.assign(document.createElement("input"), { type: "range", min: 0, max: film.duration, step: 1 / fps, value: 0 });
		Object.assign(bar.style, { position: "fixed", left: "2%", width: "96%", bottom: "10px", zIndex: 10 });
		document.body.append(bar);
		const voice = new Audio("voice.mp3");
		let playing = false;
		let last = performance.now();
		let time = 0;
		let heard = -1;
		const toggle = () => {
			playing = !playing;
			heard = time - 1 / fps;
			voice.currentTime = time;
			playing ? voice.play().catch(() => {}) : voice.pause();
		};
		bar.oninput = () => ((time = Number(bar.value)), (voice.currentTime = time), draw(time));
		canvas.onclick = layer.onclick = toggle;
		addEventListener("keydown", (event) => {
			if (event.code === "Space") toggle();
			if (event.code === "ArrowLeft") draw((time = Math.max(0, time - 1 / fps)));
			if (event.code === "ArrowRight") draw((time = Math.min(film.duration, time + 1 / fps)));
		});
		(function tick(stamp) {
			if (playing) {
				time = (time + (stamp - last) / 1000) % film.duration;
				for (const { file, volume } of film.sounds.filter((sound) => sound.time > heard && sound.time <= time)) {
					Object.assign(new Audio(file), { volume: clamp(volume) }).play().catch(() => {});
				}
				heard = time;
				bar.value = time;
				draw(time);
			}
			last = stamp;
			requestAnimationFrame(tick);
		})(last);
	}

	globalThis.film = film;
	return film;
}
