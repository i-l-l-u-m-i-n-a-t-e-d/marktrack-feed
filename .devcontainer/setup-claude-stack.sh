#!/usr/bin/env bash
# Darmowy zestaw narzędzi dla Claude Code. Bez kluczy API.
# Uruchamia go postCreateCommand po każdej przebudowie kontenera. Można go też
# uruchomić ręcznie, dowolnie wiele razy: bash .devcontainer/setup-claude-stack.sh
#
# Kroki są niezależne: błąd jednego nie zatrzymuje reszty. Na końcu jest
# podsumowanie, a kod wyjścia 1 oznacza, że coś się nie udało.
set -uo pipefail

# Świeży wolumen należy do roota. Bez tego nie działa logowanie ani instalacja pluginów.
mkdir -p "$HOME/.claude" && sudo chown -R "$(id -u):$(id -g)" "$HOME/.claude"

# Telemetrię każdego narzędzia wyłącza jego własny przełącznik. DO_NOT_TRACK i DISABLE_TELEMETRY
# nie mogą trafić tu ani do containerEnv: wyłączają też część funkcji Claude Code.
export CTX7_TELEMETRY_DISABLED=1 SEMGREP_SEND_METRICS=off
export CHROME_DEVTOOLS_MCP_NO_USAGE_STATISTICS=1 PONYTAIL_DEFAULT_MODE=off

REPO=$(git -C "$(dirname "${BASH_SOURCE[0]}")" rev-parse --show-toplevel 2>/dev/null || pwd)
CFG=${CLAUDE_CONFIG_DIR:-$HOME/.claude}
CLAUDE_JSON=${CLAUDE_CONFIG_DIR:-$HOME}/.claude.json
LOGS=$(mktemp -d)
trap 'rm -rf "$LOGS"' EXIT
FAILED=()
declare -A PIDS=()

have() { command -v "$1" >/dev/null 2>&1; }

# bg <nazwa> <funkcja>: uruchamia krok w tle. collect <nazwa>: czeka na niego i podaje wynik.
bg() { (set -e; "$2") >"$LOGS/$1" 2>&1 </dev/null & PIDS[$1]=$!; }
collect() {
  if wait "${PIDS[$1]}"; then
    echo "  ok    $1"
  else
    echo "  BŁĄD  $1"
    tail -n 25 "$LOGS/$1" | sed 's/^/          /'
    FAILED+=("$1")
  fi
  unset "PIDS[$1]"
}
collect_all() { local name; for name in "${!PIDS[@]}"; do collect "$name"; done; }

# --- Wykrywanie języków -----------------------------------------------------

