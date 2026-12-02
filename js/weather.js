(function () {
  "use strict";

  const M = window.MONSOON;
  if (!M) return;

  const { map } = M;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const SVGNS = "http://www.w3.org/2000/svg";
  const svg = document.getElementById("weather-fx");
  const defs = svg.querySelector("defs");
  const cloudLayer = document.getElementById("cloud-layer");
  const cycloneLayer = document.getElementById("cyclone-layer");
  const floodMarkerLayer = document.getElementById("flood-marker-layer");
  const tagsEl = document.getElementById("weather-tags");
  const railCount = document.querySelector(".rail-count");

  const enabled = { cyclones: true, clouds: true, floods: true };
  const cyclones = [];
  const clouds = [];
  const floodMarkers = [];
  const tags = [];

  // ————— utilities —————

  function make(tag, attrs, parent) {
    const node = document.createElementNS(SVGNS, tag);
    if (attrs) {
      for (const key in attrs) {
        if (attrs[key] === undefined) continue;
        node.setAttribute(key, attrs[key]);
      }
    }
    if (parent) parent.appendChild(node);
    return node;
  }

  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const f = (n) => (Math.round(n * 10) / 10).toString();
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  function pointsToPath(points, closed) {
    if (!points.length) return "";
    let d = `M${f(points[0][0])} ${f(points[0][1])}`;
    for (let i = 1; i < points.length; i++) {
      d += `L${f(points[i][0])} ${f(points[i][1])}`;
    }
    return d + (closed ? "Z" : "");
  }

  function ribbonPath(points, baseWidth) {
    const left = [];
    const right = [];
    const n = points.length;
    for (let i = 0; i < n; i++) {
      const p = points[i];
      const a = points[Math.max(0, i - 1)];
      const b = points[Math.min(n - 1, i + 1)];
      const tx = b[0] - a[0];
      const ty = b[1] - a[1];
      const len = Math.hypot(tx, ty) || 1;
      const nx = -ty / len;
      const ny = tx / len;
      const t = i / (n - 1);
      const width = baseWidth * (0.06 + Math.pow(Math.sin(Math.PI * t), 0.6) * 1.05);
      left.push([p[0] + (nx * width) / 2, p[1] + (ny * width) / 2]);
      right.push([p[0] - (nx * width) / 2, p[1] - (ny * width) / 2]);
    }
    right.reverse();
    return pointsToPath(left.concat(right), true);
  }

  function addRotate(parent, from, to, duration, begin) {
    if (reduceMotion) return;
    make(
      "animateTransform",
      {
        attributeName: "transform",
        type: "rotate",
        from: `${from} 0 0`,
        to: `${to} 0 0`,
        dur: `${duration}s`,
        begin: `${begin || 0}s`,
        repeatCount: "indefinite",
      },
      parent
    );
  }

  function addDrift(parent, values, duration, begin) {
    if (reduceMotion) return;
    make(
      "animateTransform",
      {
        attributeName: "transform",
        type: "translate",
        values,
        dur: `${duration}s`,
        begin: `${begin || 0}s`,
        repeatCount: "indefinite",
        calcMode: "spline",
        keyTimes: "0;0.5;1",
        keySplines: "0.42 0 0.58 1;0.42 0 0.58 1",
      },
      parent
    );
  }

  function addScalePulse(parent, values, duration) {
    if (reduceMotion) return;
    make(
      "animateTransform",
      {
        attributeName: "transform",
        type: "scale",
        values,
        dur: `${duration}s`,
        repeatCount: "indefinite",
      },
      parent
    );
  }

  function makeTag(text, meta, extraClass) {
    const el = document.createElement("div");
    el.className = "wx-tag" + (extraClass ? " " + extraClass : "");
    const dot = document.createElement("i");
    const strong = document.createElement("b");
    strong.textContent = text;
    const span = document.createElement("span");
    span.textContent = meta || "";
    el.append(dot, strong);
    if (meta) el.append(span);
    tagsEl.append(el);
    const record = { el, visible: true };
    tags.push(record);
    return record;
  }

  // ————— clouds —————

  const CLOUD_BANKS = [
    {
      id: "himalaya",
      lon: 80.8,
      lat: 30.2,
      length: 160,
      thick: 116,
      angle: -10,
      size: 32,
      opacity: 0.34,
      seed: 7,
      drift: "13 -3",
      dur: 52,
      rain: false,
      warm: false,
    },
    {
      id: "northeast",
      lon: 92.0,
      lat: 24.55,
      length: 138,
      thick: 58,
      angle: 24,
      size: 19,
      opacity: 0.38,
      seed: 31,
      drift: "6 4",
      dur: 38,
      rain: true,
      warm: false,
    },
    {
      id: "ghats",
      lon: 75.2,
      lat: 14.2,
      length: 230,
      thick: 54,
      angle: 82,
      size: 19,
      opacity: 0.74,
      seed: 71,
      drift: "5 -8",
      dur: 52,
      rain: true,
      warm: false,
    },
  ];

  function buildCloudBank(config) {
    const rand = rng(config.seed);
    const theta = (config.angle * Math.PI) / 180;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    const thick = config.thick;
    const phase = rand() * Math.PI * 2;

    const bank = make("g", { class: "cloud-bank", style: `--o:${config.opacity}` }, cloudLayer);

    if (config.rain) {
      const rain = make(
        "g",
        {
          class: "rain-curtain",
          transform: `rotate(${config.angle * 0.5})`,
        },
        bank
      );
      const rainDrift = make("g", {}, rain);
      addDrift(rainDrift, `0 0;${config.drift};0 0`, config.dur, -3);
      for (let i = 0; i < 34; i++) {
        const x = (rand() * 2 - 1) * config.length * 0.34;
        const y = (rand() * 2 - 1) * config.thick * 0.46;
        const len = 7 + rand() * 15;
        make(
          "line",
          {
            class: "rain-drop",
            x1: f(x),
            y1: f(y),
            x2: f(x - 2),
            y2: f(y + len),
            style: `--d:${(-rand() * 2).toFixed(2)}s`,
          },
          rainDrift
        );
      }
    }

    const drift = make("g", {}, bank);
    addDrift(drift, `0 0;${config.drift};0 0`, config.dur, 0);

    make(
      "ellipse",
      {
        cx: 0,
        cy: 0,
        rx: f(config.length * 0.4),
        ry: f(config.thick * 0.52),
        fill: "#d9faf3",
        opacity: 0.1,
        filter: "url(#band-soften)",
      },
      drift
    );

    function centerline(offsetRatio) {
      const pts = [];
      for (let i = 0; i <= 40; i++) {
        const t = i / 40;
        const along = (t - 0.5) * config.length;
        const lateral = Math.sin(t * Math.PI * 1.5 + phase) * thick * 0.2 + offsetRatio * thick;
        pts.push([along * cos - lateral * sin, along * sin + lateral * cos]);
      }
      return pts;
    }

    const streaks = [
      { offset: 0, width: 0.82, opacity: 0.05, blur: true },
      { offset: -0.18, width: 0.55, opacity: 0.08, blur: true },
      { offset: 0.06, width: 0.4, opacity: 0.14, blur: false },
      { offset: 0.22, width: 0.2, opacity: 0.08, blur: false },
    ];
    streaks.forEach((streak, i) => {
      make(
        "path",
        {
          class: "cloud-streak",
          d: ribbonPath(centerline(streak.offset), thick * streak.width),
          fill: i === 1 ? "#f0fffb" : "#d9faf3",
          opacity: (streak.opacity * (config.opacity / 0.8)).toFixed(3),
          filter: streak.blur ? "url(#band-soften)" : undefined,
        },
        drift
      );
    });

    const puffs = make("g", {}, drift);
    for (let i = 0; i < 42; i++) {
      const t = 0.06 + rand() * 0.88;
      const along = (t - 0.5) * config.length;
      const lateral =
        Math.sin(t * Math.PI * 1.5 + phase) * thick * 0.18 + (rand() - 0.5) * thick * 0.52;
      const x = along * cos - lateral * sin;
      const y = along * sin + lateral * cos;
      const rx = config.size * (0.52 + rand() * 1.15) * (0.6 + Math.sin(Math.PI * t) * 0.6);
      const warm = config.warm && rand() > 0.82;
      make(
        "ellipse",
        {
          class: "cloud-puff" + (rand() < 0.4 ? " is-lit" : ""),
          cx: f(x),
          cy: f(y),
          rx: f(rx),
          ry: f(rx * (0.42 + rand() * 0.3)),
          transform: `rotate(${(config.angle + rand() * 34 - 17).toFixed(0)} ${f(x)} ${f(y)})`,
          fill: warm ? "url(#cloud-puff-warm)" : "url(#cloud-puff-bright)",
          opacity: (0.18 + rand() * 0.2).toFixed(2),
        },
        puffs
      );
    }

    clouds.push({
      el: bank,
      type: "cloud",
      lon: config.lon,
      lat: config.lat,
      radius: config.length * 0.42,
      base: 0.62,
      name: config.id,
    });
  }

  // ————— cyclones —————

  const CYCLONES = [
    {
      id: "02",
      name: "Bay system",
      tagText: "BAY 02",
      tagMeta: "NW · 24H",
      tagSide: "right",
      lon: 88.35,
      lat: 16.3,
      radius: 160,
      seed: 5,
      speeds: [76, 54, 34],
    },
    {
      id: "01",
      name: "Arabian system",
      tagText: "ARABIAN 01",
      tagMeta: "NNE · 36H",
      tagSide: "left",
      lon: 66.1,
      lat: 14.0,
      radius: 108,
      seed: 19,
      speeds: [86, 62, 40],
    },
  ];

  function logSpiralPoints(r0, r1, turns, phase, direction, steps) {
    const pts = [];
    const n = steps || 140;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const r = r0 * Math.pow(r1 / r0, t);
      const angle = phase + direction * turns * Math.PI * 2 * t;
      pts.push([Math.cos(angle) * r, Math.sin(angle) * r * 0.94]);
    }
    return pts;
  }

  function buildSpiralArm(parent, config, opts) {
    const R = config.radius;
    const rand = rng(config.seed * 13 + Math.round(opts.phase * 100));
    const width = R * opts.width;
    const points = logSpiralPoints(R * opts.r0, R * opts.r1, opts.turns, opts.phase, -1, 220);

    if (opts.lineOpacity) {
      make(
        "path",
        {
          class: "spiral-fine",
          d: pointsToPath(points, false),
          "stroke-width": 0.5,
          opacity: opts.lineOpacity,
        },
        parent
      );
    }

    const layers = [
      { w: 1.5, o: opts.opacity * 0.22, blur: true },
      { w: 1.0, o: opts.opacity, blur: false },
      { w: 0.46, o: opts.opacity * 1.1, blur: false },
    ];
    layers.forEach((layer, i) => {
      make(
        "path",
        {
          class: "storm-ribbon",
          d: ribbonPath(points, width * layer.w),
          fill: i === 2 ? "#ffffff" : i === 1 ? "#f2fffc" : "#d6faf3",
          opacity: layer.o.toFixed(3),
          filter: layer.blur ? "url(#band-soften)" : undefined,
        },
        parent
      );
    });

    for (let i = 0; i < (opts.wisps || 0); i++) {
      const t = 0.12 + rand() * 0.82;
      const idx = Math.round(t * (points.length - 1));
      const p = points[idx];
      const a = points[Math.max(0, idx - 1)];
      const b = points[Math.min(points.length - 1, idx + 1)];
      const tx = b[0] - a[0];
      const ty = b[1] - a[1];
      const len = Math.hypot(tx, ty) || 1;
      const nx = -ty / len;
      const ny = tx / len;
      const lateral = (rand() * 2 - 1) * width * 0.35;
      const x = p[0] + nx * lateral;
      const y = p[1] + ny * lateral;
      const size = width * (0.18 + rand() * 0.22);
      make(
        "ellipse",
        {
          class: "cloud-puff",
          cx: f(x),
          cy: f(y),
          rx: f(size),
          ry: f(size * (0.42 + rand() * 0.24)),
          transform: `rotate(${((Math.atan2(ty, tx) * 180) / Math.PI + (rand() * 50 - 25)).toFixed(0)} ${f(x)} ${f(y)})`,
          fill: "url(#cloud-puff-bright)",
          opacity: (0.16 + rand() * 0.14).toFixed(2),
        },
        parent
      );
    }

    for (let i = 0; i < (opts.motes || 0); i++) {
      const t = 0.25 + rand() * 0.75;
      const idx = Math.round(t * (points.length - 1));
      const p = points[idx];
      make(
        "circle",
        {
          class: "storm-mote",
          cx: f(p[0] + (rand() - 0.5) * 20),
          cy: f(p[1] + (rand() - 0.5) * 20),
          r: (0.4 + rand() * 1.1).toFixed(2),
          style: `--d:${(-rand() * 6).toFixed(1)}s`,
        },
        parent
      );
    }
  }

  function buildCyclone(config) {
    const R = config.radius;
    const rand = rng(config.seed * 37 + 11);
    const root = make("g", { class: "cyclone" }, cycloneLayer);

    const breathe = make("g", {}, root);
    addScalePulse(breathe, "1;1.014;1", 12 + config.seed * 0.2);

    const arms = make("g", { class: "storm-clouds" }, breathe);
    addRotate(arms, 0, -360, config.speeds[0], 0);
    buildSpiralArm(arms, config, {
      phase: 0.15,
      r0: 0.26,
      r1: 1.02,
      turns: 1.06,
      width: 0.24,
      opacity: 0.5,
      wisps: 18,
      lineOpacity: 0.12,
      motes: 8,
    });
    buildSpiralArm(arms, config, {
      phase: Math.PI + 0.15,
      r0: 0.26,
      r1: 0.98,
      turns: 1.02,
      width: 0.2,
      opacity: 0.45,
      wisps: 14,
      lineOpacity: 0.1,
      motes: 5,
    });
    buildSpiralArm(arms, config, {
      phase: 2.4,
      r0: 0.2,
      r1: 0.46,
      turns: 0.42,
      width: 0.1,
      opacity: 0.36,
      wisps: 5,
      lineOpacity: 0.14,
      motes: 2,
    });

    const outer = make("g", { class: "storm-clouds" }, breathe);
    addRotate(outer, 0, -360, config.speeds[1], -3);
    buildSpiralArm(outer, config, {
      phase: 3.5,
      r0: 0.66,
      r1: 1.36,
      turns: 0.52,
      width: 0.13,
      opacity: 0.22,
      wisps: 12,
      lineOpacity: 0.08,
      motes: 4,
    });

    const overcast = make("g", { class: "storm-clouds" }, breathe);
    addRotate(overcast, 0, -360, 64, 0);
    [0.245, 0.3].forEach((ratio, i) => {
      make(
        "circle",
        {
          cx: 0,
          cy: 0,
          r: f(R * ratio),
          fill: "none",
          stroke: "rgba(223, 251, 245, 0.55)",
          "stroke-width": f(R * (0.085 - i * 0.012)),
          opacity: (0.09 - i * 0.02).toFixed(3),
          filter: "url(#band-soften)",
        },
        overcast
      );
    });

    const eyewall = make("g", { class: "storm-clouds" }, breathe);
    addRotate(eyewall, 0, -360, 26, 0);
    make(
      "circle",
      {
        cx: 0,
        cy: 0,
        r: f(R * 0.198),
        fill: "none",
        stroke: "rgba(244, 255, 252, 0.8)",
        "stroke-width": f(R * 0.055),
        opacity: 0.7,
      },
      eyewall
    );
    make(
      "circle",
      {
        cx: 0,
        cy: 0,
        r: f(R * 0.205),
        fill: "none",
        stroke: "#ffffff",
        "stroke-width": f(R * 0.028),
        opacity: 0.36,
        "stroke-dasharray": `${f(R * 0.17)} ${f(R * 0.09)}`,
      },
      eyewall
    );

    const eye = make("g", {}, breathe);
    make("circle", { cx: 0, cy: 0, r: f(R * 0.19), fill: "rgba(207, 248, 241, 0.06)" }, eye);
    make("circle", { cx: 0, cy: 0, r: f(R * 0.138), fill: "url(#storm-eye)" }, eye);
    const eyeRing = make(
      "circle",
      {
        cx: 0,
        cy: 0,
        r: f(R * 0.148),
        fill: "none",
        stroke: "rgba(231, 255, 249, 0.7)",
        "stroke-width": 0.9,
        "stroke-dasharray": "2 4",
      },
      eye
    );
    addRotate(eyeRing, 0, 360, 28, 0);
    make(
      "circle",
      {
        cx: 0,
        cy: 0,
        r: f(R * 0.158),
        fill: "none",
        stroke: "rgba(214, 250, 242, 0.15)",
        "stroke-width": 2.2,
        filter: "url(#weather-glow)",
      },
      eye
    );
    const core = make(
      "circle",
      { class: "storm-core", cx: 0, cy: 0, r: R > 150 ? 2 : 1.5 },
      eye
    );
    if (!reduceMotion) {
      make(
        "animate",
        {
          attributeName: "r",
          values: `${R > 150 ? 1.5 : 1.2};${R > 150 ? 2.4 : 1.8};${R > 150 ? 1.5 : 1.2}`,
          dur: "4.4s",
          repeatCount: "indefinite",
        },
        core
      );
    }

    make(
      "circle",
      {
        cx: 0,
        cy: 0,
        r: f(R * 0.52),
        class: "storm-reticle",
        "stroke-dasharray": "2 9",
      },
      breathe
    );
    [0, 90, 180, 270].forEach((deg) => {
      const a = (deg * Math.PI) / 180;
      make(
        "line",
        {
          x1: f(Math.cos(a) * R * 0.99),
          y1: f(Math.sin(a) * R * 0.99),
          x2: f(Math.cos(a) * R * 1.045),
          y2: f(Math.sin(a) * R * 1.045),
          stroke: "rgba(213, 248, 240, 0.3)",
          "stroke-width": 0.7,
        },
        breathe
      );
    });

    const tag = makeTag(config.tagText, config.tagMeta);
    tag.side = config.tagSide;
    tag.type = "cyclone";

    cyclones.push({
      el: root,
      type: "cyclone",
      lon: config.lon,
      lat: config.lat,
      radius: config.radius,
      base: 0.6,
      tag,
      name: config.name,
      tagText: config.tagText,
    });
  }

  // ————— active flood markers —————

  const FLOOD_MARKERS = [
    {
      name: "Assam flood watch",
      tagText: "FLOOD · ASSAM",
      tagMeta: "WATCH",
      lon: 92.0,
      lat: 26.3,
      seed: 3,
    },
    {
      name: "Bengal delta flood watch",
      tagText: "FLOOD · BENGAL",
      tagMeta: "WATCH",
      lon: 88.95,
      lat: 22.55,
      seed: 9,
    },
    {
      name: "Kerala flood watch",
      tagText: "FLOOD · KERALA",
      tagMeta: "WATCH",
      lon: 76.55,
      lat: 9.9,
      seed: 15,
    },
  ];

  function buildFloodMarker(config) {
    const root = make("g", { class: "flood-marker" }, floodMarkerLayer);

    make(
      "ellipse",
      {
        cx: 0,
        cy: 0,
        rx: 34,
        ry: 26,
        fill: "url(#flood-marker-glow)",
        opacity: 0.6,
      },
      root
    );

    for (let i = 0; i < 2; i++) {
      const ring = make(
        "circle",
        {
          class: "flood-active-ring",
          cx: 0,
          cy: 0,
          r: 4.5,
          opacity: 0.55,
        },
        root
      );
      if (!reduceMotion) {
        make(
          "animate",
          {
            attributeName: "r",
            values: "4.5;30",
            dur: "5.4s",
            begin: `${i * 2.7}s`,
            repeatCount: "indefinite",
          },
          ring
        );
        make(
          "animate",
          {
            attributeName: "opacity",
            values: "0.6;0",
            dur: "5.4s",
            begin: `${i * 2.7}s`,
            repeatCount: "indefinite",
          },
          ring
        );
      }
    }

    make(
      "circle",
      {
        cx: 0,
        cy: 0,
        r: 5.2,
        fill: "none",
        stroke: "rgba(250, 210, 150, 0.5)",
        "stroke-width": 0.8,
      },
      root
    );
    make(
      "path",
      {
        class: "flood-active-core",
        d: "M0 -5.4C2.5 -2.4 4.1 -0.4 4.1 1.9A4.1 4.1 0 0 1 -4.1 1.9C-4.1 -0.4 -2.5 -2.4 0 -5.4Z",
      },
      root
    );
    make("circle", { class: "flood-active-drop", cx: 0, cy: -0.1, r: 0.9 }, root);

    const tag = makeTag(config.tagText, config.tagMeta, "is-flood");
    tag.type = "flood";

    floodMarkers.push({
      el: root,
      type: "flood",
      lon: config.lon,
      lat: config.lat,
      radius: 0,
      base: 1,
      tag,
      name: config.name,
      tagText: config.tagText,
    });
  }

  // ————— build —————

  CLOUD_BANKS.forEach(buildCloudBank);
  CYCLONES.forEach(buildCyclone);
  FLOOD_MARKERS.forEach(buildFloodMarker);

  // ————— placement —————

  const baseZoom = 4.25;
  let placeRaf = null;

  function scaleFor(item, z) {
    const relative = Math.pow(2, z - baseZoom);
    if (item.type === "flood") return 1.16;
    if (item.type === "cyclone") return clamp(item.base * relative, 0.32, 1.8);
    if (item.type === "cloud") return clamp(item.base * relative, 0.42, 1.0);
    return clamp(item.base * relative, 0.42, 1.5);
  }

  function place() {
    const z = map.getZoom();
    const width = map.getContainer().clientWidth;
    const height = map.getContainer().clientHeight;

    function placeGroup(item) {
      const p = map.project([item.lon, item.lat]);
      const s = scaleFor(item, z);
      item.currentScale = s;
      const margin = item.type === "cyclone" ? item.radius * s + 60 : 80;
      const visible =
        p.x > -margin && p.x < width + margin && p.y > -margin && p.y < height + margin;
      item.el.style.display = visible ? "" : "none";
      if (!visible) {
        if (item.tag) {
          item.tag.visible = false;
          item.tag.el.style.opacity = "0";
        }
        return;
      }
      item.el.setAttribute("transform", `translate(${f(p.x)} ${f(p.y)}) scale(${s.toFixed(3)})`);

      if (item.type === "cyclone") {
        const fade = z > baseZoom + 3.2 ? 0.55 : z > baseZoom + 1.8 ? 0.8 : 1;
        item.el.style.opacity = String(fade);
      } else if (item.type === "cloud") {
        item.el.style.opacity = String(
          clamp(0.95 - Math.max(0, z - (baseZoom + 0.5)) * 0.55, 0.12, 0.95)
        );
      }

      if (item.tag) {
        const showTag =
          item.type === "cyclone"
            ? enabled.cyclones
            : enabled.floods && z >= Math.max(baseZoom - 0.1, 4.15);
        const side = item.tag.side === "left" ? -1 : 1;
        const offset = item.type === "cyclone" ? item.radius * s * 0.92 : 0;
        const rawY = p.y - (item.type === "cyclone" ? item.radius * s * 0.72 : 24);
        const tagW = item.tag.el.offsetWidth || 90;
        const tagH = item.tag.el.offsetHeight || 22;
        const railEl = document.querySelector(".layer-rail");
        const isMobile = width <= 760;
        const railVisible =
          !isMobile && railEl && getComputedStyle(railEl).display !== "none";
        const railRect = railVisible ? railEl.getBoundingClientRect() : null;
        const rightLimit = railRect && railRect.width ? railRect.left - 26 : width - 12;
        const leftLimit = 12;
        const minX = leftLimit + tagW / 2;
        const maxX = Math.max(minX, rightLimit - tagW / 2);
        let rawX = p.x + side * offset;
        let tx = clamp(rawX, minX, maxX);
        if (item.type === "cyclone" && Math.abs(tx - rawX) > 36) {
          const altX = p.x - side * offset;
          const altTx = clamp(altX, minX, maxX);
          if (Math.abs(altTx - altX) < Math.abs(tx - rawX)) {
            tx = altTx;
          }
        }
        const ty = clamp(rawY, tagH + 78, height - (isMobile ? 148 : 84));
        item.tag.el.style.transform = `translate(${f(tx)}px, ${f(ty)}px) translate(-50%, -100%)`;
        const offscreen =
          p.x < -12 || p.x > width + 12 || p.y < -12 || p.y > height + 12;
        item.tag.el.style.opacity = showTag && !offscreen
          ? item.type === "cyclone"
            ? "0.92"
            : "0.78"
          : "0";
        item.tag.visible = showTag && !offscreen;
      }
    }

    cyclones.forEach(placeGroup);
    clouds.forEach(placeGroup);
    floodMarkers.forEach(placeGroup);
  }

  function schedulePlace() {
    if (placeRaf) return;
    placeRaf = requestAnimationFrame(() => {
      placeRaf = null;
      place();
    });
  }

  map.on("move", schedulePlace);
  map.on("resize", schedulePlace);

  // ————— hover probe —————

  M.setWeatherProbe(({ point }) => {
    if (!enabled.cyclones && !enabled.floods) return null;
    let best = null;
    let bestDist = Infinity;
    const z = map.getZoom();

    if (enabled.cyclones) {
      cyclones.forEach((item) => {
        if (item.el.style.display === "none") return;
        const p = map.project([item.lon, item.lat]);
        const radius = Math.min(150, Math.max(50, item.radius * (item.currentScale || item.base) * 0.92));
        const dist = Math.hypot(point.x - p.x, point.y - p.y);
        if (dist < radius && dist < bestDist) {
          bestDist = dist;
          best = {
            name: item.name,
            tag: "Cyclone · active",
            lat: item.lat,
            lon: item.lon,
            kind: "cyclone",
            zoom: z,
          };
        }
      });
    }

    if (enabled.floods) {
      floodMarkers.forEach((item) => {
        const p = map.project([item.lon, item.lat]);
        const dist = Math.hypot(point.x - p.x, point.y - p.y);
        if (dist < 44 && dist < bestDist) {
          bestDist = dist;
          best = {
            name: item.name,
            tag: "Flood watch",
            lat: item.lat,
            lon: item.lon,
            kind: "flood",
            zoom: z,
          };
        }
      });
    }

    return best;
  });

  // ————— layer toggles —————

  function setMapVisibility(key, on) {
    (M.mapLayers[key] || []).forEach((id) => {
      if (map.getLayer(id)) {
        map.setLayoutProperty(id, "visibility", on ? "visible" : "none");
      }
    });
  }

  function updateRailCount() {
    if (!railCount) return;
    const count = Object.values(enabled).filter(Boolean).length;
    railCount.textContent = String(count).padStart(2, "0");
  }

  document.querySelectorAll(".layer").forEach((button) => {
    button.addEventListener("click", () => {
      const key = button.dataset.layer;
      if (!(key in enabled)) return;
      enabled[key] = !enabled[key];
      button.classList.toggle("is-on", enabled[key]);
      button.setAttribute("aria-pressed", String(enabled[key]));

      const group =
        key === "cyclones" ? cycloneLayer : key === "clouds" ? cloudLayer : floodMarkerLayer;
      group.classList.toggle("is-off", !enabled[key]);

      setMapVisibility(key, enabled[key]);
      updateRailCount();
      M.clearHover();
      schedulePlace();
    });
  });

  updateRailCount();
  M.onReady(() => {
    place();
    schedulePlace();
  });
})();
