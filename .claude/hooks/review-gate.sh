#!/bin/sh
# Stop hook: keeps a session from ending its turn on a pushed branch that has
# changed since its last review loop. revue-en-boucle writes the reviewed head
# to .git/revue-en-boucle/<branch>, outside the repository's files.
# It stays out of the way on main, with uncommitted or unpushed work, and on a
# branch with nothing to review. Once the head is reviewed, it refuses once more
# while the head's CI is still running, so the turn leaves a reminder behind.

input=$(cat)

# The hook already refused once in this turn: let it end, so it never loops.
printf '%s' "$input" | grep -q '"stop_hook_active" *: *true' && exit 0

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
  # Reviewed. If the CI of this head is still queued or running, the turn
  # must leave a reminder behind: the end of the CI does not wake a session.
  status=$(timeout 10 gh api "repos/{owner}/{repo}/commits/$(git rev-parse HEAD)/check-runs" \
    --jq '.check_runs[] | select(.name == "Build et tests e2e") | .status' \
    2>/dev/null | head -n 1)
  case "$status" in
    queued|in_progress|waiting|pending|requested)
      printf '%s\n' '{"decision": "block", "reason": "Le check « Build et tests e2e » de cette tête tourne encore, et sa fin ne réveille pas la session. Avant de finir le tour, programme un rappel send_later de 3 minutes (CLAUDE.md § Qui merge), puis termine."}'
      ;;
  esac
  exit 0
fi

printf '%s\n' '{"decision": "block", "reason": "Cette branche est poussée et a changé depuis sa dernière revue. Avant de la rendre, lance Skill(skill: \"revue-en-boucle\") ; elle note la tête relue dans .git/revue-en-boucle/. Si la pull request de cette branche est déjà mergée ou fermée, dis-le et termine le tour."}'