# Bez `| grep -q`: przy pipefail i wielu plikach git ginie od SIGPIPE, a język znika z listy.
in_repo() { [ -n "$(git -C "$REPO" ls-files -co --exclude-standard -- "$@" 2>/dev/null | head -n 1)" ]; }
LANGS=()
in_repo '*.ts' '*.tsx' '*.js' '*.jsx' '*.mjs' '*.cjs' '*package.json' && LANGS+=(typescript)
in_repo '*.py' '*.pyi' '*pyproject.toml' '*requirements*.txt' && LANGS+=(python)
in_repo '*.go' '*go.mod' && LANGS+=(go)
in_repo '*.rs' '*Cargo.toml' && LANGS+=(rust)
((${#LANGS[@]})) || LANGS=(typescript python) # puste repo
has_lang() { [[ " ${LANGS[*]} " == *" $1 "* ]]; }

# --- Node (Context Mode wymaga >= 24.15) ------------------------------------

node_ok() { node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>24||(a===24&&b>=15)?0:1)' 2>/dev/null; }
if ! node_ok; then
  export NVM_DIR=${NVM_DIR:-/usr/local/share/nvm}
  # shellcheck disable=SC1091
  . "$NVM_DIR/nvm.sh" && nvm install 24 && nvm alias default 24 && nvm use 24
  node_ok || FAILED+=("node>=24.15")
fi

# --- Programy ---------------------------------------------------------------

apt_packages() {
  local p missing=()
  # python3-venv: bez niego security-guidance po cichu nie buduje środowiska do przeglądu commitów.
  for p in bubblewrap socat jq ripgrep python3-venv; do dpkg -s "$p" >/dev/null 2>&1 || missing+=("$p"); done
  ((${#missing[@]})) || return 0
  # Błąd jednego z cudzych repozytoriów w obrazie nie może zatrzymać instalacji.
  sudo apt-get update || true
  sudo DEBIAN_FRONTEND=noninteractive apt-get install -y "${missing[@]}"
}

latest_tag() { curl -fsSLI --retry 3 -o /dev/null -w '%{url_effective}' "https://github.com/$1/releases/latest" | sed 's#.*/##'; }

binaries() {
  local gl_arch df_arch tag ver tmp
  case "$(uname -m)" in
    x86_64) gl_arch=x64 df_arch=x86_64 ;;
    aarch64 | arm64) gl_arch=arm64 df_arch=aarch64 ;;
    *) echo "nieobsługiwana architektura: $(uname -m)"; return 1 ;;
  esac
  tmp=$(mktemp -d)

  tag=$(latest_tag gitleaks/gitleaks) ver=${tag#v}
  if [ "$(gitleaks version 2>/dev/null)" != "$ver" ]; then
    local tgz=gitleaks_${ver}_linux_${gl_arch}.tar.gz url=https://github.com/gitleaks/gitleaks/releases/download/$tag
    curl -fsSL --retry 3 -o "$tmp/$tgz" "$url/$tgz"
    curl -fsSL --retry 3 "$url/gitleaks_${ver}_checksums.txt" | grep " $tgz\$" | (cd "$tmp" && sha256sum -c -)
    tar -xzf "$tmp/$tgz" -C "$tmp" gitleaks
    sudo install -m 755 "$tmp/gitleaks" /usr/local/bin/gitleaks
  fi

  tag=$(latest_tag Wilfred/difftastic)
  if [[ "$(difft --version 2>/dev/null)" != *" $tag"* ]]; then
    curl -fsSL --retry 3 "https://github.com/Wilfred/difftastic/releases/download/$tag/difft-$tag-$df_arch-unknown-linux-gnu.tar.gz" | tar -xz -C "$tmp"
    sudo install -m 755 "$(find "$tmp" -type f -name difft)" /usr/local/bin/difft
  fi
  rm -rf "$tmp"
}

npm_packages() {
  local root pkgs=(@colbymchenry/codegraph @ast-grep/cli ctx7@latest agent-browser chrome-devtools-mcp@latest)
  # typescript@6: od wersji 7 pakiet nie zawiera tsserver.js, którego wymaga serwer LSP.
  has_lang typescript && pkgs+=(typescript-language-server typescript@6)
  has_lang python && pkgs+=(pyright)
  # Feature claude-code instaluje CLI jako root, więc aktualizacje kończyłyby się EACCES.
  root=$(npm root -g)
  [ ! -d "$root/@anthropic-ai" ] || sudo chown -R "$(id -u):$(id -g)" "$root/@anthropic-ai"
  # Sprawdza działanie, a nie samą obecność: npm 12 pomija skrypty i zostawia atrapę.
  claude --version >/dev/null 2>&1 || pkgs+=(@anthropic-ai/claude-code)
  npm install -g --no-fund --no-audit \
    --allow-scripts=@anthropic-ai/claude-code,agent-browser,@ast-grep/cli "${pkgs[@]}"
}

semgrep_cli() {
  have semgrep && return 0
  if have uv; then uv tool install semgrep
  elif have pipx; then pipx install semgrep
  else python3 -m pip install --user semgrep; fi
}

other_lsp() {
  if has_lang go; then go install golang.org/x/tools/gopls@latest; fi
  if has_lang rust; then rustup component add rust-analyzer; fi
}

# --- Przeglądarka -----------------------------------------------------------

browser() {
  local chrome
  agent-browser install --with-deps
  # Ten sam Chrome dla CLI chrome-devtools, które samo szuka tylko /opt/google/chrome.
  chrome=$(find "$HOME/.agent-browser/browsers" -type f -name chrome -perm -u+x | sort -V | tail -n 1)
  [ -n "$chrome" ]
  mkdir -p "$HOME/.config/cd4a"
  jq -n --arg chrome "$chrome" \
    '{executablePath: $chrome, headless: true, usageStatistics: false, performanceCrux: false}' \
    >"$HOME/.config/cd4a/config.json"
}

# --- Konfiguracja Claude Code -----------------------------------------------

marketplaces() {
  local m
  for m in anthropics/claude-plugins-official DietrichGebert/ponytail OthmanAdi/planning-with-files \
    mksglu/context-mode trailofbits/skills ast-grep/agent-skill; do
    claude plugin marketplace add "$m"
  done
}

plugins() {
  local p rc=0 list=(
    security-guidance@claude-plugins-official frontend-design@claude-plugins-official
    session-report@claude-plugins-official ponytail@ponytail
    planning-with-files@planning-with-files context-mode@context-mode
    differential-review@trailofbits static-analysis@trailofbits ast-grep@ast-grep-marketplace
  )
  has_lang typescript && list+=(typescript-lsp@claude-plugins-official)
  has_lang python && list+=(pyright-lsp@claude-plugins-official)
  has_lang go && list+=(gopls-lsp@claude-plugins-official)
  has_lang rust && list+=(rust-analyzer-lsp@claude-plugins-official)
  mkdir -p "$HOME/.config/ponytail"
  echo '{"defaultMode": "off"}' >"$HOME/.config/ponytail/config.json"
  for p in "${list[@]}"; do claude plugin install --scope user "$p" || rc=1; done
  return $rc
}

codegraph_setup() {
  codegraph telemetry off
  codegraph install --target=claude --yes
  local n
  n=$(git -C "$REPO" ls-files | grep -cE '\.(ts|tsx|js|jsx|mjs|cjs|py|go|rs|java|kt|rb|php|cs|c|cc|cpp|h|hpp|swift|scala|vue|svelte)$' || true)
  if ((n > 100)); then
    (cd "$REPO" && codegraph init --local-only --yes)
    grep -qxF '.codegraph/' "$REPO/.git/info/exclude" || echo '.codegraph/' >>"$REPO/.git/info/exclude"
  fi
}

deepwiki_mcp() {
  jq -e '.mcpServers.deepwiki' "$CLAUDE_JSON" >/dev/null 2>&1 ||
    claude mcp add --scope user --transport http deepwiki https://mcp.deepwiki.com/mcp
}

skills_setup() {
  # Instalator `skills` nie ma innego przełącznika telemetrii, więc działa tylko w tej funkcji.
  local -x DISABLE_TELEMETRY=1
  # --copy: prawdziwe pliki w trwałym wolumenie zamiast dowiązań do ~/.agents.
  npx -y skills add upstash/context7 --skill find-docs --agent claude-code -g --yes --copy ||
    npx -y skills add upstash/context7 --skill context7-cli --agent claude-code -g --yes --copy
  npx -y skills add vercel-labs/agent-browser --agent claude-code -g --yes --copy
  mkdir -p "$CFG/skills/chrome-devtools-cli"
  cp -R "$(npm root -g)/chrome-devtools-mcp/skills/chrome-devtools-cli/." "$CFG/skills/chrome-devtools-cli/"
}

impeccable_setup() {
  npx -y impeccable telemetry off
  npx -y impeccable install --providers=claude --scope=global --no-hooks -y
}

claude_note() {
  local f="$CFG/CLAUDE.md"
  grep -qF '<!-- claude-stack -->' "$f" 2>/dev/null && return 0
  cat >>"$f" <<'NOTE'

<!-- claude-stack -->
## Narzędzia w tym środowisku
- Wyszukiwanie strukturalne: zawsze `ast-grep`, nigdy `sg` (`/usr/bin/sg` to inne polecenie systemowe).
- Diff składniowy tylko jawnie: `GIT_EXTERNAL_DIFF=difft git diff`.
- Dokumentacja bibliotek: `ctx7`. Pytania o repozytoria GitHub: MCP `deepwiki`.
- Weryfikacja UI: `agent-browser`. Profilowanie i Lighthouse: `chrome-devtools` (telemetria wyłączona).
NOTE
}

guard_hook() {
  local hook="$CFG/hooks/guard-pretool.sh" s="$CFG/settings.json" tmp
  mkdir -p "$CFG/hooks"
  cat >"$hook" <<'GUARD'
#!/usr/bin/env bash
# Hook PreToolUse. Blokuje (kod wyjścia 2):
#   Edit|Write  zapis do .env, *.pem, id_rsa*
#   Bash        rm -rf /, wymuszony push na main/master, commit zawierający sekret
# Plik generuje .devcontainer/setup-claude-stack.sh, więc zmiany wprowadzaj tam.
command -v python3 >/dev/null || { echo "guard-pretool: brak python3" >&2; exit 2; }
exec python3 -I -S /dev/fd/3 3<<'PY'
import json, os, re, shutil, subprocess, sys, tempfile

SHELLS = {"bash", "sh", "zsh", "dash", "ksh"}
KEYWORDS = {"if", "then", "else", "elif", "while", "until", "do", "!", "{"}
WRAPPERS = {"sudo", "env", "command", "exec", "nohup", "time", "nice", "timeout", "xargs", "find"}
KNOWN = SHELLS | {"rm", "git", "cd", "pushd", "eval"}
PROTECTED = {"main", "master"}
HEREDOC = re.compile(r"<<-?[ \t]*(?:(['\"])(.+?)\1|\\?([\w.-]+))")
ANSI_C = re.compile(r"\$'((?:[^'\\]|\\.)*)'", re.S)
ASSIGN = re.compile(r"(\w+)=(.*)", re.S)
GIT_ENV = {"GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE"}
PUSH_DENIED = "wymuszony push na main/master i usuwanie tych gałęzi są zablokowane."


class Unreadable(Exception):
    """Polecenia nie da się jednoznacznie odczytać."""


def deny(msg):
    print("guard-pretool: " + msg, file=sys.stderr)
    sys.exit(2)


def parse(s, i=0, end=None):
    """Dzieli skrypt powłoki na polecenia (listy słów). Rozumie cudzysłowy, komentarze,
    heredoki i $(...). Podpowłokę otaczają znaczniki ["("] i [")"]."""
    cmds, words, heredocs = [], [], []
    w, skip = None, False  # w: słowo w budowie, skip: następne słowo to cel przekierowania

    def word():
        nonlocal w, skip
        if w is not None:
            if not skip:
                words.append(w)
            w, skip = None, False

    def flush():
        nonlocal skip
        word()
        skip = False
        if words:
            cmds.append(words[:])
            words.clear()

    def sub(j, stop):
        inner, j = parse(s, j, stop)
        cmds.extend([["("], *inner, [")"]])
        return j

    def arith(j):
        """Koniec $((...)) albo ((...)). Zero, gdy to jednak podpowłoka."""
        j, depth = j + (s[j] == "$"), 0
        for k in range(j, len(s)):
            depth += (s[k] == "(") - (s[k] == ")")
            if not depth:
                return k + 1 if s[k - 1] == ")" else 0
        return 0

    while i < len(s):
        c = s[i]
        if c == end:
            flush()
            return cmds, i + 1
        if c == "\\":
            if s[i + 1 : i + 2] != "\n":
                w = (w or "") + s[i + 1 : i + 2]
            i += 2
        elif c == "'":
            j = s.find("'", i + 1)
            if j < 0:
                raise Unreadable("niedomknięty cudzysłów")
            w, i = (w or "") + s[i + 1 : j], j + 1
        elif s.startswith("$'", i):
            if not (m := ANSI_C.match(s, i)):
                raise Unreadable("niedomknięty cudzysłów")
            try:
                w = (w or "") + m[1].encode("latin-1", "backslashreplace").decode("unicode_escape")
            except UnicodeDecodeError:
                w = (w or "") + m[1]
            i = m.end()
        elif c == '"':
            w, i = w or "", i + 1
            while i < len(s) and s[i] != '"':
                if s[i] == "\\":
                    w, i = w + s[i + 1 : i + 2], i + 2
                elif s.startswith("$((", i) and (j := arith(i)):
                    w, i = w + "$()", j
                elif s.startswith("$(", i):
                    w, i = w + "$()", sub(i + 2, ")")
                elif s[i] == "`":
                    w, i = w + "$()", sub(i + 1, "`")
                else:
                    w, i = w + s[i], i + 1
            if i >= len(s):
                raise Unreadable("niedomknięty cudzysłów")
            i += 1
        elif s.startswith(("$((", "(("), i) and (j := arith(i)):
            w, i = (w or "") + "$()", j
        elif s.startswith("$(", i):
            w, i = (w or "") + "$()", sub(i + 2, ")")
        elif c == "`":
            w, i = (w or "") + "$()", sub(i + 1, "`")
        elif c == "#" and w is None:
            j = s.find("\n", i)
            i = len(s) if j < 0 else j
        elif c == "<" and not s.startswith("<<<", i) and (m := HEREDOC.match(s, i)):
            word()
            heredocs.append((m[2] or m[3], not m[2] and "\\" not in m[0]))
            i = m.end()
        elif c == "\n":
            word()
            runs = bool(words) and os.path.basename(words[0]) in SHELLS
            flush()
            i += 1
            for delim, active in heredocs:
                m = re.compile(r"^[ \t]*" + re.escape(delim) + r"[ \t]*$", re.M).search(s, i)
                if not m:
                    raise Unreadable("heredok bez zakończenia")
                body = s[i : m.start()]
                if runs:
                    cmds.extend(parse(body)[0])
                elif active:  # znacznik bez cudzysłowu: powłoka wykona $(...) i `...` z treści
                    cmds.extend(parse('"' + re.sub(r'\\?"', "", body) + '"')[0][:-1])
                i = m.end()
            heredocs = []
        elif c in "<>" or s.startswith("&>", i):
            if w is not None and w.isdigit():
                w = None  # numer deskryptora, np. 2>
            word()
            while i < len(s) and s[i] in "<>&|":
                i += 1
            skip = True
        elif c == "(":
            flush()
            i = sub(i + 1, ")")
        elif c in ";&|)":
            flush()
            i += 1
        elif c in " \t\r":
            word()
            i += 1
        else:
            w, i = (w or "") + c, i + 1
    if end:
        raise Unreadable("niedomknięty nawias")
    flush()
    return cmds, i


def git(cwd, *args, env=None):
    r = subprocess.run(["git", "-C", cwd, *args], capture_output=True, stdin=subprocess.DEVNULL, env=env)
    return r.returncode, r.stdout


def git_text(cwd, *args):
    rc, out = git(cwd, *args)
    return out.decode(errors="replace").strip() if rc == 0 else ""


def expand(word, names):
    """Podstawia znane zmienne. Nieznane zostają w słowie jako $NAZWA."""
    return re.sub(r"\$(?:(\w+)|\{(\w+)\})",
                  lambda m: names.get(m[1] or m[2], os.environ.get(m[1] or m[2], m[0])), word)


def resolve(cwd, path):
    """Katalog po `cd path` albo None, gdy nie da się go ustalić przed uruchomieniem."""
    p = os.path.expanduser(path)
    if cwd is None and not os.path.isabs(p):
        return None
    p = os.path.join(cwd or "/", p)
    return p if os.path.isdir(p) else None


def check_rm(args, cwd):
    recursive = any(a == "--recursive" or re.match(r"-[a-zA-Z]*[rR]", a) for a in args)
    if recursive and any(os.path.normpath(os.path.join(cwd or "?", a)) in ("/", "//", "/*") for a in args):
        deny("rm -r na katalogu głównym jest zablokowane.")


def check_push(args, cwd, switched):
    force = everything = False
    pos, it = [], iter(args)
    for a in it:
        if a in ("-o", "--push-option", "--repo", "--receive-pack", "--exec"):
            next(it, None)
        elif a in ("--force", "--delete") or a.startswith("--force-with-lease") or re.fullmatch(r"-[a-zA-Z]*[fd][a-zA-Z]*", a):
            force = True  # usunięcie gałęzi traktujemy jak wymuszony push
        elif a == "--mirror":
            force = everything = True
        elif a in ("--all", "--branches"):
            everything = True
        elif not a.startswith("-"):
            pos.append(a)
    refs = [r.lstrip("+").split(":")[-1] for r in pos[1:] if force or r[:1] == "+" or r[:1] == ":" != r]
    if not refs and (pos[1:] or not force):
        return
    if everything or any("*" in r or not r for r in refs):
        deny(PUSH_DENIED)
    if not refs or {"HEAD", "@"} & set(refs):
        if cwd is None or switched:
            deny("nie da się ustalić, na którą gałąź trafi wymuszony push. Podaj ją wprost: git push --force origin NAZWA.")
        upstream = git_text(cwd, "rev-parse", "--abbrev-ref", "@{push}") if not refs else ""
        refs += [git_text(cwd, "symbolic-ref", "--short", "-q", "HEAD"), upstream.partition("/")[2]]
    for dst in refs:
        if re.sub(r"^(refs/)?heads/", "", dst) in PROTECTED:
            deny(PUSH_DENIED)
        if re.search(r"[${]", dst):
            deny(f"nie da się ustalić, na którą gałąź trafi wymuszony push ({dst}). Podaj jej nazwę wprost.")


def commit_paths(args):
    """Zwraca (czy -a, ścieżki podane w git commit)."""
    every, paths, it = False, [], iter(args)
    for a in it:
        if a == "--":
            paths += it
        elif a in ("--message", "--file", "--author", "--date", "--template", "--fixup", "--squash",
                   "--reuse-message", "--reedit-message", "--trailer", "--cleanup"):
            next(it, None)
        elif a == "--all":
            every = True
        elif re.match(r"-[a-zA-Z]", a):
            for k, ch in enumerate(a[1:], 2):
                every |= ch == "a"
                if ch in "mFCct":  # opcja z wartością: w tym samym albo następnym słowie
                    if not a[k:]:
                        next(it, None)
                    break
                if ch in "uS":
                    break
        elif not a.startswith("-"):
            paths.append(a)
    return every, paths


def scan_commit(args, cwd, adds, text):
    """Skanuje to, co naprawdę trafi do commita. `git add` z tego samego polecenia jeszcze się
    nie wykonał, więc jest odtwarzany na kopii indeksu w katalogu tymczasowym. Skan nie zobaczy
    tylko tego, co inny program z tego samego polecenia dopisze potem do istniejącego pliku.
    Fałszywy alarm wycisza .gitleaks.toml w repo albo komentarz gitleaks:allow w danej linii."""
    lines, origin, unsure = text.encode().split(b"\n"), {}, ""
    origin.update((n, "treść polecenia") for n in range(1, len(lines) + 1))
    top = git_text(cwd, "rev-parse", "--show-toplevel") if cwd else ""
    if not top:
        deny("nie da się ustalić repozytorium tego commita, więc nie mogę go przeskanować. "
             "Podaj ścieżkę wprost, a jeśli repo dopiero powstaje, zrób commit osobnym wywołaniem.")
    with tempfile.TemporaryDirectory() as tmp:
        index, objects = (
            os.path.join(cwd, git_text(cwd, "rev-parse", "--git-path", p)) for p in ("index", "objects")
        )
        env = dict(os.environ, GIT_INDEX_FILE=tmp + "/index", GIT_OBJECT_DIRECTORY=tmp + "/objects",
                   GIT_ALTERNATE_OBJECT_DIRECTORIES=os.path.realpath(objects))
        os.mkdir(tmp + "/objects")
        if os.path.exists(index):
            shutil.copy(index, tmp + "/index")
        every, paths = commit_paths(args)
        todo = [x for x in adds if not x[0] or git_text(x[0], "rev-parse", "--show-toplevel") == top]
        todo += [(top, ["-u"], False)] if every else []
        todo += [(cwd, ["--", *paths], any("$" in p for p in paths))] if paths else []
        interactive = {"-p", "--patch", "-i", "--interactive", "-e", "--edit"}
        for d, a, vague in todo:
            vague = vague or not d or bool(interactive & set(a))
            if not d or interactive & set(a) or git(d, "add", *a, env=env)[0]:
                git(top, "add", "-A", env=env)  # nie wiadomo, co dojdzie, więc skanuj wszystkie zmiany
                if not vague:
                    unsure = ("nie da się odtworzyć `git add " + " ".join(a)[:120] + "`. Jeśli plik powstaje "
                              "dopiero w tym poleceniu, zrób commit osobnym wywołaniem.")
        # --text: atrybut -diff ani bajt zerowy nie mogą ukryć treści. Bez zer czytelne jest też UTF-16.
        rc, diff = git(top, "diff", "--cached", "--text", "--no-ext-diff", "--no-textconv", "--no-color",
                       "--src-prefix=a/", "--dst-prefix=b/", "-U0", env=env)
        if rc:
            deny("nie udało się odczytać zmian do commita, więc nie mogę ich przeskanować.")
    name, hunk = "?", None
    for ln in diff.replace(b"\0", b"").split(b"\n"):
        if ln.startswith(b"diff --git "):
            hunk = None
        elif hunk is None and ln.startswith(b"+++ "):
            name = ln[4:].decode(errors="replace").strip('"').removeprefix("b/")
        elif m := re.match(rb"@@ -\S+ \+(\d+)", ln):
            hunk = int(m[1])
        elif hunk is not None and ln.startswith(b"+"):
            lines.append(ln[1:])
            origin[len(lines)] = f"{name}:{hunk}"
            hunk += 1
    if not shutil.which("gitleaks"):
        deny("brak gitleaks, więc commit jest zablokowany. Uruchom: bash .devcontainer/setup-claude-stack.sh")
    cmd = ["gitleaks", "stdin", "--no-banner", "--exit-code", "1", "--redact",
           "--log-level", "error", "--report-format", "json", "--report-path", "-"]
    if os.path.exists(top + "/.gitleaks.toml"):
        cmd += ["--config", top + "/.gitleaks.toml"]
    r = subprocess.run(cmd, input=b"\n".join(lines), capture_output=True)
    if r.returncode == 0:
        return deny(unsure) if unsure else None
    try:
        hits = sorted({f"{origin.get(f['StartLine'], '?')} ({f['RuleID']})" for f in json.loads(r.stdout)})
    except (ValueError, KeyError, TypeError):
        hits = []
    if hits:
        deny("commit zablokowany, wykryto sekret: " + ", ".join(hits[:10]) + ". Usuń go ze zmian.")
    deny("gitleaks nie zadziałał, więc commit jest zablokowany: " + r.stderr.decode(errors="replace")[-400:])


def check(cmds, cwd, text, st):
    """st to stan wspólny dla całego polecenia: zmienne, wcześniejsze `git add`, zmiana gałęzi.
    Zwraca katalog, w którym polecenie się kończy."""
    names, stack = st["names"], []

    def assign(words):
        names.update((m[1], expand(m[2], names)) for x in words if (m := ASSIGN.fullmatch(x)))

    def restore(saved):
        names.clear()
        names.update(saved)

    for words in cmds:
        if words == ["("]:
            stack.append((cwd, dict(names)))
            continue
        if words == [")"] and stack:
            cwd, saved = stack.pop()
            restore(saved)
            continue
        while words and (words[0] in KEYWORDS or ASSIGN.fullmatch(words[0])):
            assign(words[:1])
            words = words[1:]
        loose = False  # xargs i find dokładają argumenty, a env -C i sudo -D zmieniają katalog
        if words and os.path.basename(words[0]) in WRAPPERS | {"export"}:
            assign(words)
            k = next((k for k, x in enumerate(words) if os.path.basename(x) in KNOWN), len(words))
            loose = any(os.path.basename(x) in ("xargs", "find") or re.match("-C|-D|--chdir", x) for x in words[:k])
            words = words[k:]
        if not words:
            continue
        name, args = os.path.basename(words[0]), words[1:]
        if name in ("cd", "pushd", "popd"):
            to = next((a for a in args if a == "-" or not a.startswith("-")), "~" if name == "cd" else "")
            to = resolve(cwd, names["OLDPWD"] if to == "-" else expand(to, names)) if to else None
            names["OLDPWD"], cwd = cwd or "$OLDPWD", to
            names["PWD"] = cwd or "$PWD"
        elif name == "eval":
            cwd = check(parse(" ".join(args))[0], cwd, text, st)
        elif name in SHELLS:
            k = next((k for k, a in enumerate(args) if re.fullmatch(r"-[a-zA-Z]*c[a-zA-Z]*", a)), len(args))
            script = next((a for a in args[k + 1 :] if a[:1] not in ("-", "+")), "")
            saved = dict(names)
            check(parse(script)[0], cwd, text, st)
            restore(saved)
        elif name == "rm":
            check_rm([expand(a, names) for a in args], cwd)
        elif name == "git":
            vague = any("$" in a for a in args)
            args = [expand(a, names) for a in args]
            where = None if loose or GIT_ENV & names.keys() else cwd
            while args and args[0].startswith("-"):
                opt, eq, val = args.pop(0).partition("=")
                if not eq and args and opt in ("-C", "-c", "--git-dir", "--work-tree", "--namespace", "--config-env"):
                    val = args.pop(0)
                if opt == "-C":
                    where = resolve(where, val)
                elif opt in ("--git-dir", "--work-tree"):
                    where = None
            if args[:1] == ["push"]:
                check_push(args[1:], where, st["switched"])
            elif args[:1] in (["add"], ["stage"]):
                st["adds"].append((where, args[1:], vague))
            elif args[:1] == ["commit"]:
                scan_commit(args[1:], where, st["adds"], text)
            elif args[:1] in (["checkout"], ["switch"], ["symbolic-ref"]):
                st["switched"] = True
    return cwd


def main():
    event = json.load(sys.stdin)
    tool, data = event.get("tool_name"), event.get("tool_input") or {}
    if tool == "Bash":
        text = data.get("command") or ""
        try:
            cwd = event.get("cwd") or os.getcwd()
            names = {"PWD": cwd, "OLDPWD": "$OLDPWD"}  # zmienia je samo polecenie, więc nie z otoczenia
            check(parse(text)[0], cwd, text, {"names": names, "adds": [], "switched": False})
        except Unreadable as e:
            if re.search(r"\b(push|commit|rm)\b", text):
                deny(f"nie da się jednoznacznie odczytać polecenia ({e}). Rozdziel je na prostsze.")
        return
    if tool not in ("Edit", "Write"):
        return
    path = data.get("file_path") or ""
    for p in {path, os.path.realpath(path)}:  # także przez dowiązanie symboliczne
        base = os.path.basename(p).lower()
        if base in (".env.example", ".env.sample", ".env.template"):
            continue
        if base == ".env" or base.startswith((".env.", "id_rsa")) or base.endswith(".pem"):
            deny(f"zapis do {p} jest zablokowany (plik z sekretami).")


try:
    main()
except Exception as e:  # awaria strażnika ma blokować, a nie przepuszczać
    deny(f"błąd wewnętrzny ({type(e).__name__}: {e}).")
PY
GUARD
  chmod 755 "$hook"
  bash -n "$hook"

  [ -s "$s" ] || echo '{}' >"$s"
  jq empty "$s" # uszkodzonego pliku nie nadpisujemy
  tmp=$(mktemp "$s.XXXXXX")
  jq --arg cmd "bash \"$hook\"" '
    def guard($m): {matcher: $m, hooks: [{type: "command", command: $cmd, timeout: 60, onFailure: "block"}]};
    .hooks.PreToolUse = ([.hooks.PreToolUse[]?
        | .hooks |= map(select((.command // "") | contains("guard-pretool.sh") | not))
        | select(.hooks | length > 0)]
      + [guard("Edit|Write"), guard("Bash")])' "$s" >"$tmp"
  jq -e '.hooks.PreToolUse | length >= 2' "$tmp" >/dev/null
  if cmp -s <(jq -S . "$s") <(jq -S . "$tmp"); then
    rm -f "$tmp"
  else
    chmod --reference="$s" "$tmp"
    mv "$tmp" "$s"
  fi
}

# --- Przebieg ---------------------------------------------------------------

cd "$HOME" || exit 1 # npx i instalatory nie mogą niczego zapisać w repozytorium
echo "Języki: ${LANGS[*]}. Konfiguracja: $CFG"

echo "Programy:"
bg apt apt_packages
bg gitleaks+difft binaries
bg npm npm_packages
bg semgrep semgrep_cli
bg lsp-go-rust other_lsp
collect_all

echo "Konfiguracja:"
SETTINGS=$CFG/settings.json
[ ! -s "$SETTINGS" ] || cp -p "$SETTINGS" "$LOGS/settings.json"
bg przegladarka browser
bg skille skills_setup
# Poniższe zapisują te same pliki ustawień, więc idą po kolei.
for s in marketplaces plugins codegraph_setup deepwiki_mcp impeccable_setup guard_hook claude_note; do
  bg "$s" "$s"
  collect "$s"
done
collect_all
# Kopia ustawień sprzed zmian, tylko jeśli coś się zmieniło.
if [ -f "$LOGS/settings.json" ] && ! cmp -s "$LOGS/settings.json" "$SETTINGS"; then
  cp -p "$LOGS/settings.json" "$SETTINGS.bak-$(date +%Y%m%d-%H%M%S)"
fi

if ((${#FAILED[@]})); then
  echo "Nieudane kroki: ${FAILED[*]}"
  exit 1
fi
echo "Gotowe. W otwartej sesji Claude Code wpisz /reload-plugins --force albo otwórz nową."
