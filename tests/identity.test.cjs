const test = require('node:test');
const assert = require('node:assert/strict');

test('Existing account addresses survive. New logins accept symbols, Cyrillic and single digits', async () => {
  const { accountEmail } = await import('../supabase/functions/signup/identity.js');
  assert.equal(await accountEmail('  Alex_7 '), 'alex_7@members.povkusu.invalid');
  const logins = ['Я', '7', '🫐', 'Оля @ Дома', 'a+b@пример.рф', 'a', '_', '<ёж>'];
  const addresses = await Promise.all(logins.map(accountEmail));
  assert.equal(new Set(addresses).size, logins.length);
  assert.ok(addresses.every((id) => /^u-[0-9a-f]{60}@members\.povkusu\.invalid$/.test(id)));
  assert.equal(await accountEmail(' оля @ ДОМА '), addresses[3]);
  assert.equal(await accountEmail('е\u0308ж'), await accountEmail('ЁЖ'));
  await assert.rejects(accountEmail('   '));
});
test('Six-character passwords remain unchanged. Long Unicode passwords retain their full value', async () => {
  const { authPassword } = await import('../supabase/functions/signup/identity.js');
  for (const password of ['123456', 'жучок!', '  42  ', '😀'.repeat(6)])
    assert.equal(await authPassword(password, 'id'), password);
  const long = 'я'.repeat(36);
  assert.equal(await authPassword(long, 'id'), long);
  const next = await authPassword(long + 'а', 'id');
  assert.ok(Buffer.byteLength(next) <= 72);
  assert.notEqual(next, await authPassword(long + 'б', 'id'));
});
