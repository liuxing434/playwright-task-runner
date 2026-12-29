import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildLaunchOptions,
  resolveBrowserExecutable,
  resolveProfileDir,
} from '../src/browser/launcher.js';

test('resolves browser settings from the environment', () => {
  assert.equal(resolveBrowserExecutable({ CX_BROWSER_PATH: 'browser-bin' }), 'browser-bin');
  assert.equal(resolveBrowserExecutable({}), undefined);
  assert.equal(resolveProfileDir({ CX_PROFILE_DIR: 'profile-dir' }), 'profile-dir');
  assert.equal(resolveProfileDir({}), undefined);
});

test('builds default options and honors explicit overrides', () => {
  assert.deepEqual(buildLaunchOptions({}, {}), {
    headless: true,
    executablePath: undefined,
    userDataDir: undefined,
  });
  assert.deepEqual(buildLaunchOptions({
    executablePath: 'custom-bin',
    profileDir: 'custom-profile',
  }, {
    CX_BROWSER_PATH: 'env-bin',
    CX_PROFILE_DIR: 'env-profile',
  }), {
    headless: true,
    executablePath: 'custom-bin',
    userDataDir: 'custom-profile',
  });
});
