import type { Anim, Key, P, Pose, Prop } from './engine.ts'

const FS: Pose = { sc: [0, 56], hc: [0, 112], hL: [-19, 128], hR: [19, 128], fL: [-10, 180], fR: [10, 180] }
const SS: Pose = { sc: [0, 56], hc: [0, 112], hL: [4, 126], hR: [4, 126], fL: [-5, 180], fR: [5, 180] }
const F = (o: Partial<Pose>): Pose => ({ ...FS, ...o })
const S = (o: Partial<Pose>): Pose => ({ ...SS, ...o })
const floor: Prop = { k: 'floor', y: 190 }
const cyc = (...k: [number, Pose][]): Key[] => k
/** Sube y baja: p0 → p1 (aguanta entre a y b) → p0. */
const updown = (p0: Pose, p1: Pose, a = 0.45, b = 0.55): Key[] => [[0, p0], [a, p1], [b, p1], [1, p0]]
const circle = (n: number, f: (th: number) => Pose): Key[] => Array.from({ length: n + 1 }, (_, i) => [i / n, f((2 * Math.PI * i) / n)] as Key)

// ---- colgados
const HANG = F({ sc: [0, 68], hc: [0, 124], hL: [-20, 0], hR: [20, 0], fL: [-7, 186], fR: [7, 186] })
const edge: Prop = { k: 'bar', y: 0, edge: true }
const hang = (o: { plate?: boolean; one?: boolean; dur?: number; cue: string }): Anim => {
  const base = o.one ? { ...HANG, sc: [6, 68] as P, hc: [4, 124] as P, hL: [-18, 64] as P, hR: [6, 0] as P } : HANG
  const tense = { ...base, sc: [base.sc[0], 63] as P }
  return { view: 'front', dur: o.dur ?? 4, keys: cyc([0, base], [0.2, tense], [0.8, tense], [1, base]), hold: true, cue: o.cue, props: [edge, ...(o.plate ? [{ k: 'plate', on: 'hc', dy: 12, r: 10 } as Prop] : [])] }
}
const intermittent = (): Anim => ({ view: 'front', dur: 4, keys: cyc([0, HANG], [0.15, { ...HANG, sc: [0, 63] }], [0.6, { ...HANG, sc: [0, 63] }], [0.7, { ...F({ sc: [0, 70], hc: [0, 126], hL: [-20, 8], hR: [20, 8], fL: [-12, 188], fR: [12, 188] }) }], [0.95, HANG], [1, HANG]), cue: 'Cuelga el tiempo indicado, suelta y descansa; repite.', props: [edge, floor] })
const assist = (): Anim => {
  const a = F({ sc: [0, 68], hc: [0, 124], hL: [-20, 0], hR: [20, 0], fL: [-12, 184], fR: [12, 184] })
  const b = { ...a, fL: [-9, 184] as P, fR: [9, 184] as P }
  const c = { ...a, fL: [-7, 168] as P, fR: [7, 168] as P }
  return { view: 'front', dur: 6, keys: cyc([0, a], [0.3, b], [0.5, c], [0.75, c], [0.9, a], [1, a]), hold: true, cue: 'Cuelga con los pies apoyados y ve quitándoles carga en cada serie.', props: [edge, floor] }
}
const passive = (): Anim => ({ view: 'front', dur: 4, keys: cyc([0, HANG], [0.5, { ...HANG, sc: [0, 70] }], [1, HANG]), hold: true, cue: 'Cuelga relajado, sin encoger los hombros.', props: [{ k: 'bar', y: 0, w: 70 }] })
const scap = (): Anim => ({ view: 'front', dur: 3, keys: cyc([0, { ...HANG, sc: [0, 70] }], [0.5, { ...HANG, sc: [0, 58] }], [1, { ...HANG, sc: [0, 70] }]), cue: 'Brazos rectos: sube y baja los hombros hacia las orejas y de vuelta.', props: [{ k: 'bar', y: 0, w: 70 }] })

// ---- tracción
const H2 = F({ sc: [0, 68], hc: [0, 124], hL: [-30, 0], hR: [30, 0], fL: [-9, 188], fR: [9, 188] })
const TOP = F({ sc: [0, 12], hc: [0, 68], hL: [-30, 0], hR: [30, 0], fL: [-15, 132], fR: [15, 132] })
const MID = F({ sc: [0, 40], hc: [0, 96], hL: [-30, 0], hR: [30, 0], fL: [-12, 160], fR: [12, 160] })
const bar0: Prop = { k: 'bar', y: 0, w: 70 }
const pull = (o: { plate?: boolean; mode?: 'up' | 'ecc' | 'lock'; dur?: number; cue: string }): Anim => ({
  view: 'front', dur: o.dur ?? 4,
  keys: o.mode === 'ecc' ? updown(H2, TOP, 0.15, 0.25) : o.mode === 'lock' ? updown(H2, MID, 0.3, 0.7) : updown(H2, TOP),
  hold: o.mode === 'lock', cue: o.cue, props: [bar0, ...(o.plate ? [{ k: 'plate', on: 'hc', dy: 12, r: 10 } as Prop] : [])],
})
const lever = (): Anim => ({
  view: 'side', dur: 5, hold: false, cue: 'Colgado, lleva las rodillas al pecho y eleva las caderas hasta dejar el cuerpo horizontal.',
  keys: cyc([0, S({ sc: [0, 72], hc: [0, 128], hL: [0, 0], hR: [0, 0], fL: [0, 190], fR: [4, 190] })], [0.45, S({ sc: [0, 72], hc: [-30, 78], hL: [0, 0], hR: [0, 0], fL: [-36, 100], fR: [-32, 100] })], [0.6, S({ sc: [0, 72], hc: [-30, 78], hL: [0, 0], hR: [0, 0], fL: [-36, 100], fR: [-32, 100] })], [1, S({ sc: [0, 72], hc: [0, 128], hL: [0, 0], hR: [0, 0], fL: [0, 190], fR: [4, 190] })]),
  props: [{ k: 'bar', y: 0, w: 8 }],
})
const row = (): Anim => ({
  view: 'side', dur: 4, cue: 'Espalda recta e inclinada: lleva la barra al abdomen y baja con control.',
  keys: updown(S({ sc: [34, 92], hc: [-6, 110], hL: [30, 140], hR: [30, 140], fL: [-8, 186], fR: [2, 186] }), S({ sc: [34, 92], hc: [-6, 110], hL: [22, 108], hR: [22, 108], fL: [-8, 186], fR: [2, 186] })),
  props: [floor, { k: 'plate', on: 'hR', r: 8 }],
})

