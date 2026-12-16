//! CUDA driver ABI. A single worker owns its context, modules and device buffers.
//! Only typed snapshots leave this thread. No driver call runs in the paint callback.
use libloading::Library;
use std::{
    ffi::{c_void as Void, CStr},
    ptr::null_mut,
};
type Handle = *mut Void;
type Result<T> = std::result::Result<T, String>;
fn check(code: i32) -> Result<()> {
    if code == 0 {
        Ok(())
    } else {
        Err(format!("CUDA driver error {code}"))
    }
}

macro_rules! driver {
    ($($name:ident ($($arg:ty),*)),*)=>{
        #[allow(non_snake_case)]
        struct Driver { $( $name:unsafe extern "system" fn($($arg),*)->i32, )* _library:Library }
        impl Driver{
            fn load()->Result<Self>{
                #[cfg(windows)]
                let path=std::path::PathBuf::from(std::env::var_os("SystemRoot").ok_or("No system directory")?).join("System32/nvcuda.dll");
                #[cfg(not(windows))]
                let path="libcuda.so.1";
                // Only the installed driver is loaded. Symbols stay live for the library lifetime.
                unsafe {
                    let lib=Library::new(path).map_err(|_|"CUDA driver unavailable")?;
                    Ok(Self{ $($name:*lib.get(stringify!($name).as_bytes()).map_err(|_|stringify!($name))?,)* _library:lib })
                }
            }
        }
    }
}
driver! {
 cuInit(u32),cuDeviceGet(*mut i32,i32),cuDeviceGetName(*mut i8,i32,i32),
 cuCtxCreate_v2(*mut Handle,u32,i32),cuCtxDestroy_v2(Handle),
 cuModuleLoadData(*mut Handle,*const Void),cuModuleGetFunction(*mut Handle,Handle,*const i8),
 cuMemAlloc_v2(*mut u64,usize),cuMemFree_v2(u64),cuMemcpyHtoD_v2(u64,*const Void,usize),
 cuMemcpyDtoH_v2(*mut Void,u64,usize),
 cuLaunchKernel(Handle,u32,u32,u32,u32,u32,u32,u32,Handle,*mut Handle,*mut Handle)
}

