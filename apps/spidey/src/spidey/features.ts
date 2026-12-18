// Spider-Man's Features, Web maneuvers and Webbing formulations as data. Each Feature's numbers come from its
// calc(), so screens never compute rules themselves. Tiers have no cap: formulas keep scaling past the last upgrade.
// Feature content is in Spanish, as in the campaign's rules; the app's own UI stays in English.
import { signed } from '@shared/journal'
import type { CsStat, Power, Profile, Rules, Stat, WebProps } from './schema'

export type Group = 'neighbor' | 'web' | 'suit'
export const GROUP_NAME: Record<Group, string> = { neighbor: 'Friendly Neighbor', web: 'Web', suit: 'Stark Suit' }
export const ACTIONS = ['Passive', 'Reaction', 'Complex', 'Free', 'Movement'] as const
export type Action = (typeof ACTIONS)[number] | 'Free / Movement'

export interface Upgrade {
  tier: number
  name: string
  text: string
  action?: Action // default Passive
  replaces?: number // tier whose effect this one replaces (no stacking)
  gm?: boolean // needs GM interpretation
}
/** One calculated value. `scaling` marks numbers that keep growing with the Tier. */
export interface Row {
  label: string
  value: string
  dice?: string
  note?: string
  scaling?: boolean
}
/** Everything a formula may read. Statistic values are base + Stat Stones + ordinary Combat Stages. */
export interface Env {
  tiers: Record<Power, number>
  stat: (t: Stat) => number
  cs: (t: CsStat) => number
  profile: Profile
  rules: Rules
  suit: boolean
}
export interface FeatureDef {
  id: Power | 'karen'
  name: string
  group: Group
  tech: boolean // needs the Stark Suit
  investable: boolean
  summary: string
  upgrades: Upgrade[]
  calc?: (e: Env, tier: number) => Row[]
}

export function roman(n: number): string {
  if (n <= 0) return '0'
  const R: [number, string][] = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]
  let out = ''
  for (const [v, s] of R) for (; n >= v; n -= v) out += s
  return out
}
const m = (x: number) => `${Number.isInteger(x) ? x : x.toFixed(1)} m`
const kg = (x: number) => `${x.toLocaleString('en-US')} kg`

// ---------- shared formulas ----------
/** Damage dice granted by ATK Combat Stages (each stage one die; twice that with Spider Strength VII). Negative stages remove dice. */
export const csDice = (e: Env) => e.cs('atk') * (e.tiers.strength >= 7 ? 2 : 1)
/** A damage roll: base dice plus the ATK Combat Stage dice, never fewer than 1. */
const roll = (base: number, die: number, e: Env) => `${Math.max(1, base + csDice(e))}d${die}`
export const punchDice = (e: Env) => roll(e.tiers.punch + 1, e.tiers.punch >= 3 ? 10 : 6, e)
export const explosiveDice = (e: Env) => roll(e.tiers.versatile, 20, e)

export function webProps(tier: number): WebProps {
  return { range: 10 + 5 * tier, dc: 13 + tier, displacement: 2 + 2 * tier, weight: 100 + 100 * tier, radius: 2 * tier + 2 }
}
export const PROP_LABEL: Record<keyof WebProps, string> = { range: 'Alcance', dc: 'Web DC', displacement: 'Desplazamiento', weight: 'Peso', radius: 'Radio' }
export const propText = (k: keyof WebProps, v: number) => (k === 'dc' ? String(v) : k === 'weight' ? kg(v) : m(v))

export const evasionBase = (e: Env) => {
  const acro = e.profile.acrobatics
  return acro === null ? null : 6 + acro + acrobaticsBonus(e.tiers.acrobatics) + e.stat('spd')
}
export const acrobaticsBonus = (t: number) => (t >= 5 ? 8 : t >= 2 ? 2 : 0)
export const damageReduction = (e: Env) => (e.tiers.physiology >= 2 ? 4 * e.tiers.physiology : 2) + e.stat('def')
export const elasticMax = (versatileTier: number) => 2 * versatileTier

