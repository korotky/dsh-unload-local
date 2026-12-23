// Host half against a fake llama-swap / LM Studio: no sockets, no real models.
import test from "node:test";
import assert from "node:assert/strict";

import { createControl } from "../lib/index.js";

function fakeFetch(routes) {
	return async (url, init = {}) => {
		const hit = routes[url];
		if (!hit) return { ok: false, status: 404, text: async () => "" };
		const body = typeof hit === "function" ? hit(init) : hit;
		return { ok: body.__status === undefined ? true : body.__status < 400, status: body.__status ?? 200, text: async () => JSON.stringify(body) };
	};
}

const SWAP_MODELS = "http://127.0.0.1:18082/v1/models";
const LMS_MODELS = "http://127.0.0.1:1234/api/v1/models";

test("status lists loaded models from both backends", async () => {
	const ctl = createControl({
		fetchImpl: fakeFetch({
			[SWAP_MODELS]: { data: [
				{ id: "qwen4-35b-a3b", status: { value: "loaded" } },
				{ id: "swift-120k", status: { value: "unloaded" } }
			] },
			[LMS_MODELS]: { models: [
				{ loaded_instances: [{ id: "inst-1" }, { id: "inst-1" }, { id: "inst-2" }] }
			] }
		})
	});
	const s = await ctl.status();
	assert.deepEqual(s.swap, ["qwen4-35b-a3b"]);
	assert.deepEqual(s.lmstudio, ["inst-1", "inst-2"]);
	assert.equal(s.any, true);
});

test("status is empty when nothing is loaded and both backends are down", async () => {
	const ctl = createControl({ fetchImpl: async () => { throw new Error("ECONNREFUSED"); } });
	const s = await ctl.status();
	assert.deepEqual(s, { ok: true, swap: [], lmstudio: [], any: false });
});

test("unload unloads every loaded instance and reports steps", async () => {
	const calls = [];
	const ctl = createControl({
		fetchImpl: fakeFetch({
			"http://127.0.0.1:18082/api/models/unload": (init) => { calls.push(["swap", init.method]); return { ok: true }; },
			[LMS_MODELS]: { models: [{ loaded_instances: [{ id: "a" }, { id: "b" }] }] },
			"http://127.0.0.1:1234/api/v1/models/unload": (init) => { calls.push(["lms", JSON.parse(init.body).instance_id]); return { ok: true }; }
		})
	});
	const r = await ctl.unload();
	assert.equal(r.ok, true);
	assert.deepEqual(calls, [["swap", "POST"], ["lms", "a"], ["lms", "b"]]);
	assert.equal(r.steps.length, 3);
});

test("unload keeps going when one backend fails", async () => {
	const ctl = createControl({
		fetchImpl: fakeFetch({
			"http://127.0.0.1:18082/api/models/unload": { __status: 500 },
			[LMS_MODELS]: { models: [] }
		})
	});
	const r = await ctl.unload();
	assert.equal(r.ok, false);
	assert.equal(r.steps.find((s) => s.name === "llama-swap").msg, "HTTP 500");
	assert.equal(r.steps.find((s) => s.name === "lmstudio").msg, "nothing loaded");
});

test("handle rejects non-loopback hosts and missing auth header", async () => {
	const ctl = createControl({ fetchImpl: fakeFetch({}) });
	const res = { statusCode: 0, headers: {}, setHeader(k, v) { this.headers[k] = v; }, end() {} };
	ctl.handle({ method: "GET", url: "/status", headers: { host: "evil.example:80" } }, res);
	assert.equal(res.statusCode, 403);
	ctl.handle({ method: "GET", url: "/status", headers: { host: "127.0.0.1:11440" } }, res);
	assert.equal(res.statusCode, 403); // no auth header
	ctl.handle({ method: "GET", url: "/status", headers: { host: "127.0.0.1:11440", "x-dsh-plugin": "unload-local" } }, res);
	await new Promise((r) => setImmediate(r));
	assert.equal(res.statusCode, 200);
});