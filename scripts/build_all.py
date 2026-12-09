import json, os, sys, subprocess, base64, io
from PIL import Image
DPI=130; Q=68
GROUPS = [
 ("الباب الأول — التيار الكهربي", [793,802,809,817,824,829,836,854,872,878,886,890,893,896,796]),
 ("الباب الثاني — الفيض المغناطيسي", [903,910,914,922,925,933,937,948,931]),
 ("الباب الثالث — عزم الإزدواج والأجهزة", [955,961,971,976]),
 ("الكورس التأسيسي (مجاني)", [780,782,786]),
]
OUT="/tmp/dp/assets/pdfs"; SRC="/tmp/pdfsrc"
def metas():
    d={}
    for p in ['m50','m70','m55','m56']:
        c=json.load(open('/tmp/meta/%s.txt'%p))
        for l in c['lectures']: d[l['id']]=l
    return d

def slug(lid, aid): return "l%d-a%d" % (lid, aid)

def mb(v):
    try: return float(str(v).split()[0])
    except Exception: return 0.0

def render(pdf, s):
    tmp="/tmp/rp/"+s; subprocess.run(["rm","-rf",tmp]); os.makedirs(tmp, exist_ok=True)
    subprocess.run(["pdftoppm","-scale-to-x","1500","-scale-to-y","-1","-jpeg","-jpegopt","quality=88",pdf,os.path.join(tmp,"p")],check=True)
    pages=sorted(f for f in os.listdir(tmp) if f.endswith(".jpg"))
    for i,f in enumerate(pages,1):
        out=os.path.join(OUT,"%s-p-%d.js"%(s,i))
        if not os.path.exists(out):
            im=Image.open(os.path.join(tmp,f)).convert("RGB")
            buf=io.BytesIO(); im.save(buf,"WEBP",quality=68,method=4)
            open(out,"w").write('window.DIP_PAGES=window.DIP_PAGES||{};window.DIP_PAGES[%s]="data:image/webp;base64,%s";\n'%(json.dumps("%s|%d"%(s,i)), base64.b64encode(buf.getvalue()).decode()))
        os.remove(os.path.join(tmp,f))
    os.rmdir(tmp); return len(pages)

def do_render(ids):
    M=metas(); done=0
    for lid in ids:
        for at in M[lid]['attachments']:
            s=slug(lid, at['id']); pdf=os.path.join(SRC, s+'.pdf')
            marker=os.path.join(OUT, s+'.done')
            if os.path.exists(marker): continue
            if not os.path.exists(pdf) or os.path.getsize(pdf) < mb(at['size'])*1000000*0.85:
                subprocess.run(["curl","-s","-o",pdf,"-m","200",at['url']],check=True)
            n=render(pdf, s); open(marker,"w").write(str(n)); done+=1
            print("  %s -> %d pages (%d KB)"%(s,n,os.path.getsize(pdf)//1024), flush=True)
    print("rendered %d pdfs"%done)

def build():
    M=metas(); chapters=[]
    for name, ids in GROUPS:
        units=[]
        for lid in ids:
            l=M[lid]; ext="https://www.doctorinphysics.com/lectures/%d"%lid
            vids=[]; pdfs=[]; exams=[]
            for it in sorted(l['items'], key=lambda x: x.get('order',0) or 0):
                if it['type']=='video': vids.append({"type":"video","id":"v%d"%it['item']['id'],"title":it['item']['name'],"ext":ext})
                elif it['type']=='exam': exams.append({"type":"exam","id":"x%s"%it['item']['exam_code'],"title":it['item']['name'],"count":it['item'].get('questions_count',0),"ext":ext})
            for at in l['attachments']:
                s=slug(lid, at['id']); mk=os.path.join(OUT, s+'.done')
                if not os.path.exists(mk): continue
                pdfs.append({"type":"pdf","slug":s,"name":at['name'],"kind":"notes","pages":int(open(mk).read() or 0)})
            items=vids+pdfs+exams
            for i,it in enumerate(items,1): it['o']=i
            units.append({"name":l['name'],"items":items,"lectures":1})
        chapters.append({"name":name,"units":units})
    data={"app":"الدكتور في الفيزياء","dedication":"","source":"","chapters":chapters}
    open('/tmp/dp/assets/data.js','w').write("window.DIP_DATA = "+json.dumps(data, ensure_ascii=False)+";\n")
    print("built:", sum(len(c['units']) for c in chapters),"lectures")

if __name__=="__main__":
    if sys.argv[1]=="render": do_render([int(x) for x in sys.argv[2:]])
    else: build()
