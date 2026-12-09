import json, os, sys, subprocess, base64, io
from PIL import Image

DPI=130; Q=68

def render(pdf, slug, outdir):
    os.makedirs(outdir, exist_ok=True)
    tmp = "/tmp/rp/"+slug
    os.makedirs(tmp, exist_ok=True)
    subprocess.run(["pdftoppm","-r",str(DPI),"-png",pdf,os.path.join(tmp,"p")],check=True)
    pages = sorted(f for f in os.listdir(tmp) if f.endswith(".png"))
    size = 0
    for i, f in enumerate(pages, 1):
        out = os.path.join(outdir, "%s-p-%d.js" % (slug, i))
        if not os.path.exists(out):
            im = Image.open(os.path.join(tmp,f)).convert("RGB")
            buf = io.BytesIO(); im.save(buf,"WEBP",quality=Q,method=6)
            b64 = base64.b64encode(buf.getvalue()).decode()
            open(out,"w").write('window.DIP_PAGES=window.DIP_PAGES||{};window.DIP_PAGES[%s]="data:image/webp;base64,%s";\n' % (json.dumps("%s|%d"%(slug,i)), b64))
        size += os.path.getsize(out)
        os.remove(os.path.join(tmp,f))
    os.rmdir(tmp)
    print("  %s: %d pages, %d KB" % (slug, len(pages), size//1024), flush=True)
    return len(pages), size

def build(metapath, prefix, outdir, srcdir):
    c = json.load(open(metapath))
    units=[]; tot=0
    for lec in c['lectures']:
        ext = "https://www.doctorinphysics.com/lectures/%d" % lec['id']
        vids=[]; pdfs=[]; exams=[]
        for it in sorted(lec['items'], key=lambda x: x.get('order',0) or 0):
            if it['type']=='video':
                vids.append({"type":"video","id":"v%d"%it['item']['id'],"title":it['item']['name'],"ext":ext})
            elif it['type']=='exam':
                exams.append({"type":"exam","id":"x%s"%it['item']['exam_code'],"title":it['item']['name'],"count":it['item'].get('questions_count',0),"ext":ext})
        for at in lec['attachments']:
            slug = "%s-a%d" % (prefix, at['id'])
            pdf = os.path.join(srcdir, slug+'.pdf')
            if not os.path.exists(pdf) or os.path.getsize(pdf) < at['size']*1000000*0.9:
                subprocess.run(["curl","-s","-o",pdf,"-m","300",at['url']],check=True)
            n, sz = render(pdf, slug, outdir); tot += sz
            pdfs.append({"type":"pdf","slug":slug,"name":at['name'],"kind":"notes","pages":n})
        items = vids + pdfs + exams
        for i,it in enumerate(items,1): it['o']=i
        units.append({"name":lec['name'],"items":items,"lectures":1})
    print("%s: %d lectures, %d KB total" % (c['name'], len(units), tot//1024), flush=True)
    return {"name": c['name'], "units": units}

if __name__=="__main__":
    meta, prefix = sys.argv[1], sys.argv[2]
    ch = build(meta, prefix, "/tmp/dp/assets/pdfs", "/tmp/pdfsrc")
    json.dump(ch, open("/tmp/build/%s.json"%prefix,"w"), ensure_ascii=False)
