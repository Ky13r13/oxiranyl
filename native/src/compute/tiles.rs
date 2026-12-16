//! Group contributions by destination so each Metal thread owns its output.
use super::Result;

pub fn grouped(
    count: usize,
    entries: impl Iterator<Item = (usize, u32)> + Clone,
) -> Result<(Vec<u32>, Vec<u32>)> {
    let mut offsets = vec![0u32; count + 1];
    for (total, (key, _)) in entries.clone().enumerate() {
        if total >= 32 * 1024 * 1024 || key >= count {
            return Err("Contribution list out of bounds".into());
        }
        offsets[key + 1] += 1;
    }
    for k in 0..count {
        offsets[k + 1] += offsets[k];
    }
    let mut ids = vec![0; offsets[count] as usize];
    let mut cursor = offsets[..count].to_vec();
    for (key, id) in entries {
        ids[cursor[key] as usize] = id;
        cursor[key] += 1;
    }
    Ok((offsets, ids))
}

// A voxel reads only atoms whose support overlaps its 8³ tile.
// The clamped bounds deliberately include the boundary tile.
pub fn grid(atoms: &[[f32; 4]], n: u32, h: f32) -> Result<(Vec<u32>, Vec<u32>)> {
    super::validate_grid(atoms, n, h)?;
    let side = n.div_ceil(8);
    let entries = atoms.iter().enumerate().flat_map(|(id, &[x, y, z, r])| {
        let radius = 2. * r / h;
        let span = |c: f32| {
            let tile = |p: f32| ((p as u32) / 8).min(side - 1);
            tile(c - radius)..=tile(c + radius)
        };
        let (xs, ys) = (span(x), span(y));
        span(z).flat_map(move |k| {
            let xs = xs.clone();
            ys.clone().flat_map(move |j| {
                xs.clone()
                    .map(move |i| ((i + side * (j + side * k)) as usize, id as u32))
            })
        })
    });
    grouped(side.pow(3) as usize, entries)
}

#[test]
fn tile_coverage_and_order() {
    let a = [
        [7.9, 8.2, 8., 1.],
        [-0.3, 0., 2., 1.5],
        [16., 15., 14., 1.],
        [8., 8., 8., 0.2],
    ];
    let (offset, ids) = grid(&a, 17, 0.5).unwrap();
    assert_eq!(offset.len(), 28);
    for z in 0..17 {
        for y in 0..17 {
            for x in 0..17 {
                let k = x / 8 + 3 * (y / 8 + 3 * (z / 8));
                let found = &ids[offset[k] as usize..offset[k + 1] as usize];
                assert!(found.windows(2).all(|s| s[0] < s[1]));
                for (id, &[u, v, w, r]) in a.iter().enumerate() {
                    if (x as f32 - u).powi(2) + (y as f32 - v).powi(2) + (z as f32 - w).powi(2)
                        < (4. * r).powi(2)
                    {
                        assert!(found.contains(&(id as u32)));
                    }
                }
            }
        }
    }
    assert!(grid(&a, 0, 1.).is_err());
    assert!(grid(&a, 10, f32::NAN).is_err());
}
