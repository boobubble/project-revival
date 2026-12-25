import { Button } from "@/components/ui/button";
export function BackupWorkspace() {
  return (
    <section className="space-y-5">
      <h1 className="text-2xl font-bold">Private backups</h1>
      <p role="status" className="rounded-xl border border-border p-4">
        Backup host not connected. No production backup has been created or verified here.
      </p>
      <p>
        The Yaarzo backup tool creates a consistent private PostgreSQL archive, verifies its
        checksum, records running/success/failure history, and tests restoration only in a brand-new
        isolated local database. The web app cannot run database snapshot commands.
      </p>
      <p className="text-sm text-muted-foreground">
        The database archive includes accounts, messages, relationships and configuration, but not
        stored file bytes or hosting secrets. Full disaster recovery also requires private file
        copies and original secret recovery.
      </p>
      <div className="flex flex-wrap gap-3">
        <Button asChild>
          <a href="/downloads/yaarzo-private-backup-tool.zip" download>
            Download private backup tool
          </a>
        </Button>
        <Button asChild variant="outline">
          <a href="/downloads/yaarzo-backup-guide.md" download>
            Download backup guide
          </a>
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">
        Required on your authorized backup host: PostgreSQL connection credentials, PostgreSQL
        client tools, a private archive directory and a separate local restore-test database. Never
        use the public API key as a database password or upload private archives publicly.
      </p>
    </section>
  );
}
