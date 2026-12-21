#!/usr/bin/env bash
set -Eeuo pipefail
[[ ${1:-} == --apply && $EUID == 0 ]] || { echo 'Usage on authorized Linux host: sudo bash scripts/rollback.sh --apply'; exit 2; }
root=/opt/community-chat
previous=$(cat "$root/previous-release")
[[ $previous == "$root/releases/"* && -d $previous ]] || { echo 'No valid previous release recorded.'; exit 1; }
ln -sfn "$previous" "$root/current"
systemctl restart community-chat.service
systemctl is-active --quiet community-chat.service
printf 'Previous gateway process restored; run health, readiness and hosted acceptance. Database untouched.\n'
