import base64, io, os, subprocess, sys, tempfile
from PIL import Image

def render(pdf, slug, outdir, dpi=150, quality=72):
    os.makedirs(outdir, exist_ok=True)
    tmp = tempfile.mkdtemp()
    subprocess.run(["pdftoppm","-r",str(dpi),"-png",pdf,os.path.join(tmp,"p")],check=True)
    pages = sorted(f for f in os.listdir(tmp) if f.endswith(".png"))
    for i, f in enumerate(pages, 1):
        im = Image.open(os.path.join(tmp,f)).convert("RGB")
        buf = io.BytesIO()
        im.save(buf, "WEBP", quality=quality, method=6)
        b64 = base64.b64encode(buf.getvalue()).decode()
        js = 'window.DIP_PAGES=window.DIP_PAGES||{};window.DIP_PAGES[%s]="data:image/webp;base64,%s";\n' % (
            __import__("json").dumps("%s|%d" % (slug, i)), b64)
        open(os.path.join(outdir, "%s-p-%d.js" % (slug, i)), "w").write(js)
    print("%s: %d pages, %d KB" % (slug, len(pages), sum(os.path.getsize(os.path.join(outdir,f)) for f in os.listdir(outdir))//1024))
    return len(pages)

if __name__ == "__main__":
    render(sys.argv[1], sys.argv[2], sys.argv[3])
