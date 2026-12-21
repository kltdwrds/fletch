// Which watcher code this is: sha256 over every other file in this folder, each as its name and its own sha256, in name
// order (scripts/ops-watcher.test.mjs computes it and fails when it is stale). The watcher reads main's copy of this
// file and compares it with its own (watch.mjs, watcherCode), so a merge to this folder that is not deployed shows
// on /status and becomes `watcher_behind`.
export const CODE = 'ec33a7ddd75c83126a8039ff001142ebd9b01ab166459ccb40cfe6eb53035c21';
