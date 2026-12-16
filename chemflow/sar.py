"""Retrospective endpoint audit and fixed, group-validated public panel model."""
from collections import Counter
import csv
from hashlib import sha256
from io import StringIO
import json
import math
from pathlib import Path
from statistics import median

ROOT = Path(__file__).resolve().parents[1]
SEED = 1701
UNITS = {"M": 1., "mM": 1e-3, "uM": 1e-6, "µM": 1e-6, "nM": 1e-9, "pM": 1e-12}
COLUMNS = ("id,smiles,series,source,license,protocol,target,endpoint,time_h,unit,value,sd,relation,"
           "countertarget,counter_unit,counter_value,counter_sd,split,replicates").split(",")


def check(ok, message):
    if not ok:
        raise ValueError(message)


def molar(value, unit):
    v = float(value) * UNITS.get(unit, 0)
    check(math.isfinite(v) and v > 0, "Expected a positive concentration with supported units.")
    return v


def negative_log(v, unit, relation="="):
    check(relation in ("=", ">", "<"), "Unsupported concentration qualifier.")
    return {"=": "=", ">": "<", "<": ">"}[relation], -math.log10(molar(v, unit))


def pair(target, unit, counter, other):
    return molar(counter, other) / molar(target, unit)


def reference():
    """Rebuild the licensed extraction. No structures inferred from identifiers."""
    path = ROOT / "benchmarks/sar-observations.json"
    raw = path.read_bytes()
    src = json.loads(raw)
    pairs, host = [], []
    names = {"38":"Carmaphycin B", "18":"Marizomib", "43":"Bortezomib"}
    for tag, tv, human, reported in src["panel"]:
        ratio = pair(tv[0], "nM", human[0], "nM") if tv and human else None
        pairs.append(dict(id=tag, name=names.get(tag,"Compound "+tag), tv=tv, human=human,
                          source="M25", published=reported,
                          pIC50=negative_log(tv[0], "nM")[1] if tv else None, ratio=ratio,
                          logRatio=math.log10(ratio) if ratio else None,
                          agrees=abs(ratio-float(reported)) <= .01 if ratio else None))
    for name, rel, value, *sd in src["tox"]:
        host.append(dict(name=name, source="V26", relation=rel, value=value,
                         sd=sd[0] if sd else None, control=name in ("CQ","ART")))
    for group in (pairs, host):
        check(len({r["name"] for r in group}) == len(group), "Duplicate source row.")
    counts = [sum(r["tv"] is not None for r in pairs),sum(r["ratio"] is not None for r in pairs),
              sum(r["relation"] == "=" and not r["control"] for r in host)]
    return dict(version=src["version"],date=src["date"],sources=src["sources"],
                inputSHA256=sha256(raw).hexdigest(),protocolSHA256=sha256((ROOT/"docs/sar-protocol.md").read_bytes()).hexdigest(),
                panel=pairs,host=host,columns=COLUMNS,seed=SEED,matched=sum(r["agrees"] is True for r in pairs),
                endpoints=[dict(endpoint=e,numeric=n,verifiedStructures=0,independentSeries=0,
                                status="Withheld",reason="Insufficient structures with verified stereochemistry and independent test series.",
                                predictions=[],baseline=None,metrics=None,split=None)
                           for e,n in zip(("Tv20S β5 IC50","Human / Tv β5","HEK293T CC50"),counts)])


def withheld(reason, **extra):
    return dict(status="Withheld",reason=reason,prediction=None,seed=SEED,**extra)