// ---- empuje
const pushup = (): Anim => ({
  view: 'side', dur: 3.5, cue: 'Cuerpo en línea recta: baja el pecho al suelo y empuja.', leg: [0, 1], arm: [-1, 0.3],
  keys: updown(S({ sc: [24, 118], hc: [-16, 150], hL: [30, 186], hR: [30, 186], fL: [-80, 188], fR: [-76, 188] }), S({ sc: [26, 166], hc: [-16, 174], hL: [30, 186], hR: [30, 186], fL: [-80, 188], fR: [-76, 188] }), 0.5, 0.6),
  props: [floor],
})
const dips = (): Anim => ({
  view: 'front', dur: 3.5, cue: 'Baja hasta que los codos formen 90° y sube sin encoger los hombros.',
  keys: updown(F({ sc: [0, 30], hc: [0, 86], hL: [-22, 96], hR: [22, 96], fL: [-9, 150], fR: [9, 150] }), F({ sc: [0, 62], hc: [0, 118], hL: [-22, 96], hR: [22, 96], fL: [-9, 176], fR: [9, 176] })),
  props: [{ k: 'box', x: -36, y: 96, w: 28, h: 6 }, { k: 'box', x: 8, y: 96, w: 28, h: 6 }],
})
const bench = (): Anim => ({
  view: 'side', dur: 4, cue: 'Tumbado: baja la barra al pecho y empújala hacia arriba.', leg: [0.3, -1], arm: [-1, 0],
  keys: updown(S({ sc: [-34, 140], hc: [14, 140], hL: [-34, 68], hR: [-34, 68], fL: [34, 186], fR: [40, 186] }), S({ sc: [-34, 140], hc: [14, 140], hL: [-34, 120], hR: [-34, 120], fL: [34, 186], fR: [40, 186] })),
  props: [floor, { k: 'box', x: -76, y: 148, w: 110, h: 10 }, { k: 'plate', on: 'hR', r: 8 }],
})
const ohp = (): Anim => ({
  view: 'front', dur: 3.5, cue: 'De pie, empuja la barra por encima de la cabeza y baja a los hombros.',
  keys: updown(F({ hL: [-22, 46], hR: [22, 46] }), F({ hL: [-18, -18], hR: [18, -18] })),
  props: [floor, { k: 'link', a: 'hL', b: 'hR', plates: true }],
})
const extRot = (): Anim => ({
  view: 'front', dur: 3, cue: 'Codo pegado al cuerpo: abre el antebrazo hacia fuera estirando la goma.',
  keys: updown(F({ hL: [-6, 100], hR: [6, 100] }), F({ hL: [-6, 100], hR: [40, 96] })),
  props: [floor, { k: 'link', a: 'hL', b: 'hR' }],
})

// ---- core
const FLAT: Pose = S({ sc: [22, 146], hc: [-18, 164], hL: [34, 186], hR: [34, 186], fL: [-70, 188], fR: [-66, 188] })
const plank = (): Anim => ({ view: 'side', dur: 4, hold: true, cue: 'Antebrazos y puntas: cuerpo recto, abdomen firme.', leg: [0, 1], arm: [-1, 0.2], keys: cyc([0, FLAT], [0.5, { ...FLAT, sc: [22, 144], hc: [-18, 162] }], [1, FLAT]), props: [floor] })
const hollow = (): Anim => ({
  view: 'side', dur: 4, hold: true, cue: 'Tumbado: despega hombros y piernas, lumbar pegada al suelo.', leg: [0.3, -1],
  keys: updown(S({ sc: [-34, 184], hc: [6, 184], hL: [-80, 184], hR: [-80, 184], fL: [50, 186], fR: [54, 186] }), S({ sc: [-30, 166], hc: [2, 184], hL: [-72, 164], hR: [-72, 164], fL: [52, 160], fR: [56, 160] }), 0.3, 0.75), props: [floor],
})
const hangSide = S({ sc: [0, 72], hc: [0, 128], hL: [0, 0], hR: [0, 0], fL: [0, 190], fR: [4, 190] })
const legRaise = (): Anim => ({
  view: 'side', dur: 3.5, cue: 'Colgado, sube las piernas rectas hasta la horizontal y baja sin balanceo.',
  keys: updown(hangSide, S({ sc: [0, 72], hc: [0, 128], hL: [0, 0], hR: [0, 0], fL: [62, 128], fR: [64, 130] })), props: [{ k: 'bar', y: 0, w: 8 }],
})
const wheel = (): Anim => ({
  view: 'side', dur: 4, cue: 'De rodillas, rueda hacia delante sin hundir la lumbar y vuelve.', arm: [0.2, 1], leg: [1, 0.2],
  keys: updown(S({ sc: [-10, 118], hc: [-30, 152], hL: [14, 184], hR: [14, 184], fL: [-36, 186], fR: [-32, 186] }), S({ sc: [54, 166], hc: [10, 170], hL: [86, 186], hR: [86, 186], fL: [-36, 186], fR: [-32, 186] })),
  props: [floor, { k: 'plate', on: 'hR', r: 7, dy: 2 }],
})

