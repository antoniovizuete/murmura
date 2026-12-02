# Proyectos

Para textos largos o series de audios relacionados (un audiolibro, un curso, las locuciones de un vídeo). El texto se trocea en **fragmentos**, cada uno se genera por separado y, si uno sale mal, solo regeneras ese.

## Crear un proyecto

1. Ve a **Proyectos**, escribe un nombre y pulsa **Crear**.
2. Elige el modo y la voz igual que en **Generar**: [clonar](./clone-voice), [predefinida](./preset-voices) o [diseñada](./voice-design). Las [opciones avanzadas](./advanced) se aplican a todos los fragmentos.
3. Los ajustes se guardan solos.

::: tip
Fija una **Seed** en las opciones avanzadas para que todos los fragmentos suenen igual de consistentes.
:::

## Añadir texto

Pega el texto en **Añadir texto** y pulsa **Trocear y añadir**:

- Cada párrafo (separado por una línea en blanco) es un fragmento.
- Los párrafos de más de 500 caracteres se parten por frases: Qwen3-TTS pierde calidad con textos largos.

Después puedes editar cada fragmento, **partirlo en el cursor**, **unirlo con el siguiente**, moverlo o eliminarlo.

## Generar

**Generar pendientes** procesa, uno detrás de otro, los fragmentos sin audio o **desactualizados** (editados después de generarlos). Puedes cambiar de página mientras tanto; al terminar recibes una notificación si no estás mirando.

Si un fragmento falla, se marca con **Error** y la cola sigue. Mientras un proyecto genera, el botón de **Generar** queda desactivado (y al revés): solo hay una GPU.

## Revisar tomas

Cada vez que regeneras un fragmento se guarda una **toma** nueva y pasa a ser la elegida. Si la anterior era mejor, vuelve a ella con el selector de tomas.

Las tomas de los proyectos no aparecen en el **Historial**.

## Exportar

Pulsa **Exportar**, elige qué quieres y la carpeta:

- **Un WAV por fragmento**: `nombre-01.wav`, `nombre-02.wav`…
- **Un único WAV**: `nombre.wav`, con el silencio que indiques entre fragmentos (300 ms por defecto).

Todos los fragmentos necesitan audio antes de exportar.
