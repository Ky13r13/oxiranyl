# Open from the pinned Oxiranyl public-v1 directory. Only the public Tv20S model.
set cif_use_auth, 0
load 8p0t.cif.gz, Tv20S
hide everything
bg_color white
set orthoscopic, 1
set cartoon_fancy_helices, 1
set stick_radius, 0.17
set depth_cue, 0
set scene_buttons, 1
show cartoon, Tv20S and polymer.protein
color gray80, Tv20S
color marine, Tv20S and chain L+Z
color teal, Tv20S and chain I+W
select CP17, Tv20S and resn X5C
show spheres, CP17
color orange, CP17
color red, CP17 and elem O
color blue, CP17 and elem N
set sphere_scale, 0.69, CP17
deselect
orient Tv20S
zoom Tv20S, 3
scene Overview, store
select site5, byres ((Tv20S and polymer.protein and present) within 4 of (CP17 and chain DA))
select site2, byres ((Tv20S and polymer.protein and present) within 4 of (CP17 and chain CA))
deselect
hide everything
show cartoon, byres ((Tv20S and polymer.protein) within 10 of (CP17 and chain CA))
set cartoon_transparency, 0.62
show sticks, site2 or (CP17 and chain CA)
color lightblue, site2 and elem C
color red, site2 and elem O
color blue, site2 and elem N
set stick_radius, 0.11, site2
set stick_radius, 0.23, CP17
orient CP17 and chain CA
zoom CP17 and chain CA, 5
scene Beta2, store
hide everything
show cartoon, byres ((Tv20S and polymer.protein) within 10 of (CP17 and chain DA))
show sticks, site5 or (CP17 and chain DA)
color lightblue, site5 and elem C
color red, site5 and elem O
color blue, site5 and elem N
set stick_radius, 0.11, site5
orient CP17 and chain DA
zoom CP17 and chain DA, 5
scene Beta5, store
scene Overview, recall, 0
deselect
