//! Apple Silicon. Shared buffers are CPU-accessible only after command completion.
use super::{tiles, Csr, Result};
use metal::{
    Buffer, CommandBufferRef, CommandQueue, CompileOptions, ComputePipelineState, Device,
    MTLCommandBufferStatus, MTLResourceOptions, MTLSize,
};
use objc::rc::autoreleasepool;
use std::cell::{Ref, RefCell};

const SHARED: MTLResourceOptions = MTLResourceOptions::StorageModeShared;

pub struct Metal {
    device: Device,
    queue: CommandQueue,
    density: ComputePipelineState,
    assemble: ComputePipelineState,
    jacobi: ComputePipelineState,
    advance: ComputePipelineState,
    field: RefCell<Buffer>,
    pub name: String,
}

fn encode(cmd: &CommandBufferRef, pipeline: &ComputePipelineState, n: usize, buffers: &[&Buffer]) {
    let enc = cmd.new_compute_command_encoder();
    enc.set_compute_pipeline_state(pipeline);
    for (i, b) in buffers.iter().enumerate() {
        enc.set_buffer(i as u64, Some(b), 0);
    }
    let group =
        (pipeline.thread_execution_width() * 4).min(pipeline.max_total_threads_per_threadgroup());
    enc.dispatch_threads(MTLSize::new(n as u64, 1, 1), MTLSize::new(group, 1, 1));
    enc.end_encoding();
}

fn finish(cmd: &CommandBufferRef) -> Result<()> {
    cmd.commit();
    cmd.wait_until_completed();
    if cmd.status() != MTLCommandBufferStatus::Completed {
        return Err(format!("Metal command failed ({:?})", cmd.status()));
    }
    Ok(())
}

// Only called for CPU-visible, initialized buffers after finish(). All allocations
// are Metal-aligned. The borrow prevents another dispatch from mutating the field.
fn floats(buffer: &Buffer, count: usize) -> &[f32] {
    assert!(count as u64 <= buffer.length() / 4);
    unsafe { std::slice::from_raw_parts(buffer.contents().cast::<f32>(), count) }
}

impl Metal {
    pub fn new() -> Result<Self> {
        autoreleasepool(|| {
            let device = Device::system_default().ok_or("Metal device unavailable")?;
            if !device.has_unified_memory() {
                return Err("Shared Apple GPU memory unavailable".into());
            }
            let options = CompileOptions::new();
            options.set_fast_math_enabled(false);
            let library =
                device.new_library_with_source(include_str!("kernels.metal"), &options)?;
            let pipeline = |name: &str| -> Result<ComputePipelineState> {
                let function = library.get_function(name, None)?;
                device.new_compute_pipeline_state_with_function(&function)
            };
            Ok(Self {
                name: device.name().to_owned(),
                queue: device.new_command_queue(),
                density: pipeline("density")?,
                assemble: pipeline("assemble")?,
                jacobi: pipeline("jacobi")?,
                advance: pipeline("advance")?,
                field: RefCell::new(device.new_buffer(4, SHARED)),
                device,
            })
        })
    }

    fn input<T: bytemuck::Pod>(&self, src: &[T]) -> Buffer {
        self.device.new_buffer_with_data(
            src.as_ptr().cast(),
            std::mem::size_of_val(src) as u64,
            SHARED,
        )
    }

    pub fn density(&self, a: &[[f32; 4]], n: u32, h: f32) -> Result<Ref<'_, [f32]>> {
        let (offsets, ids) = tiles::grid(a, n, h)?;
        let count = n.pow(3) as usize;
        autoreleasepool(|| -> Result<()> {
            let mut field = self.field.try_borrow_mut().map_err(|_| "Field in use")?;
            let bytes = count as u64 * 4;
            if field.length() < bytes {
                *field = self.device.new_buffer(bytes, SHARED);
            }
            let cmd = self.queue.new_command_buffer();
            encode(
                cmd,
                &self.density,
                count,
                &[
                    &self.input(a),
                    &self.input(&offsets),
                    &self.input(&ids),
                    &field,
                    &self.input(&[n]),
                    &self.input(&[h]),
                ],
            );
            finish(cmd)
        })?;
        Ok(Ref::map(self.field.borrow(), |b| floats(b, count)))
    }

    pub fn solve(&self, s: &Csr, steps: u32) -> Result<Vec<f32>> {
        s.validate()?;
        let (offsets, ids) = tiles::grouped(
            s.cols.len(),
            s.slots
                .iter()
                .enumerate()
                .map(|(i, &k)| (k as usize, i as u32)),
        )?;
        autoreleasepool(|| {
            let n = s.rhs.len();
            let cmd = self.queue.new_command_buffer();
            let values = self.device.new_buffer(
                s.cols.len() as u64 * 4,
                MTLResourceOptions::StorageModePrivate,
            );
            encode(
                cmd,
                &self.assemble,
                s.cols.len(),
                &[
                    &self.input(&offsets),
                    &self.input(&ids),
                    &self.input(&s.local),
                    &values,
                ],
            );
            let (rows, cols, rhs) = (self.input(&s.rows), self.input(&s.cols), self.input(&s.rhs));
            let mut x = self.input(&vec![0f32; n]);
            let mut y = self.device.new_buffer(n as u64 * 4, SHARED);
            // Separate encoders and tracked resources order the dependent passes.
            for _ in 0..steps {
                encode(cmd, &self.jacobi, n, &[&rows, &cols, &values, &rhs, &x, &y]);
                std::mem::swap(&mut x, &mut y);
            }
            finish(cmd)?;
            let result = floats(&x, n);
            if !result.iter().all(|x| x.is_finite()) {
                return Err("Nonfinite iterate".into());
            }
            Ok(result.to_vec())
        })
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
        autoreleasepool(|| {
            let (pos, vel) = (self.input(p), self.input(v));
            let cmd = self.queue.new_command_buffer();
            encode(
                cmd,
                &self.advance,
                p.len(),
                &[&pos, &vel, &self.input(f), &self.input(&[dt])],
            );
            finish(cmd)?;
            let count = p.len() * 4;
            p.copy_from_slice(bytemuck::cast_slice(floats(&pos, count)));
            v.copy_from_slice(bytemuck::cast_slice(floats(&vel, count)));
            Ok(())
        })
    }
}

#[test]
fn check_metal_when_available() {
    if Device::system_default().is_some_and(|d| d.has_unified_memory()) {
        super::gpu_sparse_and_particle_controls();
        crate::mesh::gpu_density_matches_cpu();
    } else {
        println!("No unified-memory Metal device exposed. GPU controls skipped.");
    }
}
