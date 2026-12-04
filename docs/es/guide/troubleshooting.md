# Solución de problemas

## macOS no deja abrir la app

Ver [Primer arranque](./install#primer-arranque-aviso-de-macos).

## «El servidor no responde»

1. Ve a **Ajustes → Motor** y comprueba que todos los componentes están en verde. Si falta alguno, pulsa **Instalar**.
2. Pulsa **Arrancar** y mira los logs del servidor debajo.
3. Comprueba en **Ajustes** que la URL es `http://localhost:8000` (u otro puerto libre en `localhost`).

Si otro programa ya ocupa ese puerto, cambia el puerto en la URL.

### Ver los logs de un servidor arrancado a mano

La app muestra todo lo que se escribe en `logs/server.log`, dentro de su carpeta de datos. Si arrancas el servidor desde la terminal, redirige su salida a ese fichero:

```bash
~/Library/Application\ Support/io.github.antoniovizuete.murmura/venv/bin/python -m mlx_audio.server --port 8000 2>&1 \
  | tee -a ~/Library/Application\ Support/io.github.antoniovizuete.murmura/logs/server.log
```

## La primera generación tarda mucho

Se está descargando el modelo (de 1 a 4 GB). Solo pasa la primera vez con cada modelo.

## El audio clonado empieza con trozos de la referencia

El audio de referencia termina de golpe o la transcripción no coincide. Ver [Consejos para un buen audio de referencia](./clone-voice#consejos-para-un-buen-audio-de-referencia).

## El audio se corta antes de terminar el texto

Sube **Max tokens** en [Opciones avanzadas](./advanced).

## La voz se traba, repite o inventa sonidos

Baja **Temperature** (p. ej. a 0.7) o sube un poco **Repetition penalty**.

## Empezar de cero

Cierra la app y borra `~/Library/Application Support/io.github.antoniovizuete.murmura/`. Se pierden las voces y el historial.
