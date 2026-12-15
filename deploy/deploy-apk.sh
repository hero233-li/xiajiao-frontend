#!/usr/bin/env bash
# 单独发布 APK 前端镜像（/apk/）；不读取、不重启网页前端 xiajiao-frontend。
set -Eeuo pipefail
umask 077
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
if [[ $(id -u) == 0 ]]; then
    exec /usr/bin/sudo -n -H -u ubuntu /bin/bash "$0" "$@"
fi
[[ $(id -un) == ubuntu ]] || { echo '请使用 ubuntu 或 root 用户执行。'; exit 1; }

state=/opt/projects/xiajao/.deploy
mkdir -p "$state/apk-releases" "$state/apk-records"
exec 8>"$state/apk-frontend.lock"
flock -n 8 || { echo '已有 APK 前端发布正在执行，请等待它完成。'; exit 1; }

sync_main() {
    local key=/home/ubuntu/.ssh/xiajiao-frontend-deploy
    local cache="$state/git/xiajiao-frontend.git"
    [[ -s "$key" ]] || { echo '缺少 frontend 仓库部署密钥。' >&2; return 1; }
    mkdir -p "$state/git"
    if [[ ! -d "$cache" ]]; then git init --bare "$cache" >&2; fi
    git --git-dir="$cache" config remote.origin.url ssh://git@ssh.github.com:443/hero233-li/xiajiao-frontend.git
    export GIT_SSH_COMMAND="ssh -i $key -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=yes -o ConnectTimeout=15 -o ServerAliveInterval=15 -o ServerAliveCountMax=3"
    local fetched=0
    for attempt in 1 2 3; do
        if timeout 180 git --git-dir="$cache" fetch --no-tags origin +refs/heads/main:refs/remotes/origin/main >&2; then
            fetched=1; break
        fi
        if [[ "$attempt" != 3 ]]; then sleep 3; fi
    done
    [[ "$fetched" == 1 ]] || { echo 'SSH 拉取失败，APK 前端未更新。' >&2; return 1; }
    git --git-dir="$cache" rev-parse --verify refs/remotes/origin/main^{commit}
}

verify_site() {
    python3 - "$1" <<'PY'
import json, sys, urllib.request
from html.parser import HTMLParser
base = sys.argv[1]
class Assets(HTMLParser):
    paths = []
    def handle_starttag(self, tag, attributes):
        attrs = dict(attributes)
        for key in ('src', 'href'):
            value = attrs.get(key, '')
            if value.startswith('/apk/assets/') and value.endswith(('.js', '.css', '.mjs')):
                self.paths.append(value)
with urllib.request.urlopen(base + '/apk/index.html', timeout=5) as response:
    assert response.status == 200
    html = response.read().decode()
parser = Assets()
parser.feed(html)
assert parser.paths, 'APK 构建产物未引用 /apk/assets/ 资源'
for path in parser.paths:
    with urllib.request.urlopen(base + path, timeout=5) as response:
        assert response.status == 200 and response.read(1)
with urllib.request.urlopen(base + '/apk/ai', timeout=5) as response:
    assert response.status == 200
    page = response.read().decode()
    assert '<div id="root"></div>' in page, 'APK 深链接未回退到 index.html'
with urllib.request.urlopen(base + '/api/v1/health', timeout=5) as response:
    result = json.load(response)
assert result['code'] == 0 and result['data']['status'] == 'UP', 'APK 容器转发 API 失败'
PY
}

