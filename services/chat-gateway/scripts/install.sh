#!/usr/bin/env bash
set -Eeuo pipefail
# Only the NEW community-chat service is managed. Never yaarzo-ws or multiplayer.
if [[ ${1:-} != --apply || $# != 4 ]]; then
  printf 'Usage: bash scripts/install.sh --apply PRIVATE_ENV_FILE GATEWAY_DOMAIN RELEASE_ID\n'
  exit 2
fi
[[ $EUID == 0 ]] || { echo 'Run on the authorized Linux gateway host as root.'; exit 1; }
[[ ! -L $2 ]] || { echo "Environment symlinks are not accepted."; exit 1; }
env_file=$(realpath "$2"); domain=$3; release=$4
[[ $release =~ ^[a-zA-Z0-9_-]{1,64}$ ]] || { echo 'Invalid release ID.'; exit 1; }
for binary in node npm curl systemctl useradd; do command -v "$binary" >/dev/null || { echo "Missing prerequisite: $binary"; exit 1; }; done
[[ $(node -p 'Number(process.versions.node.split(".")[0])') -ge 22 ]] || { echo 'Node 22+ is required.'; exit 1; }
[[ $(command -v node) == /usr/bin/node ]] || { echo 'Service template requires /usr/bin/node; reconcile the template first.'; exit 1; }
[[ -f $env_file && ! -L $env_file ]] || { echo 'Use a private regular environment file.'; exit 1; }
[[ $(stat -c %a "$env_file") == 600 && $(stat -c %u "$env_file") == 0 ]] || { echo 'Environment file must be root-owned mode 0600.'; exit 1; }
source_dir=$(cd "$(dirname "$0")/.." && pwd)
root=/opt/community-chat; destination=$root/releases/$release
[[ ! -e $destination ]] || { echo 'Release already exists. Choose a new version.'; exit 1; }
[[ ! -e /etc/community-chat.env || $(cmp -s "$env_file" /etc/community-chat.env; echo $?) == 0 ]] || { echo 'Existing private environment differs; handle credential rotation separately.'; exit 1; }
plan=$(mktemp -d); trap 'rm -rf "$plan"' EXIT
node "$source_dir/scripts/configure.mjs" "$env_file" "$domain" "$plan/config"
# Configuration is parsed, never sourced or evaluated as shell code.
port=$(node -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1])).port)' "$plan/config/installation.json")
install -d -m 755 "$root/releases" "$destination"
for file in server-secure.js authentication.js configuration.js delivery.js protocol.js package.json package-lock.json; do install -m 644 "$source_dir/$file" "$destination/$file"; done
(cd "$destination" && npm ci --omit=dev)
id community-chat >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin community-chat
install -m 600 "$env_file" /etc/community-chat.env
previous=$(readlink "$root/current" || true)
rollback() {
  if [[ -n $previous ]]; then ln -sfn "$previous" "$root/current"; systemctl restart community-chat.service || true;
  else systemctl stop community-chat.service || true; rm -f "$root/current"; fi
  echo 'Startup/readiness failed; prior release restored. No database rollback or migration occurred.'
}
trap 'rollback; rm -rf "$plan"' ERR
install -m 644 "$source_dir/deploy/community-chat.service" /etc/systemd/system/community-chat.service
ln -sfn "$destination" "$root/current"
systemctl daemon-reload
systemctl start community-chat.service
[[ -z $previous ]] || systemctl restart community-chat.service
curl --fail --silent --retry 5 --retry-delay 2 --retry-connrefused "http://127.0.0.1:$port/health" >/dev/null
curl --fail --silent --retry 5 --retry-delay 2 "http://127.0.0.1:$port/ready" >/dev/null
systemctl enable community-chat.service
install -m 644 "$plan/config/nginx-chat.conf" "$root/nginx-chat.conf"
printf '%s\n' "$previous" > "$root/previous-release"
printf 'Gateway dependencies ready. Nginx snippet: %s/nginx-chat.conf. DNS/TLS, nginx validation and hosted acceptance remain manual.\n' "$root"
