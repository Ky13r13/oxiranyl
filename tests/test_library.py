"""Synthetic and explicitly opt-in live checks for Structure Library."""
import gzip
import hashlib
import io
import os
from pathlib import Path
import struct
import tempfile
import time
import unittest
from unittest.mock import patch
from urllib.error import URLError
from chemflow.library import maps, sources, store


def synthetic_map(order="<",mode=2):
    head=bytearray(1024)
    struct.pack_into(order+"10i6f3i",head,0,4,3,2,mode,1,0,0,4,3,2,8,9,8,90,90,90,1,2,3)
    head[208:216]=b"MAP "+(b"DA" if order=="<" else b"\x11\x11")+bytes(2)
    return bytes(head)+struct.pack(order+"24"+{0:"b",1:"h",2:"f",6:"H"}[mode],*range(24))


class MapTests(unittest.TestCase):
    def test_axis_sampling_spacing_and_values(self):
        for endian in "<>":
            for mode in (0,1,2,6):
                with self.subTest(endian=endian,mode=mode):
                    raw,stride=maps.preview(io.BytesIO(synthetic_map(endian,mode)),2)
                    self.assertEqual(stride,2)
                    self.assertEqual(struct.unpack_from("<4i",raw),(2,2,1,2))
                    self.assertEqual(struct.unpack_from("<3f",raw,40),(16,18,16))
                    self.assertEqual(struct.unpack_from("<3f",raw,196),(2,0,0))
                    self.assertEqual(struct.unpack_from("<4f",raw,1024),(0,2,8,10))

    def test_corrupt_and_oversized_maps(self):
        raw=synthetic_map()
        for corrupt in (raw[:-1],bytes(1024),struct.pack("<i",1000000)+raw[4:],
                        raw[:1024]+struct.pack("<f",float("nan"))+raw[1028:]):
            with self.assertRaises(ValueError):
                maps.preview(io.BytesIO(corrupt))

    def test_gzip_and_format(self):
        data=gzip.compress(synthetic_map())
        raw,n=store.view(io.BytesIO(data),"test.mrc.gz")
        self.assertEqual(n,1)
        self.assertEqual(len(raw),1024+24*4)
        for ext in ("pdb","cif","mmcif","pdbqt","mrc","map","sdf","mol","mol2","xyz"):
            self.assertEqual(store.suffix("a."+ext+".gz"),ext)
        with self.assertRaises(ValueError):
            store.suffix("bad.zip")


class Reply(io.BytesIO):
    def __init__(self,data,status=200,**headers):
        super().__init__(data)
        self.status=status
        self.headers={"ETag":'"fixture"',"Content-Length":str(len(data)),**headers}


