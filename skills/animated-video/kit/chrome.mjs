// Drives the Chrome, Edge or Chromium that is already installed, with no npm packages.
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join, normalize, resolve, sep } from "node:path";

const PLACES = {
	win32: [
		"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
		"C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
		`${process.env.LOCALAPPDATA}\\Google\\Chrome\\Application\\chrome.exe`,
		"C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
		"C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
	],
	darwin: [
		"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
		"/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
		"/Applications/Chromium.app/Contents/MacOS/Chromium",
	],
	linux: ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/microsoft-edge", "/snap/bin/chromium"],
};

const TYPES = {
	".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".css": "text/css",
	".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".ttf": "font/ttf",
	".glb": "model/gltf-binary", ".wasm": "application/wasm",
};

export function findChrome() {
	const found = [process.env.CHROME_PATH, ...(PLACES[process.platform] ?? PLACES.linux)].find((path) => path && existsSync(path));
	if (!found) {
		throw new Error("No Chrome, Edge or Chromium found. Install one, or set CHROME_PATH to its program file.");
	}
	return found;
}

export function serve(folder) {
	const root = resolve(folder);
	const server = createServer((request, response) => {
		const path = decodeURIComponent(new URL(request.url, "http://x").pathname);
		const file = normalize(join(root, path === "/" ? "index.html" : path));
		if (file !== root && !file.startsWith(root + sep)) {
			response.writeHead(403).end();
		} else if (!existsSync(file) || !statSync(file).isFile()) {
			response.writeHead(404).end();
		} else {
			response.writeHead(200, { "content-type": TYPES[extname(file).toLowerCase()] ?? "application/octet-stream" });
			response.end(readFileSync(file));
		}
	});
	return new Promise((done) => server.listen(0, "127.0.0.1", () => done(server)));
}

