// Guard: no personal names, homes or URLs in tracked files.
// Code and docs must stay generic; machine-specific values live in env/config.
import { execFileSync } from "node:child_process";

const files = execFileSync("git", ["ls-files"], { encoding: "utf8" }).split("\n").filter(Boolean);
const bad = [
	[/\/home\/[a-z][a-z0-9_-]+/g, "home dir"],
	[/\/mnt\/c\/Users\/(?!\\*|[A-Z_])/g, "windows user dir"],
	[/[a-z0-9-]+\.korotkii\.ru/g, "personal domain"],
	[/\blega\b/gi, "username"]
];
let failed = 0;
for (const f of files) {
	const src = await import("node:fs/promises").then((fs) => fs.readFile(f, "utf8"));
	src.split("\n").forEach((line, i) => {
		for (const [re, what] of bad) {
			re.lastIndex = 0;
			if (re.test(line)) {
				console.error(`${f}:${i + 1}: ${what}: ${line.trim().slice(0, 100)}`);
				failed++;
			}
		}
	});
}
if (failed) {
	console.error(`check-personal: ${failed} violation(s)`);
	process.exit(1);
}
console.log("check-personal: clean");
