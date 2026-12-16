//! CUDA driver ABI. A single worker owns its context, modules and device buffers.
//! Only typed snapshots leave this thread. No driver call runs in the paint callback.
use libloading::Library;
use std::{
    ffi::{c_void as Void, CStr},
    ptr::null_mut,
};
type Handle = *mut Void;
use super::{Csr, Result};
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
                concat!(include_str!("../compute.ptx"), "\0")
                    .as_ptr()
                    .cast(),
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
        super::validate_grid(a, n, h)?;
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
}
