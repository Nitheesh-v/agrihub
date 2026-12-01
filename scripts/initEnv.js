#!/usr/bin/env node
/**
 * Create local .env files from the checked-in examples, generating a real
 * JWT secret rather than leaving a placeholder in place.
 *
 * Idempotent: never overwrites a file that already exists.
 */
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const root = path.resolve(__dirname, "..");

const targets = [
  {
    from: path.join(root, "server/.env.example"),
    to: path.join(root, "server/.env"),
    transform: (content) =>
      content.replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${crypto.randomBytes(48).toString("hex")}`),
  },
  {
    from: path.join(root, "Client/.env.example"),
    to: path.join(root, "Client/.env"),
    transform: (content) => content,
  },
];

let created = 0;

for (const { from, to, transform } of targets) {
  const relative = path.relative(root, to);

  if (fs.existsSync(to)) {
    console.log(`  skipped  ${relative} (already exists)`);
    continue;
  }

  if (!fs.existsSync(from)) {
    console.log(`  warning  ${path.relative(root, from)} is missing`);
    continue;
  }

  fs.writeFileSync(to, transform(fs.readFileSync(from, "utf8")), { mode: 0o600 });
  console.log(`  created  ${relative}`);
  created += 1;
}

console.log(
  created
    ? "\nEnvironment files created. Add your MONGO_URI and Razorpay keys, then run `npm run dev`."
    : "\nNothing to do — environment files already exist."
);
