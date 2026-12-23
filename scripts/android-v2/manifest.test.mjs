import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const source = readFileSync(new URL('../patch-android.mjs', import.meta.url), 'utf8');
const block = source.split('// ---------- AndroidManifest.xml ----------')[1]
  .split('// ---------- MainActivity + BootReceiver ----------')[0];
const input = `<manifest xmlns:android="http://schemas.android.com/apk/res/android">
  <application>
    <activity android:name=".MainActivity">
      <intent-filter><category android:name="android.intent.category.LAUNCHER" /></intent-filter>
    </activity>
  </application>
</manifest>`;
const permission = 'android.permission.SYSTEM_ALERT_WINDOW';

function patch(v2, manifest = input) {
  let output;
  runInNewContext(block, {
    v2, MAIN: 'fixture', join: (...parts) => parts.join('/'),
    read: () => manifest, write: (_path, value) => { output = value; }, log: () => {},
  });
  return output;
}

test('only v2 declares overlay permission, without taking over Home', () => {
  assert.equal(patch(false).includes(permission), false);
  const v2 = patch(true);
  assert.equal(v2.split(permission).length - 1, 1);
  assert.equal(v2.includes('android.intent.category.HOME'), false);
});

test('patching v2 again does not duplicate its permission', () => {
  assert.equal(patch(true, patch(true)).split(permission).length - 1, 1);
});

test('only v2 listens for quick boot, without duplicate actions on repatch', () => {
  for (const action of ['android.intent.action.QUICKBOOT_POWERON', 'com.htc.intent.action.QUICKBOOT_POWERON']) {
    assert.equal(patch(false).includes(action), false);
    assert.equal(patch(true, patch(true)).split(action).length - 1, 1);
  }
});