#!/usr/bin/env bash
set -Eeuo pipefail
[[ ${1:-} == --apply && $EUID == 0 ]] || { echo 'Usage on authorized Linux host: sudo bash scripts/uninstall.sh --apply'; exit 2; }
systemctl disable --now community-chat.service
rm -f /etc/systemd/system/community-chat.service
systemctl daemon-reload
printf 'Community gateway service removed. Private environment, releases, database and Nginx retained for recovery. Remove only its Nginx snippet after inspection.\n'
