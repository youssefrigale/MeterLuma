#!/bin/sh
# Publish a signed update to the additional provider list. See docs/release-process.md.
set -eu
cd "$(dirname "$0")/.."
list=src/additional/provider-list.json
key="${METERLUMA_PROVIDER_LIST_KEY:-$HOME/.tauri/meterluma-provider-list.key}"
url=https://downloads.meterluma.com/providers/list.json
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
trap 'exit 1' HUP INT TERM
resume=
case $# in
  0) ;;
  2) [ "$1" = --resume ] && [ -d "$2" ] || { echo "Use --resume with the saved publication directory." >&2; exit 2; }
     resume=$2 ;;
  *) echo "Usage: $0 [--resume publication-directory]" >&2; exit 2 ;;
esac

download() {
  status=$(curl --proto '=https' --fail --silent --show-error --max-time 30 --max-filesize "$3" \
    --output "$2" --write-out '%{http_code}' "$1?check=$(date +%s)-$$-$4")
  [ "$status" = 200 ] || { echo "Provider list download returned HTTP $status." >&2; exit 1; }
}
version_of() {
  node -e 'const { schema, version } = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
    if (schema !== 1 || !Number.isSafeInteger(version) || version < 1) throw Error("Invalid provider list version");
    console.log(version);' "$1"
}
rule_test() {
  if ! cargo test --manifest-path src-tauri/Cargo.toml --lib --quiet -- \
      "providers::additional::provider_list::tests::$1" --exact > "$work/test.log"; then
    cat "$work/test.log" >&2
    return 1
  fi
  # Cargo exits successfully when a filter selects zero tests.
  grep -Eq '^test result: ok\. 1 passed; 0 failed;' "$work/test.log" || { echo "Publisher check did not run: $1" >&2; return 1; }
}
verify() {
  METERLUMA_VERIFY_PROVIDER_LIST="$1" METERLUMA_VERIFY_PROVIDER_SIG="$2" rule_test signed_list_passes_publisher_checks
}

cp "$list" "$work/candidate.json"
version=$(version_of "$work/candidate.json")
download "$url" "$work/current.json" 262144 before
published=$(version_of "$work/current.json")
download "$url.sig" "$work/current.sig" 4096 before
put() {
  npx --yes wrangler@4.156.0 r2 object put "meterluma-downloads/providers/$1" --file "$2" \
    --content-type "$3" --cache-control "public, max-age=300" --remote
}
if [ -z "$resume" ]; then
  if [ "$version" -le "$published" ]; then
    echo "Set the version in $list above the published version $published first." >&2
    exit 1
  fi
  verify "$work/current.json" "$work/current.sig"
  rule_test the_published_list_source_passes_every_rule
  if [ -z "${TAURI_SIGNING_PRIVATE_KEY_PASSWORD:-}" ]; then
    TAURI_SIGNING_PRIVATE_KEY_PASSWORD=$(security find-generic-password -s "MeterLuma provider list signing key password" -w)
  fi
  TAURI_SIGNING_PRIVATE_KEY_PASSWORD="$TAURI_SIGNING_PRIVATE_KEY_PASSWORD" npx tauri signer sign -f "$key" "$work/candidate.json" >/dev/null
  verify "$work/candidate.json" "$work/candidate.json.sig"
  cmp "$list" "$work/candidate.json"
  cp "$work/candidate.json.sig" "$list.sig"
  # Save both verified pairs before either PUT. A retry can then prove exactly which bytes are missing.
  mkdir -p artifacts/local
  journal=$(mktemp -d "artifacts/local/provider-list-v$version.XXXXXX")
  cp "$work/current.json" "$work/current.sig" "$work/candidate.json" "$work/candidate.json.sig" "$journal/"
  echo "If interrupted, run scripts/publish-provider-list.sh --resume $journal" >&2
  put list.json.sig "$work/candidate.json.sig" "text/plain; charset=utf-8"
  put list.json "$work/candidate.json" application/json
else
  cmp "$resume/candidate.json" "$work/candidate.json"
  cmp "$resume/candidate.json.sig" "$list.sig"
  cp "$resume/candidate.json.sig" "$work/candidate.json.sig"
  verify "$work/candidate.json" "$work/candidate.json.sig"
  verify "$resume/current.json" "$resume/current.sig"
  [ "$version" -gt "$(version_of "$resume/current.json")" ] || { echo "Saved publication does not advance the version." >&2; exit 1; }
  if cmp -s "$work/current.json" "$work/candidate.json"; then
    cmp "$work/current.sig" "$work/candidate.json.sig"
  else
    cmp "$work/current.json" "$resume/current.json"
    if ! cmp -s "$work/current.sig" "$work/candidate.json.sig"; then
      cmp "$work/current.sig" "$resume/current.sig"
      put list.json.sig "$work/candidate.json.sig" "text/plain; charset=utf-8"
    fi
    put list.json "$work/candidate.json" application/json
  fi
fi
download "$url" "$work/published.json" 262144 after
download "$url.sig" "$work/published.sig" 4096 after
cmp "$work/candidate.json" "$work/published.json"
cmp "$work/candidate.json.sig" "$work/published.sig"
echo "Published and verified provider list version $version at $url"
