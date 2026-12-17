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

## Hecho por código para este juego

- Personajes chibi (clientes, camareros y cocineros): `js/ui/interior3d/personajes.js`.
- Suelos, paredes, azulejos, ladrillo, acera, toldos y rótulos (texturas generadas con canvas): `js/ui/interior3d/texturas.js`.
- Objetos sin modelo en los packs: freidora, piano y tocadiscos del rincón de música, vidrio y tartas de la vitrina,
  plantas, macetas con geranios, sombrillas, llamas y la paella.
- Toda la vista 2D de la calle y del interior.
- Si un modelo no carga, el objeto se dibuja con piezas hechas por código: el juego no depende de los packs.

## Bibliotecas

- [three.js](https://threejs.org/) (licencia MIT) para la vista 3D.
- [Vite](https://vite.dev/) (licencia MIT) para el servidor de desarrollo y la compilación.
