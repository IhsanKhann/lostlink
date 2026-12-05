/**
 * D1 contracts: the shapes that cross from the TypeScript UI to the App API and the "LostLink" Capacitor plugin.
 * They mirror the Kotlin views in :core (services/LostLinkNode.kt) and the JSON built in LostLinkPlugin.kt.
 * Coordinates stay int32 × 1e-7° (never floats on the wire). Refusals are values: { ok: false, code }.
 */

export type Result<T> = { ok: true; value: T } | { ok: false; code: string };

export type Status = 'OK' | 'STALE' | 'LOST' | 'PAUSED';
export type Priority = 'INFO' | 'NEEDS_REPLY' | 'URGENT';
export type ActionKind = 'STATUS' | 'POINT' | 'TIME' | 'ROLLCALL' | 'ASK' | 'SOS';
export type EventType = 'SOS' | 'ACTION' | 'ROLLCALL' | 'CANCEL' | 'RING';
export type TemplateKey = 'trip' | 'event' | 'school' | 'rescue' | 'convoy';

/** ACK answers: 0 delivered (automatic), 1 here / seen / heard it, 2 coming. */
export const ANSWER = { DELIVERED: 0, HERE: 1, COMING: 2 } as const;
export type RollcallAnswer = 'HERE' | 'DELIVERED' | 'NOT_REACHED';

export interface ActionDto { id: number; key: string; kind: ActionKind; priority: Priority }
export interface TemplateDto { id: number; key: TemplateKey; separationMin: number; radiusM: number; actions: ActionDto[] }

export interface GroupDto {
  name: string; template: TemplateKey; templateKnown: boolean; expiresAtMs: number;
  myIdx: number; leaderIdx: number; paused: boolean; sosActive: boolean; myName: string;
}
export interface InviteDto { qr: string; spokenCode: string | null }

/** "My groups": one saved group (LostLinkPlugin.groupsList). Only one is on the air at a time: [active]. */
export interface SavedGroupDto {
  id: string; name: string; template: TemplateKey; templateKnown: boolean; expiresAt: number; lastOpenedAt: number;
  myName: string; leaderIdx: number; iAmLeader: boolean; paused: boolean; active: boolean;
}
/** What the startup screen routes on: firstRun → Welcome, hasActive → Group home, savedCount > 0 → My groups.
 *  shelfOk = false: saved groups exist but could not be read (key or file lost); say so, never show "no groups". */
export interface BootDto { firstRun: boolean; hasActive: boolean; savedCount: number; shelfOk: boolean }
export interface MeDto { latE7: number; lonE7: number; accuracyM: number; atMs: number }

export interface MemberDto {
  idx: number; name: string | null; status: Status;
  latE7: number | null; lonE7: number | null; accuracyM: number | null; fixAgeMin: number;
  /** 0–15 as carried in the beacon. */
  battery: number;
  /** Relay hops before the last link (0 = heard directly). The UI shows [links] = hops + 1. */
  hops: number; links: number; viaIdx: number | null; viaName: string | null;
  lastNewSeqAt: number; distanceM: number | null; bearingDeg: number | null; sos: boolean; leader: boolean;
  /** dBm of their own radio when heard directly in the last 30 s; null otherwise (never estimated). */
  rssi?: number | null;
}

export interface EventDto {
  type: EventType; origin: number; eventSeq: number; actionId: number; param: number;
  latE7: number | null; lonE7: number | null; rxAt: number; hops: number; links: number; viaIdx: number | null;
  cancelled: boolean;
  /** acker idx (as a string key) → answer. */
  receipts: Record<string, number>;
  target: number; distanceM: number | null; bearingDeg: number | null;
}

export type AlertDto =
  | { kind: 'OutOfRange'; atMs: number; idx: number; latE7: number | null; lonE7: number | null; viaIdx: number | null; lastHeardAt: number }
  | { kind: 'SosIn'; atMs: number; origin: number; eventSeq: number; latE7: number | null; lonE7: number | null }
  | { kind: 'SosCancelled'; atMs: number; origin: number; eventSeq: number }
  | { kind: 'FarFromGroup'; atMs: number; idx: number; distanceM: number }
  | { kind: 'ActionIn'; atMs: number; origin: number; eventSeq: number; actionId: number; param: number; priority: Priority }
  | { kind: 'IndexChanged'; atMs: number; from: number; to: number }
  | { kind: 'RingIn'; atMs: number; origin: number; eventSeq: number }
  | { kind: 'RollcallIn'; atMs: number; origin: number; eventSeq: number };

