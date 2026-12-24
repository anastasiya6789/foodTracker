// Shared by the browser and the signup function. The technical address is
// an identifier only. Supabase Auth still verifies and stores the password.
const bytes = new TextEncoder();
async function digest(value) {
  const hash = await crypto.subtle.digest('SHA-256', bytes.encode(value));
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('');
}
export async function accountEmail(value) {
  const login = value.trim().normalize('NFC').toLowerCase();
  if (!login) throw Error('Empty login');
  // Keep the address of every existing account. A hyphen in the new
  // namespace prevents collisions with all old-style usernames.
  const key = /^[a-z][a-z0-9_]{3,23}$/.test(login)
    ? login
    : 'u-' + (await digest('povkusu:login:v1:' + login)).slice(0, 60);
  return key + '@members.povkusu.invalid';
}
export async function authPassword(password, email) {
  // Avoid bcrypt's byte limit without silently truncating multibyte input.
  if (bytes.encode(password).length <= 72) return password;
  return 'pv1:' + (await digest('povkusu:password:v1:' + email + '\n' + password));
}
