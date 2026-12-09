import json, os, sys, urllib.request, urllib.error, glob

API = "https://api.doctorinphysics.com/v1"
H = {"App-Platform":"web","App-Version":"2.0.0","Accept":"application/json",
     "Referer":"https://www.doctorinphysics.com/","Origin":"https://www.doctorinphysics.com",
     "User-Agent":"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131 Safari/537.36"}

def find_vault(name_part):
    for d in glob.glob("/home/sandbox/.vault/*"):
        if name_part in os.path.basename(d):
            return d
    return None

def read(d, key):
    p = os.path.join(d, key)
    return open(p).read().strip() if os.path.exists(p) else None

def req(path, data=None, token=None, method=None):
    url = path if path.startswith("http") else API + path
    body = json.dumps(data).encode() if data is not None else None
    r = urllib.request.Request(url, data=body, method=method or ("POST" if body else "GET"))
    for k,v in H.items(): r.add_header(k,v)
    if body: r.add_header("Content-Type","application/json")
    if token: r.add_header("Authorization","Bearer "+token)
    try:
        with urllib.request.urlopen(r, timeout=40) as resp:
            return resp.status, json.loads(resp.read().decode())
    except urllib.error.HTTPError as e:
        try: return e.code, json.loads(e.read().decode())
        except Exception: return e.code, {"raw":"error"}

def main():
    d = find_vault("doctor-in-physics")
    if not d: print("NO_VAULT_ENTRY"); return
    phone = read(d,"username"); pw = read(d,"password")
    if not phone or not pw: print("VAULT_INCOMPLETE", os.listdir(d)); return
    st, res = req("/login", {"phone":phone,"password":pw})
    print("login", st)
    tok = res.get("token") if isinstance(res,dict) else None
    if not tok:
        print("LOGIN_FAIL", json.dumps(res)[:300]); return
    open("/tmp/dp/.token","w").write(tok)
    for name, path in [("home","/home"),("mycourses","/my-courses"),("courses1","/courses?page=1"),("courses2","/courses?page=2"),("qbank","/questions-bank/directories")]:
        st, res = req(path, token=tok)
        print(name, st, (len(json.dumps(res))))
        json.dump(res, open("/tmp/dpdata/%s.json"%name,"w"), ensure_ascii=False)

main()
