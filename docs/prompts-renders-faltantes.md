# Prompts para las imágenes que faltan · Residencias Caroní

Para generar en **Google AI Studio** con un modelo de imagen de Gemini («Nano Banana»), adjuntando los renders reales como referencia.

> Las imágenes generadas son **ilustrativas**: la IA inventa la distribución. En la web se publican con
> `illustrative: true` en `src/data/galleryData.ts`, que muestra el rótulo «Imagen ilustrativa».

## Cómo usarlos

1. **Adjunta las referencias** indicadas en cada prompt (3–4 imágenes). Están en `public/`.
2. **Pega el prompt** tal cual, en inglés, porque los modelos responden mejor así.
3. **Formato:** horizontal 3:2, y en la máxima resolución que permita (2K o más).
4. **Revisa** que se cumpla esto:
   - Las celosías terracota van **por fuera** del vidrio.
   - Las columnas son **cilíndricas de concreto visto**.
   - No hay gente ni texto en la imagen.
   - No sobran cortinas.
5. **Guarda el resultado** con el nombre sugerido y pásamelo. Yo lo convierto a 2400 px (.jpg + .webp) y lo añado a la galería.

## Prompt único (las 5 imágenes en un solo chat)

1. Genera las referencias numeradas en `docs/referencias-ai-studio/` (13 imágenes, ~4 MB). Esa carpeta no se sube a git.
2. Adjunta **las 13 imágenes en orden** (01 → 13) en un chat nuevo de AI Studio con un modelo de imagen de Gemini.
3. Pega el prompt de abajo. Si el modelo entrega solo la primera imagen, responde `Next image` para cada una de las siguientes.

```
I am attaching 13 reference renders of the same residential building, Residencias Caroni in Caracas, numbered in upload order:
01 Penthouse North living room · 02 Penthouse North terrace · 03 Ground floor North bedroom · 04 Penthouse South double-height living · 05 Penthouse South study · 06 Penthouse South terrace · 07 Floors 2-3 South bedroom · 08 Ground floor South living room · 09 Ground floor South terrace · 10 Floors 2-3 North kitchen · 11 Ground floor North kitchen · 12 Penthouse South living and dining · 13 Floors 2-3 South kitchen.

Create 5 separate images, one at a time, in this order. Each one is a new room of the same building and must look like it belongs to the same project and the same render set.

Rules for all 5 images: photorealistic high-end architectural visualization, same materials and rendering style as the references, cylindrical exposed-concrete columns, slim bronze aluminium floor-to-ceiling glazing, tall terracotta timber vertical fins always OUTSIDE the glass, light warm-grey large-format marble floor, recessed linear LED lines in the ceiling, natural daylight, soft shadows, eye-level camera at 1.5 m, 24 mm lens, perfectly vertical lines, landscape 3:2, no people, no text, no watermark, no logos.

IMAGE 1 - Penthouse North primary bedroom (use references 01, 02, 03). Exposed board-formed concrete ceiling, double-height glazing with an elevated panoramic view over the green Caracas valley and the El Avila mountain, tropical planters on the terrace edge. Fluted walnut feature wall behind a low upholstered king bed in warm grey with white and sand linens, floating walnut nightstands with ceramic lamps, cognac leather lounge chair with ottoman facing the view, large textured wool rug, sheer curtain on one side only.

IMAGE 2 - Penthouse South primary bedroom on the mezzanine (use references 04, 05, 06, 07). Smooth white ceiling with long linear LED lines, glazing opening to a planted terrace with palms and a wide view of green hills. Walnut fluted wall with integrated backlight behind a light taupe upholstered bed, white and beige layered linens, floating walnut nightstands, cream boucle armchair with a round side table, neutral abstract artwork, large ivory rug. Calm, airy, gallery-like.

IMAGE 3 - Ground floor South open kitchen (use references 08, 09, 10, 11). Glazing onto a lush private garden with lawn and palms. Full-height handleless cabinetry in matte warm-white lacquer, walnut upper section and appliance wall, long central island with light marble top and waterfall edge, warm under-cabinet LED, built-in black ovens, three slim bronze bar stools with leather seats, round marble breakfast table with four upholstered chairs by the window, white orchids.

IMAGE 4 - Penthouse North open kitchen next to the double-height living room (use references 01, 02, 10). Exposed board-formed concrete ceiling, view of the El Avila mountain. Long dark grey stone island with integrated cooktop, full-height matte warm-white cabinetry with a lit walnut niche, built-in appliances, four cognac leather bar stools, black dome pendant over the island, the hexagonal ceramic wall art of the living room visible in the background.

IMAGE 5 - Penthouse South kitchen opening to the dining area (use references 04, 12, 13). Exposed concrete ceiling, mezzanine edge with glass balustrade above, black marble feature wall with a floating stair in the background, palms and green hills outside. Full-height matte warm-white cabinetry, walnut upper cabinets, white marble backsplash with warm LED, built-in ovens, light marble island, round marble breakfast table with four taupe upholstered chairs, white orchids.

Start with IMAGE 1 now.
```

