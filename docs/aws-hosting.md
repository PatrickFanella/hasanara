# AWS split hosting

**Status (2026-12-18):** prepared, not deployed. Production still runs on the production server.

The public site and PostgreSQL move to one EC2 host in `us-east-2`. The production server keeps YouTube downloads and GPU transcription and writes to the AWS database over Tailscale. If the production server is down, the site stays up and new transcripts wait.

```text
visitor -> Cloudflare -> Tunnel -> Caddy -> web / API -> PostgreSQL, Redis   (EC2)
                                                            ^
                             the production server's GPU worker -- Tailscale -+
PostgreSQL -> WAL-G -> Cloudflare R2

Before cutover: production-server backups in Garage -- Tailscale -> read-only copy of the database (EC2)
```

| File | Purpose |
| --- | --- |
| `deploy/aws/stack.yaml` | CloudFormation: host, data volume, Session Manager role, security group with no inbound rules |
| `deploy/aws/docker-compose.aws.yml` | Overlay for the AWS host |
| `deploy/aws/docker-compose.follow.yml` | Read-only copy of the production-server database before cutover |
| `deploy/aws/docker-compose.worker.yml` | The production server after cutover: the worker on the AWS database, plus hourly deletion of audio for recordings removed through the site |
| `deploy/aws/analytics/` | Adds the Rybbit tracker to pages, as `umami-site-proxy` does on the production server |
| `bin/compose-aws` | Runs each step and refuses unsafe order |

## Cost

On-demand prices for `us-east-2` on 2026-12-18, at 730 hours a month:

| Item | Monthly |
| --- | --- |
| `t3a.xlarge` (4 vCPU, 16 GiB) | $110 |
| 130 GB gp3 disk | $10 |
| Public IPv4 address | about $4 |

The host uses that address for outbound connections. Outbound traffic beyond the free 100 GB a month costs extra. `t3a` also bills extra when average CPU stays above 40% for a day, so check CPU after a week and move to `m7a.xlarge` (about $169) if it does.

## Resolve before cutover

These do not block building and testing the AWS copy.

1. **Production-server backups.** The production server stores its WAL-G backups in Garage on the same host and copies them to R2 every hour ([off-site backups](offsite-backups.md)). On 2026-12-18 one upload hung for over eight hours and 110 segments queued behind it, because `$BULK_STORAGE`, which holds Garage's data, had run out of space. The queue cleared at 12:28 UTC. The AWS copy reads that archive, so check `pg_stat_archiver` first. To end a hung upload, stop only its own process ID inside `hasanara-db`. Do not use `pkill -f` with `wal-g wal-push`: the main PostgreSQL process has that text in its arguments and shuts down. The AWS overlay puts a five-minute limit on each upload.
2. **Web releases.** The release pipeline deploys `hasanara-web` to the production server only. Point it at AWS, or update `web-image.json` and run `bin/compose-aws pull web` and `bin/compose-aws up` there.
3. **Analytics access.** The app server accepts Rybbit connections only from approved hosts. Allow the AWS host's Tailscale address to reach its port 3015, or page views stop being counted. The site works either way.
4. **Image registry.** Images come from `git.subcult.tv`, which runs at home. Running containers do not need it, but new deployments on AWS do.

## 1. Prepare the AWS project

1. Upgrade to the Paid plan in AWS Settings > Billing. The Free plan does not offer this instance size. Set a spend limit above the expected cost: reaching the limit pauses the project and takes the site down.
2. Create the stack from a checkout of this repository. The AMI is pinned on purpose: changing it later replaces the host.

```bash
region=us-east-2
ami=$(aws ssm get-parameter --region $region --query Parameter.Value --output text \
  --name /aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-x86_64)
vpc=$(aws ec2 describe-vpcs --region $region --filters Name=is-default,Values=true --query 'Vpcs[0].VpcId' --output text)
subnet=$(aws ec2 describe-subnets --region $region --filters Name=vpc-id,Values=$vpc --query 'Subnets[0].SubnetId' --output text)
aws cloudformation deploy --region $region --stack-name hasanara --template-file deploy/aws/stack.yaml \
  --capabilities CAPABILITY_IAM --parameter-overrides ImageId=$ami VpcId=$vpc SubnetId=$subnet
aws cloudformation describe-stacks --region $region --stack-name hasanara --query 'Stacks[0].Outputs'
```

3. Open a shell with the `Connect` output, then run `sudo -iu ec2-user`. Confirm the first-boot script finished: `cloud-init status --wait` reports `done` and `findmnt /srv/hasanara` shows the data volume.

## 2. Prepare the host

1. Run `sudo tailscale up --accept-routes` and approve the host. It needs the `192.0.2.0/24` route to reach Garage on the production server at `192.0.2.200:9000`; check that with `curl -sI http://192.0.2.200:9000`, which should return 403. Disable key expiry for it in the Tailscale admin console. In the tailnet policy, allow only the production server to reach it on TCP 5432, because the worker signs in as the database superuser.
2. Clone into the data volume:

