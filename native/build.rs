// Read only the saved object literal. No JavaScript interpreter or web runtime.
fn main() {
    let source = "../chemflow/web/research.js";
    println!("cargo:rerun-if-changed={source}");
    let js = std::fs::read_to_string(source).unwrap();
    let block = js.split_once("export const carfilzomib={").unwrap().1;
    let mut data = "{".to_string();
    for line in block.lines() {
        if line.trim() == "};" {
            break;
        }
        if let Some((key, rest)) = line
            .trim()
            .split_once(':')
            .filter(|(k, _)| k.chars().all(|c| c.is_ascii_alphanumeric()))
        {
            data += &format!("{key:?}:{rest}");
        } else {
            data += line
        }
    }
    data.push('}');
    std::fs::write(
        std::path::PathBuf::from(std::env::var_os("OUT_DIR").unwrap()).join("cfz.json"),
        data,
    )
    .unwrap();
}
