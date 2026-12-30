#!/usr/bin/env bash
# Polaris Flow 维护者入口：状态看板 + 常用命令菜单
#
# 用途：把 devops/ 下的维护者脚本收在一处，并把「发版前容易漏的东西」（版本号是否升、
# CHANGELOG 顶部是否一致、工作区是否干净）在动手前摆出来。
#
# 用法:
#   bash devops/dev.sh            # 交互菜单
#   bash devops/dev.sh <编号>     # 直接执行某一项（可脚本化 / 挂 CI）
#   bash devops/dev.sh h <编号>   # 看该项对应脚本的用法头部
#   bash devops/dev.sh list       # 只打印菜单
#   bash devops/dev.sh 10 <目标项目路径> [verify-prep 选项]   # 验证准备：等效 polaris update <项目>；不带路径则交互询问
#
# 设计约束（改本文件前先读）:
#   - 菜单里**不写参数说明**。参数归各脚本自己，这里只给「一句话 + 命令」，
#     否则脚本一改参数，本文件就变成错误信息的来源。
#   - 新增一个 devops 脚本 = 菜单文字加一行 + dispatch 加一个分支，两处。
#   - 只读 package.json / CHANGELOG.md / git，不碰任何产物。

set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT" || exit 1

bold() { printf '\033[1m%s\033[0m' "$1"; }
dim() { printf '\033[2m%s\033[0m' "$1"; }
green() { printf '\033[32m%s\033[0m' "$1"; }
yellow() { printf '\033[33m%s\033[0m' "$1"; }
red() { printf '\033[31m%s\033[0m' "$1"; }

#---------------------------------
#         当前状态
#---------------------------------

package_version() {
  sed -n 's/^[[:space:]]*"version":[[:space:]]*"\([^"]*\)".*/\1/p' package.json 2>/dev/null | head -1
}

changelog_version() {
  # 取 CHANGELOG 顶部第一条 `## What's Changed [x.y.z]`
  grep -m1 -E '^## What.s Changed \[' CHANGELOG.md 2>/dev/null |
    sed -n 's/.*\[\([^]]*\)\].*/\1/p'
}

dirty_count() {
  # 排除 .workbuddy：AI 记忆被 git 跟踪，不该算进「工作区脏」
  git status --porcelain -- . ':(exclude).workbuddy' 2>/dev/null | wc -l | tr -d ' '
}

print_state() {
  local branch pkg cl dirty cl_mark
  branch="$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo '-')"
  pkg="$(package_version)"
  cl="$(changelog_version)"
  dirty="$(dirty_count)"

  if [ -n "$cl" ] && [ "$cl" = "$pkg" ]; then
    cl_mark="$(green '✓') 与 package.json 一致"
  elif [ -n "$cl" ]; then
    cl_mark="$(red '✗') CHANGELOG 顶部 ${cl}，package.json ${pkg}"
  else
    cl_mark="$(yellow '?') 读不到顶部版本"
  fi

  if [ "$dirty" = "0" ]; then
    printf '  %s · %s · %s\n' "分支 $(bold "$branch")" "版本 $(bold "$pkg")" "$(green '工作区干净')"
  else
    printf '  %s · %s · %s\n' "分支 $(bold "$branch")" "版本 $(bold "$pkg")" "$(yellow "${dirty} 个未提交改动")"
  fi
  printf '  CHANGELOG 顶部 %s\n' "$cl_mark"
}

#---------------------------------
#         菜单
#---------------------------------

print_menu() {
  # 命令列在前、说明在后：命令是纯 ASCII，%-34s 能对齐；中文说明放行尾就不受字宽影响
  printf '\n  %s\n' "$(bold '日常')"
  printf '   1) %-34s %s\n' 'devops/build.sh' '构建'
  printf '   2) %-34s %s\n' 'devops/build.sh --check' '构建 + lint + test（提交前推荐）'
  printf '   3) %-34s %s\n' 'pnpm test' '只跑测试'
  printf '   4) %-34s %s\n' 'devops/sync-bundled-skills.mjs' '检查附带技能有没有新版'
  printf '  10) %-34s %s\n' 'devops/verify-prep.mjs' '验证准备：对目标项目执行 polaris update'
  printf '\n  %s\n' "$(bold '发版')"
  printf '   5) %-34s %s\n' 'devops/package.sh' '打离线安装包 → releases/release-<版本>-<日期>/'
  printf '  11) %-34s %s\n' 'devops/package.sh --full-offline' '打完整离线包（纯离线不依赖 Nexus，含 polaris 本体）'
  printf '   6) %-34s %s\n' 'npm pack --dry-run' '看 npm 包里有什么（会先构建）'
  printf '   7) %-34s %s\n' 'devops/publish.sh --dry-run' '发布预演，不动远端'
  printf '   8) %-34s %s\n' 'devops/publish.sh' '发布到 Nexus'
  printf '   9) %-34s %s\n' 'run: 2 -> 8 -> 5' '快速发版（不含技能同步）'
  printf '  99) %-34s %s\n' 'run: 2 -> 4 -> 8 -> 5' '全流程构建'
  printf '\n  %s\n' "$(bold '其他')"
  printf '      %-34s %s\n' 'h <编号>' '看该脚本的用法头部'
  printf '      %-34s %s\n' 'list' '只打印这张表'
  printf '      %-34s %s\n' 'q' '退出'
}