pub struct Cuda {
    d: Driver,
    ctx: Handle,
    module: Handle,
    pub name: String,
}
impl Drop for Cuda {
    fn drop(&mut self) {
        unsafe {
            (self.d.cuCtxDestroy_v2)(self.ctx);
        }
    }
}
struct Buffer<'a> {
    d: &'a Driver,
    ptr: u64,
    size: usize,
}
impl Drop for Buffer<'_> {
    fn drop(&mut self) {
        unsafe {
            (self.d.cuMemFree_v2)(self.ptr);
        }
    }
}
impl Buffer<'_> {
    fn read<T: bytemuck::Pod>(&self, dst: &mut [T]) -> Result<()> {
        if self.size != std::mem::size_of_val(dst) {
            return Err("Invalid snapshot length".into());
        }
        unsafe {
            check((self.d.cuMemcpyDtoH_v2)(
                dst.as_mut_ptr().cast(),
                self.ptr,
                self.size,
            ))
        }
    }
}
fn param<T>(x: &T) -> Handle {
    std::ptr::from_ref(x).cast_mut().cast()
}
impl Cuda {
    pub fn new() -> Result<Self> {
        let d = Driver::load()?;
        let (mut dev, mut ctx, mut name) = (0, null_mut(), [0i8; 256]);
        unsafe {
            check((d.cuInit)(0))?;
            check((d.cuDeviceGet)(&mut dev, 0))?;
            check((d.cuDeviceGetName)(name.as_mut_ptr(), 256, dev))?;
            check((d.cuCtxCreate_v2)(&mut ctx, 0, dev))?;
            let mut gpu = Self {
                d,
                ctx,
                module: null_mut(),
                name: CStr::from_ptr(name.as_ptr()).to_string_lossy().into_owned(),
            };
            check((gpu.d.cuModuleLoadData)(
                &mut gpu.module,
                concat!(include_str!("compute.ptx"), "\0").as_ptr().cast(),
            ))?;
            Ok(gpu)
        }
    }
    fn upload<T: bytemuck::Pod>(&self, src: &[T]) -> Result<Buffer<'_>> {
        let size = std::mem::size_of_val(src);
        let mut ptr = 0;
        unsafe {
            check((self.d.cuMemAlloc_v2)(&mut ptr, size))?;
            let buf = Buffer {
                d: &self.d,
                ptr,
                size,
            };
            check((self.d.cuMemcpyHtoD_v2)(ptr, src.as_ptr().cast(), size))?;
            Ok(buf)
        }
    }
    // SAFETY: callers match the argument types, lengths and index ranges of compute.cu.
    unsafe fn launch(&self, name: &CStr, n: u32, args: &mut [Handle]) -> Result<()> {
        let mut f = null_mut();
        check((self.d.cuModuleGetFunction)(
            &mut f,
            self.module,
            name.as_ptr(),
        ))?;
        check((self.d.cuLaunchKernel)(
            f,
            n.div_ceil(128),
            1,
            1,
            128,
            1,
            1,
            0,
            null_mut(),
            args.as_mut_ptr(),
            null_mut(),
        ))
    }
    pub fn density(&self, a: &[[f32; 4]], n: u32, h: f32) -> Result<Vec<f32>> {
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
        let count = a.len() as u32;
        let mut host = vec![0f32; n.pow(3) as usize];
        let input = self.upload(a)?;
        let out = self.upload(&host)?;
        unsafe {
            self.launch(
                c"density",
                count,
                &mut [
                    param(&input.ptr),
                    param(&out.ptr),
                    param(&count),
                    param(&n),
                    param(&h),
                ],
            )?;
        }
        out.read(&mut host)?;
        Ok(host)
    }
    pub fn advance(
        &self,
        p: &mut [[f32; 4]],
        v: &mut [[f32; 4]],
        f: &[[f32; 4]],
        dt: f32,
    ) -> Result<()> {
        if p.is_empty()
            || p.len() != v.len()
            || p.len() != f.len()
            || p.len() > u32::MAX as usize
            || !dt.is_finite()
            || dt <= 0.
        {
            return Err("Invalid state".into());
        }
        let n = p.len() as u32;
        let (dp, dv, df) = (self.upload(p)?, self.upload(v)?, self.upload(f)?);
        unsafe {
            self.launch(
                c"advance",
                n,
                &mut [
                    param(&dp.ptr),
                    param(&dv.ptr),
                    param(&df.ptr),
                    param(&dt),
                    param(&n),
                ],
            )?;
        }
        dp.read(p)?;
        dv.read(v)
    }
    pub fn solve(&self, sys: &Csr, steps: u32) -> Result<Vec<f32>> {
        sys.validate()?;
        let n = sys.rhs.len() as u32;
        let count = sys.slots.len() as u32;
        let slots = self.upload(&sys.slots)?;
        let local = self.upload(&sys.local)?;
        let cols = self.upload(&sys.cols)?;
        let rows = self.upload(&sys.rows)?;
        let rhs = self.upload(&sys.rhs)?;
        let values = self.upload(&vec![0f32; sys.cols.len()])?;
        let mut result = vec![0f32; n as usize];
        let mut x = self.upload(&result)?;
        let mut y = self.upload(&result)?;
        unsafe {
            self.launch(
                c"assemble",
                count,
                &mut [
                    param(&slots.ptr),
                    param(&local.ptr),
                    param(&values.ptr),
                    param(&count),
                ],
            )?;
            for _ in 0..steps {
                self.launch(
                    c"jacobi",
                    n,
                    &mut [
                        param(&rows.ptr),
                        param(&cols.ptr),
                        param(&values.ptr),
                        param(&rhs.ptr),
                        param(&x.ptr),
                        param(&y.ptr),
                        param(&n),
                    ],
                )?;
                std::mem::swap(&mut x, &mut y);
            }
        }
        x.read(&mut result)?;
        if !result.iter().all(|x| x.is_finite()) {
            return Err("Nonfinite iterate".into());
        }
        Ok(result)
    }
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
            return Err("CUDA control failed".into());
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
#[ignore = "requires a CUDA driver"]
fn cuda_sparse_and_particle_controls() {
    let gpu = Cuda::new().unwrap();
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
