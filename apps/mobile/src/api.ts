/**
 * D1 — the App API. Screens import ONLY this file and the contracts (ARCHITECTURE §3).
 * api.<area>.<action>(input) → Result. Refusals come back as { ok: false, code }, never thrown;
 * a bridge crash becomes { ok: false, code: 'INTERNAL' } so a screen can always say something in plain words.
 */
import type {
  AlertDto, BootDto, InviteDto, SavedGroupDto, LostLinkBridge, Result, RollcallAnswer, StateDto, TemplateDto, TemplateKey, TrailPointDto,
} from '../../../packages/contracts/index.ts';

let bridge: LostLinkBridge | null = null;

export function useBridge(b: LostLinkBridge): void { bridge = b; }
function b(): LostLinkBridge { if (!bridge) throw new Error('no bridge'); return bridge; }

async function safe<T>(f: () => Promise<Result<T>>): Promise<Result<T>> {
  try { return await f(); } catch (e) { console.warn('[LostLink] bridge call failed', e); return { ok: false, code: 'INTERNAL' }; }
}
async function done(f: () => Promise<{ ok: boolean }>): Promise<Result<true>> {
  return safe(async () => ((await f()).ok ? { ok: true, value: true } : { ok: false, code: 'INTERNAL' }));
}

export const api = {
  get simulated(): boolean { return b().simulated; },
  device: {
    permissions: () => b().radioPermissions(),
    askPermissions: () => b().askRadioPermissions(),
    start: () => done(() => b().startService()),
    stop: () => done(() => b().stopService()),
    batterySettings: () => done(() => b().openBatterySettings()),
    shareApp: () => safe(() => b().shareApp()),
    pinShortcut: () => safe(() => b().pinShortcut()),
    /** Only asks whether the launcher can pin; never shows a dialog. */
    pinShortcutSupported: () => safe(() => b().pinShortcut({ checkOnly: true })),
  },
  group: {
    templates: async (): Promise<TemplateDto[]> => (await b().templates()).templates,
    create: (name: string, template: TemplateKey, myName: string, spokenJoin: boolean): Promise<Result<InviteDto>> =>
      safe(() => b().createGroup({ name, template, myName, spokenJoin })),
    joinByQr: (uri: string, myName: string) => safe(() => b().joinByQr({ uri, myName })),
    joinByCode: (code: string, groupName: string, myName: string) => safe(() => b().joinByCode({ code, groupName, myName })),
    leave: () => done(() => b().leave()),
  },
  /** "My groups": saved groups, most recently opened first; only one is on the air (active). */
  groups: {
    boot: (): Promise<Result<BootDto>> => safe(() => b().bootState()),
    list: (): Promise<Result<SavedGroupDto[]>> => safe(() => b().groupsList()),
    /** Put a saved group on the air; the one on the air now stays saved. */
    open: (id: string) => safe(() => b().groupsOpen({ id })),
    /** Off the air, still saved: call before Create/Join of another group. */
    close: () => done(() => b().groupsClose()),
    /** Delete a saved group that is not on the air (the active one is removed with group.leave). */
    forget: (id: string) => safe(() => b().groupsForget({ id })),
  },
  share: {
    pause: () => safe(() => b().pause({ on: true })),
    resume: () => safe(() => b().pause({ on: false })),
  },
  sos: {
    raise: () => safe(() => b().raiseSos()),
    cancel: () => safe(() => b().cancelSos()),
  },
  action: {
    send: (actionId: number, param: number, point?: { latE7: number; lonE7: number }) =>
      safe(() => b().sendAction({ actionId, param, ...(point ?? {}) })),
    ack: (origin: number, eventSeq: number, answer: number) => safe(() => b().ack({ origin, eventSeq, answer })),
    ring: (target: number) => safe(() => b().ring({ target })),
  },
  rollcall: {
    start: () => safe(() => b().startRollcall()),
    result: (eventSeq: number): Promise<Result<Record<string, RollcallAnswer>>> => safe(() => b().rollcall({ eventSeq })),
  },
  roster: {
    state: (): Promise<StateDto> => b().state(),
    trail: (idx: number): Promise<Result<TrailPointDto[]>> => safe(() => b().trail({ idx })),
    watch: (onState: (s: StateDto) => void, onAlert: (a: AlertDto) => void): void => { b().onState(onState); b().onAlert(onAlert); },
  },
};