# 每一项对应的脚本文件（供 h 读取用法；也是 dispatch 的唯一映射）
target_file() {
  case "$1" in
    1 | 2) echo 'devops/build.sh' ;;
  3) echo 'package.json' ;;
  4) echo 'devops/sync-bundled-skills.mjs' ;;
  10) echo 'devops/verify-prep.mjs' ;;
    5) echo 'devops/package.sh' ;;
   11) echo 'devops/package.sh' ;;
    6) echo 'package.json' ;;
    7 | 8) echo 'devops/publish.sh' ;;
    9 | 99) echo 'devops/dev.sh' ;;
    *) echo '' ;;
  esac
}

# 执行前回显实际命令：脚本自身可能长时间静默（如网络查询），
# 先打印一行让用户知道「已经开始跑、跑的是哪条」，避免误判为卡死。
announce() {
  printf '\n  %s\n' "$(bold '→') $(dim "$*")"
}

run_item() {
  case "$1" in
    1) announce 'bash devops/build.sh'; exec bash devops/build.sh ;;
    2) announce 'bash devops/build.sh --check'; exec bash devops/build.sh --check ;;
    3) announce 'pnpm test'; exec pnpm test ;;
    4) announce 'node devops/sync-bundled-skills.mjs'; exec node devops/sync-bundled-skills.mjs ;;
    5) announce 'bash devops/package.sh'; exec bash devops/package.sh ;;
   11) announce 'bash devops/package.sh --full-offline'; exec bash devops/package.sh --full-offline ;;
    6) announce 'npm pack --dry-run'; exec npm pack --dry-run ;;
    # 前置检查不通过时以 3 退出，让调用方区分「取消」与「编号不存在」
    7) precheck_publish || exit 3; announce 'bash devops/publish.sh --dry-run'; exec bash devops/publish.sh --dry-run ;;
    8) precheck_publish || exit 3; announce 'bash devops/publish.sh'; exec bash devops/publish.sh ;;
  9) run_flow 1 ;;
  99) run_flow 0 ;;
  10)
    # 验证准备必须知道目标项目：命令行第二参数优先，否则交互询问；留空即取消，不猜路径。
    # 第三参数起原样透传给 verify-prep（如 --dry-run / --force / --prune / --only / --no-build）
    target="${2:-}"
    if [ -z "$target" ]; then
      printf '\n  目标项目路径（回车取消）: '
      read -r target || target=''
    fi
    if [ -z "$target" ]; then
      printf '  已取消。\n'
      return 0
    fi
    if [ $# -ge 2 ]; then shift 2; else shift $#; fi
    announce "node devops/verify-prep.mjs $target $*"
    exec node devops/verify-prep.mjs "$target" "$@"
    ;;
  *) return 1 ;;
  esac
}

# 发版前置：版本号与 CHANGELOG 顶部一致、工作区干净。不一致只警告，不阻断（人可自行决定）
precheck_publish() {
  local pkg cl dirty problems=''
  pkg="$(package_version)"
  cl="$(changelog_version)"
  dirty="$(dirty_count)"

  [ -n "$cl" ] && [ "$cl" != "$pkg" ] && problems="${problems}  · CHANGELOG 顶部 ${cl} 与 package.json ${pkg} 不一致\n"
  [ "$dirty" != '0' ] && problems="${problems}  · 工作区有 ${dirty} 个未提交改动\n"

  if [ -n "$problems" ]; then
    printf '\n%s\n%b' "$(yellow '发版前置检查：')" "$problems"
    printf '  继续吗？[y/N] '
    local answer
    read -r answer
    case "$answer" in
      y | Y) return 0 ;;
      *) printf '  已取消。\n' && return 1 ;;
    esac
  fi
  return 0
}

