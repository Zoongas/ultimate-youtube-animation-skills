// Every skill has to load, and may only mention files and other skills that exist.
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const skills = readdirSync(`${root}skills`);

for (const name of skills) {
	test(`skill ${name}`, () => {
		const content = readFileSync(`${root}skills/${name}/SKILL.md`, "utf8");
		const [, header, body] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(content);
		assert.equal(/^name: (.*)$/m.exec(header)[1], name);
		const description = /^description: (.*)$/m.exec(header)[1];
		assert.ok(description.length > 80 && description.length <= 1024, "description length");
		assert.match(description, /Use (for|before|when)/, "says when to use it");
		assert.doesNotMatch(description, /[<>]|: /, "characters that break the header");
		assert.ok(body.split("\n").length < 500);
		for (const [, file] of body.matchAll(/kit\/([\w-]+\.m?js)/g)) assert.ok(existsSync(`${root}skills/animated-video/kit/${file}`), `kit/${file} does not exist`);
		for (const [, other] of body.matchAll(/\(see `([\w-]+)`(?:, `([\w-]+)`)?\)/g)) assert.ok(skills.includes(other), `there is no skill called ${other}`);
	});
}

test("every documented check exists, and every check is documented", () => {
	const documented = new Set([...readFileSync(`${root}skills/video-check/SKILL.md`, "utf8").matchAll(/^\| (`.*?) \|/gm)].flatMap(([, cell]) => [...cell.matchAll(/`([\w-]+)`/g)].map(([, rule]) => rule)));
	const code = ["lint.mjs", "check.mjs"].map((file) => readFileSync(`${root}skills/animated-video/kit/${file}`, "utf8")).join("\n");
	const real = new Set([...code.matchAll(/report\("(?:error|warning)", "([\w-]+)"|rule: "([\w-]+)"/g)].map(([, a, b]) => a ?? b));
	assert.deepEqual([...documented].sort(), [...real].sort());
});
