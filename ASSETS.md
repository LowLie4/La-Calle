# Recursos gráficos y licencias

Todo lo que se ve en La Calle es original o tiene una licencia que permite usarlo libremente.
Al añadir un recurso nuevo, apúntalo aquí con su autor, su origen y su licencia.

## Modelos 3D (packs CC0)

| Carpeta | Pack | Autor | Origen | Licencia |
|---|---|---|---|---|
| `public/modelos/kaykit-restaurant/` | KayKit · Restaurant Bits | Kay Lousberg | https://github.com/KayKit-Game-Assets/KayKit-Restaurant-Bits-1.0 | CC0 1.0 (dominio público) |
| `public/modelos/kaykit-furniture/` | KayKit · Furniture Bits | Kay Lousberg | https://github.com/KayKit-Game-Assets/KayKit-Furniture-Bits-1.0 | CC0 1.0 (dominio público) |

Cada carpeta conserva su `LICENSE.txt` original. Solo se han copiado los modelos que usa el juego y unos pocos más
para futuras decoraciones (sillón, cactus, estantería)
(glTF + .bin) y la textura de paleta de cada pack. CC0 no obliga a citar al autor, pero lo hacemos igualmente
(también en la ventana «Créditos» del juego).

Qué modelo usa cada objeto del plano (`js/ui/interior3d/modelos.js`):

- Mesas: `table_small`, `table_medium_long`, `table_round_A_small`; sillas `chair_A`, `chair_A_wood`, `chair_B_wood`; taburetes `chair_stool`.
- Barra y vitrina: `kitchencounter_straight_A` / `_B`.
- Cocina: `stove_single` (fogón), `stove_multi` (fogón de arroces), `oven` (horno), `fridge_A` (cámara), `kitchencounter_sink` (fregadero), `pot_A_stew`.
- Comida en las mesas y el pase: `food_dinner`, `stew_bowl`.
- Decoración: `lamp_standing`, `rug_rectangle_stripes_A`, `pictureframe_standing_A`.

## Texturas PBR (ambientCG, CC0)

Fotos de materiales de [ambientCG](https://ambientcg.com) (Lennart Demes), con licencia CC0 1.0 (dominio público).
Se descargaron en 1K-JPG y se guardan reducidas a 512×512 (JPG calidad 80) en `public/texturas/ambientcg/<AssetId>/`:
color y, salvo el yeso, rugosidad (`Roughness`) y relieve (`NormalGL`). A algunas se les ajustó el brillo, la
saturación o el contraste para que encajen con los muebles de colores planos. Nota de licencia en
`public/texturas/ambientcg/LICENCIA.txt`. Todo el directorio pesa alrededor de 1 MB.

| AssetId | Uso | Origen | Licencia |
|---|---|---|---|
| `WoodFloor051` | Suelo de la sala, estilo taberna | https://ambientcg.com/view?id=WoodFloor051 | CC0 1.0 |
| `Tiles107` | Suelo de la sala, estilo moderno | https://ambientcg.com/view?id=Tiles107 | CC0 1.0 |
| `Tiles027` | Suelo de la sala, estilo rústico (barro) | https://ambientcg.com/view?id=Tiles027 | CC0 1.0 |
| `Tatami004` | Suelo de la sala, estilo japonés | https://ambientcg.com/view?id=Tatami004 | CC0 1.0 |
| `Tiles139` | Suelo de la cocina | https://ambientcg.com/view?id=Tiles139 | CC0 1.0 |
| `PavingStones146` | Suelo de la terraza | https://ambientcg.com/view?id=PavingStones146 | CC0 1.0 |
| `PavingStones136` | Acera | https://ambientcg.com/view?id=PavingStones136 | CC0 1.0 |
| `Asphalt031` | Calzada | https://ambientcg.com/view?id=Asphalt031 | CC0 1.0 |
| `Bricks051` | Ladrillo de la cara exterior de la fachada | https://ambientcg.com/view?id=Bricks051 | CC0 1.0 |
| `Plaster001` | Enlucido de las paredes de la sala (teñido con el color de cada estilo) | https://ambientcg.com/view?id=Plaster001 | CC0 1.0 |

Se usan con calidad media (color + rugosidad) y alta (además relieve). Con calidad baja, mientras cargan o si
alguna falla se usan las texturas hechas por código (`js/ui/interior3d/texturas.js`).

## Personajes 3D (Kenney, CC0)

| Carpeta | Pack | Autor | Origen | Licencia |
|---|---|---|---|---|
| `public/modelos/kenney-mini-characters/` | Kenney · Mini Characters 1.0 | Kenney (kenney.nl) | https://kenney.nl/assets/mini-characters (copia optimizada del paquete npm `@netforge/asset-library-files` 0.2.0) | CC0 1.0 (dominio público) |

- Clientes, camareros y cocineros del interior (`js/ui/interior3d/personajesModelo.js`): 11 de los 12 personajes
  del pack (sin `character-female-a`, que lleva muletas), un `.glb` por personaje sin animaciones y `animaciones.glb`
  con los clips compartidos (todos usan el mismo esqueleto de 7 huesos).
- Reparto: camareros `male_d` y `female_d` (traje); cocineros `cocinero_male` y `cocinero_female`, variantes de
  `male_e` y `female_b` con el tronco y los brazos pasados a la casilla blanca de la paleta; el resto, clientes.
- El gorro de cocinero, el delantal y la bandeja son piezas hechas por código enganchadas al modelo.
- La carpeta incluye `LICENSE.txt` (origen y cambios) y `CC0-1.0.txt` (texto legal).
- Se intentó usar los personajes de Quaternius (también CC0) con la Universal Animation Library, pero las
  descargas de Google Drive del autor daban «cuota superada»; los de Kenney encajan además con el estilo chibi.

## Fotos del catálogo (derivadas de los modelos CC0)

- `public/miniaturas/<id>.png` (256×256, fondo transparente): una foto de cada objeto del plano, renderizada con
  three.js a partir de los mismos modelos del interior (KayKit, CC0, y las piezas hechas por código).
- Se generan con `node herramientas/miniaturas.mjs` (abre `herramientas/miniaturas.html` en Chromium headless);
  hay que volver a lanzarlo al añadir o cambiar un objeto.

## Tipografía

| Archivo | Fuente | Autor | Origen | Licencia |
|---|---|---|---|---|
| paquete npm `@fontsource-variable/fredoka` (se empaqueta con el juego) | Fredoka (variable) | The Fredoka Project Authors | https://github.com/hafontia/Fredoka-One · https://fontsource.org/fonts/fredoka | SIL Open Font License 1.1 |

## Hecho por código para este juego

- Personajes chibi de respaldo (clientes, camareros y cocineros): `js/ui/interior3d/personajes.js`.
- Zócalos, azulejos de la cocina, toldos y rótulos (texturas generadas con canvas), y las versiones de respaldo de
  suelos, paredes, ladrillo, acera y calzada: `js/ui/interior3d/texturas.js`.
- Objetos sin modelo en los packs: freidora, piano y tocadiscos del rincón de música, vidrio y tartas de la vitrina,
  plantas, macetas con geranios, sombrillas, llamas y la paella.
- Toda la vista 2D de la calle y del interior.
- Si un modelo no carga, el objeto se dibuja con piezas hechas por código: el juego no depende de los packs.

## Bibliotecas

- [three.js](https://threejs.org/) (licencia MIT) para la vista 3D.
- [Vite](https://vite.dev/) (licencia MIT) para el servidor de desarrollo y la compilación.
- [supabase-js](https://github.com/supabase/supabase-js) (licencia MIT) para las cuentas del juego en línea.
