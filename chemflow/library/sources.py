"""Public metadata adapters. No local file, job, or collection data leaves the library."""
import concurrent.futures as futures
import html
import json
import re
import ssl
import threading
import time
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlencode, urlparse
from urllib.request import HTTPRedirectHandler, HTTPSHandler, Request, build_opener

try:
    import truststore
except ImportError:
    TLS = ssl.create_default_context()
else:
    TLS = truststore.SSLContext(ssl.PROTOCOL_TLS_CLIENT)

HOSTS = {"data.rcsb.org", "search.rcsb.org", "files.rcsb.org", "cdn.rcsb.org",
         "www.ebi.ac.uk", "ftp.ebi.ac.uk", "zenodo.org", "pubchem.ncbi.nlm.nih.gov",
         "alphafold.ebi.ac.uk", "www.alphafold.ebi.ac.uk"}
PAGE = 6
PDB = re.compile(r"(?:[0-9][A-Z0-9]{3}|PDB_[A-Z0-9]{8})", re.I)
EMD = re.compile(r"EMD[-_ ]?(\d{4,7})", re.I)
UNIPROT = re.compile(r"(?:[OPQ]\d[A-Z0-9]{3}\d|[A-NR-Z]\d(?:[A-Z][A-Z0-9]{2}\d){1,2})(?:-\d+)?", re.I)
lock = threading.Lock()
next_call = {}


def check_url(url):
    p = urlparse(url)
    if p.scheme != "https" or p.netloc not in HOSTS:
        raise ValueError("Unsupported repository host.")
    return url


class Redirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return super().redirect_request(req, fp, code, msg, headers, check_url(newurl))


def connect(url, headers=None):
    host = urlparse(check_url(url)).netloc
    for attempt in range(3):
        with lock:
            when = max(time.monotonic(), next_call.get(host, 0))
            next_call[host] = when + 0.28
        time.sleep(max(0, when-time.monotonic()))
        try:
            req = Request(url, headers={"User-Agent":"Oxiranyl/0.3 (+https://github.com/Snifim/oxiranyl)",
                                        "Accept-Encoding":"identity", **(headers or {})})
            return build_opener(Redirect(), HTTPSHandler(context=TLS)).open(req, timeout=25)
        except HTTPError as e:
            if e.code not in (429, 500, 502, 503, 504) or attempt == 2:
                raise
            wait = e.headers.get("Retry-After", "")
            if wait.isdigit() and int(wait) > 60:
                raise
            time.sleep(int(wait) if wait.isdigit() else 2**attempt)
        except (URLError, TimeoutError):
            if attempt == 2:
                raise
            time.sleep(2**attempt)


def get(url):
    try:
        with connect(url) as r:
            if r.status == 204:
                return {}
            raw = r.read(16*1024**2+1)
            if len(raw) > 16*1024**2:
                raise ValueError("Metadata response too large. Refine the query.")
            return json.loads(raw)
    except HTTPError as e:
        if e.code == 404:
            return {}
        raise


def nested(obj, name):
    if isinstance(obj, dict):
        if name in obj:
            yield obj[name]
        for child in obj.values():
            yield from nested(child, name)
    elif isinstance(obj, list):
        for child in obj:
            yield from nested(child, name)


def val(x):
    return x.get("valueOf_") if isinstance(x, dict) else x


def number(x):
    try:
        return float(val(x))
    except (ValueError, TypeError):
        return None


def item(source, accession, title, kind, link, files, **meta):
    return dict(source=source, accession=str(accession), title=title or str(accession),
                kind=kind, link=link, files=files, **meta)


def file(name, url, **extra):
    return dict(name=name, url=check_url(url), **extra)


def pdb_entry(a):
    base = "https://data.rcsb.org/rest/v1/core/"
    x = get(base+"entry/"+a)
    if not x:
        return None
    info, ids = x["rcsb_entry_info"], x["rcsb_entry_container_identifiers"]
    citation = x.get("rcsb_primary_citation", {})
    release = x["rcsb_accession_info"]
    org = []
    for entity in ids.get("polymer_entity_ids", [])[:4]:
        e = get(base+"polymer_entity/"+a+"/"+entity)
        org.extend(row["ncbi_scientific_name"] for row in e.get("rcsb_entity_source_organism", [])
                   if row.get("ncbi_scientific_name"))
    files = [file(a+"."+ext, "https://files.rcsb.org/download/"+a+"."+ext) for ext in ("cif","cif.gz")]
    if len(a)==4 and info.get("deposited_atom_count",100000) < 100000 and info.get("deposited_polymer_entity_instance_count",63) <= 62:
        files.append(file(a+".pdb","https://files.rcsb.org/download/"+a+".pdb",conditional=True))
    code = ("pdb_0000"+a if len(a)==4 else a).lower()
    return item("RCSB", a, x["struct"]["title"], "Experimental atomic model",
        "https://www.rcsb.org/structure/"+a, files,
        method=", ".join(y["method"] for y in x.get("exptl",[])),
        resolution=(info.get("resolution_combined") or [None])[0],
        organism=", ".join(dict.fromkeys(org)), mass=info.get("molecular_weight"),
        date=release["initial_release_date"][:10], version=release.get("revision_date","")[:10],
        authors=", ".join(y["name"] for y in x.get("audit_author",[])),
        publication=citation.get("title"), doi=citation.get("pdbx_database_id_DOI"),
        emdb=ids.get("emdb_ids",[]), thumbnail=f"https://cdn.rcsb.org/images/structures/pdb/{code}_assembly-1.jpeg")


