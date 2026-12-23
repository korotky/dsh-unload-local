// dsh-unload-local — browser half.
// A tiny button in the conversation header, shown only while a local model is
// loaded. Two clicks to unload (the second within 4 s), so it is hard to hit by
// accident. The actual unload runs on the host half (127.0.0.1:11440) because
// llama-swap and LM Studio send no CORS headers.
window.__ModuleLoader__.load({
	id: "dsh-unload-local",
	factory: (require) => {
		const mod = { exports: {} };
		const exp = mod.exports;
		Object.defineProperty(exp, Symbol.toStringTag, { value: "Module" });

		const React = require("react");
		const HOST = "http://127.0.0.1:11440";
		const AUTH_HEADER = "X-DSH-Plugin";
		const AUTH_TOKEN = "unload-local";
		const POLL_MS = 15000;
		const ARM_MS = 4000;

		const css = [
			".unl-btn{min-width:28px;height:28px;padding:0 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:14px;background:transparent;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;font-family:var(--dsw-font-family);opacity:.75}",
			".unl-btn:hover:not(:disabled){opacity:1;background:var(--dsw-alias-interactive-bg-hover)}",
			".unl-btn.unl-arm{border-color:var(--dsw-alias-label-danger,#dc2626);color:var(--dsw-alias-label-danger,#dc2626);opacity:1;padding:0 10px;font-size:12px}",
			".unl-btn:disabled{opacity:.45;cursor:progress}",
			".unl-name{font-family:var(--dsw-font-family,inherit);font-size:11px;line-height:1;color:var(--dsw-alias-label-secondary);opacity:.7;margin-right:6px;max-width:240px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;user-select:all}",
			".unl-link{cursor:pointer;text-decoration:underline dotted;text-underline-offset:2px}"
		].join("");
		const cssId = "dsh-unload-local/style.css";
		if (typeof document !== "undefined" && document.querySelector("style[data-plugin-css=" + JSON.stringify(cssId) + "]") === null) {
			const tag = document.createElement("style");
			tag.dataset.plugin = "dsh-unload-local";
			tag.dataset.pluginCss = cssId;
			tag.textContent = css;
			document.head.appendChild(tag);
		}

		let state = { loaded: false, busy: false, armed: false, done: false, swap: [], lm: [], monitor: null };
		const listeners = new Set();
		const emit = () => { for (const fn of listeners) fn(); };

		async function poll() {
			try {
				const r = await fetch(HOST + "/status", { headers: { [AUTH_HEADER]: AUTH_TOKEN } });
				if (!r.ok) return;
				const j = await r.json();
				state = { ...state, loaded: Boolean(j.any), swap: j.swap || [], lm: j.lmstudio || [], monitor: j.monitor || null };
				emit();
			} catch {
				/* host half not loaded — keep the button hidden */
			}
		}

		async function runUnload() {
			state = { ...state, busy: true, armed: false };
			emit();
			try {
				const r = await fetch(HOST + "/unload", { method: "POST", headers: { [AUTH_HEADER]: AUTH_TOKEN } });
				const j = await r.json();
				state = { ...state, busy: false, done: Boolean(j.ok) };
			} catch {
				state = { ...state, busy: false, done: false };
			}
			emit();
			setTimeout(() => { state = { ...state, done: false }; emit(); }, 2500);
			poll();
		}

		function useStore() {
			const [, force] = React.useReducer((x) => x + 1, 0);
			React.useEffect(() => {
				listeners.add(force);
				return () => { listeners.delete(force); };
			}, []);
			return state;
		}

		function UnloadButton() {
			const st = useStore();
			const timer = React.useRef(0);
			React.useEffect(() => {
				poll();
				const id = setInterval(poll, POLL_MS);
				return () => { clearInterval(id); clearTimeout(timer.current); };
			}, []);
			if (!st.loaded && !st.busy) return null;
			const names = [...st.swap, ...st.lm].join(", ");
			const label = st.busy ? "…" : st.done ? "✓" : st.armed ? "Точно?" : "⏏";
			const title = st.busy
				? "Выгружаю локальные модели…"
				: st.armed
					? "Нажми ещё раз, чтобы выгрузить (4 с)"
					: "Загружено: " + (names || "—") + ". Выгрузить локальные модели (llama-swap / LM Studio)";
			function onClick() {
				if (st.busy) return;
				if (!st.armed) {
					state = { ...state, armed: true };
					emit();
					timer.current = setTimeout(() => { state = { ...state, armed: false }; emit(); }, ARM_MS);
					return;
				}
				clearTimeout(timer.current);
				runUnload();
			}
			const nameEl = names
				? st.monitor
					? React.createElement("a", { className: "unl-name unl-link", href: st.monitor.url, target: "_blank", rel: "noopener", title: "Загружено: " + names + ". Открыть мониторинг: " + st.monitor.url }, names)
					: React.createElement("span", { className: "unl-name", title: "Загружено: " + names }, names)
				: null;
			return React.createElement(React.Fragment, null,
				nameEl,
				React.createElement("button", {
					type: "button",
					className: "unl-btn" + (st.armed ? " unl-arm" : ""),
					title,
					disabled: st.busy,
					onClick
				}, label));
		}

		function apply(ctx) {
			try {
				ctx.slots.inject("conversation.session.header.utilities", () => ctx.slots.register({
					name: "conversation.session.header.utilities",
					id: "unload-local"
				}, UnloadButton));
			} catch (e) {
				console.warn("[unload-local] header slot unavailable:", e && e.message);
			}
			poll();
		}

		exp.apply = apply;
		exp.inject = ["slots"];
		return mod.exports;
	}
});
