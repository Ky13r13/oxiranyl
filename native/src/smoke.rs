// Explicit app-only render regression. No system screenshot or docking job.
use super::{egui, orientations::Scope, App};
#[derive(Default)]
pub struct Capture {
    workspace: bool,
    step: usize,
    frames: usize,
    pending: bool,
}
impl Capture {
    pub fn from_args() -> Option<Self> {
        let workspace = std::env::args_os().any(|s| s == "--check-workspace");
        (workspace || std::env::args_os().any(|s| s == "--check-thermal"))
            .then_some(Self { workspace, ..Self::default() })
    }
}
impl App {
    pub fn render_check(&mut self, ctx: &egui::Context) {
        if self.capture.as_ref().is_some_and(|c| c.workspace && c.frames == 0) {
            self.tab = 1;
            let sample = include_str!("../../examples/synthetic.mol").replacen("Synthetic", "", 1);
            self.load("Untitled.mol".into(), sample);
            assert!(self.file_error.is_none() && self.records[0].xyz.len() == 2);
        }
        let Some(state) = &mut self.capture else { return };
        if state.pending {
            let frame = ctx.input(|i| i.events.iter().find_map(|e| match e {
                egui::Event::Screenshot { image, .. } => Some(image.clone()),
                _ => None,
            }));
            if let Some(frame) = frame {
                use std::io::Write;
                let name = ["all","leaders","sticks"][state.step];
                let path = if state.workspace { "workspace.ppm".into() } else { format!("thermal-{name}.ppm") };
                let mut out = std::fs::File::create_new(path).expect("Use a fresh output folder");
                writeln!(out, "P6\n{} {}\n255", frame.width(), frame.height()).unwrap();
                let pixels: Vec<u8> = frame.pixels.iter().flat_map(|c| [c.r(), c.g(), c.b()]).collect();
                out.write_all(&pixels).unwrap();
                println!("{} · {} · {}", self.adapter, if state.workspace { "workspace" } else { name }, self.v.status);
                state.step += 1;
                state.pending = false;
                state.frames = 0;
                if state.workspace || state.step == 3 {
                    self.capture = None;
                    ctx.send_viewport_cmd(egui::ViewportCommand::Close);
                    return;
                }
            }
        }
        if !state.workspace {
            self.system = 2;
            self.heatmap = true;
            self.density = state.step != 2;
            self.scope = if state.step == 1 { Scope::Leaders } else { Scope::All };
            self.pose = usize::from(state.step == 1);
        }
        if !state.pending && (state.workspace || (!self.v.loading && !self.v.status.is_empty())) {
            state.frames += 1;
            if state.frames >= 8 {
                ctx.send_viewport_cmd(egui::ViewportCommand::Screenshot(Default::default()));
                state.pending = true;
            }
        }
        ctx.request_repaint();
    }
}