def rcsb(q, page):
    if PDB.fullmatch(q) and not q.isdigit():
        ids = [q.upper()] if page==1 else []
    else:
        query = {"query":{"type":"terminal","service":"full_text","parameters":{"value":q}},
                 "return_type":"entry","request_options":{"paginate":{"start":(page-1)*PAGE,"rows":PAGE},
                 "results_content_type":["experimental"]}}
        x = get("https://search.rcsb.org/rcsbsearch/v2/query?"+urlencode({"json":json.dumps(query)}))
        ids = [row["identifier"] for row in x.get("result_set",[])]
    with futures.ThreadPoolExecutor(3) as pool:
        return list(filter(None,pool.map(pdb_entry,ids)))


def em_entry(x):
    a = x["emdb_id"]
    ad = x["admin"]
    refs = x.get("crossreferences",{})
    cite = refs.get("citation_list",{}).get("primary_citation",{}).get("citation_type",{})
    doi = next((r["valueOf_"].removeprefix("doi:") for r in cite.get("external_references",[])
                if r.get("type_")=="DOI"), None)
    methods = x.get("structure_determination_list",{})
    res = next((number(v) for v in nested(methods,"resolution") if number(v)),None)
    org = [val(o) for o in nested(x.get("sample"),"organism") if isinstance(val(o),str)]
    name = val(x.get("map",{}).get("file"))
    files = []
    if name and re.fullmatch(r"emd_\d+\.map\.gz", name):
        files.append(file(name,f"https://ftp.ebi.ac.uk/pub/databases/emdb/structures/{a}/map/{name}"))
    return item("EMDB",a,ad.get("title"),"Experimental density map",
        "https://www.ebi.ac.uk/emdb/"+a,files, resolution=res,
        method="Electron microscopy · "+str(next(nested(methods,"method"),"")),
        date=ad["key_dates"].get("map_release","")[:10], version=ad["key_dates"].get("update","")[:10],
        organism=", ".join(dict.fromkeys(org)), authors=", ".join(val(p) for p in ad.get("authors_list",{}).get("author",[])),
        publication=val(cite.get("title")), doi=doi, emdb=[a], related=list(nested(refs,"pdb_id")))


def emdb(q,page):
    base = "https://www.ebi.ac.uk/emdb/api/"
    if m := EMD.fullmatch(q):
        x = get(base+"entry/EMD-"+m[1]) if page==1 else None
        return [em_entry(x)] if x else []
    rows = get(base+"search/"+quote(q,safe="")+f"?rows={PAGE}&page={page}")
    return [em_entry(x) for x in rows]


def zenodo(q,page):
    data = get("https://zenodo.org/api/records?"+urlencode(dict(q=q,size=PAGE,page=page)))
    result = []
    for x in data.get("hits",{}).get("hits",[]):
        m = x["metadata"]
        files = [file(f["key"],f["links"]["self"],size=f.get("size"),checksum=f.get("checksum"))
                 for f in x.get("files",[]) if f.get("links",{}).get("self") and
                 re.search(r"\.(?:pdb|cif|mmcif|pdbqt|map|mrc|sdf|mol|mol2|xyz)(?:\.gz)?$|\.gz$", f["key"], re.I)]
        result.append(item("Zenodo",x["id"],m.get("title"),"Published dataset",
            "https://zenodo.org/records/"+str(x["id"]),files, date=m.get("publication_date"),
            doi=x.get("doi"), version=m.get("version") or x.get("modified"),
            authors=", ".join(a.get("name","") for a in m.get("creators",[])),
            abstract=html.unescape(re.sub("<[^>]*>","",m.get("description","")))[:6000]))
    return result


def pubchem(q,page):
    if page!=1:
        return []
    base="https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/"
    key = "cid/" if q.isdigit() else "name/"
    result=[]
    for x in get(base+key+quote(q,safe="")+"/property/Title,MolecularWeight/JSON").get("PropertyTable",{}).get("Properties",[]):
        a=str(x["CID"])
        result.append(item("PubChem",a,x.get("Title"),"Compound record · 2D coordinates",
            "https://pubchem.ncbi.nlm.nih.gov/compound/"+a,
            [file(a+".sdf",base+"cid/"+a+"/SDF?record_type=2d")],mass=float(x["MolecularWeight"])/1000,
            thumbnail=base+"cid/"+a+"/PNG"))
    return result


def alphafold(q,page):
    if page!=1:
        return []
    key = re.sub(r"^AF-(.+)-F\d+$",r"\1",q.upper())
    if not UNIPROT.fullmatch(key):
        raise ValueError("Enter a UniProt accession, for example P69905.")
    return [item("AlphaFold",x["entryId"],x.get("uniprotDescription"),"Computational prediction",
        "https://alphafold.ebi.ac.uk/entry/"+x["entryId"],
        [file(x["entryId"]+"."+ext,x[ext+"Url"]) for ext in ["cif","pdb"] if x.get(ext+"Url")],
        method="Predicted structure",organism=x.get("organismScientificName"),
        date=x.get("modelCreatedDate","")[:10],version=x.get("latestVersion"),
        related=[key]) for x in get("https://alphafold.ebi.ac.uk/api/prediction/"+key)]


ADAPTERS={"RCSB":rcsb,"EMDB":emdb,"Zenodo":zenodo,"PubChem":pubchem,"AlphaFold":alphafold}


def search(source, q, page=1):
    q = q.strip()
    if not q or len(q)>180 or not 1<=page<=1000:
        raise ValueError("Enter a search term of 1–180 characters and a valid page.")
    if re.match(r"(?i)^emd[-_ ]",q) and not EMD.fullmatch(q):
        raise ValueError("Expected an EMDB accession such as EMD-1001.")
    if q.upper().startswith("PDB:"):
        q=q[4:].strip()
        if not PDB.fullmatch(q):
            raise ValueError("Invalid PDB accession.")
    return ADAPTERS[source](q,page)
