# Enrichment pause alert

`hasanara-enrichment-queue-alert.timer` runs on the production server every five minutes. It checks that the enrichment container is running and that the `free-v1` queue is not paused, and posts to the ntfy topic `homelab` when that changes. A problem must be seen twice in a row, so an alert arrives within about ten minutes and a container restart stays quiet. A failed delivery is tried again on the next run. The database is only read.

The message names the reason. `consecutive_failures` means three recordings in a row were rejected. Find out why before resuming the queue. Waiting for the daily free allowance is not a pause and sends nothing.

Install or update it from a checkout:

```sh
sudo install -d -m755 /usr/local/lib/hasanara
sudo install -m755 scripts/enrichment-queue-alert.py /usr/local/lib/hasanara/
sudo install -m644 deploy/systemd/hasanara-enrichment-queue-alert.{service,timer} /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now hasanara-enrichment-queue-alert.timer
```

The address and token come from `/etc/ntfy-publisher/env`. Without them the script prints the current state and sends nothing.

To remove it, run `sudo systemctl disable --now hasanara-enrichment-queue-alert.timer`, then delete both units and the script.
