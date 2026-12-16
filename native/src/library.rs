use std::process::{Child, Command};

#[derive(Default)]
pub struct Library(Option<Child>);

impl Library {
    pub fn open(&mut self, jobs: &crate::jobs::Jobs) -> String {
        if let Some(child) = &mut self.0 {
            if matches!(child.try_wait(), Ok(None)) {
                return "Structure Library is already open in a separate window.".into();
            }
        }
        #[cfg(target_os = "macos")]
        let result = {
            let _ = jobs;
            let Ok(exe) = std::env::current_exe() else { return "App path unavailable".into() };
            let root = exe.parent().unwrap().parent().unwrap().join("Resources/library");
            Command::new(root.join("python/bin/python3.12"))
                .args(["-I", "-B"])
                .arg(root.join("library_boot.py"))
                .current_dir(root)
                .spawn()
        };
        #[cfg(not(target_os = "macos"))]
        let result = {
            let (root, python) = match crate::jobs::worker(jobs.project.clone()) {
                Ok(paths) => paths,
                Err(message) => return message,
            };
            Command::new(python).args(["-m","chemflow.library"]).current_dir(root).spawn()
        };
        match result {
            Ok(child) => {
                self.0 = Some(child);
                "Structure Library · public or synthetic data only".into()
            }
            Err(_) => "Library unavailable. Use the packaged app or the browser edition.".into(),
        }
    }
}
