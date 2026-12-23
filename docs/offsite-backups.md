# Off-site database backups

WAL-G writes HasanAra's database backups to Garage, which runs on the production server beside the database. Every hour `hasanara-offsite-backup.timer` copies new files from Garage to Cloudflare R2, so losing the production server does not lose the backups.

| | |
| --- | --- |
| Source | Garage bucket `hasanara-pitr`, through the read-only key `hasanara-offsite-read` |
| Destination | Private R2 bucket `hasanara-pitr-offsite`, in the Cloudflare account that holds hasanara.tv |
| Credentials | `/etc/hasanara-offsite-backup.env` on the production server (root only). The R2 key works on this bucket only |
| Retention | R2 refuses to delete or replace a file for 30 days and deletes it after 45. Garage keeps five weekly base backups |
| Possible data loss if the production server is lost | Up to about 70 minutes of changes |
| Alert | The production server's Uptime Kuma backup monitor reports a failed copy, no successful copy for six hours, or no new backup from PostgreSQL for an hour |

The copy only adds files. Backups in R2 are not encrypted with a key of our own; Cloudflare encrypts them at rest. The bucket does not cover audio files or `.env.prod`, which a full rebuild also needs.

## Install or update

Run on the production server from a checkout. The credentials file must already exist.

```bash
sudo install -m 755 deploy/offsite-backup/hasanara-offsite-backup /usr/local/sbin/
sudo install -m 644 deploy/systemd/hasanara-offsite-backup.{service,timer} /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now hasanara-offsite-backup.timer
```

## Check

```bash
systemctl status hasanara-offsite-backup.service
sudo journalctl -u hasanara-offsite-backup.service -n 20
```

If the job reports that database backups have stopped, check free space first: Garage stores its data on `$BULK_STORAGE`. That disk filled up on 2026-12-18 at 03:50 UTC, and the upload stayed stuck for eight hours after space was freed. To end a stuck upload, stop only its own process ID inside `hasanara-db`, as explained in [AWS split hosting](aws-hosting.md#resolve-before-cutover).

```bash
df -h $BULK_STORAGE
docker exec hasanara-db psql -U postgres -d transcripts -c 'SELECT * FROM pg_stat_archiver'
docker exec hasanara-db ps -eo pid,etime,args | grep '[w]al-g wal-push pg_wal'
```

## Restore

A restore needs Docker, about 60 GB of free disk and the R2 credentials. The production server keeps those only in `/etc/hasanara-offsite-backup.env`. If the production server is lost, create a new key for the bucket in the Cloudflare dashboard.

Use the `postgres-walg` image from `release-images.json`, an empty data directory, and an environment file (mode `600`) with:

```text
WALG_S3_PREFIX=s3://hasanara-pitr-offsite/production/postgres
AWS_ENDPOINT=https://<Cloudflare account ID>.r2.cloudflarestorage.com
AWS_REGION=auto
AWS_ACCESS_KEY_ID=<R2 key ID>
AWS_SECRET_ACCESS_KEY=<R2 secret>
AWS_S3_FORCE_PATH_STYLE=true
PGDATA=/var/lib/postgresql/data
```

```bash
docker run -d --name hasanara-restore --env-file restore.env --shm-size 256m \
  -v /path/to/empty/data:/var/lib/postgresql/data --entrypoint sh "$(jq -r '.images["postgres-walg"]' release-images.json)" -ec '
    chown postgres:postgres "$PGDATA"; chmod 700 "$PGDATA"
    gosu postgres wal-g backup-fetch "$PGDATA" LATEST
    gosu postgres touch "$PGDATA/recovery.signal"
    exec gosu postgres postgres -c archive_mode=off \
      -c "restore_command=timeout -k 10 300 wal-g wal-fetch \"%f\" \"%p\"" \
      -c recovery_target_time= -c recovery_target_action=promote'
docker logs -f hasanara-restore   # wait for "database system is ready to accept connections"
```

Keep `archive_mode=off` until the restored database has a new, empty `WALG_S3_PREFIX`. Keep the empty `recovery_target_time=` too: the backup contains an old target from August 2026 that would otherwise stop recovery early.

**Tested on 2026-12-18.** A restore from R2 recovered changes up to 19:05 UTC. The schema and all 68 tables matched the live database, apart from rows added since. It took about four hours because the test disk on the production server wrote at 9 MB/s; R2 itself delivered about 50 MB/s. Three downloads dropped and succeeded when WAL-G retried them.
