import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { formatSessionIdentity, getAiPrivateSessionScope, getAiWidgetScope, getAiChatStorageKey, hasCurrentAiSession } from '../src/utils/bnaAiIdentity.js';

const student = (fullName, extra = {}) => ({ role: 'student', accountId: 'SYNTH-TEST-001', token: 'synthetic-session-token', email: 'person@example.invalid', fullName, ...extra });
const examples = [
  ['Muhammad Zayan', 'Zayan'],
  ['Lina Example', 'Lina'],
  ['Rayyan Bin Example', 'Rayyan'],
  ['Mohammad Ali', 'Ali'],
  ['MOHAMMED RAYAN', 'RAYAN'],
  ['Muhammed Adeel', 'Adeel'],
  ['Mohd. Bilal', 'Bilal'],
  ['Md. Owais', 'Owais'],
  ['M. Huzaifa', 'Huzaifa'],
  ['M.Zayan', 'Zayan'],
  ['Md.Zayan', 'Zayan'],
  ['S.M.Haris Example', 'Haris'],
  ['St.John Example', 'St.John'],
  ['محمد احمد', 'احمد'],
  ['محمد', 'محمد'],
  ['Muhammad', 'Muhammad'],
  ['S. M. Haris Example', 'Haris'],
  ['Dr. Ayesha Khan', 'Ayesha'],
  ['M. S.', 'M.'],
  ['  Samira    Example  ', 'Samira'],
  ['Anna-Marie Smith', 'Anna-Marie'],
  ['آمنہ علی', 'آمنہ'],
];
for (const [fullName, expected] of examples) {
  test(`familiar current student name: ${fullName}`, () => {
    const identity = formatSessionIdentity(student(fullName));
    assert.equal(identity.role, 'student');
    assert.equal(identity.launcherSubtitle, expected);
    assert.equal(identity.label, `Student · ${expected}`);
    assert.equal(identity.shortBadge, 'Student');
    assert.ok(!JSON.stringify(identity).includes('SYNTH-TEST-001'));
  });
}
test('explicit current-session preferred/first name wins', () => {
  assert.equal(formatSessionIdentity(student('Muhammad Ahmed', {preferredName:'Hamza'})).launcherSubtitle, 'Hamza');
  assert.equal(formatSessionIdentity(student('Muhammad Ahmed', {firstName:'Muhammad'})).launcherSubtitle, 'Muhammad');
  assert.equal(formatSessionIdentity(student('Muhammad Ahmed', {preferredName:'person@example.invalid'})).launcherSubtitle, 'Ahmed');
});
test('legacy current-session name, missing/invalid name and no identifier/email fallback', () => {
  assert.equal(formatSessionIdentity(student('', {name:'Sarah Example'})).launcherSubtitle, 'Sarah');
  for (const value of [undefined, null, '', 'SYNTH-TEST-001', 'person@example.invalid', '<img src=x onerror=alert(1)>', '**Malicious**', 'A'.repeat(121), '\u202eabc', '12345', {}]) {
    assert.equal(formatSessionIdentity(student(value)).launcherSubtitle, 'Student');
  }
  assert.equal(formatSessionIdentity(student('SYNTH', {accountId:'SYNTH'})).launcherSubtitle, 'Student');
});
test('missing current auth is generic; no PII exposed to public or staff', () => {
  for (const s of [null, {}, student('Alice Example', {token:''}), student('Alice Example', {accountId:''}), {role:'guest',fullName:'Alice Example'}]) {
    assert.equal(formatSessionIdentity(s).launcherSubtitle, 'Ask BNA');
    assert.equal(hasCurrentAiSession(s), false);
  }
  for (const role of ['teacher','admin','editor']) {
    const id = formatSessionIdentity(student('Staff Name', {role}));
    assert.equal(id.launcherSubtitle, role[0].toUpperCase()+role.slice(1));
    assert.ok(!JSON.stringify(id).includes('Staff Name'));
    assert.ok(!JSON.stringify(id).includes('SYNTH-TEST-001'));
  }
});
test('account switching produces distinct private scopes and public stays separate', () => {
  const a = student('Ayesha Example');
  const b = student('Sana Example', {accountId:'SYNTH-TEST-002'});
  assert.notEqual(getAiPrivateSessionScope(a), getAiPrivateSessionScope(b));
  assert.notEqual(getAiWidgetScope(false,a),getAiWidgetScope(false,b));
  assert.equal(getAiWidgetScope(true,a),'public');
  assert.equal(getAiWidgetScope(true,b),'public');
  assert.equal(getAiWidgetScope(false,null),'signed-out');
  assert.equal(getAiChatStorageKey(true,a),'bna_ai_public_chat_sessions_v2');
  assert.notEqual(getAiChatStorageKey(false,a),getAiChatStorageKey(false,b));
  assert.notEqual(getAiChatStorageKey(false,a),'bna_ai_chat_sessions_v1');
  assert.equal(getAiChatStorageKey(false,null),null);
});
test('widget synchronizes same-tab auth refresh, bounds text and renders name as React text', () => {
  const widget = readFileSync(new URL('../src/BNAComponents/BnaAiWidget.jsx', import.meta.url),'utf8');
  const launcher = readFileSync(new URL('../src/BNAComponents/BnaNexusMascot.jsx', import.meta.url),'utf8');
  const css = readFileSync(new URL('../src/styles/BnaAiWidget.css', import.meta.url),'utf8');
  assert.match(widget, /addEventListener\(AUTH_EVENT, syncSession\)/);
  assert.match(widget, /removeEventListener\(AUTH_EVENT, syncSession\)/);
  assert.match(widget, /key=\{getAiWidgetScope\(publicMode, activeAuth\)\}/);
  assert.match(widget, /!publicMode && hasCurrentAiSession\(authSession\)/);
  assert.match(widget, /subtitle=\{identity.launcherSubtitle\}/);
  assert.match(launcher, /className="bna-nexus-subtitle" title=\{subtitle\}>\{subtitle\}/);
  assert.match(css, /\.bna-nexus-copy\s*\{[^}]*max-width: min\(190px, 46vw\)/s);
  assert.match(css, /\.bna-nexus-subtitle\s*\{[^}]*text-overflow: ellipsis/s);
});
