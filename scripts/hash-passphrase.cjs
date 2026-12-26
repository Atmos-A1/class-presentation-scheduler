/* eslint-disable @typescript-eslint/no-require-imports -- CLI script */
// hash-passphrase.cjs
// CLI script to generate a scrypt hash for the admin passphrase.
// Run once: node scripts/hash-passphrase.cjs "MySecretPassphrase"
// Copy the output to .env as ADMIN_PASSPHRASE_HASH

const { randomBytes, scryptSync } = require("node:crypto");

if (process.argv.length < 3) {
  console.error("Usage: node scripts/hash-passphrase.cjs <passphrase>");
  process.exit(1);
}

const passphrase = process.argv[2];

// Locked params (ADR-001): n=16384, r=8, p=1, dkLen=32.
const salt = randomBytes(16);
const derivedKey = scryptSync(passphrase, salt, 32, {
  n: 16384,
  r: 8,
  p: 1,
});

const hashString = `${salt.toString("hex")}:${derivedKey.toString("hex")}`;
console.log(hashString);
console.log("\n# Copy this to .env:");
console.log(`ADMIN_PASSPHRASE_HASH="${hashString}"`);
