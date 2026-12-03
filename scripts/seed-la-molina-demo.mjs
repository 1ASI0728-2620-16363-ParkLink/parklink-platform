import { readFile } from 'node:fs/promises';

const baseUrl = process.env.PARKLINK_API_URL ?? 'http://localhost:3000';

if (!['localhost', '127.0.0.1'].includes(new URL(baseUrl).hostname)) {
  throw new Error('La Molina fixtures are restricted to the local development Gateway.');
}

const spaces = [
  ['Av. La Molina', 1740, -12.0823, -76.9446, 550, ['covered', 'security']],
  ['Av. La Molina', 2140, -12.0879, -76.9460, 650, ['security']],
  ['Av. La Molina', 2780, -12.0944, -76.9438, 500, ['covered', 'accessible']],
  ['Av. La Molina', 3360, -12.1000, -76.9490, 750, ['covered', 'ev']],
  ['Av. Javier Prado Este', 6070, -12.0886, -76.9566, 800, ['covered', 'security']],
  ['Av. Javier Prado Este', 6370, -12.0890, -76.9514, 700, ['security', 'ev']],
  ['Av. Javier Prado Este', 6580, -12.0879, -76.9486, 600, ['covered']],
  ['Av. La Encalada', 780, -12.1000, -76.9660, 900, ['covered', 'security', 'ev']],
  ['Av. La Encalada', 1040, -12.0969, -76.9614, 750, ['security']],
  ['Av. La Encalada', 1260, -12.0942, -76.9572, 650, ['covered', 'accessible']],
  ['Av. Los Constructores', 590, -12.0790, -76.9470, 500, ['covered']],
  ['Av. Los Constructores', 980, -12.0746, -76.9500, 550, ['security', 'accessible']],
  ['Alameda del Corregidor', 1500, -12.0847, -76.9504, 600, ['covered', 'security']],
  ['Av. Flora Tristán', 600, -12.0860, -76.9580, 450, ['covered']],
  ['Av. El Golf Los Incas', 530, -12.0910, -76.9630, 850, ['covered', 'security']],
  ['Av. La Molina', 3020, -12.0974, -76.9468, 700, ['covered', 'ev']],
];

async function request(path, token, method = 'GET', body) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const payload = await response.json();
  if (!response.ok) {
    throw Object.assign(new Error(`${method} ${path}: HTTP ${response.status}`), {
      status: response.status,
    });
  }
  return payload;
}

const accounts = JSON.parse(await readFile(new URL('../.local/demo-accounts.json', import.meta.url)));
const owner = accounts.users.find((user) => user.owner);
if (!owner) throw new Error('Run scripts/seed-rich.mjs before adding La Molina fixtures.');

let session;
try {
  session = await request('/auth/login', null, 'POST', {
    email: owner.email,
    password: owner.password,
  });
} catch (error) {
  if (error.status !== 401) throw error;
  session = await request('/auth/register', null, 'POST', {
    name: owner.name,
    email: owner.email,
    password: owner.password,
    owner: true,
  });
}
const existing = await request('/spaces/mine', session.token);
const now = new Date();
const endsAt = new Date(now.getTime() + 180 * 24 * 60 * 60 * 1000);
let created = 0;

for (const [street, number, latitude, longitude, hourlyRate, features] of spaces) {
  const title = `[DEMO LA MOLINA] ${street} ${number}`;
  if (existing.some((space) => space.body?.title === title)) continue;

  await request('/spaces', session.token, 'POST', {
    title,
    address: `${street} ${number}, La Molina, Lima · Demo ficticia`,
    description: 'Fictitious ParkLink development listing for map and search testing. It is not a commercial offer.',
    latitude,
    longitude,
    hourlyRate,
    widthCm: 250,
    lengthCm: 500,
    accessInstructions: 'Demo fixture: verify availability in the app before arrival.',
    features,
    active: true,
    windows: [{ start: now.toISOString(), end: endsAt.toISOString() }],
  });
  created += 1;
}

for (let attempt = 0; attempt < 30; attempt += 1) {
  const mine = await request('/spaces/mine', session.token);
  const fixtures = mine.filter((space) => space.body?.title?.startsWith('[DEMO LA MOLINA]'));
  if (fixtures.length === spaces.length && fixtures.every((space) => space.state === 'PUBLISHED')) {
    console.log(JSON.stringify({ created, published: fixtures.length }, null, 2));
    process.exit(0);
  }
  await new Promise((resolve) => setTimeout(resolve, 500));
}

throw new Error('La Molina fixtures were created but are still awaiting publication.');