// ---------- Web maneuvers (unlocked by the Web Tier) ----------
export interface Maneuver {
  id: string
  name: string
  tier: number
  action: Action
  text: string
  props: (keyof WebProps)[] // the properties that matter for this maneuver
}
export const MANEUVERS: Maneuver[] = [
  { id: 'rescue', name: 'Rescate', tier: 0, action: 'Complex', text: 'Atrapa, amortigua o desplaza a un aliado voluntario en peligro; trasladarse con él usa Movimiento.', props: ['range', 'displacement', 'weight'] },
  { id: 'bridge', name: 'Puente', tier: 0, action: 'Free / Movement', text: 'Extiende una línea entre anclajes; recorrerla requiere una Acción de Movimiento. Las estructuras grandes requieren una Acción Compleja.', props: ['range', 'weight'] },
  { id: 'pull', name: 'Tirar', tier: 1, action: 'Complex', text: 'Arrastra al objetivo hasta el valor de Desplazamiento; las criaturas que se resistan deben superar Web DC.', props: ['range', 'displacement', 'dc'] },
  { id: 'bind', name: 'Atar', tier: 2, action: 'Complex', text: 'Aplica Grappled mediante telarañas; persiste hasta escapar o romper la conexión.', props: ['range', 'dc', 'weight'] },
  { id: 'trip', name: 'Tropezar', tier: 2, action: 'Complex', text: 'Una conexión tensa derriba al objetivo si falla contra Web DC.', props: ['range', 'dc'] },
  { id: 'connect', name: 'Unir', tier: 4, action: 'Complex', text: 'Une dos o más objetivos; permite transmitir tensión y combinar Tirar, Atar o Tropezar cuando la geometría lo permite.', props: ['range', 'dc', 'weight'] },
  { id: 'shield', name: 'Escudo', tier: 4, action: 'Complex', text: 'Crea barrera o cobertura; no interrumpe por sí misma ataques instantáneos.', props: ['range', 'radius', 'weight'] },
  { id: 'trap', name: 'Trampa', tier: 4, action: 'Complex', text: 'Prepara una trampa que se activa al cruzar una conexión. Si la criatura falla contra Web DC, queda Grappled o Derribada, a tu elección al prepararla.', props: ['range', 'dc'] },
  { id: 'network', name: 'Telaraña', tier: 7, action: 'Complex', text: 'Cubre un área; atravesarla consume el doble de Movimiento y puede activar una trampa por Web DC.', props: ['radius', 'dc'] },
]
export const maneuver = (id: string) => MANEUVERS.find((x) => x.id === id)

