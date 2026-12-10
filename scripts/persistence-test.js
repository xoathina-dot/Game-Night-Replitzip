'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createPersistence } = require('../lib/persistence.js');

const sampleState = (teamName) => ({
  r: 0,
  teams: teamName ? [{ id: 'team-1', name: teamName }] : [],
  ledger: {}
});
const isValidState = (state) => !!state &&
  Number.isInteger(state.r) &&
  Array.isArray(state.teams) &&
  !!state.ledger &&
  typeof state.ledger === 'object';

class FakeStorage {
  constructor(objects = new Map()) {
    this.objects = objects;
  }
  async init() {}
  async exists(name) {
    return { ok: true, value: this.objects.has(name) };
  }
  async downloadAsText(name) {
    return { ok: true, value: this.objects.get(name) };
  }
  async uploadFromText(name, text) {
    this.objects.set(name, text);
    return { ok: true, value: null };
  }
}

async function main() {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'game-night-persistence-'));
  const originalMode = process.env.GAME_NIGHT_STORAGE;
  process.env.GAME_NIGHT_STORAGE = 'app-storage';
  const objects = new Map();
  const storageClient = new FakeStorage(objects);

  try {
    await fs.writeFile(path.join(dataDir, 'pin.txt'), '2468');
    await fs.writeFile(path.join(dataDir, 'spielstand.json'), JSON.stringify(sampleState('Legacy team')));

    const migrated = await createPersistence({
      dataDir,
      initialState: () => sampleState(),
      validateState: isValidState,
      storageClient
    });
    assert.equal(migrated.pin, '2468');
    assert.equal(migrated.state.teams[0].name, 'Legacy team');
    console.log('PASS existing local PIN and game state migrate to App Storage');

    await fs.writeFile(path.join(dataDir, 'pin.txt'), '1357');
    await fs.writeFile(path.join(dataDir, 'spielstand.json'), JSON.stringify(sampleState('Stale bundled team')));
    const restarted = await createPersistence({
      dataDir,
      initialState: () => sampleState(),
      validateState: isValidState,
      storageClient
    });
    assert.equal(restarted.pin, '2468');
    assert.equal(restarted.state.teams[0].name, 'Legacy team');
    console.log('PASS existing cloud state wins over stale local files after an update');

    await restarted.save({ pin: '9753', state: sampleState('Saved team') });
    const saved = JSON.parse(objects.get('game-night/spielstand.json'));
    assert.equal(saved.pin, '9753');
    assert.equal(saved.state.teams[0].name, 'Saved team');
    console.log('PASS PIN and game state save together as one durable snapshot');
  } finally {
    if (originalMode === undefined) delete process.env.GAME_NIGHT_STORAGE;
    else process.env.GAME_NIGHT_STORAGE = originalMode;
    await fs.rm(dataDir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