Guarda cada resultado con el nombre de su sección (más abajo): `PH_Norte_Dormitorio_Ilustrativo.png`, `PH_Sur_Dormitorio_Ilustrativo.png`, `PB_Sur_Cocina_Ilustrativa.png`, `PH_Norte_Cocina_Ilustrativa.png`, `PH_Sur_Cocina_Ilustrativa.png`.

Las secciones siguientes tienen los mismos prompts por separado, por si prefieres un chat por imagen (suele dar resultados más fieles).

## Bloque común

Va al final de todos los prompts y ya está incluido en cada uno:

```
Same project, same building and same rendering style as the reference images. Photorealistic high-end architectural visualization, natural daylight, soft shadows, eye-level camera at 1.5 m, 24 mm lens, perfectly vertical lines, no people, no text, no watermark, no logos.
```

---

## 1. Dormitorio principal · PH Norte

- **Referencias:**
  - `public/assets/aistudio/PH_Norte_Salonia_8210017d.jpg`
  - `public/assets/aistudio/PH_Norte_Terraza_5b529a9e.jpg`
  - `public/assets/aistudio/PB_Norte_Masterbed.jpg_aac43608.jpg`
- **Guardar como:** `PH_Norte_Dormitorio_Ilustrativo.png`

```
Photorealistic interior render of the primary bedroom of a penthouse on the top floor. Architecture taken from the references: exposed board-formed concrete ceiling with recessed linear LED slots, cylindrical exposed-concrete column, double-height floor-to-ceiling slim bronze aluminium glazing, tall terracotta timber vertical fins (celosias) outside the glass, light warm-grey large-format marble floor. Beyond the glass: elevated panoramic view over the green Caracas valley and the El Avila mountain, tropical planters on the terrace edge. Interior: fluted walnut feature wall behind a low upholstered king bed in warm grey with white and sand linens, floating walnut nightstands with ceramic table lamps, a cognac leather lounge chair with ottoman facing the view, large textured wool rug, minimal sheer curtain on one side only. Same project, same building and same rendering style as the reference images. Photorealistic high-end architectural visualization, natural daylight, soft shadows, eye-level camera at 1.5 m, 24 mm lens, perfectly vertical lines, no people, no text, no watermark, no logos.
```

## 2. Dormitorio principal · PH Sur

- **Referencias:**
  - `public/imagen/interior/ph-sur/27_PH_Sur_Doble_Altura.jpg`
  - `public/imagen/interior/ph-sur/28_PH_Sur_Estudio.jpg`
  - `public/imagen/interior/ph-sur/23_PH_Sur_Terraza_Vista.jpg`
  - `public/imagen/interior/p2-p3-sur/20_P23_Sur_Dormitorio_Principal.jpg`
- **Guardar como:** `PH_Sur_Dormitorio_Ilustrativo.png`

```
Photorealistic interior render of the primary bedroom on the mezzanine level of a double-height penthouse. Architecture taken from the references: smooth white ceiling with long recessed linear LED lines, cylindrical exposed-concrete column, floor-to-ceiling slim bronze aluminium glazing opening to a planted terrace with palms, tall terracotta timber fins outside the glass, light marble floor with soft veining. Beyond the glass: wide daylight view of the Caracas valley and green hills. Interior: walnut fluted wall with integrated linear backlight behind an upholstered bed in light taupe, white and beige layered linens, floating nightstands in walnut, a sculptural cream boucle armchair and round side table, abstract neutral artwork on a white wall, large ivory rug. Calm, airy, gallery-like atmosphere. Same project, same building and same rendering style as the reference images. Photorealistic high-end architectural visualization, natural daylight, soft shadows, eye-level camera at 1.5 m, 24 mm lens, perfectly vertical lines, no people, no text, no watermark, no logos.
```

## 3. Cocina · PB Sur

