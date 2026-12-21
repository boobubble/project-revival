// Run only by the trusted operator on a persistent Node/VPS/Docker host.
// Does not contact a database, write a public file, or print the key.
import { randomBytes } from "node:crypto";
import { constants } from "node:fs";
import { mkdir, open, lstat, realpath } from "node:fs/promises";
import { resolve, relative, dirname, isAbsolute } from "node:path";
export async function provisionKey(directory, publicRoot) {
  if (!isAbsolute(directory) || !isAbsolute(publicRoot))
    throw new Error("Use absolute protected configuration and public-root paths.");
  const target = resolve(directory);
  const root = await realpath(publicRoot);
  const parent = await realpath(dirname(target));
  if (parent !== dirname(target)) throw new Error("Do not use symlinked configuration paths.");
  const distance = relative(root, target);
  if (!distance.startsWith("..") && !isAbsolute(distance))
    throw new Error("Configuration must be outside the public web root.");
  await mkdir(target, { mode: 0o700, recursive: false }).catch((error) => {
    if (error.code !== "EEXIST") throw error;
  });
  const info = await lstat(target);
  if (!info.isDirectory() || info.isSymbolicLink() || info.mode & 0o077)
    throw new Error("Configuration directory must be private (0700), not a symlink.");
  const path = resolve(target, "encryption-key");
  try {
    const handle = await open(
      path,
      constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW,
      0o600,
    );
    try {
      await handle.writeFile(randomBytes(32).toString("hex"));
      await handle.sync();
    } finally {
      await handle.close();
    }
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
  }
  const stat = await lstat(path);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.mode & 0o077)
    throw new Error("Key file must be private (0600), not a symlink.");
  const handle = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    if (!/^[a-f0-9]{64}$/.test(await handle.readFile("utf8")))
      throw new Error("Existing key has an invalid format; it was not replaced.");
  } finally {
    await handle.close();
  }
  return path;
}
if (process.argv[1] && import.meta.url === new URL(`file://${resolve(process.argv[1])}`).href) {
  try {
    const [directory, publicRoot] = process.argv.slice(2);
    if (!directory || !publicRoot)
      throw new Error("Provide protected config directory and public web root.");
    await provisionKey(directory, publicRoot);
    console.log(
      "Private installation key verified. Existing keys are preserved. Load it into your service's APP_CONFIG_ENCRYPTION_KEY using a protected hosting secret or service configuration.",
    );
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
