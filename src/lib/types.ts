// Datenmodell – gleich wie im alten Nexus ({id, k, ...}), damit der Umzug 1:1 klappt.
export interface Base { id: string; k: string; upd?: number; del?: boolean; dirty?: 0 | 1 }
export interface Task extends Base { k: 'task'; title: string; due?: string; area?: string; prio?: 'hoch' | 'normal' | 'niedrig'; done?: boolean; doneAt?: number; notes?: string }
export interface Rem extends Base { k: 'rem'; t: string; date: string; time: string; at?: string; sent?: boolean }
export interface Ev extends Base { k: 'event'; title: string; date: string; time?: string; end?: string; place?: string }
export interface Bday extends Base { k: 'bday'; name: string; md: string; y?: number | null }
export interface Note extends Base { k: 'note'; title: string; body: string; folder?: string; ts?: number; pinned?: boolean }
export interface App extends Base { k: 'app'; company: string; role?: string; type?: string; stage?: string; deadline?: string; link?: string; notes?: string; src?: string }
export interface Goal extends Base { k: 'goal'; title: string; area?: string; date?: string; why?: string; krs?: { t: string; d: boolean }[] }
export interface Deadline extends Base { k: 'deadline'; d: string; t: string; c?: string }
export interface Training extends Base { k: 'training'; wd: number; from: string; to: string; t: string; where?: string; team?: string; coach?: boolean }
export interface Chat extends Base { k: 'chat'; title: string; msgs: unknown[]; ts: number }
export interface TTCell { f: string; r?: string; l?: string }
/** Schulfreie Zeit in Brandenburg (src/data/frei.json). variabel = Vorschlag des Landes, die Schule kann den Tag verlegen. */
export interface Frei { n: string; von: string; bis: string; art: 'ferien' | 'feiertag' | 'variabel' }
export interface Timetable { ab?: boolean; anchor?: string; anchorW?: 'A' | 'B'; times: { s: string; e: string }[]; cells: Record<string, TTCell>; cellsB?: Record<string, TTCell> }
export interface Settings extends Base {
  k: 'settings'; tabs?: string[]; tt?: Timetable | null; trainOff?: Record<string, boolean>; abi?: Record<string, boolean>; dplan?: string[]; check?: Record<string, boolean>;
  links?: { t: string; u: string }[]; untisUrl?: string; schulmailUrl?: string; icalUrl?: string; profile?: Profile;
  notifyTraining?: boolean; voiceOut?: boolean; jarvisEffort?: 'low' | 'medium' | 'high'; jarvisMode?: 'lokal' | 'claude'; morningPush?: boolean; morningTime?: string; theme?: 'dark' | 'light' | 'auto'; dailyFolder?: string; templFolder?: string;
  body?: Body; foodGoals?: FoodGoals; gym?: GymPlan;
  /** Änderungszeit je Feld – damit der Sync Felder einzeln zusammenführen kann */
  fu?: Record<string, number>;
}
/* ---------- Körper: Ernährung, Schlaf, Gym ---------- */
export interface FoodLine { fid?: string; n: string; g: number; kcal: number; p: number; c: number; f: number; fib?: number; src?: string; unk?: boolean }
export type MealType = 'frueh' | 'mittag' | 'abend' | 'snack';
/** Markenprodukt (Open Food Facts oder selbst eingetragen), Werte je 100 g bzw. 100 ml */
export interface Product extends Base { k: 'product'; code: string; n: string; b?: string; qty?: string; pkg?: number; srv?: number; ml?: boolean; per100: { kcal: number; p: number; c: number; f: number; fib?: number; sug?: number; salt?: number }; src: 'off' | 'eigen'; img?: string; used?: number }
export interface Meal extends Base { k: 'meal'; date: string; time: string; type?: MealType; text: string; items: FoodLine[] }
export interface Sleep extends Base { k: 'sleep'; date: string; bed: string; wake: string; min: number; q?: number; caf?: boolean; screen?: boolean; nap?: boolean; note?: string }
export interface SetLog { kg?: number | null; reps?: number | null; done?: boolean }
export interface WoEx { ex: string; n: string; sets: SetLog[]; target?: string; note?: string }
export interface Workout extends Base { k: 'workout'; date: string; name: string; day?: number; ex: WoEx[]; done?: boolean; start?: number; end?: number; note?: string }
export interface PlanEx { id: string; sets: number; reps: string; kg?: number; rest?: string; note?: string }
export interface GymPlan { split?: string; days: { name: string; focus?: string[]; ex: PlanEx[] }[] }
export interface Body { kg?: number; cm?: number; sex?: 'm' | 'w'; pal?: number; goal?: 'aufbau' | 'halten' | 'definition' }
export interface FoodGoals { kcal?: number; p?: number; c?: number; f?: number }
export interface Profile { name?: string; ort?: string; lat?: number; lon?: number; schule?: string; geb?: string }
/** Persönliche Stammdaten (Abi, Studien, Jobs, Handball …) – liegen NICHT im Code, sondern als k:'ref'-Eintrag in deiner privaten Datenbank. */
export interface Ref extends Base { k: 'ref'; key: string; val: unknown }
export type Item = Task | Rem | Ev | Bday | Note | App | Goal | Deadline | Training | Chat | Settings | Ref | Meal | Sleep | Workout | Product | (Base & Record<string, unknown>);
export interface Milestone extends Base { k: 'ms'; m: string; title: string; done?: boolean }
/** Morgenbriefing (von der geplanten Claude-Aufgabe erstellt, kommt über die Edge Function "push") */
export interface Brief extends Base { k: 'brief'; date: string; html: string; points?: string[]; title?: string; at?: number }
export interface DrillPlan extends Base { k: 'plan'; date: string; items: string[] }
export interface Drill { id: string; cat: string; n: string; min: number; mat: string; d: string; f: string }
export interface Game { team: string; d: string; h: string; home: string; away: string; hall?: string; note?: string }
export type HbTable = { team?: string; rows: (string | number)[][] };
/** at = Datum der letzten Aktualisierung, atH = Uhrzeit; g = Link zur nuLiga-Staffelseite (falls u z. B. nur die Vereinsseite ist) */
export interface Handball { at?: string; atH?: string; teams?: { id: string; n: string; l?: string; u?: string; g?: string }[]; games?: Game[]; table?: HbTable; tables?: HbTable[]; results?: { team?: string; d: string; home: string; away: string; r: string }[]; err?: string[] }
export interface AbiSubject { id: string; n: string; k: string; d: string; min?: number; src?: string; topics: [string, string][]; note?: string }
/** Studienangebot aus der Originalanzeige (src/data/chancen.json). open/dl = Datum, opent/dlt = Text, wenn kein Datum genannt ist. soft = üblicher, noch nicht bestätigter Zeitraum. */
export interface Study { id: string; t: string; o: string; ort: string; start: string; pay: string; open?: string; opent?: string; dl?: string; dlt?: string; soft?: boolean; req: string[]; skills: string[]; sel?: string; docs?: string[]; how: string; u: string; src?: string; checked: string }
export interface Job { id: string; t: string; o: string; ort: string; cat: string; pay: string; zeit: string; opent: string; dlt: string; req: string[]; skills: string[]; how: string; u: string; checked: string }
export interface Closed { id: string; o: string; why: string; u?: string }
export interface NewsItem { t: string; u?: string; s?: string; sum?: string; c?: string; at?: string }
export interface AgendaEntry { h: string; end?: string; t: string; p?: string; src: 'local' | 'ics' | 'train' | 'game' | 'dl' | 'bday' | 'rem' | 'school'; id?: string; coach?: boolean; d?: string }