// Opens a video project and waits until window.film is ready to be asked for frames.
export async function openFilm(folder, { width, height }) {
	const server = await serve(folder);
	const profile = mkdtempSync(join(tmpdir(), "film-"));
	const flags = [
		"--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check",
		"--disable-background-networking", "--disable-component-update", "--disable-sync", "--disable-extensions",
		"--hide-scrollbars", "--mute-audio", "--force-color-profile=srgb", "--force-device-scale-factor=1",
		"--enable-unsafe-swiftshader", // still works on machines without a graphics card
		// the picture gets its real size further down; a tiny window never draws anything
		`--window-size=${Math.max(width, 800)},${Math.max(height, 600)}`, "about:blank",
	];
	if (process.getuid?.() === 0) {
		flags.unshift("--no-sandbox"); // Chrome refuses to start as root otherwise (containers, CI)
	}
	const chrome = spawn(findChrome(), flags, { stdio: ["ignore", "ignore", "pipe"] });
	// don't leave a hidden Chrome running if this gets stopped half way
	const stopped = () => {
		chrome.kill();
		process.exit(1);
	};
	process.once("SIGINT", stopped).once("SIGTERM", stopped);
	let socket;
	let send;
	const close = async () => {
		server.close();
		server.closeAllConnections();
		const gone = new Promise((done) => (chrome.exitCode !== null ? done() : chrome.once("exit", done)));
		// ask politely first, so every Chrome helper process has let go of the profile folder
		send?.("Browser.close").catch(() => {});
		setTimeout(() => chrome.kill(), send ? 3000 : 0).unref();
		await gone;
		process.off("SIGINT", stopped).off("SIGTERM", stopped);
		socket?.close();
		try {
			rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
		} catch {
			// a leftover temporary folder is not worth losing a finished render over
		}
	};

	try {
		const endpoint = await new Promise((done, fail) => {
			let log = "";
			chrome.stderr.on("data", (chunk) => {
				log += chunk;
				const match = log.match(/DevTools listening on (ws:\/\/\S+)/);
				if (match) done(match[1]);
			});
			chrome.once("exit", () => fail(new Error(`Chrome closed straight away.\n${log.slice(-600)}`)));
			setTimeout(() => fail(new Error("Chrome did not start within 30 seconds.")), 30000).unref();
		});
		const port = new URL(endpoint).port;
		const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
		socket = new WebSocket(pages.find((page) => page.type === "page").webSocketDebuggerUrl);
		await new Promise((done, fail) => {
			socket.onopen = done;
			socket.onerror = () => fail(new Error("Could not talk to Chrome."));
		});

		let id = 0;
		const waiting = new Map();
		const problems = [];
		let broken = false;
		socket.onmessage = ({ data }) => {
			const message = JSON.parse(data);
			if (message.id) {
				const { done, fail } = waiting.get(message.id);
				waiting.delete(message.id);
				message.error ? fail(new Error(message.error.message)) : done(message.result);
			} else if (message.method === "Runtime.exceptionThrown") {
				const { exception, text } = message.params.exceptionDetails;
				problems.push(exception?.description ?? text);
				broken = true;
			} else if (message.method === "Runtime.consoleAPICalled" && message.params.type === "error") {
				problems.push(message.params.args.map((arg) => arg.value ?? arg.description).join(" "));
			} else if (message.method === "Network.responseReceived" && message.params.response.status >= 400) {
				if (!message.params.response.url.endsWith("/favicon.ico")) {
					problems.push(`${message.params.response.status} ${new URL(message.params.response.url).pathname}`);
					broken = true;
				}
			}
		};
		send = (method, params = {}) =>
			new Promise((done, fail) => {
				const late = setTimeout(() => fail(new Error(`Chrome has not answered for two minutes (${method}).`)), 120000).unref();
				const settle = (finish) => (value) => (clearTimeout(late), finish(value));
				waiting.set(++id, { done: settle(done), fail: settle(fail) });
				socket.send(JSON.stringify({ id, method, params }));
			});
		const evaluate = async (expression) => {
			const { result, exceptionDetails } = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
			if (exceptionDetails) {
				throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
			}
			return result.value;
		};

		await send("Runtime.enable");
		await send("Network.enable");
		await send("Page.enable");
		await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
		await send("Page.navigate", { url: `http://127.0.0.1:${server.address().port}/?render` });
		const started = Date.now();
		while (!(await evaluate("window.film?.ready === true").catch(() => false))) {
			if (Date.now() - started > 60000 || broken) {
				throw new Error(`The film did not load.\n${[...new Set(problems)].join("\n") || "window.film never became ready. Did you call film.start()?"}`);
			}
			await new Promise((done) => setTimeout(done, 100));
		}

		return {
			info: await evaluate("({ duration: film.duration, fps: film.fps, scenes: film.scenes, looks: film.look, sounds: film.sounds })"),
			problems,
			evaluate,
			seek: (time) => evaluate(`film.seek(${time})`),
			shot: async (format = "jpeg", quality = 94) =>
				Buffer.from((await send("Page.captureScreenshot", { format, ...(format === "jpeg" ? { quality } : {}), optimizeForSpeed: true })).data, "base64"),
			close,
		};
	} catch (error) {
		await close();
		throw error;
	}
}

// "--size 1080x1920 --out video.mp4 folder" -> { size: "1080x1920", out: "video.mp4", _: ["folder"] }
export function options(known) {
	const found = { _: [] };
	const list = process.argv.slice(2);
	while (list.length) {
		const word = list.shift();
		if (!word.startsWith("--")) {
			found._.push(word);
			continue;
		}
		const name = word.slice(2);
		if (!(name in known)) {
			console.error(`Unknown option ${word}. Options: ${Object.keys(known).map((key) => `--${key}`).join(" ")}`);
			process.exit(2);
		}
		found[name] = known[name] === true ? true : list.shift();
	}
	return found;
}

export function size(text) {
	const match = /^(\d+)x(\d+)$/.exec(text ?? "1920x1080");
	if (!match || match[1] % 2 || match[2] % 2) {
		console.error("--size needs two even numbers, like 1920x1080 or 1080x1920");
		process.exit(2);
	}
	return { width: Number(match[1]), height: Number(match[2]) };
}
