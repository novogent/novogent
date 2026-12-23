/**
 * The public halves of the keys that may sign a Novogent release, each as `pnpm release:key` prints
 * it. An installation takes only what one of these signed. To rotate, ship a release that lists the
 * new key beside the old one, sign with the new one from then on, and drop the old one later. While
 * the list is empty, installations neither ask for updates nor install any, and no release builds.
 */
export const RELEASE_KEYS: readonly string[] = [
  "MCowBQYDK2VwAyEA4NxNU9c5TBE08XYB7y+zF/FYxm5p6s3UmPho5kyQ0t4=",
];
