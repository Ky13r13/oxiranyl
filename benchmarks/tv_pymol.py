"""Display only. Load the native frame and independent CP-17 poses without a fit."""
from pathlib import Path
import json
import sys
from pymol import cmd
from .compare_pymol import matches, check, PUBLIC, digest, version


def show(folder, raw):
    report = json.loads((folder/"parent.json").read_text())
    check(report["sha256"] == digest(PUBLIC/"8p0t.cif.gz"), "8P0T changed")
    parent = report["variants"]["parent"]
    cmd.set("cif_use_auth",0)
    cmd.load(str(PUBLIC/"8p0t.cif.gz"),"Tv20S")
    cmd.create("Bound_8P0T","Tv20S and chain DA and resn X5C and present")
    cmd.remove("Tv20S and resn X5C")
    check(cmd.count_atoms("Bound_8P0T")==57,"Wrong X5C copy")
    cmd.bg_color("white")
    for name,value in dict(orthoscopic=1,stick_radius=.19,depth_cue=0,scene_buttons=1,
                           cartoon_fancy_helices=1,ray_shadows=0,antialias=2,
                           ambient=.53,specular=.27,opaque_background=1).items():
        cmd.set(name,value)
    cmd.color("gray85","Tv20S")
    cmd.color("lightblue","Tv20S and chain L")
    cmd.color("palecyan","Tv20S and chain M")
    cmd.set_color("orchid",[.79,.16,.52])
    cmd.set_color("amber",[.97,.53,.045])
    cmd.color("orchid","Bound_8P0T")
    cmd.set("stick_radius",.145,"Bound_8P0T")
    cmd.hide("everything")
    poses = []
    errors = []
    for run in parent["runs"]:
        seed = run["seed"]
        name = "CP17_"+str(seed)
        poses.append(name)
        cmd.load(str(folder/f"seed{seed}.mol"),name)
        cmd.load(str(raw/f"parent-{seed}.pdbqt"),"original")
        expected = list(zip(parent["atoms"],run["xyz"],strict=True))
        errors.extend(matches(cmd.get_model(obj,1).atom,expected) for obj in [name,"original and not hydro"])
        cmd.delete("original")
        cmd.color("amber",name)
        cmd.color("red",name+" and elem O")
        cmd.color("marine",name+" and elem N")
        cmd.hide("everything",name)
    best = poses[0]
    region = "(Bound_8P0T or "+best+")"
    cmd.select("Pocket","byres ((Tv20S and polymer.protein and present) within 4 of "+region+")")
    cmd.deselect()
    cmd.show("cartoon","Tv20S and polymer.protein")
    cmd.show("spheres",region)
    cmd.set("sphere_scale",.66,region)
    cmd.orient("Tv20S")
    cmd.zoom("Tv20S",3)
    cmd.scene("Tv20S","store")
    cmd.hide("everything")
    around = "byres ((Tv20S and polymer.protein) within 10 of "+region+")"
    cmd.show("cartoon",around)
    cmd.set("cartoon_transparency",.72)
    cmd.orient(region)
    cmd.turn("x",18)
    cmd.zoom(region,3)
    cmd.show("sticks","Pocket")
    cmd.set("stick_radius",.085,"Pocket")
    cmd.show("sticks",region)
    cmd.scene("Pocket","store")
    cmd.hide("sticks","Pocket")
    cmd.hide("cartoon","Tv20S")
    cmd.show("cartoon",around)
    cmd.scene("Overlay","store")
    cmd.hide("sticks",best)
    cmd.scene("Experimental","store")
    for name in poses:
        cmd.show("sticks",name)
        cmd.scene(name,"store")
        cmd.hide("sticks",name)
    cmd.scene("Overlay","recall",animate=0)
    cmd.save(str(folder/"Tv20S-CP17.pse"))
    cmd.png(str(folder/"Overlay.png"),width=1500,height=960,ray=1,quiet=1)
    cmd.reinitialize()
    cmd.load(str(folder/"Tv20S-CP17.pse"))
    check(cmd.count_atoms("visible and "+best)==50,"leader visibility")
    check(cmd.count_atoms("visible and Bound_8P0T")==57,"reference visibility")
    print(cmd.get_scene_list(),max(errors))
    (folder/"check.json").write_text(json.dumps({"version":version("pymol-open-source"),
        "scenes":cmd.get_scene_list(),"max_coordinate_error":max(errors),"leader":best}))


if __name__=="__main__":
    show(Path(sys.argv[1]).resolve(),Path(sys.argv[2]).resolve())
