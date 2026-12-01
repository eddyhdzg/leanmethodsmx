# Assets

Where every photo in [`src/assets/fotos/`](../src/assets/fotos) and every
method icon came from. Pages show photos only through `ResponsiveImage`
([`src/components/layout/responsive-image.tsx`](../src/components/layout/responsive-image.tsx)),
which serves AVIF and WebP made at build time; no source file ships.

## Licenses: confirm before launch

- **US photos and icons** (rows from `leanmethods.com`): stock (Adobe Stock
  and Envato-style `-utc` names) licensed to Lean Methods Group in the US,
  and icons drawn for its site. **Manual step before the public launch:**
  Lean Methods Group confirms that Lean Methods México may reuse them. Not
  confirmed by this repo or its PRs.
- **MX photos** (rows from `leanmethods.com.mx`): from the Mexico site's own
  media library, as it shows them today.
- The director's portrait is 150 x 179 px: a larger original is needed.

## Adding a photo

```sh
node scripts/shrink-photos.ts <source> src/assets/fotos/<page>/<name>.jpg
```

- A source wider than 3000 px comes out 2400 px wide; the repo keeps
  nothing bigger.
- `.jpg` is JPEG at quality 90: the opaque PNG exports from WordPress shrink
  about six times. A photo with transparency (rounded corners, a faded
  band, the map) keeps a lossless `.png`; the script refuses a `.jpg` for
  it. Metadata is dropped.