cleanup_previous() {
    local names name info
    names=$(docker ps -a --format '{{.Names}}' | grep -E '^xiajiao-apk-frontend-prev-[0-9]{8}T[0-9]{6}Z$' || true)
    local kept=0
    while IFS= read -r name; do
        [[ -n "$name" ]] || continue
        info=$(docker inspect --format '{{.State.Status}} {{len .Mounts}}' "$name")
        if [[ "$info" != exited* ]] && [[ "$info" != created* ]]; then
            echo "跳过非停止状态的旧 APK 前端容器：$name"
            continue
        fi
        if [[ "$info" == *' '0 ]]; then
            if (( kept == 0 )); then
                docker update --restart=no "$name" >/dev/null 2>&1 || true
                kept=1
            else
                docker rm "$name" >/dev/null 2>&1 || true
            fi
        fi
    done <<< "$names"
    python3 - <<'PY'
import subprocess
def docker(*args):
    return subprocess.check_output(['docker', *args], text=True)
in_use = set(docker('ps', '-a', '--format', '{{.Image}}').split())
rows = []
for line in docker('images', '--format', '{{.Repository}}:{{.Tag}}\t{{.CreatedAt}}').splitlines():
    if '\t' not in line:
        continue
    ref, created = line.split('\t', 1)
    if ref.startswith('xiajiao-apk-frontend:'):
        rows.append((created, ref))
rows.sort(reverse=True)
keep = set(in_use)
for _, ref in rows[:2]:
    keep.add(ref)
removed = 0
for _, ref in rows:
    if ref not in keep:
        subprocess.run(['docker', 'rmi', ref], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        removed += 1
print(f'APK 前端镜像清理：保留 {len([r for _, r in rows if r in keep])} 个，删除 {removed} 个')
PY
}

revision=$(sync_main)
echo "APK 目标版本：$revision"
docker network inspect xiajiao-network >/dev/null
image="xiajiao-apk-frontend:git-${revision:0:12}"

if [[ -f "$state/apk-deployed-revision" ]] && [[ $(cat "$state/apk-deployed-revision") == "$revision" ]] \
    && docker inspect xiajiao-apk-frontend >/dev/null 2>&1; then
    verify_site http://127.0.0.1:8082
    cleanup_previous
    echo '当前已是 GitHub 最新 APK 前端版本，无需构建或重启。'
    exit 0
fi

stamp=$(date -u +%Y%m%dT%H%M%SZ)
release="$state/apk-releases/apk-$stamp-${revision:0:12}"
mkdir "$release"
git --git-dir="$state/git/xiajiao-frontend.git" archive "$revision" | tar -x -C "$release"
python3 "$state/runtime-build/pin-runtime-base.py" frontend "$release/Dockerfile.apk"

echo '正在构建 APK 专用前端镜像，现有网页端和 APK 均继续运行……'
docker build --build-arg VITE_API_ORIGIN= -f "$release/Dockerfile.apk" -t "$image" "$release" >/dev/null

candidate="xiajiao-apk-frontend-check-$stamp"
previous="xiajiao-apk-frontend-prev-$stamp"
candidate_created=0
previous_renamed=0
new_created=0
completed=0
finish() {
    rc=$?
    trap - EXIT
    if (( candidate_created == 1 )); then docker rm -f "$candidate" >/dev/null 2>&1 || true; fi
    if (( completed == 0 && previous_renamed == 1 )); then
        echo 'APK 前端发布未完成，正在恢复旧容器……'
        if (( new_created == 1 )); then docker rm -f xiajiao-apk-frontend >/dev/null 2>&1 || true; fi
        docker rename "$previous" xiajiao-apk-frontend || true
        docker update --restart=always xiajiao-apk-frontend >/dev/null 2>&1 || true
        docker start xiajiao-apk-frontend >/dev/null 2>&1 || true
    fi
    exit "$rc"
}
trap finish EXIT
trap 'exit 143' TERM
trap 'exit 130' INT

candidate_created=1
docker run -d --name "$candidate" --network xiajiao-network -p 127.0.0.1::80 \
    -e BACKEND_ORIGIN=http://backend:8080 "$image" >/dev/null
port=$(docker inspect "$candidate" --format '{{(index (index .NetworkSettings.Ports "80/tcp") 0).HostPort}}')
ready=0
for attempt in $(seq 1 30); do
    if verify_site "http://127.0.0.1:$port" 2>/dev/null; then ready=1; break; fi
    sleep 2
done
[[ "$ready" == 1 ]] || { echo '新 APK 前端镜像检查失败，APK 未切换。'; exit 1; }
docker rm -f "$candidate" >/dev/null
candidate_created=0

if docker inspect xiajiao-apk-frontend >/dev/null 2>&1; then
    docker stop --time=15 xiajiao-apk-frontend >/dev/null
    if ! docker rename xiajiao-apk-frontend "$previous"; then
        docker start xiajiao-apk-frontend >/dev/null || true
        exit 1
    fi
    previous_renamed=1
    docker update --restart=no "$previous" >/dev/null
fi
new_created=1
docker run -d --name xiajiao-apk-frontend --restart always --network xiajiao-network \
    -p 127.0.0.1:8082:80 -e BACKEND_ORIGIN=http://backend:8080 \
    --log-opt max-size=10m --log-opt max-file=3 "$image" >/dev/null
ready=0
for attempt in $(seq 1 30); do
    if verify_site http://127.0.0.1:8082 2>/dev/null; then ready=1; break; fi
    sleep 2
done
[[ "$ready" == 1 ]] || { echo '切换后的 APK 前端检查未通过。'; exit 1; }

printf '%s\n' "$revision" > "$state/apk-deployed-revision"
printf 'revision=%s\nprevious_container=%s\nimage=%s\n' "$revision" "$previous" "$image" > "$state/apk-records/$stamp.txt"
printf '%s\n' "$release" > "$state/apk-source-release"
completed=1
cleanup_previous || echo 'APK 前端已发布成功，但旧容器清理失败，可稍后处理。'
echo "APK 前端发布成功：$revision（容器 xiajiao-apk-frontend，入口 /apk/）"
