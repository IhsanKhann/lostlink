/**
 * DEMO ADAPTER — browser only (CLAUDE.md: "SimAir is a test adapter. Never present simulated positions as live").
 * It stands in for the Kotlin plugin so every screen and journey can be clicked through on a laptop.
 * The UI shows "DEMO · simulated" on every screen while this adapter is active, and it is never used on a phone.
 * Timers are compressed (OK ≤ 10 s, not heard lately ≤ 30 s) so separation happens within a minute.
 *
 * Being an adapter (the Kotlin side's stand-in), it is allowed to do geo maths; the screens are not.
 */
import type {
  ActionDto, AlertDto, EventDto, EventType, InviteDto, LostLinkBridge, MemberDto, Result, RollcallAnswer, StateDto,
  SavedGroupDto, Status, TemplateDto, TemplateKey, TrailPointDto,
} from '../../../../packages/contracts/index.ts';
import { SPOKEN_WORDS, looksLikeCode } from '../../../../packages/contracts/spoken.ts';

// ---- templates: a copy of :core Templates.kt (data). The native app reads them from the plugin instead.
const A = (id: number, key: string, kind: ActionDto['kind'], priority: ActionDto['priority']): ActionDto => ({ id, key, kind, priority });
const SOS = A(1, 'sos', 'SOS', 'URGENT'), HEAD = A(2, 'headcount', 'ROLLCALL', 'NEEDS_REPLY'), MEET = A(3, 'meetup', 'POINT', 'NEEDS_REPLY');
const SAFE = A(4, 'safe', 'STATUS', 'INFO'), LEAVING = A(5, 'leaving', 'TIME', 'NEEDS_REPLY');
export const DEMO_TEMPLATES: TemplateDto[] = [
  { id: 1, key: 'trip', separationMin: 5, radiusM: 500, actions: [LEAVING, MEET, A(10, 'gather', 'POINT', 'NEEDS_REPLY'), HEAD,
    A(11, 'rest', 'TIME', 'INFO'), A(12, 'wait', 'STATUS', 'INFO'), A(13, 'late', 'STATUS', 'INFO'), SOS] },
  { id: 2, key: 'event', separationMin: 3, radiusM: 150, actions: [A(20, 'together', 'STATUS', 'NEEDS_REPLY'), A(21, 'landmark', 'POINT', 'NEEDS_REPLY'),
    A(22, 'child', 'ASK', 'URGENT'), SAFE, A(23, 'water', 'POINT', 'INFO'), A(24, 'home', 'TIME', 'NEEDS_REPLY'), HEAD, SOS] },
  { id: 3, key: 'school', separationMin: 3, radiusM: 200, actions: [A(30, 'lineup', 'POINT', 'NEEDS_REPLY'), HEAD,
    A(31, 'buddy', 'ROLLCALL', 'NEEDS_REPLY'), LEAVING, A(32, 'teacher', 'POINT', 'INFO'), SOS] },
  { id: 4, key: 'rescue', separationMin: 5, radiusM: 0, actions: [SOS, SAFE, A(40, 'medical', 'ASK', 'URGENT'), A(41, 'trapped', 'ASK', 'URGENT'),
    A(42, 'hazard', 'POINT', 'NEEDS_REPLY'), A(43, 'evac', 'POINT', 'URGENT'), A(44, 'supplies', 'ASK', 'NEEDS_REPLY'), A(45, 'coming', 'STATUS', 'NEEDS_REPLY')] },
  { id: 5, key: 'convoy', separationMin: 4, radiusM: 2000, actions: [A(50, 'stop', 'POINT', 'NEEDS_REPLY'), A(51, 'fuel', 'POINT', 'INFO'),
    A(52, 'slow', 'STATUS', 'NEEDS_REPLY'), A(53, 'breakdown', 'POINT', 'URGENT'), A(54, 'waiting', 'POINT', 'INFO'), SOS] },
];