- Import it with `?w=...&picture` and pass it to `ResponsiveImage` with
  `sizes` set. List widths up to the source's own only: vite-imagetools
  never upscales, so a larger width repeats the source's in `srcset`. A
  source 1920 px or wider takes `?w=640;1280;1920&picture`, a 1024 px one
  `?w=640;1024&picture`, one under 640 px plain `?picture`. A page's hero
  is two sets ([`src/lib/hero-photo.ts`](../src/lib/hero-photo.ts)): 390
  and 768 px at AVIF `quality` 25 to 40 for a phone, the full widths at 45
  for wider screens, and its route preloads it (`pageHead(data, { hero })`).
  Full-bleed bands and column photos add `768` (the file a 412 px phone at
  1.75x, Lighthouse's, picks) and take `quality` 30 to 40. To show part of a
  photo, crop it at build (`aspect=32:15&position=top`), never with CSS
  over the whole file.
- A diagram or a table drawn as an image, shown smaller than its natural
  size (not a photo), goes through `ZoomableImage`
  (`src/components/content/zoomable-image.tsx`): import its full size too,
  `?w=<natural>&lightbox` (one WebP at quality 90 and its size), which loads
  only when a visitor opens it. A diagram that comes no bigger than the
  page shows it (the BMGI ones on Planeación) is one lossless WebP,
  `?flatten&background=white&format=webp&lossless&picture` (on white, so
  its dark text reads on dark too), and the lightbox opens that same file.
- Content photos get an `alt` from `messages/*.json` or the page's content,
  in the language of the text around it; a decorative band gets `alt=""`.
- Add a row here.

## Photos

### `inicio/`

| File | Source | Original | Notes |
| --- | --- | --- | --- |
| `hero-consultoria.jpg` | https://leanmethods.com.mx/wp-content/uploads/2023/03/LeanMethodsMain.png | 1600 x 762 | Home hero (the MX one; US original: `TrainingLoginScreen1.png`, 1936 x 922) |
| `planeacion-estrategica.png` | https://leanmethods.com.mx/wp-content/uploads/2024/03/planeacion8-1-1024x1019-1.png | 1024 x 1019 | Home tile. The frosted lower half is in the photo: the Consultoría band beside "Planeación Estratégica" crops it at build to the 480 rows above it |
| `innovacion-y-diseno.png` | https://leanmethods.com.mx/wp-content/uploads/2024/03/Picture4-1024x1019-1.png | 1024 x 1019 | Home tile, same; cropped the same in the Consultoría band |
| `lean-six-sigma.png` | https://leanmethods.com.mx/wp-content/uploads/2024/03/Picture6-1024x1018-1.png | 1024 x 1018 | Home tile, same. /consultoria no longer shows it: its Lean Six Sigma block was the home's copy (brief 09 C3) |
| `banda-servicios.jpg` | https://leanmethods.com/wp-content/uploads/2022/05/successful-team-2021-09-01-09-41-25-utc1.png | 1932 x 571 | Band behind the Entrenamiento and Consultoría cards. Sharper than the MX copy (`successful-team-1024x303-1.png`) |
| `banda-metodologias.jpg` | https://leanmethods.com/wp-content/uploads/2022/05/AdobeStock_2556631881.png | 2033 x 631 | Photo band after the Entrenamiento and Consultoría cards, with no text: MX has no line for it (brief 10 S2). The 18 px transparent strip on its left edge was cut off |
| `banda-contacto.jpg` | https://leanmethods.com/wp-content/uploads/2022/05/smiling-engineers-shaking-hands-together-in-a-ship-2021-08-26-17-26-25-utc1.png | 1935 x 785 | US home call-to-action band |
| `metodo-innovacion.png` | https://leanmethods.com/wp-content/uploads/2022/05/manufacturing-equipment-in-factory-2021-08-29-00-15-12-utc1.png | 291 x 162 | US method card: Innovation |
| `metodo-lean.png` | https://leanmethods.com/wp-content/uploads/2022/05/the-believe-in-constant-innovation-2021-08-27-17-05-42-utc1.png | 291 x 162 | US method card: Lean |
| `metodo-analitica-de-datos.png` | https://leanmethods.com/wp-content/uploads/2022/05/trader-using-mobile-phone-app-analytics-for-stock-2022-02-04-12-45-30-utc1.png | 291 x 164 | US method card: Data Analytics |
| `metodo-lean-six-sigma.png` | https://leanmethods.com/wp-content/uploads/2022/05/speaker-giving-a-talk-on-corporate-business-confer-2021-08-29-16-27-05-utc1.png | 291 x 163 | US method card: Lean Six Sigma |
| `metodo-planeacion-estrategica.png` | https://leanmethods.com/wp-content/uploads/2022/08/business-training-in-seminar-2021-09-24-04-07-53-utc2.png | 291 x 164 | US method card: Strategic Planning |
| `metodo-desarrollo-de-estrategia.png` | https://leanmethods.com/wp-content/uploads/2022/05/two-arab-architects-looking-at-the-plan-outdoors-2022-01-27-20-58-19-utc1.png | 291 x 163 | US method card: Strategy Development |

### `quienes-somos/`

| File | Source | Original | Notes |
| --- | --- | --- | --- |
| `hero-quienes-somos.jpg` | https://leanmethods.com/wp-content/uploads/2022/05/AdobeStock_2725164661-1.png | 1936 x 857 | Mountain climber. The MX copy (`banner2-e1687243664417-1024x652-1.png`) is a 1024 px crop |
| `banda-solucion.jpg` | https://leanmethods.com/wp-content/uploads/2022/05/inspiration-2021-09-01-10-35-02-utc@2x.png | 3912 x 1644 | "La solución está dentro de su empresa" band, shrunk to 2400 px. MX copy: `inspiration-1024x430-1.png` |
| `mapa.png` | https://leanmethods.com.mx/wp-content/uploads/2024/03/mapa-1024x603-1.png | 1024 x 603 | "Presencia global" map, on a transparent background |
| `director.jpg` | https://leanmethods.com.mx/wp-content/uploads/2016/08/alberto-hernandez-luna.jpg | 150 x 179 | Mensaje del director portrait |

### `entrenamiento/`

| File | Source | Original | Notes |
| --- | --- | --- | --- |
| `hero-entrenamiento.jpg` | https://leanmethods.com/wp-content/uploads/2022/05/ConferenceRoomEdited1.png | 1920 x 931 | /entrenamiento hero, under the navy veil, and ¿Qué programa elegir?'s (the same files). Conference room with the logo on the screen. Full size of the MX `ConferenceRoomEdited1-1024x497-1.png` |
| `en-linea.png` | https://leanmethods.com.mx/wp-content/uploads/2024/03/online-course.png | 374 x 175 | Modalidad: en línea. Cropped at build to 350 x 175 (2:1), the shape of the presencial photo beside it; two across even on a phone, since it is this small |
| `presencial.jpg` | https://leanmethods.com.mx/wp-content/uploads/2024/03/reunion.png | 745 x 461 | Modalidad: presencial. Cropped at build to 2:1 |
| `fechas-champion.jpg` | https://leanmethods.com.mx/wp-content/uploads/2025/07/Fechas-CH.jpg | 1280 x 720 | Certification card on /entrenamiento and its program page's hero. The belt's name is printed across the photo's middle (42 to 59% of its height): as a hero, PhotoHero's `band` tone lays a solid navy band over it, the page's title on it |
| `fechas-yellow-belt.jpg` | https://leanmethods.com.mx/wp-content/uploads/2025/07/Fechas-YB.jpg | 1280 x 720 | Same |
| `fechas-green-belt.jpg` | https://leanmethods.com.mx/wp-content/uploads/2024/03/Fechas-GB.jpg | 1280 x 720 | Same |
| `fechas-black-belt.jpg` | https://leanmethods.com.mx/wp-content/uploads/2024/03/Fechas-BB-1024x576-1.jpg | 1024 x 576 | Same, for Black Belt and for Upgrade a Black Belt, which has no photo of its own (`src/components/content/belt-photo.ts`) |
| `fechas-master-black-belt.jpg` | https://leanmethods.com.mx/wp-content/uploads/2025/07/Fechas-MBB.jpg | 1280 x 720 | Same |
| `conferencia.jpg` | https://leanmethods.com.mx/wp-content/uploads/2024/03/conference.png | 740 x 382 | "Próximos entrenamientos" on /entrenamiento, the MX card's photo |
| `programas.jpg` | https://leanmethods.com.mx/wp-content/uploads/2025/04/programas.jpg | 796 x 900 | The MX program table, a table drawn as an image. The pages write the table out (`content/program-matrix.json`); "Ver imagen original" opens this drawing in the lightbox (`?w=796&lightbox`), its alt text (`training_programs_alt`) reading it out |

### `que-programa-elegir/`

| File | Source | Original | Notes |
| --- | --- | --- | --- |
| `certificacion-lean-seis-sigma.jpg` | https://leanmethods.com.mx/wp-content/uploads/2016/06/6sigma-formato.jpg | 960 x 720 | "Certificación Internacional Lean Seis Sigma", the MX diagram of the levels. Shown at up to 640 px, AVIF and WebP at 480, 720 and 960 px and quality 80 for its small text, so a screen that needs 720 device pixels or fewer across it (Lighthouse's 412 px phone at 1.75x, a 390 px phone at 2x) takes the 720 px file, and a 412 px phone at 2x the 960; a tap opens it full size (`?w=960&lightbox`, ZoomableImage) |

### `contacto/`

| File | Source | Original | Notes |
| --- | --- | --- | --- |
| `hero-contacto.jpg` | https://leanmethods.com/wp-content/uploads/2022/05/AdobeStock_4746763571.png | 1920 x 848 | Contacto's hero (MX contact has none), and the calendar's (the same files): the MX dates page bannered a 1024 px crop of it, `banner-fechas4-1024x452-1.png` |

### `consultoria/`

| File | Source | Original | Notes |
| --- | --- | --- | --- |
| `hero-consultoria.jpg` | https://leanmethods.com.mx/wp-content/uploads/2024/03/girl-1561989_1280-1024x682-1.jpg | 1024 x 682 | The MX consulting hero (the kayak), on /consultoria and Planeación estratégica (the same files). The largest MX serves: the unsized `girl-1561989_1280.jpg` is a 404, so a screen wider than 1024 px stretches it. It replaced the US `hero-image.jpg` (brief 10) |
| `banda-equipo.png` | https://leanmethods.com/wp-content/uploads/2022/05/SMworking-as-a-team-2021-09-01-18-21-28-utc1.png | 1920 x 828 | US consulting band. The whole photo is 21% opaque, a faded band |
| `profesionista.jpg` | https://leanmethods.com/wp-content/uploads/2022/05/business-professional-at-work-2021-08-28-16-49-02-utc.png | 1304 x 822 | Full size of the MX `business-professional-1024x645-1.png`. The "Todo es posible" band, as on the US page |
| `joven-ejecutivo.png` | https://leanmethods.com.mx/wp-content/uploads/2024/03/young-business-man-1024x415-1.png | 1024 x 415 | Double exposure, fading at the bottom edge |

### `planeacion-estrategica/`

The three BMGI diagrams in Planeación estratégica's sections, PNG on
transparency. MX has none bigger, so each shows at its natural size at
most, as one lossless WebP flattened on white at build, and opens in the
lightbox as that same file.

| File | Source | Original | Notes |
| --- | --- | --- | --- |
| `matriz-x.png` | https://leanmethods.com.mx/wp-content/uploads/2016/08/bmgi-x-matrix.png | 365 x 298 | "Planificación estratégica": BMGI's X-Matrix, with the caption "BMGI's X-Matrix". Too small for its text: a bigger original is needed (question D5) |
| `transformacion-breakthrough.png` | https://leanmethods.com.mx/wp-content/uploads/2016/08/bmgi-breakthrough-transformation.png | 570 x 372 | "Implementación y transformación": BMGI's Breakthrough Transformation (SET, AIM, SCORE, WIN) |
| `triangulo-de-liderazgo.png` | https://leanmethods.com.mx/wp-content/uploads/2016/08/bmgi-leadership-triangle.png | 357 x 350 | "Gestión diaria": BMGI's Leadership Triangle, labeled in Spanish |

## Method icons

The five icons of the MX method row, in
[`src/assets/icons/`](../src/assets/icons): the MX files, each one lossless
WebP at build, drawn by `MethodIcon`
([`src/components/sections/method-icons.tsx`](../src/components/sections/method-icons.tsx))
as a lazy image in a 96 px box, on /consultoria's row and above each
section of Planeación estratégica. The four discs are the US site's
drawings (`Group-3393` to `3396.svg` on leanmethods.com) on opaque white
squares, so the page rounds them off; the planning arrow, MX's own from
2016, is on transparency.

| File | Source | Original | Method |
| --- | --- | --- | --- |
| `pensamiento-estrategico.png` | https://leanmethods.com.mx/wp-content/uploads/2023/03/StrategicThinking-2.png | 112 x 112 | Pensamiento Estratégico |
| `construccion-estrategica.png` | https://leanmethods.com.mx/wp-content/uploads/2023/03/BuildingStrategy.png | 112 x 112 | Construcción Estratégica |
| `planificacion-estrategica.png` | https://leanmethods.com.mx/wp-content/uploads/2016/08/planificacion-estrategica.png | 112 x 90 | Planificación Estratégica |
| `implementacion-y-transformacion.png` | https://leanmethods.com.mx/wp-content/uploads/2023/03/Implementation.png | 112 x 112 | Implementación y Transformación |
| `gestion-diaria.png` | https://leanmethods.com.mx/wp-content/uploads/2023/03/Daily.png | 112 x 112 | Gestión Diaria |
