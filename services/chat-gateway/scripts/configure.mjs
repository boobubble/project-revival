import { readFile, mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { readConfiguration } from "../configuration.js";

export function parseEnvironment(text) {
  const env = {};
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith("#")) continue;
    const match = /^([A-Z][A-Z0-9_]*)=([^\r\n]*)$/.exec(line);
    if (!match || Object.hasOwn(env, match[1]))
      throw new Error("Invalid or duplicate environment field.");
    const value = match[2];
    if (/['"`$\\\x00]/.test(value))
      throw new Error("Environment values must be literal unquoted values.");
    env[match[1]] = value;
  }
  return env;
}
export function nginxConfiguration(domain, config) {
  if (!/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain))
    throw new Error("Use a DNS hostname, not an URL.");
  // Include in a separately configured TLS server for this hostname.
  return `# TLS server_name ${domain}; certificate/DNS must be provisioned separately.\nlocation = ${config.path} {\n proxy_pass http://127.0.0.1:${config.port};\n proxy_http_version 1.1;\n proxy_set_header Upgrade $http_upgrade;\n proxy_set_header Connection "upgrade";\n proxy_set_header Host $host;\n proxy_set_header X-Real-IP $remote_addr;\n proxy_read_timeout 90s;\n proxy_send_timeout 90s;\n proxy_buffering off;\n}\nlocation = /health { proxy_pass http://127.0.0.1:${config.port}/health; }\nlocation = /ready { proxy_pass http://127.0.0.1:${config.port}/ready; }\n`;
}
export async function configure({ envFile, domain, output }) {
  const env = parseEnvironment(await readFile(envFile, "utf8"));
  const config = readConfiguration(env);
  const nginx = nginxConfiguration(domain, config);
  await mkdir(output, { recursive: true, mode: 0o700 });
  await writeFile(resolve(output, "nginx-chat.conf"), nginx, { flag: "wx", mode: 0o600 });
  await writeFile(
    resolve(output, "installation.json"),
    JSON.stringify(
      {
        endpoint: `wss://${domain}${config.path}`,
        port: config.port,
        host: config.host,
        origins: [...config.origins],
        authMode: config.authMode,
        deployed: false,
      },
      null,
      2,
    ),
    { flag: "wx", mode: 0o600 },
  );
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [envFile, domain, output] = process.argv.slice(2);
  if (!envFile || !domain || !output)
    throw new Error(
      "Usage: node scripts/configure.mjs ENV_FILE GATEWAY_DOMAIN NEW_OUTPUT_DIRECTORY",
    );
  try {
    await configure({ envFile, domain, output });
    console.log(
      "Validated private configuration; generated public installation plan. No service or database was changed.",
    );
  } catch {
    console.error(
      "Configuration rejected. Check literal environment values, domain and unused output directory.",
    );
    process.exitCode = 1;
  }
}