// ---- geo (adapter-side only)
const BASE = { lat: 31.5204, lon: 74.3587 };
const R = 6371000, rad = Math.PI / 180;
function offset(p: { lat: number; lon: number }, d: number, brg: number) {
  const la = p.lat * rad, lo = p.lon * rad, b = brg * rad, dr = d / R;
  const la2 = Math.asin(Math.sin(la) * Math.cos(dr) + Math.cos(la) * Math.sin(dr) * Math.cos(b));
  const lo2 = lo + Math.atan2(Math.sin(b) * Math.sin(dr) * Math.cos(la), Math.cos(dr) - Math.sin(la) * Math.sin(la2));
  return { lat: la2 / rad, lon: lo2 / rad };
}
function dist(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const dLa = (b.lat - a.lat) * rad, dLo = (b.lon - a.lon) * rad;
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLo / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
function bearing(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const y = Math.sin((b.lon - a.lon) * rad) * Math.cos(b.lat * rad);
  const x = Math.cos(a.lat * rad) * Math.sin(b.lat * rad) - Math.sin(a.lat * rad) * Math.cos(b.lat * rad) * Math.cos((b.lon - a.lon) * rad);
  return ((Math.atan2(y, x) / rad) + 360) % 360;
}
const e7 = (x: number) => Math.round(x * 1e7);

// ---- the simulated people
interface Sim {
  idx: number; name: string; pos: { lat: number; lon: number }; battery: number; hops: number; via: number | null;
  /** seconds between beacons we "hear" (null = never again). */
  every: number | null; paused?: boolean; walk?: { brg: number; mps: number; until: number };
  heardAt: number; nextAt: number; trail: TrailPointDto[]; sos?: number;
  /** how this person answers: 'here' answers, 'silent' only auto-receipts. */
  answers: boolean;
}

const OK_MS = 10_000, STALE_MS = 30_000;

export interface DemoBridge extends LostLinkBridge {
  step(): void;
  trigger(what: 'sos' | 'ring' | 'rollcall' | 'action' | 'lost' | 'back'): void;
}

export function demoBridge(opts: { now?: () => number; autoTick?: boolean } = {}): DemoBridge {
  const now = opts.now ?? (() => Date.now());
  let group: StateDto['group'] = null;
  let invite: InviteDto | undefined;
  let sims: Sim[] = [];
  let events: EventDto[] = [];
  const alerts: AlertDto[] = [];
  /** My groups in the demo: kept in memory only (a reload forgets them, like a fresh install). */
  const shelf: SavedGroupDto[] = [];
  let shelfN = 0;
  function shelve(): void {
    if (!group) return;
    for (const x of shelf) x.active = false;
    shelf.unshift({ id: `demo-${++shelfN}`, name: group.name, template: group.template, templateKnown: group.templateKnown, expiresAt: group.expiresAtMs,
      lastOpenedAt: stamp(), myName: group.myName, leaderIdx: group.leaderIdx, iAmLeader: group.myIdx === group.leaderIdx, paused: group.paused, active: true });
  }
  /** Opened-at that always moves forward, so "most recent" never ties (even on a frozen test clock). */
  const stamp = (): number => Math.max(now(), ...shelf.map((x) => x.lastOpenedAt + 1));
  function offAir(): void { group = null; invite = undefined; sims = []; events = []; alerts.length = 0; for (const x of shelf) x.active = false; }
  const stateCbs: ((s: StateDto) => void)[] = [];
  const alertCbs: ((a: AlertDto) => void)[] = [];
  const pending: { at: number; run: () => void }[] = [];
  let mySeq = 100, theirSeq = 500, startedAt = 0, script = 0, mySos: number | null = null;
  const me = { ...BASE };
  const outAlerted = new Set<number>();

  const tpl = () => DEMO_TEMPLATES.find((t) => t.key === group?.template) ?? DEMO_TEMPLATES[0]!;
  const later = (ms: number, run: () => void) => pending.push({ at: now() + ms, run });
  const raise = (a: AlertDto) => { alerts.push(a); alertCbs.forEach((cb) => cb(a)); };
  const sim = (idx: number) => sims.find((s) => s.idx === idx);
  const status = (s: Sim): Status => s.paused ? 'PAUSED' : now() - s.heardAt <= OK_MS ? 'OK' : now() - s.heardAt <= STALE_MS ? 'STALE' : 'LOST';
  const reachable = (s: Sim) => s.every !== null;

  function people(asLeader: boolean): Sim[] {
    const t = now();
    const mk = (idx: number, name: string, d: number, b: number, o: Partial<Sim>): Sim =>
      ({ idx, name, pos: offset(BASE, d, b), battery: 10, hops: 0, via: null, every: 2, heardAt: t, nextAt: t, trail: [], answers: true, ...o });
    return [
      mk(asLeader ? 17 : 0, 'Ammi', 35, 20, { battery: 12 }),
      mk(42, 'Abbu', 60, 300, { battery: 8, walk: { brg: 120, mps: 0.6, until: 40 } }),
      mk(63, 'Sara', 140, 45, { battery: 9 }),
      mk(88, 'Bilal', 90, 180, { battery: 5, hops: 1, via: 42, every: 3 }),
      mk(120, 'Zainab', 180, 250, { battery: 3, hops: 2, via: 88, every: 18, answers: false }),
      mk(150, 'Dadi', 12, 0, { battery: 13, paused: true, every: 4 }),
      mk(201, 'Ali', 120, 35, { battery: 6, hops: 1, via: 63, every: 3, walk: { brg: 40, mps: 2.5, until: 230 } }),
    ];
  }

  function start(name: string, template: TemplateKey, myName: string, myIdx: number, leaderIdx: number) {
    group = { name, template, templateKnown: true, expiresAtMs: now() + 24 * 3600_000, myIdx, leaderIdx, paused: false, sosActive: false, myName };
    sims = people(myIdx === leaderIdx); events = []; alerts.length = 0; outAlerted.clear();
    startedAt = now(); script = 0; mySos = null;
  }

  function memberDto(s: Sim): MemberDto {
    const d = dist(me, s.pos), b = bearing(me, s.pos);
    return {
      idx: s.idx, name: s.name, status: status(s), latE7: e7(s.pos.lat), lonE7: e7(s.pos.lon), accuracyM: 6 + s.hops * 3, fixAgeMin: 0,
      battery: s.battery, hops: s.hops, links: s.hops + 1, viaIdx: s.via, viaName: s.via !== null ? sim(s.via)?.name ?? null : null,
      lastNewSeqAt: s.heardAt, distanceM: d, bearingDeg: b, sos: s.sos !== undefined, leader: s.idx === group?.leaderIdx,
    };
  }

  function snapshot(): StateDto {
    if (!group) return { serviceRunning: true, group: null };
    return {
      serviceRunning: true, group: { ...group, sosActive: mySos !== null }, invite,
      me: { latE7: e7(me.lat), lonE7: e7(me.lon), accuracyM: 5, atMs: now() },
      roster: sims.map(memberDto),
      events: events.map((e) => ({ ...e, ...(e.latE7 !== null && e.lonE7 !== null
        ? { distanceM: dist(me, { lat: e.latE7 / 1e7, lon: e.lonE7 / 1e7 }), bearingDeg: bearing(me, { lat: e.latE7 / 1e7, lon: e.lonE7 / 1e7 }) } : {}) })),
      alerts: alerts.slice(-50),
    };
  }

  function emit(type: EventType, origin: number, actionId: number, param: number, point: { lat: number; lon: number } | null, target = 255): EventDto {
    const s = sim(origin);
    const ev: EventDto = {
      type, origin, eventSeq: origin === group!.myIdx ? ++mySeq : ++theirSeq, actionId, param,
      latE7: point ? e7(point.lat) : null, lonE7: point ? e7(point.lon) : null, rxAt: now(),
      hops: s?.hops ?? 0, links: (s?.hops ?? 0) + 1, viaIdx: s?.via ?? null, cancelled: false, receipts: {}, target, distanceM: null, bearingDeg: null,
    };
    events.push(ev);
    return ev;
  }

  /** Receipts for my event: phones in reach say "delivered", people who answer say here/coming a bit later. */
  function collect(ev: EventDto, answer: number | null, only?: number) {
    sims.forEach((s, i) => {
      if (only !== undefined && s.idx !== only && s.idx !== sim(only)?.via) return;
      if (!reachable(s)) return;
      later(800 + i * 500 + s.hops * 900, () => { if (reachable(s) && !ev.cancelled) ev.receipts[s.idx] = Math.max(ev.receipts[s.idx] ?? -1, 0); });
      if (answer !== null && s.answers && !s.paused && (only === undefined || s.idx === only))
        later(2500 + i * 900 + s.hops * 900, () => { if (reachable(s) && !ev.cancelled) ev.receipts[s.idx] = answer; });
    });
  }

  function incoming(type: EventType, from: Sim, actionId: number, param: number, target = 255) {
    const ev = emit(type, from.idx, actionId, param, from.pos, target);
    ev.receipts[group!.myIdx] = 0;
    const a = tpl().actions.find((x) => x.id === actionId);
    if (type === 'SOS') { from.sos = ev.eventSeq; raise({ kind: 'SosIn', atMs: now(), origin: from.idx, eventSeq: ev.eventSeq, latE7: ev.latE7, lonE7: ev.lonE7 }); }
    else if (type === 'RING') raise({ kind: 'RingIn', atMs: now(), origin: from.idx, eventSeq: ev.eventSeq });
    else if (type === 'ROLLCALL') raise({ kind: 'RollcallIn', atMs: now(), origin: from.idx, eventSeq: ev.eventSeq });
    else raise({ kind: 'ActionIn', atMs: now(), origin: from.idx, eventSeq: ev.eventSeq, actionId, param, priority: a?.priority ?? 'INFO' });
  }

  function step() {
    const t = now();
    for (let i = pending.length - 1; i >= 0; i--) if (pending[i]!.at <= t) { const p = pending.splice(i, 1)[0]!; p.run(); }
    if (!group) return;
    const secs = (t - startedAt) / 1000;
    for (const s of sims) {
      if (s.walk && dist(BASE, s.pos) < s.walk.until) s.pos = offset(s.pos, s.walk.mps, s.walk.brg);
      if (s.every !== null && t >= s.nextAt) {
        s.heardAt = t; s.nextAt = t + s.every * 1000;
        if (s.trail.length === 0 || t - s.trail[0]!.rxAt >= 5000) {
          s.trail.unshift({ rxAt: t, latE7: e7(s.pos.lat), lonE7: e7(s.pos.lon), accuracyM: 6, hops: s.hops, links: s.hops + 1, viaIdx: s.via,
            viaName: s.via !== null ? sim(s.via)?.name ?? null : null, paused: !!s.paused, distanceM: dist(me, s.pos), bearingDeg: bearing(me, s.pos) });
          s.trail.length = Math.min(s.trail.length, 60);
        }
      }
      const st = status(s);
      if (st === 'LOST' && !outAlerted.has(s.idx)) {
        outAlerted.add(s.idx);
        raise({ kind: 'OutOfRange', atMs: t, idx: s.idx, latE7: e7(s.pos.lat), lonE7: e7(s.pos.lon), viaIdx: s.via, lastHeardAt: s.heardAt });
      } else if (st === 'OK') outAlerted.delete(s.idx);
    }
    // The script: Ali drifts out of range; the leader sends a needs-reply action.
    if (script === 0 && secs > 20) { script = 1; const ali = sims.find((s) => s.name === 'Ali'); if (ali) ali.every = null; }
    if (script === 1 && secs > 26) { script = 2; trigger('action'); }
    stateCbs.forEach((cb) => cb(snapshot()));
  }

  function trigger(what: 'sos' | 'ring' | 'rollcall' | 'action' | 'lost' | 'back') {
    if (!group) return;
    const by = (n: string) => sims.find((s) => s.name === n)!;
    if (what === 'sos') { const z = by('Zainab'); z.every = 3; z.heardAt = now(); incoming('SOS', z, 1, 0); }
    if (what === 'ring') incoming('RING', by('Ammi'), 0, 0, group.myIdx);
    if (what === 'rollcall') incoming('ROLLCALL', by('Ammi'), 2, 0);
    if (what === 'action') {
      const a = tpl().actions.find((x) => x.kind === 'TIME' && x.priority !== 'INFO') ?? tpl().actions.find((x) => x.priority === 'NEEDS_REPLY');
      if (a) incoming('ACTION', by('Ammi'), a.id, a.kind === 'TIME' ? 15 : 0);
    }
    if (what === 'lost') { const ali = by('Ali'); ali.every = null; ali.heardAt = now() - STALE_MS - 1000; }
    if (what === 'back') { const ali = by('Ali'); ali.every = 3; ali.heardAt = now(); ali.walk = { brg: 220, mps: 2, until: 0 }; }
  }

  const ok = <T,>(value: T): Result<T> => ({ ok: true, value });
  const no = <T,>(code: string): Result<T> => ({ ok: false, code });
  const need = <T,>(f: () => Result<T>): Promise<Result<T>> => Promise.resolve(group ? f() : no('NO_GROUP'));

  const bridge: DemoBridge = {
    simulated: true,
    radioPermissions: async () => ({ BLUETOOTH_SCAN: true, BLUETOOTH_ADVERTISE: true, BLUETOOTH_CONNECT: true, ACCESS_FINE_LOCATION: true, POST_NOTIFICATIONS: true }),
    askRadioPermissions: async () => ({ asked: [] }),
    startService: async () => ({ ok: true }),
    stopService: async () => ({ ok: true }),
    openBatterySettings: async () => ({ ok: true }),
    shareApp: async () => no('NOT_ON_PHONE'),
    pinShortcut: async () => ok({ supported: false, asked: false }),   // a browser has no launcher
    templates: async () => ({ templates: DEMO_TEMPLATES }),

    createGroup: async ({ name, template, myName, spokenJoin }) => {
      if (group) return no('ALREADY_IN_GROUP');
      if (!name.trim()) return no('BAD_NAME');
      start(name.trim(), template, myName, 0, 0); shelve();
      const w = () => SPOKEN_WORDS[Math.floor(Math.random() * SPOKEN_WORDS.length)];
      const t = DEMO_TEMPLATES.find((x) => x.key === template)!;
      invite = { qr: `lostlink://join?v=1&g=${encodeURIComponent(name.trim())}&k=DEMO-NOT-A-KEY&t=${t.id}&x=${Math.floor(group!.expiresAtMs / 60000)}`,
        spokenCode: spokenJoin ? `${w()} ${w()} ${w()} ${String(Math.floor(Math.random() * 100)).padStart(2, '0')}` : null };
      return ok(invite);
    },
    joinByQr: async ({ uri, myName }) => {
      if (group) return no('ALREADY_IN_GROUP');
      const m = /^lostlink:\/\/join\?(.*)$/.exec(uri.trim());
      if (!m) return no('BAD_QR');
      const q = new URLSearchParams(m[1]);
      const t = DEMO_TEMPLATES.find((x) => String(x.id) === q.get('t'))?.key ?? 'trip';
      start(q.get('g') ?? 'Group', t, myName, 77, 0); shelve();
      invite = { qr: uri.trim(), spokenCode: null };
      return ok(true);
    },
    joinByCode: async ({ code, groupName, myName }) => {
      if (group) return no('ALREADY_IN_GROUP');
      if (!looksLikeCode(code).complete) return no('BAD_CODE');
      if (!groupName.trim()) return no('BAD_NAME');
      start(groupName.trim(), 'trip', myName, 77, 0); shelve();
      invite = { qr: 'lostlink://join?v=1&demo', spokenCode: code.toLowerCase().trim() };
      return ok(true);
    },
    bootState: async () => ok({ firstRun: shelf.length === 0, hasActive: !!group, savedCount: shelf.length, shelfOk: true }),
    groupsList: async () => ok(shelf.slice().sort((x, y) => y.lastOpenedAt - x.lastOpenedAt)),
    groupsOpen: async ({ id }) => {
      const g = shelf.find((x) => x.id === id); if (!g) return no('NO_SUCH_GROUP');
      if (g.active) return ok(true as const);
      offAir(); start(g.name, g.template, g.myName, g.iAmLeader ? 0 : 77, 0);
      g.active = true; g.lastOpenedAt = stamp(); return ok(true as const);
    },
    groupsClose: async () => { offAir(); return { ok: true }; },
    groupsForget: async ({ id }) => {
      const i = shelf.findIndex((x) => x.id === id); if (i < 0) return no('NO_SUCH_GROUP');
      if (shelf[i]!.active) return no('ACTIVE_USE_LEAVE');
      shelf.splice(i, 1); return ok(true as const);
    },
    leave: async () => { const i = shelf.findIndex((x) => x.active); if (i >= 0) shelf.splice(i, 1); offAir(); return { ok: true }; },
    pause: ({ on }) => need(() => { group!.paused = on; return ok(true as const); }),

    raiseSos: () => need(() => {
      if (mySos !== null) return ok(mySos);
      const ev = emit('SOS', group!.myIdx, 1, 0, me); mySos = ev.eventSeq; collect(ev, 2); return ok(ev.eventSeq);
    }),
    cancelSos: () => need(() => {
      if (mySos === null) return no('NO_SOS');
      const sos = events.find((e) => e.origin === group!.myIdx && e.eventSeq === mySos);
      if (sos) sos.cancelled = true;
      const c = emit('CANCEL', group!.myIdx, 1, mySos, null); mySos = null; return ok(c.eventSeq);
    }),
    sendAction: ({ actionId, param, latE7, lonE7 }) => need(() => {
      const a = tpl().actions.find((x) => x.id === actionId);
      if (!a) return no('UNKNOWN_ACTION');
      if (a.kind === 'SOS') { const ev = emit('SOS', group!.myIdx, 1, 0, me); mySos = ev.eventSeq; collect(ev, 2); return ok(ev.eventSeq); }
      if (a.kind === 'ROLLCALL') { const ev = emit('ROLLCALL', group!.myIdx, 2, 0, null); collect(ev, 1); return ok(ev.eventSeq); }
      const point = latE7 !== undefined && lonE7 !== undefined ? { lat: latE7 / 1e7, lon: lonE7 / 1e7 } : me;
      const ev = emit('ACTION', group!.myIdx, actionId, param, point);
      if (a.priority !== 'INFO') collect(ev, a.kind === 'TIME' || a.kind === 'POINT' ? 2 : 1);
      return ok(ev.eventSeq);
    }),
    ack: ({ origin, eventSeq, answer }) => need(() => {
      const ev = events.find((e) => e.origin === origin && e.eventSeq === eventSeq);
      if (!ev) return no('UNKNOWN_EVENT');
      ev.receipts[group!.myIdx] = Math.max(ev.receipts[group!.myIdx] ?? -1, answer);
      return ok(++mySeq);
    }),
    ring: ({ target }) => need(() => {
      if (!sim(target)) return no('UNKNOWN_MEMBER');
      const ev = emit('RING', group!.myIdx, 0, 0, me, target); collect(ev, 1, target); return ok(ev.eventSeq);
    }),
    startRollcall: () => need(() => { const ev = emit('ROLLCALL', group!.myIdx, 2, 0, null); collect(ev, 1); return ok(ev.eventSeq); }),
    rollcall: ({ eventSeq }) => need(() => {
      const ev = events.find((e) => e.origin === group!.myIdx && e.eventSeq === eventSeq);
      if (!ev) return no('UNKNOWN_EVENT');
      const out: Record<string, RollcallAnswer> = {};
      sims.forEach((s) => { const r = ev.receipts[s.idx]; out[s.idx] = r === undefined ? 'NOT_REACHED' : r === 0 ? 'DELIVERED' : 'HERE'; });
      return ok(out);
    }),

    state: async () => snapshot(),
    trail: async ({ idx }) => ok(sim(idx)?.trail.map((p) => ({ ...p, distanceM: p.latE7 !== null ? dist(me, { lat: p.latE7 / 1e7, lon: p.lonE7! / 1e7 }) : null })) ?? []),
    onState: (cb) => { stateCbs.push(cb); },
    onAlert: (cb) => { alertCbs.push(cb); },
    step, trigger,
  };
  if (opts.autoTick !== false) setInterval(step, 1000);
  return bridge;
}
