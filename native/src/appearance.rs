// One small setting shared with the Structure Library. No project file paths.
use eframe::egui::{self, Color32, ThemePreference as Mode};
use std::{fs, path::PathBuf};

fn setting() -> Option<PathBuf> {
    let home = if cfg!(target_os = "macos") {
        PathBuf::from(std::env::var_os("HOME")?).join("Library/Application Support")
    } else {
        PathBuf::from(std::env::var_os("HOME").or_else(|| std::env::var_os("USERPROFILE"))?)
            .join(".local/share")
    };
    Some(home.join("Oxiranyl/Structure Library/appearance.txt"))
}

fn read() -> Mode {
    let value = setting().and_then(|p| fs::read_to_string(p).ok());
    match value.as_deref().map(str::trim) {
        Some("dark") => Mode::Dark,
        Some("light") => Mode::Light,
        _ => Mode::System,
    }
}

pub struct Appearance {
    mode: Mode,
    focused: bool,
}

impl Appearance {
    pub fn new(ctx: &egui::Context) -> Self {
        let mode = read();
        ctx.set_theme(mode);
        Self { mode, focused: false }
    }

    pub fn sync(&mut self, ctx: &egui::Context) {
        let focused = ctx.input(|i| i.focused);
        if focused && !self.focused {
            let mode = read();
            if self.mode != mode {
                self.mode = mode;
                ctx.set_theme(mode);
            }
        }
        self.focused = focused;
    }

    pub fn menu(&mut self, ui: &mut egui::Ui, status: &mut String) {
        ui.menu_button("Theme", |ui| {
            ui.set_min_width(132.);
            for (mode, label, value) in [
                (Mode::Light, "Light", "light"),
                (Mode::Dark, "Dark", "dark"),
                (Mode::System, "Follow system", "system"),
            ] {
                if ui.selectable_label(self.mode == mode, label).clicked() {
                    self.mode = mode;
                    ui.ctx().set_theme(mode);
                    if setting().and_then(|p| {
                        fs::create_dir_all(p.parent()?).ok()?;
                        fs::write(p, value).ok()
                    }).is_none() {
                        *status = "Theme changed for this session only. Could not save preference.".into();
                    }
                    ui.close_menu();
                }
            }
        });
    }
}

pub fn surface(dark: bool) -> Color32 {
    if dark { Color32::from_rgb(32, 37, 46) } else { Color32::WHITE }
}

pub fn muted(dark: bool) -> Color32 {
    if dark { Color32::from_rgb(183, 195, 212) } else { Color32::from_rgb(80, 89, 105) }
}

pub fn error(dark: bool) -> Color32 {
    if dark { Color32::from_rgb(255, 148, 141) } else { Color32::from_rgb(170, 42, 32) }
}