def evaluate(features, y, groups, test, query):
    """Only called after identity, group and assay checks. No tuning."""
    import numpy as np
    from scipy.stats import spearmanr
    rng = np.random.default_rng(SEED)
    x = np.vstack((features,query)).astype(float)
    product = x @ x.T
    size = np.diag(product)
    sim = product/np.maximum(size[:,None]+size-product,1)
    train = np.where(~test)[0]
    final = np.where(test)[0]
    n = len(y)
    dev = np.unique(groups[train])
    upper = np.triu((sim[:n,:n]>=.95)&(groups[:,None]!=groups),1)
    if upper.any():
        return withheld("Near-duplicate fingerprints cross groups. Review series assignments.")

    def weights(ref, dest):
        s = sim[np.ix_(dest,ref)]
        near = np.argsort(-s,axis=1,kind="stable")[:,:5]
        vals = np.take_along_axis(s,near,axis=1)
        w = np.zeros((len(dest),n))
        w[np.arange(len(dest))[:,None],ref[near]] = vals/np.maximum(vals.sum(axis=1,keepdims=True),1e-12)
        return w, vals[:,0]

    def metrics(ids, pred, baseline, nearest, half=None):
        valid = nearest>=.4
        result = dict(n=len(ids),groups=len(set(groups[ids])),abstention=float(1-valid.mean()))
        idx = ids[valid]
        if len(idx)<3:
            return result
        err = pred[valid]-y[idx]
        rho = spearmanr(pred[valid], y[idx]).statistic if np.ptp(pred[valid]) and np.ptp(y[idx]) else 0.
        result.update(mae=float(np.abs(err).mean()),rmse=float(np.sqrt((err**2).mean())),
                      medianMAE=float(np.abs(baseline[valid]-y[idx]).mean()),spearman=float(rho),
                      seriesMAE={str(g):float(np.abs(err[groups[idx]==g]).mean()) for g in sorted(set(groups[idx]))})
        if half is not None:
            result["intervalCoverage"]=float((np.abs(err)<=half).mean())
        blocks = [np.abs(err[groups[idx]==g]) for g in sorted(set(groups[idx]))]
        draws = [np.concatenate([blocks[j] for j in rng.integers(0,len(blocks),len(blocks))]).mean()
                 for _ in range(500)]
        result["mae95"] = np.percentile(draws,[2.5,97.5]).tolist()
        result["rows"] = [dict(index=int(k),observed=float(y[k]),nearest=float(s),
                               predicted=float(v) if s>=.4 else None,baseline=float(b))
                          for k,s,v,b in zip(ids,nearest,pred,baseline)]
        return result

    def passes(m):
        return (m["abstention"]<=.20000001 and m.get("mae",1)<=.50 and
                m["mae"]<m["medianMAE"]*.9 and m["spearman"]>0)

    w = np.zeros((n,n))
    baseline, nearest = np.zeros(n), np.zeros(n)
    for g in dev:
        fit, val = train[groups[train]!=g], train[groups[train]==g]
        w[val],nearest[val] = weights(fit,val)
        baseline[val] = np.median(y[fit])
    # Holdout labels do not enter development prediction or calibration.
    p = w[:,train] @ y[train]
    cv = metrics(train,p[train],baseline[train],nearest[train])
    valid = train[nearest[train]>=.4]
    if not passes(cv):
        return withheld("Grouped development accuracy or domain coverage failed.",development=cv)
    errors = np.abs(y[valid]-p[valid])
    half = float(np.quantile(errors,.9,method="higher"))
    cv["halfWidth"] = half
    W = w[np.ix_(valid,train)]
    null = np.array([rng.permutation(y[train]) for _ in range(99)])
    mask = np.searchsorted(train,valid)
    cv["permutationP"] = (1+int((np.abs(null@W.T-null[:,mask]).mean(axis=1)<=cv["mae"]).sum()))/100
    if cv["permutationP"]>.05 or half>1:
        return withheld("Permutation or interval width control failed.",development=cv)
    W, nearest = weights(train, final)
    hold = metrics(final,W[:,train]@y[train],np.full(len(final),np.median(y[train])),nearest,half)
    results = dict(development=cv,holdout=hold)
    if not passes(hold) or hold.get("intervalCoverage",0)<.80:
        return withheld("Independent-series holdout criteria failed.",**results)
    W, nearest = weights(train,[n])
    if nearest[0]<.4:
        return withheld("Query outside similarity domain.",**results)
    value = float(W[0,train]@y[train])
    return dict(status="Exploratory",prediction=value,nearest=float(nearest[0]),
                interval=[value-half,value+half],seed=SEED,**results)


