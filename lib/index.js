// dsh-unload-local — host half.
// Small local control server for the VRAM button in the DSH web UI.
//   GET  /status -> which local models are loaded (llama-swap, LM Studio)
//   POST /unload -> unload them
// llama-swap keeps running; models reload on the next request.
//
// The transport is injectable (createControl({ fetchImpl })) so tests run
// against a fake llama-swap / LM Studio without sockets.

import { createServer } from "node:http";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

const PORT = 11440;
const SWAP = "http://127.0.0.1:18082";
const LMSTUDIO = "http://127.0.0.1:1234";
const AUTH_HEADER = "x-dsh-plugin";
const AUTH_TOKEN = "unload-local";
const name = "unload-local";
const inject = [];

const LOOPBACK_HOST = /^(127\.0\.0\.1|localhost|\[::1\]):\d+$/i;

function lmLoadedIds(json) {
	const ids = [];
	for (const model of (json && json.models) || []) {
		for (const instance of (model && model.loaded_instances) || []) {
			if (instance && instance.id) ids.push(instance.id);
		}
	}
	return [...new Set(ids)];
}

export function createControl(opts = {}) {
	const fetchImpl = opts.fetchImpl || globalThis.fetch;
	const swap = opts.swap || SWAP;
	const lms = opts.lms || LMSTUDIO;
	const runtimeDir = opts.runtimeDir || process.env.STRATA_RUNTIME_DIR || null;
	const monitorTtlMs = opts.monitorTtlMs ?? 60000;
	let monitorCache = null;

	// The Strata engine writes a ready file per launch with the bound port;
	// the freshest ready instance is the one actually serving, and its port is
	// the monitor page (http://127.0.0.1:PORT/#monitor). Without an explicit
	// dir the standard WSL layout is probed per Windows user, so no personal
	// path lives in the code.
	async function runtimeDirs() {
		if (runtimeDir) return [runtimeDir];
		const dirs = [];
		try {
			const users = await readdir("/mnt/c/Users");
			for (const u of users) dirs.push("/mnt/c/Users/" + u + "/AppData/Local/Strata/runtime");
		} catch { /* no Windows mount */ }
		return dirs;
	}

	async function monitor() {
		if (monitorCache && Date.now() - monitorCache.at < monitorTtlMs) return monitorCache.value;
		const value = await monitorFresh();
		monitorCache = { at: Date.now(), value };
		return value;
	}

	async function monitorFresh() {
		try {
			const dirs = await runtimeDirs();
			let best = null;
			for (const dir of dirs) {
				let files;
				try { files = await readdir(dir); } catch { continue; }
				for (const f of files) {
					if (!f.endsWith(".ready.json")) continue;
					try {
						const j = JSON.parse(await readFile(join(dir, f), "utf8"));
						if (j && j.api_state === "ready" && Number.isSafeInteger(j.bound_port)) {
							if (!best || (j.created_at || 0) > (best.created_at || 0)) best = j;
						}
					} catch { /* unreadable ready file */ }
				}
			}
			if (!best) return null;
			return { port: best.bound_port, modelId: best.model_id || null, url: "http://127.0.0.1:" + best.bound_port + "/#monitor" };
		} catch {
			return null;
		}
	}

	async function httpJson(url, method = "GET", body, timeoutMs = 5000) {
		const init = { method, signal: AbortSignal.timeout(timeoutMs) };
		if (body !== undefined) {
			init.body = JSON.stringify(body);
			init.headers = { "content-type": "application/json" };
		}
		const resp = await fetchImpl(url, init);
		const text = await resp.text();
		let json = null;
		try { json = JSON.parse(text); } catch { /* not json */ }
		return { ok: resp.ok, status: resp.status, json, text };
	}

	async function status() {
		let swapLoaded = [];
		let lmstudio = [];
		const monitorPromise = monitor();
		try {
			const r = await httpJson(swap + "/v1/models");
			if (r.ok && r.json && Array.isArray(r.json.data)) {
				swapLoaded = r.json.data
					.filter((m) => m && m.status && m.status.value === "loaded")
					.map((m) => m.id);
			}
		} catch { /* llama-swap is down */ }
		try {
			const r = await httpJson(lms + "/api/v1/models");
			if (r.ok && r.json) lmstudio = lmLoadedIds(r.json);
		} catch { /* LM Studio is down */ }
		const mon = await monitorPromise;
		return { ok: true, swap: swapLoaded, lmstudio, monitor: mon, any: swapLoaded.length + lmstudio.length > 0 };
	}

	async function unload() {
		const steps = [];
		try {
			const r = await httpJson(swap + "/api/models/unload", "POST", undefined, 180000);
			steps.push({ name: "llama-swap", ok: r.ok, msg: r.ok ? "unloaded" : "HTTP " + r.status });
		} catch (e) {
			steps.push({ name: "llama-swap", ok: false, msg: String((e && e.message) || e) });
		}
		try {
			const r = await httpJson(lms + "/api/v1/models");
			const ids = r.ok && r.json ? lmLoadedIds(r.json) : [];
			if (ids.length === 0) steps.push({ name: "lmstudio", ok: true, msg: "nothing loaded" });
			for (const id of ids) {
				try {
					const u = await httpJson(lms + "/api/v1/models/unload", "POST", { instance_id: id });
					steps.push({ name: "lmstudio " + id, ok: u.ok, msg: u.ok ? "unloaded" : "HTTP " + u.status });
				} catch (e) {
					steps.push({ name: "lmstudio " + id, ok: false, msg: String((e && e.message) || e) });
				}
			}
		} catch (e) {
			steps.push({ name: "lmstudio", ok: false, msg: String((e && e.message) || e) });
		}
		return { ok: steps.every((s) => s.ok), steps };
	}

	function handle(req, res) {
		const origin = req.headers.origin;
		if (origin) {
			res.setHeader("access-control-allow-origin", origin);
			res.setHeader("vary", "origin");
		}
		res.setHeader("access-control-allow-headers", "content-type," + AUTH_HEADER);
		res.setHeader("access-control-allow-methods", "GET,POST,OPTIONS");
		const host = String(req.headers.host || "");
		if (!LOOPBACK_HOST.test(host)) return send(res, 403, { ok: false, message: "loopback only" });
		if (req.method === "OPTIONS") { res.statusCode = 204; return res.end(); }
		if (req.headers[AUTH_HEADER] !== AUTH_TOKEN) return send(res, 403, { ok: false, message: "forbidden" });
		const url = (req.url || "").split("?")[0];
		if (req.method === "GET" && url === "/health") return send(res, 200, { ok: true, version: 1 });
		if (req.method === "GET" && url === "/status") {
			status().then((s) => send(res, 200, s)).catch((e) => send(res, 500, { ok: false, message: String((e && e.message) || e) }));
			return;
		}
		if (req.method === "POST" && url === "/unload") {
			unload().then((s) => send(res, 200, s)).catch((e) => send(res, 500, { ok: false, message: String((e && e.message) || e) }));
			return;
		}
		send(res, 404, { ok: false, message: "not found" });
	}

	function send(res, code, payload) {
		res.statusCode = code;
		res.setHeader("content-type", "application/json; charset=utf-8");
		res.end(JSON.stringify(payload));
	}

	let server = null;
	function listen(port = PORT) {
		if (server) return server;
		server = createServer(handle);
		server.on("error", (e) => console.warn("[unload-local] control server:", (e && e.message) || e));
		server.listen(port, "127.0.0.1", () => console.log("[unload-local] control server on http://127.0.0.1:" + port));
		return server;
	}
	function close() {
		try { server && server.close(); } catch { /* ignore */ }
		server = null;
	}

	return { status, unload, monitor, handle, listen, close, port: PORT };
}

let control = null;
function apply(ctx) {
	if (control) return;
	control = createControl();
	control.listen();
	try {
		ctx.provide("unloadLocal", { status: control.status, unload: control.unload, port: control.port });
	} catch { /* optional */ }
	if (ctx && typeof ctx.on === "function") {
		ctx.on("dispose", () => control.close());
	}
}

export { apply, inject, name };