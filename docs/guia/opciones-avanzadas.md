# Opciones avanzadas

Se abren en el panel derecho de **Generar** (**Mostrar opciones avanzadas**). Cada una tiene una ayuda (?) en la app. Los valores por defecto son los de Qwen3-TTS.

| Opción | Por defecto | Qué hace |
| --- | --- | --- |
| Temperature | 0.9 | Aleatoriedad. Más baja: más estable y monótona; más alta: más expresiva, pero puede trabarse o inventar sonidos. |
| Top P | 1.0 | Solo elige entre los tokens que suman esta probabilidad. Bajarlo hace la voz más conservadora. |
| Top K | 50 | Solo elige entre los K tokens más probables. Menos = más predecible. |
| Repetition penalty | 1.05 | Evita bucles y repeticiones. Al clonar con transcripción, el servidor usa como mínimo 1.5. |
| Max tokens | 8192 | Longitud máxima: 12 tokens ≈ 1 s, así que 8192 ≈ 11 min. Si el audio se corta, súbelo. |
| Seed | aleatoria | Misma seed y mismas opciones = mismo audio. Si la dejas vacía se usa una aleatoria, que queda guardada en el historial. |

## Streaming

Con **Streaming** activado, el audio empieza a sonar mientras se genera. **Intervalo (s)** marca cada cuánto llega un trozo nuevo.

## Generar con alternativa

En el desplegable junto a **Generar**, **Generar con alternativa** crea dos versiones (A y B) con seeds distintas. Escucha las dos y elige la que se guarda en el historial.

Tarda aproximadamente el doble que una generación normal.

## Limpiar

**Limpiar** borra el texto y el audio, pero mantiene la voz y las opciones.