// ---------- Webbing formulations (unlocked by the Versatile Webbing Tier) ----------
export interface Formulation {
  id: string
  name: string
  tier: number
  kind: 'combat' | 'utility'
  text: string
  gm?: boolean
  calc?: (e: Env) => Row[]
}
export const FORMULATIONS: Formulation[] = [
  {
    id: 'impact',
    name: 'Impact Webbing',
    tier: 1,
    kind: 'combat',
    text: 'La telaraña se endurece al impactar. Puedes utilizar Spider-Punch! a distancia; empujas al objetivo una distancia igual al Tier en metros. Si colisiona con otra criatura u obstáculo, repite el Daño.',
    calc: (e) => [
      { label: 'Daño de Spider-Punch!', value: punchDice(e), dice: punchDice(e) },
      { label: 'Distancia de empuje', value: m(e.tiers.versatile), scaling: true },
      { label: 'Colisión', value: 'Repite el Daño' },
    ],
  },
  {
    id: 'reinforced',
    name: 'Reinforced Webbing',
    tier: 2,
    kind: 'combat',
    text: 'Aumenta en 5 la DC para liberarse y duplica el peso que soportan estas telarañas. Suma la misma bonificación a los movimientos relevantes.',
    calc: (e) => {
      const w = webProps(e.tiers.web)
      return [
        { label: 'DC de escape reforzada', value: String(w.dc + 5), note: `Web DC ${w.dc} + 5` },
        { label: 'Peso reforzado', value: kg(w.weight * 2), note: `${kg(w.weight)} × 2` },
      ]
    },
  },
  { id: 'expanding', name: 'Expanding Webbing', tier: 3, kind: 'combat', gm: true, text: 'La telaraña se expande rápidamente para cubrir superficies, bloquear accesos o alcanzar varios objetivos.' },
  {
    id: 'electric',
    name: 'Electric Webbing',
    tier: 4,
    kind: 'combat',
    gm: true,
    text: 'Descargas a toda criatura que toque la red con Spider-Punch!, con una Salvación para evitar el efecto. Si falla la Salvación por 7 o más, aplicas Parálisis. También puede interferir con máquinas.',
    calc: (e) => [
      { label: 'Daño', value: punchDice(e), dice: punchDice(e) },
      { label: 'Salvación', value: 'Estadística y DC: decide el GM' },
      { label: 'Parálisis', value: 'Falla por 7 o más' },
    ],
  },
  {
    id: 'explosive',
    name: 'Explosive Webbing',
    tier: 7,
    kind: 'combat',
    text: 'La telaraña explota e inflige 1d20 × Tier de Daño Normal, utilizando ATK como Estadística. Sirve para áreas, trampas y destrucción de obstáculos.',
    calc: (e) => [{ label: 'Daño (ATK)', value: explosiveDice(e), dice: explosiveDice(e), scaling: true }],
  },
  { id: 'dissolving', name: 'Dissolving Webbing', tier: 1, kind: 'utility', text: 'La telaraña se disuelve a voluntad o mediante un activador, lo que facilita eliminar pruebas, retirarte o liberar conexiones.' },
  { id: 'sensor', name: 'Sensor Webbing', tier: 1, kind: 'utility', text: 'Los filamentos te alertan de movimientos en la red.' },
  { id: 'silent', name: 'Silent Webbing', tier: 2, kind: 'utility', text: 'La telaraña reduce el ruido y las vibraciones durante el desplazamiento y la infiltración.' },
  { id: 'camouflage', name: 'Camouflage Webbing', tier: 3, kind: 'utility', text: 'Los hilos son invisibles y pueden utilizarse para anclajes, trampas e infiltración.' },
  {
    id: 'elastic',
    name: 'Elastic Webbing',
    tier: 5,
    kind: 'utility',
    text: 'La telaraña puede estirarse hasta 2 × Tier metros. Reduce el Daño por caída en esa cantidad de dados por cada telaraña utilizada para amortiguarla. Al aprovechar su elasticidad para realizar un ataque cuerpo a cuerpo, añades +1 dado de Daño por cada metro que se haya estirado.',
    calc: (e) => [{ label: 'Extensión máxima', value: m(elasticMax(e.tiers.versatile)), scaling: true }],
  },
]
export const formulation = (id: string) => FORMULATIONS.find((x) => x.id === id)

// ---------- Features ----------
const cs1 = (e: Env) => (e.cs('atk') !== 0 ? [{ label: 'Dados por CS de ATK', value: signed(csDice(e)) }] : [])

