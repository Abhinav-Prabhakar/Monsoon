<div align="center">

<img src="docs/assets/favicon.svg" width="54" height="54" alt="Monsoon mark" />

<h1>Monsoon</h1>

<p><em>India, watched.</em> A dark observatory for cyclones, cloud banks and flood country —<br />drawn on a real, zoomable map.</p>

<p>
  <a href="https://abhinav-prabhakar.github.io/Monsoon/"><img alt="Live observatory" src="https://img.shields.io/badge/LIVE-ENTER_THE_OBSERVATORY-9cebdd?style=for-the-badge&labelColor=040a0e"></a>
</p>

<p>
  <img alt="MapLibre GL JS 4.7.1" src="https://img.shields.io/badge/MapLibre_GL_JS-4.7.1-9cebdd?style=flat-square&labelColor=040a0e">
  <img alt="Vanilla JavaScript" src="https://img.shields.io/badge/Vanilla_JS-no_framework-9cebdd?style=flat-square&labelColor=040a0e">
  <img alt="No build step" src="https://img.shields.io/badge/Build_step-none-f0bd7c?style=flat-square&labelColor=040a0e">
  <img alt="Mobile ready" src="https://img.shields.io/badge/Mobile-ready-e8f4ef?style=flat-square&labelColor=040a0e">
  <img alt="MIT License" src="https://img.shields.io/badge/License-MIT-e8f4ef?style=flat-square&labelColor=040a0e">
</p>

<a href="https://abhinav-prabhakar.github.io/Monsoon/">
  <img src="docs/assets/readme/hero.jpg" alt="Monsoon observatory: two cyclone systems over the Bay of Bengal and Arabian Sea, cloud banks across the Himalaya, and amber flood rivers across India" width="100%" />
</a>

</div>

---

<div align="center">

### Three layers. One country.

`CYCLONES` &nbsp;·&nbsp; `CLOUD` &nbsp;·&nbsp; `FLOODS`

</div>

<table>
  <tr>
    <td width="64%" valign="top">
      <img src="docs/assets/readme/floods.jpg" alt="The Ganges flood corridor zoomed in, amber river network and severe flood belt readout" />
    </td>
    <td width="36%" valign="top">
      <img src="docs/assets/readme/mobile.jpg" alt="Monsoon on a phone: national view, cyclone tags, and the three-button layer bar" />
    </td>
  </tr>
  <tr>
    <td valign="top"><sub><b>Flood country.</b> Click any belt to fly to it. The Ganges corridor, the Kosi belt and the Bengal delta read in amber over real terrain.</sub></td>
    <td valign="top"><sub><b>Pocket observatory.</b> The rail becomes a three-button bar, the map keeps its margins, and the readout stays clear of the notch.</sub></td>
  </tr>
</table>

<br />

<table>
  <tr>
    <td width="25%" valign="top">
      <h3>Cyclones</h3>
      <p>Two active systems — Bay and Arabian Sea — with historical tracks, forecast cones, landfall markers and timed forecast points.</p>
    </td>
    <td width="25%" valign="top">
      <h3>Cloud</h3>
      <p>Drifting banks over the Western Ghats, the Himalaya and the northeast, built from layered SVG turbulence rather than tiles.</p>
    </td>
    <td width="25%" valign="top">
      <h3>Floods</h3>
      <p>Twenty-five river corridors and coastal surge bands, with a dominant amber river network and three live watch pins.</p>
    </td>
    <td width="25%" valign="top">
      <h3>Map</h3>
      <p>MapLibre GL JS on OpenFreeMap vector tiles, restyled mint-on-ink. States, rivers and labels stay legible at every zoom.</p>
    </td>
  </tr>
</table>

---

## Run it

```sh
cd docs
python3 -m http.server 4173
```

Open <http://127.0.0.1:4173/>. A static server is required: the map fetches GeoJSON and its style document.

No install, no build, no bundler. Fonts and MapLibre are vendored; only basemap tiles and glyphs need the network.

## Controls

| Action | Result |
| --- | --- |
| Drag / scroll / pinch | Pan and zoom the map |
| Click a flood belt | Fly to it and read its risk, lower-left |
| Hover a state, belt or storm | Inspect it in place |
| Layer rail / bottom bar | Toggle Cyclones, Cloud and Floods |
| Crosshair | Return to the national view |
| Compass | Reset the bearing |

## Data and credits

- Basemap: [OpenFreeMap](https://openfreemap.org/) (OpenStreetMap), restyled in `docs/data/style.json`.
- Boundaries, rivers and labels: [Natural Earth](https://www.naturalearthdata.com/).
- Cyclone tracks and flood corridors are curated geometry for this observatory — not a live forecast.
- Type: Instrument Serif, Space Grotesk, IBM Plex Mono (self-hosted).
- Map runtime: MapLibre GL JS 4.7.1, vendored.

## License

[MIT](LICENSE) © 2026 Abhinav Prabhakar
