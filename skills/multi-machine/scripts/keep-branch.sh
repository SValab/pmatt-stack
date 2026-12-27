#!/bin/sh
# A reference-transaction hook for the git commands of a job: sh keep-branch.sh <repo> <ref> <state>
repo=$1 kept=$2 state=$3
[ "$state" = prepared ] || exit 0
while read -r _ _ ref; do
  [ "$ref" = "$kept" ] || continue
  [ "$(git rev-parse --git-common-dir)" -ef "$(git -C "$repo" rev-parse --absolute-git-dir)" ] || continue
  echo "This job may not move $kept in $repo. Work in your own worktree, on your own branch." >&2
  exit 1
done
exit 0
