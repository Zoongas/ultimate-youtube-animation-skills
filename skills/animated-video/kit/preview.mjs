// node kit/preview.mjs [folder]     Space plays, arrow keys step one frame, the bar scrubs.
import { spawn } from "node:child_process";
import { serve } from "./chrome.mjs";

const server = await serve(process.argv[2] ?? ".");
const url = `http://127.0.0.1:${server.address().port}/`;
console.log(`${url}\nPress Ctrl+C to stop.`);
const [command, ...rest] = { win32: ["cmd", "/c", "start", "", url], darwin: ["open", url] }[process.platform] ?? ["xdg-open", url];
spawn(command, rest, { stdio: "ignore", detached: true }).on("error", () => {}).unref();
