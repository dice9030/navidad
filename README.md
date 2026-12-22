# La casa de Papá Noel · demo navideño

**Ver en línea:** https://dice9030.github.io/navidad/

Web con un recorrido por scroll: la puerta nevada se abre al acercarse, se entra a la casa, se cruza la sala y el taller, y se llega hasta Papá Noel. Al final está el libro de visitas.

## Levantar

```bash
node server.mjs
```

- Web: http://localhost:5300
- Panel de visitas: http://localhost:5300/visitas.html

No necesita instalar nada más que Node 18 o superior. Variables opcionales: `PORT`, `HOST`, `DATA_DIR`, `ADMIN_CLAVE`.

## Registro de visitas

- Se guarda en `data/visitas.json` (no se sube al repo).
- La clave del panel se crea sola la primera vez en `data/clave-panel.txt`, o se define con `ADMIN_CLAVE`.
- En la web pública solo aparecen el primer nombre, la ciudad y el mensaje de quien marcó la casilla.
- En GitHub Pages no hay servidor: ahí los registros quedan solo en el navegador de cada visitante.

## Cómo funciona el recorrido

- `site/motor.js`: canvas WebGL2 con mapa de profundidad (parallax), fuego, luces y portales. Sin WebGL2 usa canvas 2D con fundidos.
- `site/recorrido.js`: cámara, nieve, textos y botón "Entrar a la casa" (recorrido automático). La lista `ESC` define puntos de cámara, portales y duración de cada escena.
- `site/arbol.js` y `site/carga.js`: pantalla de carga con el pino de luces (duración en `DURA`).
- `site/sonido.js`: viento y chimenea generados en el navegador, sin archivos de audio.
- `assets-src/build.py`: genera las fotos, la profundidad y las máscaras de los portales desde `assets-src/raw`. La portada usa `puerta-cerrada.jpg` (generada con Magnific a partir de `puerta.jpg`).
  Cada cuarto se coloca dentro del hueco del anterior (`DENTRO`); esos valores deben coincidir con `portal` y `entra` en `recorrido.js`. Papá Noel usa dos fotos, de lejos y de cerca (`PASEO` y `CERCA`), y `noel-ojos.jpg` para el parpadeo.
- `assets-src/fuego_sim.py` y `fuego.py`: las llamas. La primera las simula en 3D con Blender 4.3 (unos 3 minutos) y la segunda arma `site/img/fuego.webp`.
