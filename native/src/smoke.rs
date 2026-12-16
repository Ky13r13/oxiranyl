// Explicit app-only render regression. No system screenshot or docking job.
use super::{egui, orientations::Scope, App};
#[derive(Default)]
pub struct Capture {
    step: usize,
    frames: usize,
    pending: bool,
}
impl App {
    pub fn render_check(&mut self, ctx: &egui::Context) {
        let Some(state) = &mut self.capture else { return };
        if state.pending {
            let frame = ctx.input(|i| i.events.iter().find_map(|e| match e {
                egui::Event::Screenshot { image, .. } => Some(image.clone()),
                _ => None,
            }));
            if let Some(frame) = frame {
                use std::io::Write;
                let name = ["all","leaders","sticks"][state.step];
                let path = format!("thermal-{name}.ppm");
                let mut out = std::fs::File::create_new(path).expect("Use a fresh output folder");
                writeln!(out, "P6\n{} {}\n255", frame.width(), frame.height()).unwrap();
                let pixels: Vec<u8> = frame.pixels.iter().flat_map(|c| [c.r(), c.g(), c.b()]).collect();
                out.write_all(&pixels).unwrap();
                println!("{} · {} · {}", self.adapter, name, self.v.status);
                state.step += 1;
                state.pending = false;
                state.frames = 0;
                if state.step == 3 {
                    self.capture = None;
                    ctx.send_viewport_cmd(egui::ViewportCommand::Close);
                    return;
                }
            }
        }
        self.system = 2;
        self.heatmap = true;
        self.density = state.step != 2;
        self.scope = if state.step == 1 { Scope::Leaders } else { Scope::All };
        self.pose = usize::from(state.step == 1);
        if !state.pending && !self.v.loading && !self.v.status.is_empty() {
            state.frames += 1;
            if state.frames >= 8 {
                ctx.send_viewport_cmd(egui::ViewportCommand::Screenshot(Default::default()));
                state.pending = true;
            }
        }
        ctx.request_repaint();
    }
}
