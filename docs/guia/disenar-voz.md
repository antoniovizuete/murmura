# Diseñar voz

Usa el modelo **VoiceDesign** de Qwen3-TTS (solo existe en 1.7B): describes la voz y la crea desde cero.

## Cómo describirla

Escribe en **Descripción de la voz** edad, género, timbre, ritmo, acento y emoción. Por ejemplo:

- `A cheerful young female voice with high pitch and energetic tone.`
- `Hombre mayor, voz grave y rasgada, habla despacio y con calma.`
- `Narradora de documental, voz cálida, acento británico.`

Cuanto más concreta, más predecible. Las descripciones en inglés suelen dar mejores resultados.

## Reutilizar una voz diseñada

Cada generación sale con una voz algo distinta, aunque la descripción sea la misma. Para repetir una exacta:

- Fija la **Seed** en [Opciones avanzadas](./opciones-avanzadas): misma seed, misma descripción y mismo texto = mismo audio.
- O guarda un fragmento del resultado como voz en **Voces** y úsalo para [clonarla](./clonar-voz) con otros textos.
