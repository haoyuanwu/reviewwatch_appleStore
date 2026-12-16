#!/bin/zsh
# Finder 的 PATH 可能不包含 Homebrew。固定项目目录，支持带空格的路径。
set -eu
cd -P -- "${0:A:h:h}"
export PATH="/opt/homebrew/opt/node@24/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:$PATH"

function reviewwatch_fail() {
  print -u2 -- "ReviewWatch · $1"
  exit 1
}

function reviewwatch_require_node() {
  if ! command -v node >/dev/null || ! node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 20 ? 0 : 1)'; then
    reviewwatch_fail "请先安装 Node.js 20 或更高版本，再双击运行。"
  fi
}

function reviewwatch_open() {
  if [[ "${REVIEWWATCH_NO_OPEN:-0}" != 1 ]]; then
    /usr/bin/open "$@" || print -- "未能自动打开，请使用上方显示的路径。"
  fi
}

if [[ "$1" == pack ]]; then
  reviewwatch_require_node
  node scripts/package.mjs
  reviewwatch_open -R "$PWD/打包输出/ReviewWatch.zip"
  exit 0
fi

port="${REVIEWWATCH_PORT:-4180}"
if [[ "$port" != <1-65535> || "$port" == 0* ]]; then
  reviewwatch_fail "REVIEWWATCH_PORT 必须是 1 到 65535 的整数。"
fi
url="http://127.0.0.1:$port/"
logfile="$HOME/Library/Logs/ReviewWatch/$port.log"

# 仅以本机端口查找候选进程。关闭前同时核对进程、入口文件及实际工作目录。
function reviewwatch_listener() {
  /usr/sbin/lsof -nP -t -iTCP@127.0.0.1:"$port" -sTCP:LISTEN 2>/dev/null || true
}

function reviewwatch_owns_process() {
  local pid="$1" directory command_line executable
  [[ "$pid" == <1-> ]] || return 1
  directory="$(/usr/sbin/lsof -a -p "$pid" -d cwd -Fn 2>/dev/null | /usr/bin/sed -n 's/^n//p')"
  [[ "$directory" == "$PWD" ]] || return 1
  executable="$(/bin/ps -p "$pid" -o comm=)" || return 1
  [[ "${executable:t}" == node ]] || return 1
  command_line="$(/bin/ps -ww -p "$pid" -o args=)" || return 1
  [[ "$command_line" =~ '(^|/)node server\.mjs( --open| --dev)?$' ]]
}

function reviewwatch_ready() {
  /usr/bin/curl -q --silent --fail --noproxy '*' --max-time 1 "$url" |
    /usr/bin/grep -q '<title>ReviewWatch'
}

pid="$(reviewwatch_listener)"
if [[ -n "$pid" ]] && ! reviewwatch_owns_process "$pid"; then
  reviewwatch_fail "端口 $port 正被其他服务占用，已保留原进程。"
fi

case "$1" in
  start)
    if [[ -z "$pid" ]]; then
      reviewwatch_require_node
      mkdir -p -- "${logfile:h}"
      print -- "正在启动 ReviewWatch…"
      # 服务独立于终端运行。忽略外层 shell 的生产域名，绑定本机回环地址。
      unset SITE_ORIGIN
      PORT="$port" HOST=127.0.0.1 node --input-type=module - "$logfile" <<'NODE'
import {openSync, closeSync} from 'node:fs';
import {spawn} from 'node:child_process';
const log = openSync(process.argv[2], 'a', 0o600);
const child = spawn(process.execPath, ['server.mjs'], {
  detached:true, stdio:['ignore', log, log]
});
closeSync(log);
child.unref();
NODE
    else
      print -- "看板已在运行，将直接打开。"
    fi
    for n in {1..80}; do
      pid="$(reviewwatch_listener)"
      if [[ -n "$pid" ]] && reviewwatch_owns_process "$pid" && reviewwatch_ready; then
        print -- "本机看板已就绪  $url"
        print -- "可以关闭终端窗口。停用时请双击「关闭看板.command」。"
        reviewwatch_open "$url"
        exit 0
      fi
      /bin/sleep 0.1
    done
    reviewwatch_fail "启动未成功，请查看 $logfile"
    ;;
  stop)
    if [[ -z "$pid" ]]; then
      print -- "此项目的本机看板未运行。"
      exit 0
    fi
    reviewwatch_owns_process "$pid" || reviewwatch_fail "无法确认进程归属，未执行关闭。"
    /bin/kill -TERM "$pid"
    for n in {1..50}; do
      if [[ "$(reviewwatch_listener)" != "$pid" ]]; then
        print -- "已关闭本机看板  $url"
        exit 0
      fi
      /bin/sleep 0.1
    done
    reviewwatch_fail "服务仍在退出中，请稍后再试。"
    ;;
  *) reviewwatch_fail "可用操作为 start、stop、pack。" ;;
esac
