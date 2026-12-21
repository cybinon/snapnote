#!/bin/sh
# Registers the Claude host with Chrome, Chromium and Brave for this user (Linux and macOS). Run once, and again if node or
# claude moves. Chrome starts hosts with a bare PATH, so run.sh is written with both paths spelled out.
set -e
cd "$(dirname "$0")"
DIR=$(pwd)
ID=lhlmenhmibbelikhbdhfkfpcfbmapmdp # fixed by "key" in ../extension/manifest.json
NODE=$(command -v node) || { echo "node not found"; exit 1; }
CLAUDE=$(command -v claude) || { echo "claude not found: install Claude Code first"; exit 1; }

cat > run.sh <<EOF
#!/bin/sh
SNAPNOTE_CLAUDE="$CLAUDE" exec "$NODE" "$DIR/claude-host.mjs"
EOF
chmod +x run.sh

MAC="$HOME/Library/Application Support"
for d in "$HOME/.config/google-chrome" "$HOME/.config/chromium" "$HOME/.config/BraveSoftware/Brave-Browser" \
  "$MAC/Google/Chrome" "$MAC/Chromium" "$MAC/BraveSoftware/Brave-Browser"; do
  [ -d "$d" ] || continue
  mkdir -p "$d/NativeMessagingHosts"
  cat > "$d/NativeMessagingHosts/mn.snapnote.claude.json" <<EOF
{
  "name": "mn.snapnote.claude",
  "description": "Snapnote: Claude writes a short note for each shot",
  "path": "$DIR/run.sh",
  "type": "stdio",
  "allowed_origins": ["chrome-extension://$ID/"]
}
EOF
  echo "registered: $d"
done

"$CLAUDE" auth status | grep -q '"loggedIn": true' || echo "Claude is not signed in yet: run  claude auth login"
