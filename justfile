# Install dependencies (run once, or when package.json changes)
setup:
  npm ci

# Install dependencies only when node_modules is missing
[private]
deps:
  @[ -d node_modules ] || npm ci

build: deps clean
  hugo --minify

# Run all linters (prettier, eslint, stylelint)
lint: deps
  npx prettier --check .
  npx eslint assets/js/dark-mode.js assets/js/prism.js assets/js/menu.js assets/js/edge-art.js
  npx stylelint "assets/css/src/*.css"

clean:
  rm -rf public/

server: deps
  hugo server --buildDrafts --bind 0.0.0.0
