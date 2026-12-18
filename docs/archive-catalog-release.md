# Archive catalog release

[Rekolekt #36](https://github.com/subculture-collective/rekolekt/pull/36) supplies the catalog API used by [HasanAra #33](https://github.com/subculture-collective/hasanara/pull/33). [Release run 24792](https://git.subcult.tv/subculture-collective/rekolekt/actions/runs/24792) built and signed the API image from `131b24ba5dcef29da1f77f73f99ba3af44bea914` and checked the reused images. The deployment manifest retains the original image references for all other roles. The release evidence includes the extra `selective_release` field, which the deployment manifest schema excludes.

The SHA-256 of the [release evidence ZIP](https://git.subcult.tv/subculture-collective/rekolekt/actions/runs/24792/artifacts/selective-backend-release-api) is `809e74639d68f0d75080cc020ba51f5c5c7bba7967f12e47d17dfe3e4cebcb2b`.

## Subject page performance update

[Rekolekt #37](https://github.com/subculture-collective/rekolekt/pull/37) limits caption lookups to the first available segment and uses the timestamp index to find related subjects. [Release run 24798](https://git.subcult.tv/subculture-collective/rekolekt/actions/runs/24798) built and signed the API from `af7b59ae5689944f87fc5b3e283a01a8aac8b3ed`. The other image digests are unchanged. The [release evidence ZIP](https://git.subcult.tv/subculture-collective/rekolekt/actions/runs/24798/artifacts/selective-backend-release-api) has SHA-256 `8406a044bf37b400f32b7969346a5ca14b0dd92cd01b2112b40f43e4f250c5f3`.

## Activation on Almaz

1. Record the previous deployment revision, service images and queue pause state. Update the clean deployment checkout and its core submodule together. Set only `HASANARA_API_IMAGE` to the new digest from [the manifest](../release-images.json) and run `bin/compose-prod preflight`.
2. If the database predates the catalog, run the pinned migrations service before switching API traffic. The performance update adds no migration. Revision `20261218_merged_labels` adds two partial indexes for merge and approval lookups. Confirm the revision and both indexes. The API-only deployment command skips dependencies.
3. Run `bin/compose-prod deploy-api`. Check API health, then search the directory for `WillNeff`. Confirm both `/api/archive/entities/will-neff` and `/api/archive/entities/new-york` return HTTP 200. Record the first and repeat timings separately. Flag responses over 15 seconds for investigation. Only the unfiltered first page computes related subjects and allows up to 30 seconds. Confirm that anonymous requests cannot read the admin report.
4. Refresh the archive intelligence service on the new API image when its prior cycle has finished. Its next run updates named periods and recognizes subjects in up to five recent recordings. Check completion before assessing stored summaries.
5. Keep the paid queue paused. Confirm no extraction is running before replacing its container. Preserve the existing queue state and caption-only setting. Historical recognition and alias repair are [separate maintenance operations](https://github.com/subculture-collective/rekolekt/blob/131b24ba5dcef29da1f77f73f99ba3af44bea914/docs/deployment/archive-topic-maintenance.md).

For rollback, restore each changed service's recorded image and the matching checkout and operator settings. Older code can run with the two indexes present. No assignment rewrite or database downgrade is required.
