# Opciones avanzadas

El botón **Opciones avanzadas** de la tarjeta **Voz** (en Generar y en Proyectos) las abre en un panel lateral. Cada una tiene una ayuda (?) en la app. Los valores por defecto son los de Qwen3-TTS.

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

## Seeds favoritas

Con la misma voz, cada seed da una entonación distinta. Cuando una te guste, pulsa **★** junto al resultado (o en el **Historial**), ponle un nombre («cálida», «narración»…) y guárdala como favorita de la voz.

- En **Voz**, junto a la voz, **Seed favorita** empieza en **Aleatoria** (una seed nueva cada vez) y lista por nombre las favoritas de la voz, con buscador: elige una para usar su seed. Al cambiar a una voz con favorita por defecto, se selecciona esa.
- Debajo de **Seed** aparecen como botones las favoritas de la voz elegida: pulsa una para usarla.
- En **Voces**, la **★** amarilla junto a una voz abre un panel lateral con sus seeds favoritas (las voces predefinidas con favoritas aparecen debajo de la biblioteca). Ahí puedes escuchar la muestra con la que se guardó cada una, renombrarla, borrarla o marcarla con ★ como **por defecto**: rellena la seed cada vez que eliges esa voz, en Generar y en Proyectos.

Si borras del **Historial** un audio cuya seed es favorita, te lo pregunta antes y también quita la favorita.

Funcionan con voces clonadas y predefinidas. Una seed no traslada un estilo de un texto a otro: con otro texto suele mantener un carácter parecido, pero no siempre.

## Limpiar

**Limpiar** borra el texto y el audio, pero mantiene la voz y las opciones.
