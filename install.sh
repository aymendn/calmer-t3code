#!/bin/sh
# Installs or updates Calmer in ~/.calmer/app:
#   curl -fsSL https://raw.githubusercontent.com/aymendn/calmer-t3code/main/install.sh | sh
set -eu

fail() { echo "Calmer was not installed: $1" >&2; exit 1; }

# Everything is in a function so a partly downloaded script does nothing.
main() {
  releases="https://github.com/aymendn/calmer-t3code/releases"
  home="$HOME/.calmer"
  app="$home/app"
  command -v curl >/dev/null || fail "curl is missing."
  command -v unzip >/dev/null || fail "unzip is missing."

  # The latest release redirects to its tag: v<T3 Code version>, plus -2, -3… for later updates.
  latest=$(curl -fsSLI -o /dev/null -w '%{url_effective}' "$releases/latest") || fail "could not reach GitHub."
  tag=${latest##*/}
  case "$tag" in v[0-9]*) ;; *) fail "could not find the latest release." ;; esac
  version=${tag#v}
  needs=$(echo "$version" | sed -E 's/(nightly\.[0-9]+\.[0-9]+)-[0-9]+$/\1/')

  if [ -f "$app/index.html" ] && [ "$(cat "$home/version" 2>/dev/null)" = "$version" ]; then
    echo "Calmer is already up to date ($version)."
  else
    mkdir -p "$home"
    temp=$(mktemp -d "$home/download.XXXXXX")
    trap 'rm -rf "$temp"' EXIT
    trap 'exit 1' HUP INT TERM
    echo "Downloading Calmer $version (about 80 MB)…"
    curl -fL --progress-bar -o "$temp/calmer.zip" "$releases/download/$tag/calmer-$version.zip" || fail "the download failed."
    unzip -q "$temp/calmer.zip" -d "$temp" || fail "the download is damaged. Try again."
    [ -f "$temp/calmer/index.html" ] || fail "the release has no calmer folder."
    # The old copy stays in place until the new one is ready.
    if [ -e "$app" ]; then mv "$app" "$temp/old"; fi
    if ! mv "$temp/calmer" "$app"; then
      if [ -e "$temp/old" ]; then mv "$temp/old" "$app"; fi
      fail "could not write to $app."
    fi
    echo "$version" > "$home/version"
    echo "Installed Calmer $version."
  fi

  if [ "$(uname)" = Darwin ]; then
    for plist in "/Applications/T3 Code (Nightly).app/Contents/Info.plist" "$HOME/Applications/T3 Code (Nightly).app/Contents/Info.plist"; do
      [ -f "$plist" ] || continue
      installed=$(defaults read "$plist" CFBundleShortVersionString 2>/dev/null) || continue
      if [ "$installed" != "$needs" ]; then
        echo
        echo "Warning: this Calmer was made for T3 Code Nightly $needs."
        echo "You have $installed, so some things may not work correctly."
      fi
      break
    done
  fi

  # T3 Code remembers the real path, without symlinks.
  path=$(cd "$app" && pwd -P)
  copied=""
  if [ -t 1 ] && command -v pbcopy >/dev/null && printf %s "$path" | pbcopy; then copied=" (copied)"; fi
  echo
  echo "Paste this into T3 Code, under View > Use Custom Frontend…$copied:"
  echo
  echo "  $path"
  echo
  echo "Then choose Trust and Use. If you already did this, T3 Code reloads by itself."
}

main