class CatalogTests(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root=Path(tmp.name)
        self.lib=store.Library(self.root)
        self.meta=sources.item("Synthetic","T1","Example","Fixture","",
                               [sources.file("test.xyz","https://files.rcsb.org/download/test.xyz")])
        self.uid=self.lib.record(self.meta)

    def finish(self):
        until=time.monotonic()+4
        while self.lib.working and time.monotonic()<until:
            time.sleep(0.01)
        self.assertFalse(self.lib.working)
        return self.lib.jobs()[0]

    def test_record_merge_and_restart(self):
        self.lib.edit(self.uid,dict(notes="test",favorite=True,tags="fixture",collection="Pilot"))
        self.assertEqual(self.uid,self.lib.record(dict(self.meta,title="Updated")))
        self.lib.prefs(dict(cards="true",storage=str(self.root)))
        again=store.Library(self.root)
        self.assertEqual(again.prefs()["cards"],"true")
        row,=again.saved()
        self.assertEqual((row["title"],row["notes"],row["favorite"]),("Updated","test",True))
        self.assertEqual(row["collection"],"Pilot")

    def test_untitled_chemdraw_mol_preserves_original(self):
        sample=(Path(__file__).resolve().parents[1]/"examples/synthetic.mol").read_text()
        raw=sample.replace("Synthetic\n  ChemFlow","\n  ChemDraw          2D").replace("\n","\r\n").encode()
        record=self.lib.import_file(io.BytesIO(raw),"Untitled.MOL",len(raw))
        path,name=self.lib.original(record["id"],hashlib.sha256(raw).hexdigest())
        self.assertEqual(name,"Untitled.MOL")
        self.assertEqual(path.read_bytes(),raw)
        with path.open("rb") as stream:
            self.assertEqual(store.view(stream,name),(raw,1))

    def test_appearance_is_shared_with_native_window(self):
        self.assertEqual(self.lib.prefs()["appearance"],"system")
        self.lib.prefs({"appearance":"dark"})
        self.assertEqual(store.Library(self.root).prefs()["appearance"],"dark")
        setting=self.root/"appearance.txt"
        setting.write_text("light")
        self.assertEqual(self.lib.prefs()["appearance"],"light")
        with self.assertRaises(ValueError):
            self.lib.prefs({"appearance":"other"})
        self.assertEqual(setting.read_text(),"light")

    def test_duplicate_and_tamper(self):
        data=b"1\nExample\nC 0 1 2\n"
        a,b=[self.lib.import_file(io.BytesIO(data),n,len(data)) for n in ("a.xyz","b.xyz")]
        self.assertEqual(a["id"],b["id"])
        self.assertEqual(len(list(self.lib.location().iterdir())),1)
        sha=hashlib.sha256(data).hexdigest()
        p,_=self.lib.original(a["id"],sha)
        self.assertEqual(p.read_bytes(),data)
        p.write_bytes(b"damaged")
        with self.assertRaisesRegex(ValueError,"integrity|verification"):
            self.lib.original(a["id"],sha)

    def test_download_interruption_and_resume(self):
        part=Reply(b"abc",**{"Content-Length":"6"})
        rest=Reply(b"def",206,**{"Content-Range":"bytes 3-5/6"})
        with patch.object(sources,"connect",side_effect=[part,rest]) as fetch:
            jid=self.lib.enqueue(self.uid,0)
            self.assertEqual(self.finish()["state"],"Failed")
            self.lib.control(jid,True)
            self.assertEqual(self.finish()["state"],"Complete")
            self.assertEqual(fetch.call_args.args[1]["Range"],"bytes=3-")
        self.assertEqual(self.lib.details(self.uid)["local"][0]["sha"],hashlib.sha256(b"abcdef").hexdigest())

    def test_cancellation_and_network_failure(self):
        with patch.object(self.lib,"start"):
            jid=self.lib.enqueue(self.uid,0)
            self.lib.control(jid)
            self.assertEqual(self.finish()["state"],"Cancelled")
        with patch.object(sources,"connect",side_effect=URLError("offline")):
            self.lib.control(jid,True)
            self.assertEqual(self.finish()["state"],"Failed")
        self.assertFalse(self.lib.saved())

    def test_provider_integrity_failure(self):
        self.meta["files"][0]["checksum"]="md5:"+"0"*32
        self.lib.record(self.meta)
        with patch.object(sources,"connect",return_value=Reply(b"wrong")):
            self.lib.enqueue(self.uid,0)
            self.assertIn("checksum",self.finish()["detail"])
        self.assertFalse(self.lib.saved())

    def test_import_stream_bounds(self):
        class Stream(io.BytesIO):
            def read(self,n):
                if n>store.CHUNK:
                    raise AssertionError("Unbounded read")
                return super().read(n)
        size=store.CHUNK*12+1
        record=self.lib.import_file(Stream(bytes(size)),"test.xyz",size)
        self.assertEqual(record["local"][0]["bytes"],size)
        with self.assertRaises(ValueError):
            self.lib.import_file(Stream(b"x"),"short.xyz",2)
        with self.assertRaises(ValueError):
            self.lib.import_file(Stream(b"x"),"../escape.xyz",1)
        with patch.object(store.shutil,"disk_usage") as disk:
            disk.return_value.free=0
            with self.assertRaisesRegex(ValueError,"disk space"):
                self.lib.import_file(Stream(b"x"),"test.xyz",1)

    def test_cached_search_without_network(self):
        with patch.object(sources,"search",return_value=[self.meta]) as search:
            self.lib.discover("RCSB","fixture",1)
            result=store.Library(self.root).discover("RCSB","fixture",1,True)
            self.assertEqual(result["rows"][0]["id"],self.uid)
            self.assertEqual(search.call_count,1)
            with self.assertRaisesRegex(ValueError,"cached"):
                self.lib.discover("RCSB","missing",1,True)

    def test_invalid_identifiers(self):
        for source,query in [("RCSB","PDB:X"),("EMDB","EMD-xxx"),("AlphaFold","nope")]:
            with self.assertRaises(ValueError):
                sources.search(source,query)

    def test_provenance(self):
        with patch.object(sources,"get",return_value=[dict(entryId="AF-P12345-F1",latestVersion=6,
            cifUrl="https://alphafold.ebi.ac.uk/files/example.cif")]):
            result=sources.alphafold("P12345",1)[0]
            self.assertEqual(result["kind"],"Computational prediction")
        with patch.object(sources,"get",return_value={"hits":{"hits":[{"metadata":{"title":"Synthetic"},
               "files":[{"links":{"self":"https://zenodo.org/api/records/1/files/example.pdbqt/content"},
                          "key":"example.pdbqt"}],"id":1}]}}):
            self.assertEqual(sources.zenodo("test",1)[0]["files"][0]["name"],"example.pdbqt")


@unittest.skipUnless(os.environ.get("OXIRANYL_PUBLIC_TESTS")=="1","requires public API opt-in")
class PublicTests(unittest.TestCase):
    def test_provider_metadata(self):
        for source,query,accession in [("RCSB","4HHB","4HHB"),("EMDB","EMD-1001","EMD-1001"),
                ("AlphaFold","P69905","AF-P69905-F1"),("PubChem","aspirin","2244"),
                ("Zenodo","protein",None)]:
            with self.subTest(source=source):
                row=sources.search(source,query)[0]
                self.assertEqual(row["source"],source)
                self.assertTrue(row["title"] and row["accession"])
                if accession:
                    self.assertEqual(row["accession"],accession)
                if source=="RCSB":
                    self.assertAlmostEqual(row["resolution"],1.74)
                    self.assertFalse(any(f["name"].endswith("pdbqt") for f in row["files"]))
                if source=="EMDB":
                    self.assertEqual(row["resolution"],40)
                    self.assertEqual(row["files"][0]["name"],"emd_1001.map.gz")
