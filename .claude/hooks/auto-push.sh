#!/usr/bin/env bash
# Claude가 작업 하나를 끝낼 때마다 변경 내용을 커밋하고 현재 브랜치에 푸시한다.
# 실패해도 Claude를 막지 않고 화면에 알리기만 한다. 강제 푸시는 하지 않는다.

export GIT_TERMINAL_PROMPT=0

notify() {
  printf '{"systemMessage":"[자동 푸시] %s"}\n' "$1"
  exit 0
}

cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0
cd "$(git rev-parse --show-toplevel 2>/dev/null)" || exit 0

branch=$(git symbolic-ref --quiet --short HEAD) || notify "브랜치가 선택되지 않아 건너뛰었습니다."

# 병합·리베이스 도중의 파일은 커밋하지 않는다.
for state in MERGE_HEAD CHERRY_PICK_HEAD REVERT_HEAD rebase-merge rebase-apply; do
  [ -e "$(git rev-parse --git-path "$state")" ] && notify "병합 또는 리베이스가 진행 중이라 건너뛰었습니다."
done

if [ -n "$(git status --porcelain)" ]; then
  git add -A || notify "파일을 추가하지 못했습니다."
  if ! git diff --cached --quiet; then
    count=$(git diff --cached --name-only | wc -l | tr -d ' ')
    git commit --quiet -m "자동 저장: 파일 ${count}개 변경 ($(date '+%Y-%m-%d %H:%M'))" >/dev/null 2>&1 ||
      notify "커밋에 실패했습니다. git commit을 직접 실행해 원인을 확인하세요."
  fi
fi

# 원격에 없는 커밋이 있을 때만 푸시한다.
[ -z "$(git log -1 --format=%h HEAD --not --remotes=origin 2>/dev/null)" ] && exit 0

git push --quiet -u origin "$branch" >/dev/null 2>&1 ||
  notify "$branch 푸시에 실패했습니다. 커밋은 이 PC에 남아 있습니다."

notify "$branch 브랜치에 푸시했습니다."
