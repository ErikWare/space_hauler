#!/usr/bin/env python3
"""Draw the models of nodes.js with headless Chrome and save them as sprites: python3 tools/node_art/make_nodes.py [part of a name]
CHROME names the browser when it is not Google Chrome. Every picture keeps its size, with a 5 px margin, so its foot stays put."""
import base64
import io
import json
import os
import re
import subprocess
import sys
import tempfile

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
CHROME = os.environ.get("CHROME", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
code = ""
for p in ("src/vendor/three.bundle.js", "src/game/char_rig.js", "src/game/bldg_rig.js", "tools/node_art/nodes.js"):
    with open(os.path.join(ROOT, p)) as f:
        code += "<script>" + f.read() + "</script>\n"
only = json.dumps(sys.argv[1] if len(sys.argv) > 1 else "")
code += "<pre id=out></pre><script>document.getElementById('out').textContent = '@@' + JSON.stringify(NODES.filter(n => n.id.includes(%s)).map(n => ({ ...n, png: n.png() }))) + '@@'</script>" % only
with tempfile.TemporaryDirectory() as tmp:
    page = os.path.join(tmp, "nodes.html")
    with open(page, "w") as f:
        f.write("<!DOCTYPE html><meta charset=utf-8>" + code)
    dom = subprocess.run([CHROME, "--headless", "--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--user-data-dir=" + tmp + "/p", "--virtual-time-budget=60000", "--dump-dom", "file://" + page], capture_output=True, text=True, timeout=300).stdout
for n in json.loads(re.search(r"<pre id=\"out\">@@(.*?)@@", dom, re.S).group(1)):
    im = Image.open(io.BytesIO(base64.b64decode(n["png"].split(",")[1]))).convert("RGBA")
    im = im.crop(im.getchannel("A").point(lambda a: 255 * (a > 40)).getbbox())
    w, h = n["w"] - 10, n["h"] - 10
    out = Image.new("RGBA", (n["w"], n["h"]))
    out.paste(im.resize((w, h), Image.LANCZOS), (5, 5))
    out.save(os.path.join(ROOT, "sprites", n["id"] + ".png"), optimize=True)
    print(n["id"], "model %.2f, picture %.2f wide to high" % (im.width / im.height, w / h))
