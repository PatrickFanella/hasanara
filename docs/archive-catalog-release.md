# Archive catalog release

[Rekolekt #36](https://github.com/subculture-collective/rekolekt/pull/36) supplies the catalog API used by [HasanAra #33](https://github.com/subculture-collective/hasanara/pull/33). [Release run 24792](https://git.subcult.tv/subculture-collective/rekolekt/actions/runs/24792) built and signed the API image from `131b24ba5dcef29da1f77f73f99ba3af44bea914` and checked the reused images. The deployment manifest retains the original image references for all other roles. The release evidence includes the extra `selective_release` field, which the deployment manifest schema excludes.

The SHA-256 of the [release evidence ZIP](https://git.subcult.tv/subculture-collective/rekolekt/actions/runs/24792/artifacts/selective-backend-release-api) is `809e74639d68f0d75080cc020ba51f5c5c7bba7967f12e47d17dfe3e4cebcb2b`.

## Subject page performance update

[Rekolekt #37](https://github.com/subculture-collective/rekolekt/pull/37) limits caption lookups to the first available segment and uses the timestamp index to find related subjects. [Release run 24798](https://git.subcult.tv/subculture-collective/rekolekt/actions/runs/24798) built and signed the API from `af7b59ae5689944f87fc5b3e283a01a8aac8b3ed`. The other image digests are unchanged. The [release evidence ZIP](https://git.subcult.tv/subculture-collective/rekolekt/actions/runs/24798/artifacts/selective-backend-release-api) has SHA-256 `8406a044bf37b400f32b7969346a5ca14b0dd92cd01b2112b40f43e4f250c5f3`.

## Free enrichment update

[Rekolekt #38](https://github.com/subculture-collective/rekolekt/pull/38) adds a review-only queue and the optional Archive health data used by [HasanAra #42](https://github.com/subculture-collective/hasanara/pull/42). [Release run 24815](https://git.subcult.tv/subculture-collective/rekolekt/actions/runs/24815) built the API from `31b7ad2a027edebc1d75d6b4ab741dace26e4098`. The [release evidence ZIP](https://git.subcult.tv/subculture-collective/rekolekt/actions/runs/24815/artifacts/selective-backend-release-api) has SHA-256 `5d2f0cb521469e29c195fa7340d420007355f770ae1754e4d6493fc0ce85b282`. Only the API image changes.

Keep the paid queue paused and leave free routes unset during rollout. The new panel stays hidden until the API has configured routes. Before enabling a provider, follow the [free inference guide](../core/docs/deployment/free-inference.md) and [compare candidate output with prior DeepSeek results](../core/docs/product/topic-enrichment-benchmark.md#free-provider-canary). A dry run checks capacity only. Live evaluation sends transcript windows to the configured provider and consumes quota.

## Request limit update

[Rekolekt #41](https://github.com/subculture-collective/rekolekt/pull/41) limits how many requests the API handles at once, after a burst locked it up on 2026-12-18. [Release run 24856](https://git.subcult.tv/subculture-collective/rekolekt/actions/runs/24856) built the API from `595b1ac853fab8b4a1b43c5ceb30826e03531e4e`. The [release evidence ZIP](https://git.subcult.tv/subculture-collective/rekolekt/actions/runs/24856/artifacts/selective-backend-release-api) has SHA-256 `64e7538c9cea3ccb39a3f4d4b4a0d076a875a327fa64e0b57c5acfbfd7bb1764`. Only the API image changes and there are no migrations, so run only steps 1 and 3 below.

This core revision also gives each database backup upload a five-minute limit ([Rekolekt #39](https://github.com/subculture-collective/rekolekt/pull/39)). That setting takes effect when the database container is recreated. `deploy-api` does not touch the database; plan that restart separately.

## Subject connections release

[Rekolekt #40](https://github.com/subculture-collective/rekolekt/pull/40) moves related subjects out of the recording query. [Release run 24867](https://git.subcult.tv/subculture-collective/rekolekt/actions/runs/24867) built and signed the API image from `5d199b85638cb3d48ea83b44fe31fa7543acc445` and verified the reused images. The [release evidence ZIP](https://git.subcult.tv/subculture-collective/rekolekt/actions/runs/24867/artifacts/selective-backend-release-api) has SHA-256 `5ad89ebf350c8c4cb4e0c0915fa1760a77b02252b400cc737c7425d9864276a3`.

Run the migration before switching the API and the archive intelligence refresher. Check the six-recording request used by the subject panel, `/api/archive/entities/new-york?limit=6&offset=0&include_related=false`, as well as the default API response. The enrichment queue uses unchanged code and does not require replacement for this release.

## Free queue recovery

[Rekolekt #42](https://github.com/subculture-collective/rekolekt/pull/42) caps free transcript windows at 30 minutes and retries a truncated response as two smaller requests. An isolated invalid response can park one recording without pausing the queue.

[Release run 24874](https://git.subcult.tv/subculture-collective/rekolekt/actions/runs/24874) built and signed the API image from `d1c97e521782b3c8113b5bbbbc84fbe2d2295cd6` and verified the reused images. The [release evidence ZIP](https://git.subcult.tv/subculture-collective/rekolekt/actions/runs/24874/artifacts/selective-backend-release-api) has SHA-256 `2627b50febe3f8fa950caaae2b39a7516d176a25de1c85e903dc168dbd2382b8`.

This release targets the enrichment worker, which shares the API image. It needs no migration. Follow step 1 below and check that the paid and free queues are both paused and idle. Stop only the enrichment worker and run the pinned queue CLI with `--once --video-id` on the failed recording. Use only the approved free route, with publication and automatic approval disabled. If the test needs a shorter retry interval, apply it only to the one-off container after the job's scheduled retry time.

Check that the drafts cover the recording, label assignments have evidence, the request ledger stays within the daily limit and recorded cost is zero. If any check fails, leave the free queue paused. After a successful test, run `--once --resume-queue` for `free-v1` with the worker stopped. Start only `archive-enrichment-queue` with the new digest and verify the next job. Leave the paid pause in place.

## Staged Flash enrichment

[Rekolekt #43](https://github.com/subculture-collective/rekolekt/pull/43) separates GLM-4.7 Flash chapter and label requests. [Release 24884](https://git.subcult.tv/subculture-collective/rekolekt/actions/runs/24884) built and signed the shared API image at `3b2b4b5ebe6745074fbdfbdaeb46270aae4ab872` and reverified the reused images. The [evidence ZIP](https://git.subcult.tv/subculture-collective/rekolekt/actions/runs/24884/artifacts/selective-backend-release-api) has SHA-256 `44ae49e08171d722350a012bb586fc3248b9dbaaf9a305a43b3c7d38152605f1`.

1. Follow activation step 1 below. Keep both queues paused and the enrichment worker stopped. Run only the pinned migration service without dependencies, with a bounded lock timeout. Verify revision `20261219_free_diagnostics` and the nullable JSONB column `archive_free_requests.diagnostics`. Existing reservations must retain their units.
2. Use the [isolated benchmark](../core/docs/product/topic-enrichment-benchmark.md#free-provider-canary) on the same private transcript packet. Mount the pinned core scripts read-only in the disposable worker. Check the planned interval and remaining quota before sending requests. Verify successful chapter and label responses, supporting evidence, zero spend and no archive writes. A missing reasoning count is unknown.
3. Only after the interval passes, run the full recording once as described under [free queue recovery](#free-queue-recovery). Check the entire timeline, draft assignments and request ledger before resuming the free queue. If either test fails, preserve the pauses and inspect the [request diagnostics](../core/docs/deployment/free-inference.md#diagnose-output-limits). Keep the paid queue paused throughout.

Only the enrichment worker needs replacement. Leave the additive column and ledger in place on rollback.

## Flash label update

[Rekolekt #44](https://github.com/subculture-collective/rekolekt/pull/44) asks GLM-4.7 Flash to skip thinking on label requests. Chapter requests are unchanged. [Release 24895](https://git.subcult.tv/subculture-collective/rekolekt/actions/runs/24895) built and signed the API image at `f04ff1dcba450dd6f7935997159e97607a5c7393` and reverified the reused images. The [evidence ZIP](https://git.subcult.tv/subculture-collective/rekolekt/actions/runs/24895/artifacts/selective-backend-release-api) has SHA-256 `498c831599f8f2d3463f37d8130b433c30e2a2f84ba60b620b81aee229f72468`.

There is no migration, and only the enrichment worker needs replacement. On 2026-12-19 an image built from the same source passed the [staged test](#staged-flash-enrichment) on the interval that had failed. Continue with step 3 there. The worker refuses the full recording while its failure-rate check is halted. Wait for older attempts to leave the 24-hour window. Do not run `--resume-queue` to clear the check before the recording passes.

## One-off topic filter

[Rekolekt #45](https://github.com/subculture-collective/rekolekt/pull/45) stops the free model from creating a topic unless at least three passages support it and its name has no explicit wording. Topics already approved still attach as before, and paid output is unchanged. Each free run lists the names it removed in `metrics.filtered_topics`. The rule and an audit query are in [the free inference guide](../core/docs/deployment/free-inference.md).

[Release 24963](https://git.subcult.tv/subculture-collective/rekolekt/actions/runs/24963) built and signed the API image at `cbd455cfc020414233ed3efc7a2aa8b0469c1dd3` and reverified the reused images. The [evidence ZIP](https://git.subcult.tv/subculture-collective/rekolekt/actions/runs/24963/artifacts/selective-backend-release-api) has SHA-256 `dc01db61f636bd6ae26d5f083547d462069e61251d5d8385a1025a7b69b5234e`.

There is no migration, and only the enrichment worker needs replacement. The prompts are unchanged, so windows saved by the previous image are reused. Replace the worker while it is waiting for the daily quota. Drafts saved before this release keep their topics.

## Stream starts and dictionary

[Rekolekt #46](https://github.com/subculture-collective/rekolekt/pull/46) stores where each broadcast starts and adds a dictionary of words that transcripts often get wrong. Migration `20261219_stream_starts` adds the columns and tables. Text before a stored start stays in the database but leaves search, topics and chapters. Dictionary changes keep the machine text, so editing or removing an entry restores it.

Both images come from `0dce6f9a7488e5e40de331926a30ee6ce9463ee2`:

- [Release 24980](https://git.subcult.tv/subculture-collective/rekolekt/actions/runs/24980) built and signed the API image. Its [evidence ZIP](https://git.subcult.tv/subculture-collective/rekolekt/actions/runs/24980/artifacts/selective-backend-release-api) has SHA-256 `29346a5be59f688ddeeaa958355244430139132d86137e1b5057b6ad65f1823d`.
- [Release 24981](https://git.subcult.tv/subculture-collective/rekolekt/actions/runs/24981) built and signed the CUDA worker. Its [evidence ZIP](https://git.subcult.tv/subculture-collective/rekolekt/actions/runs/24981/artifacts/selective-backend-release-ingest-cuda) has SHA-256 `e5d2d052a71b011666f56dd3b472f5339ea166f9cb37e5653cebce4a68ee0466`.

Follow steps 2 to 7 of [the backend adoption guide](backend-only-core-adoption.md): drain the worker, run the migration, then replace the worker and every service that uses the API image. Neither image contains the backfill script, so run it from the pinned checkout on the production server to store the starts of existing broadcasts:

1. Run `docker exec -i -e PYTHONPATH=/app hasanara-api python3 /dev/stdin < core/scripts/backfill_stream_starts.py` and read the counts. It changes nothing without `--apply`.
2. Run it again with `--apply` after `/dev/stdin`.
3. Check the uncertain ones at `/admin/stream-starts` and add words at `/admin/dictionary`.

## Faster dictionary matching

[Rekolekt #47](https://github.com/subculture-collective/rekolekt/pull/47) speeds up dictionary matching, which had brought one Apply batch close to the admin page's time limit. [Rekolekt #48](https://github.com/subculture-collective/rekolekt/pull/48) makes Requeue and Retry revive a failed recording, not only its job.

[Release 24988](https://git.subcult.tv/subculture-collective/rekolekt/actions/runs/24988) built and signed the API image at `6c4c6e9b9b6c37e9310cceaf2a81af225fd5683f` and reverified the reused images. The [evidence ZIP](https://git.subcult.tv/subculture-collective/rekolekt/actions/runs/24988/artifacts/selective-backend-release-api) has SHA-256 `f5b236ac83fbe0d314b7d8cab03516a619894e279834a152614dfdac5eeb5d4d`.

There is no migration. Replace the API and the other services that use its image. The CUDA worker stays on the previous release, whose slower matching takes a few extra seconds per new transcript.

## Free allowance accounting

[Rekolekt #49](https://github.com/subculture-collective/rekolekt/pull/49) settles a failed free request to the tokens the provider reported, instead of its whole reservation, and charges a Workers AI 429 one unit. Over the week before, failures had held about 5,500 neurons more than they used.

[Release 25023](https://git.subcult.tv/subculture-collective/rekolekt/actions/runs/25023) built and signed the API image at `d931fdc3c22bc2d8a70075ace368e7dd3972076c` and reverified the reused images.

There is no migration. Replace the API, the enrichment queue and the other services that use the API image. The CUDA worker does not change.

## Chapter requests without thinking

[Rekolekt #51](https://github.com/subculture-collective/rekolekt/pull/51) turns the free model's thinking off for chapters, splits a section again when it still runs over, and moves a late first chapter to the start of its section. [Rekolekt #52](https://github.com/subculture-collective/rekolekt/pull/52) stops `--requeue-run` counting waits for the daily free allowance as failed attempts.

[Release 25156](https://git.subcult.tv/subculture-collective/rekolekt/actions/runs/25156) built and signed the API image at `b7666e3c28b82c99471f1220f335e6d51cd31050` and reverified the reused images.

There is no migration. Replace the API, the enrichment queue and the other services that use the API image. The CUDA worker does not change. If the free queue is paused, stop the queue container, run `--once --resume-queue` and then `--once --requeue-run` for each rejected recording with the new image, and start the container again. Leave the paid queue paused.

## Activation on the production server

1. Record the previous deployment revision, service images and queue pause state. Update the clean deployment checkout and its core submodule together. Set only `HASANARA_API_IMAGE` to the new digest from [the manifest](../release-images.json) and run `bin/compose-prod preflight`.
2. Run the pinned migrations service before switching API traffic. The API-only deployment command skips dependencies. For the free enrichment release, confirm revision `20261218_free_inference` and the new `archive_free_requests` table. Builds with [Rekolekt #40](https://github.com/subculture-collective/rekolekt/pull/40) require revision `20261218_subject_connections` and the `archive_subject_connections` table before starting either the API or the refresher. For upgrades from before the catalog release, also check the merge and approval indexes added by `20261218_merged_labels`.
3. Run `bin/compose-prod deploy-api`. Check API health, then search the directory for `WillNeff`. Confirm both `/api/archive/entities/will-neff` and `/api/archive/entities/new-york` return HTTP 200. Record the first and repeat timings separately. Flag responses over 15 seconds for investigation. For builds with Rekolekt #40, check the main page with `?include_related=false` and time the separate `/api/archive/entities/new-york/related` request. The main page must still display its recording list if the second request fails. Confirm that anonymous requests cannot read the admin report.
4. Refresh the archive intelligence service on the new API image when its prior cycle has finished. Its next run updates named periods and recognizes subjects in up to five recent recordings. Check completion before assessing stored summaries.

   With Rekolekt #40, the related endpoint returns an empty list until the first successful rebuild. Check the row count and elapsed seconds in the refresh log. Compare the separate list with the default first page’s inline recommendations. Each recording counts once per pair, even across several ten-minute windows.

   The refresher skips a nonempty snapshot less than 24 hours old. New evidence appears on the first successful cycle after that interval. Editorial changes can suppress stale suggestions immediately. A two-second lock timeout or a two-minute statement timeout rolls the rebuild back and leaves the previous snapshot available. If a rebuild fails, check the database load and temporary file usage before the next cycle.
5. Keep the paid queue paused. Confirm no extraction is running before replacing its container. Preserve the existing queue state and caption-only setting. Historical recognition and alias repair are [separate maintenance operations](https://github.com/subculture-collective/rekolekt/blob/131b24ba5dcef29da1f77f73f99ba3af44bea914/docs/deployment/archive-topic-maintenance.md).

For rollback, restore each changed service's recorded image and the matching checkout and operator settings. Leave the indexes and the request ledger in place. Dropping the ledger would lose active quota reservations and saved work. No assignment rewrite or database downgrade is required.
