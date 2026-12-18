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

## Activation on Almaz

1. Record the previous deployment revision, service images and queue pause state. Update the clean deployment checkout and its core submodule together. Set only `HASANARA_API_IMAGE` to the new digest from [the manifest](../release-images.json) and run `bin/compose-prod preflight`.
2. Run the pinned migrations service before switching API traffic. The API-only deployment command skips dependencies. Confirm revision `20261218_free_inference` and the new `archive_free_requests` table. For upgrades from before the catalog release, also check the merge and approval indexes added by `20261218_merged_labels`.
3. Run `bin/compose-prod deploy-api`. Check API health, then search the directory for `WillNeff`. Confirm both `/api/archive/entities/will-neff` and `/api/archive/entities/new-york` return HTTP 200. Record the first and repeat timings separately. Flag responses over 15 seconds for investigation. Only the unfiltered first page computes related subjects and allows up to 30 seconds. Confirm that anonymous requests cannot read the admin report.
4. Refresh the archive intelligence service on the new API image when its prior cycle has finished. Its next run updates named periods and recognizes subjects in up to five recent recordings. Check completion before assessing stored summaries.
5. Keep the paid queue paused. Confirm no extraction is running before replacing its container. Preserve the existing queue state and caption-only setting. Historical recognition and alias repair are [separate maintenance operations](https://github.com/subculture-collective/rekolekt/blob/131b24ba5dcef29da1f77f73f99ba3af44bea914/docs/deployment/archive-topic-maintenance.md).

For rollback, restore each changed service's recorded image and the matching checkout and operator settings. Leave the indexes and the request ledger in place. Dropping the ledger would lose active quota reservations and saved work. No assignment rewrite or database downgrade is required.
