# Private Yaarzo PostgreSQL backups

Run this independent Node 22+ tool on an authorized private backup host with PostgreSQL client binaries. It cannot run in the web worker. The connected service-role API key is **not** a PostgreSQL password. No production export has been taken.

Scope: a consistent PostgreSQL snapshot of user schemas, relationships, Auth records, application configuration and storage metadata, excluding vault. It does **not** include stored object bytes, hosting secrets, or the vault; this is not a full storage/disaster-recovery backup. Keep both dump and manifest private: dumps contain private messages and authentication records. Do not upload them to public storage or commit them.

Set `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, and appropriate private PostgreSQL authentication (`PGPASSWORD` or a private `.pgpass`) on the host. Set `PGSSLMODE=verify-full` with the appropriate CA for a remote production connection. Never pass credentials as CLI arguments.

```
node services/platform-backup/backup.mjs create /private/yaarzo-backups
node services/platform-backup/backup.mjs verify /private/yaarzo-backups/<backup-id>
```

Creation records running/failure timestamps and verifies nonempty bytes, PostgreSQL table-of-contents readability and SHA-256 before recording artifact_verified. That does not imply restore verification. The append-only local history records no secret values or data rows. Use a private directory owned by the backup operator; retention and encrypted offline copies remain operator responsibilities.

For restore acceptance, use a **separate local PostgreSQL cluster**, with private connection variables pointing only to it and `YAARZO_RESTORE_ISOLATED=true`:

```
node services/platform-backup/backup.mjs restore-isolated /private/yaarzo-backups/<backup-id>
```

Restore creates a brand-new randomized `yaarzo_restore_*` database, never restores into the named source database, never drops/cleans an existing database, uses one transaction, verifies constraints and records the resulting table count/checksum/timestamp. A failed database is retained for private investigation. Production schema extension/role dependencies require a compatible isolated PostgreSQL installation. Never substitute a production host for this test cluster.
