# Solución de problemas

## macOS no deja abrir la app

Ver [Primer arranque](./install#primer-arranque-aviso-de-macos).

## Windows: SmartScreen bloquea el instalador

El instalador no está firmado. Pulsa **Más información → Ejecutar de todas formas**. Solo hace falta la primera vez; las actualizaciones se instalan sin el aviso.

## Windows: generar va muy lento

Mira **Ajustes → Motor**: si la fila **GPU** dice *sin GPU NVIDIA*, el modelo funciona con el procesador. Usa los modelos 0.6B. Si tienes una GPU NVIDIA, actualiza su driver y pulsa **Actualizar qwen-tts** para que se instale PyTorch con CUDA.

## Windows: «CUDA out of memory» o «CUDA error: unknown error»

La GPU se ha quedado sin memoria. Cambia al modelo 0.6B en **Ajustes → Motor** y cierra otros programas que usen la GPU.

## «El servidor no responde»

1. Ve a **Ajustes → Motor** y comprueba que todos los componentes están en verde. Si falta alguno, pulsa **Instalar**.
2. Pulsa **Arrancar** y mira los logs del servidor debajo.
3. Comprueba en **Ajustes** que la URL es `http://localhost:8000` (u otro puerto libre en `localhost`).

Si otro programa ya ocupa ese puerto, cambia el puerto en la URL.

### Ver los logs de un servidor arrancado a mano

La app muestra todo lo que se escribe en `logs/server.log`, dentro de su carpeta de datos. Si arrancas el servidor desde la terminal, redirige su salida a ese fichero.

macOS (Terminal):

```bash
~/Library/Application\ Support/io.github.antoniovizuete.murmura/venv/bin/python -m mlx_audio.server --port 8000 2>&1 \
  | tee -a ~/Library/Application\ Support/io.github.antoniovizuete.murmura/logs/server.log
```

Windows (Símbolo del sistema; `murmura_server.py` existe en cuanto la app ha arrancado el servidor una vez):

```bat
cd /d "%APPDATA%\io.github.antoniovizuete.murmura"
venv\Scripts\python.exe murmura_server.py --port 8000 >> logs\server.log 2>&1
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

Cierra la app y borra `~/Library/Application Support/io.github.antoniovizuete.murmura/` (macOS) o `%APPDATA%\io.github.antoniovizuete.murmura\` (Windows). Se pierden las voces y el historial.
