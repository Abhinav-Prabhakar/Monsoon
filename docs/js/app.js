(function () {
  "use strict";

  const stage = document.getElementById("stage");
  const mapEl = document.getElementById("map");
  const readout = document.getElementById("readout");
  const readoutName = document.getElementById("readout-name");
  const readoutTag = document.getElementById("readout-tag");
  const readoutLat = document.getElementById("readout-lat");
  const readoutLon = document.getElementById("readout-lon");
  const cursorLat = document.getElementById("cursor-lat");
  const cursorLon = document.getElementById("cursor-lon");
  const clockEl = document.getElementById("clock");
  const dateEl = document.getElementById("date");
  const pointerGlow = document.getElementById("pointer-glow");
  const scaleBar = document.getElementById("scale-bar");
  const scaleValue = document.getElementById("scale-value");
  const zoomLevel = document.getElementById("zoom-level");
  const bearingReadout = document.getElementById("bearing-readout");
  const compassRotor = document.getElementById("compass-rotor");
  const compass = document.getElementById("compass");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (!window.maplibregl) {
    console.error("MapLibre failed to load");
    return;
  }

  const INDIA_BOUNDS = [
    [68.0, 6.6],
    [97.6, 35.6],
  ];
  const STATE_NAMES = {
    Orissa: "Odisha",
    Uttaranchal: "Uttarakhand",
    "Andaman and Nicobar": "Andaman & Nicobar",
    "Dadra and Nagar Haveli": "Dadra & Nagar Haveli",
    "Daman and Diu": "Daman & Diu",
    "Jammu and Kashmir": "Jammu & Kashmir",
  };
  const riskWord = { severe: "Severe", high: "High", moderate: "Moderate" };

  const stateDisplayName = (name) => STATE_NAMES[name] || name;
  const fmtLat = (lat) => `${Math.abs(lat).toFixed(2)}° ${lat >= 0 ? "N" : "S"}`;
  const fmtLon = (lon) => `${Math.abs(lon).toFixed(2)}° ${lon >= 0 ? "E" : "W"}`;

  function viewPadding() {
    const w = window.innerWidth;
    if (w <= 760) return { top: 100, bottom: 180, left: 24, right: 24 };
    if (w <= 1024) return { top: 100, bottom: 140, left: 60, right: 250 };
    return { top: 104, bottom: 140, left: 88, right: 318 };
  }

  function fitPadding() {
    const w = window.innerWidth;
    if (w <= 760) return { top: 100, bottom: 180, left: 24, right: 24 };
    if (w <= 1320) return { top: 20, bottom: 20, left: 60, right: 250 };
    return { top: 20, bottom: 20, left: 20, right: 20 };
  }

  // ————— data —————

  const DATA_FILES = {
    india: "./data/india.geojson",
    states: "./data/states.geojson",
    rivers: "./data/rivers.geojson",
    cities: "./data/cities.geojson",
    flood: "./data/flood-zones.geojson",
    floodRivers: "./data/flood-rivers.geojson",
    surge: "./data/surge-zones.geojson",
    hazardLabels: "./data/hazard-labels.geojson",
    stateLabels: "./data/state-labels.geojson",
    neighborLabels: "./data/neighbor-labels.geojson",
    waterLabels: "./data/water-labels.geojson",
    cones: "./data/cyclone-cones.geojson",
    tracks: "./data/cyclone-tracks.geojson",
    systems: "./data/cyclone-systems.geojson",
    landfalls: "./data/cyclone-landfalls.geojson",
    forecastPoints: "./data/cyclone-forecast-points.geojson",
  };

  const DATA = {};
  const EMPTY = { type: "FeatureCollection", features: [] };
  Object.entries(DATA_FILES).forEach(([key, url]) => {
    DATA[key] = fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error(`${url} ${r.status}`);
        return r.json();
      })
      .catch((err) => {
        console.warn("[monsoon] data unavailable", url, err.message);
        return EMPTY;
      });
  });

  // ————— map —————

  const map = new maplibregl.Map({
    container: mapEl,
    style: "./data/style.json",
    bounds: INDIA_BOUNDS,
    fitBoundsOptions: { padding: fitPadding(), maxZoom: 5.4 },
    minZoom: 2.7,
    maxZoom: 12.8,
    dragRotate: true,
    pitchWithRotate: false,
    touchPitch: false,
    renderWorldCopies: false,
    attributionControl: false,
    antialias: true,
    fadeDuration: 180,
  });

  if (map.touchZoomRotate) map.touchZoomRotate.disableRotation();
  if (map.keyboard) map.keyboard.disableRotation();

  let ready = false;
  let readyFns = [];
  const M = (window.MONSOON = {
    map,
    stage,
    mapLayers: {
      cyclones: [
        "cone-fill",
        "cone-line",
        "history-line",
        "history-labels",
        "active-glow",
        "active-line",
        "forecast-dots",
        "landfall-glow",
        "landfall-dots",
      ],
      floods: [
        "flood-glow",
        "flood-hatch",
        "flood-bloom",
        "flood-line",
        "flood-pulse",
        "flood-river-glow",
        "flood-river",
        "flood-river-lit",
        "surge-glow",
        "surge-hatch",
        "surge-fill",
        "surge-line",
        "hazard-labels",
        "hazard-labels-minor",
      ],
      clouds: [],
    },
    onReady(fn) {
      if (ready) fn();
      else readyFns.push(fn);
    },
    refreshHover: () => refreshReadout(),
    clearHover: () => clearAllHover(),
    setWeatherProbe(fn) {
      weatherProbeFn = fn;
      refreshReadout();
    },
  });

  let weatherProbeFn = null;
  let weatherHover = null;
  let featureHover = null;
  let featureState = null;
  let pointerLngLat = { lng: 79.2, lat: 22.2 };
  let hoverSourceKey = "";

  function updateReadout() {
    const active = weatherHover || featureHover;
    if (active) {
      readoutName.textContent = active.name;
      readoutTag.textContent = active.tag || "Hazard";
      readoutLat.textContent = fmtLat(active.lat);
      readoutLon.textContent = fmtLon(active.lon);
      readout.dataset.kind = active.kind || "state";
    } else {
      readoutName.textContent = "India";
      readoutTag.textContent = "Observatory";
      readoutLat.textContent = fmtLat(pointerLngLat.lat);
      readoutLon.textContent = fmtLon(pointerLngLat.lng);
      readout.dataset.kind = "idle";
    }
  }

  function refreshReadout() {
    updateReadout();
    const active = weatherHover || featureHover;
    map.getCanvas().style.cursor = active ? "pointer" : "crosshair";
  }

  function clearFeatureState() {
    if (featureState) {
      try {
        map.setFeatureState(
          { source: featureState.source, id: featureState.id },
          { hover: false }
        );
      } catch (err) {
        /* source may be hidden */
      }
    }
    featureState = null;
  }

  function clearAllHover() {
    clearFeatureState();
    featureHover = null;
    weatherHover = null;
    refreshReadout();
  }

  function featureBounds(f) {
    let b = f.properties ? f.properties.bounds : null;
    if (typeof b === "string") {
      try {
        b = JSON.parse(b);
      } catch (err) {
        b = null;
      }
    }
    if (
      Array.isArray(b) &&
      b.length >= 4 &&
      b.slice(0, 4).every((n) => Number.isFinite(Number(n)))
    ) {
      return b.slice(0, 4).map(Number);
    }
    if (!f.geometry) return null;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    const walk = (coords) => {
      if (!Array.isArray(coords)) return;
      if (typeof coords[0] === "number" && typeof coords[1] === "number") {
        minX = Math.min(minX, coords[0]);
        maxX = Math.max(maxX, coords[0]);
        minY = Math.min(minY, coords[1]);
        maxY = Math.max(maxY, coords[1]);
        return;
      }
      coords.forEach(walk);
    };
    walk(f.geometry.coordinates);
    if (!Number.isFinite(minX)) return null;
    return [minX, minY, maxX, maxY];
  }

  function featureAt(point) {
    const ids = ["flood-glow", "surge-fill", "states-fill"].filter(
      (id) => map.getLayer(id) && map.getLayoutProperty(id, "visibility") !== "none"
    );
    if (!ids.length) return null;
    const features = map.queryRenderedFeatures(point, { layers: ids });
    if (!features.length) return null;
    const f = features.find((item) => item.properties && item.properties.name) || features[0];
    if (!f || !f.properties) return null;
    if (f.source === "flood" || f.source === "surge") {
      const p = f.properties;
      return {
        source: f.source,
        id: f.id,
        kind: "flood",
        name: p.name,
        tag: `${riskWord[p.risk] || "Flood"} ${p.kind === "surge" ? "surge coast" : "flood belt"}`,
        lat: Number(p.cy),
        lon: Number(p.cx),
        bounds: featureBounds(f),
      };
    }
    if (f.source === "states") {
      return {
        source: f.source,
        id: f.id,
        kind: "state",
        name: stateDisplayName(f.properties.NAME_1 || f.properties.name || "India"),
        tag: "State",
        lat: pointerLngLat.lat,
        lon: pointerLngLat.lng,
      };
    }
    return null;
  }

  let pointerRaf = null;
  let lastMove = null;

  function processPointer() {
    pointerRaf = null;
    if (!lastMove) return;
    const point = lastMove.point;
    const weather =
      typeof weatherProbeFn === "function"
        ? weatherProbeFn({ point, lngLat: lastMove.lngLat })
        : null;

    if (weather) {
      clearFeatureState();
      hoverSourceKey = "";
      featureHover = null;
      weatherHover = weather;
      refreshReadout();
      return;
    }
    weatherHover = null;

    const hit = featureAt(point);

    if (hit) {
      const key = `${hit.source}:${hit.id}`;
      if (key !== hoverSourceKey) {
        clearFeatureState();
        featureState = { source: hit.source, id: hit.id };
        hoverSourceKey = key;
        try {
          map.setFeatureState({ source: hit.source, id: hit.id }, { hover: true });
        } catch (err) {
          /* ignore */
        }
      }
      featureHover = hit;
    } else {
      clearFeatureState();
      hoverSourceKey = "";
      featureHover = null;
    }
    refreshReadout();
  }

  map.on("mousemove", (event) => {
    pointerLngLat = { lng: event.lngLat.lng, lat: event.lngLat.lat };
    cursorLat.textContent = fmtLat(pointerLngLat.lat);
    cursorLon.textContent = fmtLon(pointerLngLat.lng);
    stage.classList.add("has-pointer");
    lastMove = event;
    if (!pointerRaf) pointerRaf = requestAnimationFrame(processPointer);
  });

  map.on("mouseout", () => {
    stage.classList.remove("has-pointer");
    clearAllHover();
  });

  map.on("dragstart", () => clearAllHover());

  map.on("click", (event) => {
    const hit = featureAt(event.point);
    if (!hit || !hit.bounds) return;
    featureHover = hit;
    refreshReadout();
    map.fitBounds(
      [
        [hit.bounds[0], hit.bounds[1]],
        [hit.bounds[2], hit.bounds[3]],
      ],
      {
        padding: viewPadding(),
        maxZoom: 7.4,
        duration: reduceMotion ? 0 : 1500,
        essential: true,
      }
    );
  });

  // ————— layers —————

  function addPatterns() {
    const size = 24;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");

    ctx.clearRect(0, 0, size, size);
    ctx.strokeStyle = "rgba(255, 208, 150, 0.55)";
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    for (let k = -size; k <= size; k += 8) {
      ctx.moveTo(k, 0);
      ctx.lineTo(k + size, size);
    }
    ctx.stroke();
    map.addImage("flood-hatch", ctx.getImageData(0, 0, size, size));

    const dots = document.createElement("canvas");
    dots.width = 16;
    dots.height = 16;
    const dctx = dots.getContext("2d");
    dctx.clearRect(0, 0, 16, 16);
    dctx.fillStyle = "rgba(255, 164, 104, 0.7)";
    [
      [4, 4],
      [12, 10],
    ].forEach(([x, y]) => {
      dctx.beginPath();
      dctx.arc(x, y, 0.8, 0, Math.PI * 2);
      dctx.fill();
    });
    map.addImage("surge-hatch", dctx.getImageData(0, 0, 16, 16));
  }

  function addSources() {
    map.addSource("india", { type: "geojson", data: DATA.india.value });
    map.addSource("states", {
      type: "geojson",
      data: DATA.states.value,
      promoteId: "NAME_1",
    });
    map.addSource("rivers", { type: "geojson", data: DATA.rivers.value });
    map.addSource("cities", { type: "geojson", data: DATA.cities.value });
    map.addSource("flood", {
      type: "geojson",
      data: DATA.flood.value,
      promoteId: "name",
    });
    map.addSource("flood-rivers", { type: "geojson", data: DATA.floodRivers.value });
    map.addSource("surge", {
      type: "geojson",
      data: DATA.surge.value,
      promoteId: "name",
    });
    map.addSource("hazard-labels", { type: "geojson", data: DATA.hazardLabels.value });
    map.addSource("state-labels", { type: "geojson", data: DATA.stateLabels.value });
    map.addSource("neighbor-labels", { type: "geojson", data: DATA.neighborLabels.value });
    map.addSource("water-labels", { type: "geojson", data: DATA.waterLabels.value });
    map.addSource("cones", { type: "geojson", data: DATA.cones.value });
    map.addSource("tracks", { type: "geojson", data: DATA.tracks.value });
    map.addSource("systems", { type: "geojson", data: DATA.systems.value });
    map.addSource("landfalls", { type: "geojson", data: DATA.landfalls.value });
    map.addSource("forecast-points", { type: "geojson", data: DATA.forecastPoints.value });
  }

  function addMapLayers() {
    const firstPlace = map.getStyle().layers.find((l) => l.id === "place_other");
    const before = firstPlace ? firstPlace.id : undefined;

    map.addLayer(
      {
        id: "india-fill",
        type: "fill",
        source: "india",
        paint: {
          "fill-color": "#0d403a",
          "fill-opacity": 0.36,
        },
      },
      before
    );

    map.addLayer(
      {
        id: "india-glow",
        type: "line",
        source: "india",
        paint: {
          "line-color": "#67e7d3",
          "line-width": ["interpolate", ["linear"], ["zoom"], 3, 3.4, 7, 5.5, 11, 9],
          "line-blur": 8,
          "line-opacity": 0.42,
        },
      },
      before
    );

    map.addLayer(
      {
        id: "india-coast",
        type: "line",
        source: "india",
        paint: {
          "line-color": "rgba(208, 255, 248, 0.86)",
          "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.9, 7, 1.35, 11, 1.8],
          "line-opacity": 0.95,
        },
      },
      before
    );

    map.addLayer(
      {
        id: "states-fill",
        type: "fill",
        source: "states",
        paint: {
          "fill-color": "#9cebdd",
          "fill-opacity": [
            "case",
            ["boolean", ["feature-state", "hover"], false],
            0.12,
            0.026,
          ],
        },
      },
      before
    );

    map.addLayer(
      {
        id: "states-line",
        type: "line",
        source: "states",
        paint: {
          "line-color": "rgba(150, 232, 220, 0.34)",
          "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.55, 7, 0.9, 11, 1.2],
          "line-opacity": 0.95,
        },
      },
      before
    );

    map.addLayer(
      {
        id: "states-hover-line",
        type: "line",
        source: "states",
        paint: {
          "line-color": "rgba(198, 251, 240, 0.9)",
          "line-width": 1.25,
          "line-opacity": [
            "case",
            ["boolean", ["feature-state", "hover"], false],
            0.75,
            0,
          ],
        },
      },
      before
    );

    map.addLayer(
      {
        id: "rivers-glow",
        type: "line",
        source: "rivers",
        paint: {
          "line-color": "rgba(120, 230, 215, 0.2)",
          "line-width": 2.6,
          "line-blur": 3,
          "line-opacity": 0.55,
        },
      },
      before
    );

    map.addLayer(
      {
        id: "rivers-line",
        type: "line",
        source: "rivers",
        paint: {
          "line-color": "rgba(161, 238, 225, 0.42)",
          "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.45, 7, 0.9, 11, 1.4],
          "line-opacity": 0.85,
        },
      },
      before
    );

    // Surge belt sits beneath the riverine flood belts.
    map.addLayer(
      {
        id: "surge-fill",
        type: "fill",
        source: "surge",
        paint: {
          "fill-color": "#ff9a5c",
          "fill-opacity": [
            "case",
            ["boolean", ["feature-state", "hover"], false],
            0.16,
            ["match", ["get", "risk"], "severe", 0.05, "high", 0.04, 0.025],
          ],
        },
      },
      before
    );

    map.addLayer(
      {
        id: "surge-hatch",
        type: "fill",
        source: "surge",
        paint: {
          "fill-pattern": "surge-hatch",
          "fill-opacity": [
            "case",
            ["boolean", ["feature-state", "hover"], false],
            0.4,
            ["match", ["get", "risk"], "severe", 0.22, "high", 0.17, 0.11],
          ],
        },
      },
      before
    );

    map.addLayer(
      {
        id: "surge-glow",
        type: "line",
        source: "surge",
        paint: {
          "line-color": "#f4a86e",
          "line-width": 5,
          "line-blur": 6,
          "line-opacity": 0.13,
        },
      },
      before
    );

    map.addLayer(
      {
        id: "surge-line",
        type: "line",
        source: "surge",
        paint: {
          "line-color": "rgba(249, 186, 128, 0.8)",
          "line-width": 0.9,
          "line-dasharray": [1.5, 2.2],
          "line-opacity": 0.45,
        },
      },
      before
    );

    const floodOpacity = [
      "match",
      ["get", "risk"],
      "severe",
      0.045,
      "high",
      0.032,
      "moderate",
      0.02,
      0.02,
    ];

    map.addLayer(
      {
        id: "flood-glow",
        type: "fill",
        source: "flood",
        paint: {
          "fill-color": "#ff9f66",
          "fill-opacity": [
            "case",
            ["boolean", ["feature-state", "hover"], false],
            0.2,
            floodOpacity,
          ],
        },
      },
      before
    );

    map.addLayer(
      {
        id: "flood-hatch",
        type: "fill",
        source: "flood",
        paint: {
          "fill-pattern": "flood-hatch",
          "fill-opacity": [
            "case",
            ["boolean", ["feature-state", "hover"], false],
            0.35,
            ["match", ["get", "risk"], "severe", 0.06, "high", 0.045, 0.03],
          ],
        },
      },
      before
    );

    map.addLayer(
      {
        id: "flood-bloom",
        type: "line",
        source: "flood",
        paint: {
          "line-color": "#ff9f66",
          "line-width": 5.5,
          "line-blur": 8,
          "line-opacity": [
            "match",
            ["get", "risk"],
            "severe",
            0.04,
            "high",
            0.025,
            0.015,
          ],
        },
      },
      before
    );

    map.addLayer(
      {
        id: "flood-line",
        type: "line",
        source: "flood",
        paint: {
          "line-color": "rgba(255, 201, 154, 0.9)",
          "line-width": [
            "match",
            ["get", "risk"],
            "severe",
            0.95,
            "high",
            0.75,
            0.5,
          ],
          "line-opacity": [
            "match",
            ["get", "risk"],
            "severe",
            0.36,
            "high",
            0.26,
            0.14,
          ],
          "line-dasharray": [1.6, 4.2],
        },
      },
      before
    );

    map.addLayer(
      {
        id: "flood-pulse",
        type: "fill",
        source: "flood",
        filter: ["==", ["get", "risk"], "severe"],
        paint: {
          "fill-color": "#ffd39a",
          "fill-opacity": 0.025,
        },
      },
      before
    );

    const riverWidth = (severe, high, moderate) => [
      "match",
      ["get", "risk"],
      "severe",
      severe,
      "high",
      high,
      moderate,
    ];

    map.addLayer(
      {
        id: "flood-river-glow",
        type: "line",
        source: "flood-rivers",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#ff8b4c",
          "line-width": [
            "interpolate",
            ["linear"],
            ["zoom"],
            3,
            riverWidth(4.6, 3.7, 2.8),
            6,
            riverWidth(7.5, 6, 4.5),
            9,
            riverWidth(11.6, 9.3, 7),
            12,
            riverWidth(16.5, 13.2, 9.9),
          ],
          "line-blur": 7,
          "line-opacity": [
            "match",
            ["get", "risk"],
            "severe",
            0.2,
            "high",
            0.14,
            0.08,
          ],
        },
      },
      before
    );

    map.addLayer(
      {
        id: "flood-river",
        type: "line",
        source: "flood-rivers",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#ffc08a",
          "line-width": [
            "interpolate",
            ["linear"],
            ["zoom"],
            3,
            riverWidth(0.99, 0.78, 0.56),
            6,
            riverWidth(1.6, 1.25, 0.9),
            9,
            riverWidth(2.48, 1.94, 1.4),
            12,
            riverWidth(3.52, 2.75, 1.98),
          ],
          "line-opacity": [
            "match",
            ["get", "risk"],
            "severe",
            0.82,
            "high",
            0.68,
            0.45,
          ],
        },
      },
      before
    );

    map.addLayer(
      {
        id: "flood-river-lit",
        type: "line",
        source: "flood-rivers",
        filter: ["==", ["get", "risk"], "severe"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#ffe0b8",
          "line-width": [
            "interpolate",
            ["linear"],
            ["zoom"],
            3,
            0.34,
            6,
            0.55,
            9,
            0.85,
            12,
            1.2,
          ],
          "line-opacity": 0.55,
          "line-blur": 0.3,
        },
      },
      before
    );

    map.addLayer(
      {
        id: "cone-fill",
        type: "fill",
        source: "cones",
        paint: {
          "fill-color": "#f0bd7c",
          "fill-opacity": 0.07,
        },
      },
      before
    );

    map.addLayer(
      {
        id: "cone-line",
        type: "line",
        source: "cones",
        paint: {
          "line-color": "rgba(240, 189, 124, 0.42)",
          "line-width": 0.9,
          "line-dasharray": [2, 4],
          "line-opacity": 0.7,
        },
      },
      before
    );

    map.addLayer(
      {
        id: "history-line",
        type: "line",
        source: "tracks",
        filter: ["!", ["has", "active"]],
        paint: {
          "line-color": "rgba(156, 235, 221, 0.3)",
          "line-width": 0.9,
          "line-dasharray": [1, 4],
          "line-opacity": 0.7,
        },
      },
      before
    );

    map.addLayer(
      {
        id: "active-glow",
        type: "line",
        source: "tracks",
        filter: ["==", ["get", "active"], true],
        paint: {
          "line-color": "#f0bd7c",
          "line-width": 7,
          "line-blur": 6,
          "line-opacity": 0.14,
        },
      },
      before
    );

    map.addLayer(
      {
        id: "active-line",
        type: "line",
        source: "tracks",
        filter: ["==", ["get", "active"], true],
        paint: {
          "line-color": "#f8d9a8",
          "line-width": 1.35,
          "line-dasharray": [3, 3],
          "line-opacity": 0.8,
        },
      },
      before
    );

    map.addLayer(
      {
        id: "forecast-dots",
        type: "circle",
        source: "forecast-points",
        paint: {
          "circle-radius": 2.1,
          "circle-color": "#ffe4bb",
          "circle-stroke-color": "rgba(4, 16, 17, 0.9)",
          "circle-stroke-width": 0.8,
          "circle-opacity": 0.85,
        },
      },
      before
    );

    map.addLayer(
      {
        id: "landfall-glow",
        type: "circle",
        source: "landfalls",
        paint: {
          "circle-radius": 10,
          "circle-color": "#f0bd7c",
          "circle-opacity": 0.16,
          "circle-blur": 1,
        },
      },
      before
    );

    map.addLayer(
      {
        id: "landfall-dots",
        type: "circle",
        source: "landfalls",
        paint: {
          "circle-radius": 2.6,
          "circle-color": "#f7d8a9",
          "circle-stroke-color": "rgba(4, 16, 17, 0.9)",
          "circle-stroke-width": 1,
        },
      },
      before
    );

    map.addLayer(
      {
        id: "city-dots",
        type: "circle",
        source: "cities",
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 3, 1.6, 8, 2.6],
          "circle-color": [
            "case",
            ["boolean", ["get", "capital"], false],
            "#f0bd7c",
            "rgba(218, 250, 243, 0.85)",
          ],
          "circle-stroke-color": "rgba(4, 16, 17, 0.8)",
          "circle-stroke-width": 0.8,
        },
      },
      before
    );

    // Labels above the basemap cartography.
    map.addLayer({
      id: "neighbor-labels",
      type: "symbol",
      source: "neighbor-labels",
      minzoom: 2.8,
      layout: {
        "text-field": ["get", "name"],
        "text-font": ["Noto Sans Regular"],
        "text-size": 8.5,
        "text-letter-spacing": 0.28,
        "text-transform": "uppercase",
        "text-padding": 6,
        "text-optional": true,
      },
      paint: {
        "text-color": "rgba(177, 219, 211, 0.34)",
        "text-halo-color": "rgba(3, 14, 15, 0.9)",
        "text-halo-width": 1,
      },
    });

    map.addLayer({
      id: "water-labels",
      type: "symbol",
      source: "water-labels",
      minzoom: 2.8,
      maxzoom: 7.4,
      layout: {
        "text-field": ["get", "name"],
        "text-font": ["Noto Sans Italic"],
        "text-size": 9,
        "text-letter-spacing": 0.3,
        "text-transform": "uppercase",
        "text-padding": 8,
        "text-optional": true,
      },
      paint: {
        "text-color": "rgba(150, 214, 209, 0.62)",
        "text-halo-color": "rgba(3, 14, 15, 0.55)",
        "text-halo-width": 1,
        "text-opacity": ["get", "weight"],
      },
    });

    map.addLayer({
      id: "state-labels",
      type: "symbol",
      source: "state-labels",
      minzoom: 3.75,
      layout: {
        "text-field": ["get", "name"],
        "text-font": ["Noto Sans Regular"],
        "text-size": ["interpolate", ["linear"], ["zoom"], 3.9, 8, 6, 9.5, 9, 11],
        "text-letter-spacing": 0.22,
        "text-transform": "uppercase",
        "text-padding": 5,
        "text-max-width": 8,
        "text-optional": true,
      },
      paint: {
        "text-color": "rgba(168, 226, 216, 0.38)",
        "text-halo-color": "rgba(3, 14, 15, 0.92)",
        "text-halo-width": 1.1,
      },
    });

    map.addLayer({
      id: "city-labels-major",
      type: "symbol",
      source: "cities",
      filter: ["==", ["get", "major"], true],
      minzoom: 3.1,
      layout: {
        "text-field": ["get", "name"],
        "text-font": ["Noto Sans Regular"],
        "text-size": ["interpolate", ["linear"], ["zoom"], 3.1, 8.5, 7, 10.5],
        "text-letter-spacing": 0.16,
        "text-transform": "uppercase",
        "text-anchor": "left",
        "text-offset": [0.7, 0],
        "text-padding": 3,
        "text-optional": true,
      },
      paint: {
        "text-color": "rgba(217, 245, 238, 0.62)",
        "text-halo-color": "rgba(3, 14, 15, 0.9)",
        "text-halo-width": 1.1,
      },
    });

    map.addLayer({
      id: "city-labels",
      type: "symbol",
      source: "cities",
      minzoom: 4.9,
      layout: {
        "text-field": ["get", "name"],
        "text-font": ["Noto Sans Regular"],
        "text-size": ["interpolate", ["linear"], ["zoom"], 4.9, 8, 8, 10],
        "text-letter-spacing": 0.14,
        "text-transform": "uppercase",
        "text-anchor": "left",
        "text-offset": [0.7, 0],
        "text-padding": 3,
        "text-optional": true,
      },
      paint: {
        "text-color": "rgba(206, 239, 231, 0.48)",
        "text-halo-color": "rgba(3, 14, 15, 0.9)",
        "text-halo-width": 1,
      },
    });

    map.addLayer({
      id: "hazard-labels",
      type: "symbol",
      source: "hazard-labels",
      minzoom: 4.35,
      filter: ["!=", ["get", "risk"], "moderate"],
      layout: {
        "text-field": ["get", "name"],
        "text-font": ["Noto Sans Regular"],
        "text-size": ["interpolate", ["linear"], ["zoom"], 4.35, 7.2, 8, 9.6],
        "text-letter-spacing": 0.17,
        "text-transform": "uppercase",
        "text-padding": 4,
        "text-max-width": 9,
        "text-allow-overlap": false,
        "text-optional": true,
        "symbol-sort-key": [
          "match",
          ["get", "risk"],
          "severe",
          0,
          "high",
          1,
          2,
        ],
      },
      paint: {
        "text-color": [
          "match",
          ["get", "kind"],
          "surge",
          "rgba(246, 175, 120, 0.68)",
          "rgba(246, 213, 168, 0.58)",
        ],
        "text-halo-color": "rgba(3, 14, 15, 0.95)",
        "text-halo-width": 1.4,
        "text-halo-blur": 0.2,
      },
    });

    map.addLayer({
      id: "hazard-labels-minor",
      type: "symbol",
      source: "hazard-labels",
      minzoom: 5.7,
      filter: ["==", ["get", "risk"], "moderate"],
      layout: {
        "text-field": ["get", "name"],
        "text-font": ["Noto Sans Regular"],
        "text-size": ["interpolate", ["linear"], ["zoom"], 5.7, 7, 9, 8.6],
        "text-letter-spacing": 0.16,
        "text-transform": "uppercase",
        "text-padding": 4,
        "text-max-width": 9,
        "text-optional": true,
      },
      paint: {
        "text-color": "rgba(236, 202, 156, 0.38)",
        "text-halo-color": "rgba(3, 14, 15, 0.9)",
        "text-halo-width": 1.2,
        "text-halo-blur": 0.2,
      },
    });

    map.addLayer({
      id: "history-labels",
      type: "symbol",
      source: "tracks",
      filter: ["!", ["has", "active"]],
      minzoom: 4.6,
      layout: {
        "symbol-placement": "line",
        "symbol-spacing": 380,
        "text-field": ["get", "name"],
        "text-font": ["Noto Sans Regular"],
        "text-size": 7.5,
        "text-letter-spacing": 0.14,
        "text-transform": "uppercase",
        "text-rotation-alignment": "map",
        "text-pitch-alignment": "viewport",
        "text-keep-upright": true,
        "text-optional": true,
      },
      paint: {
        "text-color": "rgba(185, 235, 227, 0.42)",
        "text-halo-color": "rgba(3, 14, 15, 0.85)",
        "text-halo-width": 1,
      },
    });
  }

  // ————— instruments & clock —————

  const timeFormatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  const dateFormatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  function tickClock() {
    const now = new Date();
    clockEl.textContent = timeFormatter.format(now);
    const parts = dateFormatter.formatToParts(now);
    const get = (type) => (parts.find((p) => p.type === type) || {}).value || "";
    dateEl.textContent = `${get("weekday")} ${get("day")} ${get("month")} ${get("year")}`.toUpperCase();
  }
  tickClock();
  window.setInterval(tickClock, 1000);

  function niceScale(km) {
    const steps = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000];
    let best = steps[0];
    for (const step of steps) {
      if (step <= km) best = step;
    }
    if (km > 2000) best = 2000;
    return best;
  }

  function updateScale() {
    const width = 92;
    const el = map.getContainer();
    const x = el.clientWidth * 0.5;
    const y = el.clientHeight * 0.5;
    const a = map.unproject([x - width / 2, y]);
    const b = map.unproject([x + width / 2, y]);
    const km = a.distanceTo(b) / 1000;
    const nice = niceScale(km);
    const px = width * (nice / km);
    scaleBar.style.width = `${Math.max(38, Math.min(120, px)).toFixed(1)}px`;
    scaleValue.textContent = nice >= 1000 ? `${nice / 1000}K KM` : `${nice} KM`;
    zoomLevel.textContent = map.getZoom().toFixed(2);
  }

  function updateCompass() {
    const bearing = map.getBearing();
    compassRotor.setAttribute("transform", `rotate(${(-bearing).toFixed(2)} 60 60)`);
    const normalized = ((bearing % 360) + 360) % 360;
    bearingReadout.textContent = `${String(Math.round(normalized)).padStart(3, "0")}°`;
  }

  let instrumentRaf = null;
  function scheduleInstruments() {
    if (instrumentRaf) return;
    instrumentRaf = requestAnimationFrame(() => {
      instrumentRaf = null;
      updateScale();
      updateCompass();
    });
  }

  map.on("move", scheduleInstruments);
  map.on("zoom", scheduleInstruments);
  map.on("rotate", scheduleInstruments);
  map.on("resize", scheduleInstruments);

  // ————— ambient paint motion —————

  const dashPatterns = [
    [3, 3],
    [3.4, 2.6],
    [3.8, 2.2],
    [4.2, 1.8],
    [4.6, 1.4],
    [4.2, 1.8],
    [3.8, 2.2],
    [3.4, 2.6],
  ];

  function animateLayers(now) {
    if (map.getLayer("flood-pulse")) {
      const wave = 0.035 + (Math.sin(now / 1100) * 0.5 + 0.5) * 0.045;
      map.setPaintProperty("flood-pulse", "fill-opacity", wave);
    }
    if (map.getLayer("active-line")) {
      const pattern = dashPatterns[Math.floor(now / 170) % dashPatterns.length];
      map.setPaintProperty("active-line", "line-dasharray", pattern);
    }
    if (map.getLayer("landfall-glow")) {
      const pulse = (Math.sin(now / 900) * 0.5 + 0.5);
      map.setPaintProperty("landfall-glow", "circle-radius", 8 + pulse * 12);
      map.setPaintProperty("landfall-glow", "circle-opacity", 0.2 - pulse * 0.12);
    }
  }

  // ————— pointer glow —————

  let glowX = window.innerWidth / 2;
  let glowY = window.innerHeight / 2;
  let glowTargetX = glowX;
  let glowTargetY = glowY;
  let glowRaf = null;

  function moveGlow() {
    glowX += (glowTargetX - glowX) * 0.14;
    glowY += (glowTargetY - glowY) * 0.14;
    pointerGlow.style.transform = `translate3d(${glowX}px, ${glowY}px, 0)`;
    if (Math.abs(glowTargetX - glowX) > 0.2 || Math.abs(glowTargetY - glowY) > 0.2) {
      glowRaf = requestAnimationFrame(moveGlow);
    } else {
      glowRaf = null;
    }
  }

  stage.addEventListener("pointermove", (event) => {
    glowTargetX = event.clientX;
    glowTargetY = event.clientY;
    stage.classList.add("has-pointer");
    if (!glowRaf) glowRaf = requestAnimationFrame(moveGlow);
  });

  stage.addEventListener("pointerleave", () => {
    stage.classList.remove("has-pointer");
  });

  // ————— controls —————

  document.getElementById("zoom-in").addEventListener("click", () => {
    map.zoomIn({ duration: 550 });
  });
  document.getElementById("zoom-out").addEventListener("click", () => {
    map.zoomOut({ duration: 550 });
  });
  function fitIndia() {
    map.fitBounds(INDIA_BOUNDS, {
      padding: fitPadding(),
      maxZoom: 5.4,
      duration: reduceMotion ? 0 : 1600,
      essential: true,
    });
  }
  document.getElementById("reset-view").addEventListener("click", fitIndia);
  const mobileReset = document.getElementById("reset-view-mobile");
  if (mobileReset) mobileReset.addEventListener("click", fitIndia);
  compass.addEventListener("click", () => {
    map.easeTo({ bearing: 0, pitch: 0, duration: reduceMotion ? 0 : 800 });
  });

  function layoutTier() {
    const w = window.innerWidth;
    if (w <= 760) return "mobile";
    if (w <= 1024) return "mid";
    if (w <= 1320) return "desk";
    return "wide";
  }
  let layout = layoutTier();
  window.addEventListener("resize", () => {
    map.resize();
    const next = layoutTier();
    if (next !== layout) {
      layout = next;
      fitIndia();
    }
    scheduleInstruments();
  });

  // ————— boot —————

  function finish() {
    if (ready) return;
    ready = true;
    const center = map.getCenter();
    pointerLngLat = { lng: center.lng, lat: center.lat };
    cursorLat.textContent = fmtLat(center.lat);
    cursorLon.textContent = fmtLon(center.lng);
    updateReadout();
    updateScale();
    updateCompass();
    readyFns.forEach((fn) => {
      try {
        fn();
      } catch (err) {
        console.error(err);
      }
    });
    readyFns = [];
    requestAnimationFrame(() => {
      requestAnimationFrame(() => stage.classList.add("is-ready"));
    });
    if (!reduceMotion) {
      window.setInterval(() => animateLayers(performance.now()), 130);
    }
  }

  map.on("load", async () => {
    try {
      const entries = await Promise.all(
        Object.entries(DATA).map(async ([key, promise]) => [key, await promise])
      );
      entries.forEach(([key, value]) => {
        DATA[key].value = value;
      });

      addPatterns();
      addSources();
      addMapLayers();
    } catch (err) {
      console.error("[monsoon] boot:", err);
    } finally {
      map.once("idle", finish);
      window.setTimeout(finish, 3800);
    }
  });

  map.on("error", (event) => {
    if (event && event.error) {
      console.warn("[monsoon] map:", event.error.message || event.error);
    }
  });
})();
