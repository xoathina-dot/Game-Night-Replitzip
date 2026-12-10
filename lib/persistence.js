'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const OBJECT_NAME = 'game-night/spielstand.json';
const SNAPSHOT_FORMAT = 'game-night-persistent-state';
const SNAPSHOT_VERSION = 1;

function writeAtomic(file, contents) {
  const temp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temp, contents, { mode: 0o600 });
  fs.renameSync(temp, file);
}

function readLegacyFiles(dataDir, initialState, validateState) {
  const pinFile = path.join(dataDir, 'pin.txt');
  const stateFile = path.join(dataDir, 'spielstand.json');
  let pin;
  let state = initialState();

  if (fs.existsSync(pinFile)) {
    pin = fs.readFileSync(pinFile, 'utf8').trim();
    if (!/^\d{4}$/.test(pin)) {
      throw new Error(`Die vorhandene PIN-Datei ist ungültig: ${pinFile}`);
    }
  } else {
    pin = String(crypto.randomInt(1000, 10000));
  }

  if (fs.existsSync(stateFile)) {
    let saved;
    try {
      saved = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
    } catch (error) {
      throw new Error(`Der vorhandene Spielstand ist keine gültige JSON-Datei: ${stateFile}`, { cause: error });
    }
    if (!validateState(saved)) {
      throw new Error(`Der vorhandene Spielstand hat ein ungültiges Format: ${stateFile}`);
    }
    state = saved;
  }

  return { pin, state };
}

function validateSnapshot(snapshot, validateState) {
  return snapshot &&
    snapshot.format === SNAPSHOT_FORMAT &&
    snapshot.version === SNAPSHOT_VERSION &&
    /^\d{4}$/.test(String(snapshot.pin || '')) &&
    validateState(snapshot.state);
}

function unwrapResult(result, action) {
  if (!result || !result.ok) {
    const detail = result && result.error && (result.error.message || String(result.error));
    throw new Error(`App Storage konnte ${action} nicht ausführen${detail ? `: ${detail}` : ''}`);
  }
  return result.value;
}

async function createPersistence({ dataDir, initialState, validateState, storageClient }) {
  fs.mkdirSync(dataDir, { recursive: true });
  const cloudMode = process.env.REPLIT_DEPLOYMENT === '1' || process.env.GAME_NIGHT_STORAGE === 'app-storage';
  const localPath = path.join(dataDir, 'spielstand.json');
  const localPinPath = path.join(dataDir, 'pin.txt');

  if (!cloudMode) {
    const legacy = readLegacyFiles(dataDir, initialState, validateState);
    return {
      ...legacy,
      async save(snapshot) {
        const previousPin = fs.existsSync(localPinPath) ? fs.readFileSync(localPinPath, 'utf8') : null;
        const previousState = fs.existsSync(localPath) ? fs.readFileSync(localPath, 'utf8') : null;
        try {
          writeAtomic(localPinPath, String(snapshot.pin));
          writeAtomic(localPath, JSON.stringify(snapshot.state));
        } catch (error) {
          try {
            if (previousPin === null) fs.rmSync(localPinPath, { force: true });
            else writeAtomic(localPinPath, previousPin);
            if (previousState === null) fs.rmSync(localPath, { force: true });
            else writeAtomic(localPath, previousState);
          } catch (rollbackError) {
            console.error('Rollback nach fehlgeschlagenem Speichern misslungen:', rollbackError);
          }
          throw error;
        }
      }
    };
  }

  let client = storageClient;
  if (!client) {
    let Client;
    try {
      ({ Client } = await import('@replit/object-storage'));
    } catch (error) {
      throw new Error('App Storage ist für veröffentlichte Läufe erforderlich, aber das SDK konnte nicht geladen werden.', { cause: error });
    }
    client = new Client();
  }
  const bucketId = process.env.GAME_NIGHT_BUCKET_ID;
  if (!bucketId && !storageClient) {
    throw new Error('GAME_NIGHT_BUCKET_ID fehlt. Erstelle einen App-Storage-Bucket und setze seine ID als Umgebungsvariable.');
  }
  await client.init(bucketId || undefined);

  const exists = unwrapResult(await client.exists(OBJECT_NAME), 'den Spielstand zu prüfen');
  if (exists) {
    const text = unwrapResult(await client.downloadAsText(OBJECT_NAME), 'den Spielstand zu laden');
    let snapshot;
    try {
      snapshot = JSON.parse(text);
    } catch (error) {
      throw new Error('Der Spielstand in App Storage ist beschädigt und wurde nicht überschrieben.', { cause: error });
    }
    if (!validateSnapshot(snapshot, validateState)) {
      throw new Error('Der Spielstand in App Storage ist ungültig oder nicht kompatibel und wurde nicht überschrieben.');
    }
    return {
      pin: String(snapshot.pin),
      state: snapshot.state,
      async save(nextSnapshot) {
        const result = await client.uploadFromText(OBJECT_NAME, JSON.stringify({
          format: SNAPSHOT_FORMAT,
          version: SNAPSHOT_VERSION,
          updatedAt: new Date().toISOString(),
          pin: String(nextSnapshot.pin),
          state: nextSnapshot.state
        }));
        unwrapResult(result, 'den Spielstand zu speichern');
      }
    };
  }

  // First cloud start: copy existing local files once, without allowing an old
  // deployment's bundled files to replace a cloud snapshot on later starts.
  const legacy = readLegacyFiles(dataDir, initialState, validateState);
  const initialSnapshot = {
    format: SNAPSHOT_FORMAT,
    version: SNAPSHOT_VERSION,
    updatedAt: new Date().toISOString(),
    pin: legacy.pin,
    state: legacy.state
  };
  unwrapResult(await client.uploadFromText(OBJECT_NAME, JSON.stringify(initialSnapshot)), 'den vorhandenen Spielstand zu migrieren');
  console.log(fs.existsSync(localPath) || fs.existsSync(localPinPath)
    ? 'Vorhandene spielstand/ Dateien wurden einmalig nach App Storage migriert.'
    : 'Neuer dauerhafter Spielstand wurde in App Storage angelegt.');

  return {
    pin: legacy.pin,
    state: legacy.state,
    async save(nextSnapshot) {
      const result = await client.uploadFromText(OBJECT_NAME, JSON.stringify({
        format: SNAPSHOT_FORMAT,
        version: SNAPSHOT_VERSION,
        updatedAt: new Date().toISOString(),
        pin: String(nextSnapshot.pin),
        state: nextSnapshot.state
      }));
      unwrapResult(result, 'den Spielstand zu speichern');
    }
  };
}

module.exports = { createPersistence };
