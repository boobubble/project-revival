# Rollback and uninstallation

On the authorized community gateway host only:
```sh
sudo bash scripts/rollback.sh --apply
sudo bash scripts/uninstall.sh --apply
```
Rollback restores the recorded release symlink and restarts only `community-chat.service`. Verify health/readiness and hosted protocol afterward. Rollback does NOT undo database migrations, TLS, DNS, credentials or external Nginx edits. A first installation has no prior release; startup failure stops it and removes the current pointer, retaining files for inspection.

Uninstall stops/disables only that service and removes its systemd unit. It deliberately retains the private environment, releases, database and Nginx for recovery. Inspect and remove only the matching proxy snippet separately, validate Nginx before a reload, and remove private files with host-owner authorization if permanently retiring the installation. Never remove the Yaarzo 3001 gateway or multiplayer configuration.

Docker: `docker compose down` on the dedicated compose project stops containers; it does not modify Supabase. Restore the previous pinned image and verify readiness. Application Supabase fallback stays available; production flags must not be changed by an installer or rollback.
