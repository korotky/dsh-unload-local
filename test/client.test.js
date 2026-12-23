// Client half: run the browser factory in node with stubbed window/document/React
// and drive the component through its real code path.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const SRC = readFileSync(fileURLToPath(new URL("../lib/client.js", import.meta.url)), "utf8");

const STATUS = {
	ok: true,
	swap: ["qwen4-35b-a3b"],
	lmstudio: [],
	any: true
};

function harness(statusBody = STATUS) {
	let captured = null;
	globalThis.window = { __ModuleLoader__: { load: (m) => { captured = m; } } };
	globalThis.document = {
		querySelector: () => null,
		createElement: () => ({ dataset: {}, style: {}, textContent: "" }),
		head: { appendChild() {} }
	};
	const fetches = [];
	globalThis.fetch = async (url, init = {}) => {
		fetches.push([url, init.method || "GET"]);
		const body = init.method === "POST" ? { ok: true, steps: [] } : statusBody;
		return { ok: true, status: 200, json: async () => body };
	};
	globalThis.setInterval = () => 0;
	globalThis.clearInterval = () => {};
	(0, eval)(SRC);
	const React = {
		Fragment: "fragment",
		createElement: (type, props, ...children) => ({ type, props: props || {}, children }),
		useReducer: () => [0, () => {}],
		useEffect: (fn) => { if (fn) fn(); },
		useRef: () => ({ current: 0 })
	};
	const mod = captured;
	const exports = mod.factory((id) => {
		if (id === "react") return React;
		throw new Error("unexpected require " + id);
	});
	return { exports, fetches, React };
}

function component(exports) {
	let registered = null;
	const ctx = {
		slots: {
			inject: (_slot, cb) => { registered = cb(); },
			register: (_cfg, Comp) => Comp
		},
		provide() {},
		on() {}
	};
	exports.apply(ctx);
	return registered;
}

function render(Comp) {
	const el = Comp();
	const kids = el.children || [];
	return { name: kids.find((k) => k && k.props && String(k.props.className).startsWith("unl-name")), button: kids.find((k) => k && k.type === "button") };
}

test("button is hidden while nothing is loaded", async () => {
	const { exports } = harness({ ok: true, swap: [], lmstudio: [], any: false });
	const Comp = component(exports);
	await new Promise((r) => setImmediate(r));
	assert.equal(Comp(), null);
});

test("loaded model name is shown next to the button", async () => {
	const { exports } = harness();
	const Comp = component(exports);
	await new Promise((r) => setImmediate(r));
	const { name, button } = render(Comp);
	assert.equal(name.props.className, "unl-name");
	assert.equal(name.children.join(""), "qwen4-35b-a3b");
	assert.equal(button.children[0], "⏏");
	assert.match(button.props.title, /qwen4-35b-a3b/);
});

test("two clicks unload, first one arms", async () => {
	const { exports, fetches } = harness();
	const Comp = component(exports);
	await new Promise((r) => setImmediate(r));
	let { button } = render(Comp);
	button.props.onClick();
	({ button } = render(Comp));
	assert.equal(button.children[0], "Точно?");
	button.props.onClick();
	await new Promise((r) => setImmediate(r));
	assert.ok(fetches.some(([u, m]) => m === "POST" && u.endsWith("/unload")));
});
test("model name links to the monitor when a monitor exists", async () => {
	const { exports } = harness({ ok: true, swap: ["qwen4-35b-a3b"], lmstudio: [], any: true,
		monitor: { port: 5806, modelId: "m", url: "http://127.0.0.1:5806/#monitor" } });
	const Comp = component(exports);
	await new Promise((r) => setImmediate(r));
	const { name } = render(Comp);
	assert.equal(name.type, "a");
	assert.equal(name.props.href, "http://127.0.0.1:5806/#monitor");
	assert.equal(name.props.target, "_blank");
	assert.equal(name.children.join(""), "qwen4-35b-a3b");
});

test("model name stays a plain span without a monitor", async () => {
	const { exports } = harness();
	const Comp = component(exports);
	await new Promise((r) => setImmediate(r));
	const { name } = render(Comp);
	assert.equal(name.type, "span");
});
