//! The compute worker owns the platform device. Rendering receives only geometry.
type Result<T> = std::result::Result<T, String>;
#[cfg(not(target_os = "macos"))]
mod cuda;
#[cfg(not(target_os = "macos"))]
pub use cuda::Cuda as Engine;
#[cfg(target_os = "macos")]
mod apple;
#[cfg(target_os = "macos")]
pub use apple::Metal as Engine;
#[cfg(any(target_os = "macos", test))]
mod tiles;
pub const BACKEND: &str = if cfg!(target_os = "macos") {
    "Metal"
} else {
    "CUDA"
};

fn validate_grid(a: &[[f32; 4]], n: u32, h: f32) -> Result<()> {
    if a.is_empty()
        || a.len() > 1_000_000
        || !(4..=256).contains(&n)
        || !(0.1..=8.).contains(&h)
        || a.iter().any(|v| {
            v.iter().any(|x| !x.is_finite() || x.abs() > 100000.) || !(0.1..=4.).contains(&v[3])
        })
    {
        return Err("Grid out of bounds".into());
    }

    Ok(())
}

impl Engine {
    pub fn verify(&self) -> Result<String> {
        let mut p = [[1., 2., 3., 0.5]; 257];
        p[0][3] = 0.;
        let mut v = [[0.; 4]; 257];
        self.advance(&mut p, &mut v, &[[2., 0., 0., 0.]; 257], 0.5)?;
        let x = self.solve(&fixture(), 32)?;
        let field = self.density(&[[2., 2., 2., 1.]], 5, 1.)?;
        if (x[0] - 1.).abs() > 1e-5
            || (x[1] - 2.).abs() > 1e-5
            || p[0][0] != 1.
            || p[256][0] != 1.25
            || v[256][0] != 0.5
            || field[62] != 1.
            || field[0] != 0.
        {
            return Err("GPU control failed".into());
        }
        Ok(format!(
            "{} · density, assembly, Jacobi and 257 particles passed",
            self.name
        ))
    }
}

pub struct Csr {
    pub rows: Vec<u32>,
    pub cols: Vec<u32>,
    pub slots: Vec<u32>,
    pub local: Vec<f32>,
    pub rhs: Vec<f32>,
}
impl Csr {
    fn validate(&self) -> Result<()> {
        let n = self.rhs.len();
        if n == 0
            || n >= u32::MAX as usize
            || self.cols.len() > u32::MAX as usize
            || self.slots.len() > u32::MAX as usize
            || self.rows.len() != n + 1
            || self.rows[0] != 0
            || self.rows[n] as usize != self.cols.len()
            || self.rows.windows(2).any(|r| r[0] >= r[1])
            || self.cols.iter().any(|&c| c as usize >= n)
            || self.slots.len() != self.local.len()
            || self.slots.iter().any(|&s| s as usize >= self.cols.len())
        {
            return Err("Invalid CSR pattern".into());
        }
        let mut values = vec![0f32; self.cols.len()];
        for (&s, &v) in self.slots.iter().zip(&self.local) {
            values[s as usize] += v
        }
        for i in 0..n {
            let (mut diag, mut rest) = (0., 0.);
            for j in self.rows[i] as usize..self.rows[i + 1] as usize {
                if self.cols[j] as usize == i {
                    diag += values[j]
                } else {
                    rest += values[j].abs()
                }
            }
            if !diag.is_finite() || !rest.is_finite() || diag.abs() <= rest {
                return Err("Expected strict diagonal dominance".into());
            }
        }
        Ok(())
    }
}
fn fixture() -> Csr {
    Csr {
        rows: vec![0, 2, 4],
        cols: vec![0, 1, 0, 1],
        slots: vec![0, 1, 2, 3, 0, 3],
        local: vec![1., -1., -1., 1., 2., 2.],
        rhs: vec![1., 5.],
    }
}
#[test]
fn reject_bad_slots() {
    let mut a = fixture();
    assert!(a.validate().is_ok());
    a.slots[0] = 4;
    assert!(a.validate().is_err());
}

#[test]
#[ignore = "requires a hardware compute device"]
fn gpu_sparse_and_particle_controls() {
    let gpu = Engine::new().unwrap();
    println!("{}", gpu.verify().unwrap());
    let n = 8192u32;
    let mut s = Csr {
        rows: vec![0],
        cols: vec![],
        slots: vec![],
        local: vec![],
        rhs: vec![],
    };
    for i in 0..n {
        for col in i.saturating_sub(1)..=(i + 1).min(n - 1) {
            let slot = s.cols.len() as u32;
            s.cols.push(col);
            s.slots.extend([slot, slot]);
            let half = if i == col { 2. } else { -0.5 };
            s.local.extend([half, half]);
        }
        s.rows.push(s.cols.len() as u32);
        s.rhs.push(if i == 0 || i == n - 1 { 3. } else { 2. });
    }
    let x = gpu.solve(&s, 32).unwrap();
    let err = x.iter().map(|&v| (v - 1.).abs()).fold(0f32, f32::max);
    println!(
        "{n} rows, {} contributions, max absolute error {err}",
        s.local.len()
    );
    assert!(err < 1e-5);
    let mut positions = vec![[0., 1., 2., 0.25]; 65537];
    let mut velocities = vec![[0.; 4]; positions.len()];
    let forces = vec![[8., 0., -4., 0.]; positions.len()];
    gpu.advance(&mut positions, &mut velocities, &forces, 0.5)
        .unwrap();
    assert!(positions.iter().all(|p| p == &[0.5, 1., 1.75, 0.25]));
    assert!(velocities.iter().all(|v| v == &[1., 0., -0.5, 0.]));
}
