-- Aviso de orden y descanso (capacidad de cada ejercicio), carácter de esfuerzo serie a serie
-- y los métodos que faltaban en la biblioteca base.

alter table public.exercises
  add column capacity text check (capacity in ('fuerza', 'potencia', 'resistencia', 'compensatorio'));

-- Lista de {"d": hechas, "p": posibles}, una por serie
alter table public.exercise_logs
  add column sets_done jsonb not null default '[]'
    check (case when jsonb_typeof(sets_done) = 'array' then jsonb_array_length(sets_done) <= 50 else false end
      and octet_length(sets_done::text) <= 2000);

update public.exercises set capacity = 'fuerza' where owner_id is null and name in (
  'Suspensión máxima 10"', 'Suspensión a una mano', 'Levantamiento de bloque', 'Suspensión en canto grande con lastre', 'Suspensión en canto mínimo sin lastre', 'Suspensión en barra o canto grande (iniciación)', 'Dominadas con lastre', 'Dominadas excéntricas', 'Bloqueos', 'Bloques al límite');
update public.exercises set capacity = 'potencia' where owner_id is null and name in (
  'Campus board');
update public.exercises set capacity = 'resistencia' where owner_id is null and name in (
  'Repeticiones 7"/3"', 'Suspensiones intermitentes', '4×4 en bloques', 'Circuito de resistencia', 'Escalada continua de baja intensidad', 'Intervalos intensos con recuperación activa');
update public.exercises set capacity = 'compensatorio' where owner_id is null and capacity is null and not is_test
  and category in ('empuje', 'core', 'piernas');

insert into public.exercises (owner_id, name, category, measure, is_test, description, evidence, min_level, capacity) values
  (null, 'Tracción con cargas máximas', 'tiron', 'kg', false,
   'Dominadas con lastre muy pesado: 4–6 series de 1–2 repeticiones al 95–100 % de tu máximo, con 3–5 min de descanso.',
   'Método del libro. Para cargas tan altas pide al menos año y medio de entrenamiento de fuerza. No contrastado con ensayos.', 'intermedio', 'fuerza'),
  (null, 'Tracción con cargas altas (iniciación a la fuerza máxima)', 'tiron', 'kg', false,
   '4–5 series de 3–5 repeticiones al 85–90 % de tu máximo, con 3–5 min de descanso.',
   'Versión del libro para quien empieza con fuerza máxima. No contrastado con ensayos.', null, 'fuerza'),
  (null, 'Bloqueos máximos', 'tiron', 'segundos', false,
   '5 series de 2 bloqueos de 3–6 s al máximo, con 3 min de descanso.',
   'Método isométrico del libro. No contrastado con ensayos.', 'intermedio', 'fuerza'),
  (null, 'Bloqueos hasta la fatiga', 'tiron', 'segundos', false,
   '3–5 series de 12–20 s al 60–90 % de tu máximo, con 3 min de descanso.',
   'Método isométrico del libro. No contrastado con ensayos.', null, 'fuerza'),
  (null, 'Potencia en campus controlando la velocidad', 'escalada', 'reps', false,
   'Sin fatiga previa. Para la serie cuando notes que la velocidad cae un 15–20 %, más o menos a la mitad de los movimientos que podrías. 3–5 min entre series.',
   'Criterio del libro. La idea de cortar por pérdida de velocidad tiene críticas como forma de medir la reserva. El campus se asocia a más lesiones de dedo.', 'avanzado', 'potencia'),
  (null, 'Bloques de fuerza (pasos largos o dinámicos)', 'escalada', 'grado', false,
   'Bloques de intensidad máxima con pasos largos o dinámicos, 3–5 min entre pegues.',
   'Método del libro; no hay ensayo concreto contrastado.', null, 'fuerza'),
  (null, 'Bloque en regletas con margen', 'escalada', 'grado', false,
   'Bloques en regleta quedándote cerca del máximo, por ejemplo 5 movimientos de 6 posibles (CE 5(6)). Descansa 3–5 min.',
   'Ejemplo de carácter de esfuerzo del libro. No contrastado con ensayos.', 'intermedio', 'fuerza'),
  (null, 'Resistencia por intervalos largos', 'escalada', 'segundos', false,
   '2–8 series de 4–20 min a intensidad moderada, con 45 s–3 min entre series. Entre 8 y 60 min en total según tu nivel.',
   'Método interválico extensivo del libro; volumen orientativo, sin ensayo concreto contrastado.', null, 'resistencia'),
  (null, 'Escalada intermitente de baja intensidad', 'escalada', 'segundos', false,
   'Escala contra un cronómetro fijo y baja en cuanto el esfuerzo pase de 2 sobre 5.',
   'Propuesta del libro para niveles bajos. No contrastado con ensayos.', null, 'resistencia'),
  (null, 'Entrenamiento con oclusión (BFR)', 'escalada', 'segundos', false,
   'Con manguitos, 3–5 series de 30–60 s al 20–40 % de intensidad, 10–15 min en total, 2–3 veces por semana. No lo hagas si tienes riesgo cardiovascular o de trombosis.',
   'Aparece en el libro. No lo he contrastado: consulta a un sanitario y hazlo solo con supervisión.', 'avanzado', 'resistencia'),
  (null, 'Fuerza-hipertrofia con margen', 'empuje', 'reps', false,
   'Series de 8 repeticiones pudiendo hacer unas 16–18 (CE 8(16)).',
   'Ejemplo de carácter de esfuerzo del libro. No contrastado con ensayos.', null, 'compensatorio'),
  (null, 'Circuito de fuerza general', 'core', 'reps', false,
   'Varios ejercicios seguidos con mucho margen, por ejemplo 8 repeticiones pudiendo hacer 20 (CE 8(20)).',
   'Ejemplo de carácter de esfuerzo del libro. No contrastado con ensayos.', null, 'compensatorio'),
  (null, 'Activación antes del máximo (PAP)', 'calentamiento', 'libre', false,
   'Tras calentar: 1–5 series de 3–4 repeticiones de menos de 3 s por encima del 85 % del máximo, 3 min entre series, y espera 7–12 min antes de lo principal.',
   'El libro la reserva a nivel avanzado. No lo he contrastado con ensayos.', 'avanzado', null),
  (null, 'Vuelta a la calma en travesía', 'movilidad', 'libre', false,
   'Travesías muy fáciles de 15–20 movimientos para terminar la sesión.',
   'Propuesta del libro; sin ensayo concreto contrastado.', null, null);
