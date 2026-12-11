# Clonar voz

Usa el modelo **Base** de Qwen3-TTS: le das un audio de una persona y genera cualquier texto con esa voz.

## Guardar una voz

En **Voces → Nueva voz**:

1. Elige un audio (WAV o MP3) de **5 a 15 segundos**.
2. Recórtalo si hace falta: arrastra los extremos para quitar lo que sobra al principio o al final.
3. Escribe la **transcripción exacta** de lo que se oye.
4. **Guardar voz**.

Las voces se guardan en la base de datos local con el audio incluido, así que puedes borrar el fichero original.

## Llevar las voces a otro ordenador

En **Voces → Biblioteca**, **Exportar** guarda todas tus voces, con su audio, en un único fichero `.murmura-voices`. En el otro ordenador, Mac o Windows, **Importar** añade las voces de ese fichero. Las seeds favoritas de cada voz viajan con ella (sin sus muestras). Se salta cualquier voz con el mismo nombre y el mismo audio, así que importar el mismo fichero dos veces no duplica nada.

Entre Mac y Windows, las seeds favoritas no suenan igual: MLX y PyTorch generan audio distinto con la misma seed.

## Generar con la voz

En **Generar**, modo **Clonar voz**, elige la voz y escribe el texto.

**Usar la transcripción** (activado por defecto) le pasa al modelo el texto del audio de referencia. Suele copiar mejor la voz, pero exige que la transcripción coincida con lo que se oye. Si lo desactivas, el modelo clona solo a partir del timbre.

## Consejos para un buen audio de referencia

- Una sola persona, sin música ni ruido de fondo.
- Habla natural y clara, con el tono que quieres obtener.
- **Que no termine de golpe.** Si el audio se corta a mitad de palabra, el modelo tiende a «colar» trozos de la referencia al principio del resultado. Recorta hasta una pausa y deja unas décimas de silencio al final.
- Si quitas palabras al recortar, **edita la transcripción** para que coincida con lo que queda.

::: warning Si el resultado empieza con trozos de la referencia
Es casi siempre un final abrupto o una transcripción que no coincide. Recorta el final de la voz o desactiva **Usar la transcripción**.
:::

## Idioma

Elige el idioma del texto o déjalo en **Automático**. La voz se puede clonar en un idioma distinto al del audio de referencia.
