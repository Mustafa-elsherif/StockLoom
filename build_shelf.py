"""Package a self-contained stock-flow study with local, public assets."""
import html
import json
from pathlib import Path
import re
import sys
from build_offline import WEB, encode, digest


def package():
    def read(name):
        return (WEB / name).read_text(encoding="utf-8")

    def data(name, mime):
        return f"data:{mime};base64," + encode((WEB / name).read_bytes())

    page = read("shelf.html")
    modules = ["coverage", "intake", "stockflow", "shelf-report", "shelf"]
    scripts = []
    for name in modules:
        source = read(name + ".mjs")
        source = re.sub(r"^import .*$", "", source, flags=re.M)
        source = re.sub(r"^export (?=(?:function|const) )", "", source, flags=re.M)
        scripts.append(source)
    js = "'use strict';\n" + "\n".join(scripts)
    for name in ["sample.json", "other-catalogs.json"]:
        expression = "await (await fetch('" + name + "')).json()"
        if js.count(expression) != 1:
            raise RuntimeError("Unexpected data loader")
        js = js.replace(expression, json.dumps(json.loads(read(name)), separators=(",", ":")))
    css = read("shelf.css").replace("ibm-plex-sans.woff2", data("ibm-plex-sans.woff2", "font/woff2"))
    if "</script" in js.lower() or "</style" in css.lower() or "fetch(" in js:
        raise RuntimeError("Unexpected network call or HTML boundary")
    policy = f"default-src 'none'; img-src data:; font-src data:; script-src {digest(js)}; style-src {digest(css)};"
    page = page.replace("default-src 'self';", policy)
    page = page.replace('<link rel="stylesheet" href="shelf.css">', f"<style>{css}</style>")
    page = page.replace('<script type="module" src="shelf.mjs"></script>', "")
    page = page.replace('src="shelves.jpg"', 'src="' + data("shelves.jpg", "image/jpeg") + '"')
    page = page.replace('href="./"', 'href="https://mustafa-elsherif.github.io/StockLoom/"')
    notices = (WEB.parent / "LICENSE").read_text() + "\n\n" + read("ibm-plex-sans-LICENSE.txt")
    credits = '<details><summary>Code and typeface licenses</summary><div>' + html.escape(notices).replace("\n", "<br>") + '</div></details>'
    return page.replace("</main></body>", credits + "</main><script>" + js + "</script></body>")


if __name__ == "__main__":
    path = Path(sys.argv[1]) if len(sys.argv)>1 else Path("StockLoom-Shelf.html")
    content = package()
    with path.open("x", encoding="utf-8", newline="\n") as f:
        f.write(content)
