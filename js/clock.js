// Relógio do jogo: 24 h, duração do dia configurável, fases do dia, eventos e salvamento.
// Preparado para o ciclo de 7 dias e para comportamentos dos zumbis (eventos 'hour', 'phase', 'day').

export const PHASES = [ // [hora inicial, nome]
  [0, 'Madrugada'], [5, 'Amanhecer'], [7, 'Manhã'], [12, 'Tarde'], [17, 'Pôr do sol'], [19, 'Noite'],
];
export const CYCLE_DAYS = 7;
const KEY = 'pz_clock_v1';

export class GameClock {
  constructor({ dayMinutes = 30, startHour = 7.2 } = {}) {
    this.dayMinutes = dayMinutes;   // minutos reais por dia de jogo
    this.speed = 1;                 // multiplicador de teste (avançar rápido)
    this.startHour = startHour;
    this.listeners = { hour: [], phase: [], day: [] };
    this.reset();
  }
  // estado único: horas totais desde 00:00 do dia 1 (evita erro acumulado de arredondamento)
  reset() { this.t = this.startHour; this._phase = this.phase; }
  get tod() { return (this.t % 24) / 24; }
  set tod(v) { this.t = (this.day - 1) * 24 + (((v % 1) + 1) % 1) * 24; }
  get day() { return Math.floor(this.t / 24) + 1; }
  set day(d) { this.t = (Math.max(1, d | 0) - 1) * 24 + (this.t % 24); }

  // ---------------------------------------------------- leitura
  get hours() { return this.tod * 24; }                    // 0..24 com fração
  get hour() { return Math.floor(this.tod * 24); }
  get minute() { return Math.floor((this.tod * 24 - this.hour) * 60); }
  get hhmm() { return `${String(this.hour).padStart(2, '0')}:${String(this.minute).padStart(2, '0')}`; }
  get phase() { let n = PHASES[0][1]; for (const [h, name] of PHASES) if (this.hours >= h) n = name; return n; }
  // mesma faixa de "noite" que o jogo já usava para os zumbis (≈18h05 às 5h54)
  get isNight() { return this.hours >= 18.08 || this.hours < 5.9; }
  get cycleDay() { return ((this.day - 1) % CYCLE_DAYS) + 1; }  // 1..7 (para o ciclo de sete dias)
  get week() { return Math.floor((this.day - 1) / CYCLE_DAYS) + 1; }
  get totalHours() { return (this.day - 1) * 24 + this.hours; }

  on(evt, fn) { this.listeners[evt].push(fn); return () => { this.listeners[evt] = this.listeners[evt].filter(f => f !== fn); }; }
  _emit(evt, ...a) { for (const fn of this.listeners[evt]) { try { fn(...a); } catch (e) { console.error(e); } } }

  // ---------------------------------------------------- avanço
  // dtGame: segundos de jogo (já pausa junto com o jogo)
  update(dtGame) { this.advance(dtGame * this.speed / (this.dayMinutes * 60)); }
  addHours(h) { this.advance(h / 24); }
  advance(fracDays) {
    if (!(fracDays > 0)) return;
    const h0 = Math.floor(this.t + 1e-9);
    this.t += fracDays * 24;
    const h1 = Math.floor(this.t + 1e-9);
    // emite cada hora cruzada, em ordem (as fases começam em horas cheias)
    for (let h = h0 + 1; h <= h1; h++) {
      const hod = h % 24, day = Math.floor(h / 24) + 1;
      if (hod === 0) this._emit('day', day, ((day - 1) % CYCLE_DAYS) + 1);
      this._emit('hour', hod, day);
      let ph = PHASES[0][1]; for (const [hh, name] of PHASES) if (hod >= hh) ph = name;
      if (ph !== this._phase) { this._phase = ph; this._emit('phase', ph, day); }
    }
  }
  setTime(day, hour) { this.t = (Math.max(1, day | 0) - 1) * 24 + ((hour % 24) + 24) % 24; this._phase = this.phase; }

  // ---------------------------------------------------- salvar / continuar
  save(extra = {}) {
    try { localStorage.setItem(KEY, JSON.stringify({ v: 1, day: this.day, tod: this.tod, t: this.t, dayMinutes: this.dayMinutes, ...extra, savedAt: Date.now() })); return true; } catch (e) { return false; }
  }
  static loadSaved() {
    try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && s.v === 1 && s.day >= 1 && s.tod >= 0 && s.tod < 1) return s; } catch (e) {}
    return null;
  }
  static clearSaved() { try { localStorage.removeItem(KEY); } catch (e) {} }
}
