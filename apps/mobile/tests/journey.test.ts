// D1 journeys through api.ts on the demo adapter (the browser click-through path): create → see → act → receipts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { api, useBridge } from '../src/api.ts';
import { demoBridge } from '../src/bridge/demo.ts';

function setup() {
  let now = 1_800_000_000_000;
  const d = demoBridge({ now: () => now, autoTick: false });
  useBridge(d);
  const step = (n = 1) => { for (let i = 0; i < n; i++) { now += 1000; d.step(); } };
  return { d, step };
}

test('create → roster → leaving action collects receipts → roll call → SOS with receipts → cancel → leave', async () => {
  const { step } = setup();
  assert.deepEqual(await api.group.create('', 'trip', 'Ahmed', false), { ok: false, code: 'BAD_NAME' });
  const inv = await api.group.create('Naran Trip', 'trip', 'Ahmed', true);
  assert.ok(inv.ok && inv.value.spokenCode && inv.value.qr.startsWith('lostlink://join?'));
  assert.deepEqual(await api.group.create('x', 'trip', 'A', false), { ok: false, code: 'ALREADY_IN_GROUP' });
  step(2);
  let s = await api.roster.state();
  assert.equal(s.group?.myName, 'Ahmed'); assert.ok((s.roster ?? []).length >= 5);
  assert.ok(s.roster!.every((m) => m.links === m.hops + 1));
  assert.equal(s.roster!.find((m) => m.name === 'Dadi')?.status, 'PAUSED', 'paused is not lost');

  const sent = await api.action.send(5, 15);
  assert.ok(sent.ok);
  step(8);
  s = await api.roster.state();
  const ev = s.events!.find((e) => e.eventSeq === (sent.ok ? sent.value : -1))!;
  assert.equal(ev.param, 15);
  assert.ok(Object.values(ev.receipts).includes(2), 'someone is coming');

  const rc = await api.rollcall.start(); assert.ok(rc.ok);
  step(10);
  const res = await api.rollcall.result(rc.ok ? rc.value : -1);
  assert.ok(res.ok);
  const vals = Object.values(res.ok ? res.value : {});
  assert.ok(vals.includes('HERE') && vals.includes('DELIVERED'));

  const sos = await api.sos.raise(); assert.ok(sos.ok);
  step(8);
  s = await api.roster.state();
  assert.equal(s.group?.sosActive, true);
  assert.ok(Object.values(s.events!.find((e) => e.type === 'SOS')!.receipts).includes(2));
  assert.ok((await api.sos.cancel()).ok);
  assert.deepEqual(await api.sos.cancel(), { ok: false, code: 'NO_SOS' });

  assert.ok((await api.group.leave()).ok);
  assert.equal((await api.roster.state()).group, null);
});

test('separation: a member who goes unheard raises OutOfRange once, with last-known kept', async () => {
  const { d, step } = setup();
  const alerts: string[] = [];
  api.roster.watch(() => undefined, (a) => alerts.push(a.kind));
  await api.group.create('Family', 'event', 'Ahmed', false);
  step(3);
  d.trigger('lost'); step(2);
  const s = await api.roster.state();
  const ali = s.roster!.find((m) => m.name === 'Ali')!;
  assert.equal(ali.status, 'LOST'); assert.ok(ali.distanceM !== null, 'last-known position kept');
  step(5);
  assert.equal(alerts.filter((k) => k === 'OutOfRange').length, 1);
});

test('join by code: wrong words are refused in plain codes; right words join', async () => {
  setup();
  assert.deepEqual(await api.group.joinByCode('apple banana mango 12', 'Family', 'Ali'), { ok: false, code: 'BAD_CODE' });
  assert.ok((await api.group.joinByCode('aasman chai patang 47', 'Family', 'Ali')).ok);
});

test('My groups: fresh start routes to Welcome; create shelves; close keeps it saved; open switches back; forget refuses the active one', async () => {
  setup();
  let b = await api.groups.boot();
  assert.ok(b.ok && b.value.firstRun && b.value.savedCount === 0 && b.value.shelfOk);
  assert.ok((await api.group.create('Naran Trip', 'trip', 'Ahmed', false)).ok);
  let l = await api.groups.list();
  assert.ok(l.ok && l.value.length === 1 && l.value[0]!.active && l.value[0]!.iAmLeader);
  const naran = l.value[0]!.id;
  assert.deepEqual(await api.groups.forget(naran), { ok: false, code: 'ACTIVE_USE_LEAVE' });
  assert.ok((await api.groups.close()).ok);
  assert.equal((await api.roster.state()).group, null, 'closed = off the air');
  b = await api.groups.boot();
  assert.ok(b.ok && !b.value.hasActive && b.value.savedCount === 1, 'still saved after close');
  assert.ok((await api.group.create('School gate', 'school', 'Ahmed', false)).ok);
  l = await api.groups.list();
  assert.ok(l.ok && l.value.length === 2 && l.value[0]!.name === 'School gate' && l.value.filter((g) => g.active).length === 1);
  assert.ok((await api.groups.close()).ok);
  assert.ok((await api.groups.open(naran)).ok);
  assert.equal((await api.roster.state()).group?.name, 'Naran Trip');
  l = await api.groups.list();
  assert.ok(l.ok && l.value[0]!.id === naran && l.value[0]!.active, 'opened group is most recent');
  const school = l.value.find((g) => g.name === 'School gate')!.id;
  assert.ok((await api.groups.forget(school)).ok);
  assert.ok((await api.group.leave()).ok);
  l = await api.groups.list();
  assert.ok(l.ok && l.value.length === 0, 'leave deletes the group from the shelf');
});
