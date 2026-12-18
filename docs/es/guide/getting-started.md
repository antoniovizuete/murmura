# Primeros pasos

## 1. Instalar el entorno

La primera vez, ve a **Ajustes → Motor** y pulsa **Instalar**. Murmura instala, dentro de su carpeta de datos y sin tocar el Python del sistema:

1. [uv](https://docs.astral.sh/uv/) (solo si no lo tienes ya),
2. Python 3.12,
3. el motor de voz desde PyPI: `mlx-audio[tts,server]` en macOS; en Windows `qwen-tts` y PyTorch (con CUDA si tienes una GPU NVIDIA).

Al terminar arranca el servidor. El punto de la esquina inferior izquierda se pone verde: **Servidor activo**.

A partir de ahí, la app arranca el servidor al abrirse y lo para al cerrarse. Para actualizar el motor, vuelve a **Ajustes → Motor → Actualizar**.

## 2. Generar el primer audio

1. Ve a **Generar** y elige un modo: [Clonar voz](./clone-voice), [Voz predefinida](./preset-voices) o [Diseñar voz](./voice-design).
2. Escribe el texto en el recuadro inferior.
3. Pulsa **Generar**.

::: tip La primera vez tarda
Cada modelo se descarga la primera vez que se usa (de 1 a 4 GB). Las siguientes generaciones empiezan al momento.
:::

## 3. Historial

Cada audio generado se guarda en **Historial** con su texto y todas sus opciones (incluida la seed). Desde ahí puedes:

- escucharlo, descargarlo o borrarlo (también varios a la vez),
- recortarlo,
- **Restaurar en Generar**: vuelve a cargar el texto y las opciones exactas para repetirlo o ajustarlo.

## Ajustes

**Ajustes** tiene dos pestañas. **Motor**: el servidor (URL, arrancar/parar/reiniciar y su log), el modelo de cada modo (0.6B es más rápido; 1.7B suena mejor) y la instalación del motor. **App**: la versión instalada y las actualizaciones, el idioma de la interfaz y el tema. La app solo gestiona servidores en `localhost`; si apuntas a otro, tendrás que arrancarlo tú.