// ---- piernas
const squat = (o: { box?: boolean; dur?: number; cue: string; hold?: boolean }): Anim => ({
  view: 'side', dur: o.dur ?? 4, cue: o.cue, hold: o.hold,
  keys: updown(S({ hL: [24, 70], hR: [24, 70] }), S({ sc: [12, 94], hc: [-22, 130], hL: [28, 94], hR: [28, 94], fL: [-6, 184], fR: [6, 184] })),
  props: [floor, ...(o.box ? [{ k: 'box', x: -60, y: 134, w: 36, h: 56 } as Prop] : [])],
})
const deadlift = (small?: boolean): Anim => ({
  view: 'side', dur: 4, cue: small ? 'Levanta el bloque con los dedos, espalda recta, y deja de nuevo.' : 'Espalda recta: empuja el suelo con las piernas y estira cadera y rodillas.',
  keys: updown(S({ hL: [8, 126], hR: [8, 126] }), S({ sc: [38, 92], hc: [-24, 116], hL: [22, 164], hR: [22, 164], fL: [-6, 184], fR: [6, 184] })),
  props: [floor, { k: 'plate', on: 'hR', r: small ? 6 : 12 }],
})
const pistol = (): Anim => ({
  view: 'side', dur: 4.5, cue: 'Sobre una pierna: baja con control, la otra extendida delante.',
  keys: updown(S({ hL: [30, 82], hR: [30, 82], fL: [34, 160], fR: [0, 184] }), S({ sc: [18, 98], hc: [-20, 136], hL: [44, 98], hR: [44, 98], fL: [40, 168], fR: [0, 184] })),
  props: [floor],
})
const lunge = (): Anim => ({
  view: 'side', dur: 4, cue: 'Da un paso atrás y baja la rodilla; recorta el rango si duele.',
  keys: updown(S({}), S({ sc: [4, 92], hc: [0, 146], fL: [-56, 186], fR: [14, 184] })), props: [floor],
})
const bridge = (): Anim => ({
  view: 'side', dur: 3.5, cue: 'Tumbado, sube las caderas apretando glúteos y mantén 1 segundo.', leg: [0.3, -1],
  keys: updown(S({ sc: [-52, 184], hc: [-4, 184], hL: [-20, 186], hR: [-20, 186], fL: [24, 188], fR: [30, 188] }), S({ sc: [-52, 184], hc: [-8, 150], hL: [-20, 186], hR: [-20, 186], fL: [24, 188], fR: [30, 188] })),
  props: [floor],
})
const heel = (): Anim => ({
  view: 'side', dur: 3, cue: 'Sube de puntillas despacio y baja con control.',
  keys: updown(S({}), S({ sc: [0, 47], hc: [0, 103], fL: [-5, 170], fR: [5, 170] })), props: [floor],
})
const kneeExt = (): Anim => ({
  view: 'side', dur: 4, hold: true, cue: 'Sentado, estira la rodilla y mantén 2 segundos arriba.', leg: [0, -1],
  keys: updown(S({ sc: [-22, 72], hc: [-20, 128], hL: [-4, 120], hR: [-4, 120], fL: [24, 186], fR: [28, 186] }), S({ sc: [-22, 72], hc: [-20, 128], hL: [-4, 120], hR: [-4, 120], fL: [52, 134], fR: [56, 134] })),
  props: [floor, { k: 'box', x: -44, y: 134, w: 44, h: 56 }],
})
const boxJump = (): Anim => {
  const A = S({ sc: [-34, 56], hc: [-34, 112], hL: [-30, 126], hR: [-30, 126], fL: [-38, 184], fR: [-30, 184] })
  const B = S({ sc: [-22, 98], hc: [-50, 132], hL: [-30, 120], hR: [-30, 120], fL: [-38, 184], fR: [-30, 184] })
  const C = S({ sc: [8, 36], hc: [8, 92], hL: [20, 70], hR: [20, 70], fL: [30, 138], fR: [36, 138] })
  const D = S({ sc: [46, 28], hc: [46, 84], hL: [50, 100], hR: [50, 100], fL: [42, 150], fR: [52, 150] })
  return { view: 'side', dur: 4, cue: 'Salta a la caja con los dos pies, aterriza suave y baja andando.', keys: cyc([0, A], [0.15, B], [0.3, C], [0.42, D], [0.65, D], [0.85, A], [1, A]), props: [floor, { k: 'box', x: 20, y: 150, w: 56, h: 40 }] }
}

