/* 朋友投稿的照片。由 GitHub Actions 自动写入，请勿手工编辑。 */
globalThis.TreeSubmittedPhotos = [];
if (Array.isArray(globalThis.TreeSharedPhotos)) {
  globalThis.TreeSharedPhotos = globalThis.TreeSharedPhotos.concat(globalThis.TreeSubmittedPhotos);
}