```bash
cd /srv/hasanara
git clone https://github.com/subculture-collective/hasanara.git app && cd app
git config submodule.core.url https://github.com/subculture-collective/rekolekt.git
git submodule update --init core
docker login git.subcult.tv
```

3. In the Cloudflare dashboard, create a tunnel for this host. Give it a temporary test hostname that points to `http://caddy:80`, and protect that hostname with Cloudflare Access. Also create an R2 bucket for the AWS backups and an API token limited to that bucket.
4. Copy `.env.prod` and `.env.diarization` from the production server over Tailscale and set both to mode `600`. Then change `.env.prod`:

| Key | Value |
| --- | --- |
| `SOURCE_WALG_S3_PREFIX` | The production server's current `WALG_S3_PREFIX` |
| `SOURCE_AWS_ENDPOINT` | `http://192.0.2.200:9000` |
| `SOURCE_AWS_REGION`, `SOURCE_AWS_ACCESS_KEY_ID`, `SOURCE_AWS_SECRET_ACCESS_KEY` | The production server's current values of the same keys without `SOURCE_` |
| `WALG_S3_PREFIX` | A new, empty path in the R2 bucket |
| `AWS_ENDPOINT` | `https://<Cloudflare account ID>.r2.cloudflarestorage.com` |
| `AWS_REGION` | `auto` |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | The R2 token's keys |
| `TAILSCALE_IP` | Output of `tailscale ip -4` on this host |
| `CLOUDFLARE_TUNNEL_TOKEN` | Token of the new tunnel |
| `RYBBIT_ORIGIN` | `http://<analytics server Tailscale address>:3015` |
| `HASANARA_DIARIZATION_ENV_FILE` | Path of the copied file |

`bin/compose-aws` refuses to start the database if the two backup paths match or if `AWS_ENDPOINT` still points to Garage.

## 3. Copy the database

This does not affect the live site.

```bash
bin/compose-aws seed      # downloads the latest base backup
bin/compose-aws follow    # replays new changes as production-server archives them
bin/compose-aws exec db psql -U postgres -d transcripts \
  -c 'SELECT pg_is_in_recovery(), pg_last_wal_replay_lsn(), now() - pg_last_xact_replay_timestamp() AS behind'
bin/compose-aws pull
```

`behind` should settle near the five-minute archive interval while the production server is busy.

To test the whole site before cutover, promote this copy and run `up`, then check it through the test hostname. That copy no longer follows the production server. Before the real cutover, stop the stack, move `docker-volumes/dbdata` aside, and seed again. A test also writes to the AWS backup path, so choose a fresh `WALG_S3_PREFIX` for the real run.

## 4. Cut over

Plan a short maintenance window. Nothing may write to the production server after step 2.

1. **The production server:** check that no transcription is running, then stop every writer:

```bash
docker stop hasanara-worker hasanara-api hasanara-summary-refresher hasanara-archive-intelligence-refresher \
  hasanara-analytics-retention-1 hasanara-archive-enrichment-queue-1 hasanara-backup-1
```

2. **The production server:** note the final position, then send the last segment:

```bash
docker exec hasanara-db psql -U postgres -d transcripts -c 'SELECT pg_current_wal_lsn()' -c 'SELECT pg_walfile_name(pg_switch_wal())'
docker exec hasanara-db psql -U postgres -d transcripts -c 'SELECT last_archived_wal, last_failed_wal FROM pg_stat_archiver'
```

3. **AWS:** wait until `pg_last_wal_replay_lsn()` is at or past that position. Do not continue before then: anything missing is lost.
4. **The production server:** `docker stop hasanara-db`, then rename `docker-volumes/dbdata` to `docker-volumes/dbdata.retired`. `bin/compose-prod deploy` then refuses to run, so nobody can restart the old database by accident.
5. **AWS:** `bin/compose-aws promote --primary-is-stopped`, then `bin/compose-aws up`.
6. **AWS:** check `/api/health`, search and a broadcast page through the test hostname.
7. **Cloudflare:** move the `hasanara.tv` route from the production-server tunnel to the new one.
8. Check the public site, including Google and Twitch sign-in.
9. **AWS:** take the first base backup. Until it finishes, the new path cannot restore anything:

```bash
bin/compose-aws exec backup /scripts/walg_base_backup.sh
```

10. **The production server:** update this checkout, set `AWS_DB_IP` in `.env.prod` to the AWS host's Tailscale address, and run `bin/compose-aws worker`. Confirm that a new recording reaches `completed` and that `docker logs hasanara-media-cleanup` shows no failures.

## Roll back

- **Before `promote`:** rename `dbdata.retired` back, start the production-server containers and leave the Cloudflare route alone. Nothing is lost.
- **After `promote`:** the AWS database holds the newest data. Stop the writers on AWS and, on the production server, `hasanara-worker` and `hasanara-media-cleanup`. Dump the AWS database, restore it on the production server, then move the Cloudflare route back. Starting the retired copy instead discards everything written since cutover.

Keep `dbdata.retired` until the AWS copy has run for two weeks and a restore from its own backups has been tested.

## Remove

Deleting the stack keeps the data volume, which continues to cost about $8 a month until you delete it. Termination protection must be turned off first.
