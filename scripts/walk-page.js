// The browser half of scripts/walk.ts, added to every page before it loads. Plain JavaScript, so
// the scripts' TypeScript project needs no DOM types.
(() => {
	const csp = [];
	let shift = 0;
	// What moved most, so a shift can be traced to its element.
	const movers = new Map();
	let last = null;
	document.addEventListener("securitypolicyviolation", (e) =>
		csp.push(`${e.violatedDirective} ${e.blockedURI}`),
	);
	new PerformanceObserver((list) => {
		for (const entry of list.getEntries()) {
			if (entry.hadRecentInput) continue;
			shift += entry.value;
			for (const source of entry.sources ?? []) {
				const n = source.node;
				if (n?.nodeType !== 1) continue;
				const name = `${n.tagName.toLowerCase()}.${String(n.className).split(" ")[0]}`;
				movers.set(name, (movers.get(name) ?? 0) + entry.value);
			}
		}
	}).observe({ type: "layout-shift", buffered: true });

	const parse = (c) => {
		const m = c.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0, 0];
		if (c.startsWith("color(srgb")) return [m[0] * 255, m[1] * 255, m[2] * 255, m[3] ?? 1];
		return [m[0] ?? 0, m[1] ?? 0, m[2] ?? 0, m[3] ?? 1];
	};
	const luminance = ([r, g, b]) => {
		const ch = (v) => {
			const s = v / 255;
			return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
		};
		return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
	};
	const over = (top, under) =>
		[0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3])).concat(1);
	// The ground under an element: its own and its ancestors' backgrounds, laid in order; null
	// when an image or pattern is under it and no single colour can be named.
	const ground = (el) => {
		const layers = [];
		for (let e = el; e; e = e.parentElement) {
			const style = getComputedStyle(e);
			if (style.backgroundImage !== "none") return null;
			const bg = parse(style.backgroundColor);
			if (bg[3] > 0) layers.push(bg);
			if (bg[3] === 1) break;
		}
		let colour = parse(getComputedStyle(document.documentElement).backgroundColor);
		if (colour[3] !== 1) colour = parse(getComputedStyle(document.body).backgroundColor);
		for (const layer of layers.reverse()) colour = over(layer, colour);
		return colour;
	};

	function contrast(problems) {
		const seen = new Set();
		const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
		for (let node = walker.nextNode(); node; node = walker.nextNode()) {
			const text = node.textContent?.trim();
			const el = node.parentElement;
			if (!text || !el) continue;
			const style = getComputedStyle(el);
			const box = el.getBoundingClientRect();
			if (style.visibility === "hidden" || box.width < 2 || box.height < 2) continue;
			if (el.closest("[aria-hidden='true'], svg, [hidden], :disabled, [aria-disabled='true']"))
				continue;
			let opacity = 1;
			for (let e = el; e; e = e.parentElement) opacity *= Number(getComputedStyle(e).opacity);
			if (opacity === 0) continue;
			const under = ground(el);
			if (!under) continue;
			const fg = parse(style.color);
			fg[3] *= opacity;
			const [a, b] = [luminance(over(fg, under)), luminance(under)];
			const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
			const size = Number.parseFloat(style.fontSize);
			const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
			const need = large ? 3 : 4.5;
			const key = `${style.color}|${under.join(",")}|${need}`;
			if (ratio < need && !seen.has(key)) {
				seen.add(key);
				const rgb = under.slice(0, 3).map(Math.round).join(",");
				problems.push(
					`contrast: ${ratio.toFixed(2)}:1 for "${text.slice(0, 30)}" (${style.color} on rgb(${rgb}))`,
				);
			}
		}
	}

	// Controls a thumb must hit, 44px each way; a link inside running text is exempt (WCAG 2.5.8).
	function targets(problems, tap) {
		const controls = document.querySelectorAll(
			"button, a[href], input, select, summary, [role='button'], [tabindex='0']",
		);
		for (const c of controls) {
			// A chart's marks are exempt: each has its figure in the chart's "Show as table".
			if (c.closest("svg")) continue;
			// A box inside a label is hit through its label.
			const target =
				(c.type === "checkbox" || c.type === "radio") && (c.labels?.[0] ?? c.closest("label"));
			const box = (target || c).getBoundingClientRect();
			if (box.width === 0 || box.height === 0 || getComputedStyle(c).visibility === "hidden")
				continue;
			if (c.closest("[aria-hidden='true']") || c.getAttribute("role") === "region") continue;
			const block = c.parentElement;
			const inline =
				(c.tagName === "A" || c.tagName === "BUTTON") &&
				block &&
				/^(P|LI|SPAN|SMALL|DD|TD|FIGCAPTION)$/.test(block.tagName) &&
				(block.textContent?.length ?? 0) > (c.textContent?.length ?? 0) + 2;
			if (inline) continue;
			if (box.height < tap - 0.5 || box.width < tap - 0.5) {
				const name = (c.textContent || c.getAttribute("aria-label") || "").trim().slice(0, 30);
				problems.push(
					`tap: ${c.tagName.toLowerCase()} "${name}" is ${Math.round(box.width)}x${Math.round(box.height)}`,
				);
			}
		}
	}

	function headings(problems) {
		let previous = 0;
		for (const h of document.querySelectorAll("h1, h2, h3, h4, h5, h6")) {
			if (h.closest("[hidden]") || h.getClientRects().length === 0) continue;
			const level = Number(h.tagName[1]);
			if (previous === 0 && level !== 1) problems.push(`headings: the first is ${h.tagName}`);
			if (previous > 0 && level > previous + 1)
				problems.push(`headings: ${h.tagName} "${h.textContent?.slice(0, 40)}" after h${previous}`);
			previous = level;
		}
		const ones = document.querySelectorAll("h1").length;
		if (ones !== 1) problems.push(`headings: ${ones} h1`);
	}

	// Text too small to read (14px for reading text, 11px for mono labels), and text that runs
	// past the window's right edge outside a box that scrolls sideways.
	function textFit(problems) {
		const seen = new Set();
		const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
		for (let node = walker.nextNode(); node; node = walker.nextNode()) {
			const el = node.parentElement;
			const text = node.textContent?.trim();
			if (!text || !el || el.closest("[aria-hidden='true'], svg, [hidden]")) continue;
			const box = el.getBoundingClientRect();
			if (box.width < 2 || box.height < 2 || getComputedStyle(el).visibility === "hidden") continue;
			if (el.closest(".visually-hidden") || box.width <= 1) continue;
			const style = getComputedStyle(el);
			const mono = style.fontFamily.includes("Plex Mono");
			const size = Number.parseFloat(style.fontSize);
			const least = mono ? 11 : 14;
			const key = `${el.tagName}|${style.fontSize}|${mono}`;
			if (size < least && !seen.has(key)) {
				seen.add(key);
				problems.push(`type: "${text.slice(0, 30)}" is ${size}px (${mono ? "mono" : "text"})`);
			}
			const range = document.createRange();
			range.selectNodeContents(node);
			const right = range.getBoundingClientRect().right;
			if (right > document.documentElement.clientWidth + 1) {
				let scrolls = false;
				for (let e = el; e && e !== document.body; e = e.parentElement) {
					const o = getComputedStyle(e).overflowX;
					if (o === "auto" || o === "scroll") scrolls = true;
				}
				if (!scrolls && !seen.has(`clip|${text}`)) {
					seen.add(`clip|${text}`);
					problems.push(`clip: "${text.slice(0, 30)}" runs to ${Math.round(right)}px`);
				}
			}
		}
	}

	// Overview only: on a laptop or desktop the hero's figure, sentence and wall above the fold; at
	// every size a sticky part that fits the window.
	function overview(problems, touch) {
		const fold = window.innerHeight;
		const hero = document.querySelector('[aria-labelledby="overview-figure"]');
		if (hero && !touch) {
			for (const sel of ["h1", "p:nth-of-type(2)", "canvas"]) {
				const el = hero.querySelector(sel);
				const box = el?.getBoundingClientRect();
				if (box && box.top + window.scrollY > fold)
					problems.push(`fold: the hero's ${sel} starts below the fold`);
			}
		}
		for (const el of document.querySelectorAll("*")) {
			const style = getComputedStyle(el);
			if (style.position !== "sticky") continue;
			if (el.getBoundingClientRect().height > fold + 1)
				problems.push(`sticky: a sticky ${el.tagName.toLowerCase()} is taller than the window`);
		}
	}

	function inspect(phone, tap) {
		const problems = [];
		const root = document.documentElement;
		if (root.scrollWidth > root.clientWidth)
			problems.push(`overflow: the page is ${root.scrollWidth}px wide in ${root.clientWidth}px`);
		headings(problems);
		contrast(problems);
		textFit(problems);
		if (location.pathname === "/") overview(problems, phone);
		if (phone) targets(problems, tap);
		// biome-ignore lint/performance/useDomNodeTextContent: the words as shown, not hidden ones.
		const text = document.body.innerText;
		const unofficial = /Unofficial\. Built from reports the Rexburg Police Department publishes\./;
		if (!unofficial.test(text.replace(/\s+/g, " "))) problems.push("words: no unofficial line");
		if (!document.querySelector("footer")) problems.push("layout: no footer");
		return { problems, text, title: document.title };
	}

	// The element focus is on now: whether it can be seen, its ring, and whether it comes after
	// the last one in the document.
	function stop() {
		const el = document.activeElement;
		if (!el || el === document.body) return null;
		const style = getComputedStyle(el);
		const outline = (st) => (st.outlineStyle !== "none" ? Number.parseFloat(st.outlineWidth) : 0);
		// A chart mark rings itself with a stroke, on it or its first shape; a slider handle with
		// its ::before.
		const shape = el.matches("rect, path, circle") ? el : el.querySelector("rect, path, circle");
		const stroke = shape ? getComputedStyle(shape) : null;
		// Inside a date box focus can sit on its calendar button, a part the page cannot measure;
		// its ring is the one Field.module.css gives that part.
		const inPart = el.tagName === "INPUT" && !el.matches(":focus");
		const ring = inPart
			? 2
			: Math.max(
					outline(style),
					outline(getComputedStyle(el, "::before")),
					stroke && stroke.stroke !== "none" ? Number.parseFloat(stroke.strokeWidth) : 0,
				);
		const box = el.getBoundingClientRect();
		const onScreen =
			box.bottom > 0 && box.top < innerHeight && box.right > 0 && box.left < innerWidth;
		const backwards =
			last !== null &&
			last !== el &&
			(last.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING) !== 0;
		last = el;
		const name = (el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 30);
		return {
			id: `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""} "${name}"`,
			ring,
			shadow: style.boxShadow !== "none",
			onScreen,
			backwards,
		};
	}

	function restart() {
		last = null;
		window.scrollTo({ top: 0, behavior: "instant" });
		document.activeElement?.blur();
	}

	// Waits for a smooth scroll to finish: three frames in a row at the same place, or 1.5 s.
	function settle() {
		return new Promise((resolve) => {
			let same = 0;
			let at = window.scrollY;
			const start = performance.now();
			const frame = () => {
				same = window.scrollY === at ? same + 1 : 0;
				at = window.scrollY;
				if (same >= 3 || performance.now() - start > 1500) resolve(true);
				else requestAnimationFrame(frame);
			};
			requestAnimationFrame(frame);
		});
	}

	window.__walk = {
		inspect,
		stop,
		restart,
		settle,
		csp: () => csp,
		shift: () => shift,
		movers: () =>
			[...movers]
				.sort((a, b) => b[1] - a[1])
				.slice(0, 3)
				.map(([name, v]) => `${name} ${v.toFixed(2)}`)
				.join(", "),
	};
})();
