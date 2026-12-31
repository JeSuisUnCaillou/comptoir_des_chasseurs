#!/bin/sh
# Stop hook: keeps a session from ending its turn on a pushed branch that has
# changed since its last review loop. revue-en-boucle writes the reviewed head
# to .git/revue-en-boucle/<branch>, outside the repository's files.
# It stays out of the way on main, with uncommitted or unpushed work, and on a
# branch with nothing to review. Once the head is reviewed, it refuses once per
# head while that head's CI still runs: the end of the CI does not wake a
# session, so the turn must leave a reminder behind. Its four parts count too
# (« Build et tests e2e (n/4) »): the check itself only starts once they end.

input=$(cat)
again=false
printf '%s' "$input" | grep -q '"stop_hook_active" *: *true' && again=true

cd "${CLAUDE_PROJECT_DIR:-.}" 2>/dev/null || exit 0
branch=$(git symbolic-ref --quiet --short HEAD 2>/dev/null) || exit 0
[ "$branch" = main ] && exit 0
[ -z "$(git status --porcelain 2>/dev/null)" ] || exit 0
pushed=$(git rev-parse -q --verify "refs/remotes/origin/$branch" 2>/dev/null) || exit 0
[ "$pushed" = "$(git rev-parse HEAD)" ] || exit 0
base=$(git merge-base HEAD origin/main 2>/dev/null) || exit 0
git diff --quiet "$base" HEAD && exit 0

file="$(git rev-parse --git-dir)/revue-en-boucle/$(printf '%s' "$branch" | tr / -)"
reviewed=$(cat "$file" 2>/dev/null)
if [ -n "$reviewed" ] && git cat-file -e "$reviewed^{commit}" 2>/dev/null \
  && git diff --quiet "$reviewed" HEAD; then
  head=$(git rev-parse HEAD)
  [ "$(cat "$file.ci" 2>/dev/null)" = "$head" ] && exit 0
  running=$(timeout 10 gh api "repos/{owner}/{repo}/commits/$head/check-runs" \
    --jq '.check_runs[] | select((.name | startswith("Build et tests e2e")) and .status != "completed") | .status' \
    2>/dev/null)
  [ -n "$running" ] || exit 0
  printf '%s\n' "$head" > "$file.ci"
  printf '%s\n' '{"decision": "block", "reason": "Le check « Build et tests e2e » de cette tête tourne encore, et sa fin ne réveille pas la session. Si ce n’est pas déjà fait, programme le rappel send_later de CLAUDE.md § Qui merge, puis termine."}'
  exit 0
fi

# The hook already refused once in this turn: let it end, so it never loops.
$again && exit 0

printf '%s\n' '{"decision": "block", "reason": "Cette branche est poussée et a changé depuis sa dernière revue. Avant de la rendre, lance Skill(skill: \"revue-en-boucle\") ; elle note la tête relue dans .git/revue-en-boucle/. Si la pull request de cette branche est déjà mergée ou fermée, dis-le et termine le tour."}'
