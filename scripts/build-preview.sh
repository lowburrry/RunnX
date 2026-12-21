#!/usr/bin/env bash
# Builds a static web preview that works from any folder (relative paths).
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf dist
npx expo export --platform web
# Artifact hosting reserves names starting with "_", so serve the bundle from js/.
mkdir -p dist/js && mv dist/_expo/static/js/web/*.js dist/js/ && rm -rf dist/_expo
sed -i 's#"/_expo/static/js/web/#"./js/#g; s#href="/favicon.ico"#href="./favicon.ico"#' dist/index.html
# Pin relative URLs to the folder the page was opened from, so in-app navigation can't break them.
sed -i 's#<head>#<head><script>document.write("<base href=\\""+location.href.replace(/[?\#].*$/,"").replace(/[^/]*$/,"")+"\\">")</script>#' dist/index.html
find dist/js -name '*.js' -exec sed -i 's#"/assets/#"./assets/#g' {} +
sed -i 's#<title>RunnX</title>#<title>RunnX app preview</title><meta name="claude:search" content="A clickable phone-app preview of RunnX, a running habit and training plan app. Go through a friendly onboarding quiz, then explore today\x27s run, a weekly plan with guardrailed rescheduling, streaks, levels, leagues and a guided run recorder. Bright, chunky, game-like design in the style of habit-building and running coach apps.">#' dist/index.html
echo "Preview built in dist/"