# 发版组合流程：菜单 99 为全流程（2 → 4 → 8 → 5），菜单 9 为快速发版（2 → 8 → 5）。
# skip_sync=1 跳过技能同步、按 3 步显示；skip_sync=0（缺省）保留原 4 步与同步逻辑。
# 同步技能查询上游失败（退出码 2，脚本保证未改文件）时询问是否跳过该步继续；
# 升级阶段失败可能留下半成品，一律中止。组合流程统一带 --force（单独发版菜单 8 不带）。
# 前置检查取消 exit 3，任一步失败 exit 1。
run_flow() {
  local skip_sync="${1:-0}"
  local sync_status=0 answer=''
  local total=4 title='全流程构建' steps='2 构建检查 → 4 同步技能 → 8 发布 → 5 打离线包'

  if [ "$skip_sync" = '1' ]; then
    total=3
    title='快速发版'
    steps='2 构建检查 → 8 发布 → 5 打离线包'
  fi

  printf '\n  %s  %s\n' "$(bold "$title")" "$(dim "$steps")"

  printf '\n  %s\n' "$(green "▶ 1/$total") 构建 + lint + test"
  bash devops/build.sh --check || { printf '  %s\n' "$(red '✗ 构建检查失败，流程中止')"; exit 1; }

  if [ "$skip_sync" != '1' ]; then
    printf '\n  %s\n' "$(green "▶ 2/$total") 同步附带技能（有新版自动升级）"
    node devops/sync-bundled-skills.mjs --update
    sync_status=$?
    case "$sync_status" in
      0) ;;
      2)
        # 退出码 2 = 查询上游失败（多为 ls-remote 超时）。sync 脚本在任何写操作之前就退出，
        # 状态干净，跳过是安全的：离线包沿用上一次成功的附带技能版本。
        printf '  %s\n' "$(yellow '⚠ 查询上游失败（常见为网络超时），未改动任何文件')"
        printf '  跳过同步、继续发布与打包？[y/N] '
        read -r answer || answer=''
        case "$answer" in
          y | Y)
            printf '  %s\n' "$(yellow '已跳过技能同步；离线包将沿用上一次的附带技能版本')"
            ;;
          *)
            printf '  %s\n' "$(red '✗ 已取消，流程中止')"
            exit 1
            ;;
        esac
        ;;
      *)
        # --update 下非 0/2 只可能是升级阶段异常。该阶段 vendor 逐个替换、钉值循环结束才落盘，
        # 中途失败会留下「vendor 新版 + 钉值旧版」的不一致，禁止跳过以免把不一致带进发版。
        printf '  %s\n' "$(red '✗ 同步技能失败，流程中止')"
        printf '  %s\n' "$(yellow '  升级阶段可能只改了一部分，请核对 devops/vendor/bundled-skills 与 src/core/integrations/bundled-skills.ts 的钉值')"
        exit 1
        ;;
    esac
  fi

  printf '\n  %s\n' "$(green "▶ $((total - 1))/$total") 发布到 Nexus"
  precheck_publish || exit 3
  # 组合流程统一带 --force：版本号已发布过时允许覆盖（Nexus Allow Redeploy），不再因「版本已存在」中断整条链；
  # 单独发版（菜单 8）仍不带 --force，保持「先升版本号」的正常路径
  bash devops/publish.sh --force || { printf '  %s\n' "$(red '✗ 发布失败，流程中止')"; exit 1; }

  printf '\n  %s\n' "$(green "▶ $total/$total") 打离线安装包"
  bash devops/package.sh || { printf '  %s\n' "$(red '✗ 打离线包失败，流程中止')"; exit 1; }

  printf '\n  %s\n' "$(green "✓ ${title}完成")"
}

show_usage() {
  local file
  file="$(target_file "$1")"
  if [ -z "$file" ]; then
    printf '  没有编号 %s\n' "$1"
    return 1
  fi
  if [ "$file" = 'package.json' ]; then
    printf '  该项是包管理器命令，没有独立用法文件：\n'
    grep -E '"scripts"' -A 20 package.json
    return 0
  fi
  printf '\n  %s\n\n' "$(bold "$file")"
  sed -n '1,30p' "$file"
}

#---------------------------------
#         入口
#---------------------------------

case "${1:-}" in
  list)
    print_state
    print_menu
    exit 0
    ;;
  h | help)
    show_usage "${2:-}"
    exit $?
    ;;
  '')
    print_state
    print_menu
    printf '\n选择> '
    read -r choice || exit 0
    case "$choice" in
      q | Q) exit 0 ;;
      '') exit 0 ;;
      h) printf '  用法: h <编号>\n' ;;
      h\ *) show_usage "${choice#h }" ;;
      *)
        # 命中项用 exec 接管进程；返回非 0 才需要处理
        run_item "$choice"
        status=$?
        [ "$status" -eq 3 ] && exit 0 # 发版前置被取消
        [ "$status" -ne 0 ] && printf '  没有编号 %s\n' "$choice" && exit 1
        exit 0
        ;;
    esac
    exit 0
    ;;
  *)
    run_item "$@" || {
      printf '  未知参数: %s\n' "$1"
      printf '  用法: bash devops/dev.sh [编号 | h <编号> | list | 10 <目标项目路径> [verify-prep 选项]]\n'
      exit 2
    }
    ;;
esac