export const FEATURES: FeatureDef[] = [
  {
    id: 'strength',
    name: 'Fuerza Arácnida',
    group: 'neighbor',
    tech: false,
    investable: true,
    summary: 'Capacidad física de carga y potencia adicional de los CS de ATK.',
    upgrades: [
      { tier: 0, name: 'Levantar peso', text: 'Duplica tu ATK a efectos de calcular cuánto peso puedes levantar o sostener.' },
      { tier: 2, name: 'Carga × Tier', text: 'Multiplica tu capacidad de carga por el Tier.' },
      { tier: 7, name: 'Golpes demoledores', text: 'Tus CS de ATK duplican la cantidad de dados que otorgan.' },
    ],
    calc: (e, t) => {
      const atk = e.stat('atk')
      const mult = t >= 2 ? t : 1
      return [
        { label: 'ATK para levantar', value: String(atk * 2), note: `ATK ${atk} × 2` },
        { label: 'Multiplicador de carga', value: `× ${mult}`, scaling: t >= 2 },
        ...(e.rules.carryPerAtk > 0 ? [{ label: 'Capacidad de carga', value: kg(atk * 2 * e.rules.carryPerAtk * mult), note: `${atk * 2} × ${e.rules.carryPerAtk} kg × ${mult}` }] : []),
        { label: 'Dados de Daño por CS de ATK', value: t >= 7 ? '2' : '1' },
      ]
    },
  },
  {
    id: 'acrobatics',
    name: 'Acrobacias Arácnidas',
    group: 'neighbor',
    tech: false,
    investable: true,
    summary: 'Sustituye la evasión ordinaria con la agilidad de Spidey.',
    upgrades: [
      { tier: 0, name: 'Evasión acrobática', text: 'Utiliza 6 + Acrobacias + SPD para calcular EV. Duplica tu competencia en Acrobacias.' },
      { tier: 2, name: 'Equilibrio perfecto', text: 'Obtienes +2 a Acrobacias y resuelves maniobras ordinarias de equilibrio sin tirada.' },
      { tier: 5, name: 'Maestro aéreo', text: 'La bonificación anterior de Acrobacias aumenta de +2 a +8.', replaces: 2 },
    ],
    calc: (e, t) => {
      const ev = evasionBase(e)
      const bonus = acrobaticsBonus(t)
      return [
        ev === null
          ? { label: 'Evasión', value: '—', note: 'Indica Acrobacias en Settings' }
          : { label: 'Evasión', value: String(ev), note: `6 + Acrobacias ${e.profile.acrobatics}${bonus ? ` + ${bonus}` : ''} + SPD ${e.stat('spd')}` },
        { label: 'Bonificación de Acrobacias', value: signed(bonus) },
      ]
    },
  },
  {
    id: 'wallCrawling',
    name: 'Trepa Paredes',
    group: 'neighbor',
    tech: false,
    investable: true,
    summary: 'Adherencia permanente a superficies.',
    upgrades: [
      { tier: 0, name: 'Trepamuros', text: 'Puedes trepar paredes y techos sin tirada, a la mitad de tu velocidad.' },
      { tier: 2, name: 'Velocidad completa', text: 'Puedes trepar a tu velocidad completa.' },
      { tier: 4, name: 'Escalador veloz', text: 'Tu velocidad al trepar aumenta un 50 %.' },
      { tier: 5, name: 'Anclado', text: 'Mientras estés adherido, no puedes ser desplazado involuntariamente por fuerzas físicas ordinarias.' },
    ],
    calc: (e, t) => {
      const mult = t >= 4 ? 1.5 : t >= 2 ? 1 : 0.5
      const mv = e.profile.movement
      return [
        { label: 'Velocidad al trepar', value: `× ${mult}` },
        mv === null ? { label: 'Distancia al trepar', value: '—', note: 'Indica el Movimiento en Settings' } : { label: 'Distancia al trepar', value: m(mv * mult), note: `${m(mv)} × ${mult}` },
      ]
    },
  },
  {
    id: 'spiderSense',
    name: 'Spider-Sense',
    group: 'neighbor',
    tech: false,
    investable: true,
    summary: 'Percibes amenazas inminentes y transformas esa información en oportunidades de evasión, rescate o protección. No identificas automáticamente la naturaleza completa del peligro. También percibes amenazas dirigidas a aliados dentro de un radio de 5 × Tier metros.',
    upgrades: [
      { tier: 0, name: 'Sentir el Peligro', text: 'Percibes amenazas inminentes dirigidas a ti, aunque no puedas identificarlas. Sumas +1 EV por Tier.' },
      { tier: 2, name: 'Instinto Evasivo', action: 'Reaction', text: 'Como Reacción, aplica tu bonificación de Evasión contra un ataque o peligro percibido. Sumas +Tier a las tiradas pertinentes de DEF o SPD.' },
      { tier: 4, name: 'Aviso', action: 'Reaction', text: 'Como Reacción, concede tu bonificación de Evasión a un aliado amenazado dentro del radio.' },
      { tier: 7, name: 'Reflejos', action: 'Reaction', text: 'Como Reacción, puedes utilizar cualquier maniobra de Web sobre un objetivo a tu alcance. Percibes el origen aproximado de amenazas ocultas y no puedes ser sorprendido por peligros ordinarios.' },
      { tier: 9, name: 'Profeta de Catástrofes', action: 'Reaction', text: 'Cuando una misma amenaza afecta a varios aliados dentro del radio, una sola Reacción les concede las bonificaciones de Evasión y Salvación otorgadas por este Poder.' },
    ],
    calc: (e, t) => {
      const reactions = FEATURES.find((f) => f.id === 'spiderSense')!.upgrades.filter((u) => u.action === 'Reaction' && u.tier <= t)
      return [
        { label: 'Bonificación de EV', value: signed(t), note: 'Una sola bonificación: las Reacciones aplican esta misma, nunca se suman', scaling: true },
        { label: 'Bonificación a tiradas', value: t >= 2 ? `${signed(t)} DEF / SPD` : '—', scaling: t >= 2 },
        { label: 'Radio de aliados', value: m(5 * t), scaling: true },
        { label: 'Reacciones', value: reactions.length ? reactions.map((u) => u.name).join(', ') : '—' },
        { label: 'Maniobras de Web como Reacción', value: t >= 7 ? MANEUVERS.filter((x) => x.tier <= e.tiers.web).map((x) => x.name).join(', ') : '—' },
      ]
    },
  },
  {
    id: 'physiology',
    name: 'Físico Privilegiado',
    group: 'neighbor',
    tech: false,
    investable: true,
    summary: 'Reducción de Daño pasiva; sin regeneración.',
    upgrades: [
      { tier: 0, name: 'Cuerpo resistente', text: 'Reduce el Daño recibido en 2 + DEF.' },
      { tier: 2, name: 'Cuerpo endurecido', text: 'La reducción pasa a 4 × Tier + DEF.', replaces: 0 },
      { tier: 6, name: 'Aguantar el golpe', action: 'Reaction', text: 'Como Reacción, reduce una instancia de Daño recibida a 1.' },
    ],
    calc: (e, t) => [
      { label: 'Reducción de Daño', value: String(damageReduction(e)), note: t >= 2 ? `4 × ${t} + DEF ${e.stat('def')}` : `2 + DEF ${e.stat('def')}`, scaling: t >= 2 },
      { label: 'Reacción: Daño a 1', value: t >= 6 ? 'Disponible' : '—' },
    ],
  },
  {
    id: 'mental',
    name: 'Resistencia Mental',
    group: 'neighbor',
    tech: false,
    investable: true,
    summary: 'Resistencia natural a intrusiones mentales.',
    upgrades: [
      { tier: 0, name: 'Voluntad de hierro', text: 'Tienes ventaja para resistir alteraciones o control mental. Puedes intentar resistir una intrusión mental incluso cuando otros no pueden hacerlo.' },
      { tier: 7, name: 'Mente cerrada', text: 'Eres inmune a lecturas mentales y formas ordinarias de manipulación o control mental.' },
    ],
  },
  {
    id: 'punch',
    name: 'Spider-Punch!',
    group: 'neighbor',
    tech: false,
    investable: true,
    summary: 'Ataque físico arácnido.',
    upgrades: [
      { tier: 0, name: 'Spider-Punch!', text: 'Tus golpes infligen (Tier + 1)d6 de Daño.' },
      { tier: 3, name: 'Golpe pesado', text: 'Los dados de Daño pasan de d6 a d10 y puedes desplazar al objetivo al impactar.', replaces: 0, gm: true },
      { tier: 6, name: 'Ráfaga', text: 'Puedes realizar un ataque adicional por ronda.' },
    ],
    calc: (e, t) => [
      { label: 'Daño', value: punchDice(e), dice: punchDice(e), scaling: true },
      { label: 'Dado', value: t >= 3 ? 'd10' : 'd6' },
      ...cs1(e),
      { label: 'Desplazamiento al impactar', value: t >= 3 ? 'Sí (distancia: GM)' : '—' },
      { label: 'Ataque adicional', value: t >= 6 ? '1 por ronda' : '—' },
    ],
  },
  {
    id: 'web',
    name: 'Web',
    group: 'web',
    tech: false,
    investable: true,
    summary: 'Crea conexiones de telaraña entre criaturas, objetos y superficies. Las conexiones persisten sin mantenimiento; las maniobras activas respetan la economía de acciones.',
    upgrades: tierGroups(MANEUVERS),
    calc: (_e, t) => {
      const w = webProps(t)
      return (Object.keys(PROP_LABEL) as (keyof WebProps)[]).map((k) => ({ label: PROP_LABEL[k], value: propText(k, w[k]), scaling: true }))
    },
  },
  {
    id: 'hud',
    name: 'Stark HUD',
    group: 'suit',
    tech: true,
    investable: true,
    summary: 'Información mediante sensores y registros accesibles; no es omnisciente.',
    upgrades: [
      { tier: 0, name: 'Registros básicos', text: 'Puedes consultar datos básicos disponibles: nombre, edad, profesión y otros registros accesibles.' },
      { tier: 3, name: 'Biometría', text: 'Analizas la condición física, las heridas visibles, la temperatura y los signos vitales detectables.' },
      { tier: 5, name: 'Estimar Estadísticas', text: 'Estimas las Estadísticas observables de una criatura.', gm: true },
      { tier: 7, name: 'Análisis de capacidades', text: 'Reconoces Features demostradas y analizas capacidades o debilidades posibles.', gm: true },
      { tier: 10, name: 'Escaneo profundo', text: 'Analizas detalladamente las Estadísticas y Habilidades observables. Puedes consultar registros ampliados, direcciones y antecedentes accesibles.', gm: true },
    ],
  },
  {
    id: 'karen',
    name: 'K.A.R.E.N.',
    group: 'suit',
    tech: true,
    investable: false,
    summary: 'El traje permite entregar pequeños comunicadores a tus aliados para hablar a distancia, además de ofrecerte asistencia.',
    upgrades: [{ tier: 0, name: 'Asistente del traje', text: 'No requiere Power Stones; el alcance y las interferencias dependen del equipo y de las redes disponibles.', gm: true }],
  },
  {
    id: 'drones',
    name: 'Spider-Drones',
    group: 'suit',
    tech: true,
    investable: true,
    summary: 'Soporte, reconocimiento, manipulación remota.',
    upgrades: [
      { tier: 0, name: 'Dron de reconocimiento', text: 'Dispones de un dron con cámara, micrófono y transmisión remota.' },
      { tier: 2, name: 'Acceso remoto', text: 'Puedes acceder de forma remota a terminales y dispositivos mediante interfaces compatibles.' },
      { tier: 5, name: 'Manipuladores', text: 'Tus drones incorporan manipuladores para transportar objetos y realizar tareas físicas simples.' },
    ],
  },
  {
    id: 'tracker',
    name: 'Rastreador Arácnido',
    group: 'suit',
    tech: true,
    investable: true,
    summary: 'Dispositivos de seguimiento, incluido el Ocaso.',
    upgrades: [
      { tier: 0, name: 'Rastreador', text: 'Puedes localizar un rastreador dentro del alcance habitual de comunicación.' },
      { tier: 2, name: 'Rastreador sigiloso', text: 'El rastreador es más difícil de detectar: duplica la DC para encontrarlo.' },
      { tier: 5, name: 'Rastreo en el Ocaso', text: 'Puedes rastrear objetivos dentro del Ocaso bajo condiciones anómalas.' },
    ],
  },
  {
    id: 'versatile',
    name: 'Web Versátil',
    group: 'suit',
    tech: true,
    investable: true,
    summary: 'Feature tecnológica del Stark Suit Mark I. Puedes elegir una formulación disponible según tu Tier actual. La fórmula modifica la telaraña de esa misma acción, sin consumir otra. Puedes combinar formulaciones cuando sean físicamente compatibles y el Master las acepte; su impacto se evaluará en pruebas.',
    upgrades: tierGroups(FORMULATIONS),
  },
]
export const feature = (id: string) => FEATURES.find((f) => f.id === id)!

/** Maneuvers or formulations of the same Tier become one upgrade entry. */
function tierGroups(items: { name: string; tier: number; text: string; action?: Action }[]): Upgrade[] {
  const tiers = [...new Set(items.map((i) => i.tier))].sort((a, b) => a - b)
  return tiers.map((tier) => {
    const at = items.filter((i) => i.tier === tier)
    return { tier, name: at.map((i) => i.name).join(', '), text: at.map((i) => `${i.name}: ${i.text}`).join('\n'), action: at[0]?.action }
  })
}
