import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addNotesToPattern,
  createEmptySteps,
  duplicatePattern,
  isChannelAudible,
  removeNoteFromPattern,
  resizePatternSteps,
  toggleStepInProject,
  updateNoteInPattern,
  validateProjectJson,
} from './storage';
import { DEMO_PROJECTS } from '../data/presets';

test('toggleStepInProject toggles step activation without mutating source', () => {
  const base = DEMO_PROJECTS[0];
  const patId = base.patterns[0].id;
  const chId = base.channels[0].id;
  const before = base.patterns[0].channels[chId].steps[1].active;
  const next = toggleStepInProject(base, patId, chId, 1);
  assert.equal(next.patterns[0].channels[chId].steps[1].active, !before);
  assert.equal(base.patterns[0].channels[chId].steps[1].active, before);
});

test('add, update, and remove notes inside a pattern channel', () => {
  const base = DEMO_PROJECTS[0];
  const patId = base.patterns[0].id;
  const chId = base.channels[4].id;
  const initialCount = base.patterns[0].channels[chId].notes.length;

  const added = addNotesToPattern(base, patId, chId, [
    { id: 'unit_note_1', pitch: 60, startStep: 2, duration: 2, velocity: 0.9 },
  ]);
  assert.equal(added.patterns[0].channels[chId].notes.length, initialCount + 1);

  const updated = updateNoteInPattern(added, patId, chId, 'unit_note_1', {
    pitch: 64,
    duration: 4,
  });
  const found = updated.patterns[0].channels[chId].notes.find((n) => n.id === 'unit_note_1');
  assert.equal(found?.pitch, 64);
  assert.equal(found?.duration, 4);

  const removed = removeNoteFromPattern(updated, patId, chId, 'unit_note_1');
  assert.equal(removed.patterns[0].channels[chId].notes.length, initialCount);
});

test('duplicatePattern and resizePatternSteps preserve pattern structure', () => {
  const pat = DEMO_PROJECTS[0].patterns[0];
  const dup = duplicatePattern(pat, 5);
  assert.notEqual(dup.id, pat.id);
  assert.equal(dup.name, 'Pattern 5');

  const doubled = resizePatternSteps(pat, 32);
  assert.equal(doubled.lengthSteps, 32);
  const firstChannelId = Object.keys(pat.channels)[0];
  assert.equal(doubled.channels[firstChannelId].steps.length, 32);
});

test('isChannelAudible respects mute and solo precedence', () => {
  assert.equal(isChannelAudible({ muted: false, solo: false }, false), true);
  assert.equal(isChannelAudible({ muted: true, solo: false }, false), false);
  assert.equal(isChannelAudible({ muted: false, solo: false }, true), false);
  assert.equal(isChannelAudible({ muted: true, solo: true }, true), true);
});

test('validateProjectJson accepts valid project and rejects malformed payloads', () => {
  assert.equal(validateProjectJson(null), null);
  assert.equal(validateProjectJson({ name: 'bad' }), null);
  const valid = validateProjectJson(DEMO_PROJECTS[0]);
  assert.ok(valid);
  assert.equal(valid.name, DEMO_PROJECTS[0].name);
  assert.equal(createEmptySteps(16).length, 16);
});