// ---- escalada
const feetHolds = (on = false): [number, number, boolean?][] => [[-20, 178, on], [20, 178, on], [14, 150, on], [-14, 138, on]]
const handHolds: [number, number][] = [[-24, 30], [24, 30], [26, -16], [-20, -10]]
const climb = (o: { power?: boolean; feet?: boolean; cue: string; dur?: number }): Anim => {
  const r = o.power ? 1.35 : 1
  const K0 = F({ hL: [-24, 30], hR: [24, 30], fL: [-20, 178], fR: [20, 178], sc: [0, 70], hc: [0, 124] })
  const K1 = F({ hL: [-24, 30], hR: [26 * r, -16], fL: [-20, 178], fR: [14, 150], sc: [6, 58], hc: [2, 114] })
  const K2 = F({ hL: [-20 * r, -10], hR: [26 * r, -16], fL: [-14, 138], fR: [14, 150], sc: [2, 38], hc: [0, 96] })
  return { view: 'front', dur: o.dur ?? 6, cue: o.cue, keys: cyc([0, K0], [0.25, K1], [0.45, K2], [0.6, K2], [0.8, K1], [1, K0]), props: [{ k: 'wall' }, { k: 'holds', at: [...handHolds.map(([x, y]) => [x, y] as [number, number, boolean?]), ...feetHolds(o.feet)] }] }
}
const traverse = (dur = 8, cue = 'Avanza de lado alternando manos y pies, con calma.'): Anim => {
  const sx = (x: number) => x - 15
  const T = (hl: number, hr: number, fl: number, fr: number, sc: number, hc: number): Pose => F({ hL: [sx(hl), 20], hR: [sx(hr), 20], fL: [sx(fl), 172], fR: [sx(fr), 172], sc: [sx(sc), 66], hc: [sx(hc), 120] })
  const t0 = T(-15, 15, -15, 15, 0, 0), t1 = T(-15, 45, -15, 15, 12, 8), t2 = T(-15, 45, -15, 45, 14, 16), t3 = T(15, 45, -15, 45, 30, 26), t4 = T(15, 45, 15, 45, 30, 30)
  const holds: [number, number][] = []
  for (let x = -45; x <= 75; x += 30) holds.push([sx(x), 20])
  const feet: [number, number][] = []
  for (let x = -45; x <= 75; x += 30) feet.push([sx(x), 172])
  return { view: 'front', dur, cue, keys: cyc([0, t0], [0.1, t1], [0.2, t2], [0.3, t3], [0.4, t4], [0.52, t4], [0.62, t3], [0.72, t2], [0.82, t1], [0.92, t0], [1, t0]), props: [{ k: 'wall' }, { k: 'holds', at: [...holds, ...feet].filter(([x]) => Math.abs(x) < 82) }] }
}
const campus = (): Anim => {
  const A = F({ sc: [0, 78], hc: [0, 134], hL: [-12, 10], hR: [12, 10], fL: [-5, 190], fR: [5, 190] })
  const B = F({ sc: [6, 52], hc: [4, 108], hL: [-12, 10], hR: [12, -30], fL: [-8, 168], fR: [6, 168] })
  const C = F({ sc: [0, 36], hc: [0, 92], hL: [-12, -30], hR: [12, -30], fL: [-8, 150], fR: [8, 150] })
  return { view: 'front', dur: 5, cue: 'Colgado de las regletas, sube una mano y luego la otra sin impulso.', keys: cyc([0, A], [0.25, B], [0.45, C], [0.6, C], [0.85, A], [1, A]), props: [{ k: 'bar', y: -30, w: 24 }, { k: 'bar', y: 10, w: 24 }, { k: 'bar', y: 50, w: 24 }] }
}

