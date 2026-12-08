// Fails when a deployment environment file would start with empty or local-only settings.
// Reports variable names only; values are never printed.
// Usage: node scripts/check-env.mjs [file]   (default .env.prod)
import { readFileSync } from 'node:fs';

const file = process.argv[2] ?? '.env.prod';

// Variable name to minimum length, matching what the services accept.
const secrets = {
  JWT_SECRET: 64,
  SPLIT_SERVICE_TOKEN: 32,
  PAYMENT_SERVICE_TOKEN: 32,
  NOTIFICATION_SERVICE_TOKEN: 32,
  PASSWORD_RESET_KEY: 32,
  GRAFANA_PASSWORD: 8,
  IDENTITY_DB_OWNER_PASSWORD: 8,
  IDENTITY_DB_RUNTIME_PASSWORD: 8,
  CATALOG_DB_OWNER_PASSWORD: 8,
  CATALOG_DB_RUNTIME_PASSWORD: 8,
  TICKETING_DB_OWNER_PASSWORD: 8,
  TICKETING_DB_RUNTIME_PASSWORD: 8,
  CHECKIN_DB_OWNER_PASSWORD: 8,
  CHECKIN_DB_RUNTIME_PASSWORD: 8,
  PAYMENT_DB_PASSWORD: 8,
  NOTIFICATION_DB_PASSWORD: 8,
  RABBITMQ_PASSWORD: 8,
  DEMO_ACCOUNTS_PASSWORD: 8,
  VNPAY_TMN_CODE: 1,
  VNPAY_HASH_SECRET: 1,
};
const localDefault = /local-only|change-before-deploy|^ticketbox-local$|^password123$/;
const publicUrls = [
  'APP_PUBLIC_URL', 'APP_ALLOWED_ORIGINS',
  'VNPAY_PAY_URL', 'VNPAY_QUERY_URL', 'VNPAY_RETURN_URL', 'VNPAY_IPN_URL',
];

let text;
try {
  text = readFileSync(file, 'utf8');
} catch {
  console.error(`Cannot read ${file}`);
  process.exit(2);
}
const values = {};
for (const line of text.split(/\r?\n/)) {
  const match = line.match(/^\s*(?:export\s+)?([A-Za-z_]\w*)\s*=\s*(.*)$/);
  if (!match) continue;
  const [, name, raw] = match;
  const quoted = raw.match(/^(["'])(.*?)\1/);
  values[name] = quoted ? quoted[2] : raw.replace(/(^|\s+)#.*$/, '').trim();
}

const problems = [];
for (const [name, minimum] of Object.entries(secrets)) {
  const value = values[name] ?? '';
  if (!value) problems.push(`${name}: empty`);
  else if (localDefault.test(value)) problems.push(`${name}: still a local default`);
  else if (value.length < minimum) problems.push(`${name}: shorter than ${minimum} characters`);
}

function isPublicHttps(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  } catch {
    return false;
  }
}
for (const name of publicUrls) {
  const entries = (values[name] ?? '').split(',').map((entry) => entry.trim());
  if (!entries.every(isPublicHttps)) problems.push(`${name}: needs a public https URL`);
}
if (values.TICKETBOX_PAYMENT_PROFILE !== 'staging') {
  problems.push('TICKETBOX_PAYMENT_PROFILE: must be staging');
}
// "*" is convenient for a short-lived demo, so it is reported without failing the check.
const warnings = [];
if (values.TICKETBOX_PERFORMANCE_SALES_ORGANIZATIONS === '*') {
  warnings.push('TICKETBOX_PERFORMANCE_SALES_ORGANIZATIONS: "*" lets every organization publish new performances');
}
if (warnings.length) {
  console.warn(`${file} warnings:\n  ${warnings.join('\n  ')}`);
}

if (problems.length) {
  console.error(`${file} is not ready for deployment:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(`${file}: required settings are present`);