def fit_panel(text, query):
    import numpy as np
    from rdkit import Chem
    from rdkit.Chem import rdFingerprintGenerator
    from rdkit.Chem.Scaffolds import MurckoScaffold
    from .lab import key_for
    reader = csv.DictReader(StringIO(text.lstrip("\ufeff")))
    check(reader.fieldnames==COLUMNS,"Use the column names and order from the SAR template.")
    rows=list(reader)
    check(0<len(rows)<=1500,"Use 1 to 1,500 rows in a single assay panel.")
    check(all(None not in r and None not in r.values() for r in rows),"Check CSV field counts.")
    records=[{k:v.strip() for k,v in r.items()} for r in rows]
    for r in records:
        r["source"]=r["source"].casefold()
    first=records[0]
    endpoint=first["endpoint"]
    check(endpoint in ("IC50","SI","CC50"),"Choose IC50, SI or CC50.")
    ids,parents,series,sources,scaffolds={},{},{},{},{}
    fp=rdFingerprintGenerator.GetMorganGenerator(radius=2,fpSize=2048)
    y,features,groups,split,noise=[],[],[],[],[]
    excluded=[]
    def identity(mol):
        check(mol is not None and 0<mol.GetNumAtoms()<=200 and key_for(mol) and
              any(a.GetAtomicNum()==6 for a in mol.GetAtoms()) and
              all(a.GetAtomicNum()>0 and not a.HasQuery() for a in mol.GetAtoms()),
              "Each structure must be a single neutral parent with verified stereochemistry.")
        for a in mol.GetAtoms():
            a.SetAtomMapNum(0)
        return Chem.MolToSmiles(mol,isomericSmiles=False)
    query_parent=identity(query)
    for i,r in enumerate(records,2):
        check(all(r[k] for k in ("source","license","protocol","target","series","id")) and
              all(r[k]==first[k] for k in ("endpoint","target","protocol","time_h","countertarget")),
              f"Row {i} has missing provenance or a different protocol.")
        check(r["license"] in ("CC BY 4.0","CC0") and r["source"].startswith("10.") and "/" in r["source"],
              f"Row {i} requires a publication DOI and CC BY 4.0 or CC0 license.")
        check(0<float(r["time_h"])<math.inf and r["split"] in ("development","holdout"),
              f"Check time or split at row {i}.")
        check(r["replicates"].isdigit() and int(r["replicates"])>=2,
              "Specify at least two independent replicates per record.")
        check(r["id"] not in ids, "Duplicate record identifier.")
        ids[r["id"]]=i
        check(r["relation"] in (">","<","="),"Unknown qualifier.")
        value=molar(r["value"],r["unit"])
        if r["relation"]!="=":
            excluded.append(r["id"])
            continue
        sd=molar(r["sd"],r["unit"])
        variance=(sd/value)**2
        if endpoint=="SI":
            check(r["target"].casefold()!=r["countertarget"].casefold() and r["countertarget"],"Name both distinct targets.")
            other=molar(r["counter_value"],r["counter_unit"])
            variance+=(molar(r["counter_sd"],r["counter_unit"])/other)**2
            y.append(math.log10(other/value))
        else:
            check(not any(r[k] for k in COLUMNS[13:17]),"Countertarget fields apply only to SI.")
            y.append(-math.log10(value))
        noise.append(math.sqrt(variance)/math.log(10))
        check(len(r["smiles"])<=4096 and len(r["smiles"].split())==1,
              f"Use one SMILES without extra text at row {i}.")
        mol=Chem.MolFromSmiles(r["smiles"])
        key=identity(mol)
        check(key not in parents,"Repeated parent or stereoisomer. Review duplicate labels.")
        parents[key]=i
        scaffold=MurckoScaffold.MurckoScaffoldSmiles(mol=mol,includeChirality=False)
        g,part=r["series"],r["split"]
        check(series.setdefault(g,part)==part and sources.setdefault(r["source"],part)==part,
              "Publication or chemical series crosses the holdout.")
        check(not scaffold or scaffolds.setdefault(scaffold,g)==g,"Shared scaffold crosses series. Merge groups first.")
        features.append(fp.GetFingerprintAsNumPy(mol))
        groups.append(g)
        split.append(part=="holdout")
    counts=Counter(split)
    summary=dict(endpoint=endpoint,target=first["target"],countertarget=first["countertarget"],
                 protocol=first["protocol"],time_h=first["time_h"],excluded=excluded,
                 rows=[{k:r[k] for k in ("id","source","license","series","split","replicates")} for r in records if r["id"] not in excluded],
                 method="Morgan radius 2, 2048 bits, 5 neighbors, Tanimoto weighting, v1",
                 counts=[counts[False],counts[True]],series=list(series.values()).count("development"),
                 testSeries=list(series.values()).count("holdout"),inputSHA256=sha256(text.encode()).hexdigest())
    summary["protocolVersion"]="v1"
    summary["developmentMedianSD"]=median(v for v,hold in zip(noise,split) if not hold) if counts[False] else None
    if query_parent in parents:
        result=withheld("Query parent occurs in the panel. Use a genuinely unseen query.")
    elif counts[False]<60 or counts[True]<20 or summary["series"]<6 or summary["testSeries"]<3:
        result=withheld("Need 60 development structures in 6 series and 20 holdout structures in 3 independent series.")
    elif summary["developmentMedianSD"]>.30:
        result=withheld("Development assay variability exceeds 0.30 log units.")
    else:
        result=evaluate(np.array(features),np.array(y),np.array(groups),np.array(split),fp.GetFingerprintAsNumPy(query))
    return {**summary,**result}


if __name__=="__main__":
    output=ROOT/"chemflow/web/sar-data.js"
    output.write_text("export const evidence="+json.dumps(reference(),ensure_ascii=False,separators=(",",":"))+";\n",
                      encoding="utf-8",newline="\n")