// ---- movilidad
const shoulderCircles = (): Anim => ({
  view: 'side', dur: 4, cue: 'Hombros hacia delante, arriba, atrás y abajo, en círculos amplios.',
  keys: circle(10, (th) => { const sc: P = [6 * Math.cos(th), 56 + 6 * Math.sin(th)]; return S({ sc, hL: [sc[0] + 4, 128], hR: [sc[0] + 4, 128] }) }), props: [floor],
})
const passThrough = (): Anim => ({
  view: 'front', dur: 5, cue: 'Banda con las manos separadas: pásala por encima de la cabeza hacia atrás y vuelve.',
  keys: cyc([0, F({ hL: [-30, 120], hR: [30, 120] })], [0.35, F({ hL: [-36, -12], hR: [36, -12] })], [0.6, F({ hL: [-34, 94], hR: [34, 94] })], [1, F({ hL: [-30, 120], hR: [30, 120] })]),
  props: [floor, { k: 'link', a: 'hL', b: 'hR' }],
})
const wallSlides = (): Anim => ({
  view: 'front', dur: 4, cue: 'Espalda en la pared: sube y baja los brazos pegados, codos a 90°.',
  keys: updown(F({ hL: [-34, 40], hR: [34, 40] }), F({ hL: [-24, -14], hR: [24, -14] })), props: [{ k: 'wall' }, floor],
})
const childPose = (): Anim => ({
  view: 'side', dur: 6, hold: true, cue: 'Siéntate sobre los talones y estira los brazos hacia delante respirando hondo.', arm: [0, 1], leg: [1, 0],
  keys: updown(S({ sc: [-26, 98], hc: [-30, 150], hL: [-10, 130], hR: [-10, 130], fL: [-48, 186], fR: [-44, 186] }), S({ sc: [20, 172], hc: [-34, 170], hL: [66, 186], hR: [70, 186], fL: [-48, 186], fR: [-44, 186] }), 0.4, 0.8), props: [floor],
})
const QUAD = S({ sc: [14, 138], hc: [-30, 138], hL: [24, 186], hR: [24, 186], fL: [-50, 186], fR: [-46, 186] })
const thoracic = (): Anim => ({
  view: 'side', dur: 5, cue: 'En cuadrupedia, abre un brazo hacia el techo siguiendo la mano con la mirada.', arm: [0, 1], leg: [1, 0.2],
  keys: updown(QUAD, { ...QUAD, sc: [12, 130], hR: [8, 90], tilt: -40 }), props: [floor],
})
const catcow = (): Anim => ({
  view: 'side', dur: 5, cue: 'Redondea la espalda mirando al ombligo y luego arquéala mirando al frente.', arm: [0, 1], leg: [1, 0.2],
  keys: cyc([0, { ...QUAD, hc: [-30, 126], sc: [14, 134], tilt: 40 }], [0.5, { ...QUAD, hc: [-30, 150], sc: [14, 144], tilt: -35 }], [1, { ...QUAD, hc: [-30, 126], sc: [14, 134], tilt: 40 }]), props: [floor],
})
const n9090 = (): Anim => ({
  view: 'front', dur: 5, cue: 'Sentado con las rodillas a 90°, gira las piernas al otro lado sin usar las manos.', 
  keys: cyc([0, F({ sc: [0, 122], hc: [0, 178], hL: [-30, 182], hR: [30, 182], fL: [-58, 186], fR: [40, 150] })], [0.5, F({ sc: [0, 122], hc: [0, 178], hL: [-30, 182], hR: [30, 182], fL: [-40, 150], fR: [58, 186] })], [1, F({ sc: [0, 122], hc: [0, 178], hL: [-30, 182], hR: [30, 182], fL: [-58, 186], fR: [40, 150] })]), props: [floor],
})
const frog = (): Anim => ({
  view: 'front', dur: 6, hold: true, cue: 'Rodillas abiertas y caderas atrás: baja el pecho hacia el suelo y respira.',
  keys: updown(F({ sc: [0, 126], hc: [0, 170], hL: [-22, 186], hR: [22, 186], fL: [-60, 186], fR: [60, 186] }), F({ sc: [0, 152], hc: [0, 176], hL: [-24, 186], hR: [24, 186], fL: [-62, 186], fR: [62, 186] }), 0.4, 0.85), props: [floor],
})
const pigeon = (): Anim => ({
  view: 'side', dur: 6, hold: true, cue: 'Una pierna doblada delante, la otra estirada atrás; inclínate hacia delante.', arm: [0, 1],
  keys: updown(S({ sc: [-4, 112], hc: [-4, 168], hL: [14, 186], hR: [14, 186], fL: [30, 186], fR: [-72, 188] }), S({ sc: [30, 152], hc: [-4, 170], hL: [56, 186], hR: [58, 186], fL: [30, 186], fR: [-72, 188] }), 0.4, 0.85), props: [floor],
})
const lungeRot = (): Anim => ({
  view: 'side', dur: 5, cue: 'Zancada baja con una mano en el suelo: abre el otro brazo hacia el techo.', arm: [0, 1],
  keys: updown(S({ sc: [24, 100], hc: [0, 146], hL: [30, 186], hR: [30, 186], fL: [-56, 186], fR: [30, 186] }), S({ sc: [24, 100], hc: [0, 146], hL: [30, 186], hR: [20, 80], fL: [-56, 186], fR: [30, 186], tilt: -30 })), props: [floor],
})
const hipCircles = (): Anim => ({
  view: 'front', dur: 5, cue: 'Apoyado en la pared, dibuja círculos con la rodilla y el pie lateral sin mover la pelvis.',
  keys: circle(10, (th) => F({ hL: [-50, 70], fL: [-8, 184], fR: [22 + 10 * Math.cos(th), 148 + 10 * Math.sin(th)] })), props: [{ k: 'wallv', x: -56 }, floor],
})
const forearm = (): Anim => {
  const k = (fa: number): Pose => ({ ...S({ hR: [68, 62], hL: [68 + 18 * Math.cos((fa * Math.PI) / 180) - 4, 62 + 18 * Math.sin((fa * Math.PI) / 180) + 2], sc: [0, 58], hc: [-2, 112], fL: [-4, 182], fR: [6, 182] }), fa })
  return { view: 'side', dur: 8, hold: true, cue: 'Brazo estirado: con la otra mano tira de los dedos hacia atrás y luego hacia abajo.', arm: [0, 1], keys: cyc([0, k(0)], [0.12, k(-70)], [0.45, k(-70)], [0.55, k(0)], [0.62, k(70)], [0.95, k(70)], [1, k(0)]), props: [floor] }
}
const chest = (): Anim => ({
  view: 'side', dur: 6, hold: true, cue: 'Antebrazo en el marco de la puerta: da un paso y gira el pecho hasta notar el estiramiento.', arm: [-1, 0],
  keys: updown(S({ hR: [38, 52], hL: [38, 52], fR: [16, 184] }), S({ sc: [10, 58], hc: [-2, 112], hR: [38, 52], hL: [38, 52], fR: [22, 184], fL: [-8, 182] }), 0.4, 0.85), props: [{ k: 'wallv', x: 44 }, floor],
})
const deepSquat = (): Anim => ({
  view: 'side', dur: 6, hold: true, cue: 'Sentadilla profunda con apoyo: talones en el suelo, pecho alto.',
  keys: updown(S({ hL: [36, 100], hR: [36, 100] }), S({ sc: [14, 110], hc: [-14, 150], hL: [36, 100], hR: [36, 100], fL: [-6, 186], fR: [6, 186] }), 0.4, 0.85), props: [{ k: 'wallv', x: 44 }, floor],
})
// ---- calentamiento / cardio
const jack = (): Anim => ({
  view: 'front', dur: 1.4, cue: 'Salta abriendo piernas y brazos a la vez, a ritmo suave.',
  keys: cyc([0, F({})], [0.5, F({ hL: [-36, -8], hR: [36, -8], fL: [-34, 182], fR: [34, 182], sc: [0, 52], hc: [0, 108] })], [1, F({})]), props: [floor],
})
const run = (dur: number): Anim => {
  const A = S({ sc: [6, 56], hc: [0, 112], hL: [22, 92], hR: [-20, 92], fL: [-28, 164], fR: [24, 180] })
  const B = S({ sc: [6, 52], hc: [0, 108], hL: [2, 100], hR: [2, 100], fL: [-6, 150], fR: [6, 168] })
  const C = S({ sc: [6, 56], hc: [0, 112], hL: [-20, 92], hR: [22, 92], fL: [24, 180], fR: [-28, 164] })
  const D = S({ sc: [6, 52], hc: [0, 108], hL: [2, 100], hR: [2, 100], fL: [6, 168], fR: [-6, 150] })
  return { view: 'side', dur, cue: 'Alterna andar y correr a ritmo cómodo; si duelen las rodillas, solo anda.', keys: cyc([0, A], [0.25, B], [0.5, C], [0.75, D], [1, A]), props: [floor] }
}

/** La misma animación 2D con otro texto (y, si se aguanta la postura, sin contar repeticiones) */
const as = (base: Anim, cue: string, hold = false): Anim => ({ ...base, cue, hold })
const HOLD = true
const arms = () => hang({ cue: '' }), wall = () => climb({ cue: '' }), legs = () => squat({ cue: '' })

