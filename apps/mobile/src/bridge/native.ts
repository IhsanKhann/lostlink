import { registerPlugin } from '@capacitor/core';
import type { AlertDto, LostLinkBridge, StateDto } from '../../../../packages/contracts/index.ts';

/** Door D1': the Kotlin plugin "LostLink" (LostLinkPlugin.kt). No logic here: calls in, events out. */
type Native = Omit<LostLinkBridge, 'simulated' | 'onState' | 'onAlert'> & {
  addListener(event: 'state', cb: (s: StateDto) => void): Promise<unknown>;
  addListener(event: 'alert', cb: (a: AlertDto) => void): Promise<unknown>;
};

export function nativeBridge(): LostLinkBridge {
  const p = registerPlugin<Native>('LostLink');
  return {
    simulated: false,
    radioPermissions: () => p.radioPermissions(),
    askRadioPermissions: () => p.askRadioPermissions(),
    startService: () => p.startService(),
    stopService: () => p.stopService(),
    openBatterySettings: () => p.openBatterySettings(),
    shareApp: () => p.shareApp(),
    pinShortcut: (o) => p.pinShortcut(o),
    templates: () => p.templates(),
    createGroup: (o) => p.createGroup(o),
    joinByQr: (o) => p.joinByQr(o),
    joinByCode: (o) => p.joinByCode(o),
    leave: () => p.leave(),
    bootState: () => p.bootState(),
    groupsList: () => p.groupsList(),
    groupsOpen: (o) => p.groupsOpen(o),
    groupsClose: () => p.groupsClose(),
    groupsForget: (o) => p.groupsForget(o),
    pause: (o) => p.pause(o),
    raiseSos: () => p.raiseSos(),
    cancelSos: () => p.cancelSos(),
    sendAction: (o) => p.sendAction(o),
    ack: (o) => p.ack(o),
    ring: (o) => p.ring(o),
    startRollcall: () => p.startRollcall(),
    rollcall: (o) => p.rollcall(o),
    state: () => p.state(),
    trail: (o) => p.trail(o),
    onState: (cb) => { void p.addListener('state', cb); },
    onAlert: (cb) => { void p.addListener('alert', cb); },
  };
}
