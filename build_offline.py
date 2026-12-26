"""Package the receiving desk as a standalone HTML file without remote assets."""

import base64
import hashlib
import html
import json
from pathlib import Path
import sys

WEB = Path(__file__).resolve().parent / "web"


def encode(data):
    return base64.b64encode(data).decode("ascii")


def digest(source):
    return "'sha256-" + encode(hashlib.sha256(source.encode()).digest()) + "'"


def package():
    def read(name):
        return (WEB / name).read_text(encoding="utf8")

    def data(name, media):
        return f"data:{media};base64," + encode((WEB / name).read_bytes())

    page = read("intake.html")
    core = read("core.mjs").replace("export ", "")
    intake = read("intake.mjs").replace("export ", "")
    coverage = read("coverage.mjs").replace("export ", "")
    intake = coverage + "\n" + "\n".join(line for line in intake.splitlines() if not line.startswith("import "))
    ui = read("receiving.mjs")
    ui = "\n".join(line for line in ui.splitlines() if not line.startswith("import "))
    sample = read("sample.json").strip()
    fetch = "(await (await fetch('sample.json')).json()).sales"
    if fetch not in ui:
        raise RuntimeError("Check the sample loader before packaging")
    ui = ui.replace(fetch, f"({sample}).sales")
    ui = ui.replace("await (await fetch('cross-catalog.csv')).text()", json.dumps(read("cross-catalog.csv")))
    ui = read("catalog.mjs").replace("export ", "") + "\n" + ui
    js = ("'use strict';\nconst parseCSV=(()=>{\n" + core + "\nreturn parseCSV})()\n"
          + intake + "\n" + ui)
    css = read("intake.css").replace("ibm-plex-sans.woff2", data("ibm-plex-sans.woff2", "font/woff2"))
    if "</script" in js.lower() or "</style" in css.lower() or "fetch(" in js:
        raise RuntimeError("Unsafe HTML boundary or external fetch")
    csp = f"default-src 'none'; img-src data:; font-src data:; script-src {digest(js)}; style-src {digest(css)};"
    page = page.replace("default-src 'self';", csp)
    page = page.replace('<link rel="stylesheet" href="intake.css">', f"<style>{css}</style>")
    page = page.replace('<script type="module" src="receiving.mjs"></script>', "")
    page = page.replace('src="aisle.jpg"', 'src="' + data("aisle.jpg", "image/jpeg") + '"')
    page = page.replace('href="./"', 'href="https://mustafa-elsherif.github.io/StockLoom/"')
    page = page.replace('href="shelf.html"', 'href="https://mustafa-elsherif.github.io/StockLoom/shelf.html"')
    for name in ["example.csv", "coverage-weeks.csv", "cross-catalog.csv"]:
        page = page.replace(f'href="{name}" download', f'href="{data(name, "text/csv")}" download="{name}"')
    notices = (WEB.parent / "LICENSE").read_text() + "\n\n" + read("ibm-plex-sans-LICENSE.txt")
    licenses = '<details><summary>Code and typeface licenses</summary><div>' + html.escape(notices).replace("\n", "<br>") + '</div></details>'
    return page.replace("</body>", licenses + "<script>" + js + "</script></body>")


if __name__ == "__main__":
    target = Path(sys.argv[1]) if len(sys.argv)>1 else Path("StockLoom-Receiving.html")
    with target.open("x", encoding="utf8", newline="\n") as f:
        f.write(package())