/** Nombre del ejercicio → animación 2D (reserva) y figura 3D (`figure/clips/<id>.bin`). Lo concreto va antes que lo general. */
const RULES: [RegExp, () => Anim, string][] = [
  // Los que tienen figura 3D propia
  [/mano abierta/, () => as(arms(), 'Dedos estirados sobre la regleta, sin cerrar el pulgar; hombros activos.', HOLD), 'mano_abierta'],
  [/suspensi[oó]n con pies/, assist, 'asistida'],
  [/extensi[oó]n de mu[ñn]eca/, () => as(forearm(), 'Antebrazo apoyado: sube el dorso de la mano despacio y baja controlando.'), 'muneca'],
  [/escapular(es)? colgad/, () => as(scap(), 'Colgado con los codos rectos: baja los hombros y sube el pecho sin doblar los brazos.'), 'escapular'],
  [/retracci[oó]n escapular|retracci[oó]n y protracci/, () => as(scap(), 'Junta los omóplatos sin subir los hombros, aguanta un momento y suelta.'), 'retraccion'],
  [/dominadas?.*supina/, () => pull({ cue: 'Palmas hacia ti: sube hasta pasar la barbilla y baja con control.' }), 'dominada_supina'],
  [/dominadas?.*explosiva/, () => pull({ dur: 2.5, cue: 'Tira lo más rápido que puedas y baja con control.' }), 'dominada_salto'],
  [/front lever con rodillas/, () => as(lever(), 'Rodillas al pecho y espalda paralela al suelo: aguanta con los brazos rectos.', HOLD), 'lever_rodillas'],
  [/front lever a una pierna/, () => as(lever(), 'Una pierna estirada y la otra recogida, con la espalda paralela al suelo.', HOLD), 'lever_pierna'],
  [/front lever con piernas abiertas/, () => as(lever(), 'Piernas estiradas y separadas, cuerpo paralelo al suelo.', HOLD), 'lever_abierta'],
  [/remo con mancuernas/, () => as(row(), 'Espalda recta e inclinada: lleva las mancuernas hacia la cadera y baja despacio.'), 'remo'],
  [/remo a una mano/, () => as(row(), 'Rodilla y mano apoyadas: sube el codo pegado al cuerpo sin girar la espalda.'), 'remo_banco'],
  [/remo.*agarre ancho/, () => as(row(), 'Manos separadas: lleva la barra al pecho con los codos abiertos.'), 'remo_ancho'],
  [/remo.*polea/, () => as(row(), 'Sentado y con la espalda recta, lleva el agarre al abdomen y vuelve despacio.'), 'remo_polea'],
  [/face pull/, () => as(row(), 'Lleva la goma hacia la cara con los codos altos y junta los omóplatos.'), 'face_pull'],
  [/curl de b[ií]ceps/, () => as(row(), 'Codos pegados al cuerpo: sube el peso sin balancearte y baja despacio.'), 'curl'],
  [/campus.*list[oó]n a list[oó]n/, () => as(campus(), 'Sube un listón con cada mano y júntalas en el mismo antes de seguir.'), 'campus_junta'],
  [/campus.*escalera/, () => as(campus(), 'Una mano por listón, alternando, sin pararte.'), 'campus_alterna'],
  [/campus.*saltando/, () => as(campus(), 'Sáltate un listón con cada mano y mantén los hombros activos.'), 'campus_salta'],
  [/campus.*m[aá]xima/, () => as(campus(), 'Bloquea abajo y llega con la otra mano al listón más alto que puedas.'), 'campus_max'],
  [/campus.*dobles/, () => as(campus(), 'Las dos manos saltan a la vez al listón de arriba y vuelven con control.'), 'campus_doble'],
  [/^campus board/, campus, 'campus_alterna'],
  [/pie alto/, () => as(wall(), 'Sube el pie a la altura de la cadera, pasa el peso encima y levántate con esa pierna.'), 'pie_alto'],
  [/^pasos largos/, () => as(wall(), 'Cadera pegada a la pared: empuja con las piernas antes de alargar el brazo.'), 'paso_largo'],
  [/lanzamiento/, () => climb({ power: true, cue: 'Coge impulso con las piernas y agarra la presa justo cuando dejas de subir.' }), 'dinamico'],
  [/flexiones plus/, () => as(pushup(), 'Al llegar arriba, empuja un poco más para separar los omóplatos.'), 'flexion_plus'],
  [/fondos plus/, () => as(dips(), 'Al llegar arriba, empuja un poco más y baja los hombros.'), 'fondos_plus'],
  [/fondos en silla/, () => as(dips(), 'Manos en el borde: baja con los codos hacia atrás y sube empujando.'), 'fondos_banco'],
  [/press inclinado/, () => as(bench(), 'Banco inclinado: sube las mancuernas juntándolas arriba y baja despacio.'), 'press_inclinado'],
  [/press militar con barra/, () => as(ohp(), 'Abdomen firme: sube la barra recta por delante de la cara y baja al pecho.'), 'press_barra'],
  [/aperturas?.*pectorales/, () => as(bench(), 'Junta los brazos delante del pecho con los codos algo doblados y abre despacio.'), 'pec_maquina'],
  [/elevaciones laterales/, () => as(ohp(), 'Sube los brazos por los lados hasta la altura del hombro y baja despacio.'), 'lateral'],
  [/rotaci[oó]n externa tumbad/, () => as(extRot(), 'De lado, con el codo pegado al cuerpo: sube la mano y baja despacio.'), 'rotacion_lado'],
  [/plancha con brazos/, () => as(plank(), 'Manos bajo los hombros y cuerpo recto de la cabeza a los pies.', HOLD), 'plancha_manos'],
  [/plancha con rodillas/, () => as(plank(), 'Rodillas apoyadas: recto de la cabeza a las rodillas, sin hundir la cadera.', HOLD), 'plancha_rodillas'],
  [/plancha a un pie/, () => as(plank(), 'Levanta un pie sin mover la cadera; cambia de pierna.', HOLD), 'plancha_pie'],
  [/plancha lateral/, () => as(plank(), 'Codo bajo el hombro y cadera arriba, en línea con el cuerpo.', HOLD), 'plancha_lateral'],
  [/superm[aá]n/, () => as(catcow(), 'Estira un brazo y la pierna contraria sin girar la cadera; cambia de lado.'), 'superman'],
  [/pallof/, () => as(row(), 'Estira los brazos delante del pecho sin dejar que la goma te gire.'), 'pallof'],
  [/ca[ií]das? con correas/, () => as(wheel(), 'Déjate caer hacia delante con el cuerpo recto y vuelve apretando el abdomen.'), 'trx'],
  [/granjero/, () => as(run(2), 'Camina erguido con un peso en cada mano y los hombros quietos.', HOLD), 'granjero'],
  [/rodillas a los codos/, () => as(legRaise(), 'Colgado: sube las rodillas hasta los codos y baja sin balancearte.'), 'rodillas_codos'],
  [/pies a la barra/, () => as(legRaise(), 'Colgado: lleva los pies hasta la barra y baja sin balancearte.'), 'pies_barra'],
  [/sentadilla sin peso/, () => as(legs(), 'Baja con la espalda recta y los talones apoyados; sube empujando el suelo.'), 'sentadilla'],
  [/b[uú]lgara/, () => as(lunge(), 'Pie de atrás apoyado en alto: baja recto y sube con la pierna de delante.'), 'bulgara'],
  [/rumano/, () => as(deadlift(), 'Rodillas casi quietas: lleva la cadera atrás con la espalda recta y vuelve.'), 'rumano'],
  [/pesa rusa/, () => as(deadlift(), 'El impulso sale de la cadera: la pesa sube sola hasta el pecho.'), 'balanceo'],
  [/subidas? al (caj|escal)[oó]n/, () => as(lunge(), 'Pisa con todo el pie y sube empujando con la pierna de arriba.'), 'subida'],
  [/gemelos en/, () => as(heel(), 'Baja el talón por debajo del borde y sube de puntillas del todo.'), 'gemelos'],
  [/s[oó]leo sentad/, () => as(heel(), 'Sentado con peso en las rodillas: sube los talones y baja despacio.'), 'soleo'],
  [/n[oó]rdico/, () => as(wheel(), 'De rodillas y con los pies sujetos: baja recto y despacio; ayúdate con las manos.'), 'nordico'],
  [/bisagra de rodillas/, () => as(wheel(), 'De rodillas y con los pies sujetos: cadera atrás, inclínate y vuelve recto.'), 'razor'],
  [/tijera/, jack, 'saltos'],
  [/bici/, () => as(run(1), 'Pedalea a ritmo cómodo, con la espalda larga y los hombros sueltos.', HOLD), 'bici'],
  [/aperturas? con (goma|banda)/, () => as(passThrough(), 'Brazos rectos delante: abre la goma hasta el pecho juntando los omóplatos.'), 'apertura_banda'],
  [/enhebrar/, () => as(thoracic(), 'Pasa un brazo por debajo del pecho hasta apoyar el hombro y respira.'), 'aguja'],
  [/espalda en silla/, () => as(childPose(), 'Manos en el respaldo: cadera atrás y deja caer el pecho entre los brazos.', HOLD), 'dorsal_silla'],
  [/estiramiento de tr[ií]ceps/, () => as(chest(), 'Codo arriba y mano a la espalda: empuja el codo con la otra mano, sin forzar.', HOLD), 'triceps'],
  [/estiramiento de cuello/, () => as(chest(), 'Lleva la oreja hacia el hombro con ayuda de la mano, sin subir el otro hombro.', HOLD), 'trapecio'],
  [/estiramiento de isquios/, () => as(legRaise(), 'Tumbado, sube la pierna recta con ayuda de la goma y aguanta.', HOLD), 'isquios'],
  [/estiramiento de gemelo/, () => as(chest(), 'Manos en la pared, pierna de atrás recta y talón en el suelo.', HOLD), 'gemelo_pared'],
  [/movilidad de tobillo/, () => as(lunge(), 'Lleva la rodilla hacia delante, por encima del pie, sin levantar el talón.'), 'tobillo'],
  [/rodillo en la espalda/, () => as(bridge(), 'Rueda despacio por la parte alta de la espalda, sin llegar a la lumbar.', HOLD), 'rodillo_espalda'],
  [/rodillo en el gemelo/, () => as(bridge(), 'Cadera en el aire: rueda despacio del tobillo a la rodilla.', HOLD), 'rodillo_gemelo'],

  [/activaci[oó]n antes/, () => pull({ dur: 2.5, cue: 'Una repetición rápida y explosiva antes del máximo; descansa y empieza.' }), 'dominada_salto'],
  [/calentamiento de dedos|suspensiones progresivas|suspensi[oó]n de calentamiento/, assist, 'asistida'],
  [/calentamiento general|circuito de fuerza general/, jack, 'saltos'],
  [/kako|cardio suave|^correr/, () => run(1), 'correr'],
  [/movilidad de hombros/, () => as(passThrough(), 'Con un palo o una goma y los brazos rectos, pásalo por encima de la cabeza hasta la espalda.'), 'disloca'],
  [/c[ií]rculos de hombro/, shoulderCircles, 'circulos'],
  [/elevaciones de tal[oó]n/, heel, 'talones'], [/extensi[oó](n|nes) de rodilla/, kneeExt, 'rodillas'], [/gato/, catcow, 'gato'], [/puente de gl/, bridge, 'puente'],
  [/sentadilla a caja/, () => squat({ box: true, cue: 'Baja hasta tocar la caja a 90° con control y sube sin dolor de rodilla.' }), 'sentadilla_caja'],
  [/zancada baja con rotaci/, lungeRot, 'zancada_rot'], [/zancada/, lunge, 'zancada'],
  [/hollow/, hollow, 'hollow'], [/plancha/, plank, 'plancha'], [/rueda abdominal/, wheel, 'rueda'], [/elevaciones de piernas/, legRaise, 'piernas'],
  [/feet forward/, () => as(wall(), 'Toca con el pie la presa a la que va a ir la mano, sin soltar tensión en el abdomen.'), 'pie_alto'],
  [/levantamiento de bloque/, () => deadlift(true), 'bloque'],
  [/suspensiones intermitentes|7"\/3"|7\\"\/3\\"/, intermittent, 'intermitente'],
  [/a una mano/, () => hang({ one: true, cue: 'Cuelga de una mano con el hombro activo; la otra ayuda lo justo.' }), 'una_mano'],
  [/suspensi[oó]n (.*con lastre|m[aá]xima)|test (m[aá]ximo )?de dedos/, () => hang({ plate: true, cue: 'Cuelga con peso añadido en la cadera y aguanta el tiempo indicado.' }), 'suspension_lastre'],
  [/suspensi[oó]n|regleta de 14/, () => hang({ cue: 'Cuelga con los brazos activos (hombros abajo) y aguanta sin soltar.' }), 'suspension'],
  [/flexiones|fuerza-hipertrofia/, pushup, 'flexion'], [/fondos/, dips, 'fondos'], [/press (de )?banca/, bench, 'banca'], [/press militar/, ohp, 'press'], [/rotaci[oó]n externa/, extRot, 'rotacion'],
  [/campus/, campus, 'campus_salta'],
  [/pass-through|dislocaci/, passThrough, 'disloca'], [/wall slides|deslizamientos en pared/, wallSlides, 'deslizar'], [/colgado pasivo/, passive, 'pasivo'], [/ni[ñn]o/, childPose, 'nino'], [/tor[aá]cica/, thoracic, 'toracica'],
  [/90\/90/, n9090, 'noventa'], [/rana|frog/, frog, 'rana'], [/pich[oó]n/, pigeon, 'pichon'], [/c[ií]rculos de cadera|altura de pie lateral/, hipCircles, 'cadera'],
  [/antebrazos/, forearm, 'antebrazo'], [/estiramiento de pecho|pecho y trapecio/, chest, 'pecho'], [/profunda/, deepSquat, 'profunda'],
  [/peso muerto/, () => deadlift(), 'muerto'], [/a una pierna/, pistol, 'pistola'], [/saltos (a caja|al caj[oó]n)/, boxJump, 'salto_cajon'],
  [/sentadilla/, () => squat({ cue: 'Baja con la espalda recta y los talones apoyados; sube empujando el suelo.' }), 'sentadilla_barra'],
  [/5rm|con cargas|test m[aá]ximo de dominada|dominadas con lastre/, () => pull({ plate: true, cue: 'Dominada con peso: sube hasta pasar la barbilla y baja controlando.' }), 'dominada_lastre'],
  [/bloqueos/, () => pull({ mode: 'lock', cue: 'Sube y mantén el brazo a 90° sin balancearte.' }), 'bloqueo'],
  [/exc[eé]ntricas/, () => pull({ mode: 'ecc', cue: 'Sube rápido (o con salto) y baja muy despacio, unos 4-5 segundos.' }), 'excentrica'],
  [/dominadas/, () => pull({ cue: 'Sube hasta pasar la barbilla de la barra y baja con control.' }), 'dominada'],
  [/front lever/, lever, 'front_lever'], [/remo/, row, 'remo_barra'],
  [/4×4/, () => climb({ cue: 'Encadena los bloques sin bajar el ritmo y descansa entre rondas.' }), 'escalada'],
  [/circuito de resistencia|oclusi[oó]n|continua|intermitente|intervalos|travesías|travesia|vuelta a la calma en traves/, () => traverse(), 'travesia'],
  [/t[eé]cnica de pies/, () => climb({ feet: true, dur: 8, cue: 'Mira dónde pones el pie, colócalo en silencio y sin reajustar.' }), 'tecnica_pies'],
  [/de fuerza \(pasos largos/, () => climb({ power: true, cue: 'Pasos largos: cadera pegada a la pared y empuja con las piernas.' }), 'paso_largo'],
  [/bloque|escalada/, () => climb({ cue: 'Sube con los pies precisos y baja destrepando con control.' }), 'escalada'],
]
const BY_CATEGORY: Record<string, [() => Anim, string]> = {
  dedos: [() => hang({ cue: 'Cuelga con los brazos activos y aguanta el tiempo indicado.' }), 'suspension'], tiron: [() => pull({ cue: 'Sube hasta pasar la barbilla de la barra y baja con control.' }), 'dominada'],
  empuje: [pushup, 'flexion'], core: [plank, 'plancha'], piernas: [() => squat({ cue: 'Baja con la espalda recta y sube empujando el suelo.' }), 'sentadilla'],
  escalada: [() => climb({ cue: 'Sube con los pies precisos y baja destrepando con control.' }), 'escalada'],
  movilidad: [catcow, 'gato'], calentamiento: [jack, 'saltos'],
}
const norm = (s: string) => s.toLowerCase()
const cache = new Map<string, Anim>()
const ruleFor = (name: string) => RULES.find(([re]) => re.test(norm(name)))
const fallback = (category: string) => BY_CATEGORY[category] ?? BY_CATEGORY.calentamiento!
/** Animación 2D que corresponde a un ejercicio por su nombre; si no se reconoce, la de su categoría. */
export function animationFor(name: string, category: string): Anim {
  const key = `${category}|${name}`
  const hit = cache.get(key)
  if (hit) return hit
  const anim = (ruleFor(name)?.[1] ?? fallback(category)[0])()
  cache.set(key, anim)
  return anim
}
/** Figura 3D del mismo ejercicio: nombre del archivo de `figure/clips`. */
export const figureFor = (name: string, category: string): string => ruleFor(name)?.[2] ?? fallback(category)[1]
/** Solo para pruebas: nombres que no coinciden con ninguna regla concreta. */
export const hasSpecificAnimation = (name: string) => Boolean(ruleFor(name))
