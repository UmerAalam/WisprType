use std::fs;
use std::path::Path;

/// Turns `packages/store/migrations/*.sql` into Rust code, so the schema the
/// desktop build migrates to is always the one drizzle-kit wrote and the one the
/// dev server applies. Hand-listing the files here is how the two would drift.
fn write_migrations() {
    let manifest = std::env::var("CARGO_MANIFEST_DIR").expect("CARGO_MANIFEST_DIR");
    // Absolute and free of `..`, because `include_str!` resolves against the
    // generated file inside OUT_DIR rather than the crate.
    let dir = Path::new(&manifest)
        .parent()
        .expect("workspace root")
        .join("packages/store/migrations");
    println!("cargo:rerun-if-changed={}", dir.display());

    let mut files = match fs::read_dir(&dir) {
        Ok(entries) => entries.flatten().map(|entry| entry.path()).collect::<Vec<_>>(),
        Err(_) => Vec::new(),
    };
    files.retain(|path| path.extension().and_then(|ext| ext.to_str()) == Some("sql"));
    files.sort();

    let mut out =
        String::from("pub fn migrations() -> Vec<(i64, &'static str, &'static str)> {\n    vec![\n");
    for (index, path) in files.iter().enumerate() {
        let name = path
            .file_name()
            .and_then(|file| file.to_str())
            .unwrap_or("migration");
        let description = name
            .trim_start_matches(char::is_numeric)
            .trim_start_matches('_')
            .replace(".sql", "");
        out.push_str(&format!(
            "        ({}, \"{}\", include_str!(\"{}\")),\n",
            index + 1,
            description,
            // Backslashes have to survive the string literal they are written
            // into: `C:\...\0000_init.sql` would otherwise arrive as a NUL.
            path.display().to_string().replace('\\', "\\\\")
        ));
    }
    out.push_str("    ]\n}\n");

    let destination = Path::new(&std::env::var("OUT_DIR").expect("OUT_DIR")).join("migrations.rs");
    fs::write(destination, out).expect("writing migrations.rs");
}

fn main() {
    write_migrations();
    tauri_build::build()
}
