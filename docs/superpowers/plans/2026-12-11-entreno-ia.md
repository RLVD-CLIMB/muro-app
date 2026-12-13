# Entreno: escalada, días del plan e inteligencia artificial

Estado (2026-12-11): entregas 1 a 5 hechas en `../muro-entreno`, sin commit ni publicar. La revisión mensual usa reglas fijas (sin IA). Falta decidir la IA.

## Decidido

- Se eligen los días de la semana. Al cambiarlos: «¿Reestructuro el plan?». Sí = se rehace desde hoy y lo hecho se queda. No = solo se mueven, añaden o quitan esos días.
- Quien tiene entrenador puede mover días sueltos. Reestructurar el plan entero lo hace su entrenador.
- «+ Escalada»: bloque, deportiva o largos. Grado, pegues y si salió (en largos, el grado de cada uno), más **dónde** (texto libre, p. ej. «Albarracín», «Ogoño», «Urduliz»). Lo marcado «¡Hecho!» en el muro cuenta solo.
- Se pueden indicar días fijos de escalada.
- Revisión cada 4 semanas: resumen y cambios propuestos; se aceptan o no. Test corto de máximos en la semana de descarga.
- El cuestionario se guarda (solo lo ve su dueño) y cada mes se pregunta por dolores.
- **Nada de IA de pago.** El plan lo calculan reglas fijas. La IA, si se añade, es gratuita: chat para quien se entrena solo.
- El entrenador no recibe recomendaciones de la IA, por ahora.
- La app y la IA nunca citan fuentes, documentos ni nombres de otras personas.

## Fin de semana en roca

Las tres juntas (hecho): semana con lo duro al principio; el jueves o viernes pregunta si sales y ajusta; el lunes, si el finde fue cargado, ofrece suavizar.

## Cuestionario ampliado

A lo que ya se pregunta se añade: disciplina principal (bloque, deportiva, largos), máximo a vista y trabajado en cada una, qué días entrena y qué días va a roca, objetivo y fecha, lesiones anteriores, horas de sueño y peso corporal (opcional; hace falta para las cargas con lastre).

Tests de partida, según nivel y sin dolor: colgarse en regleta de 20 mm (tiempo máximo), dominadas seguidas o con lastre, plancha. Principiantes y menores de 16: sin lastre.

## IA gratuita (por decidir)

Mirado el 2026-12-11:

| Opción | Gratis | Privacidad | Veredicto |
|---|---|---|---|
| Cloudflare Workers AI | 10.000 «neuronas» al día, unas 130–400 respuestas según el modelo; al pasarse, falla (no cobra) | No entrena con los datos ni los guarda | **Recomendada** |
| Groq | Plan gratuito con tope diario (las cifras de su web no dejan claro cuáles son las del plan gratis) | No guarda las conversaciones salvo fallos o abuso | Reserva |
| Gemini (Google) | Tiene capa gratuita | Sus condiciones exigen la versión de pago para usuarios en Europa | Descartada |
| Mistral | Modo gratuito | Según terceros, usa los datos para entrenar salvo que se desactive | Sin verificar |
| IA dentro del móvil | Sin límites ni servidor | Todo queda en el móvil | Descarga de cientos de MB; en iPhone ya hay problemas de memoria |

Fuentes: developers.cloudflare.com/workers-ai/platform/pricing y /data-usage, ai.google.dev/gemini-api/terms, console.groq.com/docs/your-data.

Propuesta: reglas fijas para el plan y un chat con Cloudflare a través de una función de Supabase. Se envía nivel, plan y resumen del mes, **sin nombre ni correo**. Tope de mensajes por persona y día. Ante dolor o lesión, remite a un fisio. El propietario crea la cuenta y la clave y la guarda como secreto.

### Opciones chinas (mirado el 2026-12-11)

Las apps de chat gratuitas (DeepSeek, Kimi, Z.ai) no se pueden meter en Spraywall: hace falta una API.

| Opción | Gratis | Datos | Veredicto |
|---|---|---|---|
| Qwen o GLM-4.7-Flash en Cloudflare | Dentro de las 10.000 neuronas diarias: unas 400–500 respuestas | Cloudflare no entrena ni los guarda | **Recomendada** |
| Z.ai directo (GLM-4.7-Flash, GLM-4.5-Flash) | Sin coste por uso; según terceros, una petición a la vez | Procesados en Singapur; la API no entrena con ellos | Reserva |
| Alibaba (Qwen directo) | Solo 90 días; después cobra | — | Descartada |
| DeepSeek | Sin plan gratis estable | Guarda en China; Italia lo bloqueó por protección de datos | Descartada |
| SiliconFlow | Modelos gratis | Pide identificación china | Descartada |

Fuentes: docs.z.ai (pricing y privacy-policy), alibabacloud.com/help/en/model-studio/new-free-quota, developers.cloudflare.com/workers-ai/platform/pricing, ai-regulation.com (DeepSeek).

### Las 5 mejores (revisión completa, 2026-12-11)

Respuestas al día estimadas con ~1.500 tokens de entrada y ~400 de salida.

1. **Cloudflare Workers AI** (elegida): 130–500 al día según modelo; no entrena ni guarda; al pasarse, falla sin cobrar.
2. Groq: unas 100 al día con gpt-oss-120b (200.000 tokens/día); no guarda salvo fallos o abuso.
3. OVHcloud AI Endpoints: sin registro, 2 por minuto por IP y modelo; alojado en la UE, no entrena.
4. Z.ai: modelos GLM Flash gratis; Singapur; según terceros, una petición a la vez.
5. OpenRouter: 50 al día; las condiciones dependen del proveedor de cada modelo.

Descartadas: Gemini (exige pago para usuarios europeos), NVIDIA (solo pruebas, no producción), Mistral (su documentación dice que el modo gratis ya no incluye API; corrige la tabla de arriba), Cohere (solo uso no comercial, 1.000 al mes), DeepSeek, Alibaba, SiliconFlow, ModelScope.

Fuentes: openrouter.ai/docs/api_reference/limits, docs.ovhcloud.com (ai-endpoints-capabilities), docs.mistral.ai/admin/billing-usage/usage-limits, console.groq.com/docs/rate-limits, NVIDIA API Trial Terms, github.com/mnfst/awesome-free-llm-apis.

## La app aprende sola (publicado 2026-12-11)

Sin IA externa, con reglas, solo en el plan que prepara la app:

1. Peso sesión a sesión según el esfuerzo apuntado (`src/lib/progression.ts`).
2. Memoria mensual: si no mejora y antes sí, vuelve a aquellos días y series (`history` en `src/lib/review.ts`).
3. «Me molesta» quita el ejercicio; «No me gusta» lo cambia (`src/training/applyOpinions.ts`). Lo quitado vuelve cuando en la revisión dice que no le molesta nada.
4. Punto débil (dedos, tracción o resistencia): una serie más.

Para más adelante: aprender de todos de forma anónima.

## Entregas

1. Apuntar escalada (con lugar). Hecha.
2. Días del plan. Hecha.
3. Cuestionario ampliado y guardado, y test de máximos en la descarga. Hecha. Falta: peso corporal y máximos a vista/trabajados.
4. Fin de semana. Hecha.
5. Revisión mensual con reglas fijas. Hecha.
6. Chat con la IA gratuita. Pendiente de decidir.
7. Aprendizaje anónimo entre usuarios. Pendiente.
