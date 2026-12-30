three.bundle.js: three.js 0.188.0 (r188), MIT, licence in three.LICENSE.txt.
A plain script that sets the global THREE to the classes char_rig.js and bldg_rig.js use (three.entry.js).
536 KB, 137 KB gzipped. Needs WebGL2 (iOS 15+). Loading it without a DOM is safe.

Made with esbuild 0.28.2, in a folder outside this repo:
  npm init -y && npm i three@0.188.0 esbuild@0.28.2
  cp <repo>/src/vendor/three.entry.js entry.js
  npx esbuild entry.js --bundle --minify --format=iife --global-name=THREE --target=es2020 --legal-comments=inline --outfile=<repo>/src/vendor/three.bundle.js