- **Referencias:**
  - `public/assets/aistudio/PB_Sur_Salon_0ae0ae40.jpeg`
  - `public/assets/aistudio/PB_Sur_Terraza_2143b155.jpg`
  - `public/imagen/interior/p2-p3-norte/14_P23_Norte_Cocina.jpg`
  - `public/assets/aistudio/PB_Norte_Cocina.jpg_0916b555.jpg`
- **Guardar como:** `PB_Sur_Cocina_Ilustrativa.png`

```
Photorealistic interior render of the open kitchen of a ground-floor luxury residence with a private tropical garden. Architecture taken from the references: light warm-grey large-format marble floor, white ceiling with recessed linear black light slots, cylindrical exposed-concrete column, floor-to-ceiling slim bronze glazing with terracotta timber fins outside and a lush garden with lawn and palms beyond. Kitchen: full-height handleless cabinetry in matte warm-white lacquer, upper section and integrated appliances wall in walnut, long central island with a light marble top and waterfall edge, under-cabinet warm LED strip, built-in black oven columns, three slim bronze bar stools with leather seats, a round marble breakfast table with four upholstered chairs near the window, a vase of white orchids. Same project, same building and same rendering style as the reference images. Photorealistic high-end architectural visualization, natural daylight, soft shadows, eye-level camera at 1.5 m, 24 mm lens, perfectly vertical lines, no people, no text, no watermark, no logos.
```

## 4. Cocina · PH Norte

- **Referencias:**
  - `public/assets/aistudio/PH_Norte_Salonia_8210017d.jpg`
  - `public/assets/aistudio/PH_Norte_Terraza_5b529a9e.jpg`
  - `public/imagen/interior/p2-p3-norte/14_P23_Norte_Cocina.jpg`
- **Guardar como:** `PH_Norte_Cocina_Ilustrativa.png`

```
Photorealistic interior render of the open kitchen of a penthouse on the top floor, adjacent to a double-height living room. Architecture taken from the references: exposed board-formed concrete ceiling with recessed linear LED slots, cylindrical exposed-concrete column, double-height slim bronze glazing with tall terracotta timber fins outside, light warm-grey marble floor, white walls. Beyond the glass: elevated view of the El Avila mountain and the Caracas valley. Kitchen: long island in dark grey stone with a thin profile and an integrated cooktop, full-height handleless cabinetry in matte warm-white lacquer with a walnut niche lit by a warm LED strip, built-in appliances, four leather bar stools in cognac, a black dome pendant lamp over the island, a hexagonal ceramic wall art piece visible in the living room behind. Same project, same building and same rendering style as the reference images. Photorealistic high-end architectural visualization, natural daylight, soft shadows, eye-level camera at 1.5 m, 24 mm lens, perfectly vertical lines, no people, no text, no watermark, no logos.
```

## 5. Cocina · PH Sur

- **Referencias:**
  - `public/imagen/interior/ph-sur/26_PH_Sur_Salon_Comedor.jpg`
  - `public/imagen/interior/ph-sur/27_PH_Sur_Doble_Altura.jpg`
  - `public/imagen/interior/p2-p3-sur/19_P23_Sur_Cocina.jpg`
- **Guardar como:** `PH_Sur_Cocina_Ilustrativa.png`

```
Photorealistic interior render of the kitchen of a double-height penthouse, opening to the dining area. Architecture taken from the references: exposed concrete ceiling with long recessed linear LED lines, cylindrical exposed-concrete column, mezzanine edge with a glass balustrade above, black marble feature wall with a floating stair in the background, light marble floor, floor-to-ceiling slim bronze glazing with tropical palms outside. Kitchen: full-height handleless cabinetry in matte warm-white lacquer, walnut upper cabinets with a white marble backsplash and warm under-cabinet LED, built-in ovens, a central island in light marble, a round marble breakfast table with four taupe upholstered chairs, white orchids. Daylight with a view of green hills. Same project, same building and same rendering style as the reference images. Photorealistic high-end architectural visualization, natural daylight, soft shadows, eye-level camera at 1.5 m, 24 mm lens, perfectly vertical lines, no people, no text, no watermark, no logos.
```

---

## Si el resultado se desvía

Añade al final del prompt la corrección que necesites, en una frase:

- `Keep the terracotta fins OUTSIDE the glass, not inside the room.`
- `Do not add curtains.`
- `Match the floor and ceiling of the first reference image exactly.`
- `Wider room, camera further back, show more of the window wall.`
