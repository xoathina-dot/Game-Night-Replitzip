'use strict';

const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs/promises');
const http = require('node:http');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const PAGES = [
  ['start', '/'],
  ['team', '/play'],
  ['stage', '/screen'],
  ['host', '/host'],
  ['certificate', '/urkunde']
];

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close((error) => error ? reject(error) : resolve(port));
    });
  });
}

function getPage(port, pathname, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.get({ hostname: '127.0.0.1', port, path: pathname, headers, timeout: 1500 }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, type: res.headers['content-type'], body }));
    });
    req.once('timeout', () => req.destroy(new Error('Request timed out')));
    req.once('error', reject);
  });
}

function postJson(port, pathname, value, headers = {}) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(value);
    const req = http.request({
      hostname: '127.0.0.1',
      port,
      path: pathname,
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data), ...headers },
      timeout: 1500
    }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, body }));
    });
    req.once('timeout', () => req.destroy(new Error('Request timed out')));
    req.once('error', reject);
    req.end(data);
  });
}

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitUntilReady(port, child, getOutput) {
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`Server exited before becoming ready.\n${getOutput()}`);
    }
    try {
      await getPage(port, '/');
      return;
    } catch {
      await pause(100);
    }
  }
  throw new Error(`Server did not start within 10 seconds.\n${getOutput()}`);
}

async function stop(child) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  await new Promise((resolve) => {
    child.once('close', resolve);
    child.kill('SIGTERM');
  });
}

async function main() {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'game-night-smoke-'));
  const port = await freePort();
  const env = {
    ...process.env,
    PORT: String(port),
    GAME_NIGHT_DATA_DIR: dataDir,
    PUBLIC_URL: '',
    REPLIT_DEV_DOMAIN: '',
    REPLIT_DOMAINS: '',
    REPLIT_DEPLOYMENT: '',
    GAME_NIGHT_STORAGE: 'local'
  };
  let child = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env,
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let output = '';
  const captureOutput = (process) => {
    process.stdout.setEncoding('utf8').on('data', (chunk) => { output += chunk; });
    process.stderr.setEncoding('utf8').on('data', (chunk) => { output += chunk; });
  };
  captureOutput(child);

  try {
    await waitUntilReady(port, child, () => output);
    for (const [name, pathname] of PAGES) {
      const response = await getPage(port, pathname);
      assert.equal(response.status, 200, `${name} page (${pathname}) should return HTTP 200`);
      assert.match(response.type || '', /^text\/html\b/, `${name} page should be HTML`);
      console.log(`PASS ${name}: ${pathname}`);
    }

    const initialInfo = await getPage(port, '/api/info');
    const pin = JSON.parse(initialInfo.body).pin;
    assert.match(pin, /^\d{4}$/);

    const noPinBackup = await getPage(port, '/api/backup');
    assert.equal(noPinBackup.status, 403, 'backup should require the host PIN');
    const wrongPinBackup = await getPage(port, '/api/backup', { 'x-host-pin': '0000' });
    assert.equal(wrongPinBackup.status, 403, 'backup should reject an incorrect host PIN');

    const joined = await postJson(port, '/api/join', { name: 'Latest saved backup team' });
    assert.equal(joined.status, 200);
    const backupResponse = await getPage(port, '/api/backup', { 'x-host-pin': pin });
    assert.equal(backupResponse.status, 200, 'backup should succeed with the host PIN');
    const backup = JSON.parse(backupResponse.body);
    assert.equal(backup.format, 'game-night-spielstand');
    assert.equal(backup.state.teams.some((team) => team.name === 'Latest saved backup team'), true,
      'backup should include the latest saved game state');
    console.log('PASS backup requires the host PIN and includes the latest game state');

    const invalidSnapshot = JSON.parse(JSON.stringify(backup));
    invalidSnapshot.state.teams = 'not-a-team-list';
    const invalidRestore = await postJson(port, '/api/restore', { backup: invalidSnapshot }, { 'x-host-pin': pin });
    assert.equal(invalidRestore.status, 400, 'restore should reject an invalid snapshot');
    const activeResults = await getPage(port, '/api/results');
    assert.equal(JSON.parse(activeResults.body).teams.some((team) => team.name === 'Latest saved backup team'), true,
      'an invalid restore should leave the active game unchanged');
    assert.equal(JSON.parse((await getPage(port, '/api/info')).body).pin, pin,
      'an invalid restore should leave the active host PIN unchanged');
    console.log('PASS invalid restore leaves the active game and PIN unchanged');

    const restoredBackup = JSON.parse(JSON.stringify(backup));
    restoredBackup.pin = '8642';
    restoredBackup.state.teams[0].name = 'Restored backup team';
    const restoreResponse = await postJson(port, '/api/restore', { backup: restoredBackup }, { 'x-host-pin': pin });
    assert.equal(restoreResponse.status, 200, 'valid backup should restore successfully');
    const restoredInfo = await getPage(port, '/api/info');
    assert.equal(JSON.parse(restoredInfo.body).pin, '8642', 'restore should apply the backup PIN');
    const restoredResults = await getPage(port, '/api/results');
    assert.equal(JSON.parse(restoredResults.body).teams.some((team) => team.name === 'Restored backup team'), true,
      'restore should replace the active game with the backup state');
    await stop(child);

    child = spawn(process.execPath, ['server.js'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
    captureOutput(child);
    await waitUntilReady(port, child, () => output);
    const restartedInfo = await getPage(port, '/api/info');
    assert.equal(JSON.parse(restartedInfo.body).pin, '8642', 'restored host PIN should survive a process restart');
    const results = await getPage(port, '/api/results');
    assert.ok(JSON.parse(results.body).teams.some((team) => team.name === 'Restored backup team'),
      'restored game state should survive a process restart');
    console.log('PASS restored game state and PIN survive a process restart');
    console.log('All Game Night persistence and page smoke tests passed.');
  } finally {
    await stop(child);
    await fs.rm(dataDir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