/** Live proof strip (field test R2): read from Android by LiveProof.kt. Absent in the browser demo. */
export interface ProofDto {
  /** null = could not read (never "off"). activeNetwork: exactly "none" = offline; "unknown (…)" / "error: …" = could not read. */
  sinceMs: number; airplaneMode: boolean | null; activeNetwork: string;
  uidRxBytes: number | null; uidTxBytes: number | null; bluetoothOn: boolean | null; listening: boolean;
  framesHeard: number; framesOpened: number; lastPacketAtMs: number | null;
  /** R6: listening only means "scan requested, no failure reported" — Android never confirms. The proof is lastFrameAtMs. */
  scanFailures?: number; scanStartedAtMs?: number | null; lastFrameAtMs?: number | null; advDuplicateCallbacks?: number;
}

export interface StateDto {
  serviceRunning: boolean;
  proof?: ProofDto;
  group: GroupDto | null;
  invite?: InviteDto;
  me?: MeDto;
  roster?: MemberDto[];
  events?: EventDto[];
  alerts?: AlertDto[];
}

export interface TrailPointDto {
  rxAt: number; latE7: number | null; lonE7: number | null; accuracyM: number | null;
  hops: number; links: number; viaIdx: number | null; viaName: string | null; paused: boolean;
  distanceM: number | null; bearingDeg: number | null;
}

export type Permissions = Record<string, boolean>;

/** Door D1': exactly the methods of LostLinkPlugin.kt. Implemented by the native plugin and by the demo adapter. */
export interface LostLinkBridge {
  /** true only for the browser demo adapter: every screen then shows "DEMO · simulated". */
  readonly simulated: boolean;
  radioPermissions(): Promise<Permissions>;
  askRadioPermissions(): Promise<{ asked: string[] }>;
  startService(): Promise<{ ok: boolean }>;
  stopService(): Promise<{ ok: boolean }>;
  openBatterySettings(): Promise<{ ok: boolean }>;
  shareApp(): Promise<Result<number>>;
  /** Ask Android to show its own "Add to Home screen?" dialog (sideloaded apps get no icon). supported=false: hide the offer. */
  pinShortcut(o?: { checkOnly?: boolean }): Promise<Result<{ supported: boolean; asked: boolean }>>;

  templates(): Promise<{ templates: TemplateDto[] }>;
  createGroup(o: { name: string; template: TemplateKey; myName: string; spokenJoin: boolean }): Promise<Result<InviteDto>>;
  joinByQr(o: { uri: string; myName: string }): Promise<Result<true>>;
  joinByCode(o: { code: string; groupName: string; myName: string }): Promise<Result<true>>;
  leave(): Promise<{ ok: boolean }>;
  bootState(): Promise<Result<BootDto>>;
  groupsList(): Promise<Result<SavedGroupDto[]>>;
  groupsOpen(o: { id: string }): Promise<Result<true>>;
  groupsClose(): Promise<{ ok: boolean }>;
  groupsForget(o: { id: string }): Promise<Result<true>>;
  pause(o: { on: boolean }): Promise<Result<true>>;

  raiseSos(): Promise<Result<number>>;
  cancelSos(): Promise<Result<number>>;
  sendAction(o: { actionId: number; param: number; latE7?: number; lonE7?: number }): Promise<Result<number>>;
  ack(o: { origin: number; eventSeq: number; answer: number }): Promise<Result<number>>;
  ring(o: { target: number }): Promise<Result<number>>;
  startRollcall(): Promise<Result<number>>;
  rollcall(o: { eventSeq: number }): Promise<Result<Record<string, RollcallAnswer>>>;

  state(): Promise<StateDto>;
  trail(o: { idx: number }): Promise<Result<TrailPointDto[]>>;

  /** Events out of the core: "state" every tick, "alert" when one is raised. */
  onState(cb: (s: StateDto) => void): void;
  onAlert(cb: (a: AlertDto) => void): void;
}
