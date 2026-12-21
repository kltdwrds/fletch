// Which watcher code this is: sha256 over every other file in this folder, each as its name and its own sha256, in name
// order (scripts/ops-watcher.test.mjs computes it and fails when it is stale). The watcher reads main's copy of this
// file and compares it with its own (watch.mjs, watcherCode), so a merge to this folder that is not deployed shows
// on /status and becomes `watcher_behind`.
export const CODE = '28244d3d3c87ce661774805df1b97a9c2c4a556b35a3f3e046768be810ebbb1f';
