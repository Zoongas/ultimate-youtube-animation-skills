// node new.mjs my-film [--from ../examples/lost-sock]
// Creates a video project with everything it needs inside it.
import { spawnSync } from "node:child_process";
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const name = process.argv[2];
if (!name || name.startsWith("-")) {
	console.error("Give the project a folder name: node new.mjs my-film");
	process.exit(2);
}
const folder = resolve(name);
const from = process.argv[3] === "--from" ? process.argv[4] : null;
if (process.argv[3] && !(from && existsSync(from))) {
	console.error("--from needs the folder of an example to start from");
	process.exit(2);
}
if (existsSync(folder) && readdirSync(folder).length) {
	console.error(`${folder} already has files in it. Pick another name.`);
	process.exit(1);
}
const kit = dirname(fileURLToPath(import.meta.url));
mkdirSync(join(folder, "kit"), { recursive: true });
for (const file of readdirSync(kit).filter((file) => /\.m?js$/.test(file) && file !== "new.mjs")) {
	copyFileSync(join(kit, file), join(folder, "kit", file));
}
const write = (file, text) => writeFileSync(join(folder, file), text);

write("package.json", JSON.stringify({ name: basename(folder).toLowerCase().replace(/[^a-z0-9-]+/g, "-"), private: true, type: "module", dependencies: { three: "0.188.0" } }, null, "\t"));
write(".gitignore", "node_modules/\n*.mp4\n*.mp3\n");
write("index.html", `<!doctype html>
<meta charset="utf-8">
<title>${basename(folder).replace(/[<&]/g, "")}</title>
<script type="importmap">{ "imports": { "three": "./node_modules/three/build/three.module.js", "three/addons/": "./node_modules/three/examples/jsm/" } }</script>
<script type="module" src="film.js"></script>
`);
write("script.txt", "# One narration line per line. Scenes point at these by number, starting from 0.\nThis is the first line of the story.\nAnd this is the second one.\n");
write("film.js", `import { createFilm, shapes, dust, tween, progress } from "./kit/studio.js";
import { createCharacter, talking } from "./kit/character.js";

// Made by: node kit/cues.mjs
const cues = await fetch("cues.json").then((file) => file.json());
const film = createFilm({ fps: 30, look: "night", cues });

film.scene("hello", { line: 0 }, (stage) => {
	const hero = createCharacter();
	const air = dust();
	stage.add(hero.root, air);
	return (t) => {
		air.at(t);
		hero.pose(t, { mood: "happy", talk: talking(cues, stage.start + t), wave: progress(t, 0.2, 0.4) });
		stage.move(t, 0, stage.seconds, [[0, 1.8, 8], [0, 1.2, 0]], [[0.8, 1.5, 6], [0, 1.2, 0]]);
	};
});

film.scene("block", { line: 1, look: "arcade" }, (stage) => {
	const block = shapes.box(1.4, 1.4, 1.4, stage.look.accent);
	stage.add(block);
	return (t) => {
		block.position.y = tween(t, 0, 0.7, 5, 0.7, "bounce");
		block.rotation.y = t * 0.6;
		stage.move(t, 0, stage.seconds, [[-1, 2.4, 7], [0, 0.8, 0]], [[1, 1.8, 6], [0, 0.8, 0]]);
	};
});

film.captions();
film.start();
`);
if (from) cpSync(from, folder, { recursive: true, filter: (file) => !/node_modules|\.mp4$/.test(file) });
console.log("Installing three.js...");
const install = spawnSync("npm", ["install", "--no-audit", "--no-fund", "--loglevel", "error"], { cwd: folder, stdio: "inherit", shell: process.platform === "win32" });
spawnSync(process.execPath, [join("kit", "cues.mjs")], { cwd: folder, stdio: "ignore" });
if (install.status !== 0) {
	console.error("npm install did not finish. Run it yourself inside the new folder.");
	process.exit(1);
}
console.log(`\nReady: ${folder}\n\n  cd ${name}\n  node kit/preview.mjs     watch it in your browser\n  node kit/check.mjs       find problems\n  node kit/render.mjs      make film.mp4`);
